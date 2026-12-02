/**
 * End-to-end check of the built in-browser checker (port/site), in real headless Chrome, with no
 * test dependencies: Chrome is driven over the DevTools protocol with Node's built-in WebSocket.
 *
 * The site is served under /scorm12-conformance-port/, the same prefix GitHub Pages uses, from a
 * fresh browser profile (so the first course runs with no service worker installed yet). Every mode
 * runs in the same tab; each one after the first starts from "Test another course" (a page reload).
 *
 * Modes, in order:
 *   good          Course that finishes when "Complete lesson" is clicked: per-call and verdict equal to the engine.
 *   unload        Calls LMSFinish only from pagehide/unload; End course must let it finish: equal to the engine.
 *   noend-check   Same course, results read WITHOUT the unload having run is impossible in the page (End
 *                 course always unloads), so this mode instead checks a course that never calls LMSFinish:
 *                 verdict NON-CONFORMANT with "LMSFinish() was never called".
 *   nested        The good course zipped inside a folder: packaging problem reported, test still runs.
 *   files         Course that fetches awkward file names, a byte range, HEAD, and a missing file: the service
 *                 worker's answers are checked, and the missing file must appear in the results.
 *   replay        The 4,340 calls of the original applet's live run: compared call by call with
 *                 oracle/live/out/live-result.json (and with the engine), plus the planted-difference check.
 * Finally: every network request the browser made must be to the test server (nothing to other sites).
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/checker-e2e.ts [--url <deployed site URL>]
 *   Without --url it builds nothing: run scripts/build-web.ts first. With --url (e.g. the GitHub Pages
 *   address) the same modes run against the deployed site.
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, readFileSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { basename, join, dirname, extname, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { runApiScript, validateScript, type ScriptCall, type CallRecord } from "../../mcp/engine.ts";
import { buildGood, buildUnload, GOOD_CALLS, UNLOAD_CALLS, writeCourse } from "../../mcp/verify/fixtures.ts";
import { writeReplayPackage, compare, type LiveRecord, type LiveCall } from "../../mcp/verify/live-replay.ts";
import { zipDir } from "./zipdir.ts";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { BASE_FILES, BASE_MANIFEST } from "../../oracle/cp-corpus.ts";
import { writeZip, zipOf } from "../../oracle/zip-writer.ts";
import { runPifTest } from "../../src/cp/manifest-test.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";
import { CP_TEMPDIR, STAND_IN_FOLDER, lines, packageVerdictLine, type Line } from "../../mcp/package-report.ts";
import { packageScoResult } from "../../mcp/report.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const out = join(here, "out");
const urlArg = process.argv.indexOf("--url");
const deployed = urlArg > 0 ? process.argv[urlArg + 1] : null;
const PREFIX = "/scorm12-conformance-port/";

// ------------------------------------------------------------------ fixtures

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const zips: Record<string, string> = {};
function fixture(name: string, build: (dir: string) => void, prefix = ""): void {
  const d = join(out, name);
  build(d);
  zips[name] = join(out, name + ".zip");
  zipDir(d, zips[name], prefix);
}
fixture("good", buildGood);
fixture("unload", buildUnload);
fixture("nested", buildGood, "my-course/");
const NOFINISH_CALLS: ScriptCall[] = [["LMSInitialize", ""], ["LMSSetValue", "cmi.core.lesson_status", "completed"], ["LMSCommit", ""]];
fixture("nofinish", (d) => writeCourse(d, "Never finishes", `<p>Never calls LMSFinish.</p>
<script>
function findAPI(w) { var n = 0; while (w && n < 10) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; n++; } return null; }
var api = findAPI(window.parent);
api.LMSInitialize("");
api.LMSSetValue("cmi.core.lesson_status", "completed");
api.LMSCommit("");
</script>`));
fixture("files", (d) => {
  writeCourse(d, "Files and ranges", `<p id="out">checking</p>
<script>
function findAPI(w) { var n = 0; while (w && n < 10) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; n++; } return null; }
var api = findAPI(window.parent);
api.LMSInitialize("");
window.__checks = null;
(async function () {
  var c = {};
  var r = await fetch("m\\u00e9dia [1] (final).txt"); c.awkward = [r.status, await r.text()];
  r = await fetch("media.bin", { headers: { Range: "bytes=2-5" } }); c.range = [r.status, r.headers.get("content-range"), await r.text()];
  r = await fetch("media.bin", { headers: { Range: "bytes=-3" } }); c.suffix = [r.status, await r.text()];
  r = await fetch("media.bin", { headers: { Range: "bytes=50-60" } }); c.unsatisfiable = [r.status];
  r = await fetch("media.bin", { method: "HEAD" }); c.head = [r.status, r.headers.get("content-type")];
  r = await fetch("100%25.html"); c.percent = [r.status, await r.text()];
  r = await fetch("img/missing.png"); c.missing = [r.status];
  c.query = location.search;
  window.__checks = c;
  document.getElementById("out").textContent = JSON.stringify(c);
  api.LMSFinish("");
})();
</script>`);
  writeFileSync(join(d, "lesson", "m\u00e9dia [1] (final).txt"), "awkward ok");
  writeFileSync(join(d, "lesson", "media.bin"), "0123456789");
  writeFileSync(join(d, "lesson", "100%.html"), "percent ok");
  const m = join(d, "imsmanifest.xml");
  writeFileSync(m, readFileSync(m, "utf8").replace('href="lesson/index.html"', 'href="lesson/index.html?mode=check&amp;x=1"'));
});
// Content Package fixtures: the corpus' base package (oracle/cp-corpus.ts), which passes the original's
// manifest checks, cut to one SCO whose page runs a fixed script, so the page can complete the verdict
const sco = (body: string): string => `<html><head><title>SCO</title></head><body><p>one SCO</p>
<script>
function findAPI(w) { var n = 0; while (w && n < 10) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; n++; } return null; }
var api = findAPI(window.parent);
${body}
document.title = "SCO-DONE";
</script></body></html>
`;
const ONE_SCO_MANIFEST = BASE_MANIFEST
  .replace(/\s*<item identifier="ITEM2"[\s\S]*?<\/item>/, "")
  .replace(/\s*<resource identifier="RES2"[\s\S]*?<\/resource>/, "");
if (ONE_SCO_MANIFEST === BASE_MANIFEST || /RES2|ITEM2/.test(ONE_SCO_MANIFEST)) throw new Error("the one-SCO manifest was not made");
const oneSco = (body: string, extra: Record<string, string | Uint8Array> = {}): Uint8Array =>
  zipOf({ "imsmanifest.xml": ONE_SCO_MANIFEST, "sco1.htm": sco(body), "shared/api.js": BASE_FILES["shared/api.js"]!, ...extra });
const CLEAN = `api.LMSInitialize(""); api.LMSSetValue("cmi.core.lesson_status", "completed"); api.LMSFinish("");`;
function cpFixture(name: string, zip: Uint8Array): void {
  zips[name] = join(out, name + ".zip");
  writeFileSync(zips[name], zip);
}
cpFixture("cp-clean", oneSco(CLEAN));
// SCO-RTE1 from the run-time test, yet a failed line (write/cmi.core.nonexistent among the recorded scenarios)
cpFixture("cp-failed-line", oneSco(`api.LMSInitialize(""); api.LMSSetValue("cmi.core.nonexistent", "x"); api.LMSSetValue("cmi.core.lesson_status", "completed"); api.LMSFinish("");`));
cpFixture("cp-no-finish", oneSco(`api.LMSInitialize(""); api.LMSSetValue("cmi.core.lesson_status", "completed");`));
// a macOS resource fork: the course reader leaves it out, the original's extraction writes it
cpFixture("cp-macosx", oneSco(CLEAN, { "__MACOSX/._sco1.htm": "fork" }));
// two names Windows may or may not take for one (k and the Kelvin sign): the port refuses to replay the
// extraction (as px-fold-kelvin); the course reader takes them as two files, and the course itself is fine
cpFixture("cp-refused", oneSco(CLEAN, { "k.htm": "<html>k</html>\n", "K.htm": "<html>kelvin</html>\n" }));
cpFixture("cp-two-scos", zipOf({ "imsmanifest.xml": BASE_MANIFEST, ...BASE_FILES }));
// every entry's deflate stream followed by 3 bytes: Java reads it; Chrome's decompressor does not
cpFixture("cp-trailing", writeZip([["imsmanifest.xml", ONE_SCO_MANIFEST], ["sco1.htm", sco(CLEAN)]].map(([n, d]) => {
  const packed = deflateRawSync(Buffer.from(d!, "utf8"));
  return { name: n!, data: d!, stored: new Uint8Array([...packed, 1, 2, 3]) };
})));

const liveDir = join(port, "oracle", "live", "out");
const liveCalls: unknown[][] = JSON.parse(readFileSync(join(liveDir, "live-calls.json"), "utf8"));
const live: LiveRecord = JSON.parse(readFileSync(join(liveDir, "live-result.json"), "utf8"));
fixture("replay", (d) => writeReplayPackage(d, liveCalls));

// ------------------------------------------------------------------ static server for site/

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".ico": "image/x-icon" };
let base = deployed ?? "";
let server: ReturnType<typeof createServer> | null = null;
if (!deployed) {
  const site = join(port, "site");
  if (!existsSync(join(site, "index.html"))) { console.error("site/ not built: run scripts/build-web.ts first"); process.exit(2); }
  server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0]);
    if (!path.startsWith(PREFIX)) { res.writeHead(404).end(); return; }
    let file = resolve(site, "." + path.slice(PREFIX.length - 1));
    if (file !== site && !file.startsWith(site + sep)) { res.writeHead(403).end(); return; }
    if (path.endsWith("/")) file = join(file, "index.html");
    if (!existsSync(file)) { res.writeHead(404).end("not found"); return; }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  await new Promise<void>((ok) => server!.listen(0, "127.0.0.1", () => ok()));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}${PREFIX}`;
}

// ------------------------------------------------------------------ Chrome over the DevTools protocol

const chromePaths = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const chromePath = process.env.CHROME ?? chromePaths.find((p) => existsSync(p));
if (!chromePath) { console.error("no Chrome or Edge found (set CHROME)"); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), "scorm12-checker-e2e-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });

let chromeExit: string | null = null;
// on Windows the process started can hand the browser on and exit with 0; only a failure exit means a crash
chrome.on("exit", (code, signal) => { if (code !== 0) chromeExit = `code ${code}, signal ${signal}`; });

/** A cold start on a CI runner has taken over 10 s, so wait 30; stop at once if Chrome fails instead. */
async function devtoolsPort(): Promise<number> {
  const f = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 300; i++) {
    if (existsSync(f)) { const n = Number(readFileSync(f, "utf8").split("\n")[0]); if (n) return n; }
    if (chromeExit) throw new Error(`Chrome exited before it was ready (${chromeExit})`);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Chrome did not start within 30 s");
}
const dtPort = await devtoolsPort();
const targets = (await (await fetch(`http://127.0.0.1:${dtPort}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
const ws = new WebSocket(targets.find((t) => t.type === "page")!.webSocketDebuggerUrl);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
let nextId = 1;
const waiting = new Map<number, { ok: (v: any) => void; fail: (e: Error) => void }>();
const requests: string[] = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(String(ev.data));
  if (msg.id && waiting.has(msg.id)) {
    const w = waiting.get(msg.id)!;
    waiting.delete(msg.id);
    if (msg.error) w.fail(new Error(JSON.stringify(msg.error))); else w.ok(msg.result);
  } else if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
};
function cdp(method: string, params: Record<string, unknown> = {}): Promise<any> {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((ok, fail) => waiting.set(id, { ok, fail }));
}
async function js<T = unknown>(expr: string): Promise<T> {
  const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page error in ${expr}: ${JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)}`);
  return r.result.value as T;
}
async function until<T>(expr: string, what: string, ms = 60000): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await js<T>(expr).catch(() => null);
    if (v) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`timed out waiting for ${what}`);
}
await cdp("Page.enable");
await cdp("Network.enable");
await cdp("Network.setCacheDisabled", { cacheDisabled: true });

