/**
 * The stand-in for the LMS test applet (src/lms/standin.ts): the original's methods and signatures, the
 * original's behaviour through it wherever the session is there to read, and the port's own rule where it is
 * not (a page never stores defaults over a missing or damaged session), the stored log, and the session file.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LOG_KEY, LOG_LOST_KEY, REFUSAL_MESSAGES, SESSION_KEY, SIGNATURES, StandInRefusal, UnknownConversion, createStandIn,
  exportSessionFile, importSessionFile, readLog, sessionState, type StorageLike,
} from "../src/lms/standin.ts";
import { JavaException, setJavaProfile } from "../src/java/runtime.ts";
import type { Scenario } from "../oracle/lms/session-scenarios.ts";

setJavaProfile("8");

const here = new URL("../oracle/lms/", import.meta.url);
const scenarios = JSON.parse(readFileSync(new URL("session-scenarios.json", here), "utf8")) as Scenario[];
const golden = JSON.parse(readFileSync(new URL("session-golden.json", here), "utf8")) as {
  methods: Record<string, { params: string[]; returns: string }>;
  scenarios: { id: string; results: unknown[]; log: string[] }[];
};

/** localStorage as a test sees it: a map, with an optional quota in UTF-16 code units, as browsers count it */
class TestStorage implements StorageLike {
  readonly map = new Map<string, string>();
  quota = Infinity;
  writes = 0;
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  /** the stored size in UTF-16 code units, keys included */
  size(except?: string): number {
    let size = 0;
    for (const [key, val] of this.map) if (key !== except) size += key.length + val.length;
    return size;
  }
  setItem(k: string, v: string): void {
    if (this.size(k) + k.length + v.length > this.quota) {
      const e = new Error("quota");
      e.name = "QuotaExceededError";
      throw e;
    }
    this.map.set(k, v);
    this.writes++;
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  snapshot(): string {
    return JSON.stringify([...this.map].sort());
  }
}

function readLines(sent: string[]): string[] {
  const out = sent.map((l) => l + "\r\n").join("").split(/\r\n|\r|\n/);
  out.pop();
  return out;
}

test("the stand-in has exactly the original applet's methods, with its signatures", () => {
  assert.deepEqual(Object.keys(SIGNATURES).sort(), Object.keys(golden.methods).sort());
  for (const [n, sig] of Object.entries(golden.methods)) assert.deepEqual(SIGNATURES[n], sig, n);
  const { applet } = createStandIn(new TestStorage());
  assert.deepEqual(Object.keys(applet).sort(), Object.keys(golden.methods).sort());
  assert.ok(Object.isFrozen(applet));
  // the suite's nine calls to setAPIConformant fail in the page, as they did through the plug-in
  assert.throws(() => (applet as Record<string, () => void>).setAPIConformant!(), TypeError);
});

/** the two scenarios that read a session that is not there: the stand-in refuses where the original stored defaults */
const NO_SESSION = new Set(["session not started", "every call re-reads the session"]);

test("through the stand-in, every scenario with a session gives the original's results and log", () => {
  const storage = new TestStorage();
  const runtime = { sessionInitialized: false };
  let compared = 0;
  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i]!;
    if (NO_SESSION.has(sc.id)) continue;
    const { applet } = createStandIn(storage, runtime);
    const logBefore = readLog(storage).lines.length;
    const results: unknown[] = [];
    for (const st of sc.steps) {
      try {
        const v = applet[st.call]!(...st.args);
        results.push(v === undefined ? null : v);
      } catch (e) {
        if (!(e instanceof JavaException)) throw e;
        results.push({ threw: e.javaClass });
      }
    }
    assert.deepEqual(results, golden.scenarios[i]!.results, sc.id);
    // deleteSession clears the stored log (a new test starts a new log): compare what this scenario left
    const lines = readLog(storage).lines;
    const sent = sc.steps[0]!.call === "deleteSession" ? lines : lines.slice(logBefore);
    assert.deepEqual(readLines(sent), golden.scenarios[i]!.log, `${sc.id}: log`);
    compared++;
  }
  assert.equal(compared, scenarios.length - NO_SESSION.size);
});

