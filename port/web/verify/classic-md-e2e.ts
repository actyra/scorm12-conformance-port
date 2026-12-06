/**
 * The classic view's Meta-data test (site/classic/md.html), driven in Chrome the way a tester uses it:
 * type the three identification fields, Continue, pick the document type, Continue, pick the file, Begin
 * Test. Run on every case of the Meta-data corpus that is one file picked by name (382 of 408; the others
 * need a folder of files or a path the original was given by hand, which a file picker cannot give).
 *
 * Per case it checks:
 *   - the page's run equals the original's record (oracle/md-golden.json): return value, every on-screen
 *     (type, message) pair, and the _MD_Log.htm text, with the folders and the log date normalized
 *   - the log pane shows each message: its text equals the text of Log.htm's writeLogEntry line for it
 *     (src/log-page.ts, checked against Log.htm by test/log-page.test.ts), and it shows the icons
 *   - the status icon of step 2: the check for "true", the stop for "false", neither when the original
 *     never finishes
 * Once: the two alerts (no type picked, no file picked), the log link opening the MD log, Add Comments,
 * Log Legend, the front page's links, and that no page loads anything from another site.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/classic-md-e2e.ts   (after build-web)
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "../../mcp/verify/cdp.ts";
import { buildMdCorpus } from "../../oracle/md-corpus.ts";
import type { MdCase, MdGolden } from "../../oracle/md-oracle-run.ts";
import { logEntryHtml, screenText } from "../../src/log-page.ts";
import { MD_TEMPDIR, STAND_IN_FOLDER } from "../../mcp/package-report.ts";
import { CLASSIC_IMAGES, logFileHtml } from "../classic/log-pane.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const site = join(port, "site");
const PREFIX = "/scorm12-conformance-port/";
const GOLDEN_TIME = "20030101000000";
if (!existsSync(join(site, "classic", "md.html"))) {
  console.error("site/ not built (or built without classic/md.html): run scripts/build-web.ts first");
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
const MD_PAGE = base + "classic/md.html";

// ------------------------------------------------------------------ the corpus

const golden: MdGolden[] = JSON.parse(readFileSync(join(port, "oracle", "md-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));
const corpus: MdCase[] = await buildMdCorpus();
const pickable = corpus.filter(
  (k) => k.fileArg === undefined && !k.file.includes("/") && Object.keys(k.files).length + Object.keys(k.filesB64 ?? {}).length === 1,
);
const bytesOf = (k: MdCase): Buffer => (k.filesB64?.[k.file] !== undefined ? Buffer.from(k.filesB64[k.file]!, "base64") : Buffer.from(k.files[k.file]!, "utf8"));

/** oracle/md-oracle.js normalizeDir / normalize, plus the page's log date */
function normalizeDir(t: string, dir: string, name: string): string {
  t = t.split(dir.replace(/\\/g, "\\\\")).join(name);
  t = t.split(dir).join(name);
  return t.split(dir.replace(/\\/g, "/")).join(name);
}
const normalize = (s: string, timestamp: string): string =>
  normalizeDir(normalizeDir(s, MD_TEMPDIR, "<ts>"), STAND_IN_FOLDER, "<dir>").split(timestamp).join(GOLDEN_TIME);

// ------------------------------------------------------------------ driving the page

type Applet = [number, string][];
type PageResult = {
  last: { run: { ret: string; hang: boolean; applet: Applet; mdLog: string }; timestamp: string } | { error: string; timestamp: string } | null;
  logTail: string;
  imgs: number;
  /** the color of each line, in order */
  colors: string;
  notShown: number;
  /** the page's own notes in the log (the original never finishing, the port unable to run) */
  portNotes: number;
  links: number;
  okIcon: boolean;
  failIcon: boolean;
};

const b = await launchChrome();

