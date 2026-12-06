/**
 * The classic view's Content Package test (site/classic/cp.html), driven in Chrome the way a tester uses it:
 * the three identification fields, Continue, the test type, the package type, the package (a zip, or a
 * folder and the manifest in it), Begin Test; then, for a package with SCOs, the timeout, the learner
 * values, Launch SCO, Complete Test or Abort Test, each SCO in its own window.
 *
 * Corpus: every case of the three Content Package corpora a tester can pick: manifest 432 of 434, media 511
 * of 513, pif 571 of 571 (the two left out of each folder corpus give the original a manifest path that is
 * missing, or is a folder, which no file picker gives). Each runs in the folders its record was made in
 * (pinnedDirs), and per case it checks:
 *   - the page's run at Begin Test is the port's own run of that case in Node (same folders, same log time,
 *     verdict not yet known): return value, every on-screen message, the SCO count and the SCO list; or the
 *     same refusal (for pif, the browser's own refusal for the two streams Chrome cannot judge)
 *   - the same messages, with the folders normalized, are the original's record (oracle/cp-*golden.json):
 *     all of it when the package has no SCOs, else what it wrote before startValidateTest returned
 *   - the log pane shows the page's four lines and each message as Log.htm's writeLogEntry did (text, icons,
 *     colors), and every log link in it works
 *   - step 3's icon (check for true, stop for false) and that step 4 appears exactly when there are SCOs
 * SCO runs, on packages built here: one SCO that calls the API; two SCOs (the next-SCO dialog, the second
 * launch's extra lines); a SCO that never calls LMSInitialize (the time-out); Abort Test, then Complete
 * Test. Each one's verdict and the package messages the end of the test adds are the port's Node run with
 * that verdict. Once: the alerts, the step 4 time-out the original never accepted, Complete Test before a
 * launch, the log links' files, the front page's link, the version, and that no page loads anything from
 * another site.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/classic-cp-e2e.ts [--only=manifest|media|pif] [--limit=N]
 *   (after build-web)
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { launchChrome } from "../../mcp/verify/cdp.ts";
import { BASE_FILES, BASE_MANIFEST, buildCorpus, edit } from "../../oracle/cp-corpus.ts";
import { buildMediaCorpus } from "../../oracle/cp-media-corpus.ts";
import { buildPifCorpus } from "../../oracle/cp-pif-corpus.ts";
import { pinnedDirs, type CpCase, type CpGolden } from "../../oracle/cp-oracle-run.ts";
import { CpNotPorted, normalizePaths, runManifestTest, runMediaTest, runPifTest, type ManifestTestResult, type MediaTestResult } from "../../src/cp/manifest-test.ts";
import { MD_LOG_HEAD, renderCpLog, type LogLine } from "../../src/cp/log.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";
import { logEntryHtml, screenText } from "../../src/log-page.ts";
import { CP_TEMPDIR, STAND_IN_FOLDER } from "../../mcp/package-report.ts";
import { CLASSIC_IMAGES } from "../classic/log-pane.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const site = join(port, "site");
const PREFIX = "/scorm12-conformance-port/";
const TIME = "20000101000000";
const BROWSER_REFUSAL = "a deflate stream this browser's decompressor rejects";
/** the two damaged streams: Node calls them damaged; Chrome also rejects streams Java reads, so the page cannot (web/verify/cp-corpus-e2e.ts) */
const PAGE_REFUSAL: Record<string, string> = { "px-deflate-truncated": BROWSER_REFUSAL, "px-deflate-garbage": BROWSER_REFUSAL };
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.slice(7) ?? null;
const limit = Number(args.find((a) => a.startsWith("--limit="))?.slice(8) ?? "0");
if (!existsSync(join(site, "classic", "cp.html")) || !existsSync(join(site, "web", "classic", "cp.js"))) {
  console.error("site/ not built (or built without classic/cp.html): run scripts/build-web.ts first");
  process.exit(2);
}
setJavaProfile("8");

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
const CP_PAGE = base + "classic/cp.html";

// ------------------------------------------------------------------ the port's own run, in Node

