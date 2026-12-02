/**
 * End-to-end run of ADL's LMS Run-Time Environment test, as the port ships it, against a stand-in LMS
 * (web/verify/lms/), in real headless Chrome driven over the DevTools protocol with no test dependencies.
 *
 * The driver plays the tester, following the wizard's six steps:
 *   - the stand-in LMS launches Course I for Joe Student; its first SCO finds no test session and waits;
 *   - "Open test console" on that SCO's bar opens the console; the wizard's steps 0 to 4 are answered
 *     (product, both imports successful, both learners enrolled with the stand-in's IDs, credit and mode
 *     supported);
 *   - "Run this SCO's checks" starts Course I. Each SCO's own dialogs are answered as their text asks:
 *     "Please launch the next SCO" gives the next item, sco04's "log out ... then return to this SCO"
 *     relaunches it. The last SCO is ADL's ad-hoc API page: Initialize, then Finish, as a tester would;
 *   - "Course I Complete"; Course II for Mary Learner the same way; "Course II Complete";
 *   - the verdict is read from the console's log and from the results file.
 *
 * Every dialog is matched against the list of dialogs a clean run shows (DIALOGS). In a clean run an
 * unlisted dialog fails the run.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/lms-e2e.ts [--faults a,b]
 *   Run scripts/build-web.ts first (it builds site/lms/LMSTestCourse0{1,2}.zip).
 *   --faults turns on the stand-in's fault switches (web/verify/lms/runtime.ts FAULTS) for this run; the
 *   run then reports the verdict and every failed line instead of expecting a conformant verdict.
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { readZip } from "../zip.ts";
import { FAULTS, OPTIONAL_ELEMENT, type Fault } from "./lms/runtime.ts";
import { screenItems, logFileText, readWizardLines } from "../../src/lms/console-log.ts";
import { readLog } from "../../src/lms/standin.ts";
import { readLines } from "../../src/lms/log-reader.ts";
import { VERDICTS } from "../../src/lms/session.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const out = join(here, "out");

const faultArg = process.argv.indexOf("--faults");
const faults = faultArg > 0 ? (process.argv[faultArg + 1] ?? "").split(",").filter((f) => f !== "") : [];
for (const f of faults) if (!(f in FAULTS)) { console.error(`unknown fault ${f}; known: ${Object.keys(FAULTS).join(", ")}`); process.exit(2); }
const clean = faults.length === 0;

/**
 * What ADL's test does with each fault switch on its own: the verdict, and the lines that must name the
 * broken rule (every other warning, failed or terminate line fails the run, so a switch must break only its
 * own rule). Recorded from runs and explained in oracle/lms/README.md, "The stand-in LMS".
 */
type Verdict = "RTE3" | "RTE2" | "RTE1" | "Non-conformant" | "none";

/** The category the shown verdict names. */
function verdictOf(shown: readonly string[]): Verdict {
  if (shown.length !== 1) return "none";
  return (/\(LMS-(RTE[123])\)/.exec(shown[0]!)?.[1] as Verdict | undefined) ?? (/Non-conformant/.test(shown[0]!) ? "Non-conformant" : "none");
}

