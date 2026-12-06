/**
 * The classic view's SCO Run-Time Environment test (site/classic/sco.html), driven in Chrome the way a tester
 * uses it: the identification fields, the time-out, the SCO (its folder, then its file), the learner values,
 * Launch SCO(s); the SCO runs in its own window and calls the page's API.
 *
 * Scenarios: every one of the 117 recorded runs of the original SCORTEDriver (oracle/sco-scenarios.json and
 * sco-golden.json), each played by a SCO that makes the scenario's calls in order. Per scenario it checks:
 *   - each call's return value (or the exception) is the port's own replay of the scenario with the learner
 *     values the page passes (test/replay.ts), and, where that replay is the original's record, the record
 *   - the log pane from "Starting Self Test" on shows Log.htm's lines for: the driver's two start lines, the
 *     page's two launch lines, then every call's lines, up to and including the LMSFinish that succeeds (the
 *     page's writeLogEntry drops everything after it, as the original's did)
 * The learner values: the scenarios use two sets. One is the page's own defaults but with an empty Time Limit
 * Action, which the page's list cannot give (its default is "continue,no message", as in the original), so
 * those scenarios are run with that default and compared with the original's record only where the replay
 * with it equals the record.
 *
 * Flows: Multiple SCO Test with two SCOs (the second launch's dropped and added lines); End Test with the SCO
 * still running (its later calls no longer reach the log); a SCO that never calls LMSInitialize (the
 * time-out). Once: the alerts of validateInput and Add To List, Complete Test before a launch, the front
 * page's link, the version, and that no page loads anything from another site.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/classic-sco-e2e.ts [--limit=N]   (after build-web)
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "../../mcp/verify/cdp.ts";
import type { Scenario } from "../../oracle/scenarios.ts";
import { logEntryHtml, screenText } from "../../src/log-page.ts";
import { replayScenario, type ScenarioRecord } from "../../test/replay.ts";
import { CLASSIC_IMAGES } from "../classic/log-pane.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const site = join(port, "site");
const PREFIX = "/scorm12-conformance-port/";
const limit = Number(process.argv.slice(2).find((a) => a.startsWith("--limit="))?.slice(8) ?? "0");
if (!existsSync(join(site, "classic", "sco.html")) || !existsSync(join(site, "web", "classic", "sco.js"))) {
  console.error("site/ not built (or built without classic/sco.html): run scripts/build-web.ts first");
  process.exit(2);
}

const failures: string[] = [];
function check(cond: boolean, msg: string): void {
  if (!cond) failures.push(msg);
  console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`);
}

// ------------------------------------------------------------------ static server for site/

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".gif": "image/gif", ".ico": "image/x-icon",
};
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  if (!path.startsWith(PREFIX)) { res.writeHead(404).end(); return; }
  let file = resolve(site, "." + path.slice(PREFIX.length - 1));
  if (file !== site && !file.startsWith(site + sep)) { res.writeHead(403).end(); return; }
  if (path.endsWith("/")) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const addr = server.address();
const origin = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
const base = origin + PREFIX;
const SCO_PAGE = base + "classic/sco.html";

// ------------------------------------------------------------------ driving the page

const b = await launchChrome();

/** a click that may open a window: with a user gesture, as a tester's click is */
async function gesture(expr: string): Promise<void> {
  const r = await b.cdp("Runtime.evaluate", { expression: expr, userGesture: true, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page error in ${expr}: ${JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)}`);
}

async function openScoPage(): Promise<void> {
  await b.cdp("Page.navigate", { url: SCO_PAGE });
  await b.until<boolean>("document.readyState === 'complete' && !!window.classicSco && !!document.querySelector('#logText')", "the classic SCO page");
}

/** the page's learner fields, by the order of startTest's nine values */
const FIELDS = ["f_studentid", "f_studentname", "f_creditflag", "f_lessonmodeflag", "f_launchdata", "f_commentsfromlms", "f_masteryscore", "f_maxtimeallowed", "f_timelimitaction"];
const DEFAULTS = ["User01", "Student, Joe", "credit", "normal", "", "", "", "", "continue,no message"];

/** fills the form, picks the folder and the SCO (or adds each to the list), waits until the files are served */
async function setUp(o: { files: Record<string, string>; sco: string[]; multiple?: boolean; timeout?: string; config?: string[] }): Promise<void> {
  await openScoPage();
  const ok = await b.js<boolean>(`(async () => {
    const $ = (id) => document.getElementById(id);
    $("pname").value = "Product"; $("pversion").value = "1"; $("pvname").value = "Vendor";
    $("inittimeout").value = ${JSON.stringify(o.timeout ?? "20")};
    const config = ${JSON.stringify(o.config ?? DEFAULTS)};
    ${JSON.stringify(FIELDS)}.forEach((id, i) => { $(id).value = config[i]; });
    const dt = new DataTransfer();
    for (const [path, text] of Object.entries(${JSON.stringify(o.files)})) {
      const f = new File([text], path.split("/").pop(), { type: "text/html" });
      Object.defineProperty(f, "webkitRelativePath", { value: "course/" + path });
      dt.items.add(f);
    }
    $("scofolder").files = dt.files;
    $("scofolder").dispatchEvent(new Event("change"));
    if (${o.multiple === true}) $("MultSCO").click();
    for (const s of ${JSON.stringify(o.sco)}) {
      $("scoLoc").value = "C:\\\\pkg\\\\" + s.split("/").join("\\\\");
      if (${o.multiple === true}) $("addToList").click();
    }
    return window.classicSco.served();
  })()`);
  if (!ok) throw new Error("the page did not serve the picked folder");
}

const logText = (): Promise<string> => b.js<string>(`(() => { const c = document.getElementById("logText").cloneNode(true); c.querySelectorAll(".port-note-log").forEach((n) => n.remove()); return c.textContent; })()`);

/** what the log pane must show for these lines, read by the browser's own parser */
async function shown(lines: (string | null)[]): Promise<{ text: string; imgs: number; colors: string; notShown: number }> {
  return b.js(`(() => {
    const lines = ${JSON.stringify(lines)};
    let text = "", imgs = 0, notShown = 0;
    const colors = [];
    for (const html of lines) {
      if (html === null) { notShown++; continue; }
      const d = new DOMParser().parseFromString("<!doctype html><body>" + html, "text/html");
      text += d.body.textContent;
      imgs += d.body.querySelectorAll("img").length;
      for (const f of d.body.querySelectorAll("font")) colors.push(f.getAttribute("color") ?? "");
    }
    return { text, imgs, colors: colors.join(","), notShown };
  })()`);
}
const pageLine = (t: number | string, msg: string): string => logEntryHtml(String(t), msg, CLASSIC_IMAGES);
const appletLine = (t: number | string, raw: string): string | null => {
  const text = screenText(raw);
  return text === null ? null : logEntryHtml(String(t), text, CLASSIC_IMAGES);
};

/** a SCO that makes these calls when it loads, and hands what each returned (or threw) to the page that opened its window */
function scoPlaying(calls: unknown[][], name = "__scoResults"): string {
  return `<html><head><script>
function findAPI(w) { for (var i = 0; w && i < 10; i++) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; } return null; }
window.onload = function () {
  var api = findAPI(window), calls = ${JSON.stringify(calls).replace(/</g, "\\u003c")}, out = [];
  for (var i = 0; i < calls.length; i++) {
    try { out.push({ ret: api[calls[i][0]].apply(api, calls[i].slice(1)), thr: null }); }
    catch (e) { out.push({ ret: null, thr: e && e.javaClass ? String(e.javaClass) : "not a Java exception: " + String(e) }); }
  }
  top.opener.${name} = out;
};
</script></head><body>SCO</body></html>
`;
}

const same = (a: unknown, c: unknown): boolean => JSON.stringify(a) === JSON.stringify(c);
const count = (s: string): string => `(document.getElementById("logText").textContent.split(${JSON.stringify(s)}).length - 1)`;
const START: [string, string][] = [["0", "Starting Self Test<br />"], ["0", "Loading the Sharable Content Object"]];

try {
  console.log(`Chrome: ${await b.js<string>("navigator.userAgent")}`);

  // ---------------------------------------------------------------- every recorded scenario
  const scenarios: Scenario[] = JSON.parse(readFileSync(join(port, "oracle", "sco-scenarios.json"), "utf8"));
  const golden: { scenarios: ScenarioRecord[] } = JSON.parse(readFileSync(join(port, "oracle", "sco-golden.json"), "utf8"));
  const cases = limit > 0 ? scenarios.slice(0, limit) : scenarios;
  const wrong: string[] = [];
  const counts = { scenarios: 0, againstRecord: 0, configDiffers: 0, finishedEarly: 0 };
  const started = Date.now();
  for (const [i, sc] of cases.entries()) {
    // what the page passes: an empty field or an empty list choice keeps the page's default
    const config = sc.config.map((v, j) => (v === "" ? DEFAULTS[j]! : v));
    const replay = replayScenario({ ...sc, config });
    const record = golden.scenarios[i]!;
    const asRecorded = same(replay.results, record.results);
    await setUp({ files: { "sco.htm": scoPlaying(sc.calls) }, sco: ["sco.htm"], config });
    await gesture(`document.getElementById("begin").click()`);
    await b.until<boolean>(`Array.isArray(window.__scoResults)`, `${sc.name}: the SCO's calls`, 20000);
    const got = await b.js<{ ret: string | null; thr: string | null }[]>(`window.__scoResults`);
    const fail = (why: string): void => void wrong.push(`${sc.name}: ${why}`);
    for (const [c, r] of replay.results.entries()) {
      if (!same(got[c], { ret: r.ret, thr: r.thr })) { fail(`call ${c} ${JSON.stringify(sc.calls[c])}: page ${JSON.stringify(got[c])}, port ${JSON.stringify({ ret: r.ret, thr: r.thr })}`); break; }
    }
    // the log: the driver's start, the page's launch lines, then each call's lines until LMSFinish succeeds
    const lines: (string | null)[] = START.map(([t, m]) => appletLine(t, m));
    lines.push(pageLine(0, "Attempting to Launch SCO"), pageLine(9, "file:///C:\\pkg\\sco.htm<BR>"));
    let finished = false;
    for (const [c, r] of replay.results.entries()) {
      if (finished) { counts.finishedEarly++; break; }
      for (const [t, m] of r.log) lines.push(appletLine(t, m));
      if (sc.calls[c]![0] === "LMSFinish" && r.ret === "true") finished = true;
    }
    const want = await shown(lines);
    const text = await logText();
    const from = text.indexOf("Starting Self Test");
    if (from < 0 || text.slice(from) !== want.text.slice(want.text.indexOf("Starting Self Test"))) fail("the log pane is not Log.htm's lines for the driver's and the page's messages");
    const pane = await b.js<{ imgs: number; colors: string; notShown: number }>(`(() => { const l = document.getElementById("logText"); return {
      imgs: l.querySelectorAll("img").length, colors: [...l.querySelectorAll("font")].map((f) => f.getAttribute("color") ?? "").join(","), notShown: l.querySelectorAll(".not-shown").length }; })()`);
    const ident = await shown([pageLine(0, "Test Identification Information:<BR>x"), pageLine(9, "")]);
    if (pane.imgs !== want.imgs + ident.imgs || pane.colors !== [ident.colors, want.colors].filter((s) => s !== "").join(",") || pane.notShown !== want.notShown) {
      fail(`icons ${pane.imgs}/${want.imgs + ident.imgs}, not-shown ${pane.notShown}/${want.notShown}, or line colors differ from Log.htm's`);
    }
    counts.scenarios++;
    if (asRecorded) counts.againstRecord++;
    else counts.configDiffers++;
    if (asRecorded && !same(got.map((g, c) => ({ ret: g.ret, thr: g.thr, c })), record.results.map((r, c) => ({ ret: r.ret, thr: r.thr, c })))) fail("the page's returns are not the original's record");
  }
  console.log(`scenarios: ${cases.length} in ${((Date.now() - started) / 1000).toFixed(1)} s, ${JSON.stringify(counts)}`);
  check(wrong.length === 0, `every scenario: the page's API returns the port's (and, where the learner values allow, the original's) values, and its log pane shows the original page's lines${wrong.length ? `; ${wrong.length} differ, first: ${wrong.slice(0, 3).join(" | ")}` : ""}`);
  if (limit === 0) check(counts.againstRecord >= 100, `at least 100 of the ${cases.length} scenarios are compared with the original's record too (${counts.againstRecord})`);

  // ---------------------------------------------------------------- Multiple SCO Test
  const finishing = (tag: string): string => scoPlaying([["LMSInitialize", ""], ["LMSSetValue", "cmi.core.lesson_status", "completed"], ["LMSFinish", ""]], tag);
  await setUp({ files: { "a/sco1.htm": finishing("__sco1"), "a/sco2.htm": finishing("__sco2") }, sco: ["a/sco1.htm", "a/sco2.htm"], multiple: true });
  const list = await b.js<string>(`document.getElementById("ListOfSCOs").value`);
  check(list === "C:\\pkg\\a\\sco1.htm\nC:\\pkg\\a\\sco2.htm\n", `Add To List builds the list (${JSON.stringify(list)})`);
  await gesture(`document.getElementById("begin").click()`);
  await b.until<boolean>(`Array.isArray(window.__sco1)`, "the first SCO", 20000);
  await gesture(`document.getElementById("end").click()`);
  await b.until<boolean>(`Array.isArray(window.__sco2)`, "the second SCO", 20000);
  const multi = await b.js<Record<string, number>>(`({
    start: ${count("Starting Self Test")}, loading: ${count("Loading the Sharable Content Object")},
    attempting: ${count("Attempting to Launch SCO")}, sco1: ${count("file:///C:\\pkg\\a\\sco1.htm")}, sco2: ${count("file:///C:\\pkg\\a\\sco2.htm")},
    finished: ${count("LMSFinish() finished successfully")}, found: ${count("SCO was able to find the API Adapter")},
  })`);
  // the second startTest's two lines and its launch's first two lines come while finishedCalled is set
  check(same(multi, { start: 1, loading: 2, attempting: 2, sco1: 1, sco2: 1, finished: 2, found: 2 }),
    `two SCOs: one "Starting", the second launch shown only by its three later lines, both SCOs logged (${JSON.stringify(multi)})`);

  // ---------------------------------------------------------------- Multiple SCO Test, the first SCO never finishing
  // Complete Test moves on while finishedCalled is still clear: the second startTest's two lines show, and only the
  // page's own terminateTest at the second launch drops that launch's first two lines
  await setUp({
    files: { "a/sco1.htm": scoPlaying([["LMSInitialize", ""]], "__sco1"), "a/sco2.htm": scoPlaying([["LMSGetLastError"]], "__sco2") },
    sco: ["a/sco1.htm", "a/sco2.htm"], multiple: true,
  });
  await gesture(`document.getElementById("begin").click()`);
  await b.until<boolean>(`Array.isArray(window.__sco1)`, "the first SCO", 20000);
  await gesture(`document.getElementById("end").click()`);
  await b.until<boolean>(`Array.isArray(window.__sco2)`, "the second SCO", 20000);
  const unfinished = await b.js<Record<string, number>>(`({
    start: ${count("Starting Self Test")}, loading: ${count("Loading the Sharable Content Object")},
    attempting: ${count("Attempting to Launch SCO")}, sco1: ${count("file:///C:\\pkg\\a\\sco1.htm")}, sco2: ${count("file:///C:\\pkg\\a\\sco2.htm")},
  })`);
  check(same(unfinished, { start: 2, loading: 3, attempting: 2, sco1: 1, sco2: 1 }),
    `two SCOs, the first never calling LMSFinish: both "Starting" lines, the second launch still without its first two lines (${JSON.stringify(unfinished)})`);

  // ---------------------------------------------------------------- End Test with the SCO still running
  const lingering = `<html><head><script>
function findAPI(w) { for (var i = 0; w && i < 10; i++) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; } return null; }
window.onload = function () { var api = findAPI(window); api.LMSInitialize(""); top.opener.__initDone = true;
  setTimeout(function () { api.LMSGetValue("cmi.core.student_name"); top.opener.__lateDone = true; }, 1500); };
</script></head><body>SCO</body></html>`;
  await setUp({ files: { "sco.htm": lingering }, sco: ["sco.htm"] });
  await gesture(`document.getElementById("begin").click()`);
  await b.until<boolean>(`window.__initDone === true`, "LMSInitialize", 20000);
  await b.js(`document.getElementById("finish").click()`);
  await b.until<boolean>(`window.__lateDone === true`, "the SCO's later call", 20000);
  const ended = await b.js<{ never: number; nonconf: number; late: number; rule: number; steps: boolean }>(`({
    never: ${count("LMSFinish() was never called")}, nonconf: ${count("NON-CONFORMANT Sharable Content Object")},
    late: ${count("LMSGetValue(cmi.core.student_name)")}, rule: ${count("=".repeat(42))},
    steps: document.getElementById("stepsIE").style.visibility === "visible" })`);
  check(same(ended, { never: 1, nonconf: 1, late: 0, rule: 1, steps: true }), `End Test: its five lines, then nothing more reaches the log (${JSON.stringify(ended)})`);

  // ---------------------------------------------------------------- a SCO that never calls LMSInitialize
  await setUp({ files: { "sco.htm": "<html><body>A SCO that never calls the API</body></html>" }, sco: ["sco.htm"], timeout: "1" });
  await gesture(`document.getElementById("begin").click()`);
  await b.until<boolean>(`${count("LMSInitialize() never invoked")} === 1`, "the time-out", 15000);
  const timedOut = await b.js<{ exceeded: number; nonconf: number }>(`({ exceeded: ${count("Time out exceeded")}, nonconf: ${count("Sharable Content Object is Non-Conformant")} })`);
  check(same(timedOut, { exceeded: 1, nonconf: 1 }), `the time-out: "Time out exceeded", "LMSInitialize() never invoked" and the verdict (${JSON.stringify(timedOut)})`);

  // ---------------------------------------------------------------- the alerts, Complete Test before a launch
  await openScoPage();
  const alerts = await b.js<{ noSco: string[]; noList: string[]; badTimeout: string[]; negTimeout: string[]; addEmpty: string[]; early: number; started: boolean }>(`(async () => {
    const $ = (id) => document.getElementById(id);
    const tick = () => new Promise((r) => setTimeout(r, 30));
    const drain = async () => { const seen = []; for (let i = 0; i < 10; i++) { await tick(); const d = document.querySelector("dialog[open]"); if (!d) break; seen.push(d.querySelector("p").textContent); d.querySelector("button").click(); } return seen; };
    const notes = () => document.querySelectorAll("#logText .port-note-log").length;
    $("begin").click();
    const noSco = await drain();
    const dt = new DataTransfer();
    const f = new File(["<html></html>"], "sco.htm"); Object.defineProperty(f, "webkitRelativePath", { value: "c/sco.htm" }); dt.items.add(f);
    $("scofolder").files = dt.files; $("scofolder").dispatchEvent(new Event("change"));
    await window.classicSco.served();
    $("MultSCO").click();
    $("addToList").click();
    const addEmpty = await drain();
    $("scoLoc").value = "C:\\\\pkg\\\\sco.htm";
    $("begin").click();
    const noList = await drain();
    $("SingleSCO").click();
    $("inittimeout").value = "abc";
    $("begin").click();
    const badTimeout = await drain();
    $("inittimeout").value = "-1";
    $("begin").click();
    const negTimeout = await drain();
    const before = notes();
    $("end").click();
    await tick();
    return { noSco, noList, badTimeout, negTimeout, addEmpty, early: notes() - before, started: $("stepsIE").style.visibility === "visible" };
  })()`);
  const head = "The following errors were encountered:\n";
  check(same(alerts.noSco, ["SCO is invalid", head + "You must enter a SCO Filename or URL\n"]), `no SCO: "SCO is invalid", then the list of errors (${JSON.stringify(alerts.noSco)})`);
  check(same(alerts.addEmpty, ["Please Enter A SCO Address or Filename"]), `Add To List with no SCO (${JSON.stringify(alerts.addEmpty)})`);
  check(same(alerts.noList, ["Add to List field is blank", head + "You must add the Filename(s) to the Add to List box\n"]), `Multiple SCO Test with an empty list (${JSON.stringify(alerts.noList)})`);
  check(same(alerts.badTimeout, [head + "You must enter a numeric LMSInitialize Timeout value between 0 and 999.\n"]), `a time-out that is not a number (${JSON.stringify(alerts.badTimeout)})`);
  check(same(alerts.negTimeout, [head + "The LMSInitialize Timeout value must be between 0 and 999.\n"]), `a negative time-out (${JSON.stringify(alerts.negTimeout)})`);
  check(alerts.early === 1 && !alerts.started, "Complete Test before any launch: only the port's note, and no test started");

  // ---------------------------------------------------------------- the front page, the version, foreign requests
  await b.cdp("Page.navigate", { url: base + "classic/" });
  await b.until<boolean>("document.readyState === 'complete'", "the classic front page");
  const scoLink = await b.js<number | null>(`(async () => { const a = document.querySelector('a[href="sco.html"]'); return a ? (await fetch(a.href)).status : null; })()`);
  check(scoLink === 200, `the front page links to the SCO page (${scoLink})`);
  await openScoPage();
  const version = await b.js<string>(`document.getElementById("version").textContent`);
  const pkg: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;
  check(version === "v" + pkg, `the page shows the version (${version})`);
  const foreign = b.requests.filter((u) => !u.startsWith(origin) && !u.startsWith("blob:") && !u.startsWith("data:"));
  check(foreign.length === 0, `no request left this site (${foreign.slice(0, 3).join(", ")})`);
} finally {
  await b.close();
  server.close();
}

if (failures.length) {
  console.error(`\nclassic-sco-e2e: ${failures.length} FAILED`);
  process.exit(1);
}
console.log("\nclassic-sco-e2e: all checks passed");