type Folders = { rootDir: string; tsDir: string; time: string };
type Option = "manifest" | "media" | "pif";
type NodeRun = { r: ManifestTestResult & Partial<MediaTestResult> } | { refusal: string };

function filesOf(k: { files: Record<string, string>; filesB64?: Record<string, string> }): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [p, t] of Object.entries(k.files)) files.set(p, new TextEncoder().encode(t));
  for (const [p, b] of Object.entries(k.filesB64 ?? {})) files.set(p, new Uint8Array(Buffer.from(b, "base64")));
  return files;
}

function nodeRun(option: Option, k: CpCase, f: Folders, verdict: boolean | null): NodeRun {
  try {
    const common = { pifType: k.pifType, ...f, rawPaths: true };
    if (option === "pif") {
      const zip = new Uint8Array(Buffer.from(k.filesB64![k.manifest]!, "base64"));
      return { r: runPifTest({ zip, zipName: k.manifest, inflate: (raw) => new Uint8Array(inflateRawSync(raw)), scoVerdict: verdict, ...common }) };
    }
    const input = { files: filesOf(k), manifest: k.manifest, ...common };
    return { r: option === "manifest" ? runManifestTest(input) : runMediaTest({ ...input, scoVerdict: verdict }) };
  } catch (e) {
    if (e instanceof CpNotPorted) return { refusal: e.message };
    throw e;
  }
}

// ------------------------------------------------------------------ driving the page

interface LastRun {
  testType: string; pifType: string; folders: Folders; refusal: string | null; ret: boolean | null; scoCount: number;
  scos: string[]; applet: LogLine[]; verdict: boolean | null; tail: LogLine[] | null; overallSCOResult: boolean; settled: boolean;
}
interface PageResult {
  last: LastRun | null;
  /** the log pane's text and markup from the four lines of Begin Test on, port notes left out */
  logTail: string;
  imgs: number;
  colors: string;
  notShown: number;
  portNotes: number;
  links: number;
  okIcon: boolean;
  failIcon: boolean;
  step4: boolean;
  dialog: string;
}

const b = await launchChrome();

