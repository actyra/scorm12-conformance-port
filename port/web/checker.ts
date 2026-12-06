/**
 * The in-browser SCORM 1.2 course checker. It plays the same part as the MCP harness page (and the
 * original SCORTEInstructions.htm plus its applet), with no server:
 *   1. unpacks the chosen .zip in the tab and finds the SCO launch file from imsmanifest.xml,
 *   2. stores the files in Cache Storage, where sw.js serves them at course/<id>/...,
 *   3. sets window.API to the ported SCORTEDriver, records every call, and launches the SCO,
 *   4. End course unloads the SCO the way the original's Complete Test does (scoWin.close()), so
 *      courses that call LMSFinish from unload/pagehide still finish,
 *   5. reports the verdict by the same rules as the MCP server (mcp/report.ts).
 * One course per page load: the suite keeps static state (DMErrorManager, CMIRequest), so testing
 * another course reloads the page, as the MCP harness allows one run per session.
 */
import { SCORTEDriver, type ScoTestConfig } from "../src/sco-rte/driver.ts";
import { setJavaProfile } from "../src/java/runtime.ts";
import { DEFAULT_LEARNER, LOG_KIND, explainError, learnerValues, type Learner, type LogLine } from "../mcp/engine.ts";
import { readManifest } from "../mcp/manifest.ts";
import { failed, finishVerdict, groupFailures, notable, packageScoResult, FAILING, type Item, type FailureGroup, type PackageScoResult } from "../mcp/report.ts";
import { CP_TEMPDIR, STAND_IN_FOLDER, type Line } from "../mcp/package-report.ts";
import { readZip, ZipError } from "./zip.ts";
import { contentType, encodePath, locateManifest, normalizeInside, splitHref } from "./course.ts";
import { reportOf, runPifInBrowser, type PackageReport } from "./cp.ts";

// The original suite runs on a Java 8 plug-in, and every oracle record was taken under Java 8 number
// parsing. Without this the port's default "1.4" profile rejects values like "+3" and "0x10p0".
setJavaProfile("8");

const INIT_TIMEOUT_SECONDS = "20";
const QUIET_MS = 400;
const MAX_WAIT_MS = 3000;

type Phase = "choose" | "ready" | "running" | "done";

