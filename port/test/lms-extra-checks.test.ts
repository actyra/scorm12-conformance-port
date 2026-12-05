/**
 * The port's extra LMS checks (src/lms/extra-checks.ts) and their course (scripts/build-lms-extra.ts).
 *
 * The plan: three launches of one SCO, each judged from the course's own record and what the LMS returned;
 * every way a launch can be refused (no record but not a first launch, browse mode, another learner, a write,
 * commit or finish the LMS did not take, a new attempt on launch 3, a damaged record); a launch left before
 * LMSFinish is not held against the LMS; a value right but with an error code is a failure.
 * The course: three files, all the port's, the same bytes from the same sources, no mastery score, and the
 * port's Content Package test reports no warning, failure or termination for it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import {
  planLaunch, recordLaunch, finished, parseRecord, summarize, checkLine, READ_ELEMENTS, FIRST_WRITES, SECOND_WRITES, EXTRA_FORMAT, LAUNCHES,
  type ExtraRecord, type Readings, type Plan, type WriteResult,
} from "../src/lms/extra-checks.ts";
import { buildExtraCourse, extraCourseFiles } from "../scripts/build-lms-extra.ts";
import { readZip } from "../web/zip.ts";
import { runPifTest } from "../src/cp/manifest-test.ts";

const ID = "JOE-01";

function readings(over: Partial<Record<(typeof READ_ELEMENTS)[number], string | [string, string]>> = {}): Readings {
  const base: Record<string, string | [string, string]> = {
    "cmi.core.student_id": ID, "cmi.core.entry": "ab-initio", "cmi.core.lesson_status": "not attempted", "cmi.core.lesson_mode": "normal", "cmi.core.credit": "credit", ...over,
  };
  const r = {} as Readings;
  for (const e of READ_ELEMENTS) {
    const v = base[e]!;
    r[e] = Array.isArray(v) ? { value: v[0], error: v[1] } : { value: v, error: "0" };
  }
  return r;
}

const ok = (p: Plan): Extract<Plan, { kind: "launch" }> => {
  assert.equal(p.kind, "launch", JSON.stringify(p));
  return p as Extract<Plan, { kind: "launch" }>;
};

/** the launch as the page makes it, with every write, the commit and the finish answered as given */
function launch(record: ExtraRecord | null, r: Readings, answers: { set?: string; commit?: string; finish?: string } = {}): ExtraRecord {
  const p = ok(planLaunch(record, r));
  const writes: WriteResult[] = p.writes.map((w) => ({ ...w, returned: answers.set ?? "true", error: answers.set === undefined || answers.set === "true" ? "0" : "351" }));
  return finished(recordLaunch(record, r, p, writes, answers.commit ?? "true"), answers.finish ?? "true");
}

test("a conformant LMS: three launches, both checks pass, a fourth launch writes nothing", () => {
  const p1 = ok(planLaunch(null, readings()));
  assert.equal(p1.launch, 1);
  assert.deepEqual(p1.checks, []);
  assert.deepEqual(p1.writes, FIRST_WRITES);
  const r1 = launch(null, readings());
  assert.equal(r1.studentId, ID);
  const p2 = ok(planLaunch(r1, readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" })));
  assert.equal(p2.launch, 2);
  assert.deepEqual(p2.writes, SECOND_WRITES);
  assert.deepEqual(p2.checks.map((c) => [c.id, c.passed]), [["resume", true], ["status-incomplete-kept", true]]);
  const r2 = launch(r1, readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" }));
  const p3 = ok(planLaunch(r2, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "completed" })));
  assert.equal(p3.launch, 3);
  assert.deepEqual(p3.writes, []);
  assert.deepEqual(p3.checks.map((c) => [c.id, c.passed]), [["status-completed-kept", true]]);
  assert.equal(summarize(r2).complete, false);
  const r3 = launch(r2, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "completed" }));
  assert.equal(r3.launches.length, LAUNCHES);
  assert.deepEqual(summarize(r3), { checks: r3.launches.flatMap((l) => l.checks), complete: true, passed: true });
  assert.deepEqual(planLaunch(r3, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "completed" })), { kind: "done" });
});

