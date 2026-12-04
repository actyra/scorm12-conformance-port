/**
 * End-to-end run of the port's extra-checks course (ExtraLMSChecks.zip; src/lms/extra-checks.ts) against the
 * stand-in LMS (web/verify/lms/), in real headless Chrome driven over the DevTools protocol.
 *
 * Modes: the stand-in LMS clean, then with each of its fault switches on its own. In each mode the stand-in
 * launches the SCO for one learner, then relaunches it three times, as a tester logging out and coming back
 * does. Launches 1 to 3 must make exactly their writes; the fourth must say all launches were made and write
 * nothing. Each check's outcome must match EXPECT, predicted from the fault switches before the first run.
 *
 * Then, on the clean stand-in, the routes that must judge nothing and write nothing:
 *   - the record removed after launch 1 (the LMS says "not a first launch", the browser has no record);
 *   - a first launch in browse mode;
 *   - a damaged record;
 * and "Start again in this browser", pressed twice after all launches, removes the record.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/lms-extra-e2e.ts [--courses <folder>]
 *   Reads <folder>/ExtraLMSChecks.zip, by default site/lms (npm run build:web builds it).
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { readZip } from "../zip.ts";
import { launchChrome } from "../../mcp/verify/cdp.ts";
import { FAULTS, type Fault, type CallRecord } from "./lms/runtime.ts";
import { EXTRA_KEY, FIRST_WRITES, SECOND_WRITES, type CheckId, type ExtraRecord } from "../../src/lms/extra-checks.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const coursesArg = process.argv.indexOf("--courses");
const coursesDir = coursesArg > 0 ? process.argv[coursesArg + 1] ?? "" : join(port, "site", "lms");

type Outcome = Record<CheckId, boolean>;
const ALL_PASS: Outcome = { resume: true, "status-incomplete-kept": true, "status-completed-kept": true };

/**
 * Predicted before the first run, from web/verify/lms/runtime.ts: only two switches touch what the course
 * reads. entry-never-resume gives entry "" after a suspend; status-not-kept puts the status back to "not
 * attempted" at every launch. no-optional-elements makes cmi.core.lesson_mode answer "" with 401, which is not
 * "browse", so launch 1 goes ahead. wrong-student-id gives the same wrong ID at every launch, so the record's
 * learner still matches.
 */
const EXPECT: Record<Fault, Outcome> = {
  "total-time-not-accumulated": ALL_PASS,
  "suspend-data-dropped": ALL_PASS,
  "location-dropped": ALL_PASS,
  "no-301": ALL_PASS,
  "wrong-student-id": ALL_PASS,
  "credit-ignored": ALL_PASS,
  "mode-ignored": ALL_PASS,
  "entry-never-resume": { ...ALL_PASS, resume: false },
  "status-not-kept": { ...ALL_PASS, "status-incomplete-kept": false, "status-completed-kept": false },
  "comments-not-supported": ALL_PASS,
  "no-optional-elements": ALL_PASS,
  "read-only-accepts-set": ALL_PASS,
};
for (const f of Object.keys(FAULTS)) if (!(f in EXPECT)) throw new Error(`EXPECT has no entry for the fault switch ${f}`);

// ------------------------------------------------------------------ files and server

const zipPath = join(coursesDir, "ExtraLMSChecks.zip");
if (!existsSync(zipPath)) { console.error(`${zipPath} not built: run npm run build:web first`); process.exit(2); }
const files = new Map<string, Uint8Array>();
{
  const buf = readFileSync(zipPath);
  const z = await readZip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  for (const dir of ["x1", "x2"]) for (const [name, bytes] of z.files) files.set(`/${dir}/${name}`, bytes);
}
files.set("/harness.html", readFileSync(join(here, "lms", "harness.html")));
files.set("/harness.js", buildSync({ entryPoints: [join(here, "lms", "harness.ts")], bundle: true, format: "iife", target: "es2020", write: false, charset: "utf8" }).outputFiles[0]!.contents);

