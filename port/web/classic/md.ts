/**
 * The classic view's Meta-data test: MetaDataInstructions.htm (legacy/TestSuite/metadata), its steps and its
 * log lines as the original wrote them, with the port's MetaDataDriver.startValidateTest (src/md/driver.ts)
 * in place of the applet.
 *
 * Where the browser cannot do what the original did:
 *   - the file: the original read the path typed or picked; here the picked file's bytes are read and the
 *     file is taken to be C:\pkg\<name> (the stand-in folder the port's other tools use), so the log shows
 *     that path. The four XSDs the original needed on the Windows Desktop are built into the port.
 *   - alert(): shown as a dialog in the page.
 *   - the log link "Click here to view complete meta-data test log": opens the MD_Log.htm the port wrote, in
 *     a new tab, with its images pointed at this site.
 */
import { startValidateTest, type MdRun } from "../../src/md/driver.ts";
import { PackageFiles } from "../../src/cp/platform.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";
import { wizardLogDate } from "../../src/lms/log-reader.ts";
import { MD_TEMPDIR, STAND_IN_FOLDER } from "../../mcp/package-report.ts";
import { showDialog } from "../lms/ui.ts";
import { LogPane } from "./log-pane.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const inst = $<HTMLFormElement>("inst");
const field = (name: string): HTMLInputElement => inst.elements.namedItem(name) as HTMLInputElement;
const show = (id: string, on = true): void => { $(id).style.visibility = on ? "visible" : "hidden"; };

const pane = new LogPane(document, $("log"));
let metadataType = "";
/** the last run and the log date it used, for anyone checking the page (web/verify/classic-md-e2e.ts reads it) */
type LastRun = { run: MdRun; timestamp: string } | { error: string; timestamp: string };
let lastRun: LastRun | null = null;
(window as unknown as { classicMd: { lastRun: () => LastRun | null } }).classicMd = { lastRun: () => lastRun };

function portNote(text: string): void {
  const p = document.createElement("div");
  p.className = "port-note-log";
  p.textContent = text;
  $("logText").append(p);
}

// initializeTest
$("topOfForm").scrollIntoView();
field("pname").value = "";
field("pversion").value = "";
field("pvname").value = "";

// startTest
$("continue0").addEventListener("click", () => {
  const cDate = new Date();
  let logMsg = "Test Identification Information:<br />";
  logMsg += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Date: " + cDate.toLocaleString() + "<br />";
  logMsg += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Meta-data Product: " + field("pname").value + "<br />";
  logMsg += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Meta-data Version: " + field("pversion").value + "<br />";
  logMsg += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Meta-data " + "Vendor/Developer: " + field("pvname").value;
  logMsg += "<br />";
  pane.writeLogEntry(0, logMsg);
  show("row_step_1");
  $("row_step_1").scrollIntoView();
  $<HTMLInputElement>("continue0").disabled = true;
  for (const n of ["pname", "pversion", "pvname"]) field(n).readOnly = true;
});

// step1
$("Continue1").addEventListener("click", async () => {
  const picked = inst.querySelector<HTMLInputElement>('input[name="testType"]:checked');
  if (picked !== null) {
    metadataType = picked.value;
    show("status_ok_1");
    show("row_step_2");
    $("row_step_2").scrollIntoView();
    $<HTMLInputElement>("Continue1").disabled = true;
  } else {
    show("status_fail_1");
    await showDialog(document, "Meta-data Test", "The type of Meta-data being tested must be selected.", ["OK"]);
    show("status_fail_1", false);
  }
});

/** MD_Log.htm as the port wrote it, viewable from this site: its image paths point at the classic view's images */
function openMdLog(text: string): void {
  const base = new URL("images/", location.href).href;
  const html = text
    .split("../../../images/").join(base)
    .split('<img src="../../../../images/adl_tm_24x16.jpg">').join("");
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// validateMD
$("Continue2").addEventListener("click", async () => {
  const input = $<HTMLInputElement>("xmlfile");
  const file = input.files?.[0];
  if (file === undefined) {
    await showDialog(document, "Meta-data Test", "Please enter a valid Meta-data XML document filename", ["OK"]);
    return;
  }
  input.disabled = true;
  $<HTMLInputElement>("Continue2").disabled = true;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const timestamp = wizardLogDate(new Date());
  const files = new PackageFiles([file.name], STAND_IN_FOLDER);
  setJavaProfile("8");
  let run: MdRun;
  try {
    run = startValidateTest({
      testType: metadataType,
      fileArg: STAND_IN_FOLDER + "\\" + file.name,
      timestamp,
      tsPath: MD_TEMPDIR + "\\",
      host: {
        isFile: (p) => files.isFile(p),
        readFile: (p) => {
          if (files.resolve(p) === null) throw new Error(`no bytes for ${p}`);
          return bytes;
        },
      },
    });
  } catch (e) {
    // a parse the port does not model (XercesNotModeled) or a fault in the port: say so, claim nothing
    const error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    lastRun = { error, timestamp };
    portNote("The port could not run this test, so it gives no result for this file (" + error + ").");
    return;
  }
  lastRun = { run, timestamp };
  const logHref = (MD_TEMPDIR + "\\MDLogs\\" + timestamp + "_MD_Log.htm").replace(/\\/g, "/");
  pane.onLink(logHref, () => openMdLog(run.mdLog));
  for (const [type, message] of run.applet) pane.appletMessage(type, message);
  if (run.hang) {
    portNote("The original never finishes parsing this file (its parser loops), so its log ends here and the test never completes.");
    return;
  }
  show(run.ret === "true" ? "status_ok_2" : "status_fail_2");
});
