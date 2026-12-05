/**
 * End-to-end check of the packed Claude Desktop extension (dist/scorm12-conformance-<version>.mcpb).
 *
 * The bundle is unpacked with the official mcpb CLI into an empty temporary folder, and the server is
 * started exactly as its manifest says (command, args with ${__dirname}, env), except that
 * SCORM12_OPEN_BROWSER is set to 0 so the test does not open the user's own browser. Headless Chrome
 * plays the person: it opens the harness page and goes through each course.
 *
 * Checks:
 *   - tools/list from the compiled server names exactly the tools the manifest lists
 *   - check_content_package (a zip and one of ADL's sample courses as a folder) and check_metadata, compiled,
 *     return what the source tree's tools return
 *   - the harness page loads its compiled .js modules (no .ts request, no 404, nothing from other sites)
 *   - good, unload, unload-noend and the 4,340-call replay: per-call results and verdict equal to the
 *     engine (unload-noend: NON-CONFORMANT with the End SCO note), replay also equal to the original's
 *     live record
 *
 * Usage: node --experimental-strip-types --no-warnings mcp/verify/bundle-e2e.ts   (after npm run build:mcpb)
 */
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, readdirSync, mkdtempSync, rmSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { runApiScript, validateScript, type ScriptCall } from "../engine.ts";
import { buildGood, buildUnload, GOOD_CALLS, UNLOAD_CALLS, UNLOAD_LOAD_CALLS } from "./fixtures.ts";
import { writeReplayPackage, compare, type LiveRecord } from "./live-replay.ts";
import { launchChrome } from "./cdp.ts";
import { checkContentPackage, checkMetadata } from "../conformance.ts";
import { buildCorpus } from "../../oracle/cp-corpus.ts";
import { buildPifCorpus } from "../../oracle/cp-pif-corpus.ts";
import { buildMdCorpus } from "../../oracle/md-corpus.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const dist = join(port, "dist");
const version: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;
const bundleName = `scorm12-conformance-${version}.mcpb`;
if (!readdirSync(dist).includes(bundleName)) { console.error(`${bundleName} not in dist/: run npm run build:mcpb first`); process.exit(2); }
const work = mkdtempSync(join(tmpdir(), "scorm12-bundle-e2e-"));
const unpacked = join(work, "bundle");
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["-y", "@anthropic-ai/mcpb@2.1.2", "unpack", join(dist, bundleName), unpacked], { stdio: "ignore", shell: process.platform === "win32" });
const manifest = JSON.parse(readFileSync(join(unpacked, "manifest.json"), "utf8"));
const cfg = manifest.server.mcp_config;
const args: string[] = cfg.args.map((a: string) => a.replaceAll("${__dirname}", unpacked));
if (cfg.command !== "node") throw new Error(`unexpected command ${cfg.command}`);

const failures: string[] = [];
function check(cond: boolean, msg: string): void { if (!cond) failures.push(msg); console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`); }

const proc = spawn(process.execPath, args, { stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, ...cfg.env, SCORM12_OPEN_BROWSER: "0" } });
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
async function tool(name: string, a: unknown): Promise<any> {
  const r = await rpc("tools/call", { name, arguments: a });
  if (r.result.isError) throw new Error(`${name}: ${r.result.content[0].text}`);
  return r.result.structuredContent;
}

const browser = await launchChrome();
const { cdp, js, until } = browser;
const inFrame = (expr: string) => `(function () { var w = document.getElementById("sco").contentWindow; return w && w.document && (${expr}); })()`;

async function allCalls(sessionId: string): Promise<any[]> {
  const out: any[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page = await tool("get_sco_log", { session_id: sessionId, offset, limit: 1000, verbose: true });
    out.push(...page.calls);
    offset = page.next_offset;
  }
  return out;
}
function sameAsEngine(name: string, recorded: any[], fin: any, calls: ScriptCall[]): void {
  const eng = runApiScript(calls);
  let diffs = 0;
  for (let i = 0; i < Math.max(recorded.length, eng.records.length); i++) {
    const c = recorded[i];
    const e = eng.records[i];
    const same = c && e && JSON.stringify(c.call) === JSON.stringify(e.call) && (c.threw ?? null) === e.threw &&
      (e.threw !== null || c.returned === e.returned) && c.errorCode === e.errorCode;
    if (!same && ++diffs <= 3) console.log(`    #${i} bundle ${JSON.stringify(c ?? null).slice(0, 200)} engine ${JSON.stringify(e ? [e.call, e.returned, e.threw, e.errorCode] : null)}`);
  }
  check(diffs === 0 && recorded.length === eng.records.length, `${name}: ${recorded.length} calls, all equal to the engine's ${eng.records.length}`);
  check(fin.verdict === eng.verdict, `${name}: verdict ${fin.verdict} equals the engine's ${eng.verdict}`);
}
async function run(name: string, pkgDir: string, act: () => Promise<void>, end: boolean): Promise<{ fin: any; recorded: any[]; harnessUrl: string }> {
  console.log(name);
  const start = await tool("start_sco_session", { package_path: pkgDir });
  check(start.opened_in_browser === false, `${name}: not opened in the user's browser (SCORM12_OPEN_BROWSER=0)`);
  await cdp("Page.navigate", { url: start.harness_url });
  await until(`window.scormHarness && document.getElementById("sco").contentWindow.location.href !== "about:blank"`, "harness to load the course");
  await act();
  if (end) await js(`scormHarness.endSco()`);
  if (end) {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline && !(await tool("get_sco_log", { session_id: start.session_id, limit: 1 })).sco_ended) await new Promise((r) => setTimeout(r, 200));
  }
  const fin = await tool("finish_sco_session", { session_id: start.session_id });
  return { fin, recorded: await allCalls(start.session_id), harnessUrl: start.harness_url };
}