const TYPES: Record<string, string> = { ".html": "text/html", ".htm": "text/html", ".js": "text/javascript", ".xml": "application/xml" };
const missing: string[] = [];
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  const body = files.get(path);
  if (!body) { if (path !== "/favicon.ico") missing.push(path); res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(body);
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const addr = server.address();
const origin = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;

// ------------------------------------------------------------------ the browser

const browser = await launchChrome();
const { js, until, cdp } = browser;
const failures: string[] = [];
const fail = (mode: string, what: string): void => { failures.push(`${mode}: ${what}`); };

const FRAME = "document.getElementById('sco').contentDocument";

interface Seen {
  state: string;
  status: string;
  checks: { passed: boolean; text: string }[];
  /** the course's record in storage; "unreadable" when it is not JSON (the damaged-record route) */
  record: ExtraRecord | null | "unreadable";
  calls: CallRecord[];
}

async function openLms(faults: string[]): Promise<void> {
  await cdp("Page.navigate", { url: `${origin}/harness.html${faults.length ? "?faults=" + faults.join(",") : ""}` });
  await until("typeof window.harness === 'object' && document.readyState === 'complete'", "the stand-in LMS");
}

/** runs one launch (start or relaunch) and returns what the SCO page and the LMS show after it */
async function launchOnce(how: string): Promise<Seen> {
  const before = await js<number>("harness.lms.calls.length");
  await js(`(async () => { await ${how}; return true; })()`);
  const state = await until<string>(`(${FRAME} && ${FRAME}.body && ${FRAME}.body.dataset.state) || ""`, `the SCO page after ${how}`, 30000);
  return js<Seen>(`(() => {
    const d = ${FRAME};
    const text = localStorage.getItem(${JSON.stringify(EXTRA_KEY)});
    return {
      state: ${JSON.stringify(state)},
      status: d.getElementById('status').textContent,
      checks: [...d.querySelectorAll('#checks li')].map((li) => ({ passed: li.className === 'passed', text: li.textContent })),
      record: (() => { if (text === null) return null; try { return JSON.parse(text); } catch { return "unreadable"; } })(),
      calls: harness.lms.calls.slice(${before}),
    };
  })()`);
}

const sets = (calls: CallRecord[]): string[] => calls.filter((c) => c.method === "LMSSetValue").map((c) => `${c.args[0]}=${c.args[1]}`);
const expectedSets = (writes: readonly { element: string; value: string }[]): string[] => writes.map((w) => `${w.element}=${w.value}`);

async function runMode(mode: string, faults: Fault[]): Promise<string> {
  await openLms(faults);
  await js(`localStorage.removeItem(${JSON.stringify(EXTRA_KEY)}), true`);
  const want = faults.length === 1 ? EXPECT[faults[0]!] : ALL_PASS;
  const seen: Seen[] = [];
  seen.push(await launchOnce("harness.start('x1')"));
  for (let i = 0; i < 3; i++) seen.push(await launchOnce("harness.relaunch()"));
  const states = seen.map((s) => s.state);
  if (JSON.stringify(states) !== JSON.stringify(["launched-1", "launched-2", "launched-3", "done"])) fail(mode, `the four launches ended in ${states.join(", ")}`);
  const writesWanted = [expectedSets(FIRST_WRITES), expectedSets(SECOND_WRITES), [], []];
  seen.forEach((s, i) => {
    const got = sets(s.calls);
    if (JSON.stringify(got) !== JSON.stringify(writesWanted[i])) fail(mode, `launch ${i + 1} wrote ${JSON.stringify(got)}, not ${JSON.stringify(writesWanted[i])}`);
    const methods = s.calls.map((c) => c.method);
    if (methods[0] !== "LMSInitialize" || methods[methods.length - 1] !== "LMSFinish") fail(mode, `launch ${i + 1}'s calls do not run from LMSInitialize to LMSFinish: ${methods.join(", ")}`);
  });
  const record = seen[3]!.record;
  const checks = record !== null && record !== "unreadable" ? record.launches.flatMap((l) => l.checks) : [];
  const got = Object.fromEntries(checks.map((c) => [c.id, c.passed])) as Partial<Outcome>;
  for (const id of Object.keys(ALL_PASS) as CheckId[]) {
    if (got[id] !== want[id]) {
      const c = checks.find((x) => x.id === id);
      fail(mode, `check ${id} ${got[id] === undefined ? "did not run" : got[id] ? "passed" : "failed"}, expected it to ${want[id] ? "pass" : "fail"}` + (c ? ` (the LMS gave "${c.got}", error ${c.error})` : ""));
    }
  }
  // what the page shows: one line per check, marked as the record has it, and the summary line
  const shown = seen[2]!.checks;
  if (shown.length !== 3 || shown.some((s, i) => s.passed !== checks[i]?.passed)) fail(mode, `the page shows ${JSON.stringify(shown)} for the checks ${JSON.stringify(checks.map((c) => c.passed))}`);
  const allPassed = Object.values(want).every(Boolean);
  if (!seen[2]!.status.includes(allPassed ? "Both extra checks passed." : "At least one extra check failed.")) fail(mode, `launch 3's status reads "${seen[2]!.status}"`);
  if (!seen[3]!.status.startsWith("All 3 launches were made earlier.")) fail(mode, `launch 4's status reads "${seen[3]!.status}"`);
  return (Object.keys(ALL_PASS) as CheckId[]).map((id) => `${id} ${got[id] === undefined ? "not run" : got[id] ? "PASSED" : "FAILED"}`).join(", ");
}

/** a route that must judge nothing and write nothing to the LMS */
function refused(mode: string, s: Seen, reason: RegExp): void {
  if (s.state !== "refused") fail(mode, `the page ended in "${s.state}", not "refused"`);
  if (!reason.test(s.status)) fail(mode, `the page says "${s.status}"`);
  if (sets(s.calls).length > 0) fail(mode, `the launch wrote ${JSON.stringify(sets(s.calls))}`);
  if (s.checks.length > 0 && s.record === null) fail(mode, "the page shows checks with no record");
}

const results: [string, string][] = [];
const t0 = Date.now();
try {
  results.push(["clean", await runMode("clean", [])]);
  for (const f of Object.keys(FAULTS) as Fault[]) results.push([f, await runMode(f, [f])]);

  // the record removed after launch 1: the LMS says this is not a first launch
  {
    const mode = "record removed after launch 1";
    await openLms([]);
    await js(`localStorage.removeItem(${JSON.stringify(EXTRA_KEY)}), true`);
    const first = await launchOnce("harness.start('x1')");
    if (first.state !== "launched-1") fail(mode, `launch 1 ended in "${first.state}"`);
    await js(`localStorage.removeItem(${JSON.stringify(EXTRA_KEY)}), true`);
    const s = await launchOnce("harness.relaunch()");
    refused(mode, s, /no record of an earlier launch of this course, but the LMS gave cmi\.core\.entry "resume"/);
    if (s.record !== null) fail(mode, "a record was stored");
    results.push([mode, s.state]);
  }
  // a first launch in browse mode
  {
    const mode = "first launch in browse mode";
    await openLms([]);
    await js(`localStorage.removeItem(${JSON.stringify(EXTRA_KEY)}), true`);
    const s = await launchOnce("harness.start('x2')");
    refused(mode, s, /launched this course in browse mode/);
    if (s.record !== null) fail(mode, "a record was stored");
    results.push([mode, s.state]);
  }
  // a damaged record
  {
    const mode = "damaged record";
    await openLms([]);
    await js(`localStorage.setItem(${JSON.stringify(EXTRA_KEY)}, '{"format":'), true`);
    const s = await launchOnce("harness.start('x1')");
    refused(mode, s, /record of the extra checks is damaged/);
    if (await js<string | null>(`localStorage.getItem(${JSON.stringify(EXTRA_KEY)})`) !== '{"format":') fail(mode, "the damaged record was changed");
    results.push([mode, s.state]);
  }
  // "Start again in this browser", pressed twice after all launches
  {
    const mode = "start again";
    await openLms([]);
    await js(`localStorage.removeItem(${JSON.stringify(EXTRA_KEY)}), true`);
    await launchOnce("harness.start('x1')");
    for (let i = 0; i < 3; i++) await launchOnce("harness.relaunch()");
    await js(`${FRAME}.getElementById('reset').click(), true`);
    const once = await js<string | null>(`localStorage.getItem(${JSON.stringify(EXTRA_KEY)})`);
    if (once === null) fail(mode, "one press removed the record");
    await js(`${FRAME}.getElementById('reset').click(), true`);
    const twice = await js<string | null>(`localStorage.getItem(${JSON.stringify(EXTRA_KEY)})`);
    const state = await js<string>(`${FRAME}.body.dataset.state`);
    if (twice !== null) fail(mode, "two presses left the record");
    if (state !== "reset") fail(mode, `the page ended in "${state}"`);
    results.push([mode, state]);
  }
} catch (e) {
  failures.push(`stopped: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
} finally {
  await browser.close();
  server.close();
}
if (missing.length > 0) failures.push(`requests for files that do not exist: ${[...new Set(missing)].join(", ")}`);

for (const [mode, what] of results) console.log(`${mode.padEnd(30)} ${what}`);
console.log(`${results.length} runs in ${Math.round((Date.now() - t0) / 1000)} s`);
if (failures.length > 0) {
  console.log("\nFAILED:\n" + failures.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("\nALL EXTRA-CHECK RUNS AS EXPECTED");
