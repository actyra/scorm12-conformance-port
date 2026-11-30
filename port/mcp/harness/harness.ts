/**
 * In-browser SCO RTE harness. Runs in the top window of /s/<session>/ and plays the role of the
 * original SCORTEInstructions.htm page plus its applet:
 *   - window.API is the ported SCORTEDriver (synchronous, as SCORM 1.2 requires),
 *   - startTest() launches the SCO into the #sco frame through host.launchSCO,
 *   - every API call is recorded (arguments, return, exception, error code, log lines) and
 *     streamed to the MCP server in sequence order, tagged with this page load's run id,
 *   - End SCO unloads the SCO frame, as the original's Complete Test (endTest: scoWin.close())
 *     does, so courses that call LMSFinish from unload/pagehide handlers can finish.
 * Java exceptions are rethrown to the SCO, as the original applet surfaced them to the page.
 */
import { SCORTEDriver, type ScoTestConfig } from "../../src/sco-rte/driver.ts";
import type { LogEntry } from "../../src/sco-rte/log.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";

// The original suite runs on a Java 8 plug-in (the only JRE that still runs its applet), and every
// oracle record (jjs golden and live Edge IE-mode run) was taken under Java 8 number parsing.
// Without this the port's default "1.4" profile rejects values like "+3" and "0x10p0".
setJavaProfile("8");

interface HarnessConfig {
  sessionId: string;
  eventsUrl: string;
  launchUrl: string;
  timeoutSeconds: string;
  learner: string[];
}

type Arg = string | null | { undefined: true } | { nonString: string };

interface CallEvent {
  kind: "call";
  method: string;
  args: Arg[];
  returned: string | null;
  threw: string | null;
  errorCode: string;
  log: LogEntry[];
  verdict?: string | null;
}
type HarnessEvent =
  | CallEvent
  | { kind: "log"; type: string; message: string }
  | { kind: "launch"; url: string }
  | { kind: "terminate"; code: string }
  | { kind: "sco-ended" };

const cfgEl = document.getElementById("harness-config");
if (!cfgEl || !cfgEl.textContent) throw new Error("harness config missing");
const cfg = JSON.parse(cfgEl.textContent) as HarnessConfig;
const frame = document.getElementById("sco") as HTMLIFrameElement;
const statusEl = document.getElementById("status") as HTMLElement;
const endButton = document.getElementById("end-sco") as HTMLButtonElement;
const runId = crypto.randomUUID();

let seq = 0;
let calls = 0;
let initialized = false;
let finished = false;
let scoEnded = false;
let lastVerdict: string | null = null;
let sending = false;
let stopped: string | null = null;
const pending: (HarnessEvent & { seq: number })[] = [];
let current: CallEvent | null = null;

function updateStatus(): void {
  const parts = [`session ${cfg.sessionId.slice(0, 8)}`, `${calls} API calls`];
  parts.push(initialized ? "initialized" : "not initialized");
  if (finished) parts.push("LMSFinish called");
  if (lastVerdict) parts.push(`verdict: ${lastVerdict}`);
  if (scoEnded) parts.push("SCO ended");
  if (stopped) parts.push(stopped);
  statusEl.textContent = parts.join(" · ");
}

function body(events: unknown[]): string {
  return JSON.stringify({ runId, events });
}