const EXPECT: Record<Fault, { verdict: Verdict; lines: RegExp[]; why: string; onlyOptional?: true }> = {
  "total-time-not-accumulated": {
    verdict: "Non-conformant", why: "sco04, second and third launch",
    lines: [/^\[3\] ERROR: Expected cmi\.core\.total_time of "03:01:39\.52"$/, /^\[3\] ERROR: Expected cmi\.core\.total_time of "03:14:27\.74"$/],
  },
  "suspend-data-dropped": {
    verdict: "Non-conformant", why: "Course I sco04 and Course II sco02, second launch",
    lines: [/^\[3\] ERROR: cmi\.suspend_data value does not match previously set value$/, /^\[3\] ERROR: Assuming that LMS(Commit and\/or LMS)?Finish call in step 1 of this SCO did not persist the value$/],
  },
  "location-dropped": {
    verdict: "Non-conformant", why: "Course I sco04 and Course II sco02, second launch",
    lines: [/^\[3\] ERROR: cmi\.core\.lesson_location value does not match previously set value$/, /^\[3\] ERROR: Assuming that LMS(Commit and\/or LMS)?Finish call in step 1 of this SCO did not persist the value$/],
  },
  "no-301": {
    verdict: "Non-conformant", why: "Course I sco03, calls before LMSInitialize",
    lines: [/^\[3\] ERROR: LMS(Set|Get)Value returned |^\[3\] ERROR: LMSCommit returned "true"/],
  },
  "wrong-student-id": {
    verdict: "Non-conformant", why: "Course I sco01 compares the ID typed in wizard step 3",
    lines: [/^\[3\] ERROR: The Student ID returned by the LMS, "JOE-STUDENT-01X" does not match the Student ID entered by the operator, "JOE-STUDENT-01"$/],
  },
  "credit-ignored": {
    verdict: "RTE3", why: "Course II sco01 and sco02 warn only: the wizard calls how an LMS sets credit outside the specification's scope",
    lines: [/^\[1\] WARNING: The operator indicated that the LMS supports both "credit" and "no-credit"\.  Expected LMSGetValue\("cmi\.core\.credit"\) to return a value of "no-credit"$/],
  },
  "mode-ignored": {
    verdict: "RTE3", why: "Course II sco01 and sco02 warn only, as for credit",
    lines: [/^\[1\] WARNING: The operator indicated that the LMS supports "normal" and "browse"\.  Expected LMSGetValue\("cmi\.core\.lesson_mode"\) to return a value of "browse"$/],
  },
  "entry-never-resume": { verdict: "RTE3", why: "no SCO reads cmi.core.entry expecting \"resume\" (sco04 suspends only on its second launch and never reads entry on its third)", lines: [] },
  "status-not-kept": { verdict: "RTE3", why: "only sco07 reads cmi.core.lesson_status, on its only launch", lines: [] },
  "comments-not-supported": {
    verdict: "RTE2", why: "Course I sco05's audit, sco07 and sco08 warn; sco05 then finds some optional elements, not all",
    lines: [
      /^\[1\] WARNING: LMS(Get|Set)Value\(cmi\.comments(, "[^"]*")?\) +for Optional element resulted in the following error: Not implemented error$/,
      /^\[1\] WARNING: LMSGetValue\(cmi\.comments\) returned: "Not implemented"$/,
      /^\[1\] WARNING: LMSSetValue\(cmi\.comments\) returned "401"\. Condition tested: /,
    ],
  },
  "no-optional-elements": {
    verdict: "RTE1", onlyOptional: true,
    why: "warnings only, from Course I sco02 and sco05 to sco08 and Course II sco01 and sco02; sco05 finds no optional element",
    lines: [
      /^\[1\] WARNING: LMS(Get|Set)Value\(cmi\.[^,)]+(, "[^"]*")?\) +for Optional element resulted in the following error: Not implemented error$/,
      /^\[1\] WARNING: LMSGetValue\(cmi\.[^)]+\) returned: "Not implemented"$/,
      /^\[1\] WARNING: LMSSetValue\(cmi\.[^)]+\) returned "401"\. Condition tested: /,
      /^\[1\] WARNING: "(lesson_mode|max|min)" is a cmi\.core(\.score)? element and is not a member of the cmi\.core(\.score)?\._children string returned by the LMS\.$/,
      /^\[1\] WARNING: LMSSetValue returned "false" and set error code "401" \(Not implemented error\)$/,
    ],
  },
  "read-only-accepts-set": {
    verdict: "Non-conformant", why: "Course I sco 02 and sco08 set cmi.core.student_id and expect 403",
    lines: [
      /^\[3\] ERROR: LMSSetValue returned "true" and set error code "0" \(No Error\)$/,
      /^\[3\] ERROR: LMSSetValue\(cmi\.core\.student_id\) failed\.  Condition Tested: Called LMSSetValue\. Expected error code: 403 Current error code: "0"$/,
    ],
  },
};

// ------------------------------------------------------------------ the files: harness and both courses