interface Results {
  verdict: string;
  basis: string;
  conformant: boolean;
  package: string;
  launch: string;
  total_calls: number;
  initialized: boolean;
  finished: boolean;
  sco_ended: boolean;
  failing_calls: number;
  failure_groups: FailureGroup[];
  packaging_problems: string[];
  missing_files: string[];
  session_log: LogLine[];
  reporter_log: LogLine[];
  calls: Item[];
  caveat: string;
}

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing from the page`);
  return el as T;
};

let phase: Phase = "choose";
let courseId = "";
let packageName = "";
let launchUrl = "";
let launchShown = "";
let problems: string[] = [];
const missing = new Set<string>();
const items: Item[] = [];
const sessionLog: LogLine[] = [];
let current: Item | null = null;
let finishItem: Item | null = null;
let initialized = false;
let scoEnded = false;
let lastCallAt = 0;
let results: Results | null = null;
/** the files the page serves the course from (paths inside the package), and the launch file and its query */
let served = new Map<string, Uint8Array>();
let launchRel = "";
let launchSuffix = "";

/** The Content Package test of the chosen zip: its state, for the page and the downloaded log. */
interface CpState {
  status: "running" | "checked" | "not checked";
  pifType: string;
  /** why the port does not replay this zip, or why the page could not run it */
  reason: string | null;
  report: PackageReport | null;
  /** after the run-time test: the package verdict the original prints, completed, or why it is not */
  completion: { sco_result: PackageScoResult | null; verdict: Line | null; why_not: string | null } | null;
}
let cpZip: Uint8Array | null = null;
let cpRun = 0;
let cp: CpState | null = null;

function line(type: string, message: string): LogLine {
  return { type, kind: LOG_KIND[type] ?? "other", message };
}

/**
 * Suite log messages are HTML fragments (the original wrote them into its log frame) and can echo
 * values the course sent. DOMParser builds an inert document: nothing in it loads or runs, unlike
 * innerHTML on an element of this page, where <img onerror> would execute.
 */
const inert = new DOMParser();
function plain(message: string): string {
  const text = inert.parseFromString(message, "text/html").body.textContent ?? "";
  return text.replace(/\s+/g, " ").trim();
}

function show(id: string, on: boolean): void {
  $(id).hidden = !on;
}

function setMessage(text: string, kind: "info" | "error" = "info"): void {
  const el = $("message");
  el.textContent = text;
  el.className = kind === "error" ? "message error" : "message";
  el.hidden = text === "";
}

function unsupported(): string | null {
  if (!window.isSecureContext) return "Open this page over https. Browsers only allow the checker's course server on secure pages.";
  if (!("serviceWorker" in navigator)) {
    return "This browser window cannot run the checker: service workers are turned off (Firefox private windows do this). Use a normal window of Chrome, Edge, Firefox or Safari.";
  }
  if (typeof DecompressionStream === "undefined" || typeof caches === "undefined") return "This browser is too old to unpack zip files. Update it, or use a current Chrome, Edge, Firefox or Safari.";
  try { new DecompressionStream("deflate-raw"); } catch { return "This browser cannot unpack zip files. Update it, or use a current Chrome, Edge, Firefox or Safari."; }
  return null;
}

// ---------------------------------------------------------------- course server (service worker)

/** the site root (this module is web/checker.js): the worker and the course/ folder it serves live there, whatever folder the page is in */
const SITE_ROOT = new URL("../", import.meta.url);
let swReady: Promise<unknown> | null = null;

function startServiceWorker(): void {
  swReady = navigator.serviceWorker.register(new URL("sw.js", SITE_ROOT).href).then(() => navigator.serviceWorker.ready);
  navigator.serviceWorker.onmessage = (ev: MessageEvent) => {
    const d = ev.data as { type?: string; id?: string; path?: string } | null;
    if (d && d.type === "scorm12-missing" && d.id === courseId && typeof d.path === "string") {
      missing.add(d.path);
      updateStatus();
    }
  };
}

function randomId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------- step 1: open the package

async function openPackage(file: File): Promise<void> {
  if (phase !== "choose") return;
  setMessage(`Reading ${file.name}...`);
  show("package", false);
  const buffer = await file.arrayBuffer();
  // the Content Package test runs on the zip's own bytes, apart from the course reader below: a zip that
  // reader refuses still gets the original's Content Package output, and a refusal here stops nothing there
  packageName = file.name;
  cpZip = new Uint8Array(buffer.slice(0));
  void runCp();
  let zip;
  try {
    zip = await readZip(buffer);
  } catch (e) {
    setMessage(e instanceof ZipError ? e.message : `Could not read ${file.name}: ${e instanceof Error ? e.message : String(e)}`, "error");
    return;
  }
  const loc = locateManifest([...zip.files.keys()]);
  problems = [];
  if (loc.problem) problems.push(loc.problem);
  if (!loc.path) { setMessage(loc.problem ?? "No imsmanifest.xml found.", "error"); return; }

  const manifest = readManifest(new TextDecoder("utf-8").decode(zip.files.get(loc.path)));
  for (const n of manifest.notes) problems.push(`Manifest: ${n}.`);
  if (manifest.schemaVersion !== null && manifest.schemaVersion.trim() !== "1.2") {
    problems.push(`The manifest's schemaversion is "${manifest.schemaVersion}". A SCORM 1.2 package says 1.2; this checker tests SCORM 1.2 behavior only.`);
  }
  if (!manifest.launch) {
    setMessage(`No course page to launch: the manifest has no SCO resource with an href (${manifest.notes.join("; ") || "nothing found"}).`, "error");
    return;
  }
  const { file: hrefFile, suffix } = splitHref(manifest.launch);
  let decoded = hrefFile;
  try { decoded = decodeURIComponent(hrefFile); } catch { /* keep as written */ }
  const launchPath = normalizeInside(loc.root + decoded);
  if (launchPath === null || !launchPath.startsWith(loc.root)) {
    setMessage(`The manifest's launch file "${manifest.launch}" points outside the package.`, "error");
    return;
  }
  if (!zip.files.has(launchPath)) {
    setMessage(`The manifest says the course starts at "${launchPath}", but that file is not in the zip. An LMS would show an error page. Fix the href in imsmanifest.xml or add the file.`, "error");
    return;
  }

  setMessage("Preparing the course...");
  await swReady;
  for (const key of await caches.keys()) if (key.startsWith("scorm12-course-")) await caches.delete(key);
  courseId = randomId();
  const cache = await caches.open("scorm12-course-" + courseId);
  const base = new URL(`course/${courseId}/`, SITE_ROOT);
  const entries = [...zip.files].filter(([p]) => p.startsWith(loc.root));
  for (let i = 0; i < entries.length; i += 64) {
    await Promise.all(
      entries.slice(i, i + 64).map(([p, data]) => {
        const rel = p.slice(loc.root.length);
        return cache.put(new URL(encodePath(rel), base).href, new Response(data as BodyInit, { headers: { "content-type": contentType(rel) } }));
      }),
    );
  }
  served = new Map(entries.map(([p, data]) => [p.slice(loc.root.length), data]));
  launchRel = launchPath.slice(loc.root.length);
  launchSuffix = suffix;
  launchShown = launchPath.slice(loc.root.length) + suffix;
  launchUrl = new URL(encodePath(launchPath.slice(loc.root.length)), base).href + suffix;
  phase = "ready";
  setMessage("");
  renderPackage(file.name, entries.length, manifest.scos.length, zip.skipped.length);
}

