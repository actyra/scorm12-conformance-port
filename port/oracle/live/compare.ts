/**
 * Compares a live-oracle record (the ORIGINAL applet driven by live-sco.htm in a real browser)
 * with the TypeScript port running the identical call script from the identical startTest().
 *
 * Compared per call: return value, whether a call threw, and every raw (type, message) log pair
 * the driver sent to writeLogEntry during that call.
 *
 * Usage: node --experimental-strip-types oracle/live/compare.ts <live-result.json> [live-calls.json]
 * Exit code 0 = identical, 1 = divergences (the first 20 are printed).
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SCORTEDriver } from "../../src/sco-rte/driver.ts";
import { CMIRequest } from "../../src/datamodel/request.ts";
import { DMErrorManager } from "../../src/datamodel/errors.ts";
import { JavaException, setJavaProfile } from "../../src/java/runtime.ts";
import { toDisplayHtml } from "../../src/sco-rte/log.ts";

/**
 * What the page's writeLogEntry receives for a raw driver message. LogWriterLocal.writeMsg runs
 * makeReadyForPrint and then jsroot.eval('writeLogEntry("t", "msg")'); the backslash/quote escaping
 * it adds is undone by that eval, so the received text equals toDisplayHtml(msg) EXCEPT when the
 * message contains "href" (escaping skipped, eval interprets the raw text) or a JS line terminator.
 * Those cases are counted as not covered rather than compared.
 */
function notCoveredByDisplayModel(message: string): boolean {
  return message.indexOf("href") !== -1 || message.indexOf(String.fromCharCode(0x2028)) !== -1 || message.indexOf(String.fromCharCode(0x2029)) !== -1;
}
import type { Call } from "../scenarios.ts";

interface LiveCall { ret: string | null; thr: string | null; log: [string, string][] }
interface LiveRecord {
  calls: number;
  results: LiveCall[];
  config: (string | null)[] | null;
  timeout: string | number;
  scoToTest: string;
  errors: string[];
  mainHits: number;
}

const here = dirname(fileURLToPath(import.meta.url));
const livePath = process.argv[2];
const callsPath = process.argv[3] ?? join(here, "out", "live-calls.json");
if (!livePath) {
  console.error("usage: compare.ts <live-result.json> [live-calls.json]");
  process.exit(2);
}
const live: LiveRecord = JSON.parse(readFileSync(livePath, "utf8"));
const calls: Call[] = JSON.parse(readFileSync(callsPath, "utf8"));

if (live.errors.length) console.log("live page reported:", live.errors.slice(0, 10));
if (live.mainHits) console.log(`note: ${live.mainHits} log calls reached SCORTEMain.writeLogEntry instead of the instructions frame`);
if (!live.config) throw new Error("live record has no config");
if (live.results.length !== calls.length) {
  console.log(`call count differs: live ${live.results.length}, script ${calls.length}`);
}

// Port run: same statics reset, same startTest arguments the live page passed.
setJavaProfile("8");
DMErrorManager.resetShared();
CMIRequest.resetShared();
let sink: [string, string][] = [];
const driver = new SCORTEDriver({
  log: (e) => sink.push([e.type, e.message]),
  launchSCO: () => {},
  terminateTest: () => {},
  setTimeout: () => 0, // the live run initialized long before any timeout could fire
  clearTimeout: () => {},
});
const c = live.config.map((v) => (v === null ? "" : String(v)));
driver.startTest(live.scoToTest, String(live.timeout), {
  studentId: c[0], studentName: c[1], credit: c[2], lessonMode: c[3], launchData: c[4],
  commentsFromLms: c[5], masteryScore: c[6], maxTimeAllowed: c[7], timeLimitAction: c[8],
});

let diverged = 0;
let compared = 0;
let notCovered = 0;
const n = Math.min(calls.length, live.results.length);
for (let i = 0; i < n; i++) {
  const call = calls[i];
  sink = [];
  let ret: string | null = null;
  let thr: string | null = null;
  try {
    const [name, a, b] = call;
    switch (name) {
      case "LMSInitialize": ret = driver.LMSInitialize(a); break;
      case "LMSFinish": ret = driver.LMSFinish(a); break;
      case "LMSGetValue": ret = driver.LMSGetValue(a); break;
      case "LMSSetValue": ret = driver.LMSSetValue(a, b); break;
      case "LMSCommit": ret = driver.LMSCommit(a); break;
      case "LMSGetLastError": ret = driver.LMSGetLastError(); break;
      case "LMSGetErrorString": ret = driver.LMSGetErrorString(a); break;
      case "LMSGetDiagnostic": ret = driver.LMSGetDiagnostic(a); break;
      default: throw new Error("unknown call " + name);
    }
  } catch (e) {
    if (!(e instanceof JavaException)) throw e;
    thr = e.javaClass;
  }
  const L = live.results[i];
  const problems: string[] = [];
  for (const [, m] of sink) if (notCoveredByDisplayModel(m)) notCovered++;
  sink = sink.map(([t, m]) => [t, toDisplayHtml(m)]);
  if ((thr === null) !== (L.thr === null)) problems.push(`threw: port=${thr} live=${L.thr}`);
  if (thr === null && L.thr === null && ret !== L.ret) problems.push(`ret: port=${JSON.stringify(ret)} live=${JSON.stringify(L.ret)}`);
  const pl = JSON.stringify(sink);
  const ll = JSON.stringify(L.log);
  if (pl !== ll) {
    const k = Math.max(sink.length, L.log.length);
    for (let j = 0; j < k; j++) {
      if (JSON.stringify(sink[j]) !== JSON.stringify(L.log[j])) {
        problems.push(`log[${j}]: port=${JSON.stringify(sink[j])} live=${JSON.stringify(L.log[j])}`);
        break;
      }
    }
  }
  compared++;
  if (problems.length) {
    diverged++;
    if (diverged <= 20) console.log(`#${i} ${JSON.stringify(call).slice(0, 120)}\n   ${problems.join("\n   ")}`);
  }
}
const logPairs = live.results.reduce((s, r) => s + r.log.length, 0);
console.log(`compared ${compared} calls (${logPairs} live log entries); divergent calls: ${diverged}`);
console.log(`port messages outside the display model (href / U+2028 / U+2029): ${notCovered}`);
process.exit(diverged === 0 && live.results.length === calls.length ? 0 : 1);