/** a click that may open a window: with a user gesture, as a tester's click is */
async function gesture(expr: string): Promise<void> {
  const r = await b.cdp("Runtime.evaluate", { expression: expr, userGesture: true, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page error in ${expr}: ${JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)}`);
}

async function openCpPage(): Promise<void> {
  await b.cdp("Page.navigate", { url: CP_PAGE });
  await b.until<boolean>("document.readyState === 'complete' && !!window.classicCp && !!document.querySelector('#logText')", "the classic Content Package page");
}

interface Pick { option: Option; pifType: string; files: Map<string, Uint8Array>; manifest: string; folders: Folders }

/** the page's steps 0 to 3, as a tester does them; returns what the log pane holds from Begin Test on */
async function beginTest(p: Pick): Promise<PageResult> {
  await openCpPage();
  const files = [...p.files].map(([path, bytes]) => [path, Buffer.from(bytes).toString("base64")]);
  return b.js<PageResult>(`(async () => {
    const $ = (id) => document.getElementById(id);
    const wait = async (cond, ms = 15000) => { for (let i = 0; i < ms / 20 && !cond(); i++) await new Promise((r) => setTimeout(r, 20)); return cond(); };
    window.classicCp.pinFolders(${JSON.stringify(p.folders)});
    $("pname").value = "Product"; $("pversion").value = "1"; $("pvname").value = "Vendor";
    $("continue0").click();
    document.querySelector('input[name="testTypeChoice"][value=${JSON.stringify(p.option)}]').click();
    $("Continue1").click();
    document.querySelector('input[name="pifTypeChoice"][value=${JSON.stringify(p.pifType)}]').click();
    $("Continue2").click();
    const dt = new DataTransfer();
    for (const [path, b64] of ${JSON.stringify(files)}) {
      const f = new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], path.split("/").pop());
      if (${JSON.stringify(p.option)} !== "pif") Object.defineProperty(f, "webkitRelativePath", { value: "pkg/" + path });
      dt.items.add(f);
    }
    $("xmlfile").files = dt.files;
    $("xmlfile").dispatchEvent(new Event("change"));
    if (${JSON.stringify(p.option)} !== "pif") $("manifestfile").value = ${JSON.stringify(p.manifest)};
    const log = $("logText");
    const before = log.textContent.length;
    const imgsBefore = log.querySelectorAll("img").length;
    const fontsBefore = log.querySelectorAll("font").length;
    $("Continue3").click();
    await wait(() => document.querySelector("dialog[open]") !== null);
    const dialog = document.querySelector("dialog[open] p")?.textContent ?? "";
    document.querySelector("dialog[open] button")?.click();
    await wait(() => window.classicCp.lastRun()?.settled === true, 120000);
    const last = window.classicCp.lastRun();
    return {
      last,
      logTail: (() => { const c = log.cloneNode(true); c.querySelectorAll(".port-note-log").forEach((n) => n.remove()); return c.textContent.slice(before); })(),
      portNotes: log.querySelectorAll(".port-note-log").length,
      imgs: log.querySelectorAll("img").length - imgsBefore,
      colors: [...log.querySelectorAll("font")].slice(fontsBefore).map((f) => f.getAttribute("color") ?? "").join(","),
      notShown: log.querySelectorAll(".not-shown").length,
      links: log.querySelectorAll("a[data-action]").length,
      okIcon: $("status_ok_3").style.visibility === "visible",
      failIcon: $("status_fail_3").style.visibility === "visible",
      step4: $("step_4").style.visibility === "visible",
      dialog,
    };
  })()`);
}

/** the HTML of a line the page writes itself (writeLogEntry) and of one an applet logged (null: never shown) */
const pageLine = (t: number, msg: string): string => logEntryHtml(String(t), msg, CLASSIC_IMAGES);
const appletLine = (t: number, raw: string): string | null => {
  const text = screenText(raw);
  return text === null ? null : logEntryHtml(String(t), text, CLASSIC_IMAGES);
};
const BEGIN_LINES: string[] = [pageLine(0, "*".repeat(42)), pageLine(0, "Reading and parsing the Manifest."), pageLine(0, "This may take a few minutes, please be patient."), pageLine(0, "*".repeat(42))];

/** what the log pane must show for these lines, read by the browser's own parser */
async function expectedShown(lines: (string | null)[]): Promise<{ text: string; imgs: number; colors: string; notShown: number }> {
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

const same = (a: unknown, b2: unknown): boolean => JSON.stringify(a) === JSON.stringify(b2);
function firstDiff(name: string, got: readonly unknown[], want: readonly unknown[]): string | null {
  for (let i = 0; i < Math.max(got.length, want.length); i++) {
    if (!same(got[i], want[i])) return `${name}[${i}]: expected ${JSON.stringify(want[i])}, page ${JSON.stringify(got[i])}`;
  }
  return null;
}

try {
  console.log(`Chrome: ${await b.js<string>("navigator.userAgent")}`);

  // ---------------------------------------------------------------- every pickable corpus case
  const corpora: [Option, CpCase[], CpGolden[]][] = [
    ["manifest", await buildCorpus(), JSON.parse(readFileSync(join(port, "oracle", "cp-golden.json"), "utf8"))],
    ["media", await buildMediaCorpus(), JSON.parse(readFileSync(join(port, "oracle", "cp-media-golden.json"), "utf8"))],
    ["pif", await buildPifCorpus(), JSON.parse(readFileSync(join(port, "oracle", "cp-pif-golden.json"), "utf8"))],
  ];
  for (const [option, corpus, golden] of corpora) {
    if (only !== null && only !== option) continue;
    const byId = new Map(golden.map((g) => [g.id, g]));
    const pickable = corpus.filter((k) => option === "pif" || filesOf(k).has(k.manifest));
    const cases = limit > 0 ? pickable.slice(0, limit) : pickable;
    const wrong: string[] = [];
    const counts = { exact: 0, refused: 0, withScos: 0, true: 0, false: 0, unshowable: 0 };
    const started = Date.now();
    for (const k of cases) {
      const g = byId.get(k.id);
      if (g === undefined) { wrong.push(`${k.id}: no golden record`); continue; }
      const folders: Folders = { ...pinnedDirs(k.id), time: TIME };
      const files = option === "pif" ? new Map([[k.manifest, new Uint8Array(Buffer.from(k.filesB64![k.manifest]!, "base64"))]]) : filesOf(k);
      const want = nodeRun(option, k, folders, null);
      const r = await beginTest({ option, pifType: k.pifType, files, manifest: k.manifest, folders });
      const fail = (why: string): void => void wrong.push(`${option} ${k.id}: ${why}`);
      if (r.dialog !== "Reading and parsing the Manifest.  This may take a few minutes, please be patient.") fail(`the Begin Test alert said ${JSON.stringify(r.dialog)}`);
      if (r.last === null) { fail("the page never finished the run"); continue; }
      const last = r.last;
      if ("refusal" in want) {
        const expected = PAGE_REFUSAL[k.id] ?? want.refusal;
        if (last.refusal === null) fail(`the port refuses it in Node (${want.refusal}), the page reported on it`);
        else if (!(PAGE_REFUSAL[k.id] !== undefined ? last.refusal.startsWith(expected) : last.refusal === expected)) fail(`refused for ${JSON.stringify(last.refusal)}, expected ${JSON.stringify(expected)}`);
        if (r.portNotes !== 1) fail(`${r.portNotes} port notes for a refusal`);
        if (r.okIcon || r.failIcon || r.step4) fail("a refused run shows a step 3 icon or step 4");
        counts.refused++;
        continue;
      }
      if (last.refusal !== null) { fail(`the page refused it: ${last.refusal}`); continue; }
      const n = want.r;
      const scos = (n.jsCalls ?? []).filter((c) => c[0] === "addTestSCO").map((c) => c[1]);
      const d = firstDiff("applet", last.applet, n.applet) ?? (same(last.ret, n.ret) ? null : `return value ${last.ret}, Node ${n.ret}`) ??
        (same(last.scoCount, n.scoCount ?? 0) ? null : `SCO count ${last.scoCount}, Node ${n.scoCount}`) ?? firstDiff("SCO list", last.scos, scos);
      if (d !== null) { fail(`the page's run is not the port's: ${d}`); continue; }
      // against the original's record: everything, or what it wrote before startValidateTest returned
      const norm = last.applet.map(([t, m]): LogLine => [t, normalizePaths(m, folders.tsDir, folders.rootDir)]);
      const hasScos = option !== "manifest" && last.scoCount > 0;
      const recorded = hasScos ? g.applet.slice(0, g.returnedAt ?? g.applet.length) : g.applet;
      const dg = firstDiff("original", norm, recorded) ?? (g.ret === String(last.ret) ? null : `return value ${last.ret}, original ${g.ret}`) ??
        (option === "manifest" || same(last.scoCount, g.scoCount) ? null : `SCO count ${last.scoCount}, original ${g.scoCount}`);
      if (dg !== null) { fail(`the page's run is not the original's: ${dg}`); continue; }
      // the log pane
      const shown = await expectedShown([...BEGIN_LINES, ...last.applet.map(([t, m]) => appletLine(t, m))]);
      if (r.logTail !== shown.text) fail("the log pane's text is not Log.htm's for these lines");
      if (r.imgs !== shown.imgs) fail(`the log pane shows ${r.imgs} icons, Log.htm ${shown.imgs}`);
      if (r.colors !== shown.colors) fail("the log pane's line colors are not Log.htm's");
      if (r.notShown !== shown.notShown) fail(`${r.notShown} "not shown" notes, expected ${shown.notShown}`);
      if (shown.notShown > 0) counts.unshowable++;
      if (r.portNotes !== 0) fail(`${r.portNotes} port notes`);
      const wantLinks = last.applet.filter(([, m]) => /Click here to view complete (manifest|meta-data) test log/.test(m) && screenText(m) !== null).length;
      if (r.links !== wantLinks) fail(`${r.links} working log links, expected ${wantLinks}`);
      if (r.okIcon !== last.ret || r.failIcon !== !last.ret) fail(`step 3 icons ok=${r.okIcon} fail=${r.failIcon} for ${last.ret}`);
      if (r.step4 !== hasScos) fail(`step 4 ${r.step4 ? "shown" : "hidden"} with ${last.scoCount} SCOs`);
      counts.exact++;
      if (hasScos) counts.withScos++;
      counts[last.ret ? "true" : "false"]++;
    }
    const skipped = corpus.length - pickable.length;
    console.log(`${option}: ${cases.length} of ${corpus.length} cases (${skipped} not pickable) in ${((Date.now() - started) / 1000).toFixed(1)} s, ${JSON.stringify(counts)}`);
    if (limit === 0) {
      // the original was given a path no file picker gives: a manifest that is not there, and a folder
      const p = option === "media" ? "m-" : "";
      const wantSkipped = option === "pif" ? [] : [`${p}manifest-missing`, `${p}manifest-is-directory`];
      const gotSkipped = corpus.filter((k) => !pickable.includes(k)).map((k) => k.id).sort();
      check(same(gotSkipped, wantSkipped.sort()), `${option}: the cases that cannot be picked are ${JSON.stringify(wantSkipped)} (${JSON.stringify(gotSkipped)})`);
    }
    check(wrong.length === 0, `${option}: every case's run in the page is the port's and the original's, shown as Log.htm did${wrong.length ? `; ${wrong.length} differ, first: ${wrong.slice(0, 4).join(" | ")}` : ""}`);
  }

  // ---------------------------------------------------------------- SCO runs
  const api = (calls: string): string =>
    `<html><head><script>
function findAPI(w) { for (var i = 0; w && i < 10; i++) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; } return null; }
window.onload = function () { var api = findAPI(window); if (api === null) { document.title = "no API"; return; } ${calls} document.title = "done"; };
</script></head><body>SCO</body></html>\n`;
  const good = api(`api.LMSInitialize(""); api.LMSSetValue("cmi.core.lesson_status", "completed"); api.LMSCommit(""); api.LMSFinish("");`);
  const silent = "<html><body>A SCO that never calls the API</body></html>\n";
  const enc = (o: Record<string, string>): Map<string, Uint8Array> => new Map(Object.entries(o).map(([p, t]) => [p, new TextEncoder().encode(t)]));
  const oneSco = edit(BASE_MANIFEST, [
    [`         <item identifier="ITEM2" identifierref="RES2">\n            <title>Lesson Two</title>\n         </item>\n`, ""],
    [`      <resource identifier="RES2" type="webcontent" adlcp:scormtype="sco" href="sco2.htm">\n         <file href="sco2.htm"/>\n      </resource>\n`, ""],
  ], "one-sco");
  const SCO_FOLDERS: Folders = { rootDir: STAND_IN_FOLDER, tsDir: CP_TEMPDIR, time: TIME };

  interface Flow {
    name: string;
    files: Record<string, string>;
    timeout: string;
    /** what the tester does for each SCO, in order: wait for this text in the log, then press this button */
    steps: { waitFor: string; press: "end" | "abort" | "abort+end" }[];
    verdict: boolean;
    /** Abort Test pressed before Launch SCO: its failed lines come before the SCO test, so they count for nothing */
    abortFirst?: boolean;
    /** the package's own test logs a failed line at Begin Test */
    beginFails?: boolean;
  }
  const flows: Flow[] = [
    { name: "one SCO that calls the API", files: { ...BASE_FILES, "imsmanifest.xml": oneSco, "sco1.htm": good }, timeout: "20",
      steps: [{ waitFor: "LMSFinish() finished successfully", press: "end" }], verdict: true },
    { name: "two SCOs that call the API", files: { ...BASE_FILES, "imsmanifest.xml": BASE_MANIFEST, "sco1.htm": good, "sco2.htm": good }, timeout: "20",
      steps: [{ waitFor: "LMSFinish() finished successfully", press: "end" }, { waitFor: "LMSFinish() finished successfully", press: "end" }], verdict: true },
    { name: "a SCO that never calls LMSInitialize", files: { ...BASE_FILES, "imsmanifest.xml": oneSco, "sco1.htm": silent }, timeout: "1",
      steps: [{ waitFor: "LMSInitialize() never invoked", press: "end" }], verdict: false },
    { name: "Abort Test, then Complete Test", files: { ...BASE_FILES, "imsmanifest.xml": oneSco, "sco1.htm": silent }, timeout: "60",
      steps: [{ waitFor: "Loading the Sharable Content Object", press: "abort+end" }], verdict: false },
    { name: "Abort Test before Launch SCO, then a SCO that calls the API", files: { ...BASE_FILES, "imsmanifest.xml": oneSco, "sco1.htm": good }, timeout: "20",
      steps: [{ waitFor: "LMSFinish() finished successfully", press: "end" }], verdict: true, abortFirst: true },
    // without shared/api.js the manifest test logs a failed line at Begin Test; before the SCO test, it counts for nothing
    { name: "a package that fails a manifest check, with a SCO that calls the API",
      files: { "sco1.htm": good, "imsmanifest.xml": oneSco }, timeout: "20",
      steps: [{ waitFor: "LMSFinish() finished successfully", press: "end" }], verdict: true, beginFails: true },
  ];
  const count = (s: string): string => `(document.getElementById("logText").textContent.split(${JSON.stringify(s)}).length - 1)`;
  for (const flow of flows) {
    const files = enc(flow.files);
    const r = await beginTest({ option: "media", pifType: "aggregation", files, manifest: "imsmanifest.xml", folders: SCO_FOLDERS });
    const want = nodeRun("media", { id: flow.name, files: flow.files, manifest: "imsmanifest.xml", testType: "media", pifType: "aggregation" } as unknown as CpCase, SCO_FOLDERS, null);
    check(r.last !== null && !("refusal" in want) && same(r.last.applet, want.r.applet) && r.step4, `${flow.name}: Begin Test is the port's run and shows step 4 (${r.last?.scoCount} SCOs)`);
    if (flow.beginFails === true) check(!("refusal" in want) && want.r.applet.some(([t]) => t === 3 || t === 4), `${flow.name}: Begin Test logs a failed line`);
    await b.js(`(() => { document.getElementById("inittimeout").value = ${JSON.stringify(flow.timeout)}; document.getElementById("Continue4").click(); document.getElementById("Continue5").click(); })()`);
    if (flow.abortFirst === true) await b.js(`document.getElementById("abort").click()`);
    await gesture(`document.getElementById("launchsco").click()`);
    const dialogs: string[] = [];
    for (let i = 0; i < flow.steps.length; i++) {
      const step = flow.steps[i]!;
      await b.until<boolean>(`${count(step.waitFor)} >= ${i + 1}`, `${flow.name}: "${step.waitFor}" (SCO ${i + 1})`, 30000);
      if (step.press === "abort" || step.press === "abort+end") await b.js(`document.getElementById("abort").click()`);
      if (step.press === "end" || step.press === "abort+end") {
        await b.js(`document.getElementById("end").click()`);
        if (i + 1 < flow.steps.length) {
          await b.until<boolean>(`document.querySelector("dialog[open]") !== null`, "the next-SCO dialog");
          dialogs.push(await b.js<string>(`document.querySelector("dialog[open] p").textContent`));
          await gesture(`document.querySelector("dialog[open] button").click()`);
        }
      }
    }
    await b.until<boolean>(`window.classicCp.lastRun().tail !== null`, `${flow.name}: the package verdict`, 60000);
    const end = await b.js<{ last: LastRun; ok6: boolean; fail6: boolean; disabled: boolean[]; log: string; launches: number; loading: number }>(`(() => ({
      last: window.classicCp.lastRun(),
      ok6: document.getElementById("status_ok_6").style.visibility === "visible",
      fail6: document.getElementById("status_fail_6").style.visibility === "visible",
      disabled: ["launchsco", "end", "abort"].map((id) => document.getElementById(id).disabled),
      log: document.getElementById("logText").textContent,
      launches: ${count("Attempting to Launch SCO")},
      loading: ${count("Loading the Sharable Content Object")},
    }))()`);
    const verdictRun = nodeRun("media", { id: flow.name, files: flow.files, manifest: "imsmanifest.xml", testType: "media", pifType: "aggregation" } as unknown as CpCase, SCO_FOLDERS, flow.verdict);
    const tail = "refusal" in verdictRun || "refusal" in want ? null : verdictRun.r.applet.slice(want.r.applet.length);
    // the verdict passed to setSCOConformance (the closing package lines may still turn the page's flag after it, as in the original)
    check(end.last.verdict === flow.verdict, `${flow.name}: the SCO verdict is ${flow.verdict} (page ${end.last.verdict})`);
    check(tail !== null && tail.length > 0 && same(end.last.tail, tail), `${flow.name}: the end of the test adds the port's setSCOConformance(${flow.verdict}) messages (${tail?.length} lines)`);
    const lastShown = tail === null || tail.length === 0 ? null : screenText(tail[tail.length - 1]![1]);
    check(lastShown !== null && end.log.includes((await expectedShown([logEntryHtml(String(tail![tail!.length - 1]![0]), lastShown, CLASSIC_IMAGES)])).text), `${flow.name}: the log pane shows the verdict lines`);
    check(end.ok6 && end.disabled.every((x) => x) && end.fail6 === (flow.abortFirst === true || flow.steps.some((s) => s.press !== "end")),
      `${flow.name}: step 6 shows its icons and the three buttons are disabled (ok=${end.ok6} fail=${end.fail6} ${JSON.stringify(end.disabled)})`);
    const n = flow.steps.length;
    // the driver writes "Loading the Sharable Content Object" once per SCO, the page "Attempting to Launch SCO"
    // once per launch; every launch after the first adds the page's "Loading ..." and "Attempting to Launch SCO: "
    check(end.launches === 2 * n - 1 && end.loading === 2 * n - 1, `${flow.name}: ${end.launches} "Attempting to Launch SCO" and ${end.loading} "Loading" lines for ${n} SCO(s)`);
    if (n > 1) check(same(dialogs, ["Ready to test next SCO."]), `${flow.name}: the next-SCO dialog (${JSON.stringify(dialogs)})`);
  }

  // ---------------------------------------------------------------- the alerts, the time-out field, Complete before a launch
  await openCpPage();
  const alerts = await b.js<{ type: string; typeIcon: boolean; typeStep2: boolean; pkg: string; pkgStep3: boolean; empty: boolean }>(`(async () => {
    const $ = (id) => document.getElementById(id);
    const tick = () => new Promise((r) => setTimeout(r, 30));
    const shown = () => { const d = document.querySelector("dialog[open]"); return d ? d.querySelector("p").textContent : ""; };
    const close = () => document.querySelector("dialog[open] button").click();
    $("continue0").click();
    $("Continue1").click(); await tick();
    const type = shown(), typeIcon = $("status_fail_1").style.visibility === "visible", typeStep2 = $("row_step_2").style.visibility === "visible";
    close();
    document.querySelector('input[name="testTypeChoice"][value="media"]').click();
    $("Continue1").click();
    $("Continue2").click(); await tick();
    const pkg = shown(), pkgStep3 = $("row_step_3").style.visibility === "visible";
    close();
    document.querySelector('input[name="pifTypeChoice"][value="aggregation"]').click();
    $("Continue2").click();
    $("Continue3").click(); await tick();
    const empty = document.querySelector("dialog[open]") === null && !$("Continue3").disabled && window.classicCp.lastRun() === null;
    return { type, typeIcon, typeStep2, pkg, pkgStep3, empty };
  })()`);
  check(alerts.type === "The type of SCORM Content Package Profile being tested must be selected." && alerts.typeIcon && !alerts.typeStep2,
    `no test type: the original's alert, the stop icon, step 2 stays hidden (${JSON.stringify(alerts.type)})`);
  check(alerts.pkg === "The type of SCORM Package being tested must be selected." && !alerts.pkgStep3, `no package type: the original's alert (${JSON.stringify(alerts.pkg)})`);
  check(alerts.empty, "Begin Test with nothing picked does nothing, as the original's validate() returned");

  const baseFiles = enc({ ...BASE_FILES, "imsmanifest.xml": BASE_MANIFEST });
  await beginTest({ option: "media", pifType: "aggregation", files: baseFiles, manifest: "imsmanifest.xml", folders: SCO_FOLDERS });
  const step4 = await b.js<{ bad: [string, boolean, boolean, boolean][]; good: boolean; endEarly: number; endLog: boolean }>(`(async () => {
    const $ = (id) => document.getElementById(id);
    const bad = [];
    for (const v of ["abc", "-1", "1e"]) {
      $("inittimeout").value = v;
      $("Continue4").click();
      await new Promise((r) => setTimeout(r, 30));
      bad.push([v, $("row_step_5").style.visibility === "visible", $("status_fail_4").style.visibility === "visible", document.querySelector("dialog[open]") !== null]);
    }
    $("inittimeout").value = "";
    $("Continue4").click();
    const good = $("row_step_5").style.visibility === "visible";
    $("Continue5").click();
    const notes = () => document.querySelectorAll("#logText .port-note-log").length;
    const before = notes(), text = $("logText").textContent.length;
    $("end").click();
    await new Promise((r) => setTimeout(r, 30));
    return { bad, good, endEarly: notes() - before, endLog: $("logText").textContent.length > text };
  })()`);
  check(step4.bad.every(([, s5, icon, dlg]) => !s5 && !icon && !dlg), `step 4: a time-out that is not a number 0 or more goes nowhere and shows nothing, as the original's script error did (${JSON.stringify(step4.bad)})`);
  check(step4.good, "step 4: an empty time-out passes, as isNaN(\"\") is false");
  check(step4.endEarly === 1, "Complete Test before any SCO was launched: only the port's note");

  // ---------------------------------------------------------------- the log links' files
  const mediaCorpus = corpora[1]![1];
  let mdCase: CpCase | null = null;
  for (const k of mediaCorpus) {
    const nr = nodeRun("media", k, { ...pinnedDirs(k.id), time: TIME }, null);
    if (!("refusal" in nr) && (nr.r.mdLogs ?? []).length > 0 && nr.r.log !== null) { mdCase = k; break; }
  }
  check(mdCase !== null, `a media case with a meta-data log: ${mdCase?.id}`);
  if (mdCase !== null) {
    const folders: Folders = { ...pinnedDirs(mdCase.id), time: TIME };
    const nr = nodeRun("media", mdCase, folders, null) as { r: MediaTestResult };
    await beginTest({ option: "media", pifType: mdCase.pifType, files: filesOf(mdCase), manifest: mdCase.manifest, folders });
    const opened = await b.js<string[]>(`(async () => {
      const urls = [];
      window.open = (u) => { urls.push(u); return null; };
      for (const a of document.querySelectorAll("#logText a[data-action]")) a.click();
      const out = [];
      for (const u of urls) out.push(await (await fetch(u)).text());
      return out;
    })()`);
    const imagesAt = base + "classic/images/";
    const asOpened = (t: string): string => t.split("../../../images/").join(imagesAt).split('<img src="../../../../images/adl_tm_24x16.jpg">').join("");
    const wantFiles = [renderCpLog(nr.r.log!, nr.r.logFinished ?? true), ...nr.r.mdLogs.map((f) => (f.log === null ? f.logRaw ?? "" : renderCpLog(f.log, f.logFinished ?? true, MD_LOG_HEAD)))].map(asOpened);
    const linkOrder = nr.r.applet.filter(([, m]) => /Click here to view complete (manifest|meta-data) test log/.test(m)).map(([, m]) => (m.includes("CP_Log.htm") ? 0 : 1 + nr.r.mdLogs.findIndex((f) => m.includes("/" + f.name))));
    check(opened.length === linkOrder.length && opened.every((t, i) => t === wantFiles[linkOrder[i]!]),
      `${mdCase.id}: each log link opens the file the run wrote (CP_Log.htm and ${nr.r.mdLogs.length} MD log(s)), icons pointed at this site`);
  }

  // ---------------------------------------------------------------- the front page, the version, foreign requests
  await b.cdp("Page.navigate", { url: base + "classic/" });
  await b.until<boolean>("document.readyState === 'complete'", "the classic front page");
  const cpLink = await b.js<number | null>(`(async () => { const a = document.querySelector('a[href="cp.html"]'); return a ? (await fetch(a.href)).status : null; })()`);
  check(cpLink === 200, `the front page links to the Content Package page (${cpLink})`);
  await openCpPage();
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
  console.error(`\nclassic-cp-e2e: ${failures.length} FAILED`);
  process.exit(1);
}
console.log("\nclassic-cp-e2e: all checks passed");