async function openMdPage(): Promise<void> {
  await b.cdp("Page.navigate", { url: MD_PAGE });
  await b.until<boolean>("document.readyState === 'complete' && !!window.classicMd && !!document.querySelector('#logText')", "the classic Meta-data page");
}

/** the page's steps, as a tester does them; returns what the log pane holds after the identification line */
async function runCase(k: MdCase): Promise<PageResult> {
  await openMdPage();
  return b.js<PageResult>(`(async () => {
    const $ = (id) => document.getElementById(id);
    $("pname").value = "Product"; $("pversion").value = "1"; $("pvname").value = "Vendor";
    $("continue0").click();
    const before = $("logText").textContent.length;
    const imgsBefore = $("logText").querySelectorAll("img").length;
    const fontsBefore = $("logText").querySelectorAll("font").length;
    document.querySelector('input[name="testType"][value=${JSON.stringify(k.testType)}]').click();
    $("Continue1").click();
    const bytes = Uint8Array.from(atob(${JSON.stringify(bytesOf(k).toString("base64"))}), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], ${JSON.stringify(k.file)}, { type: "text/xml" }));
    $("xmlfile").files = dt.files;
    $("Continue2").click();
    for (let i = 0; i < 600 && window.classicMd.lastRun() === null; i++) await new Promise((r) => setTimeout(r, 25));
    const log = $("logText");
    return {
      last: window.classicMd.lastRun(),
      logTail: (() => { const c = log.cloneNode(true); c.querySelectorAll(".port-note-log").forEach((n) => n.remove()); return c.textContent.slice(before); })(),
      portNotes: log.querySelectorAll(".port-note-log").length,
      imgs: log.querySelectorAll("img").length - imgsBefore,
      colors: [...log.querySelectorAll("font")].slice(fontsBefore).map((f) => f.getAttribute("color") ?? "").join(","),
      notShown: log.querySelectorAll(".not-shown").length,
      links: log.querySelectorAll("a[data-action]").length,
      okIcon: $("status_ok_2").style.visibility === "visible",
      failIcon: $("status_fail_2").style.visibility === "visible",
    };
  })()`);
}

