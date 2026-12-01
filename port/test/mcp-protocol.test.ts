/**
 * End-to-end over stdio: spawns mcp/server.ts exactly as an MCP client would and checks the
 * lifecycle, tool listing, tool results against the golden records, error handling, and the
 * session web server (harness page, stripped modules, path confinement).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { request } from "node:http";
import type { Scenario } from "../oracle/scenarios.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let proc: ChildProcessWithoutNullStreams;
let nextId = 1;
const waiting = new Map<number, (msg: any) => void>();
const unsolicited: any[] = [];
let pkgDir = "";

function rpc(method: string, params?: unknown): Promise<any> {
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}
function notify(method: string, params?: unknown): void {
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}
async function call(name: string, args: unknown): Promise<any> {
  const r = await rpc("tools/call", { name, arguments: args });
  return r.result;
}
function rawRequest(method: string, url: string, body?: string): Promise<{ status: number; type: string; body: string }> {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const headers = body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(body) };
    const req = request({ host: u.hostname, port: u.port, path: u.pathname, method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}
function rawGet(url: string) {
  return rawRequest("GET", url);
}
function postEvents(harnessUrl: string, runId: string, events: unknown[]) {
  return rawRequest("POST", harnessUrl + "events", JSON.stringify({ runId, events }));
}
/** A recorded call event as the harness sends it. */
function callEvent(seq: number, method: string, args: unknown[], returned: string, log: [string, string][], extra: Record<string, unknown> = {}) {
  return { seq, kind: "call", method, args, returned, threw: null, errorCode: "0", log: log.map(([type, message]) => ({ type, message })), ...extra };
}

before(() => {
  proc = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", join(root, "mcp", "server.ts")], { stdio: "pipe" });
  createInterface({ input: proc.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    const fn = waiting.get(msg.id);
    if (fn) { waiting.delete(msg.id); fn(msg); } else unsolicited.push(msg);
  });
  pkgDir = mkdtempSync(join(tmpdir(), "scorm12-mcp-test-"));
  writeFileSync(join(pkgDir, "imsmanifest.xml"), `<?xml version="1.0"?>
<manifest identifier="m1" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="org1"><organization identifier="org1"><title>T</title>
    <item identifier="i1" identifierref="r1"><title>Lesson</title></item></organization></organizations>
  <resources><resource identifier="r1" type="webcontent" adlcp:scormtype="sco" href="lesson/index.html"><file href="lesson/index.html"/></resource></resources>
</manifest>`);
  writeFileSync(join(tmpdir(), "scorm12-mcp-secret.txt"), "secret");
  const lesson = join(pkgDir, "lesson");
  require_mkdir(lesson);
  writeFileSync(join(lesson, "index.html"), "<!DOCTYPE html><title>lesson</title><p>hi</p>");
});

function require_mkdir(p: string): void {
  // node:fs mkdirSync without importing it at top level twice
  (globalThis as any).process.getBuiltinModule("node:fs").mkdirSync(p, { recursive: true });
}

after(() => {
  proc.stdin.end();
  rmSync(pkgDir, { recursive: true, force: true });
  rmSync(join(tmpdir(), "scorm12-mcp-secret.txt"), { force: true });
});

test("initialize negotiates the protocol and advertises tools", async () => {
  const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(r.result.protocolVersion, "2025-06-18");
  assert.deepEqual(r.result.capabilities, { tools: { listChanged: false } });
  assert.equal(r.result.serverInfo.name, "scorm12-conformance");
  notify("notifications/initialized");
  const p = await rpc("ping");
  assert.deepEqual(p.result, {});
  assert.equal(unsolicited.length, 0, "notifications must not be answered");
});

test("tools/list returns the eight tools with schemas", async () => {
  const r = await rpc("tools/list");
  const names = r.result.tools.map((t: any) => t.name).sort();
  assert.deepEqual(names, ["check_content_package", "check_metadata", "check_value", "explain_error", "finish_sco_session", "get_sco_log", "run_api_script", "start_sco_session"]);
  for (const t of r.result.tools) assert.equal(t.inputSchema.type, "object");
});