test("with no session, a page reads the defaults as the original did but the first write is refused and nothing is stored", () => {
  for (const id of NO_SESSION) {
    const i = scenarios.findIndex((s) => s.id === id);
    const sc = scenarios[i]!;
    const storage = new TestStorage();
    const { applet, store } = createStandIn(storage, { sessionInitialized: false });
    let refusedAt = -1;
    for (let k = 0; k < sc.steps.length; k++) {
      const st = sc.steps[k]!;
      const before = storage.snapshot();
      try {
        const v = applet[st.call]!(...st.args);
        // until the refusal, every result is the original's
        if (refusedAt === -1) assert.deepEqual(v === undefined ? null : v, golden.scenarios[i]!.results[k], `${id} step ${k} ${st.call}`);
      } catch (e) {
        if (e instanceof StandInRefusal) {
          if (refusedAt === -1) refusedAt = k;
          assert.equal(storage.snapshot(), before, `${id}: a refused ${st.call} changed storage`);
          assert.equal(e.message, REFUSAL_MESSAGES.missing);
          continue;
        }
        if (!(e instanceof JavaException)) throw e;
      }
    }
    assert.ok(refusedAt > 0, `${id}: a write was refused`);
    assert.ok(st0IsWrite(sc.steps[refusedAt]!.call), `${id}: refused at ${sc.steps[refusedAt]!.call}`);
    assert.equal(store.refusing, "missing");
    assert.equal(storage.getItem(SESSION_KEY), null, `${id}: no session was stored`);
  }
});
function st0IsWrite(call: string): boolean {
  return call.startsWith("set");
}

test("a damaged session is never overwritten, and starting a test again replaces it", () => {
  const storage = new TestStorage();
  storage.map.set(SESSION_KEY, '{"format":"scorm12-lms-rte-session/1","session":{"apiConformant":"yes"}}');
  assert.equal(sessionState(storage), "damaged");
  const { applet, store } = createStandIn(storage);
  const before = storage.snapshot();
  assert.equal(applet.getApiConformant!(), true);
  assert.equal(store.refusing, "damaged");
  assert.throws(() => applet.setApiConformant!(false), (e: unknown) => e instanceof StandInRefusal && e.message === REFUSAL_MESSAGES.damaged);
  // with no current SCO the original writes nothing, so there is nothing to refuse
  assert.doesNotThrow(() => applet.setCurrentSCOStatus!("completed"));
  assert.equal(storage.snapshot(), before);
  applet.deleteSession!();
  applet.initializeSession!();
  assert.equal(sessionState(storage), "present");
  applet.setApiConformant!(false);
  assert.equal(applet.getApiConformant!(), false);
});

test("a session the storage will not hold is refused, not lost", () => {
  const storage = new TestStorage();
  storage.quota = 50;
  const { applet } = createStandIn(storage);
  applet.deleteSession!();
  assert.throws(() => applet.initializeSession!(), (e: unknown) => e instanceof StandInRefusal && /QuotaExceededError/.test(e.message));
  assert.equal(storage.getItem(SESSION_KEY), null);
});

test("log lines the storage will not hold are counted", () => {
  const storage = new TestStorage();
  const { applet } = createStandIn(storage);
  applet.deleteSession!();
  applet.initializeSession!();
  storage.quota = storage.size() + 160;
  for (let i = 0; i < 20; i++) applet.writeLogEntry!("2", `check ${i} passed`);
  const log = readLog(storage);
  assert.ok(log.lines.length > 0 && log.lines.length < 20, `${log.lines.length} stored`);
  assert.equal(log.lines.length + log.lost, 20);
});