test("an LMS that never gives resume fails the resume check and only it", () => {
  const r1 = launch(null, readings());
  const p2 = ok(planLaunch(r1, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "incomplete" })));
  assert.deepEqual(p2.checks.map((c) => [c.id, c.passed, c.got]), [["resume", false, ""], ["status-incomplete-kept", true, "incomplete"]]);
  assert.match(checkLine(p2.checks[0]!), /^FAILED: .*cmi\.core\.entry is "resume"\. The LMS gave ""\. SCORM 1\.2 Run-Time Environment 3\.4\.4, cmi\.core\.exit: /);
  const r2 = launch(r1, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "incomplete" }));
  const r3 = launch(r2, readings({ "cmi.core.lesson_status": "completed", "cmi.core.entry": "" }));
  assert.equal(summarize(r3).passed, false);
});

test("an LMS that forgets the status fails both status checks; one that returns a fixed status fails the third launch", () => {
  const r1 = launch(null, readings());
  const forgot = readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "not attempted" });
  assert.deepEqual(ok(planLaunch(r1, forgot)).checks.map((c) => c.passed), [true, false]);
  const r2 = launch(r1, forgot);
  assert.deepEqual(ok(planLaunch(r2, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "not attempted" }))).checks.map((c) => [c.passed, c.got]), [[false, "not attempted"]]);
  // an LMS that answers "incomplete" on every return launch passes launch 2 and is caught on launch 3
  const fixed = launch(r1, readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" }));
  assert.deepEqual(ok(planLaunch(fixed, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "incomplete" }))).checks.map((c) => c.passed), [false]);
});

test("the right value with an error code is a failure, shown with the code", () => {
  const r1 = launch(null, readings());
  const c = ok(planLaunch(r1, readings({ "cmi.core.entry": ["resume", "101"], "cmi.core.lesson_status": "incomplete" }))).checks[0]!;
  assert.equal(c.passed, false);
  assert.match(checkLine(c), /The LMS gave "resume" \(error 101\)\./);
});

test("no record in this browser: only a first launch is taken as launch 1", () => {
  for (const entry of ["resume", "", ["ab-initio", "101"]] as const) {
    const p = planLaunch(null, readings({ "cmi.core.entry": entry as string | [string, string] }));
    assert.equal(p.kind, "refuse", JSON.stringify(entry));
    assert.match((p as { reason: string }).reason, /no record of an earlier launch.*judge nothing and nothing was written/);
  }
});

test("browse mode on the first launch is refused; a lesson_mode the LMS does not support is not", () => {
  const p = planLaunch(null, readings({ "cmi.core.lesson_mode": "browse" }));
  assert.equal(p.kind, "refuse");
  assert.match((p as { reason: string }).reason, /browse mode.*"browsed".*a learner who has never taken this course, enrolled in normal mode/);
  assert.equal(ok(planLaunch(null, readings({ "cmi.core.lesson_mode": ["", "401"] }))).launch, 1);
});

test("another learner's record is not judged", () => {
  const r1 = launch(null, readings());
  const p = planLaunch(r1, readings({ "cmi.core.student_id": "MARY-01", "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" }));
  assert.equal(p.kind, "refuse");
  assert.match((p as { reason: string }).reason, /for the learner "JOE-01", but the LMS launched this course for "MARY-01"/);
});

test("a write, commit or finish the LMS did not take stops the checks", () => {
  const next = readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" });
  const cases: [Parameters<typeof launch>[2], RegExp][] = [
    [{ set: "false" }, /LMSSetValue\("cmi\.core\.lesson_status", "incomplete"\) returned "false" \(error 351\); LMSSetValue\("cmi\.core\.exit", "suspend"\) returned "false"/],
    [{ commit: "false" }, /LMSCommit\(""\) returned "false"/],
    [{ finish: "false" }, /LMSFinish\(""\) returned "false"/],
  ];
  for (const [answers, why] of cases) {
    const p = planLaunch(launch(null, readings(), answers), next);
    assert.equal(p.kind, "refuse", JSON.stringify(answers));
    assert.match((p as { reason: string }).reason, why);
  }
  // a launch left before LMSFinish was recorded counts as the learner navigating away, which 3.4.4 treats as a finish
  const unfinished = recordLaunch(null, readings(), ok(planLaunch(null, readings())), FIRST_WRITES.map((w) => ({ ...w, returned: "true", error: "0" })), "true");
  assert.equal(unfinished.launches[0]!.finish, null);
  assert.equal(ok(planLaunch(unfinished, next)).launch, 2);
});