function renderPackage(name: string, files: number, scos: number, skipped: number): void {
  $("pkg-name").textContent = name;
  $("pkg-launch").textContent = launchShown;
  $("pkg-files").textContent = `${files} files` + (skipped ? ` (${skipped} macOS "__MACOSX" entries ignored)` : "") +
    (scos > 1 ? `; ${scos} SCOs in the manifest, testing the first one the course opens with` : "");
  renderList("pkg-problems", problems);
  show("package", true);
  $<HTMLButtonElement>("start").disabled = false;
  $<HTMLInputElement>("file").disabled = true;
}

function renderList(id: string, lines: string[]): void {
  const ul = $(id);
  ul.replaceChildren(...lines.map((t) => { const li = document.createElement("li"); li.textContent = t; return li; }));
  ul.hidden = lines.length === 0;
}

// ---------------------------------------------------------------- the Content Package test

/** Runs the original's Content Package test ("pif") on the chosen zip; a newer run replaces an older one. */
async function runCp(): Promise<void> {
  if (!cpZip) return;
  const run = ++cpRun;
  const pifType = $<HTMLSelectElement>("cp-type").value;
  cp = { status: "running", pifType, reason: null, report: null, completion: null };
  renderCp();
  let next: CpState;
  try {
    const out = await runPifInBrowser(cpZip, { zipName: packageName, pifType });
    next = "refusal" in out
      ? { status: "not checked", pifType, reason: out.refusal, report: null, completion: null }
      : { status: "checked", pifType, reason: null, report: reportOf(out.r, null), completion: null };
  } catch (e) {
    next = { status: "not checked", pifType, reason: `the page could not run the test: ${e instanceof Error ? e.message : String(e)}`, report: null, completion: null };
  }
  if (run !== cpRun) return;
  cp = next;
  if (phase === "done") await completeCp(run);
  if (run === cpRun) renderCp();
}

