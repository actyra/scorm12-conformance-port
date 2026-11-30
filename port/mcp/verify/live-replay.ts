/**
 * The 4,340-call replay of the original applet's live run, shared by every browser check:
 * the package that replays the calls through window.parent.API, and the per-call comparison with
 * oracle/live/out/live-result.json (return, threw-or-not, log lines through toDisplayHtml).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { toDisplayHtml } from "../../src/sco-rte/log.ts";

export interface LiveCall { ret: string | null; thr: string | null; log: [string, string][] }
export interface LiveRecord { results: LiveCall[]; config: (string | null)[] | null; timeout: string | number }
/** A recorded call as both the harness and the web checker report it. */
export interface RecordedCall { method: string; returned: string | null; threw: string | null; log: { type: string; message: string }[] }

export interface Diff { index: number; call: unknown; problem: string }

function scriptSafeJson(v: unknown): string {
  const unsafe = new RegExp("[<>&" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
  return JSON.stringify(v).replace(unsafe, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

/** Writes imsmanifest.xml and replay-sco.html, which makes every call in `calls` through window.parent.API. */
export function writeReplayPackage(pkgDir: string, calls: unknown[][]): void {
  mkdirSync(pkgDir, { recursive: true });
writeFileSync(
  join(pkgDir, "imsmanifest.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="replay" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="org"><organization identifier="org"><title>Live replay</title>
    <item identifier="item" identifierref="res"><title>Replay SCO</title></item>
  </organization></organizations>
  <resources><resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="replay-sco.html"><file href="replay-sco.html"/></resource></resources>
</manifest>
`,
);

writeFileSync(
  join(pkgDir, "replay-sco.html"),
  `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>REPLAY-RUNNING</title></head>
<body><p id="msg">Replaying ${calls.length} recorded API calls through the harness API.</p>
<script>
var CALLS = ${scriptSafeJson(calls)};
function findAPI(w) { var n = 0; while (w && n < 10) { if (w.API) return w.API; if (w.parent === w) break; w = w.parent; n++; } return null; }
var api = findAPI(window.parent);
var i = 0, thrown = 0;
function step() {
  if (!api) { document.title = "REPLAY-NO-API"; return; }
  var end = Math.min(i + 40, CALLS.length);
  for (; i < end; i++) {
    var c = CALLS[i];
    try { api[c[0]].apply(api, c.slice(1)); } catch (e) { thrown++; }
  }
  if (i < CALLS.length) { setTimeout(step, 0); return; }
  document.title = "REPLAY-DONE";
  document.getElementById("msg").textContent = "Done: " + CALLS.length + " calls, " + thrown + " threw.";
}
step();
</script></body></html>
`,
);
}

/** Messages the live page cannot be compared on (see oracle/live/compare.ts). */
export function notCovered(m: string): boolean {
  return m.indexOf("href") !== -1 || m.indexOf(String.fromCharCode(0x2028)) !== -1 || m.indexOf(String.fromCharCode(0x2029)) !== -1;
}

export function compare(recorded: RecordedCall[], expected: LiveCall[], calls: unknown[][]): { diffs: Diff[]; outsideModel: number } {
  const diffs: Diff[] = [];
  let outsideModel = 0;
  if (recorded.length !== expected.length) diffs.push({ index: -1, call: null, problem: `call count: harness ${recorded.length}, live ${expected.length}` });
  const n = Math.min(recorded.length, expected.length);
  for (let i = 0; i < n; i++) {
    const h = recorded[i];
    const L = expected[i];
    const want = calls[i];
    if (h.method !== want[0]) { diffs.push({ index: i, call: want, problem: `method: harness ${h.method}` }); continue; }
    for (const l of h.log) if (notCovered(l.message)) outsideModel++;
    const hl = h.log.map((l) => [l.type, toDisplayHtml(l.message)]);
    if ((h.threw === null) !== (L.thr === null)) diffs.push({ index: i, call: want, problem: `threw: harness ${h.threw} live ${L.thr}` });
    else if (h.threw === null && h.returned !== L.ret) diffs.push({ index: i, call: want, problem: `ret: harness ${JSON.stringify(h.returned)} live ${JSON.stringify(L.ret)}` });
    else if (JSON.stringify(hl) !== JSON.stringify(L.log)) {
      const k = Math.max(hl.length, L.log.length);
      let j = 0;
      while (j < k && JSON.stringify(hl[j]) === JSON.stringify(L.log[j])) j++;
      diffs.push({ index: i, call: want, problem: `log[${j}]: harness ${JSON.stringify(hl[j])} live ${JSON.stringify(L.log[j])}` });
    }
  }
  return { diffs, outsideModel };
}
