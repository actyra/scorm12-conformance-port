/**
 * Verifies the MCP browser harness against the ORIGINAL applet's live record.
 *
 * 1. Builds a replay course package (imsmanifest.xml + replay-sco.html) whose SCO makes the exact
 *    4,340 calls of oracle/live/out/live-calls.json through window.parent.API, as a real course would.
 * 2. Starts the same SessionServer the MCP server uses and creates a session for that package with
 *    the learner values and timeout the live run used. Prints HARNESS_URL for a real browser.
 * 3. Waits until the harness has streamed every call, then compares each recorded call (return,
 *    threw-or-not, log lines mapped through toDisplayHtml) with live-result.json.
 * 4. Discrimination: runs the same comparison against a copy of the live record with one log
 *    message, one return value and one exception flag altered, and requires exactly those 3 to fail.
 *
 * Usage: node --experimental-strip-types --no-warnings mcp/verify/harness-vs-live.ts
 * Exit 0 = harness identical to the original and the check discriminates.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SessionServer, type CallEvent } from "../sessions.ts";
import { DEFAULT_LEARNER, type Learner } from "../engine.ts";
import { toDisplayHtml } from "../../src/sco-rte/log.ts";

interface LiveCall { ret: string | null; thr: string | null; log: [string, string][] }
interface LiveRecord { results: LiveCall[]; config: (string | null)[] | null; timeout: string | number }

const here = dirname(fileURLToPath(import.meta.url));
const portRoot = join(here, "..", "..");
const liveDir = join(portRoot, "oracle", "live", "out");
const calls: unknown[][] = JSON.parse(readFileSync(join(liveDir, "live-calls.json"), "utf8"));
const live: LiveRecord = JSON.parse(readFileSync(join(liveDir, "live-result.json"), "utf8"));
const outDir = join(here, "out");
const pkgDir = join(outDir, "replay-pkg");
mkdirSync(pkgDir, { recursive: true });

function scriptSafeJson(v: unknown): string {
  const unsafe = new RegExp("[<>&" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
  return JSON.stringify(v).replace(unsafe, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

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

function learnerFrom(cfg: (string | null)[] | null): Learner {
  if (!cfg) return DEFAULT_LEARNER;
  const v = cfg.map((x) => (x === null ? "" : String(x)));
  return {
    student_id: v[0], student_name: v[1], credit: v[2], lesson_mode: v[3], launch_data: v[4],
    comments_from_lms: v[5], mastery_score: v[6], max_time_allowed: v[7], time_limit_action: v[8],
  };
}

/** Messages the live page cannot be compared on (see oracle/live/compare.ts). */
function notCovered(m: string): boolean {
  return m.indexOf("href") !== -1 || m.indexOf(String.fromCharCode(0x2028)) !== -1 || m.indexOf(String.fromCharCode(0x2029)) !== -1;
}

interface Diff { index: number; call: unknown; problem: string }

function compare(recorded: CallEvent[], expected: LiveCall[]): { diffs: Diff[]; outsideModel: number } {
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

const server = new SessionServer();
const { session, harnessUrl } = await server.createSession(pkgDir, learnerFrom(live.config), String(live.timeout));
console.log(`HARNESS_URL ${harnessUrl}`);
console.log(`waiting for ${calls.length} calls (open the URL in a browser)`);

const deadline = Date.now() + 15 * 60 * 1000;
let recorded: CallEvent[] = [];
while (Date.now() < deadline) {
  recorded = server.orderedEvents(session).filter((e): e is CallEvent => e.kind === "call");
  if (recorded.length >= calls.length) break;
  await new Promise((r) => setTimeout(r, 500));
}
await new Promise((r) => setTimeout(r, 1000));
const all = server.orderedEvents(session);
recorded = all.filter((e): e is CallEvent => e.kind === "call");

const real = compare(recorded, live.results);

// Discrimination: alter three expected records and require the comparison to find exactly them.
const mutated: LiveCall[] = JSON.parse(JSON.stringify(live.results));
const logIdx = mutated.findIndex((r, i) => i > 100 && r.log.length > 0 && r.thr === null);
mutated[logIdx].log[0] = [mutated[logIdx].log[0][0], mutated[logIdx].log[0][1] + " (altered)"];
const retIdx = mutated.findIndex((r, i) => i > 2000 && r.thr === null && r.ret === "true");
mutated[retIdx].ret = "false";
const thrIdx = mutated.findIndex((r) => r.thr !== null);
mutated[thrIdx].thr = null;
mutated[thrIdx].ret = "";
const mut = compare(recorded, mutated);
const mutIdx = mut.diffs.map((d) => d.index).sort((a, b) => a - b);
// Expected: every real divergence plus exactly the three altered calls (nothing else, nothing missed).
const expectIdx = [...new Set([...real.diffs.map((d) => d.index), logIdx, retIdx, thrIdx])].sort((a, b) => a - b);
const discriminates = JSON.stringify(mutIdx) === JSON.stringify(expectIdx);

const standalone = all.filter((e) => e.kind !== "call");
const report = {
  generatedAt: new Date().toISOString(),
  harnessUrl,
  expectedCalls: calls.length,
  recordedCalls: recorded.length,
  liveLogEntries: live.results.reduce((s, r) => s + r.log.length, 0),
  harnessLogEntries: recorded.reduce((s, r) => s + r.log.length, 0),
  harnessThrew: recorded.filter((r) => r.threw !== null).length,
  liveThrew: live.results.filter((r) => r.thr !== null).length,
  divergent: real.diffs.length,
  firstDivergences: real.diffs.slice(0, 20),
  messagesOutsideDisplayModel: real.outsideModel,
  standaloneEvents: standalone,
  discrimination: { alteredIndexes: expectIdx, flaggedIndexes: mutIdx, discriminates },
};
writeFileSync(join(outDir, "harness-vs-live.json"), JSON.stringify(report, null, 2));
console.log(`recorded ${report.recordedCalls}/${report.expectedCalls} calls, ${report.harnessLogEntries} log entries (live ${report.liveLogEntries})`);
console.log(`exceptions: harness ${report.harnessThrew}, live ${report.liveThrew}`);
console.log(`divergent calls: ${report.divergent}`);
for (const d of report.firstDivergences) console.log(`  #${d.index} ${JSON.stringify(d.call).slice(0, 100)}: ${d.problem}`);
console.log(`messages outside the display model: ${report.messagesOutsideDisplayModel}`);
console.log(`discrimination: altered ${JSON.stringify([logIdx, retIdx, thrIdx])}, expected flags ${JSON.stringify(expectIdx)}, flagged ${JSON.stringify(mutIdx)} -> ${discriminates ? "discriminates" : "DOES NOT discriminate"}`);
await server.stop();
process.exit(report.divergent === 0 && discriminates && recorded.length === calls.length ? 0 : 1);