async function flush(): Promise<void> {
  while (pending.length > 0 && !stopped) {
    const batch = pending.slice(0, 500);
    try {
      const res = await fetch(cfg.eventsUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body(batch),
      });
      if (res.status === 410) {
        stopped = "session closed by the server; later calls are not recorded";
        updateStatus();
        break;
      }
      if (res.status === 409) {
        stopped = "REFUSED: this session already has a run; start a new session";
        updateStatus();
        break;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      pending.splice(0, batch.length);
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  sending = false;
}

function emit(e: HarnessEvent): void {
  pending.push({ ...e, seq: seq++ });
  if (!sending) {
    sending = true;
    setTimeout(() => void flush(), 0);
  }
}

addEventListener("pagehide", () => {
  if (pending.length > 0 && !stopped) {
    navigator.sendBeacon(cfg.eventsUrl, new Blob([body(pending.splice(0))], { type: "application/json" }));
  }
});

const driver = new SCORTEDriver({
  log: (entry) => {
    if (current) current.log.push({ type: entry.type, message: entry.message });
    else emit({ kind: "log", type: entry.type, message: entry.message });
  },
  launchSCO: (url) => {
    emit({ kind: "launch", url });
    frame.src = url;
  },
  terminateTest: (code) => emit({ kind: "terminate", code }),
});

function describeArg(a: unknown): Arg {
  if (a === undefined) return { undefined: true };
  if (a === null || typeof a === "string") return a;
  return { nonString: String(a) };
}

function javaClassOf(e: unknown): string {
  if (e && typeof e === "object" && "javaClass" in e) return String((e as { javaClass: unknown }).javaClass);
  if (e instanceof Error) return e.name;
  return String(e);
}

function wrap(method: string, fn: (...a: unknown[]) => string): (...a: unknown[]) => string {
  return (...args: unknown[]): string => {
    const rec: CallEvent = { kind: "call", method, args: args.map(describeArg), returned: null, threw: null, errorCode: "", log: [] };
    const outer = current;
    current = rec;
    try {
      const r = fn.apply(driver, args);
      rec.returned = r;
      return r;
    } catch (e) {
      rec.threw = javaClassOf(e);
      throw e;
    } finally {
      rec.errorCode = driver.peekErrorCode();
      current = outer;
      calls++;
      if (method === "LMSInitialize" && rec.returned === "true") initialized = true;
      if (method === "LMSFinish" && rec.returned === "true") {
        finished = true;
        lastVerdict = driver.verdict;
        rec.verdict = driver.verdict;
      }
      emit(rec);
      updateStatus();
    }
  };
}

const api = {
  LMSInitialize: wrap("LMSInitialize", driver.LMSInitialize as (...a: unknown[]) => string),
  LMSFinish: wrap("LMSFinish", driver.LMSFinish as (...a: unknown[]) => string),
  LMSGetValue: wrap("LMSGetValue", driver.LMSGetValue as (...a: unknown[]) => string),
  LMSSetValue: wrap("LMSSetValue", driver.LMSSetValue as (...a: unknown[]) => string),
  LMSCommit: wrap("LMSCommit", driver.LMSCommit as (...a: unknown[]) => string),
  LMSGetLastError: wrap("LMSGetLastError", driver.LMSGetLastError as (...a: unknown[]) => string),
  LMSGetErrorString: wrap("LMSGetErrorString", driver.LMSGetErrorString as (...a: unknown[]) => string),
  LMSGetDiagnostic: wrap("LMSGetDiagnostic", driver.LMSGetDiagnostic as (...a: unknown[]) => string),
};
(window as unknown as { API: typeof api }).API = api;

/**
 * The original's Complete Test: close the SCO window and keep the API alive, so the course's
 * unload/pagehide handlers (where many authoring tools call LMSFinish) still reach window.API.
 * Navigating the frame to about:blank fires those handlers when the navigation commits; this page
 * stays loaded, so the calls they make are recorded and streamed like any other.
 */
function endSco(): void {
  if (scoEnded) return;
  scoEnded = true;
  endButton.disabled = true;
  emit({ kind: "sco-ended" });
  frame.src = "about:blank";
  updateStatus();
}
endButton.addEventListener("click", endSco);

/** Handle for browser-automation agents: scormHarness.endSco(), scormHarness.state(). */
(window as unknown as { scormHarness: unknown }).scormHarness = {
  endSco,
  state: () => ({ calls, initialized, finished, scoEnded, verdict: lastVerdict, unsent: pending.length, stopped }),
};

const v = cfg.learner;
const learner: ScoTestConfig = {
  studentId: v[0], studentName: v[1], credit: v[2], lessonMode: v[3], launchData: v[4],
  commentsFromLms: v[5], masteryScore: v[6], maxTimeAllowed: v[7], timeLimitAction: v[8],
};
updateStatus();
driver.startTest(cfg.launchUrl, cfg.timeoutSeconds, learner);
