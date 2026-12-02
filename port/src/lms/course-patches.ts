/**
 * The changes made to ADL's pages so the LMS Run-Time Environment test runs without Java.
 *
 * ADL's pages are changed only where they cannot run in a browser of today, each change named and given its
 * reason. Every patch must match exactly as many times as stated, or the build stops: a source that differs
 * from what the patch was written for is never patched by guess. Everything else in the pages, their own
 * alert() and confirm() dialogs included, is ADL's code as shipped.
 *
 * Sources: the courses are oracle/cp/seeds/LMSTestCourse0{1,2}.zip; the wizard page is
 * legacy/TestSuite/LMSRTE/LMSRTEInstructions.htm. All use CRLF line endings, so the patches match CRLF.
 */

export class PatchError extends Error {}

export interface Patch {
  id: string;
  /** why ADL's text cannot stay as it is */
  reason: string;
  find: string | RegExp;
  replace: string;
  /** how many times `find` must match */
  count: number;
}

/** applies one patch; throws PatchError unless `find` matches exactly `count` times */
export function applyPatch(text: string, p: Patch, where: string): string {
  if (typeof p.find === "string") {
    const n = text.split(p.find).length - 1;
    if (n !== p.count) throw new PatchError(`${where}: patch ${p.id} expected ${p.count} match(es), found ${n}`);
    return text.split(p.find).join(p.replace);
  }
  const re = new RegExp(p.find.source, p.find.flags.includes("g") ? p.find.flags : p.find.flags + "g");
  const n = [...text.matchAll(re)].length;
  if (n !== p.count) throw new PatchError(`${where}: patch ${p.id} expected ${p.count} match(es), found ${n}`);
  return text.replace(re, p.replace);
}

export function applyPatches(text: string, patches: readonly Patch[], where: string): string {
  return patches.reduce((t, p) => applyPatch(t, p, where), text);
}

/** where the suite's website serves the two rebuilt courses */
export const SITE_URL = "https://actyra.github.io/scorm12-conformance-port/";

/** the folder added to each course package, at its root */
export const PORT_FOLDER = "lmsrte";

/** every SCO page of both courses */
export const SCO_PATCHES: readonly Patch[] = [
  {
    id: "sco-applet",
    reason:
      "The page embeds LMSRTEApplet, a Java applet that no browser of today runs. The stand-in script takes its place at the same point in the page and defines the same global, lmsRTEApplet.",
    find: /<object classid=clsid:8AD9C840-044E-11D1-b3e9-00805F499D93[^>]*>(?:\s*<param [^>]*>)*\s*<\/object>/,
    replace: '<script src="../../' + PORT_FOLDER + '/standin.js" data-page="sco"></script>',
    count: 1,
  },
  {
    id: "sco-gate",
    reason:
      "The page starts its checks on load. In the original a missing session was read as a fresh one; the stand-in runs the checks only when a test session is present, and otherwise says so and touches nothing (the project's never-guess rule).",
    find: /<body onload="(performTest|loadThisPage|startTest)\(\);">/,
    replace: '<body onload="lmsRTEStandIn.run($1);">',
    count: 1,
  },
];

/** the wizard page, LMSRTEInstructions.htm */
export const WIZARD_PATCHES: readonly Patch[] = [
  {
    id: "wizard-standin",
    reason:
      "The wizard calls lmsRTEApplet, the same Java applet. The stand-in is loaded before the wizard's script so the global exists when the script runs.",
    find: '<script language="javascript">',
    replace: '<script src="../standin.js" data-page="wizard"></script>\r\n      <script language="javascript">',
    count: 1,
  },
  {
    id: "wizard-frames-item",
    reason:
      'parent.frames.item("Log") exists only in Internet Explorer; elsewhere it throws and stops the wizard\'s script before summaryLog is set. logWindow is used only in a call ADL commented out.',
    find: 'var logWindow = parent.frames.item("Log");',
    replace: "var logWindow = null; // port: was parent.frames.item(\"Log\"), Internet Explorer only, used only in a commented-out call",
    count: 1,
  },
  {
    id: "wizard-log-reader",
    reason:
      "summaryLog was the log page's LogReader applet. The console's port of it (src/lms/log-reader.ts) takes its place.",
    find: "var summaryLog = parent.log.logReader;",
    replace: "var summaryLog = parent.lmsConsole.logReader;",
    count: 1,
  },
  {
    id: "wizard-year",
    reason:
      "The log file's date uses getYear(), which gives the full year in Internet Explorer and the year minus 1900 elsewhere. The stand-in gives Internet Explorer's value.",
    find: "dLogYear = new String(cDate.getYear());",
    replace: "dLogYear = new String(lmsRTEStandIn.ieGetYear(cDate));",
    count: 1,
  },
  {
    id: "wizard-applet",
    reason: "The applet object itself; the stand-in is already loaded in the head.",
    find: /<object classid="clsid:8AD9C840-044E-11D1-b3e9-00805F499D93"[^>]*>(?:\s*<param [^>]*>)*\s*<\/object>/,
    replace: "<!-- port: the LMSRTEApplet object is replaced by ../standin.js, loaded in the head -->",
    count: 1,
  },
  {
    id: "wizard-course-1",
    reason: "The course was a file next to the suite on the tester's disk; it is now on the suite's website.",
    find: 'href=".\\courses\\LMSTestCourse01.zip"',
    replace: 'href="' + SITE_URL + 'lms/LMSTestCourse01.zip"',
    count: 1,
  },
  {
    id: "wizard-course-2",
    reason: "As for course I.",
    find: 'href=".\\courses\\LMSTestCourse02.zip"',
    replace: 'href="' + SITE_URL + 'lms/LMSTestCourse02.zip"',
    count: 1,
  },
];

/** the files the port adds to each course, under PORT_FOLDER (the manifest lists each) */
export const PORT_FILES: readonly string[] = [
  "standin.js",
  "console.html",
  "console.js",
  "LMSRTE/LMSRTEInstructions.htm",
  "css/CPTS_Styles.css",
  "images/smallcheck.gif",
  "images/smallinfo.gif",
  "images/smallstop.gif",
  "images/smallwarning.gif",
  "images/smallxuser.gif",
];

/** imsmanifest.xml of both courses */
export const MANIFEST_PATCHES: readonly Patch[] = [
  {
    id: "manifest-jar",
    reason:
      "The resource LMSTESTCOURSEJAR01, which every SCO depends on, held the applet's jar. It now holds the port's files; the identifier and the dependencies stay as they were.",
    find: '<file href="Lesson01/Resources/LMSTestCourse.jar" />',
    replace: PORT_FILES.map((f) => '<file href="' + PORT_FOLDER + "/" + f + '" />').join("\r\n         "),
    count: 1,
  },
];

/** the one file the port removes from each course */
export const REMOVED_FILE = "Lesson01/Resources/LMSTestCourse.jar";