let first = true;
/** Opens a zip in a fresh page; returns the course reader's error, or null when the course is ready. */
async function openZip(zip: string): Promise<string | null> {
  // "Test another course" (a reload) from the results page, as a person would; from anywhere else a fresh load
  if (!first && (await js<boolean>(`document.getElementById("again").offsetParent !== null`))) await js(`document.getElementById("again").click()`);
  else await cdp("Page.navigate", { url: base });
  first = false;
  await new Promise((r) => setTimeout(r, 300));
  await until(`document.readyState === "complete" && window.scormChecker && scormChecker.state().phase === "choose"`, "checker page");
  const doc = await cdp("DOM.getDocument");
  const input = await cdp("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "#file" });
  await cdp("DOM.setFileInputFiles", { nodeId: input.nodeId, files: [zip] });
  await until(`scormChecker.state().phase === "ready" || (document.getElementById("message").className.includes("error") && document.getElementById("message").textContent)`, "package to open");
  const phase = await js<string>(`scormChecker.state().phase`);
  return phase === "ready" ? null : js<string>(`document.getElementById("message").textContent`);
}
async function openCourse(zip: string): Promise<void> {
  const refused = await openZip(zip);
  if (refused !== null) throw new Error("package refused: " + refused);
  await js(`document.getElementById("start").click()`);
}
/** the page's Content Package result once its test has run (and, after a run-time test, once it has tried to complete) */
async function cpSettled(afterRun: boolean): Promise<any> {
  return until<any>(`(function () { var c = scormChecker.contentPackage(); if (!c || c.status === "running") return null;
    if (${afterRun} && c.status === "checked" && c.verdict_withheld !== null && c.completion === null) return null; return c; })()`, "the Content Package test");
}
async function endAndResults(): Promise<any> {
  await js(`document.getElementById("end").click()`);
  await until(`scormChecker.state().phase === "done"`, "results");
  return js(`scormChecker.results()`);
}
const inFrame = (expr: string) => `(function () { var w = document.getElementById("sco").contentWindow; return w && w.document && (${expr}); })()`;

// ------------------------------------------------------------------ comparisons

const failures: string[] = [];
function check(cond: boolean, msg: string): void { if (!cond) failures.push(msg); console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`); }

setJavaProfile("8");
/** the port's own run (Node's zlib) of a zip, as the page runs it: the stand-in folders, aggregation */
function nodeCp(zip: string, scoVerdict: boolean | null): { screen: Line[]; verdict: string | null; scos: string[] } {
  const r = runPifTest({
    zip: new Uint8Array(readFileSync(zip)), zipName: basename(zip), inflate: (raw) => new Uint8Array(inflateRawSync(raw)),
    pifType: "aggregation", scoVerdict, rootDir: STAND_IN_FOLDER, tsDir: CP_TEMPDIR,
  });
  const screen = lines(r.applet);
  return { screen, verdict: scoVerdict === null && r.scoCount > 0 ? null : (packageVerdictLine(screen)?.text ?? null), scos: r.jsCalls.filter((c) => c[0] === "addTestSCO").map((c) => c[1]!) };
}
/** the panel as a person sees it: shown, every screen line rendered, no pass or fail mark of any kind */
async function cpPanel(name: string, c: any, zip: string, scoVerdict: boolean | null): Promise<{ status: string; scos: string[] }> {
  const want = nodeCp(zip, scoVerdict);
  check(JSON.stringify(c.screen) === JSON.stringify(want.screen), `${name}: the page's Content Package screen log equals the port's run in Node (${c.screen.length} lines)`);
  check(JSON.stringify(c.scos.map((s: any) => s.launch_line)) === JSON.stringify(want.scos), `${name}: the same SCO list (${JSON.stringify(want.scos)})`);
  const dom = await js<any>(`({ shown: !document.getElementById("cp").hidden, rendered: document.querySelectorAll("#cp-screen li").length,
    marks: document.querySelectorAll("#cp .good, #cp .bad, #cp .verdict").length, status: document.getElementById("cp-status").textContent,
    scos: [...document.querySelectorAll("#cp-scos li")].map((li) => li.textContent),
    placeholders: [...document.querySelectorAll("#cp-screen li")].filter((li) => /<(ts|pkg)>\\//.test(li.textContent)).length })`);
  check(dom.shown && dom.rendered === want.screen.length && dom.marks === 0, `${name}: panel shown, all ${want.screen.length} screen lines rendered, no pass or fail mark (${dom.marks} marks)`);
  // a launch line in the log is "<ts>//PackageImport/..." as text; read as HTML, "<ts>" would be a tag and vanish
  const bare = want.screen.filter((l) => /^<(ts|pkg)>\//.test(l.text)).length;
  check(dom.placeholders === bare, `${name}: the ${bare} log line(s) that start with a path placeholder show it as text (${dom.placeholders})`);
  return dom;
}

function sameAsEngine(name: string, r: any, calls: ScriptCall[]): void {
  const eng = runApiScript(calls);
  check(r.calls.length === eng.records.length, `${name}: ${r.calls.length} calls recorded, engine ${eng.records.length}`);
  let diffs = 0;
  eng.records.forEach((e: CallRecord, i: number) => {
    const c = r.calls[i];
    const same = c && c.method === e.call[0] && c.returned === e.returned && (c.threw === null) === (e.threw === null) && c.errorCode === e.errorCode &&
      JSON.stringify(c.log.map((l: any) => [l.type, l.message])) === JSON.stringify(e.log.map((l) => [l.type, l.message]));
    if (!same) { diffs++; if (diffs <= 3) console.log(`    call ${i} differs: page ${JSON.stringify(c)?.slice(0, 300)} engine ${JSON.stringify(e).slice(0, 300)}`); }
  });
  check(diffs === 0, `${name}: every call equal to the engine (return, exception, error code, log lines)`);
  check(r.verdict === (eng.verdict ?? "NON-CONFORMANT"), `${name}: verdict ${r.verdict} equals the engine's ${eng.verdict}`);
}

try {
  console.log(`checker at ${base}`);

  console.log("good");
  await openCourse(zips.good);
  await until(inFrame(`w.document.getElementById("done")`), "good course to load");
  await js(inFrame(`w.document.getElementById("done").click()`));
  let r = await endAndResults();
  sameAsEngine("good", r, GOOD_CALLS);
  check(r.conformant === true && r.packaging_problems.length === 0, "good: conformant, no packaging problems");
  check(await js<string>(`document.getElementById("verdict-headline").textContent`) === "SCO run-time test: conformant", "good: the run-time verdict is labeled as the SCO run-time test's");
  // the fixture has no SCO the original counts (its minimal manifest fails a check), so the original prints its verdict at once
  let cpr = await cpSettled(true);
  let panel = await cpPanel("good", cpr, zips.good, null);
  check(cpr.original_verdict === "The Package is Non-Conformant." && nodeCp(zips.good, null).verdict === cpr.original_verdict && panel.status.includes("The original suite prints: The Package is Non-Conformant."),
    `good: the original's own package line, shown as printed (${cpr.original_verdict})`);

  console.log("unload");
  await openCourse(zips.unload);
  await until(`scormChecker.state().calls >= 8`, "unload course load-time calls");
  r = await endAndResults();
  sameAsEngine("unload", r, UNLOAD_CALLS);
  check(r.finished === true, "unload: End course let the course call LMSFinish from its unload handler");

  console.log("never finishes");
  await openCourse(zips.nofinish);
  await until(`scormChecker.state().calls >= 3`, "nofinish calls");
  r = await endAndResults();
  check(r.verdict === "NON-CONFORMANT" && /never called/.test(r.basis), "nofinish: NON-CONFORMANT, LMSFinish() was never called");
  check(r.calls.length === NOFINISH_CALLS.length, `nofinish: ${r.calls.length} calls recorded`);

  console.log("nested");
  await openCourse(zips.nested);
  await until(inFrame(`w.document.getElementById("done")`), "nested course to load");
  await js(inFrame(`w.document.getElementById("done").click()`));
  r = await endAndResults();
  check(r.packaging_problems.some((p: string) => p.includes('inside the folder "my-course/"')), "nested: packaging problem names the folder");
  sameAsEngine("nested", r, GOOD_CALLS);

  console.log("files");
  await openCourse(zips.files);
  const c = await until<any>(inFrame(`w.__checks`), "file checks");
  check(JSON.stringify(c.awkward) === JSON.stringify([200, "awkward ok"]), `files: name with accent, space, brackets, parentheses served (${JSON.stringify(c.awkward)})`);
  check(JSON.stringify(c.range) === JSON.stringify([206, "bytes 2-5/10", "2345"]), `files: byte range answered 206 (${JSON.stringify(c.range)})`);
  check(JSON.stringify(c.suffix) === JSON.stringify([206, "789"]), `files: suffix range (${JSON.stringify(c.suffix)})`);
  check(c.unsatisfiable[0] === 416, `files: unsatisfiable range answered 416 (${c.unsatisfiable[0]})`);
  check(c.head[0] === 200 && c.head[1] === "application/octet-stream", `files: HEAD (${JSON.stringify(c.head)})`);
  check(JSON.stringify(c.percent) === JSON.stringify([200, "percent ok"]), `files: a file literally named 100%.html (${JSON.stringify(c.percent)})`);
  check(c.missing[0] === 404, "files: missing file answered 404");
  check(c.query === "?mode=check&x=1", `files: the manifest's query string reached the course (${c.query})`);
  await until(`scormChecker.state().finished`, "files course to finish");
  r = await endAndResults();
  check(r.missing_files.includes("lesson/img/missing.png"), `files: missing file listed in the results (${JSON.stringify(r.missing_files)})`);

  console.log("replay (4,340 calls of the original's live run)");
  await openCourse(zips.replay);
  await until(inFrame(`w.document.title === "REPLAY-DONE"`), "replay to finish", 10 * 60 * 1000);
  r = await endAndResults();
  const recorded = r.calls.map((i: any) => ({ method: i.method, returned: i.returned, threw: i.threw, log: i.log }));
  const real = compare(recorded, live.results, liveCalls);
  check(real.diffs.length === 0, `replay: ${recorded.length} calls, ${real.diffs.length} differ from the original's live record`);
  for (const d of real.diffs.slice(0, 5)) console.log(`    ${JSON.stringify(d).slice(0, 300)}`);
  const logLines = recorded.reduce((n: number, i: any) => n + i.log.length, 0);
  check(logLines === 16924, `replay: ${logLines} log entries (original: 16,924)`);
  const mutated: LiveCall[] = JSON.parse(JSON.stringify(live.results));
  const logIdx = mutated.findIndex((x, i) => i > 100 && x.log.length > 0 && x.thr === null);
  mutated[logIdx].log[0] = [mutated[logIdx].log[0][0], mutated[logIdx].log[0][1] + " (altered)"];
  const retIdx = mutated.findIndex((x, i) => i > logIdx && x.thr === null && x.ret !== null);
  mutated[retIdx].ret = mutated[retIdx].ret + "x";
  const thrIdx = mutated.findIndex((x, i) => i > retIdx && x.thr === null);
  mutated[thrIdx].thr = "java.lang.Planted";
  const planted = compare(recorded, mutated, liveCalls).diffs.map((d) => d.index).sort((a, b) => a - b);
  check(JSON.stringify(planted) === JSON.stringify([logIdx, retIdx, thrIdx].sort((a, b) => a - b)), `replay: planted differences at ${logIdx}, ${retIdx}, ${thrIdx} all caught, nothing else (${JSON.stringify(planted)})`);
  sameAsEngine("replay", r, validateScript(liveCalls));

  // ---------------------------------------------------------------- Content Package test routes
  const CONFORMANT_LINE = "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant";
  const runOneSco = async (name: string): Promise<{ r: any; c: any }> => {
    await js(`document.getElementById("start").click()`);
    await until(inFrame(`w.document.title === "SCO-DONE"`), `${name} SCO to run`);
    const res = await endAndResults();
    return { r: res, c: await cpSettled(true) };
  };

  console.log("content package: one SCO, clean run");
  check(await openZip(zips["cp-clean"]!) === null, "cp-clean: the course opens");
  cpr = await cpSettled(false);
  panel = await cpPanel("cp-clean before the run", cpr, zips["cp-clean"]!, null);
  check(cpr.verdict_withheld !== null && cpr.original_verdict === null && panel.status.includes("No package verdict"), `cp-clean: no verdict before the SCO test (${cpr.verdict_withheld})`);
  check(panel.scos.length === 1 && panel.scos[0]!.includes(cpr.scos[0].launch_line) && cpr.scos[0].launch_line.includes("<ts>"), `cp-clean: the SCO's launch line rendered as text, placeholder kept (${panel.scos[0]})`);
  let run = await runOneSco("cp-clean");
  check(run.c.completion?.sco_result?.passed === true, `cp-clean: the SCO test counts as passed by the original page's rule (${JSON.stringify(run.c.completion?.sco_result)})`);
  check(run.c.original_verdict === CONFORMANT_LINE && nodeCp(zips["cp-clean"]!, true).verdict === CONFORMANT_LINE, `cp-clean: completed with the original's line for a passed SCO test (${run.c.original_verdict})`);
  panel = await cpPanel("cp-clean after the run", run.c, zips["cp-clean"]!, true);
  check(panel.status.includes(`The original suite prints: ${CONFORMANT_LINE}`) && panel.status.includes("not ADL certification"), "cp-clean: shown as the original's line, with its certification caveat, in the neutral panel");

  console.log("content package: one SCO, run-time verdict conformant, yet a failed line");
  check(await openZip(zips["cp-failed-line"]!) === null, "cp-failed-line: the course opens");
  run = await runOneSco("cp-failed-line");
  const written = [...run.r.calls.flatMap((i: any) => i.log), ...run.r.session_log];
  check(run.r.conformant === true && packageScoResult(written, run.r.finished).passed === false, `cp-failed-line: the run-time verdict is ${run.r.verdict}, yet the original page's rule fails the SCO test`);
  check(run.c.completion?.sco_result?.passed === false && run.c.original_verdict === "The Package is Non-Conformant." && nodeCp(zips["cp-failed-line"]!, false).verdict === run.c.original_verdict,
    `cp-failed-line: completed as the original would: "${run.c.original_verdict}"`);
  await cpPanel("cp-failed-line after the run", run.c, zips["cp-failed-line"]!, false);

  console.log("content package: one SCO that never finishes");
  check(await openZip(zips["cp-no-finish"]!) === null, "cp-no-finish: the course opens");
  run = await runOneSco("cp-no-finish");
  check(run.c.completion?.sco_result?.passed === null && run.c.original_verdict === null && /LMSFinish never succeeded/.test(run.c.completion?.why_not ?? ""),
    `cp-no-finish: no verdict; the person's choice in the original is named (${run.c.completion?.why_not?.slice(0, 60)})`);

  console.log("content package: served files differ from the original's extraction");
  check(await openZip(zips["cp-macosx"]!) === null, "cp-macosx: the course opens");
  run = await runOneSco("cp-macosx");
  check(run.c.original_verdict === null && /not exactly the files/.test(run.c.completion?.why_not ?? "") && run.c.completion.why_not.includes("__MACOSX/._sco1.htm"),
    `cp-macosx: not completed, naming the file (${run.c.completion?.why_not})`);

  console.log("content package: refused, course still tested");
  check(await openZip(zips["cp-refused"]!) === null, "cp-refused: the course opens");
  cpr = await cpSettled(false);
  const refusedStatus = await js<string>(`document.getElementById("cp-status").textContent`);
  check(cpr.status === "not checked" && cpr.reason.startsWith("a file name lookup Windows may answer either way") && refusedStatus.startsWith("Not checked: a file name lookup Windows may answer either way"),
    `cp-refused: not checked, with the reason (${cpr.reason})`);
  run = await runOneSco("cp-refused");
  check(run.r.finished === true && run.r.conformant === true, `cp-refused: the run-time test ran all the same (${run.r.verdict})`);

  console.log("content package: two SCOs");
  check(await openZip(zips["cp-two-scos"]!) === null, "cp-two-scos: the course opens");
  cpr = await cpSettled(false);
  panel = await cpPanel("cp-two-scos", cpr, zips["cp-two-scos"]!, null);
  check(panel.scos.length === 2 && cpr.sco_count === 2 && /each of its 2 SCOs/.test(panel.status), `cp-two-scos: both SCOs listed; the page says it cannot complete the verdict (${panel.status.slice(0, 80)})`);
  await js(`document.getElementById("start").click()`);
  await new Promise((r) => setTimeout(r, 1500));
  await endAndResults();
  cpr = await cpSettled(true);
  check(cpr.original_verdict === null && /each of its 2 SCOs/.test(cpr.completion?.why_not ?? ""), "cp-two-scos: still no verdict after the run-time test");

  console.log("content package: bytes after the deflate streams");
  const readerError = await openZip(zips["cp-trailing"]!);
  cpr = await cpSettled(false);
  const trailingStatus = await js<string>(`document.getElementById("cp-status").textContent`);
  check(cpr.status === "not checked" && cpr.reason.startsWith("a deflate stream this browser's decompressor rejects") && !/damaged or cut-off/.test(trailingStatus),
    `cp-trailing: not checked; the stream is not called damaged (${cpr.reason.slice(0, 70)})`);
  check(readerError !== null && readerError.includes("may be damaged, or have extra bytes after its data"), `cp-trailing: the course reader does not call the zip damaged either (${readerError})`);

  // A browser whose decompressor returns what it could read of a stream, without an error, would make the page
  // print a full log where the original stops partway. Planted here as such a decompressor (half the output,
  // never an error); the page must refuse every zip, and the run-time test must run all the same.
  console.log("content package: a decompressor that cuts output short without an error");
  const lenient = await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
    const Native = DecompressionStream;
    window.DecompressionStream = class {
      constructor(format) {
        const chunks = [];
        const t = new TransformStream({
          transform(c) { chunks.push(c); },
          async flush(ctl) {
            const out = [];
            try {
              const r = new Blob(chunks).stream().pipeThrough(new Native(format)).getReader();
              for (;;) { const { done, value } = await r.read(); if (done) break; out.push(...value); }
            } catch (e) { /* the planted fault: no error */ }
            ctl.enqueue(new Uint8Array(out.slice(0, Math.ceil(out.length / 2))));
          },
        });
        this.readable = t.readable;
        this.writable = t.writable;
      }
    };
  })();` });
  check(await openZip(zips["cp-clean"]!) === null, "lenient decompressor: the course opens (its entries are stored)");
  cpr = await cpSettled(false);
  const lenientStatus = await js<string>(`document.getElementById("cp-status").textContent`);
  check(cpr.status === "not checked" && cpr.reason.startsWith("this browser's decompressor did not pass the page's check") && /wrong bytes for a known stream/.test(cpr.reason)
    && /no error for a cut-off stream/.test(cpr.reason) && lenientStatus.startsWith("Not checked: this browser's decompressor"),
  `lenient decompressor: every zip refused, naming what failed (${cpr.status}: ${String(cpr.reason).slice(0, 120)})`);
  run = await runOneSco("cp-clean (lenient decompressor)");
  check(run.r.finished === true && run.r.conformant === true && run.c.original_verdict === null, `lenient decompressor: the run-time test ran all the same, and no package verdict (${run.r.verdict})`);
  await cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier: lenient.identifier });

  console.log("network");
  const origin = new URL(base).origin;
  const foreign = [...new Set(requests.filter((u) => !u.startsWith(origin) && !/^(data|blob|about|chrome):/.test(u)))];
  check(foreign.length === 0, `every request went to ${origin} (${requests.length} requests${foreign.length ? "; other sites: " + foreign.join(", ") : ""})`);
} catch (e) {
  failures.push(e instanceof Error ? e.message : String(e));
  console.log(`  FAIL ${failures[failures.length - 1]}`);
} finally {
  ws.close();
  chrome.kill();
  server?.close();
  await new Promise((r) => setTimeout(r, 500));
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
}
console.log(failures.length ? `\nFAILED: ${failures.length} check(s)` : "\nALL CHECKS PASSED");
process.exit(failures.length ? 1 : 0);