/** what the log pane must show for these messages: each line's text and icon count, read by the browser's own parser */
async function expectedShown(applet: Applet): Promise<{ text: string; imgs: number; colors: string; notShown: number }> {
  const lines = applet.map(([t, raw]) => {
    const text = screenText(raw);
    return text === null ? null : logEntryHtml(String(t), text, CLASSIC_IMAGES);
  });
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

try {
  console.log(`Chrome: ${await b.js<string>("navigator.userAgent")}`);
  console.log(`cases: ${pickable.length} of ${corpus.length} are one file picked by name`);
  check(pickable.length === 382, `382 corpus cases are one picked file (${pickable.length})`);

  // ---------------------------------------------------------------- every pickable case
  const wrong: string[] = [];
  const counts = { true: 0, false: 0, hang: 0, error: 0, withUnshowable: 0 };
  const started = Date.now();
  for (const k of pickable) {
    const g = byId.get(k.id);
    if (g === undefined) { wrong.push(`${k.id}: no golden record`); continue; }
    const r = await runCase(k);
    if (r.last === null) { wrong.push(`${k.id}: the page never finished the run`); continue; }
    if ("error" in r.last) { counts.error++; wrong.push(`${k.id}: the page could not run it: ${r.last.error}`); continue; }
    const { run, timestamp } = r.last;
    const ret = run.hang ? null : run.ret;
    const thr = run.hang ? "TIMEOUT" : null;
    if (ret !== g.ret || thr !== g.thr) wrong.push(`${k.id}: ret/thr original ${g.ret}/${g.thr}, page ${ret}/${thr}`);
    const applet = run.applet.map(([t, m]) => [t, normalize(m, timestamp)] as [number, string]);
    if (JSON.stringify(applet) !== JSON.stringify(g.applet)) {
      const i = applet.findIndex((x, j) => JSON.stringify(x) !== JSON.stringify(g.applet[j]));
      wrong.push(`${k.id} applet[${i < 0 ? applet.length : i}]: original ${JSON.stringify(g.applet[i < 0 ? applet.length : i])}, page ${JSON.stringify(applet[i < 0 ? applet.length : i])}`);
    }
    if (normalize(run.mdLog, timestamp) !== g.mdLog) wrong.push(`${k.id}: the MD log text differs from the original's`);
    const want = await expectedShown(run.applet);
    if (r.logTail !== want.text) wrong.push(`${k.id}: the log pane's text is not Log.htm's for these messages`);
    if (r.imgs !== want.imgs) wrong.push(`${k.id}: the log pane shows ${r.imgs} icons, Log.htm ${want.imgs}`);
    if (r.colors !== want.colors) wrong.push(`${k.id}: the log pane's line colors are not Log.htm's`);
    if (r.notShown !== want.notShown) wrong.push(`${k.id}: ${r.notShown} "not shown" notes, expected ${want.notShown}`);
    if (want.notShown > 0) counts.withUnshowable++;
    if (r.portNotes !== (run.hang ? 1 : 0)) wrong.push(`${k.id}: ${r.portNotes} port notes in the log, expected ${run.hang ? 1 : 0}`);
    if (r.links !== (run.applet.some(([, m]) => m.includes("_MD_Log.htm")) ? 1 : 0)) wrong.push(`${k.id}: ${r.links} working log links`);
    const icons = run.hang ? [false, false] : [run.ret === "true", run.ret !== "true"];
    if (r.okIcon !== icons[0] || r.failIcon !== icons[1]) wrong.push(`${k.id}: step 2 icons ok=${r.okIcon} fail=${r.failIcon}, expected ok=${icons[0]} fail=${icons[1]}`);
    if (run.hang) counts.hang++;
    else counts[run.ret === "true" ? "true" : "false"]++;
  }
  console.log(`corpus: ${pickable.length} cases in ${((Date.now() - started) / 1000).toFixed(1)} s, ${JSON.stringify(counts)}`);
  check(wrong.length === 0, `every case: the page's run is the original's, and its log pane shows it as Log.htm did${wrong.length ? `; ${wrong.length} differ, first: ${wrong.slice(0, 4).join(" | ")}` : ""}`);

  // ---------------------------------------------------------------- the two alerts
  await openMdPage();
  const alerts = await b.js<{ type: string; typeIcon: boolean; typeStep2: boolean; file: string }>(`(async () => {
    const $ = (id) => document.getElementById(id);
    const shown = () => { const d = document.querySelector("dialog[open]"); return d ? d.querySelector("p").textContent : ""; };
    const close = () => document.querySelector("dialog[open] button").click();
    $("continue0").click();
    $("Continue1").click();
    await new Promise((r) => setTimeout(r, 20));
    const type = shown(), typeIcon = $("status_fail_1").style.visibility === "visible";
    const typeStep2 = $("row_step_2").style.visibility === "visible";
    close();
    document.querySelector('input[name="testType"][value="asset"]').click();
    $("Continue1").click();
    $("Continue2").click();
    await new Promise((r) => setTimeout(r, 20));
    const file = shown();
    close();
    return { type, typeIcon, typeStep2, file };
  })()`);
  check(alerts.type === "The type of Meta-data being tested must be selected." && alerts.typeIcon && !alerts.typeStep2,
    `no type picked: the original's alert, the stop icon, and step 2 stays hidden (${JSON.stringify(alerts)})`);
  check(alerts.file === "Please enter a valid Meta-data XML document filename", `no file picked: the original's alert (${JSON.stringify(alerts.file)})`);

  // ---------------------------------------------------------------- the log link, Add Comments, Log Legend
  const base0 = pickable.find((k) => k.id === "base@asset")!;
  const r0 = await runCase(base0);
  const opened = await b.js<{ html: string; mdLog: string; comment: string; legendRows: number }>(`(async () => {
    let url = null;
    window.open = (u) => { url = u; return null; };
    document.querySelector("#logText a[data-action]")?.click();
    const html = url === null ? "" : await (await fetch(url)).text();
    document.getElementById("add-comments").click();
    document.getElementById("comments-text").value = "checked by hand <b>bold</b>";
    document.getElementById("comments-send").click();
    const comment = document.getElementById("logText").lastElementChild.closest("font")?.textContent ?? document.getElementById("logText").textContent.slice(-80);
    document.getElementById("log-legend").click();
    const legendRows = document.querySelectorAll("dialog[open] table.legend tr").length;
    document.querySelector("dialog[open] input[type=button]").click();
    return { html, mdLog: window.classicMd.lastRun().run.mdLog, comment, legendRows };
  })()`);
  check(r0.last !== null && "run" in r0.last && r0.last.run.ret === "true", "base@asset passes in the page");
  const imagesAt = base + "classic/images/";
  check(opened.html.length > 0 && opened.html === logFileHtml(opened.mdLog, imagesAt),
    "the log link opens the MD log the run wrote, its icons pointed at this site, under a policy that allows no script");

  // a tested file's text reaches the log files as HTML: in the opened file, it must not run as script
  const hostile = await b.js<{ ran: boolean; loaded: boolean }>(`(async () => {
    const m = await import(new URL("../web/classic/log-pane.js", location.href).href);
    let url = null;
    window.open = (u) => { url = u; return null; };
    window.__logScriptRan = false;
    m.openLogFile('<p>log</p><script>top.__logScriptRan = true<\\/script><img src="nope.gif" onerror="top.__logScriptRan = true">');
    const f = document.createElement("iframe");
    const loaded = await new Promise((ok) => { f.onload = () => ok(true); f.src = url; document.body.append(f); setTimeout(() => ok(false), 5000); });
    await new Promise((r) => setTimeout(r, 300));
    f.remove();
    return { ran: window.__logScriptRan === true, loaded };
  })()`);
  check(hostile.loaded && !hostile.ran, `a script or event handler inside an opened log file does not run (loaded ${hostile.loaded}, ran ${hostile.ran})`);
  check(opened.comment.includes("checked by hand bold") && opened.comment.includes("************************"), `Add Comments writes the comment between the two rules, as type 6 (${JSON.stringify(opened.comment.slice(0, 80))})`);
  check(opened.legendRows === 8, `Log Legend lists the header and seven kinds of line (${opened.legendRows} rows)`);

  // ---------------------------------------------------------------- the front page
  await b.cdp("Page.navigate", { url: base + "classic/" });
  await b.until<boolean>("document.readyState === 'complete'", "the classic front page");
  const links = await b.js<[string, number][]>(`(async () => {
    const out = [];
    for (const a of document.querySelectorAll("a[href]")) {
      const u = new URL(a.getAttribute("href"), location.href);
      if (u.origin !== location.origin) continue;
      out.push([a.getAttribute("href"), (await fetch(u, { method: "GET" })).status]);
    }
    return out;
  })()`);
  check(links.length >= 4 && links.every(([, s]) => s === 200), `the front page's links on this site all load (${JSON.stringify(links)})`);
  const version = await b.js<string>(`document.getElementById("version").textContent`);
  const pkg: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;
  check(version === "v" + pkg, `the front page shows the version (${version})`);

  const foreign = b.requests.filter((u) => !u.startsWith(origin) && !u.startsWith("blob:") && !u.startsWith("data:"));
  check(foreign.length === 0, `no request left this site (${foreign.slice(0, 3).join(", ")})`);
} finally {
  await b.close();
  server.close();
}

if (failures.length) {
  console.error(`\nclassic-md-e2e: ${failures.length} FAILED`);
  process.exit(1);
}
console.log("\nclassic-md-e2e: all checks passed");
