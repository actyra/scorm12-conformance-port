/**
 * End-to-end through the real MCP server process over stdio, the way an agent uses it:
 *   initialize -> start_sco_session -> [browser: open harness_url, use the course, press End SCO]
 *   -> finish_sco_session called IMMEDIATELY after End SCO is seen (no knowledge of how many calls
 *      to expect, so the in-flight race is real) -> per-call and verdict comparison with the engine.
 *
 * Modes (the person or agent driving the browser does what the mode says):
 *   replay        4,340-call live replay (built by harness-vs-live.ts). Open, wait for "Done", End SCO.
 *   good          Course that finishes when "Complete lesson" is clicked. Click it, then End SCO.
 *   unload        Course that calls LMSFinish only from pagehide/unload (as Storyline-style courses
 *                 do). Open, then End SCO. Expected: the engine's positive verdict.
 *   unload-noend  Same course, but End SCO is NOT pressed. The script finishes once the load-time calls
 *                 have arrived. Expected: NON-CONFORMANT plus the End SCO note (the control case).
 *
 * Usage: node --experimental-strip-types --no-warnings mcp/verify/mcp-session-e2e.ts <mode>
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runApiScript, validateScript, type ScriptCall } from "../engine.ts";

const here = dirname(fileURLToPath(import.meta.url));
const portRoot = join(here, "..", "..");
const mode = process.argv[2] ?? "replay";

const MANIFEST = (title: string) => `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="m" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="org"><organization identifier="org"><title>${title}</title>
    <item identifier="item" identifierref="res"><title>Lesson 1</title></item>
  </organization></organizations>
  <resources><resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="lesson/index.html"><file href="lesson/index.html"/></resource></resources>
</manifest>
`;

const FIND_API = `function findAPI(w) { var n = 0; while (w && n < 10) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; n++; } return null; }
var api = findAPI(window.parent) || (window.opener ? findAPI(window.opener) : null);`;

function writeCourse(dir: string, title: string, body: string): void {
  mkdirSync(join(dir, "lesson"), { recursive: true });
  writeFileSync(join(dir, "imsmanifest.xml"), MANIFEST(title));
  writeFileSync(join(dir, "lesson", "index.html"), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title></head>
<body>
<h1>${title}</h1>
${body}
</body></html>
`);
}

/** good: 4 calls on load, 7 when "Complete lesson" is clicked. */
const GOOD_CALLS: ScriptCall[] = [
  ["LMSInitialize", ""],
  ["LMSGetValue", "cmi.core.student_id"],
  ["LMSGetLastError"],
  ["LMSGetValue", "cmi.core.lesson_status"],
  ["LMSSetValue", "cmi.core.lesson_location", "page2"],
  ["LMSSetValue", "cmi.core.score.raw", "90"],
  ["LMSSetValue", "cmi.core.lesson_status", "passed"],
  ["LMSSetValue", "cmi.core.session_time", "00:05:30"],
  ["LMSCommit", ""],
  ["LMSGetLastError"],
  ["LMSFinish", ""],
];

function buildGood(dir: string): void {
  writeCourse(dir, "Good course", `<p id="hello">Loading</p>
<button id="done" type="button">Complete lesson</button>
<script>
${FIND_API}
api.LMSInitialize("");
var name = api.LMSGetValue("cmi.core.student_id");
api.LMSGetLastError();
var status = api.LMSGetValue("cmi.core.lesson_status");
document.getElementById("hello").textContent = "Learner " + name + ", status " + status;
document.getElementById("done").addEventListener("click", function () {
  api.LMSSetValue("cmi.core.lesson_location", "page2");
  api.LMSSetValue("cmi.core.score.raw", "90");
  api.LMSSetValue("cmi.core.lesson_status", "passed");
  api.LMSSetValue("cmi.core.session_time", "00:05:30");
  api.LMSCommit("");
  api.LMSGetLastError();
  api.LMSFinish("");
  document.getElementById("hello").textContent = "Lesson complete";
});
</script>`);
}

/** unload: 8 calls on load; LMSFinish only when the page is unloaded. */
const UNLOAD_LOAD_CALLS: ScriptCall[] = [
  ["LMSInitialize", ""],
  ["LMSGetValue", "cmi.core.student_id"],
  ["LMSGetLastError"],
  ["LMSSetValue", "cmi.core.lesson_location", "page1"],
  ["LMSSetValue", "cmi.core.lesson_status", "completed"],
  ["LMSSetValue", "cmi.core.session_time", "00:01:00"],
  ["LMSCommit", ""],
  ["LMSGetLastError"],
];
const UNLOAD_CALLS: ScriptCall[] = [...UNLOAD_LOAD_CALLS, ["LMSFinish", ""]];

function buildUnload(dir: string): void {
  writeCourse(dir, "Finish-on-unload course", `<p id="hello">Loading</p>
<script>
${FIND_API}
api.LMSInitialize("");
var name = api.LMSGetValue("cmi.core.student_id");
api.LMSGetLastError();
api.LMSSetValue("cmi.core.lesson_location", "page1");
api.LMSSetValue("cmi.core.lesson_status", "completed");
api.LMSSetValue("cmi.core.session_time", "00:01:00");
api.LMSCommit("");
api.LMSGetLastError();
document.getElementById("hello").textContent = "Learner " + name + ": lesson recorded; it finishes when this page is unloaded.";
var finished = false;
function finishOnce() { if (finished) return; finished = true; api.LMSFinish(""); }
window.addEventListener("pagehide", finishOnce);
window.addEventListener("unload", finishOnce);
</script>`);
}

