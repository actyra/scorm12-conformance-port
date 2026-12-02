/**
 * The port of the LMS test's session and applet logic (src/lms/session.ts) against the original
 * LMSRTEApplet in testsuite.jar: every scenario of oracle/lms/session-scenarios.json, replayed on the port,
 * gives the original's return value or exception at every step and the original's log lines
 * (oracle/lms/session-golden.json: `npm run oracle:lms-session`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  APPLET_METHOD_NAMES, LMSRTEApplet, LMSRTESession, MemorySessionStore, deserializeSession, serializeSession, type AppletRuntime,
} from "../src/lms/session.ts";
import { JavaException, setJavaProfile } from "../src/java/runtime.ts";
import { APPLET_METHODS } from "../oracle/lms/applet-calls.ts";
import type { Scenario } from "../oracle/lms/session-scenarios.ts";

setJavaProfile("8");

const here = new URL("../oracle/lms/", import.meta.url);
const scenarios = JSON.parse(readFileSync(new URL("session-scenarios.json", here), "utf8")) as Scenario[];
const golden = JSON.parse(readFileSync(new URL("session-golden.json", here), "utf8")) as {
  methods: Record<string, { params: string[]; returns: string }>;
  scenarios: { id: string; results: unknown[]; log: string[] }[];
};

/** BufferedReader.readLine over what PrintWriter.println sent: lines end at \n, \r or \r\n */
function readLines(sent: string[]): string[] {
  const all = sent.map((l) => l + "\r\n").join("");
  const out = all.split(/\r\n|\r|\n/);
  out.pop();
  return out;
}

test("the port has exactly the original applet's public methods", () => {
  assert.deepEqual([...APPLET_METHOD_NAMES], Object.keys(golden.methods).sort());
});

test("the applet-call inventory's method table is the original's signatures", () => {
  const javaType = (t: string) => (t === "String" ? "String" : t);
  for (const [name, sig] of Object.entries(golden.methods)) {
    const mine = APPLET_METHODS.get(name);
    assert.ok(mine, `${name} is in APPLET_METHODS`);
    assert.deepEqual({ params: mine.params.map(javaType), returns: javaType(mine.returns) }, sig, name);
  }
  // and nothing more: a call to any other name (setAPIConformant) is to a method the applet does not have
  assert.deepEqual([...APPLET_METHODS.keys()].filter((n) => !(n in golden.methods)), []);
  assert.ok(!("setAPIConformant" in golden.methods));
});

test("every scenario: each call's result or exception, and the log lines, equal the original's", () => {
  assert.equal(scenarios.length, golden.scenarios.length);
  // one Java runtime for the whole run, as in the oracle: the static sessionInitialized carries across scenarios
  const runtime: AppletRuntime = { sessionInitialized: false };
  const store = new MemorySessionStore();
  let steps = 0;
  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i]!;
    const g = golden.scenarios[i]!;
    assert.equal(sc.id, g.id);
    const sent: string[] = [];
    const applet = new LMSRTEApplet(store, runtime, { println: (l) => sent.push(l) });
    const results: unknown[] = [];
    for (const st of sc.steps) {
      const f = (applet as unknown as Record<string, (...a: unknown[]) => unknown>)[st.call];
      assert.equal(typeof f, "function", `${sc.id}: the port has ${st.call}`);
      try {
        const v = f!.apply(applet, st.args);
        results.push(v === undefined ? null : v);
      } catch (e) {
        if (!(e instanceof JavaException)) throw e;
        results.push({ threw: e.javaClass });
      }
      steps++;
    }
    assert.deepEqual(results, g.results, sc.id);
    assert.deepEqual(readLines(sent), g.log, `${sc.id}: log`);
  }
  assert.equal(steps, scenarios.reduce((n, sc) => n + sc.steps.length, 0));
  assert.ok(steps > 7000, `${steps} steps replayed`);
});

test("the verdict scenarios reach every verdict the original has", () => {
  const firsts = new Set(golden.scenarios.filter((s) => s.id.startsWith("verdict")).map((s) => s.log[0]));
  assert.deepEqual([...firsts].sort(), [
    "4Error - Unable to determine conformance status.",
    "4The LMS is <strong>Non-conformant</strong>",
    "5The LMS is <strong>SCORM Version 1.2 Run-Time Environment Conformant - Minimum (LMS-RTE1)</strong>",
    "5The LMS is <strong>SCORM Version 1.2 Run-Time Environment Conformant - Minimum with All Optional Data Model Elements (LMS-RTE3)</strong>",
    "5The LMS is <strong>SCORM Version 1.2 Run-Time Environment Conformant - Minimum with Some Optional Data Model Elements (LMS-RTE2)</strong>",
  ]);
});

test("a stored session that is missing, damaged or of the wrong shape is read as none, and the applet carries on with the defaults", () => {
  const good = serializeSession(new LMSRTESession());
  assert.ok(deserializeSession(good));
  const bad = [
    "", "{", "null", "[]", JSON.stringify({ format: "other", session: {} }),
    good.replace('"apiConformant":true', '"apiConformant":"true"'),
    good.replace('"courseOneCurrentSCOIndex":-1', '"courseOneCurrentSCOIndex":1.5'),
    good.replace('"scoLaunchCount":0', '"scoLaunchCount":"0"'),
    good.replace('"studentName":"Student, Joe"', '"studentName":7'),
    JSON.stringify({ format: "scorm12-lms-rte-session/1", session: { ...JSON.parse(good).session, students: [] } }),
  ];
  for (const b of bad) assert.equal(deserializeSession(b), null, b.slice(0, 80));
  const store = new MemorySessionStore();
  store.text = bad[5]!;
  const applet = new LMSRTEApplet(store, { sessionInitialized: false }, null);
  assert.equal(applet.getApiConformant(), true);
  assert.equal(applet.readFailures, 1);
  // a set writes the whole session back: the damaged one is replaced by the defaults plus the change
  applet.setLaunchConformant(true);
  assert.deepEqual(JSON.parse(store.text!).session.apiConformant, true);
  assert.deepEqual(JSON.parse(store.text!).session.launchConformant, true);
});

test("with no log connection a message is reported to the console, not thrown", () => {
  const applet = new LMSRTEApplet(new MemorySessionStore(), { sessionInitialized: false }, null);
  applet.writeLogEntry("3", "x");
  assert.deepEqual(applet.console, ["Unable to log message> 3: x", "null"]);
});