const files = new Map<string, Uint8Array>();
for (const [dir, zip] of [["c1", "LMSTestCourse01.zip"], ["c2", "LMSTestCourse02.zip"]] as const) {
  const p = join(port, "site", "lms", zip);
  if (!existsSync(p)) { console.error(`${p} not built: run scripts/build-web.ts first`); process.exit(2); }
  const buf = readFileSync(p);
  const z = await readZip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  for (const [name, bytes] of z.files) files.set(`/${dir}/${name}`, bytes);
}
files.set("/harness.html", readFileSync(join(here, "lms", "harness.html")));
const bundled = buildSync({ entryPoints: [join(here, "lms", "harness.ts")], bundle: true, format: "iife", target: "es2020", write: false, charset: "utf8" });
files.set("/harness.js", bundled.outputFiles[0]!.contents);

const TYPES: Record<string, string> = {
  ".html": "text/html", ".htm": "text/html", ".js": "text/javascript", ".css": "text/css", ".xml": "application/xml",
  ".xsd": "application/xml", ".gif": "image/gif", ".png": "image/png", ".json": "application/json",
};
const requests: string[] = [];
const missing: string[] = [];
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  requests.push(path);
  const body = files.get(path);
  if (!body) { missing.push(path); res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(body);
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const addr = server.address();
const origin = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;

// ------------------------------------------------------------------ Chrome, one socket, a session per page

const chromePaths = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const chromePath = process.env.CHROME ?? chromePaths.find((p) => existsSync(p));
if (!chromePath) { console.error("no Chrome or Edge found (set CHROME)"); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), "scorm12-lms-e2e-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });

let chromeExit: string | null = null;
// on Windows the process started can hand the browser on and exit with 0; only a failure exit means a crash
chrome.on("exit", (code, signal) => { if (code !== 0) chromeExit = `code ${code}, signal ${signal}`; });

/** A cold start on a CI runner has taken over 10 s, so wait 30; stop at once if Chrome fails instead. */
async function devtoolsPort(): Promise<number> {
  const f = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 300; i++) {
    if (existsSync(f)) { const n = Number(readFileSync(f, "utf8").split("\n")[0]); if (n) return n; }
    if (chromeExit) throw new Error(`Chrome exited before it was ready (${chromeExit})`);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Chrome did not start within 30 s");
}
const dtPort = await devtoolsPort();
const version = (await (await fetch(`http://127.0.0.1:${dtPort}/json/version`)).json()) as { webSocketDebuggerUrl: string };
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });

let nextId = 1;
const waiting = new Map<number, { ok: (v: any) => void; fail: (e: Error) => void }>();
type Listener = (params: any, sessionId: string | undefined) => void;
const listeners = new Map<string, Listener[]>();
ws.onmessage = (ev) => {
  const msg = JSON.parse(String(ev.data));
  if (msg.id && waiting.has(msg.id)) {
    const w = waiting.get(msg.id)!;
    waiting.delete(msg.id);
    if (msg.error) w.fail(new Error(JSON.stringify(msg.error))); else w.ok(msg.result);
  } else if (msg.method) for (const l of listeners.get(msg.method) ?? []) l(msg.params, msg.sessionId);
};
function on(method: string, l: Listener): void { listeners.set(method, [...(listeners.get(method) ?? []), l]); }
function cdp(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<any> {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((ok, fail) => waiting.set(id, { ok, fail }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ dialogs: answered by their text

type Action = "next" | "relaunch" | null;
/** Every dialog a clean run shows, with the answer a tester gives and what the tester does next. */
const DIALOGS: { text: RegExp; accept: boolean; action: Action; why: string }[] = [
  { text: /^Completing testing\.  Please launch the next SCO\.$/, accept: true, action: "next", why: "each SCO's end" },
  { text: /^Part I of this test SCO is complete\.  Please log out of the LMS, then return to this SCO to complete the test\.$/, accept: true, action: "relaunch", why: "sco04 (Course I) and sco02 (Course II), first launch" },
  { text: /^Part 2 of this test SCO is complete\.  Please log out of the LMS, then return to this SCO to complete the test\.$/, accept: true, action: "relaunch", why: "sco04 (Course I), second launch" },
];
interface Seen { page: string; type: string; message: string; accepted: boolean; listed: boolean }
const dialogs: Seen[] = [];
const actions: Action[] = [];
const pages = new Map<string, { session: string; url: string }>(); // targetId -> page

on("Page.javascriptDialogOpening", (p, sessionId) => {
  const page = [...pages.values()].find((x) => x.session === sessionId)?.url ?? "?";
  const message = String(p.message);
  const known = p.type === "beforeunload" ? null : DIALOGS.find((d) => d.text.test(message));
  // an unlisted dialog: an alert can only be dismissed; an unlisted confirm gets OK, the answer that says
  // the LMS launched the SCO by itself (the stand-in always does), so the run goes on and the dialog is reported
  const accepted = known ? known.accept : true;
  dialogs.push({ page, type: p.type, message, accepted, listed: Boolean(known) || p.type === "beforeunload" });
  if (known?.action) actions.push(known.action);
  cdp("Page.handleJavaScriptDialog", { accept: accepted }, sessionId).catch((e: Error) => consoleErrors.push(`answering ${JSON.stringify(message)}: ${e.message}`));
});

/** One session per page: setDiscoverTargets also reports pages that already exist, so a second attach would
 * deliver every dialog twice (and a doubled "next" would skip a SCO). */
const attaching = new Map<string, Promise<string>>();
function attach(targetId: string, url: string): Promise<string> {
  const known = attaching.get(targetId);
  if (known) return known;
  const p = (async () => {
    const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
    pages.set(targetId, { session: sessionId, url });
    await cdp("Page.enable", {}, sessionId);
    await cdp("Runtime.enable", {}, sessionId);
    await cdp("Network.enable", {}, sessionId);
    await cdp("Network.setCacheDisabled", { cacheDisabled: true }, sessionId);
    return sessionId as string;
  })();
  attaching.set(targetId, p);
  return p;
}
const consoleErrors: string[] = [];
on("Runtime.exceptionThrown", (p, sessionId) => {
  const page = [...pages.values()].find((x) => x.session === sessionId)?.url ?? "?";
  consoleErrors.push(`${page}: ${p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text}`);
});
on("Target.targetCreated", (p) => {
  const t = p.targetInfo;
  if (t.type === "page" && !pages.has(t.targetId)) void attach(t.targetId, t.url).catch(() => undefined);
});
on("Target.targetInfoChanged", (p) => {
  const page = pages.get(p.targetInfo.targetId);
  if (page) page.url = p.targetInfo.url;
});
await cdp("Target.setDiscoverTargets", { discover: true });

async function evaluate<T = unknown>(session: string, expr: string, userGesture = false): Promise<T> {
  const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture }, session);
  if (r.exceptionDetails) throw new Error(`page error in ${expr.slice(0, 120)}: ${JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)}`);
  return r.result.value as T;
}
async function until<T>(session: string, expr: string, what: string, ms = 30000): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await evaluate<T>(session, expr).catch(() => null);
    if (v) return v;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${what}`);
}

// ------------------------------------------------------------------ the run

const failures: string[] = [];
function check(cond: boolean, msg: string): void { if (!cond) failures.push(msg); console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`); }

const PRODUCT = { name: "Stand-in LMS", version: "e2e", vendor: "scorm12-conformance-port" };
const sco = (expr: string) => `(function () { var d = document.getElementById("sco").contentDocument; return d && (${expr}); })()`;
const bar = (expr: string) => sco(`(function () { var b = d.getElementById("lmsrte-bar"); var r = b && b.shadowRoot; return r && (${expr}); })()`);
const wizard = (expr: string) => `(function () { var f = document.getElementById("instructions"); var d = f && f.contentDocument; return d && d.readyState === "complete" && (${expr}); })()`;
const buttonByText = (root: string, text: string) => `Array.from(${root}.querySelectorAll("button")).find(function (b) { return b.textContent === ${JSON.stringify(text)}; })`;

let harness = "";
let consoleSession = "";
let storageDump: Record<string, string | null> = {};

