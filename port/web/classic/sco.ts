/**
 * The classic view's SCO Run-Time Environment test: SCORTEInstructions.htm (legacy/TestSuite/scoRTE), its
 * steps and its log lines as the original wrote them, with one port SCORTEDriver (src/sco-rte/driver.ts) in
 * place of the APIImplementation applet. The page's own functions keep their names, their order of log lines
 * and alerts, and their quirks:
 *   - writeLogEntry drops every line while finishedCalled is set: from terminateTest (the driver calls it when
 *     LMSFinish succeeds or the test is aborted, the End Test button calls it too) until the next launch
 *   - a launch after the first calls terminateTest first, so its first two lines are dropped
 *   - "Launch SCO(s)" is never disabled
 *
 * Where the browser cannot do what the original did:
 *   - the SCO: the original launched the file typed or picked, from the tester's disk ("file:///" + path).
 *     Here the tester picks the folder the SCO is in, then the SCO's file; the folder is taken to be C:\pkg,
 *     so the log shows C:\pkg\<path>. The folder's files are served from this browser (sw.js) to the SCO's
 *     window. A SCO on a web server (a URL typed into the field) cannot be tested: a SCO from another site
 *     cannot reach this page's API.
 *   - alert(): a dialog in the page.
 */
import { normalizePaths } from "../../src/cp/manifest-test.ts";
import { SCORTEDriver } from "../../src/sco-rte/driver.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";
import { STAND_IN_FOLDER, launchHandoff } from "../../mcp/package-report.ts";
import { showDialog } from "../lms/ui.ts";
import { CourseServer } from "./course-server.ts";
import { LogPane } from "./log-pane.ts";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string): T => document.getElementById(id) as T;
const show = (id: string, on = true): void => { $(id).style.visibility = on ? "visible" : "hidden"; };
const alert = (msg: string): Promise<string> => showDialog(document, "SCO Run-Time Environment Test", msg, ["OK"]);
const NBSP7 = "&nbsp;".repeat(7);

// the log message types (the original's _INFO ... _OTHER)
const INFO = 0;
const FAILED = 3;
const TERMINATE = 4;
const OTHER = 9;

// the Java the driver's number and string handling follows: Java 8, as the recorded runs (web/checker.ts too)
setJavaProfile("8");

const pane = new LogPane(document, $("log"));

// ---------------------------------------------------------------- the original page's globals

let scoWin: Window | null = null;
let timeoutValue = "";
let scoLocation = "";
let scoAddToList = "";
let multipleSCOs = "false";
let scoList = "";
let scosLaunched = 0;
let listOfSCOs: string[] = [];
let currentSCO = 0;
let totalNumberOfSCOs = 0;
let finishedCalled = false;
let scoToTest = "";
let studentid = "User01";
let studentname = "Student, Joe";
let credit = "credit";
let mode = "normal";
let launchdata = "";
let commentsfromlms = "";
let masteryscore = "";
let maxtimeallowed = "";
let timelimitaction = "continue,no message";

function portNote(text: string): void {
  const p = document.createElement("div");
  p.className = "port-note-log";
  p.textContent = text;
  $("logText").append(p);
  p.scrollIntoView?.({ block: "end" });
}

// ---------------------------------------------------------------- writeLogEntry

/** the page's writeLogEntry: nothing reaches the log while finishedCalled is set */
function writeLogEntry(type: number, msg: string): void {
  if (!finishedCalled) pane.writeLogEntry(type, msg);
}

/** a line the applet logged (LogWriterLocal: an eval of writeLogEntry(type, '...') in this page) */
function appletLog(type: number | string, raw: string): void {
  if (!finishedCalled) pane.appletMessage(type, raw);
}

// ---------------------------------------------------------------- the applet (APIImplementation)

