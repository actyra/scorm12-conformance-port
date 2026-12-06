/**
 * The classic view's Content Package test: ContentPackageInstructions.htm (legacy/TestSuite/contentpackage),
 * its six steps and its log lines as the original wrote them. In place of its two applets:
 *   ContentPackageDriver   the port's runManifestTest / runMediaTest / runPifTest (src/cp/manifest-test.ts)
 *   SCORTEDriver           one port SCORTEDriver (src/sco-rte/driver.ts) for every SCO, as API
 *
 * The page's own functions keep their names and their order of log lines, alerts and status icons.
 *
 * Where the browser cannot do what the original did:
 *   - the package: the original read the manifest (or zip) path typed or picked, and the files beside it on
 *     disk. Here "Package (PIF)" picks the zip; the two other options pick the package's folder, whose files
 *     the browser reads, and then the manifest in it. The folder is taken to be C:\pkg, so the log shows that.
 *   - the run: the original's startValidateTest returned when the manifest was tested, and setSCOConformance
 *     printed the package verdict after the SCO tests. The port runs the whole test in one call, with the SCO
 *     verdict as an input, so the page runs it at Begin Test without the verdict and again with it at the end,
 *     and shows the second run's messages after the first's (test/cp-continuation.test.ts proves the first is
 *     exactly the start of the second, for every corpus case).
 *   - the SCOs: served from this browser (sw.js, at course/<id>/), each in a new window as in the original.
 *   - alert(): a dialog in the page.
 *   - the log links: open the CP_Log.htm and MD_<n>_Log.htm files the run wrote, in a new tab.
 */
import { CpNotPorted, normalizePaths, runManifestTest, runMediaTest, type ManifestTestResult, type MdLogFile, type MediaTestResult } from "../../src/cp/manifest-test.ts";
import { MD_LOG_HEAD, renderCpLog, type LogLine } from "../../src/cp/log.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";
import { SCORTEDriver } from "../../src/sco-rte/driver.ts";
import { CP_TEMPDIR, STAND_IN_FOLDER, launchHandoff } from "../../mcp/package-report.ts";
import { runPifInBrowser } from "../cp.ts";
import { contentType, encodePath } from "../course.ts";
import { showDialog } from "../lms/ui.ts";
import { LogPane, openLogFile } from "./log-pane.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const inst = $<HTMLFormElement>("inst");
const field = <T extends HTMLElement = HTMLInputElement>(name: string): T => inst.elements.namedItem(name) as unknown as T;
const show = (id: string, on = true): void => { $(id).style.visibility = on ? "visible" : "hidden"; };
const button = (name: string): HTMLInputElement => field(name);
const TITLE = "Content Package Test";
const NBSP7 = "&nbsp;".repeat(7);

// the log message types (the original's _INFO ... _OTHER)
const INFO = 0;
const FAILED = 3;
const TERMINATE = 4;
const OTHER = 9;

const pane = new LogPane(document, $("log"));

// ---------------------------------------------------------------- the original page's globals

let testType = "";
let pifType = "";
let timeoutValue = "";
let studentid = "User01";
let studentname = "Student, Joe";
let credit = "credit";
let mode = "normal";
let launchdata = "";
const commentsfromlms = "";
const masteryscore = "";
const maxtimeallowed = "";
const timelimitaction = "continue,no message";
let scoWin: Window | null = null;
let scoToTest = "";
let currentIndex = 0;
const listOfSCOs: string[] = [];
let doSCOTest = true;
let overallSCOResult = true;
let inSCOTest = false;

// ---------------------------------------------------------------- the port's state

/** what Begin Test read, kept for the run with the SCO verdict */
type Source =
  | { kind: "files"; files: Map<string, Uint8Array>; manifest: string }
  | { kind: "zip"; zip: Uint8Array; zipName: string };
type Folders = { rootDir: string; tsDir: string; time: string };
type AnyResult = ManifestTestResult & Partial<Pick<MediaTestResult, "scoCount" | "jsCalls" | "mdLogs">> & { extracted?: [string, Uint8Array | null][] };