try {
  const targets = (await cdp("Target.getTargets")).targetInfos as { targetId: string; type: string; url: string }[];
  const first = targets.find((t) => t.type === "page")!;
  harness = await attach(first.targetId, first.url);
  const query = clean ? "" : `?faults=${faults.join(",")}`;
  await cdp("Page.navigate", { url: `${origin}/harness.html${query}` }, harness);
  await until(harness, `typeof window.harness === "object"`, "the stand-in LMS page");
  console.log(`stand-in LMS at ${origin}/harness.html${query}${clean ? "" : " (faults: " + faults.join(", ") + ")"}`);

  // Course I, first SCO: no session yet, so it must wait and call nothing
  const items1 = await evaluate<{ id: string; href: string }[]>(harness, `harness.start("c1")`);
  check(items1.length === 9, `Course I's manifest gives 9 launchable items (${items1.map((i) => i.id).join(", ")})`);
  await until(harness, bar(`r.textContent.indexOf("did not run") >= 0`), "the first SCO's bar");
  check((await evaluate<number>(harness, `harness.lms.calls.length`)) === 0, "with no test session the first SCO made no API call");

  // the tester opens the console from the SCO's bar
  await evaluate(harness, bar(`${buttonByText("r", "Open test console")}.click()`), true);
  const opened = Date.now();
  while (!consoleSession && Date.now() - opened < 15000) {
    const page = [...pages.values()].find((p) => p.url.endsWith("/lmsrte/console.html"));
    if (page) consoleSession = page.session;
    else await sleep(100);
  }
  if (!consoleSession) throw new Error("the test console did not open");
  await until(consoleSession, wizard(`!!d.getElementById("continue01")`), "the wizard in the console");
  check(true, "the console opened in its own window with ADL's wizard");

  // wizard step 0: the product, then Continue
  const w = (expr: string, what: string) => evaluate(consoleSession, wizard(expr)).then((v) => { if (!v) throw new Error("wizard: " + what); return v; });
  await w(`(d.getElementById("pname").value = ${JSON.stringify(PRODUCT.name)}, d.getElementById("pversion").value = ${JSON.stringify(PRODUCT.version)}, d.getElementById("pvname").value = ${JSON.stringify(PRODUCT.vendor)}, true)`, "product fields");
  await w(`(d.getElementById("continue01").click(), true)`, "step 0 Continue");
  // a radio chosen by its text (the <label> just before it, else its table row), not by the radios' order
  const pick = (name: string, rowText: string) =>
    w(`(function () { var r = Array.from(d.getElementsByName(${JSON.stringify(name)})).find(function (x) { var lab = x.previousElementSibling; var t = lab && lab.tagName === "LABEL" ? lab.textContent : (x.closest("tr") || { textContent: "" }).textContent; return ${rowText}.test(t.replace(/\\s+/g, " ")); }); if (!r) return false; r.click(); return r.checked; })()`, `radio ${name} ${rowText}`);
  // steps 1 and 2: both courses imported
  await pick("cpRadio", String(/The LMS successfully imported/));
  await w(`(d.getElementById("complete1").click(), true)`, "step 1 Continue");
  await pick("cpTwoRadio", String(/The LMS successfully imported/));
  await w(`(d.getElementById("complete2").click(), true)`, "step 2 Continue");
  // step 3: Joe Student enrolled; step 4: credit and mode supported, Mary Learner enrolled
  await pick("enroll1", String(/^\s*Yes\s*$/));
  await w(`(d.getElementById("continueEnroll1").click(), true)`, "step 3 Continue");
  await w(`(d.getElementById("student1Id").value = "JOE-STUDENT-01", d.getElementById("complete03").click(), true)`, "step 3 student ID");
  await pick("credit", String(/^\s*Yes\s*$/));
  await pick("mode", String(/^\s*Yes\s*$/));
  await w(`(d.getElementById("creditModeContinue").click(), true)`, "step 4 credit and mode");
  await pick("enroll2", String(/^\s*Yes\s*$/));
  await w(`(d.getElementById("continueEnroll2").click(), true)`, "step 4 Continue");
  await w(`(d.getElementById("student2Id").value = "MARY-LEARNER-01", d.getElementById("complete04").click(), true)`, "step 4 student ID");
  await until(consoleSession, wizard(`!d.getElementById("complete05").disabled && d.getElementById("complete05").offsetParent !== null`), "step 5's Course I Complete button");
  check(true, "wizard steps 0 to 4 answered; step 5 shown");

  // Course I runs: the waiting SCO now offers to run its checks
  await until(harness, bar(`!!${buttonByText("r", "Run this SCO's checks")}`), "the bar's Run button after the session arrived");
  await evaluate(harness, bar(`(${buttonByText("r", "Run this SCO's checks")}.click(), true)`), true);

  /** Plays one course to its last SCO (ADL's ad-hoc API page), answering dialogs as they come. */
  async function playCourse(label: string, lastItem: string): Promise<void> {
    const deadline = Date.now() + 180000;
    for (;;) {
      if (Date.now() > deadline) throw new Error(`${label}: no progress for 3 minutes; state ${JSON.stringify(await evaluate(harness, "harness.state()").catch(() => null))}`);
      const action = actions.shift();
      if (action === "next") {
        if (!(await evaluate<boolean>(harness, `harness.next()`))) throw new Error(`${label}: a SCO asked for the next SCO after the last one`);
        continue;
      }
      if (action === "relaunch") { await evaluate(harness, `harness.relaunch()`); continue; }
      const st = await evaluate<{ item: string }>(harness, "harness.state()").catch(() => null);
      if (st?.item === lastItem && (await evaluate<boolean>(harness, sco(`d.readyState === "complete" && !!d.getElementById("Initialize")`)).catch(() => false))) {
        // ADL's ad-hoc page: the tester calls LMSInitialize, then LMSFinish
        await evaluate(harness, sco(`(d.getElementById("Initialize").click(), true)`), true);
        await until(harness, sco(`/LMSInitialize Successful/.test(d.forms.initForm ? d.forms.initForm.msgtxt.value : (d.getElementsByName("msgtxt")[0] || {}).value || "")`), `${label}: the ad-hoc page's LMSInitialize`, 10000)
          .catch(() => { failures.push(`${label}: the ad-hoc page's LMSInitialize did not succeed`); });
        await evaluate(harness, sco(`(Array.from(d.querySelectorAll("input[type=button]")).find(function (b) { return b.value.trim() === "Call LMSFinish()"; }).click(), true)`), true);
        await until(harness, `harness.state().adapter === "finished"`, `${label}: the ad-hoc page's LMSFinish`, 10000);
        return;
      }
      await sleep(150);
    }
  }

  await playCourse("Course I", items1[items1.length - 1]!.id);
  check(true, "Course I played to its last SCO");
  await evaluate(consoleSession, wizard(`(d.getElementById("complete05").click(), true)`));

  const items2 = await evaluate<{ id: string }[]>(harness, `harness.start("c2")`);
  check(items2.length === 3, `Course II's manifest gives 3 launchable items (${items2.map((i) => i.id).join(", ")})`);
  await playCourse("Course II", items2[items2.length - 1]!.id);
  check(true, "Course II played to its last SCO");
  await evaluate(harness, `harness.leave()`);
  await until(consoleSession, wizard(`!d.getElementById("complete06").disabled`), "step 6's Course II Complete button");
  await evaluate(consoleSession, wizard(`(d.getElementById("complete06").click(), true)`));
  await sleep(1000);

  // ---------------------------------------------------------------- the verdict, as shown and as filed
  storageDump = await evaluate<Record<string, string | null>>(consoleSession,
    `(function () { var o = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; })()`);
  const shown = await evaluate<string>(consoleSession, `document.getElementById("log").innerText`);
  const store = { getItem: (k: string) => storageDump[k] ?? null, setItem() {}, removeItem() {} };
  const log = readLog(store);
  const items = screenItems(readWizardLines(store), log.lines, log.lost);
  const entries = items.flatMap((i) => (i.kind === "entry" ? [i] : []));
  const plain = (s: string) => s.replace(/<[^>]+>/g, "");
  const verdicts = Object.values(VERDICTS).map(([, t]) => plain(t));
  const verdictShown = verdicts.filter((v) => shown.includes(v));
  const fileText = logFileText(log.lines);
  const verdictFiled = verdicts.filter((v) => plain(fileText).includes(v));
  // every warning (1), failed (3) and terminate (4) line the SCOs and the applet wrote, shown or filed: the
  // original sent 1 and 3 to its file only, so the screen alone would hide them
  const failed = readLines(log.lines)
    .filter((l) => l[0] === "1" || l[0] === "3" || l[0] === "4")
    .map((l) => `[${l[0]}] ${plain(l.slice(1)).replace(/&quot;/g, "\"").replace(/&amp;/g, "&").trim()}`);

  mkdirSync(out, { recursive: true });
  const tag = clean ? "clean" : faults.join("+");
  writeFileSync(join(out, `lms-e2e-${tag}.json`), JSON.stringify({ faults, verdictShown, verdictFiled, failed, dialogs, consoleErrors, missing, calls: await evaluate(harness, "harness.lms.calls.length") }, null, 1));
  writeFileSync(join(out, `lms-e2e-${tag}-log.txt`), shown);
  writeFileSync(join(out, `lms-e2e-${tag}-results.htm`), fileText);

  console.log(`\nverdict shown: ${verdictShown.join(" | ") || "(none)"}`);
  console.log(`verdict in the results file: ${verdictFiled.join(" | ") || "(none)"}`);
  console.log(`failed, warning and terminate lines: ${failed.length}`);
  for (const f of failed) console.log(`    ${f}`);
  console.log(`dialogs: ${dialogs.length} (${dialogs.filter((d) => !d.listed).length} not on the list)`);
  for (const d of dialogs.filter((x) => !x.listed)) console.log(`    unlisted ${d.type} on ${d.page}: ${JSON.stringify(d.message)} -> ${d.accepted ? "OK" : "Cancel"}`);

  const banners = (shown.match(/Testing SCO \d\d/g) ?? []).join(",");
  const expectedBanners = [...items1.map((_, i) => i), ...items2.map((_, i) => i)].map((i) => `Testing SCO ${String(i + 1).padStart(2, "0")}`).join(",");
  check(banners === expectedBanners, `every SCO of both courses ran, in order (${banners})`);
  check(verdictShown.length === 1, `exactly one verdict on screen (${verdictShown.length})`);
  const verdictEntry = entries.find((e) => verdicts.includes(plain(e.text)));
  check(verdictEntry?.source === "sco" && !verdictEntry.lost, "the verdict came through the applet's log, as the original's did, and was shown");
  // the original's reader sent types 4, 5 and 6 to the screen only: its results file never held the verdict
  check(verdictFiled.length === 0 && fileText.includes("LMSInitialize"), "the results file holds the detail and, as in the original, no verdict");
  // the browser asks for /favicon.ico by itself; every other request must be a file of the run
  const runMissing = missing.filter((m) => m !== "/favicon.ico");
  check(runMissing.length === 0, `every file the run asked for exists (${runMissing.join(", ") || "none missing"})`);
  const verdict = verdictOf(verdictShown);
  const ex = faults.length === 1 ? (EXPECT as Partial<Record<Fault, (typeof EXPECT)[Fault]>>)[faults[0] as Fault] : undefined;
  if (faults.length === 1) check(ex !== undefined, `${faults[0]}: an expectation is recorded in EXPECT`);
  if (ex) {
    const own = failed.filter((l) => l !== "[4] The LMS is Non-conformant");
    check(verdict === ex.verdict, `${faults[0]}: the verdict is ${ex.verdict} (${verdict}; ${ex.why})`);
    for (const re of ex.lines) check(own.some((l) => re.test(l)), `${faults[0]}: a line matches ${re}`);
    const stray = own.filter((l) => !ex.lines.some((re) => re.test(l)));
    check(stray.length === 0, `${faults[0]}: no other warning or failure (${stray.slice(0, 5).join(" | ") || "none"})`);
    if (ex.onlyOptional) {
      // every element a line names is one the book marks "LMS Mandatory: No"
      const named = own.flatMap((l) => [...l.matchAll(/\((cmi\.[^,)\s]+)/g)].map((m) => m[1]!));
      const mandatory = [...new Set(named.filter((n) => !OPTIONAL_ELEMENT.test(n)))];
      check(named.length > 0 && mandatory.length === 0, `${faults[0]}: every element named is optional (${named.length} named; mandatory: ${mandatory.join(", ") || "none"})`);
    }
  }
  if (clean) {
    check(verdict === "RTE3", `a clean stand-in LMS is conformant with all optional elements (${verdict})`);
    check(failed.length === 0, "no failed, warning or terminate line");
    check(dialogs.every((d) => d.listed), "every dialog was on the list");
    check(consoleErrors.length === 0, `no uncaught script errors (${consoleErrors.length})`);
  }
  for (const e of consoleErrors) console.log(`    script error: ${e}`);
} catch (e) {
  failures.push(e instanceof Error ? e.message : String(e));
  console.log(`  FAIL ${failures[failures.length - 1]}`);
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
}
console.log(failures.length ? `\nFAILED: ${failures.length} check(s)` : "\nALL CHECKS PASSED");
process.exit(failures.length ? 1 : 0);