const driver = new SCORTEDriver({
  log: (entry) => appletLog(entry.type, entry.message),
  launchSCO: (url, errors) => launchSCO(url, errors),
  terminateTest: (errors) => terminateTest(errors),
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

/** API.startTest(sco, timeout, multipleSCOs, ...9 values): the port's driver ignores the third, as Java's did */
function apiStartTest(sco: string): void {
  driver.startTest(sco, timeoutValue, {
    studentId: studentid, studentName: studentname, credit, lessonMode: mode, launchData: launchdata,
    commentsFromLms: commentsfromlms, masteryScore: masteryscore, maxTimeAllowed: maxtimeallowed, timeLimitAction: timelimitaction,
  });
}

// ---------------------------------------------------------------- the picked folder, served to the SCO window

const server = new CourseServer();
let handOn: ReturnType<typeof launchHandoff>["handOn"] | null = null;
let serving: Promise<void> = Promise.resolve();

$("scofolder").addEventListener("change", () => {
  const files = [...($("scofolder").files ?? [])];
  const inside = (f: File): string => {
    const rel = f.webkitRelativePath;
    return rel === "" ? f.name : rel.slice(rel.indexOf("/") + 1);
  };
  const pick = $<HTMLSelectElement>("scoLoc");
  pick.replaceChildren(new Option("", ""));
  for (const p of files.map(inside).sort()) pick.add(new Option(p, STAND_IN_FOLDER + "\\" + p.replace(/\//g, "\\")));
  pick.value = "";
  handOn = null;
  serving = (async () => {
    const tree = new Map<string, Uint8Array>();
    for (const f of files) tree.set(inside(f), new Uint8Array(await f.arrayBuffer()));
    await server.serve(tree);
    if (server.base !== null) handOn = launchHandoff(tree.keys()).handOn;
  })();
});

/** SCOWrapper.htm's launchSCO reads opener.scoToTest; here the wrapper asks for the URL that opens it */
function scoToOpen(): { url: string } | { note: string } | null {
  if (scoToTest === "") return null;
  // SCOWrapper.htm turned every "\" into "/" and loaded the result: file:///C:/pkg/...
  const path = scoToTest.split("\\").join("/");
  const inPkg = path.startsWith("file:///") ? normalizePaths(path.slice("file:///".length), "C:\\no-tempdir", STAND_IN_FOLDER) : path;
  if (handOn === null || server.base === null) return { note: `The original's window would open ${scoToTest} here. ${server.problem}` };
  const h = handOn(inPkg);
  if (h.launch_href === null) return { note: `The original's window would open ${scoToTest} here, but ${h.launch_note}.` };
  return { url: new URL(h.launch_href, server.base).href };
}

(window as unknown as { classicSco: unknown }).classicSco = {
  scoToOpen,
  /** resolves once the picked folder's files are served (web/verify/classic-sco-e2e.ts waits for it) */
  served: (): Promise<boolean> => serving.then(() => handOn !== null),
};

// ---------------------------------------------------------------- beginTest (initializeTest, after 100 ms)

$("pname").value = "";
$("pversion").value = "";
$("pvname").value = "";

// ---------------------------------------------------------------- launchSCO (called by the applet)

function launchSCO(scoLoc: string, errors: string): void {
  scosLaunched++;
  if (scosLaunched > 1) terminateTest(errors);
  scoToTest = "file:///" + scoLoc;
  writeLogEntry(INFO, "Attempting to Launch SCO");
  writeLogEntry(OTHER, scoToTest + "<BR>");
  finishedCalled = false;
  if (scoWin !== null) {
    writeLogEntry(INFO, "Loading the Sharable Content Object");
    writeLogEntry(INFO, "Attempting to Launch SCO: ");
    writeLogEntry(OTHER, scoToTest + "<BR>");
  }
  scoWin = window.open("sco-wrapper.html?from=sco", "_blank", "popup");
  if (scoWin === null) portNote("The browser blocked the SCO's window. Allow pop-ups for this site; the original opened each SCO in a new window.");
}

// ---------------------------------------------------------------- finishTest (End Test)

$("finish").addEventListener("click", () => {
  writeLogEntry(FAILED, "LMSFinish() was never called");
  writeLogEntry(TERMINATE, "NON-CONFORMANT Sharable Content Object");
  writeLogEntry(OTHER, "");
  writeLogEntry(OTHER, "=".repeat(42));
  writeLogEntry(OTHER, "");
  terminateTest("1");
});

// ---------------------------------------------------------------- validateInput, startTest

async function validateInput(): Promise<boolean> {
  let errMsg = "The following errors were encountered:\n";
  let errors = 0;
  timeoutValue = $("inittimeout").value;
  const n = Number(timeoutValue);
  if (isNaN(n)) {
    errMsg += "You must enter a numeric LMSInitialize Timeout value between 0 and 999.\n";
    errors++;
  } else if (n < 0) {
    errMsg += "The LMSInitialize Timeout value must be between 0 and 999.\n";
    errors++;
  }
  scoLocation = $<HTMLSelectElement>("scoLoc").value;
  scoAddToList = $<HTMLTextAreaElement>("ListOfSCOs").value;
  if (scoLocation === "") {
    errMsg += "You must enter a SCO Filename or URL\n";
    errors++;
    await alert("SCO is invalid");
  }
  if (scoAddToList === "" && multipleSCOs === "true") {
    errMsg += "You must add the Filename(s) to the Add to List box\n";
    errors++;
    await alert("Add to List field is blank");
  }
  if (errors !== 0) {
    await alert(errMsg);
    return false;
  }
  return true;
}

function setupInitializationData(): void {
  const v = (id: string): string => $<HTMLInputElement | HTMLSelectElement>(id).value;
  if (v("f_studentid") !== "") studentid = v("f_studentid");
  if (v("f_studentname") !== "") studentname = v("f_studentname");
  if (v("f_creditflag") !== "") credit = v("f_creditflag");
  if (v("f_lessonmodeflag") !== "") mode = v("f_lessonmodeflag");
  if (v("f_launchdata") !== "") launchdata = v("f_launchdata");
  if (v("f_commentsfromlms") !== "") commentsfromlms = v("f_commentsfromlms");
  if (v("f_masteryscore") !== "") masteryscore = v("f_masteryscore");
  if (v("f_maxtimeallowed") !== "") maxtimeallowed = v("f_maxtimeallowed");
  if (v("f_timelimitaction") !== "") timelimitaction = v("f_timelimitaction");
}

$("begin").addEventListener("click", async () => {
  if (!(await validateInput())) return;
  const cDate = new Date();
  show("stepsIE");
  let logMsg = "Test Identification Information:<BR>";
  logMsg += NBSP7 + "Date: " + cDate.toLocaleString() + "<br />";
  logMsg += NBSP7 + "SCO " + "Product: " + $("pname").value + "<br />";
  logMsg += NBSP7 + "SCO " + "Version: " + $("pversion").value + "<br />";
  logMsg += NBSP7 + "SCO Vendor/Developer: " + $("pvname").value;
  writeLogEntry(INFO, logMsg);
  writeLogEntry(OTHER, "");
  setupInitializationData();
  if (multipleSCOs === "true") {
    listOfSCOs = scoList.split(",");
    totalNumberOfSCOs = listOfSCOs.length - 1;
    apiStartTest(listOfSCOs[currentSCO]!);
  } else {
    apiStartTest(scoLocation);
  }
});

// ---------------------------------------------------------------- setTestType

$("SingleSCO").addEventListener("click", () => {
  multipleSCOs = "false";
  show("mauinfoIE", false);
});
$("MultSCO").addEventListener("click", () => {
  show("mauinfoIE");
  multipleSCOs = "true";
});

// ---------------------------------------------------------------- terminateTest, endTest

function terminateTest(_errors: string): void {
  finishedCalled = true;
  window.focus();
}

$("end").addEventListener("click", () => {
  if (scoWin === null) {
    // the original's scoWin.close() fails here with a script error, and nothing else happens
    portNote("The original page does nothing here: no SCO window has been opened.");
    return;
  }
  scoWin.close();
  currentSCO++;
  if (multipleSCOs === "true" && currentSCO < totalNumberOfSCOs) apiStartTest(listOfSCOs[currentSCO]!);
});

// ---------------------------------------------------------------- buildList (Add To List)

$("addToList").addEventListener("click", async () => {
  const loc = $<HTMLSelectElement>("scoLoc").value;
  if (loc === "") {
    await alert("Please Enter A SCO Address or Filename");
  } else {
    scoList += loc;
    $<HTMLTextAreaElement>("ListOfSCOs").value += loc + "\r\n";
    scoList += ",";
  }
});