test("run_api_script over stdio matches the golden records for every scenario", async () => {
  const scenarios: Scenario[] = JSON.parse(readFileSync(join(root, "oracle", "sco-scenarios.json"), "utf8"));
  const golden = JSON.parse(readFileSync(join(root, "oracle", "sco-golden.json"), "utf8"));
  for (const sc of scenarios) {
    const v = sc.config;
    const learner = { student_id: v[0], student_name: v[1], credit: v[2], lesson_mode: v[3], launch_data: v[4], comments_from_lms: v[5], mastery_score: v[6], max_time_allowed: v[7], time_limit_action: v[8] };
    // Page through the per-call list exactly as a client would (verbose output exceeds one page).
    const listed: any[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const res = await call("run_api_script", { calls: sc.calls, learner, verbose: true, offset });
      assert.equal(res.isError, false, sc.name);
      listed.push(...res.structuredContent.calls);
      offset = res.structuredContent.next_offset;
    }
    const want = golden.scenarios.find((g: any) => g.name === sc.name).results;
    const got = listed.map((c: any) => ({
      ret: c.returned, thr: c.threw ?? null, log: (c.log ?? []).map((l: any) => [l.type, l.message]), err: c.errorCode,
    }));
    assert.deepEqual(got, want, sc.name);
  }
});

test("check_value and explain_error", async () => {
  const a = await call("check_value", { element: "cmi.core.session_time", value: "PT1M30S" });
  assert.equal(a.structuredContent.accepted, false);
  assert.equal(a.structuredContent.errorCode, "405");
  const b = await call("explain_error", { code: "404" });
  assert.equal(b.structuredContent.description, "Element is write only");
});

test("bad input is a tool error, unknown tool and method are protocol errors", async () => {
  const bad = await call("run_api_script", { calls: [["LMSFly"]] });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /must be one of/);
  const unk = await rpc("tools/call", { name: "nope", arguments: {} });
  assert.equal(unk.error.code, -32602);
  const m = await rpc("does/not/exist");
  assert.equal(m.error.code, -32601);
  const missing = await call("start_sco_session", { package_path: join(tmpdir(), "no-such-package-xyz") });
  assert.equal(missing.isError, true);
});

test("start_sco_session serves the harness, stripped modules and confined package files", async () => {
  const r = await call("start_sco_session", { package_path: pkgDir });
  assert.equal(r.isError, false, r.content[0].text);
  const s = r.structuredContent;
  assert.equal(s.launch, "lesson/index.html");
  assert.equal(s.schema_version, "1.2");
  const page = await rawGet(s.harness_url);
  assert.equal(page.status, 200);
  assert.match(page.body, /"launchUrl":"pkg\/lesson\/index.html"/);
  const base = new URL(s.harness_url).origin;
  const mod = await rawGet(base + "/m/mcp/harness/harness.ts");
  assert.equal(mod.status, 200);
  assert.match(mod.type, /javascript/);
  assert.doesNotMatch(mod.body, /interface HarnessConfig/);
  const lesson = await rawGet(s.harness_url + "pkg/lesson/index.html");
  assert.equal(lesson.status, 200);
  assert.match(lesson.type, /text\/html/);
  const escape = await rawGet(s.harness_url + "pkg/..%2f..%2f..%2fscorm12-mcp-secret.txt");
  assert.equal(escape.status, 404);
  const outside = await rawGet(base + "/m/oracle/scenarios.ts");
  assert.equal(outside.status, 404);
  const empty = await call("get_sco_log", { session_id: s.session_id });
  assert.match(empty.content[0].text, /No events yet/);
  const fin = await call("finish_sco_session", { session_id: s.session_id });
  assert.equal(fin.structuredContent.verdict, "NON-CONFORMANT");
  assert.match(fin.structuredContent.basis, /LMSFinish\(\) was never called/);
  assert.ok(fin.structuredContent.notes.some((n: string) => /End SCO/.test(n)), "hints at End SCO when the SCO was never ended");
});

test("finish_sco_session waits for a batch not yet sent (no gap: the quiet-time rule)", async () => {
  const s = (await call("start_sco_session", { package_path: pkgDir })).structuredContent;
  assert.equal((await rawGet(s.harness_url)).status, 200);
  const run = "run-q";
  // Everything sent so far is contiguous; the LMSFinish batch is posted 700 ms after finish is called,
  // as when an agent calls finish right after clicking and the harness has not flushed yet.
  assert.equal((await postEvents(s.harness_url, run, [
    { seq: 0, kind: "launch", url: "pkg/lesson/index.html" },
    callEvent(1, "LMSInitialize", [""], "true", []),
  ])).status, 204);
  const late = new Promise<void>((resolve) => setTimeout(() => {
    void postEvents(s.harness_url, run, [callEvent(2, "LMSFinish", [""], "true", [], { verdict: "SCO-RTE1+Mandatory" })]).then(() => resolve());
  }, 700));
  const fin = await call("finish_sco_session", { session_id: s.session_id });
  await late;
  assert.equal(fin.structuredContent.total_calls, 2);
  assert.equal(fin.structuredContent.verdict, "SCO-RTE1+Mandatory", "the late LMSFinish decides the verdict");
});