let source: Source | null = null;
let folders: Folders | null = null;
let pinned: Folders | null = null;
let first: AnyResult | null = null;
let latest: AnyResult | null = null;

/** the files the SCO windows are served from, and the launch lines' mapping onto them */
let served: { base: URL; handOn: ReturnType<typeof launchHandoff>["handOn"] } | null = null;
let servingProblem = "The package's files are not being served yet.";

/** for anyone checking the page (web/verify/classic-cp-e2e.ts reads it); plain data only */
interface LastRun {
  testType: string;
  pifType: string;
  folders: Folders;
  /** the run refused (a part of the original the port does not reproduce) or failed: nothing is claimed */
  refusal: string | null;
  ret: boolean | null;
  scoCount: number;
  /** the launch lines the run handed to addTestSCO, as written */
  scos: string[];
  /** the messages of the run at Begin Test, as written */
  applet: LogLine[];
  /** the verdict passed to setSCOConformance at the end of the SCO tests, and what that run added */
  verdict: boolean | null;
  tail: LogLine[] | null;
  overallSCOResult: boolean;
  /** Begin Test has done everything it does (the SCO files are served and step 4 shown, when there are SCOs) */
  settled: boolean;
}
let lastRun: LastRun | null = null;

function timestamp(d = new Date()): string {
  const p = (n: number, w = 2): string => String(n).padStart(w, "0");
  return `${p(d.getFullYear(), 4)}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function portNote(text: string): void {
  const p = document.createElement("div");
  p.className = "port-note-log";
  p.textContent = text;
  $("logText").append(p);
  p.scrollIntoView?.({ block: "end" });
}

// ---------------------------------------------------------------- the two ways a line reaches the log

/** the page's writeLogEntry: a failed or terminating line during the SCO tests makes the SCOs non-conformant */
function writeLogEntry(type: number, msg: string): void {
  if (inSCOTest && (type === FAILED || type === TERMINATE)) overallSCOResult = false;
  pane.writeLogEntry(type, msg);
}

/**
 * A line one of the applets logged (LogWriterLocal: an eval of writeLogEntry(type, '...')). When the eval
 * failed, the page never saw the line, so it counted nothing.
 */
function appletLog(type: number | string, raw: string): void {
  const text = pane.appletMessage(type, raw);
  if (text === null) return;
  const t = Number(type);
  if (inSCOTest && (t === FAILED || t === TERMINATE)) overallSCOResult = false;
}

// ---------------------------------------------------------------- the SCO RTE applet (APIImplementation)

const driver = new SCORTEDriver({
  log: (entry) => appletLog(entry.type, entry.message),
  launchSCO: (url, errors) => launchSCO(url, errors),
  terminateTest: () => terminateTest(),
});
const API = {
  LMSInitialize: (a: unknown): string => driver.LMSInitialize(a),
  LMSFinish: (a: unknown): string => driver.LMSFinish(a),
  LMSGetValue: (a: unknown): string => driver.LMSGetValue(a),
  LMSSetValue: (a: unknown, b: unknown): string => driver.LMSSetValue(a, b),
  LMSCommit: (a: unknown): string => driver.LMSCommit(a),
  LMSGetLastError: (): string => driver.LMSGetLastError(),
  LMSGetErrorString: (a: unknown): string => driver.LMSGetErrorString(a),
  LMSGetDiagnostic: (a: unknown): string => driver.LMSGetDiagnostic(a),
};
(window as unknown as { API: typeof API }).API = API;

// the course server: sw.js sits at the site's root, one folder up, and serves course/<id>/
let swReady: Promise<unknown> | null = null;
if (window.isSecureContext && "serviceWorker" in navigator && typeof caches !== "undefined") {
  swReady = navigator.serviceWorker.register("../sw.js").then(() => navigator.serviceWorker.ready);
  swReady.catch(() => { swReady = null; });
} else {
  servingProblem = "This browser cannot serve the package's files to the SCO window: it needs a secure (https) page with service workers turned on.";
}

function randomId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** puts the files the original's SCO test reads where sw.js serves them */
async function serveFiles(tree: Map<string, Uint8Array>): Promise<void> {
  served = null;
  if (swReady === null) return;
  try {
    await swReady;
    for (const key of await caches.keys()) if (key.startsWith("scorm12-course-")) await caches.delete(key);
    const id = randomId();
    const cache = await caches.open("scorm12-course-" + id);
    const base = new URL(`../course/${id}/`, location.href);
    const entries = [...tree];
    for (let i = 0; i < entries.length; i += 64) {
      await Promise.all(
        entries.slice(i, i + 64).map(([p, data]) =>
          cache.put(new URL(encodePath(p), base).href, new Response(data as BodyInit, { headers: { "content-type": contentType(p) } })),
        ),
      );
    }
    served = { base, handOn: launchHandoff(tree.keys()).handOn };
  } catch (e) {
    servingProblem = "This browser could not store the package's files for the SCO window (" + (e instanceof Error ? e.message : String(e)) + ").";
  }
}

/** CP_SCOWrapper.htm's launchSCO reads opener.scoToTest; here the wrapper asks for the URL that opens it */
function scoToOpen(): { url: string } | { note: string } | null {
  if (scoToTest === "") return null;
  if (served === null || folders === null) return { note: `The original's window would open ${scoToTest} here. ${servingProblem}` };
  const h = served.handOn(normalizePaths(scoToTest, folders.tsDir, folders.rootDir));
  if (h.launch_href === null) return { note: `The original's window would open ${scoToTest} here, but ${h.launch_note}.` };
  return { url: new URL(h.launch_href, served.base).href };
}