test("a new attempt on launch 3 is not judged; on launch 2 it is the resume failure", () => {
  const r1 = launch(null, readings());
  const fresh = readings({ "cmi.core.entry": "ab-initio", "cmi.core.lesson_status": "not attempted" });
  assert.deepEqual(ok(planLaunch(r1, fresh)).checks.map((c) => [c.id, c.passed]), [["resume", false], ["status-incomplete-kept", false]]);
  const r2 = launch(r1, readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" }));
  const p = planLaunch(r2, fresh);
  assert.equal(p.kind, "refuse");
  assert.match((p as { reason: string }).reason, /third launch the LMS gave cmi\.core\.entry "ab-initio": it started a new attempt/);
  // an LMS that lost the status but kept the attempt (entry "") is still judged, and fails
  assert.deepEqual(ok(planLaunch(r2, readings({ "cmi.core.entry": "", "cmi.core.lesson_status": "not attempted" }))).checks.map((c) => c.passed), [false]);
});

test("the stored record: none, damaged, or read back as written", () => {
  assert.equal(parseRecord(null), null);
  for (const bad of ["", "{", "null", "[]", JSON.stringify({ format: "other", studentId: ID, launches: [] }), JSON.stringify({ format: EXTRA_FORMAT, studentId: 1, launches: [] })]) {
    assert.equal(parseRecord(bad), "damaged", bad);
  }
  const r2 = launch(launch(null, readings()), readings({ "cmi.core.entry": "resume", "cmi.core.lesson_status": "incomplete" }));
  assert.deepEqual(parseRecord(JSON.stringify(r2)), r2);
  const renumbered = { ...r2, launches: [r2.launches[1], r2.launches[0]] };
  assert.equal(parseRecord(JSON.stringify(renumbered)), "damaged");
  const half = JSON.stringify(r2);
  assert.equal(parseRecord(half.slice(0, half.length >> 1)), "damaged");
  const noReading = structuredClone(r2) as unknown as { launches: { readings: Record<string, unknown> }[] };
  delete noReading.launches[0]!.readings["cmi.core.entry"];
  assert.equal(parseRecord(JSON.stringify(noReading)), "damaged");
});

test("the course: three files of the port's, the same bytes twice, no mastery score", async () => {
  const a = buildExtraCourse();
  assert.deepEqual(a, buildExtraCourse());
  const { files } = await readZip(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength) as ArrayBuffer);
  assert.deepEqual([...files.keys()].sort(), ["extra/extra.htm", "extra/extra.js", "imsmanifest.xml"]);
  for (const [name, data] of extraCourseFiles()) assert.ok(Buffer.from(files.get(name)!).equals(Buffer.from(data)), name);
  const manifest = Buffer.from(files.get("imsmanifest.xml")!).toString("utf8");
  assert.doesNotMatch(manifest, /masteryscore/);
  assert.match(manifest, /adlcp:scormtype="sco" href="extra\/extra\.htm"/);
  const page = Buffer.from(files.get("extra/extra.htm")!).toString("utf8");
  assert.doesNotMatch(page, /__VERSION__/);
  assert.doesNotMatch(page, /\balert\(|\bconfirm\(/);
  assert.doesNotMatch(Buffer.from(files.get("extra/extra.js")!).toString("utf8"), /\balert\(|\bconfirm\(|\bprompt\(/);
});

test("the port's Content Package test finds no warning, failure or termination in the course", () => {
  const zip = new Uint8Array(buildExtraCourse());
  const lines = runPifTest({ zip, zipName: "ExtraLMSChecks.zip", inflate: (b) => new Uint8Array(inflateRawSync(b)), pifType: "aggregation", time: "20261204000000", scoVerdict: null }).applet;
  assert.ok(lines.length > 0);
  // mcp/package-report.ts TYPE_NAMES: 1 warning, 3 failed, 4 terminate
  assert.deepEqual(lines.filter(([t]) => t === 1 || t === 3 || t === 4), []);
});
