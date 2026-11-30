/**
 * Differential test: every call of every scenario must match what the ORIGINAL testsuite.jar
 * SCORTEDriver returned, threw, logged (type + exact text) and left as the current error code.
 * Golden data: oracle/sco-golden.json, produced by oracle/sco-oracle.js under jjs (Java 8).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replayScenario, type ScenarioRecord } from "./replay.ts";
import type { Scenario } from "../oracle/scenarios.ts";

const root = new URL("../oracle/", import.meta.url);
const scenarios = JSON.parse(readFileSync(new URL("sco-scenarios.json", root), "utf8")) as Scenario[];
const golden = JSON.parse(readFileSync(new URL("sco-golden.json", root), "utf8")) as { jvm: string; scenarios: ScenarioRecord[] };

test("golden file covers every scenario", () => {
  assert.equal(golden.scenarios.length, scenarios.length);
  scenarios.forEach((s, i) => assert.equal(golden.scenarios[i].name, s.name));
});

for (let i = 0; i < scenarios.length; i++) {
  const sc = scenarios[i];
  test(`oracle parity: ${sc.name}`, () => {
    const mine = replayScenario(sc, "8");
    const ref = golden.scenarios[i];
    for (let c = 0; c < sc.calls.length; c++) {
      const where = `${sc.name} call #${c} ${JSON.stringify(sc.calls[c])}`;
      assert.deepEqual(mine.results[c], ref.results[c], where);
    }
  });
}