test("finish_sco_session waits for an out-of-order event (the sequence-gap rule)", async () => {
  const s = (await call("start_sco_session", { package_path: pkgDir })).structuredContent;
  assert.equal((await rawGet(s.harness_url)).status, 200);
  const run = "run-a";
  // seq 1 (LMSInitialize) is delayed; seq 2 (a successful LMSFinish with a verdict) arrives first.
  assert.equal((await postEvents(s.harness_url, run, [
    { seq: 0, kind: "launch", url: "pkg/lesson/index.html" },
    callEvent(2, "LMSFinish", [""], "true", [["0", "LMSFinish() has been invoked"]], { verdict: "SCO-RTE1+Mandatory" }),
  ])).status, 204);
  const late = new Promise<void>((resolve) => setTimeout(() => {
    void postEvents(s.harness_url, run, [callEvent(1, "LMSInitialize", [""], "true", [])]).then(() => resolve());
  }, 2500)); // later than the 1.5 s quiet window: only the gap rule can hold the snapshot
  const fin = await call("finish_sco_session", { session_id: s.session_id });
  await late;
  assert.equal(fin.structuredContent.settled, true);
  assert.equal(fin.structuredContent.total_calls, 2, "the delayed LMSInitialize and the LMSFinish are both in the record");
  assert.equal(fin.structuredContent.verdict, "SCO-RTE1+Mandatory");
  assert.ok(fin.structuredContent.waited_ms >= 2500);
});

test("a second page load and a foreign run are refused, and the first run is kept", async () => {
  const s = (await call("start_sco_session", { package_path: pkgDir })).structuredContent;
  assert.equal((await rawGet(s.harness_url)).status, 200);
  assert.equal((await postEvents(s.harness_url, "run-1", [callEvent(0, "LMSInitialize", [""], "true", [])])).status, 204);
  const again = await rawGet(s.harness_url);
  assert.equal(again.status, 409);
  assert.match(again.body, /already opened/);
  const foreign = await postEvents(s.harness_url, "run-2", [callEvent(0, "LMSGetValue", ["cmi.core.student_id"], "User01", [])]);
  assert.equal(foreign.status, 409);
  const log = await call("get_sco_log", { session_id: s.session_id });
  assert.equal(log.structuredContent.total_calls, 1);
  assert.equal(log.structuredContent.calls[0].call[0], "LMSInitialize", "the first run's event was not overwritten");
  assert.equal(log.structuredContent.notes.length, 2);
});

test("a session with 3,000 failing calls stays under the output budget and pages to every failure", async () => {
  const s = (await call("start_sco_session", { package_path: pkgDir })).structuredContent;
  await rawGet(s.harness_url);
  const events = [callEvent(0, "LMSInitialize", [""], "true", [])];
  for (let i = 1; i <= 3000; i++) {
    events.push({ ...callEvent(i, "LMSSetValue", ["cmi.core.session_time", "PT" + i + "S"], "false", [
      ["0", "LMSSetValue(cmi.core.session_time, PT" + i + "S) has been invoked"],
      ["3", "Incorrect Data Type"],
      ["3", "LMSSetValue() failed"],
    ]), errorCode: "405" });
  }
  for (let k = 0; k < events.length; k += 500) assert.equal((await postEvents(s.harness_url, "big", events.slice(k, k + 500))).status, 204);

  const seen = new Set<number>();
  let offset: number | null = 0;
  let pages = 0;
  while (offset !== null) {
    const r = await rpc("tools/call", { name: "get_sco_log", arguments: { session_id: s.session_id, only_failures: true, offset, limit: 1000 } });
    assert.ok(r.result.content[0].text.length < 60000, `page text ${r.result.content[0].text.length} chars`);
    for (const c of r.result.structuredContent.calls) seen.add(c.index);
    offset = r.result.structuredContent.next_offset;
    pages++;
  }
  assert.equal(seen.size, 3000, "paging reaches every failing call exactly once");
  assert.ok(pages > 1);

  const fin = await rpc("tools/call", { name: "finish_sco_session", arguments: { session_id: s.session_id } });
  const text = fin.result.content[0].text;
  assert.ok(text.length < 60000, `finish text ${text.length} chars`);
  const groups = fin.result.structuredContent.failure_groups;
  assert.deepEqual(groups.map((g: any) => [g.message, g.calls]), [["Incorrect Data Type", 3000], ["LMSSetValue() failed", 3000]]);
  assert.deepEqual(groups[0].first_calls, [1, 2, 3, 4, 5]);
  assert.equal(fin.result.structuredContent.failing_calls, 3000);
});
