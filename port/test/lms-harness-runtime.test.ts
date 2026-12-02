/**
 * The stand-in LMS used by the end-to-end run (web/verify/lms/runtime.ts): its API states, and what it
 * keeps or changes between launches, against the SCORM 1.2 Run-Time Environment book's rules.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { addTimespans, centisToTimespan, OPTIONAL_ELEMENT, StandInLms, timespanToCentis, type ItemSpec, type Learner } from "../web/verify/lms/runtime.ts";

const JOE: Learner = { id: "joe01", name: "Student, Joe", credit: "credit", lessonMode: "normal" };
const MARY: Learner = { id: "mary01", name: "Learner, Mary", credit: "no-credit", lessonMode: "browse" };
const SCO: ItemSpec = { id: "I_SCO4", launchData: "data", masteryScore: "80", maxTimeAllowed: "02:00:00.00", timeLimitAction: "continue,message" };

function launched(lms = new StandInLms(), who = JOE, item = SCO): StandInLms {
  lms.launch("c1", who, item);
  assert.equal(lms.LMSInitialize(""), "true");
  return lms;
}

test("CMITimespans add with carries into seconds, minutes and hours", () => {
  assert.equal(timespanToCentis("0000:00:00.00"), 0);
  assert.equal(timespanToCentis("03:01:39.52"), 3 * 360000 + 60 * 100 + 39 * 100 + 52);
  assert.equal(timespanToCentis("00:00:01.5"), 150, "one fraction digit is tenths");
  assert.equal(timespanToCentis("00:00:01"), 100, "the fraction is optional");
  for (const bad of ["0:00:00", "00:60:00", "00:00:60", "00:00:00.123", "12345:00:00", "", "1:2:3"]) assert.equal(timespanToCentis(bad), null, bad);
  assert.equal(addTimespans("00:00:59.99", "00:00:00.01"), "00:01:00.00");
  assert.equal(addTimespans("00:59:59.99", "00:00:00.01"), "01:00:00.00");
  assert.equal(addTimespans("0000:00:00.00", "03:01:39.52"), "03:01:39.52");
  assert.equal(addTimespans("03:01:39.52", "00:12:48.22"), "03:14:27.74", "sco04's two sessions");
  assert.equal(addTimespans("01:00:00", "nonsense"), "01:00:00.00", "an unreadable session adds nothing");
  assert.equal(centisToTimespan(100 * 360000), "100:00:00.00", "more than 2 hours digits when needed");
  assert.equal(centisToTimespan(1e12), "9999:59:59.99", "4 hours digits at most");
});

test("a first launch gives the book's initial values and the manifest's item values", () => {
  const lms = launched();
  const get = (n: string) => lms.LMSGetValue(n);
  assert.equal(get("cmi.core.student_id"), "joe01");
  assert.equal(get("cmi.core.student_name"), "Student, Joe");
  assert.equal(get("cmi.core.credit"), "credit");
  assert.equal(get("cmi.core.lesson_mode"), "normal");
  assert.equal(get("cmi.core.entry"), "ab-initio");
  assert.equal(get("cmi.core.lesson_status"), "not attempted");
  assert.equal(get("cmi.core.total_time"), "0000:00:00.00");
  assert.equal(get("cmi.launch_data"), "data");
  assert.equal(get("cmi.student_data.mastery_score"), "80");
  assert.equal(get("cmi.student_data.max_time_allowed"), "02:00:00.00");
  assert.equal(get("cmi.student_data.time_limit_action"), "continue,message");
  assert.equal(lms.LMSGetLastError(), "0");
  const mary = launched(new StandInLms(), MARY);
  assert.equal(mary.LMSGetValue("cmi.core.credit"), "no-credit");
  assert.equal(mary.LMSGetValue("cmi.core.lesson_mode"), "browse");
});

test("the adapter's states: 301 before LMSInitialize and after LMSFinish, 201 for an argument, 101 for a second LMSInitialize", () => {
  const lms = new StandInLms();
  lms.launch("c1", JOE, SCO);
  assert.equal(lms.LMSGetValue("cmi.core.student_id"), "");
  assert.equal(lms.LMSGetLastError(), "301");
  assert.equal(lms.LMSSetValue("cmi.core.lesson_location", "x"), "false");
  assert.equal(lms.LMSGetLastError(), "301");
  assert.equal(lms.LMSCommit(""), "false");
  assert.equal(lms.LMSFinish(""), "false");
  assert.equal(lms.LMSGetLastError(), "301");
  assert.equal(lms.LMSInitialize("init"), "false");
  assert.equal(lms.LMSGetLastError(), "201");
  assert.equal(lms.LMSInitialize(""), "true");
  assert.equal(lms.LMSGetLastError(), "0");
  assert.equal(lms.LMSInitialize(""), "false");
  assert.equal(lms.LMSGetLastError(), "101");
  assert.equal(lms.LMSCommit("x"), "false");
  assert.equal(lms.LMSGetLastError(), "201");
  assert.equal(lms.LMSFinish("x"), "false");
  assert.equal(lms.state, "initialized", "a refused LMSFinish leaves the session open");
  assert.equal(lms.LMSFinish(""), "true");
  assert.equal(lms.LMSGetValue("cmi.core.student_id"), "");
  assert.equal(lms.LMSGetLastError(), "301");
  assert.equal(lms.LMSInitialize(""), "false", "Finished permits only the error functions");
  // the error functions leave the code alone
  assert.equal(lms.LMSGetErrorString("403"), "Element is read only");
  assert.equal(lms.LMSGetDiagnostic(""), lms.LMSGetDiagnostic("101"));
  assert.equal(lms.LMSGetLastError(), "101");
  assert.equal(lms.LMSGetLastError(), "101", "reading the code does not clear it");
  assert.equal(new StandInLms().LMSInitialize(""), "false", "nothing launched");
});

test("ADL's data model answers the data calls: read-only, write-only, keywords, types", () => {
  const lms = launched();
  assert.equal(lms.LMSSetValue("cmi.core.student_id", "x"), "false");
  assert.equal(lms.LMSGetLastError(), "403");
  assert.equal(lms.LMSGetValue("cmi.core.exit"), "");
  assert.equal(lms.LMSGetLastError(), "404");
  assert.equal(lms.LMSSetValue("cmi.core._children", "x"), "false");
  assert.equal(lms.LMSGetLastError(), "402");
  assert.equal(lms.LMSSetValue("cmi.core.lesson_status", "Not Attempted"), "false");
  assert.equal(lms.LMSGetLastError(), "405");
  assert.equal(lms.LMSSetValue("cmi.suspend_data", "A=1,B=2,C=3"), "true", "a value with commas");
  assert.equal(lms.LMSGetValue("cmi.suspend_data"), "A=1,B=2,C=3");
});

test("sco04's three launches: entry, total_time, lesson_location and suspend_data carry over as the book says", () => {
  const lms = launched();
  lms.LMSSetValue("cmi.core.lesson_location", "#paragraph3");
  lms.LMSSetValue("cmi.core.session_time", "03:01:39.52");
  lms.LMSSetValue("cmi.suspend_data", "A=1,B=2,C=3");
  lms.LMSSetValue("cmi.core.lesson_status", "incomplete");
  lms.LMSSetValue("cmi.core.exit", "suspend");
  assert.equal(lms.LMSFinish(""), "true");

  launched(lms);
  assert.equal(lms.launchCount("c1", "joe01", "I_SCO4"), 2);
  assert.equal(lms.LMSGetValue("cmi.core.entry"), "resume");
  assert.equal(lms.LMSGetValue("cmi.core.total_time"), "03:01:39.52");
  assert.equal(lms.LMSGetValue("cmi.core.lesson_location"), "#paragraph3");
  assert.equal(lms.LMSGetValue("cmi.suspend_data"), "A=1,B=2,C=3");
  assert.equal(lms.LMSGetValue("cmi.core.lesson_status"), "incomplete");
  lms.LMSSetValue("cmi.core.session_time", "00:00:01.00");
  lms.LMSSetValue("cmi.core.session_time", "00:12:48.22"); // only the last set counts
  lms.LMSSetValue("cmi.core.exit", "logout");
  lms.LMSFinish("");

  launched(lms);
  assert.equal(lms.LMSGetValue("cmi.core.entry"), "", "exit other than suspend gives an empty entry");
  assert.equal(lms.LMSGetValue("cmi.core.total_time"), "03:14:27.74");
  lms.LMSFinish("");
  launched(lms);
  assert.equal(lms.LMSGetValue("cmi.core.entry"), "", "no exit at all gives an empty entry");
  assert.equal(lms.LMSGetValue("cmi.core.total_time"), "03:14:27.74", "no session_time adds nothing");
  // exit belongs to one session: a suspend, then a session that sets no exit, gives an empty entry
  lms.LMSSetValue("cmi.core.exit", "suspend");
  lms.LMSFinish("");
  launched(lms);
  assert.equal(lms.LMSGetValue("cmi.core.entry"), "resume");
  lms.LMSFinish("");
  launched(lms);
  assert.equal(lms.LMSGetValue("cmi.core.entry"), "", "the last session set no exit");
});

test("one learner's records are separate per course, though both courses name items I_SCO1 to I_SCO3", () => {
  const lms = new StandInLms();
  const item: ItemSpec = { ...SCO, id: "I_SCO1" };
  lms.launch("c1", JOE, item);
  lms.LMSInitialize("");
  lms.LMSSetValue("cmi.core.lesson_location", "course one");
  lms.LMSSetValue("cmi.core.exit", "suspend");
  lms.LMSFinish("");
  lms.launch("c2", JOE, item);
  lms.LMSInitialize("");
  assert.equal(lms.LMSGetValue("cmi.core.entry"), "ab-initio", "a first launch in the other course");
  assert.equal(lms.LMSGetValue("cmi.core.lesson_location"), "");
  assert.equal(lms.launchCount("c1", "joe01", "I_SCO1"), 1);
  assert.equal(lms.launchCount("c2", "joe01", "I_SCO1"), 1);
});

test("lesson_status at the end of a session: completed, then passed or failed by the mastery score with credit only", () => {
  const status = (who: Learner, set: [string, string][], finish = true): string => {
    const lms = launched(new StandInLms(), who);
    for (const [n, v] of set) lms.LMSSetValue(n, v);
    if (finish) lms.LMSFinish("");
    else lms.launch("c1", who, { ...SCO, id: "other" }); // left without LMSFinish
    lms.launch("c1", who, SCO);
    lms.LMSInitialize("");
    return lms.LMSGetValue("cmi.core.lesson_status");
  };
  assert.equal(status(JOE, []), "completed");
  assert.equal(status(JOE, [], false), "completed", "leaving without LMSFinish ends the session too");
  assert.equal(status(JOE, [["cmi.core.lesson_status", "incomplete"]]), "incomplete");
  assert.equal(status(JOE, [["cmi.core.score.raw", "85"]]), "passed");
  assert.equal(status(JOE, [["cmi.core.score.raw", "80"]]), "passed", "equal to the mastery score passes");
  assert.equal(status(JOE, [["cmi.core.score.raw", "79"]]), "failed");
  assert.equal(status(MARY, [["cmi.core.score.raw", "85"]]), "completed", "no-credit: the score changes nothing");
  assert.equal(status(JOE, [["cmi.core.lesson_status", "completed"], ["cmi.core.score.raw", "25"]]), "completed", "a status the SCO set is kept");
  assert.equal(status(JOE, [["cmi.core.lesson_status", "failed"], ["cmi.core.score.raw", "95"]]), "failed", "a status the SCO set is kept");
});

test("each fault switch breaks the rule it names, and only that", () => {
  const twoLaunches = (fault: ConstructorParameters<typeof StandInLms>[0]) => {
    const lms = launched(new StandInLms(fault));
    lms.LMSSetValue("cmi.core.lesson_location", "#p");
    lms.LMSSetValue("cmi.suspend_data", "S");
    lms.LMSSetValue("cmi.core.session_time", "00:00:10");
    lms.LMSSetValue("cmi.core.lesson_status", "incomplete");
    lms.LMSSetValue("cmi.core.exit", "suspend");
    lms.LMSFinish("");
    launched(lms);
    const g = (n: string) => lms.LMSGetValue(n);
    return { entry: g("cmi.core.entry"), total: g("cmi.core.total_time"), loc: g("cmi.core.lesson_location"), sd: g("cmi.suspend_data"), st: g("cmi.core.lesson_status") };
  };
  const clean = { entry: "resume", total: "00:00:10.00", loc: "#p", sd: "S", st: "incomplete" };
  assert.deepEqual(twoLaunches(new Set()), clean);
  assert.deepEqual(twoLaunches(new Set(["entry-never-resume"])), { ...clean, entry: "" });
  assert.deepEqual(twoLaunches(new Set(["total-time-not-accumulated"])), { ...clean, total: "0000:00:00.00" });
  assert.deepEqual(twoLaunches(new Set(["suspend-data-dropped"])), { ...clean, sd: "" });
  assert.deepEqual(twoLaunches(new Set(["location-dropped"])), { ...clean, loc: "" });
  assert.deepEqual(twoLaunches(new Set(["status-not-kept"])), { ...clean, st: "not attempted" });
  const early = new StandInLms(new Set(["no-301"]));
  early.launch("c1", JOE, SCO);
  assert.equal(early.LMSGetValue("cmi.core.student_id"), "joe01");
  assert.equal(early.LMSGetLastError(), "0");
  assert.equal(launched(new StandInLms(new Set(["wrong-student-id"]))).LMSGetValue("cmi.core.student_id"), "joe01X");
  assert.equal(launched(new StandInLms(new Set(["credit-ignored"])), MARY).LMSGetValue("cmi.core.credit"), "credit");
  assert.equal(launched(new StandInLms(new Set(["mode-ignored"])), MARY).LMSGetValue("cmi.core.lesson_mode"), "normal");
});

// 3.4.4, each element's "LMS Mandatory" line (the book's own spelling "cmi.objecitves.n.score._children" corrected)
const MANDATORY = ["cmi.core._children", "cmi.core.student_id", "cmi.core.student_name", "cmi.core.lesson_location", "cmi.core.credit",
  "cmi.core.lesson_status", "cmi.core.entry", "cmi.core.score._children", "cmi.core.score.raw", "cmi.core.total_time", "cmi.core.exit",
  "cmi.core.session_time", "cmi.suspend_data", "cmi.launch_data"];
const OPTIONAL = ["cmi.core.lesson_mode", "cmi.core.score.max", "cmi.core.score.min", "cmi.comments", "cmi.comments_from_lms",
  "cmi.objectives._children", "cmi.objectives._count", "cmi.objectives.0.id", "cmi.objectives.0.score._children", "cmi.objectives.0.score.raw",
  "cmi.objectives.0.status", "cmi.student_data._children", "cmi.student_data.mastery_score", "cmi.student_data.max_time_allowed",
  "cmi.student_data.time_limit_action", "cmi.student_preference._children", "cmi.student_preference.audio", "cmi.student_preference.text",
  "cmi.interactions._children", "cmi.interactions._count", "cmi.interactions.0.id", "cmi.interactions.0.correct_responses.0.pattern"];

test("the optional elements are the ones the book marks LMS Mandatory: No", () => {
  for (const n of OPTIONAL) assert.ok(OPTIONAL_ELEMENT.test(n), n);
  for (const n of MANDATORY) assert.ok(!OPTIONAL_ELEMENT.test(n), n);
  assert.ok(!OPTIONAL_ELEMENT.test("cmi.comments_x") && !OPTIONAL_ELEMENT.test("cmi.core.score.maximum"), "whole names only");
});

test("the data model fault switches: an optional element missing, all of them missing, a read-only element accepting a set", () => {
  const clean = launched();
  const coreChildren = clean.LMSGetValue("cmi.core._children").split(",");
  const scoreChildren = clean.LMSGetValue("cmi.core.score._children").split(",");
  assert.ok(coreChildren.includes("lesson_mode") && scoreChildren.includes("max") && scoreChildren.includes("min"), "ADL's lists name them");
  for (const n of OPTIONAL.filter((x) => !x.includes(".0."))) {
    clean.LMSGetValue(n);
    assert.notEqual(clean.LMSGetLastError(), "401", `a clean LMS supports ${n}`);
  }

  const c = launched(new StandInLms(new Set(["comments-not-supported"])));
  assert.equal(c.LMSSetValue("cmi.comments", "hello"), "false");
  assert.equal(c.LMSGetLastError(), "401");
  assert.equal(c.LMSGetValue("cmi.comments"), "");
  assert.equal(c.LMSGetLastError(), "401");
  assert.equal(c.LMSGetValue("cmi.comments_from_lms"), "");
  assert.equal(c.LMSGetLastError(), "0", "only cmi.comments");

  const o = launched(new StandInLms(new Set(["no-optional-elements"])));
  for (const n of OPTIONAL) {
    assert.equal(o.LMSGetValue(n), "", n);
    assert.equal(o.LMSGetLastError(), "401", n);
  }
  assert.equal(o.LMSSetValue("cmi.core.score.max", "100"), "false");
  assert.equal(o.LMSGetLastError(), "401");
  assert.deepEqual(o.LMSGetValue("cmi.core._children").split(","), coreChildren.filter((x) => x !== "lesson_mode"));
  assert.deepEqual(o.LMSGetValue("cmi.core.score._children").split(","), scoreChildren.filter((x) => x !== "max" && x !== "min"));
  for (const n of MANDATORY.filter((x) => x !== "cmi.core.exit" && x !== "cmi.core.session_time")) {
    o.LMSGetValue(n);
    assert.equal(o.LMSGetLastError(), "0", n);
  }

  const r = launched(new StandInLms(new Set(["read-only-accepts-set"])));
  assert.equal(r.LMSSetValue("cmi.core.student_id", "10"), "true");
  assert.equal(r.LMSGetLastError(), "0");
  assert.equal(r.LMSGetValue("cmi.core.student_id"), "joe01", "nothing changes");
  assert.equal(r.LMSSetValue("cmi.core.credit", "no-credit"), "false", "only student_id");
  assert.equal(r.LMSGetLastError(), "403");
});