(window as unknown as { classicCp: unknown }).classicCp = {
  lastRun: (): LastRun | null => (lastRun === null ? null : structuredClone({ ...lastRun, overallSCOResult })),
  /** the folders and log time of the next Begin Test (the e2e runs each corpus case where its record was made) */
  pinFolders: (o: Folders): void => { pinned = { ...o }; },
  scoToOpen,
};

// ---------------------------------------------------------------- the content package applet

/** startValidateTest, then what validate() does when it returns; with a verdict, setSCOConformance too */
async function runTest(verdict: boolean | null): Promise<{ r: AnyResult } | { refusal: string }> {
  if (source === null || folders === null) return { refusal: "nothing was picked" };
  const { rootDir, tsDir, time } = folders;
  setJavaProfile("8");
  try {
    if (source.kind === "zip") {
      const out = await runPifInBrowser(source.zip, { zipName: source.zipName, pifType, scoVerdict: verdict, rootDir, tsDir, time, rawPaths: true });
      return out;
    }
    const input = { files: source.files, manifest: source.manifest, pifType, rootDir, tsDir, time, rawPaths: true };
    return { r: testType === "manifest" ? runManifestTest(input) : runMediaTest({ ...input, scoVerdict: verdict }) };
  } catch (e) {
    if (e instanceof CpNotPorted) return { refusal: e.message };
    return { refusal: "the port failed: " + (e instanceof Error ? `${e.name}: ${e.message}` : String(e)) };
  }
}

/** the href of a log file the run wrote, as its link in the log names it */
const logHref = (name: string): string => (folders!.tsDir + "\\Log_" + folders!.time + "\\" + name).replace(/\\/g, "/");

function fileText(f: { log: LogLine[] | null; logFinished: boolean | null; logRaw: string | null }, head?: string): string {
  if (f.log === null) return f.logRaw ?? "";
  return head === undefined ? renderCpLog(f.log, f.logFinished ?? true) : renderCpLog(f.log, f.logFinished ?? true, head);
}

/** the log links of a run: each opens the file as the latest run wrote it */
function linkLogs(r: AnyResult): void {
  pane.onLink(logHref("CP_Log.htm"), () => { if (latest !== null) openLogFile(fileText(latest)); });
  for (const f of r.mdLogs ?? []) {
    pane.onLink(logHref(f.name), () => {
      const now: MdLogFile | undefined = latest?.mdLogs?.find((m) => m.name === f.name);
      if (now !== undefined) openLogFile(fileText(now, MD_LOG_HEAD));
    });
  }
}

