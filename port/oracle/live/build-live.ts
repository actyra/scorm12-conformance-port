/**
 * Builds the live-oracle SCO: one static HTML page (no fetches, runs from file://) that drives the
 * ORIGINAL SCORM 1.2 Test Suite 1.2.7 applet through a fixed call script inside a real browser
 * (Edge IE mode + Java 8 plugin), records what it sees, and POSTs the record to collect.ts.
 *
 * The call script is one long session assembled from oracle/sco-scenarios.json:
 *   - the pre-initialize calls of the life/get-before-init and life/set-before-init scenarios,
 *   - LMSInitialize(""),
 *   - the calls of every scenario with its own LMSInitialize/LMSFinish removed,
 *   - LMSFinish(""), then calls after finish (including a second LMSFinish).
 * compare.ts replays the identical script through the TypeScript port.
 *
 * Usage: node --experimental-strip-types oracle/live/build-live.ts [outDir] [collectorUrl]
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Call, Scenario } from "../scenarios.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] ?? join(here, "out");
const collector = process.argv[3] ?? "http://127.0.0.1:8765/result";

const scenarios: Scenario[] = JSON.parse(readFileSync(join(here, "..", "sco-scenarios.json"), "utf8"));

function preInit(name: string): Call[] {
  const sc = scenarios.find((s) => s.name === name);
  if (!sc) throw new Error(`scenario ${name} not found`);
  const cut = sc.calls.findIndex((c) => c[0] === "LMSInitialize");
  return cut === -1 ? sc.calls : sc.calls.slice(0, cut);
}

const calls: Call[] = [
  ...preInit("life/get-before-init"),
  ...preInit("life/set-before-init"),
  ["LMSInitialize", ""],
];
for (const sc of scenarios) {
  for (const c of sc.calls) {
    if (c[0] === "LMSInitialize" || c[0] === "LMSFinish") continue;
    calls.push(c);
  }
}
calls.push(
  ["LMSGetValue", "cmi.core.lesson_status"],
  ["LMSFinish", ""],
  ["LMSGetLastError"],
  ["LMSGetValue", "cmi.core.student_id"],
  ["LMSGetLastError"],
  ["LMSSetValue", "cmi.core.lesson_location", "after-finish"],
  ["LMSGetLastError"],
  ["LMSCommit", ""],
  ["LMSGetLastError"],
  ["LMSFinish", ""],
  ["LMSGetLastError"],
);

/** JSON that is safe inside an inline <script> in IE11: no "<", no non-ASCII, no U+2028/2029. */
function scriptSafeJson(v: unknown): string {
  return JSON.stringify(v).replace(/[<>&\u007f-￿]/g, (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
}

const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<title>Live oracle SCO</title>
</head>
<body>
<p>Live oracle SCO: drives the original Test Suite applet through ${calls.length} API calls.</p>
<p id="status">starting</p>
<form id="out" method="post" action="${collector}" target="sink" accept-charset="utf-8">
<textarea name="payload" id="payload" style="display:none"></textarea>
</form>
<iframe name="sink" id="sink" style="display:none"></iframe>
<script type="text/javascript">
var CALLS = ${scriptSafeJson(calls)};
var BATCH = 40;
var record = { built: "${new Date().toISOString()}", calls: CALLS.length, results: [], hook: "", config: null, logText: null, errors: [] };
var current = null;
var mainHits = 0;

function status(s) { document.getElementById("status").innerHTML = s; }

function findAPI(win) {
  var hops = 0;
  while (win && hops < 12) {
    if (win.API) { return win.API; }
    if (win.parent === win) { break; }
    win = win.parent;
    hops++;
  }
  return null;
}

var host = null;
var API = null;
try {
  host = top.opener;
  API = findAPI(window) || findAPI(host);
} catch (e) { record.errors.push("find:" + e.message); }

// Capture every (type, message) the applet sends through JSObject.call("writeLogEntry", ...).
try {
  host.writeLogEntry = function (t, m) {
    if (current) { current.log.push([String(t), m === null || m === undefined ? String(m) : String(m)]); }
    else { record.errors.push("log-outside-call:" + String(t) + ":" + String(m)); }
  };
  record.hook = "instructions";
} catch (e) { record.errors.push("hook:" + e.message); }
try {
  host.parent.writeLogEntry = function (t, m) { mainHits++; };
} catch (e) { record.errors.push("hookMain:" + e.message); }

try {
  record.config = [host.studentid, host.studentname, host.credit, host.mode, host.launchdata,
    host.commentsfromlms, host.masteryscore, host.maxtimeallowed, host.timelimitaction];
  record.timeout = host.timeoutValue;
  record.multipleSCOs = host.multipleSCOs;
  record.scoToTest = host.scoToTest;
} catch (e) { record.errors.push("config:" + e.message); }

function asString(r) {
  if (r === null) { return null; }
  if (typeof r === "undefined") { return "<undefined>"; }
  return String(r);
}

function runOne(c) {
  current = { ret: null, thr: null, log: [] };
  try {
    var r;
    switch (c[0]) {
      case "LMSInitialize": r = API.LMSInitialize(c[1]); break;
      case "LMSFinish": r = API.LMSFinish(c[1]); break;
      case "LMSGetValue": r = API.LMSGetValue(c[1]); break;
      case "LMSSetValue": r = API.LMSSetValue(c[1], c[2]); break;
      case "LMSCommit": r = API.LMSCommit(c[1]); break;
      case "LMSGetLastError": r = API.LMSGetLastError(); break;
      case "LMSGetErrorString": r = API.LMSGetErrorString(c[1]); break;
      case "LMSGetDiagnostic": r = API.LMSGetDiagnostic(c[1]); break;
      default: throw new Error("unknown call " + c[0]);
    }
    current.ret = asString(r);
  } catch (e) {
    current.thr = "JS:" + (e && e.message ? e.message : String(e));
  }
  record.results.push(current);
  current = null;
}

var next = 0;
function step() {
  var end = Math.min(next + BATCH, CALLS.length);
  for (; next < end; next++) { runOne(CALLS[next]); }
  status("ran " + next + " / " + CALLS.length);
  if (next < CALLS.length) { window.setTimeout(step, 0); }
  else { window.setTimeout(finish, 1500); }
}

function finish() {
  record.mainHits = mainHits;
  try { record.logText = host.parent.frames["log"].document.body.innerText; } catch (e) { record.errors.push("logText:" + e.message); }
  document.getElementById("payload").value = JSON.stringify(record);
  document.getElementById("out").submit();
  status("done: " + CALLS.length + " calls, results posted to collector");
  document.title = "LIVE-ORACLE-DONE";
}

if (API === null) {
  record.errors.push("API adapter not found");
  finish();
} else {
  status("API found; running");
  window.setTimeout(step, 0);
}
</script>
</body>
</html>
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "live-sco.htm"), html, "utf8");
writeFileSync(join(outDir, "live-calls.json"), JSON.stringify(calls), "utf8");
console.log(`wrote ${join(outDir, "live-sco.htm")} with ${calls.length} calls`);