test("arguments: the conversions the suite's pages need, and a refusal naming any other", () => {
  const storage = new TestStorage();
  const { applet, assumed } = createStandIn(storage);
  applet.deleteSession!();
  applet.initializeSession!();
  // what an LMS returned from LMSGetValue, of any type, reaches the type check (ASSUMPTION for non-strings).
  // cmi.core.score.raw tells the rules apart: "" (null) is judged "true", the string "undefined" "false".
  assert.equal(applet.verifyElementType!("cmi.core.score.raw", "85"), "true");
  assert.equal(applet.verifyElementType!("cmi.core.score.raw", "undefined"), "false");
  assert.equal(applet.verifyElementType!("cmi.core.score.raw", ""), "true");
  assert.deepEqual(assumed, [], "strings need no assumption");
  assert.equal(applet.verifyElementType!("cmi.core.score.raw", 85), "true");
  assert.equal(applet.verifyElementType!("cmi.core.score.raw", null), "true");
  assert.equal(applet.verifyElementType!("cmi.core.score.raw", undefined), "true");
  assert.deepEqual(assumed, [
    'verifyElementType(the string "cmi.core.score.raw", number 85): argument 2 taken as "85"',
    'verifyElementType(the string "cmi.core.score.raw", null): argument 2 taken as null',
    'verifyElementType(the string "cmi.core.score.raw", undefined undefined): argument 2 taken as null',
  ]);
  // the pages pass log types as number constants (_FAILED = 3): taken as "3", so the "ERROR: " prefix is added
  applet.writeLogEntry!(3, "a check failed");
  applet.writeLogEntry!(0, "info");
  applet.writeSummaryLogInfo!(1, "careful");
  assert.deepEqual(readLog(storage).lines.slice(-3), ["3ERROR: a check failed", "0info", "1WARNING: careful"]);
  assert.equal(assumed.length, 3, "the pages' own number log types are not listed as assumptions");
  // a form field's value is a string, as setStudentId's parameter is
  applet.setStudentId!(0, "learner-1");
  assert.equal(applet.getStudentId!(0), "learner-1");
  // no page passes these; each is refused, naming the method and the value
  const refused: [string, unknown[]][] = [
    ["setCurrentSCO", ["1", 3]], ["setCurrentSCO", [1, 2.5]], ["setApiConformant", ["false"]], ["setApiConformant", [0]],
    ["getStudentId", [undefined]], ["setCurrentSCOLaunchCount", [2 ** 31]], ["setStudentId", [0, {}]],
  ];
  for (const [m, args] of refused) {
    assert.throws(() => applet[m]!(...args), (e: unknown) => e instanceof UnknownConversion && e.message.startsWith(`lmsRTEApplet.${m}:`), `${m}(${String(args)})`);
  }
  assert.throws(() => applet.setApiConformant!(), /takes 1 arguments; the page passed 0/);
  assert.equal(applet.getApiConformant!(), true, "no refused call changed the session");
});

test("the session file: saved and loaded whole, and a damaged one changes nothing", () => {
  const a = new TestStorage();
  const one = createStandIn(a).applet;
  one.deleteSession!();
  one.initializeSession!();
  one.setCurrentSCO!(1, 2);
  one.setCurrentSCOStatus!("completed");
  one.writeLogEntry!("3", "a check failed");
  const file = exportSessionFile(a, "2026-12-01T00:00:00Z");

  const b = new TestStorage();
  assert.equal(importSessionFile(b, file), null);
  assert.equal(b.getItem(SESSION_KEY), a.getItem(SESSION_KEY));
  assert.deepEqual(readLog(b), readLog(a));
  assert.equal(createStandIn(b).applet.getCourseOneStatus!(), "incomplete");

  const damaged = [
    "", "{}", file.replace('"format": "scorm12-lms-rte-session-file/1"', '"format": "x"'),
    file.replace(/"session": "[^\n]*",\n/, '"session": "{}",\n'), file.replace('"logLost": 0', '"logLost": -1'),
    file.replace('"log": [', '"log": [3, '),
  ];
  for (const d of damaged) {
    const c = new TestStorage();
    c.map.set(SESSION_KEY, "keep");
    const before = c.snapshot();
    assert.notEqual(importSessionFile(c, d), null, d.slice(0, 60));
    assert.equal(c.snapshot(), before);
  }
  // a file the storage cannot hold leaves storage as it was: here the session fits and its log does not, so the
  // session already written must be taken back out
  for (let i = 0; i < 40; i++) one.writeLogEntry!("2", `check ${i} passed`);
  const bigLog = exportSessionFile(a, "2026-12-01T00:00:00Z");
  const full = new TestStorage();
  full.map.set(LOG_KEY, "[]");
  full.quota = full.size() + SESSION_KEY.length + a.getItem(SESSION_KEY)!.length + 20;
  const before = full.snapshot();
  assert.match(importSessionFile(full, bigLog)!, /would not store/);
  assert.equal(full.snapshot(), before);
  assert.equal(full.getItem(SESSION_KEY), null);
  assert.ok(full.writes > 0, "the session was written before the log failed, so the rollback was exercised");
});