interface Mode {
  pkgDir: string;
  /** Calls the engine runs for comparison (a prefix of the recorded calls must equal it). */
  engineCalls: ScriptCall[];
  /** When the "agent" stops waiting and calls finish. */
  ready: (log: any) => boolean;
  /** Expected outcome: equal to the engine run, or NON-CONFORMANT because the SCO was never ended. */
  expect: "engine" | "never-ended";
}

function mode_(): Mode {
  const out = join(here, "out");
  if (mode === "good") {
    const d = join(out, "good-pkg");
    buildGood(d);
    return { pkgDir: d, engineCalls: GOOD_CALLS, ready: (l) => l.sco_ended, expect: "engine" };
  }
  if (mode === "unload" || mode === "unload-noend") {
    const d = join(out, "unload-pkg");
    buildUnload(d);
    return mode === "unload"
      ? { pkgDir: d, engineCalls: UNLOAD_CALLS, ready: (l) => l.sco_ended, expect: "engine" }
      : { pkgDir: d, engineCalls: UNLOAD_LOAD_CALLS, ready: (l) => l.total_calls >= UNLOAD_LOAD_CALLS.length, expect: "never-ended" };
  }
  const d = join(out, "replay-pkg");
  if (!existsSync(join(d, "imsmanifest.xml"))) {
    console.error("replay package missing: run mcp/verify/harness-vs-live.ts once first");
    process.exit(2);
  }
  const calls = validateScript(JSON.parse(readFileSync(join(portRoot, "oracle", "live", "out", "live-calls.json"), "utf8")));
  return { pkgDir: d, engineCalls: calls, ready: (l) => l.sco_ended, expect: "engine" };
}
const m = mode_();

const proc = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", join(portRoot, "mcp", "server.ts")], { stdio: ["pipe", "pipe", "inherit"] });
const waiting = new Map<number, (msg: any) => void>();
createInterface({ input: proc.stdout }).on("line", (line) => {
  const msg = JSON.parse(line);
  waiting.get(msg.id)?.(msg);
  waiting.delete(msg.id);
});
let nextId = 1;
function rpc(method: string, params?: unknown): Promise<any> {
  const id = nextId++;
  return new Promise((r) => {
    waiting.set(id, r);
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}
async function tool(name: string, args: unknown): Promise<{ data: any; textLength: number }> {
  const r = await rpc("tools/call", { name, arguments: args });
  if (r.result.isError) throw new Error(`${name}: ${r.result.content[0].text}`);
  return { data: r.result.structuredContent, textLength: r.result.content[0].text.length };
}

await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } });
proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const start = (await tool("start_sco_session", { package_path: m.pkgDir })).data;
console.log(`MODE ${mode}`);
console.log(`HARNESS_URL ${start.harness_url}`);

const deadline = Date.now() + 15 * 60 * 1000;
while (Date.now() < deadline) {
  const log = (await tool("get_sco_log", { session_id: start.session_id, limit: 1 })).data;
  if (m.ready(log)) break;
  await new Promise((r) => setTimeout(r, 250));
}
const finRes = await tool("finish_sco_session", { session_id: start.session_id });
const fin = finRes.data;

// Every recorded call, paged as a client would.
const recorded: any[] = [];
let offset: number | null = 0;
while (offset !== null) {
  const page: any = (await tool("get_sco_log", { session_id: start.session_id, offset, limit: 1000 })).data;
  recorded.push(...page.calls);
  offset = page.next_offset;
}

const engine = runApiScript(m.engineCalls);
let mismatch = 0;
for (let i = 0; i < Math.max(recorded.length, engine.records.length); i++) {
  const c = recorded[i];
  const e = engine.records[i];
  const same = c && e && JSON.stringify(c.call) === JSON.stringify(e.call) && (c.threw ?? null) === e.threw &&
    (e.threw !== null || c.returned === e.returned) && c.errorCode === e.errorCode;
  if (!same) {
    mismatch++;
    if (mismatch <= 10) console.log(`  #${i} MCP ${JSON.stringify(c ?? null).slice(0, 160)} | engine ${JSON.stringify(e ? [e.call, e.returned, e.threw, e.errorCode] : null)}`);
  }
}
const engineFailing = engine.records.filter((r) => r.log.some((l) => l.type === "3" || l.type === "4") || r.threw).length;

console.log(`recorded ${recorded.length} calls, engine ${engine.records.length}; per-call mismatches: ${mismatch}`);
console.log(`finish: verdict ${fin.verdict}, sco_ended ${fin.sco_ended}, settled ${fin.settled} after ${fin.waited_ms} ms, failing ${fin.failing_calls}, text ${finRes.textLength} chars`);
console.log(`engine: verdict ${engine.verdict}, failing ${engineFailing}`);
if (fin.notes.length) console.log(`notes: ${fin.notes.join(" | ")}`);

let ok = mismatch === 0 && fin.settled === true && finRes.textLength < 60000;
if (m.expect === "engine") ok = ok && fin.verdict === engine.verdict && fin.failing_calls === engineFailing;
else ok = ok && fin.verdict === "NON-CONFORMANT" && !fin.finished && fin.notes.some((n: string) => /End SCO/.test(n));
console.log(ok ? "MATCH" : "MISMATCH");
proc.stdin.end();
process.exit(ok ? 0 : 1);