// ---------------------------------------------------------------- initializeTest

$("topOfForm").scrollIntoView();
field("pname").value = "";
field("pversion").value = "";
field("pvname").value = "";

// ---------------------------------------------------------------- startTest

button("continue0").addEventListener("click", () => {
  const cDate = new Date();
  let logMsg = "Test Identification Information:<br />";
  logMsg += NBSP7 + "Date: " + cDate.toLocaleString() + "<br />";
  logMsg += NBSP7 + "Content Package Product: " + field("pname").value + "<br />";
  logMsg += NBSP7 + "Content Package Version: " + field("pversion").value + "<br />";
  logMsg += NBSP7 + "Content Package " + "Vendor/Developer: " + field("pvname").value;
  logMsg += "<br />";
  writeLogEntry(INFO, logMsg);
  show("row_step_1");
  $("row_step_1").scrollIntoView();
  button("continue0").disabled = true;
  for (const n of ["pname", "pversion", "pvname"]) field(n).readOnly = true;
});

// ---------------------------------------------------------------- step1

button("Continue1").addEventListener("click", async () => {
  const type = inst.querySelector<HTMLInputElement>('input[name="testTypeChoice"]:checked')?.value ?? "";
  if (type === "manifest") doSCOTest = false;
  if (type !== "") {
    testType = type;
    // the browser reads a folder's files only when the folder itself is picked
    const xmlfile = $<HTMLInputElement>("xmlfile");
    xmlfile.webkitdirectory = type !== "pif";
    $("pick-note").textContent = type === "pif"
      ? "Pick the package's zip file."
      : "Pick the package's folder (the browser reads every file in it, as the original read them from disk), then the manifest in it.";
    $("manifest-row").hidden = type === "pif";
    show("status_ok_1");
    show("row_step_2");
    show("step_2");
    $("row_step_2").scrollIntoView();
    button("Continue1").disabled = true;
  } else {
    show("status_fail_1");
    await showDialog(document, TITLE, "The type of SCORM Content Package Profile being tested must be selected.", ["OK"]);
    show("status_fail_1", false);
  }
});

// ---------------------------------------------------------------- step2

button("Continue2").addEventListener("click", async () => {
  const type = inst.querySelector<HTMLInputElement>('input[name="pifTypeChoice"]:checked')?.value ?? "";
  if (type !== "") {
    pifType = type;
    show("status_ok_2");
    show("row_step_3");
    show("step_3");
    $("row_step_3").scrollIntoView();
    button("Continue2").disabled = true;
  } else {
    show("status_fail_2");
    await showDialog(document, TITLE, "The type of SCORM Package being tested must be selected.", ["OK"]);
    show("status_fail_2", false);
  }
});

// ---------------------------------------------------------------- step 3: the folder's manifest

/** a picked file's path inside the picked folder */
const insideFolder = (f: File): string => {
  const rel = f.webkitRelativePath;
  return rel === "" ? f.name : rel.slice(rel.indexOf("/") + 1);
};

$<HTMLInputElement>("xmlfile").addEventListener("change", () => {
  const pick = $<HTMLSelectElement>("manifestfile");
  pick.replaceChildren();
  if (testType === "pif") return;
  const paths = [...($<HTMLInputElement>("xmlfile").files ?? [])].map(insideFolder).sort();
  for (const p of paths) pick.add(new Option(p, p));
  pick.value = paths.find((p) => p === "imsmanifest.xml") ?? paths.find((p) => /\.xml$/i.test(p)) ?? paths[0] ?? "";
});

// ---------------------------------------------------------------- validate