/** Why the page cannot complete the package verdict from its run-time test, or null when it can. */
function whyNotComplete(r: PackageReport): string | null {
  if (r.scoCount !== 1) {
    return `the original runs the test of each of its ${r.scoCount} SCOs before it prints a package verdict, and this page runs one course page per load. The MCP server's check_content_package can complete it, by running each SCO through start_sco_session.`;
  }
  const sco = r.scos[0]!;
  if (sco.launch_href === null) return `no href can stand for the SCO's launch line: ${sco.launch_note}.`;
  const q = sco.launch_href.search(/[?#]/);
  const suffix = q < 0 ? "" : sco.launch_href.slice(q);
  if (r.stored(sco.launch_href) !== launchRel || suffix !== launchSuffix) {
    return `the page ran "${launchRel}${launchSuffix}", but the original's SCO is "${sco.launch_line}", so the run-time test above is not the SCO test the original would run.`;
  }
  // the SCO reads its other files too: the page must have served exactly what the original's extraction leaves
  const differs = [...r.tree].find(([p, b]) => { const s = served.get(p); return s === undefined || s.length !== b.length || s.some((x, i) => x !== b[i]); })?.[0] ??
    [...served.keys()].find((p) => !r.tree.has(p));
  if (differs !== undefined || served.size !== r.tree.size) {
    return `the files this page served are not exactly the files the original's SCO test reads (what its extraction leaves in PackageImport\\)${differs !== undefined ? `, for example "${differs}"` : ""}.`;
  }
  return null;
}

/**
 * After the run-time test: the package verdict as the original's page completes it. Its rule is not the
 * SCO verdict: once the SCO tests start, any failed or terminate line counts against the package
 * (packageScoResult, shared with the MCP server's finish_sco_session).
 */
async function completeCp(run: number): Promise<void> {
  const st = cp;
  if (!st || st.status !== "checked" || !st.report || st.report.withheld === null || !cpZip) return;
  const why = whyNotComplete(st.report);
  if (why !== null) {
    st.completion = { sco_result: null, verdict: null, why_not: why };
    return;
  }
  const scoResult = packageScoResult([...items.flatMap((i) => i.log), ...sessionLog], finishItem !== null);
  if (scoResult.passed === null) {
    st.completion = { sco_result: scoResult, verdict: null, why_not: scoResult.reason };
    return;
  }
  const out = await runPifInBrowser(cpZip, { zipName: packageName, pifType: st.pifType, scoVerdict: scoResult.passed });
  if (run !== cpRun) return;
  if ("refusal" in out) {
    st.completion = { sco_result: scoResult, verdict: null, why_not: `the run with the SCO test's outcome was refused: ${out.refusal}` };
    return;
  }
  const done = reportOf(out.r, scoResult.passed);
  st.report = done;
  st.completion = { sco_result: scoResult, verdict: done.verdict, why_not: done.verdict === null ? "the original printed no package verdict line." : null };
}

/** Suite log text is HTML; the port shows paths as <pkg> and <ts>, which must stay text, not become tags. */
const cpText = (text: string): string => plain(text.replace(/<(pkg|ts|time)>/g, "&lt;$1&gt;"));

function renderCp(): void {
  show("cp", cp !== null);
  if (!cp) return;
  const status = $("cp-status");
  const para = (text: string): HTMLParagraphElement => { const el = document.createElement("p"); el.textContent = text; status.append(el); return el; };
  const original = (prefix: string, l: Line): void => {
    const el = para(prefix);
    const s = document.createElement("span");
    s.className = "original";
    s.textContent = l.text;
    el.append(s);
  };
  status.replaceChildren();
  const r = cp.report;
  const c = cp.completion;
  if (cp.status === "running") para("Running the original's Content Package test on the zip...");
  else if (cp.status === "not checked") {
    para(`Not checked: ${cp.reason}.`);
    para("The port refuses what it cannot replay exactly rather than guess at the original's answer. Nothing about the package's conformance follows from this; the run-time test is not affected.");
  } else if (r!.abortedWith !== null) {
    para(`The original's test stops with ${r!.abortedWith} on this zip and prints nothing more, so it gives no package verdict.`);
  } else if (c !== null && c.verdict !== null) {
    original("The original suite prints: ", c.verdict);
    para(`Completed from the run-time test of the package's one SCO above: ${c.sco_result!.reason}. That is the original page's rule: any failed line in a SCO's test counts against the package, whatever the SCO's own verdict.`);
  } else if (r!.withheld !== null) {
    para(`No package verdict: ${r!.withheld}.`);
    if (c !== null) para(`It cannot be completed here: ${c.why_not}`);
    else if (r!.scoCount === 1) para("Run the course (Start test, then End course): when that test is the SCO test the original would run, this page completes the verdict from it.");
    else para(`It cannot be completed here: ${whyNotComplete(r!) ?? ""}`);
  } else if (r!.verdict !== null) {
    original("The original suite prints: ", r!.verdict);
  } else {
    para("The original printed no package verdict line for this zip.");
  }
  if (r !== null) {
    const failures = r.screen.filter((l) => l.type === "failed").length;
    if (failures > 0) para(`Its screen log has ${failures} failed check${failures === 1 ? "" : "s"}.`);
    if ((c?.verdict ?? r.verdict)?.type === "conformant") para("As the original's own next line says, this is not ADL certification.");
  }

  const scos = r?.scos ?? [];
  $("cp-scos").replaceChildren(...scos.map((s) => {
    const li = document.createElement("li");
    const code = document.createElement("code");
    code.textContent = s.launch_line;
    li.append(code);
    if (s.launch_note) li.append(` (${s.launch_note})`);
    return li;
  }));
  show("cp-scos-block", scos.length > 0);

  const screen = r?.screen ?? [];
  $("cp-screen-count").textContent = String(screen.length);
  $("cp-screen").replaceChildren(...screen.map((l) => {
    const li = document.createElement("li");
    const t = document.createElement("span");
    t.className = "type";
    t.textContent = `${l.type}: `;
    li.append(t, cpText(l.text));
    return li;
  }));

  const files = r?.logFiles ?? [];
  $("cp-logs").replaceChildren(...files.map((f) => {
    const div = document.createElement("div");
    const h = document.createElement("h3");
    h.textContent = f.name;
    const ol = document.createElement("ol");
    ol.className = "log";
    ol.replaceChildren(...f.lines.map((l) => { const li = document.createElement("li"); li.textContent = `${l.type}: ${cpText(l.text)}`; return li; }));
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent = f.lines.length === 0 ? `No failed, warning or verdict lines (${f.omitted} other lines).` : `${f.omitted} other lines left out.`;
    div.append(h, ol, note);
    return div;
  }));
  show("cp-logs-block", files.length > 0);

  $("cp-assumed").textContent =
    `The original's output depends on Windows paths. Assumed here: the zip is in ${STAND_IN_FOLDER} and the suite is installed in its default folder, so <pkg> in the log stands for ${STAND_IN_FOLDER} and <ts> for ${CP_TEMPDIR}; log file names show the time as Log_<time>. ` +
    "The original orders the SCO list by those paths (a Java 8 HashSet), so a package with more than one SCO may be listed in another order than the original gives for your own folder. Replayed as the original runs on Java 8. " +
    "Verified in Chrome; in another browser the page first checks that its decompressor fails on damaged data as Chrome's does, and refuses if not.";
  $<HTMLSelectElement>("cp-type").disabled = cp.status === "running";
}

/** The Content Package test as the downloaded log and the copied summary carry it. */
function cpForLog(): Record<string, unknown> | null {
  if (!cp) return null;
  const r = cp.report;
  return {
    status: cp.status,
    option: "pif",
    pif_type: cp.pifType,
    reason: cp.reason,
    aborted_with: r?.abortedWith ?? null,
    original_verdict: cp.completion?.verdict?.text ?? (r?.withheld === null ? (r?.verdict?.text ?? null) : null),
    verdict_withheld: r?.withheld ?? null,
    completion: cp.completion,
    sco_count: r?.scoCount ?? null,
    scos: r?.scos ?? [],
    screen: r?.screen ?? [],
    log_files: r?.logFiles ?? [],
    assumed: { java: "8", package_folder: STAND_IN_FOLDER, testsuite_tempdir: CP_TEMPDIR, package_folder_is_stand_in: true },
  };
}

function cpSummary(): string[] {
  const l = cpForLog();
  if (!l) return [];
  const out = ["", "Content Package test (the original suite's own output, replayed; not a verdict of this checker's):"];
  if (l.status !== "checked") out.push(`- ${l.status === "running" ? "still running" : `not checked: ${String(l.reason)}`}`);
  else if (l.aborted_with) out.push(`- the original's test stops with ${String(l.aborted_with)} and prints no verdict`);
  else if (l.original_verdict) out.push(`- the original prints: "${String(l.original_verdict)}"`);
  else if (l.verdict_withheld) out.push(`- no package verdict: ${String(l.verdict_withheld)}${cp?.completion?.why_not ? `; not completed here: ${cp.completion.why_not}` : ""}`);
  else out.push("- the original printed no package verdict line");
  const failedLines = (l.screen as Line[]).filter((x) => x.type === "failed" || x.type === "terminate");
  for (const x of failedLines.slice(0, 25)) out.push(`    ${x.type}: ${cpText(x.text)}`);
  return out;
}

// ---------------------------------------------------------------- step 2: run the course

function learnerFromForm(): Learner {
  const out: Learner = { ...DEFAULT_LEARNER };
  for (const input of document.querySelectorAll<HTMLInputElement>("#learner input[data-key]")) {
    (out as unknown as Record<string, string>)[input.dataset.key as string] = input.value;
  }
  return out;
}

function describeArg(a: unknown): unknown {
  if (a === undefined) return { undefined: true };
  if (a === null || typeof a === "string") return a;
  return { nonString: String(a) };
}

function javaClassOf(e: unknown): string {
  if (e && typeof e === "object" && "javaClass" in e) return String((e as { javaClass: unknown }).javaClass);
  if (e instanceof Error) return e.name;
  return String(e);
}

function startTest(): void {
  if (phase !== "ready") return;
  phase = "running";
  const frame = $<HTMLIFrameElement>("sco");
  const driver = new SCORTEDriver({
    log: (entry) => {
      const l = line(entry.type, entry.message);
      if (current) current.log.push(l);
      else sessionLog.push(l);
    },
    launchSCO: () => { frame.src = launchUrl; },
    terminateTest: (code) => sessionLog.push(line("9", `The suite ended the test (code ${code}).`)),
  });

  const wrap = (method: string, fn: (...a: unknown[]) => string) => (...args: unknown[]): string => {
    const rec: Item = { index: items.length, method, args: args.map(describeArg), returned: null, threw: null, errorCode: "", log: [] };
    items.push(rec);
    const outer = current;
    current = rec;
    try {
      const r = fn.apply(driver, args);
      rec.returned = r;
      return r;
    } catch (e) {
      rec.threw = javaClassOf(e);
      throw e;
    } finally {
      rec.errorCode = driver.peekErrorCode();
      current = outer;
      lastCallAt = performance.now();
      if (method === "LMSInitialize" && rec.returned === "true") initialized = true;
      if (method === "LMSFinish" && rec.returned === "true" && !finishItem) {
        rec.verdict = driver.verdict;
        finishItem = rec;
      }
      updateStatus();
    }
  };
  const api = {
    LMSInitialize: wrap("LMSInitialize", driver.LMSInitialize as (...a: unknown[]) => string),
    LMSFinish: wrap("LMSFinish", driver.LMSFinish as (...a: unknown[]) => string),
    LMSGetValue: wrap("LMSGetValue", driver.LMSGetValue as (...a: unknown[]) => string),
    LMSSetValue: wrap("LMSSetValue", driver.LMSSetValue as (...a: unknown[]) => string),
    LMSCommit: wrap("LMSCommit", driver.LMSCommit as (...a: unknown[]) => string),
    LMSGetLastError: wrap("LMSGetLastError", driver.LMSGetLastError as (...a: unknown[]) => string),
    LMSGetErrorString: wrap("LMSGetErrorString", driver.LMSGetErrorString as (...a: unknown[]) => string),
    LMSGetDiagnostic: wrap("LMSGetDiagnostic", driver.LMSGetDiagnostic as (...a: unknown[]) => string),
  };
  (window as unknown as { API: typeof api }).API = api;

  const v = learnerValues(learnerFromForm());
  const learner: ScoTestConfig = {
    studentId: v[0], studentName: v[1], credit: v[2], lessonMode: v[3], launchData: v[4],
    commentsFromLms: v[5], masteryScore: v[6], maxTimeAllowed: v[7], timeLimitAction: v[8],
  };
  show("setup", false);
  show("test", true);
  updateStatus();
  driver.startTest(launchUrl, INIT_TIMEOUT_SECONDS, learner);
}

function updateStatus(): void {
  const parts = [`${items.length} API calls`, initialized ? "LMSInitialize called" : "waiting for LMSInitialize"];
  if (finishItem) parts.push("LMSFinish called");
  const failing = items.filter(failed).length;
  if (failing) parts.push(`${failing} with problems`);
  if (missing.size) parts.push(`${missing.size} missing file${missing.size === 1 ? "" : "s"}`);
  $("status").textContent = parts.join(" · ");
}

/** Unloads the SCO like the original's Complete Test, waits for its last calls, then reports. */
async function endCourse(): Promise<void> {
  if (phase !== "running" || scoEnded) return;
  scoEnded = true;
  $<HTMLButtonElement>("end").disabled = true;
  $("status").textContent = "Ending the course...";
  $<HTMLIFrameElement>("sco").src = "about:blank";
  const started = performance.now();
  lastCallAt = Math.max(lastCallAt, started);
  while (performance.now() - started < MAX_WAIT_MS && performance.now() - lastCallAt < QUIET_MS) {
    await new Promise((r) => setTimeout(r, 50));
  }
  phase = "done";
  results = buildResults();
  renderResults(results);
  // the package verdict, when the run-time test just run is the SCO test the original would run
  const run = cpRun;
  await completeCp(run);
  if (run === cpRun) renderCp();
}

// ---------------------------------------------------------------- step 3: results

function buildResults(): Results {
  const failing = items.filter(failed);
  const { verdict, basis } = finishVerdict(finishItem);
  return {
    verdict,
    basis,
    conformant: verdict !== "NON-CONFORMANT",
    package: packageName,
    launch: launchShown,
    total_calls: items.length,
    initialized,
    finished: finishItem !== null,
    sco_ended: scoEnded,
    failing_calls: failing.length,
    failure_groups: groupFailures(failing),
    packaging_problems: problems,
    missing_files: [...missing],
    session_log: sessionLog,
    reporter_log: finishItem ? finishItem.log : [],
    calls: items,
    caveat:
      "Only the calls made along the paths you took were tested. This verdict is the SCO Run-Time Environment test of the one course page that ran, not of the package; the original suite's Content Package test of the zip is reported apart (content_package).",
  };
}

function cell(row: HTMLTableRowElement, text: string, cls?: string): void {
  const td = row.insertCell();
  td.textContent = text;
  if (cls) td.className = cls;
}

function callText(i: Item): string {
  return `${i.method}(${i.args.map((a) => (typeof a === "string" ? JSON.stringify(a) : a === null ? "null" : JSON.stringify(a))).join(", ")})`;
}

function errorText(code: string): string {
  const e = explainError(code);
  return e.known && code !== "0" ? `${code} ${e.description}` : code;
}

function renderCalls(all: boolean): void {
  const body = $<HTMLTableSectionElement>("calls-body");
  const list = all ? items : items.filter(failed);
  const frag = document.createDocumentFragment();
  for (const i of list) {
    const row = document.createElement("tr");
    row.id = `call-${i.index}`;
    if (failed(i)) row.className = "bad";
    cell(row, String(i.index));
    cell(row, callText(i), "mono");
    cell(row, i.threw ? `threw ${i.threw}` : JSON.stringify(i.returned), "mono");
    cell(row, errorText(i.errorCode));
    cell(row, notable(i.log).map((l) => `${l.kind}: ${plain(l.message)}`).join("\n"));
    frag.appendChild(row);
  }
  body.replaceChildren(frag);
  $("calls-shown").textContent = all ? `All ${items.length} calls.` : `${list.length} call${list.length === 1 ? "" : "s"} with problems (of ${items.length}).`;
}

function renderResults(r: Results): void {
  show("test", false);
  show("results", true);
  const v = $("verdict");
  v.className = r.conformant ? "verdict good" : "verdict bad";
  $("verdict-headline").textContent = r.conformant ? "SCO run-time test: conformant" : "SCO run-time test: not conformant";
  $("verdict-label").textContent = r.verdict;
  $("verdict-basis").textContent = r.basis;

  const notes: string[] = [];
  if (!r.finished && !r.initialized) notes.push("The course never called LMSInitialize, so it never connected to the LMS. Check that it looks for the API object in its parent windows (SCORM 1.2 uses window.API, not API_1484_11).");
  if (!r.finished && r.initialized) notes.push("The course connected but never called LMSFinish. In an LMS its data may not be saved and it may never show as complete.");
  if (r.session_log.some((l) => FAILING.has(l.type))) notes.push(...r.session_log.filter((l) => FAILING.has(l.type)).map((l) => plain(l.message)));
  renderList("result-notes", notes);
  renderList("result-packaging", r.packaging_problems);
  show("packaging-block", r.packaging_problems.length > 0);
  renderList("result-missing", r.missing_files);
  show("missing-block", r.missing_files.length > 0);

  $("result-counts").textContent = `${r.total_calls} API calls, ${r.failing_calls} with failed checks.`;
  const gb = $<HTMLTableSectionElement>("groups-body");
  gb.replaceChildren();
  for (const g of r.failure_groups) {
    const row = gb.insertRow();
    cell(row, plain(g.message));
    cell(row, String(g.calls));
    const td = row.insertCell();
    g.first_calls.forEach((n, k) => {
      if (k) td.append(", ");
      const a = document.createElement("a");
      a.href = `#call-${n}`;
      a.textContent = `#${n}`;
      td.append(a);
    });
  }
  show("groups-block", r.failure_groups.length > 0);
  $<HTMLInputElement>("show-all").checked = r.failing_calls === 0;
  renderCalls(r.failing_calls === 0);
  $("verdict").focus();
}

function summaryText(r: Results): string {
  const out = [
    "SCORM 1.2 SCO Run-Time Environment test (TypeScript port of the ADL SCORM 1.2 Conformance Test Suite 1.2.7)",
    `Package: ${r.package}`,
    `Launch file: ${r.launch}`,
    `Verdict: ${r.verdict}. ${r.basis}`,
    `${r.total_calls} API calls, ${r.failing_calls} with failed checks.`,
  ];
  if (r.packaging_problems.length) out.push("", "Packaging problems:", ...r.packaging_problems.map((p) => `- ${p}`));
  if (r.missing_files.length) out.push("", "Files the course asked for that are not in the zip:", ...r.missing_files.map((p) => `- ${p}`));
  if (r.failure_groups.length) {
    out.push("", "Failed checks, grouped by message:");
    for (const g of r.failure_groups) out.push(`- ${plain(g.message)} (${g.calls} call${g.calls === 1 ? "" : "s"}; first at #${g.first_calls.join(", #")})`);
    out.push("", "First failing calls:");
    for (const i of r.calls.filter(failed).slice(0, 25)) {
      out.push(`#${i.index} ${callText(i)} -> ${i.threw ? `threw ${i.threw}` : JSON.stringify(i.returned)}, error code ${errorText(i.errorCode)}`);
      for (const l of notable(i.log)) out.push(`    ${l.kind}: ${plain(l.message)}`);
    }
  }
  out.push(...cpSummary());
  out.push("", r.caveat);
  return out.join("\n");
}

async function copySummary(): Promise<void> {
  if (!results) return;
  const text = summaryText(results);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  $("copied").textContent = "Copied. Paste it to your AI assistant and ask it to fix exactly these calls.";
}

function downloadLog(): void {
  if (!results) return;
  const blob = new Blob([JSON.stringify({ checker: "scorm12-conformance-port web checker", version: document.documentElement.dataset.version ?? "", ...results, content_package: cpForLog() }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = packageName.replace(/\.zip$/i, "") + "-scorm12-test.json";
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------------------------------------------------------------- wiring

function init(): void {
  const why = unsupported();
  if (why) {
    setMessage(why, "error");
    $<HTMLInputElement>("file").disabled = true;
    return;
  }
  startServiceWorker();
  const input = $<HTMLInputElement>("file");
  input.addEventListener("change", () => { if (input.files && input.files[0]) void openPackage(input.files[0]); });
  const drop = $("drop");
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    const f = e.dataTransfer?.files[0];
    if (f) void openPackage(f);
  });
  $("start").addEventListener("click", startTest);
  $("cp-type").addEventListener("change", () => void runCp());
  $("end").addEventListener("click", () => void endCourse());
  $("show-all").addEventListener("change", (e) => renderCalls((e.target as HTMLInputElement).checked));
  $("copy").addEventListener("click", () => void copySummary());
  $("download").addEventListener("click", downloadLog);
  for (const id of ["again", "again-top"]) $(id).addEventListener("click", () => location.reload());
  for (const input of document.querySelectorAll<HTMLInputElement>("#learner input[data-key]")) {
    input.value = (DEFAULT_LEARNER as unknown as Record<string, string>)[input.dataset.key as string] ?? "";
  }
}

/** Handle for automated checks (web/verify/checker-e2e.ts) and for curious users in the console. */
(window as unknown as { scormChecker: unknown }).scormChecker = {
  state: () => ({ phase, calls: items.length, initialized, finished: finishItem !== null, scoEnded, missing: [...missing], courseId }),
  results: () => results,
  contentPackage: () => cpForLog(),
  endCourse: () => endCourse(),
};

init();
