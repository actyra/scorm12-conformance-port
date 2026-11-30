/**
 * Test courses shared by the MCP end-to-end check and the web checker's end-to-end check.
 * Each comes with the exact calls the engine must replay for comparison.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ScriptCall } from "../engine.ts";

export const MANIFEST = (title: string) => `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="m" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="org"><organization identifier="org"><title>${title}</title>
    <item identifier="item" identifierref="res"><title>Lesson 1</title></item>
  </organization></organizations>
  <resources><resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="lesson/index.html"><file href="lesson/index.html"/></resource></resources>
</manifest>
`;

export const FIND_API = `function findAPI(w) { var n = 0; while (w && n < 10) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; n++; } return null; }
var api = findAPI(window.parent) || (window.opener ? findAPI(window.opener) : null);`;

export function writeCourse(dir: string, title: string, body: string): void {
  mkdirSync(join(dir, "lesson"), { recursive: true });
  writeFileSync(join(dir, "imsmanifest.xml"), MANIFEST(title));
  writeFileSync(join(dir, "lesson", "index.html"), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title></head>
<body>
<h1>${title}</h1>
${body}
</body></html>
`);
}

/** good: 4 calls on load, 7 when "Complete lesson" is clicked. */
export const GOOD_CALLS: ScriptCall[] = [
  ["LMSInitialize", ""],
  ["LMSGetValue", "cmi.core.student_id"],
  ["LMSGetLastError"],
  ["LMSGetValue", "cmi.core.lesson_status"],
  ["LMSSetValue", "cmi.core.lesson_location", "page2"],
  ["LMSSetValue", "cmi.core.score.raw", "90"],
  ["LMSSetValue", "cmi.core.lesson_status", "passed"],
  ["LMSSetValue", "cmi.core.session_time", "00:05:30"],
  ["LMSCommit", ""],
  ["LMSGetLastError"],
  ["LMSFinish", ""],
];

export function buildGood(dir: string): void {
  writeCourse(dir, "Good course", `<p id="hello">Loading</p>
<button id="done" type="button">Complete lesson</button>
<script>
${FIND_API}
api.LMSInitialize("");
var name = api.LMSGetValue("cmi.core.student_id");
api.LMSGetLastError();
var status = api.LMSGetValue("cmi.core.lesson_status");
document.getElementById("hello").textContent = "Learner " + name + ", status " + status;
document.getElementById("done").addEventListener("click", function () {
  api.LMSSetValue("cmi.core.lesson_location", "page2");
  api.LMSSetValue("cmi.core.score.raw", "90");
  api.LMSSetValue("cmi.core.lesson_status", "passed");
  api.LMSSetValue("cmi.core.session_time", "00:05:30");
  api.LMSCommit("");
  api.LMSGetLastError();
  api.LMSFinish("");
  document.getElementById("hello").textContent = "Lesson complete";
});
</script>`);
}

/** unload: 8 calls on load; LMSFinish only when the page is unloaded. */
export const UNLOAD_LOAD_CALLS: ScriptCall[] = [
  ["LMSInitialize", ""],
  ["LMSGetValue", "cmi.core.student_id"],
  ["LMSGetLastError"],
  ["LMSSetValue", "cmi.core.lesson_location", "page1"],
  ["LMSSetValue", "cmi.core.lesson_status", "completed"],
  ["LMSSetValue", "cmi.core.session_time", "00:01:00"],
  ["LMSCommit", ""],
  ["LMSGetLastError"],
];
export const UNLOAD_CALLS: ScriptCall[] = [...UNLOAD_LOAD_CALLS, ["LMSFinish", ""]];

export function buildUnload(dir: string): void {
  writeCourse(dir, "Finish-on-unload course", `<p id="hello">Loading</p>
<script>
${FIND_API}
api.LMSInitialize("");
var name = api.LMSGetValue("cmi.core.student_id");
api.LMSGetLastError();
api.LMSSetValue("cmi.core.lesson_location", "page1");
api.LMSSetValue("cmi.core.lesson_status", "completed");
api.LMSSetValue("cmi.core.session_time", "00:01:00");
api.LMSCommit("");
api.LMSGetLastError();
document.getElementById("hello").textContent = "Learner " + name + ": lesson recorded; it finishes when this page is unloaded.";
var finished = false;
function finishOnce() { if (finished) return; finished = true; api.LMSFinish(""); }
window.addEventListener("pagehide", finishOnce);
window.addEventListener("unload", finishOnce);
</script>`);
}
