/**
 * The MCP engine (mcp/engine.ts) must reproduce the original jar's golden records exactly:
 * every scenario in oracle/sco-golden.json, call by call (return, exception, log, error code).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runApiScript, checkValue, explainError, validateScript, resolveLearner, InputError, type Learner } from "../mcp/engine.ts";
import type { Scenario } from "../oracle/scenarios.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scenarios: Scenario[] = JSON.parse(readFileSync(join(root, "oracle", "sco-scenarios.json"), "utf8"));
const golden: { scenarios: { name: string; results: { ret: string | null; thr: string | null; log: [string, string][]; err: string }[] }[] } =
  JSON.parse(readFileSync(join(root, "oracle", "sco-golden.json"), "utf8"));

function learnerFrom(v: string[]): Learner {
  return {
    student_id: v[0], student_name: v[1], credit: v[2], lesson_mode: v[3], launch_data: v[4],
    comments_from_lms: v[5], mastery_score: v[6], max_time_allowed: v[7], time_limit_action: v[8],
  };
}

test("engine reproduces all golden scenarios", () => {
  assert.equal(golden.scenarios.length, scenarios.length);
  for (const sc of scenarios) {
    const g = golden.scenarios.find((x) => x.name === sc.name);
    assert.ok(g, `golden has ${sc.name}`);
    const { records } = runApiScript(validateScript(sc.calls), learnerFrom(sc.config));
    assert.equal(records.length, g.results.length, sc.name);
    records.forEach((r, i) => {
      const want = g.results[i];
      const got = { ret: r.returned, thr: r.threw, log: r.log.map((l) => [l.type, l.message]), err: r.errorCode };
      assert.deepEqual(got, want, `${sc.name} call ${i} ${JSON.stringify(sc.calls[i])}`);
    });
  }
});

test("check_value: read-only element is refused with 403", () => {
  const r = checkValue("cmi.core.student_id", "x");
  assert.equal(r.accepted, false);
  assert.equal(r.setReturned, "false");
  assert.equal(r.errorCode, "403");
  assert.equal(r.error.description, "Element is read only");
});

test("check_value: a valid score is accepted and reads back", () => {
  const r = checkValue("cmi.core.score.raw", "85");
  assert.equal(r.accepted, true);
  assert.equal(r.readBack.returned, "85");
});

test("check_value: SCORM 2004 duration in session_time is a 405 and session_time is write-only", () => {
  const r = checkValue("cmi.core.session_time", "PT1M30S");
  assert.equal(r.accepted, false);
  assert.equal(r.errorCode, "405");
  const ok = checkValue("cmi.core.session_time", "00:01:30");
  assert.equal(ok.accepted, true);
  assert.equal(ok.readBack.errorCode, "404");
});

test("explain_error uses the suite's table", () => {
  assert.deepEqual(explainError("301"), {
    code: "301", known: true, description: "Not initialized", diagnostic: "The LMS is not initialized.",
  });
  assert.equal(explainError("999").known, false);
});

test("input validation rejects bad scripts and learner fields", () => {
  assert.throws(() => validateScript([["LMSDoThing"]]), InputError);
  assert.throws(() => validateScript([["LMSSetValue", "cmi.core.lesson_location", 5]]), InputError);
  assert.throws(() => validateScript("nope"), InputError);
  assert.throws(() => resolveLearner({ nickname: "x" }), InputError);
  assert.equal(resolveLearner({ student_id: "abc" }).student_name, "Student, Joe");
});