button("Continue3").addEventListener("click", async () => {
  const xmlfile = $<HTMLInputElement>("xmlfile");
  const picked = [...(xmlfile.files ?? [])];
  const manifest = $<HTMLSelectElement>("manifestfile").value;
  if (picked.length === 0 || (testType !== "pif" && manifest === "")) return;

  xmlfile.disabled = true;
  $<HTMLSelectElement>("manifestfile").disabled = true;
  button("Continue3").disabled = true;

  writeLogEntry(INFO, "*".repeat(42));
  writeLogEntry(INFO, "Reading and parsing the Manifest.");
  writeLogEntry(INFO, "This may take a few minutes, please be patient.");
  writeLogEntry(INFO, "*".repeat(42));
  await showDialog(document, TITLE, "Reading and parsing the Manifest.  This may take a few minutes, please be patient.", ["OK"]);

  if (testType === "pif") {
    const f = picked[0]!;
    source = { kind: "zip", zip: new Uint8Array(await f.arrayBuffer()), zipName: f.name };
  } else {
    const files = new Map<string, Uint8Array>();
    for (const f of picked) files.set(insideFolder(f), new Uint8Array(await f.arrayBuffer()));
    source = { kind: "files", files, manifest };
  }
  folders = pinned ?? { rootDir: STAND_IN_FOLDER, tsDir: CP_TEMPDIR, time: timestamp() };
  const out = await runTest(null);
  const run: LastRun = {
    testType, pifType, folders, refusal: null, ret: null, scoCount: 0, scos: [], applet: [], verdict: null, tail: null, overallSCOResult, settled: false,
  };
  lastRun = run;
  if ("refusal" in out) {
    run.refusal = out.refusal;
    portNote("The port could not run this test, so it gives no result for this package (" + out.refusal + ").");
    run.settled = true;
    return;
  }
  const r = out.r;
  first = r;
  latest = r;
  linkLogs(r);
  for (const [type, message] of r.applet) appletLog(type, message);
  const scos = (r.jsCalls ?? []).filter((c) => c[0] === "addTestSCO").map((c) => c[1]!);
  Object.assign(run, { ret: r.ret, scoCount: r.scoCount ?? 0, scos, applet: r.applet });

  show(r.ret ? "status_ok_3" : "status_fail_3");

  // if testing a package, there may not be any SCOs to test (the run gave setSCOConformance(true) its verdict)
  const numSCOs = r.scoCount ?? 0;
  if (numSCOs === 0) {
    doSCOTest = false;
    overallSCOResult = true;
  }
  if (doSCOTest) {
    listOfSCOs.push(...scos);
    const tree = new Map<string, Uint8Array>();
    if (source.kind === "files") for (const [p, b] of source.files) tree.set(p, b);
    else for (const [p, b] of r.extracted ?? []) if (b !== null) tree.set(p, b);
    await serveFiles(tree);
    show("filler");
    show("row_step_4");
    show("step_4");
    $("filler").scrollIntoView();
    $("row_step_4").scrollIntoView();
  }
  run.settled = true;
});

// ---------------------------------------------------------------- step4

button("Continue4").addEventListener("click", () => {
  timeoutValue = field("inittimeout").value;
  const n = Number(timeoutValue);
  if (isNaN(n) || n < 0) {
    // the original adds to an undeclared errMsg here: the script error ends the function before its alert,
    // so it shows nothing at all
    $("timeout-note").textContent = "The original page does nothing here: its check of this value stops with a script error before it shows a message. Enter a number of seconds, 0 or more.";
    return;
  }
  $("timeout-note").textContent = "";
  show("status_ok_4");
  show("row_step_5");
  show("step_5");
  $("row_step_5").scrollIntoView();
  button("Continue4").disabled = true;
});

// ---------------------------------------------------------------- step5

button("Continue5").addEventListener("click", () => {
  if (field("f_studentid").value !== "") studentid = field("f_studentid").value;
  if (field("f_studentname").value !== "") studentname = field("f_studentname").value;
  if (field<HTMLSelectElement>("f_creditflag").value !== "") credit = field<HTMLSelectElement>("f_creditflag").value;
  if (field<HTMLSelectElement>("f_lessonmodeflag").value !== "") mode = field<HTMLSelectElement>("f_lessonmodeflag").value;
  if (field("f_launchdata").value !== "") launchdata = field("f_launchdata").value;
  show("status_ok_5");
  show("row_step_6");
  show("step_6");
  $("row_step_6").scrollIntoView();
  button("Continue5").disabled = true;
});