try {
  console.log(`bundle ${bundleName} unpacked to ${unpacked}`);
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "bundle-e2e", version: "1" } });
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const listed = ((await rpc("tools/list")).result.tools as { name: string }[]).map((t) => t.name).sort();
  const declared = (manifest.tools as { name: string }[]).map((t) => t.name).sort();
  check(JSON.stringify(listed) === JSON.stringify(declared), `tools/list (${listed.join(", ")}) equals the manifest's tools`);

  // The Content Package and Meta-data tools, compiled: the same result as the source tree's on a zip, on a folder
  // (one of ADL's sample courses) and on a meta-data file. Log names carry the time of the run, so 14-digit
  // stamps are masked before comparing.
  console.log("conformance tools");
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const stampless = (v: unknown): string => JSON.stringify(v).replace(/\d{14}/g, "<time>");
  const cpWork = join(work, "conformance");
  const put = (dir: string, k: { files: Record<string, string>; filesB64?: Record<string, string> }): void => {
    for (const [p, t] of [...Object.entries(k.files).map(([p, t]) => [p, Buffer.from(t, "utf8")] as const), ...Object.entries(k.filesB64 ?? {}).map(([p, b]) => [p, Buffer.from(b, "base64")] as const)]) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
  };
  const zipCase = (await buildPifCorpus()).find((k) => k.id === "px-base")!;
  const seed = (await buildCorpus()).find((k) => k.id === "seed-LMSTestCourse01@agg")!;
  const mdCase = (await buildMdCorpus()).find((k) => k.id === "base@asset")!;
  put(join(cpWork, "zip"), zipCase);
  put(join(cpWork, "folder"), seed);
  put(join(cpWork, "md"), mdCase);
  const zipPath = join(cpWork, "zip", "course.zip");
  for (const [name, toolName, a, local] of [
    ["zip, SCO tests pending", "check_content_package", { package_path: zipPath }, () => checkContentPackage({ path: zipPath })],
    ["zip, SCO tests passed", "check_content_package", { package_path: zipPath, sco_verdict: true }, () => checkContentPackage({ path: zipPath, scoVerdict: true })],
    ["sample course folder, SCO tests failed", "check_content_package", { package_path: join(cpWork, "folder"), sco_verdict: false }, () => checkContentPackage({ path: join(cpWork, "folder"), scoVerdict: false })],
    ["meta-data file", "check_metadata", { path: join(cpWork, "md", mdCase.file), test_type: mdCase.testType }, () => checkMetadata({ path: join(cpWork, "md", mdCase.file), testType: mdCase.testType })],
  ] as const) {
    const bundled = await tool(toolName, a);
    const source = local().data;
    // a zip's sco_package_path is a new folder on every call; it must hold the same files
    const folders = [bundled.sco_package_path, source.sco_package_path] as (string | null | undefined)[];
    if (folders.every((f) => typeof f === "string") && /\.zip$/i.test(String(a.package_path ?? ""))) {
      const listing = (f: string): string => JSON.stringify(walk(f).map((p) => [relative(f, p).replace(/\\/g, "/"), readFileSync(p).toString("base64")]).sort());
      check(listing(folders[0]!) === listing(folders[1]!), `${name}: the compiled tool's sco_package_path holds the same files as the source tree's`);
      bundled.sco_package_path = source.sco_package_path = "<folder>";
    }
    check(stampless(bundled) === stampless(source), `${name}: the compiled tool's result equals the source tree's (${String(bundled.original_verdict ?? bundled.return_value ?? bundled.verdict_withheld)})`);
  }
  check((await tool("check_content_package", { package_path: zipPath, sco_verdict: true })).original_verdict === "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant", "zip, SCO tests passed: the original's Conformant line");

  const out = join(work, "courses");
  buildGood(join(out, "good"));
  let r = await run("good", join(out, "good"), async () => {
    await until(inFrame(`w.document.getElementById("done")`), "good course");
    await js(inFrame(`w.document.getElementById("done").click()`));
  }, true);
  sameAsEngine("good", r.recorded, r.fin, GOOD_CALLS);
  check(r.fin.content_package_sco_result?.passed === true, `good: content_package_sco_result.passed is true (${JSON.stringify(r.fin.content_package_sco_result)})`);
  const origin = new URL(r.harnessUrl).origin;
  const moduleRequests = browser.requests.filter((u) => u.startsWith(origin + "/m/"));
  check(moduleRequests.length > 0 && moduleRequests.every((u) => u.endsWith(".js")), `harness loaded ${moduleRequests.length} compiled .js modules and no .ts`);

  buildUnload(join(out, "unload"));
  r = await run("unload", join(out, "unload"), async () => { await new Promise((res) => setTimeout(res, 1500)); }, true);
  sameAsEngine("unload", r.recorded, r.fin, UNLOAD_CALLS);

  r = await run("unload-noend", join(out, "unload"), async () => {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if ((await js<number>(`scormHarness.state().calls`).catch(() => 0)) >= UNLOAD_LOAD_CALLS.length) break;
      await new Promise((res) => setTimeout(res, 200));
    }
  }, false);
  check(r.fin.verdict === "NON-CONFORMANT" && r.fin.notes.some((n: string) => /End SCO/.test(n)), `unload-noend: NON-CONFORMANT with the End SCO note (${r.fin.verdict})`);
  check(r.fin.content_package_sco_result?.passed === null, `unload-noend: content_package_sco_result.passed is null (${JSON.stringify(r.fin.content_package_sco_result)})`);

  const liveDir = join(port, "oracle", "live", "out");
  const liveCalls: unknown[][] = JSON.parse(readFileSync(join(liveDir, "live-calls.json"), "utf8"));
  const live: LiveRecord = JSON.parse(readFileSync(join(liveDir, "live-result.json"), "utf8"));
  writeReplayPackage(join(out, "replay"), liveCalls);
  r = await run("replay", join(out, "replay"), async () => {
    await until(inFrame(`w.document.title === "REPLAY-DONE"`), "replay to finish", 10 * 60 * 1000);
  }, true);
  sameAsEngine("replay", r.recorded, r.fin, validateScript(liveCalls));
  check(r.fin.content_package_sco_result?.passed === false, `replay: content_package_sco_result.passed is false (${JSON.stringify(r.fin.content_package_sco_result)})`);
  // The MCP output omits "threw" and "log" when there is none; compare() expects null and [].
  const asRecorded = r.recorded.map((c) => ({ method: c.call[0], returned: c.returned, threw: c.threw ?? null, log: c.log ?? [] }));
  const real = compare(asRecorded, live.results, liveCalls);
  check(real.diffs.length === 0, `replay: ${real.diffs.length} calls differ from the original's live record`);
  for (const d of real.diffs.slice(0, 3)) console.log(`    ${JSON.stringify(d).slice(0, 300)}`);
  const mutated: LiveRecord["results"] = JSON.parse(JSON.stringify(live.results));
  const logIdx = mutated.findIndex((x, i) => i > 100 && x.log.length > 0 && x.thr === null);
  mutated[logIdx].log[0] = [mutated[logIdx].log[0][0], mutated[logIdx].log[0][1] + " (altered)"];
  const retIdx = mutated.findIndex((x, i) => i > logIdx && x.thr === null && x.ret !== null);
  mutated[retIdx].ret = mutated[retIdx].ret + "x";
  const thrIdx = mutated.findIndex((x, i) => i > retIdx && x.thr === null);
  mutated[thrIdx].thr = "java.lang.Planted";
  const planted = compare(asRecorded, mutated, liveCalls).diffs.map((d) => d.index).sort((a, b) => a - b);
  const want = [logIdx, retIdx, thrIdx].sort((a, b) => a - b);
  check(JSON.stringify(planted) === JSON.stringify(want), `replay: planted differences at ${want.join(", ")} caught, nothing else (${JSON.stringify(planted)})`);

  const foreign = [...new Set(browser.requests.filter((u) => !u.startsWith(origin) && !/^(data|blob|about|chrome):/.test(u)))];
  check(foreign.length === 0, `every request went to the local server (${browser.requests.length} requests${foreign.length ? "; other sites: " + foreign.join(", ") : ""})`);
} catch (e) {
  failures.push(e instanceof Error ? e.message : String(e));
  console.log(`  FAIL ${failures[failures.length - 1]}`);
} finally {
  proc.stdin.end();
  await browser.close();
  try { rmSync(work, { recursive: true, force: true }); } catch { /* best effort */ }
}
console.log(failures.length ? `\nFAILED: ${failures.length} check(s)` : "\nALL CHECKS PASSED");
process.exit(failures.length ? 1 : 0);
