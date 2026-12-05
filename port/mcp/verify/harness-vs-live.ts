/**
 * Verifies the MCP browser harness against the ORIGINAL applet's live record.
 *
 * 1. Builds a replay course package (imsmanifest.xml + replay-sco.html) whose SCO makes the exact
 *    4,340 calls of oracle/live/out/live-calls.json through window.parent.API, as a real course would.
 * 2. Starts the same SessionServer the MCP server uses and creates a session for that package with
 *    the learner values and timeout the live run used, and opens HARNESS_URL in headless Chrome (cdp.ts).
 *    With --manual it only prints HARNESS_URL and waits for you to open it in a browser of your choice.
 * 3. Waits until the harness has streamed every call, then compares each recorded call (return,
 *    threw-or-not, log lines mapped through toDisplayHtml) with live-result.json.
 * 4. Discrimination: runs the same comparison against a copy of the live record with one log
 *    message, one return value and one exception flag altered, and requires exactly those 3 to fail.
 *
 * Usage: node --experimental-strip-types --no-warnings mcp/verify/harness-vs-live.ts [--manual]
 * Exit 0 = harness identical to the original and the check discriminates.
 */
import { launchChrome, type Browser } from "./cdp.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SessionServer, type CallEvent } from "../sessions.ts";
import { DEFAULT_LEARNER, type Learner } from "../engine.ts";
import { writeReplayPackage, compare, type LiveCall, type LiveRecord } from "./live-replay.ts";

const here = dirname(fileURLToPath(import.meta.url));
const portRoot = join(here, "..", "..");
const liveDir = join(portRoot, "oracle", "live", "out");
const calls: unknown[][] = JSON.parse(readFileSync(join(liveDir, "live-calls.json"), "utf8"));
const live: LiveRecord = JSON.parse(readFileSync(join(liveDir, "live-result.json"), "utf8"));
const outDir = join(here, "out");
const pkgDir = join(outDir, "replay-pkg");
writeReplayPackage(pkgDir, calls);

function learnerFrom(cfg: (string | null)[] | null): Learner {
  if (!cfg) return DEFAULT_LEARNER;
  const v = cfg.map((x) => (x === null ? "" : String(x)));
  return {
    student_id: v[0], student_name: v[1], credit: v[2], lesson_mode: v[3], launch_data: v[4],
    comments_from_lms: v[5], mastery_score: v[6], max_time_allowed: v[7], time_limit_action: v[8],
  };
}

const server = new SessionServer();
const { session, harnessUrl } = await server.createSession(pkgDir, learnerFrom(live.config), String(live.timeout));
console.log(`HARNESS_URL ${harnessUrl}`);
const manual = process.argv.includes("--manual");
let browser: Browser | null = null;
if (manual) console.log(`waiting for ${calls.length} calls (open the URL in a browser)`);
else {
  browser = await launchChrome();
  await browser.cdp("Page.navigate", { url: harnessUrl });
  console.log(`waiting for ${calls.length} calls (opened in headless Chrome)`);
}

const deadline = Date.now() + (manual ? 15 : 5) * 60 * 1000;
let recorded: CallEvent[] = [];
while (Date.now() < deadline) {
  recorded = server.orderedEvents(session).filter((e): e is CallEvent => e.kind === "call");
  if (recorded.length >= calls.length) break;
  await new Promise((r) => setTimeout(r, 500));
}
await new Promise((r) => setTimeout(r, 1000));
const all = server.orderedEvents(session);
recorded = all.filter((e): e is CallEvent => e.kind === "call");
await browser?.close();

const real = compare(recorded, live.results, calls);

// Discrimination: alter three expected records and require the comparison to find exactly them.
const mutated: LiveCall[] = JSON.parse(JSON.stringify(live.results));
const logIdx = mutated.findIndex((r, i) => i > 100 && r.log.length > 0 && r.thr === null);
mutated[logIdx].log[0] = [mutated[logIdx].log[0][0], mutated[logIdx].log[0][1] + " (altered)"];
const retIdx = mutated.findIndex((r, i) => i > 2000 && r.thr === null && r.ret === "true");
mutated[retIdx].ret = "false";
const thrIdx = mutated.findIndex((r) => r.thr !== null);
mutated[thrIdx].thr = null;
mutated[thrIdx].ret = "";
const mut = compare(recorded, mutated, calls);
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