// ---------------------------------------------------------------- cp_launchSCO

function cp_launchSCO(): void {
  inSCOTest = true;
  const cDate = new Date();
  button("launchsco").disabled = true;
  let logMsg = "Test Identification Information:<BR>";
  logMsg += NBSP7 + "Date: " + cDate.toLocaleString() + "<br />";
  currentIndex = currentIndex + 1;
  const scoHref = listOfSCOs[currentIndex - 1];
  logMsg += NBSP7 + "SCO: " + String(scoHref);
  writeLogEntry(INFO, logMsg);
  writeLogEntry(OTHER, "");
  driver.startTest(String(scoHref), timeoutValue, {
    studentId: studentid, studentName: studentname, credit, lessonMode: mode, launchData: launchdata,
    commentsFromLms: commentsfromlms, masteryScore: masteryscore, maxTimeAllowed: maxtimeallowed, timeLimitAction: timelimitaction,
  });
}
button("launchsco").addEventListener("click", cp_launchSCO);

// ---------------------------------------------------------------- launchSCO (called by the SCO RTE applet)

function launchSCO(scoLoc: string, _errors: string): void {
  scoToTest = scoLoc;
  writeLogEntry(INFO, "Attempting to Launch SCO");
  writeLogEntry(OTHER, scoToTest + "<BR>");
  if (scoWin !== null) {
    writeLogEntry(INFO, "Loading the Sharable Content Object");
    writeLogEntry(INFO, "Attempting to Launch SCO: ");
    writeLogEntry(OTHER, scoToTest + "<BR>");
  }
  scoWin = window.open("sco-wrapper.html", "_blank", "popup");
  if (scoWin === null) portNote("The browser blocked the SCO's window. Allow pop-ups for this site; the original opened each SCO in a new window.");
}

// ---------------------------------------------------------------- endTest

/** setSCOConformance: the run again, with the SCOs' verdict; the page shows what it adds */
async function setSCOConformance(verdict: boolean): Promise<void> {
  const out = await runTest(verdict);
  if ("refusal" in out) {
    portNote("The port could not finish this test (" + out.refusal + ").");
    return;
  }
  const r = out.r;
  const head = first?.applet ?? [];
  if (JSON.stringify(r.applet.slice(0, head.length)) !== JSON.stringify(head)) {
    portNote("The port's second run did not repeat its first, so it shows no package verdict (a fault in the port).");
    return;
  }
  latest = r;
  const tail = r.applet.slice(head.length);
  if (lastRun !== null) Object.assign(lastRun, { verdict, tail });
  for (const [type, message] of tail) appletLog(type, message);
}

button("end").addEventListener("click", async () => {
  if (scoWin === null) {
    // the original's scoWin.close() fails here with a script error, and nothing else happens
    portNote("The original page does nothing here: no SCO window has been opened.");
    return;
  }
  scoWin.close();
  if (currentIndex !== listOfSCOs.length) {
    await showDialog(document, TITLE, "Ready to test next SCO.", ["OK"]);
    writeLogEntry(OTHER, "");
    writeLogEntry(OTHER, "=".repeat(36));
    writeLogEntry(OTHER, "");
    cp_launchSCO();
  } else {
    writeLogEntry(OTHER, "");
    writeLogEntry(OTHER, "=".repeat(36));
    writeLogEntry(OTHER, "");
    button("launchsco").disabled = true;
    button("end").disabled = true;
    button("abort").disabled = true;
    await setSCOConformance(overallSCOResult);
    show("status_ok_6");
  }
});

// ---------------------------------------------------------------- abortTest, terminateTest

button("abort").addEventListener("click", () => {
  writeLogEntry(FAILED, "LMSFinish() was never called");
  writeLogEntry(TERMINATE, "NON-CONFORMANT Sharable Content Object");
  writeLogEntry(OTHER, "");
  writeLogEntry(OTHER, "=".repeat(42));
  writeLogEntry(OTHER, "");
  terminateTest();
  show("status_fail_6");
});

function terminateTest(): void {
  window.focus();
}
