/**
 * Deterministic generator of SCO-RTE API call scenarios, replayed against BOTH the original
 * SCORTEDriver (oracle/sco-oracle.js under jjs) and the TypeScript port (test/sco-oracle.test.ts).
 *
 * Usage: node --experimental-strip-types oracle/scenarios.ts > oracle/sco-scenarios.json
 */

export type Arg = string | null;
export type Call = [method: string, ...args: Arg[]];
export interface Scenario {
  name: string;
  config: string[]; // the 9 startTest learner values
  calls: Call[];
}

const DEFAULT_CONFIG = ["User01", "Student, Joe", "credit", "normal", "", "", "", "", ""];
const ALT_CONFIG = ["learner_7", "Doe, Jane", "no-credit", "review", "launch=1&x=2", "Nice work", "80", "00:30:00", "exit,message"];

const INIT: Call = ["LMSInitialize", ""];
const ERR: Call = ["LMSGetLastError"];

/** Every element path the reference data model knows, plus keyword and malformed variants. */
const READ_PATHS: string[] = [
  "cmi._version",
  "cmi.core._children",
  "cmi.core.student_id",
  "cmi.core.student_name",
  "cmi.core.lesson_location",
  "cmi.core.credit",
  "cmi.core.lesson_status",
  "cmi.core.entry",
  "cmi.core.score",
  "cmi.core.score._children",
  "cmi.core.score.raw",
  "cmi.core.score.min",
  "cmi.core.score.max",
  "cmi.core.score.raw._children",
  "cmi.core.score._count",
  "cmi.core.total_time",
  "cmi.core.lesson_mode",
  "cmi.core.exit",
  "cmi.core.session_time",
  "cmi.core._count",
  "cmi.core.nonexistent",
  "cmi.core.student_id._children",
  "cmi.suspend_data",
  "cmi.suspend_data._children",
  "cmi.launch_data",
  "cmi.launch_data._count",
  "cmi.comments",
  "cmi.comments_from_lms",
  "cmi.objectives._children",
  "cmi.objectives._count",
  "cmi.objectives.0.id",
  "cmi.objectives.x.id",
  "cmi.objectives.id",
  "cmi.student_data._children",
  "cmi.student_data.mastery_score",
  "cmi.student_data.max_time_allowed",
  "cmi.student_data.time_limit_action",
  "cmi.student_data._count",
  "cmi.student_data.foo",
  "cmi.student_data.mastery_score.x",
  "cmi.student_preference._children",
  "cmi.student_preference.audio",
  "cmi.student_preference.language",
  "cmi.student_preference.speed",
  "cmi.student_preference.text",
  "cmi.student_preference._count",
  "cmi.interactions._children",
  "cmi.interactions._count",
  "cmi.interactions.0.id",
  "cmi.interactions.0.objectives._count",
  "cmi.interactions.0.correct_responses._count",
  "cmi.interactions.0.time._count",
  "cmi.interactions.x.objectives._count",
  "cmi.nothing",
  "cmi.Core.student_id",
  "CMI.core.student_id",
  "adl.core.student_id",
  "cmi.core.student_id.",
  "cmi..core..student_id",
  "cmi.core",
  "cmi.objectives",
  "cmi.interactions",
  "cmi.student_data",
  "cmi.student_preference",
];

/** Values grouped by the data type they probe. */
const VALUES = {
  string: ["", "abc", "a,b", "a,,b", ",lead", "trail,", "x".repeat(255), "x".repeat(256), "x".repeat(4096), "x".repeat(4097), "<b>&</b>", "line\nbreak", "[br]"],
  status: ["passed", "completed", "failed", "incomplete", "browsed", "not attempted", "Passed", "done", ""],
  exit: ["", "time-out", "suspend", "logout", "quit"],
  decimal: ["0", "100", "50.5", "-0", "-1", "100.01", "1e2", "1e3", "NaN", "Infinity", "5f", "5d", " 7 ", ".5", "5.", ".", "abc", "", "+5", "0x10p0"],
  timespan: ["00:00:00", "0000:00:00", "9999:99:99", "00:00:00.0", "00:00:00.00", "00:00:00.000", "00:00:00.1234", "0:00:00", "00:0:00", "00:00:0", "-1:00:00", "00:60:00", "00:00:60", "00:00", "", "12:34:56.7", "aa:00:00", "00:00:.", "00:00:a.b"],
  time: ["12:30:45", "00:00:00", "24:60:00", "25:00:00", "12:30:45.5", "12:30:45.12", "12:30:4", "1:30:45", "12:30:.", "12:30:45.ab", "", "12:30"],
  sinteger: ["0", "-1", "100", "101", "-100", "-101", "1", "2", "-2", "32768", "32769", "abc", "", "+3", "1.5"],
  identifier: ["obj1", "obj 1", "", "x".repeat(255), "x".repeat(256), "a,b"],
  interactionType: ["true-false", "choice", "fill-in", "matching", "performance", "likert", "sequencing", "numeric", "essay"],
  result: ["correct", "wrong", "unanticipated", "neutral", "0.5", "right", ""],
};

/** Settable (and not-settable) paths, each with the value family that exercises it. */
const SET_CASES: [path: string, values: string[]][] = [
  ["cmi.core.lesson_location", VALUES.string],
  ["cmi.core.lesson_status", VALUES.status],
  ["cmi.core.exit", VALUES.exit],
  ["cmi.core.session_time", VALUES.timespan],
  ["cmi.core.score.raw", VALUES.decimal],
  ["cmi.core.score.min", ["0", "100", "-0", "abc"]],
  ["cmi.core.score.max", ["0", "100", "101"]],
  ["cmi.core.score", ["5"]],
  ["cmi.core.score._children", ["x"]],
  ["cmi.core._children", ["x"]],
  ["cmi.core.student_id", ["x"]],
  ["cmi.core.student_name", ["x"]],
  ["cmi.core.credit", ["credit"]],
  ["cmi.core.entry", ["resume"]],
  ["cmi.core.total_time", ["00:00:01"]],
  ["cmi.core.lesson_mode", ["browse"]],
  ["cmi.core.nonexistent", ["x"]],
  ["cmi.suspend_data", VALUES.string],
  ["cmi.launch_data", ["x"]],
  ["cmi.comments", ["first", ",second", "x".repeat(4097)]],
  ["cmi.comments_from_lms", ["x"]],
  ["cmi.student_data.mastery_score", ["50"]],
  ["cmi.student_data._children", ["x"]],
  ["cmi.student_preference.audio", VALUES.sinteger],
  ["cmi.student_preference.speed", VALUES.sinteger],
  ["cmi.student_preference.text", VALUES.sinteger],
  ["cmi.student_preference.language", ["en", "x".repeat(256)]],
  ["cmi.student_preference._children", ["x"]],
  ["cmi.student_preference._count", ["x"]],
  ["cmi._version", ["4.0"]],
  ["cmi.objectives._count", ["3"]],
  ["cmi.objectives._children", ["x"]],
  ["cmi.interactions._count", ["3"]],
  ["cmi.interactions._children", ["x"]],
  ["cmi.nothing", ["x"]],
  ["adl.nothing", ["x"]],
];

/** Seeded PRNG (mulberry32) so the fuzz scenarios are identical on every run. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildScenarios(): Scenario[] {
  const out: Scenario[] = [];

  // 1. Lifecycle and argument checks.
  const life: [string, Call[]][] = [
    ["get-before-init", [["LMSGetValue", "cmi.core.student_id"], ERR, ["LMSGetDiagnostic", ""], INIT, ERR]],
    ["set-before-init", [["LMSSetValue", "cmi.core.lesson_location", "x"], ERR, ["LMSCommit", ""], ERR, ["LMSFinish", ""], ERR]],
    ["double-init", [INIT, INIT, ERR, ["LMSGetErrorString", "101"], ["LMSFinish", ""]]],
    ["init-with-arg", [["LMSInitialize", "x"], ERR, INIT, ERR, ["LMSFinish", "x"], ERR, ["LMSFinish", ""]]],
    ["init-null", [["LMSInitialize", null], ERR, ["LMSCommit", null], ["LMSFinish", null]]],
    ["calls-after-finish", [INIT, ["LMSFinish", ""], ["LMSGetValue", "cmi.core.student_id"], ERR, ["LMSSetValue", "cmi.core.lesson_location", "x"], ["LMSCommit", ""], ["LMSFinish", ""], INIT, ERR]],
    ["commit-arg", [INIT, ["LMSCommit", "x"], ERR, ["LMSCommit", ""], ERR, ["LMSFinish", ""]]],
    ["error-strings", [INIT, ...["0", "101", "201", "202", "203", "301", "401", "402", "403", "404", "405", "999", "", "abc"].map((c): Call => ["LMSGetErrorString", c]), ["LMSGetErrorString", null], ["LMSFinish", ""]]],
    ["diagnostics", [INIT, ...["0", "101", "201", "301", "401", "405", "999", "", "abc"].map((c): Call => ["LMSGetDiagnostic", c]), ["LMSGetDiagnostic", null], ["LMSSetValue", "cmi.core.student_id", "x"], ["LMSGetDiagnostic", ""], ["LMSFinish", ""]]],
    ["minimal-rte1", [INIT, ["LMSFinish", ""]]],
    ["mandatory-only", [INIT, ["LMSGetValue", "cmi.core.student_name"], ["LMSSetValue", "cmi.core.lesson_status", "completed"], ["LMSSetValue", "cmi.core.session_time", "00:01:00"], ["LMSCommit", ""], ["LMSFinish", ""]]],
    ["optional-only", [INIT, ["LMSGetValue", "cmi.student_preference.audio"], ["LMSFinish", ""]]],
    ["mandatory-and-optional", [INIT, ["LMSGetValue", "cmi.core.entry"], ["LMSSetValue", "cmi.objectives.0.id", "o1"], ["LMSGetValue", "cmi.comments"], ["LMSFinish", ""]]],
    ["dm-failure-noncompliant", [INIT, ["LMSSetValue", "cmi.core.student_id", "x"], ["LMSFinish", ""]]],
    ["unsupported-model-only", [INIT, ["LMSGetValue", "adl.foo"], ["LMSSetValue", "adl.foo", "1"], ["LMSFinish", ""]]],
    ["state-mgmt-failure", [INIT, ["LMSGetErrorString", "999"], ["LMSFinish", ""]]],
  ];
  for (const [name, calls] of life) out.push({ name: "life/" + name, config: DEFAULT_CONFIG, calls });

  // 2. Read sweep, with both learner configurations.
  for (const [cfgName, cfg] of [["default", DEFAULT_CONFIG], ["alt", ALT_CONFIG]] as const) {
    const calls: Call[] = [INIT];
    for (const p of READ_PATHS) calls.push(["LMSGetValue", p], ERR);
    calls.push(["LMSFinish", ""]);
    out.push({ name: "read-sweep/" + cfgName, config: cfg, calls });
  }

  // 3. Write sweep: one scenario per path, each value set -> error -> read back.
  for (const [path, values] of SET_CASES) {
    const calls: Call[] = [INIT];
    for (const v of values) calls.push(["LMSSetValue", path, v], ERR, ["LMSGetValue", path], ERR);
    calls.push(["LMSSetValue", path, null], ERR, ["LMSFinish", ""]);
    out.push({ name: "write/" + path, config: DEFAULT_CONFIG, calls });
  }

  // 4. Arrays: objectives.
  const obj: Call[] = [INIT];
  for (const v of VALUES.identifier) obj.push(["LMSSetValue", "cmi.objectives.0.id", v], ERR);
  obj.push(
    ["LMSGetValue", "cmi.objectives._count"],
    ["LMSSetValue", "cmi.objectives.1.id", "obj2"], ERR,
    ["LMSSetValue", "cmi.objectives.3.id", "gap"], ERR,
    ["LMSGetValue", "cmi.objectives._count"],
    ["LMSSetValue", "cmi.objectives.-1.id", "neg"], ERR,
    ["LMSGetValue", "cmi.objectives._count"],
    ["LMSSetValue", "cmi.objectives.0.status", "passed"], ERR,
    ["LMSSetValue", "cmi.objectives.0.status", "bogus"], ERR,
    ["LMSGetValue", "cmi.objectives.0.status"], ERR,
    ["LMSSetValue", "cmi.objectives.0.score.raw", "80"], ERR,
    ["LMSSetValue", "cmi.objectives.0.score.raw", "800"], ERR,
    ["LMSGetValue", "cmi.objectives.0.score.raw"], ERR,
    ["LMSGetValue", "cmi.objectives.0.score._children"], ERR,
    ["LMSGetValue", "cmi.objectives.0._children"], ERR,
    ["LMSGetValue", "cmi.objectives.0.score"], ERR,
    ["LMSGetValue", "cmi.objectives.0.id"], ERR,
    ["LMSGetValue", "cmi.objectives.1.id"], ERR,
    ["LMSGetValue", "cmi.objectives.9.id"], ERR,
    ["LMSGetValue", "cmi.objectives.0.nothing"], ERR,
    ["LMSGetValue", "cmi.objectives.0.score.nothing"], ERR,
    ["LMSGetValue", "cmi.objectives.0.id._count"], ERR,
    ["LMSSetValue", "cmi.objectives.0._children", "x"], ERR,
    ["LMSSetValue", "cmi.objectives.0.score._children", "x"], ERR,
    ["LMSSetValue", "cmi.objectives.x.id", "x"], ERR,
    ["LMSSetValue", "cmi.objectives.0", "x"], ERR,
    ["LMSFinish", ""],
  );
  out.push({ name: "arrays/objectives", config: DEFAULT_CONFIG, calls: obj });

  // 5. Arrays: interactions (write-only) and their nested arrays.
  const int: Call[] = [INIT];
  for (const v of VALUES.interactionType) int.push(["LMSSetValue", "cmi.interactions.0.type", v], ERR);
  for (const v of VALUES.time) int.push(["LMSSetValue", "cmi.interactions.0.time", v], ERR);
  for (const v of VALUES.result) int.push(["LMSSetValue", "cmi.interactions.0.result", v], ERR);
  for (const v of VALUES.timespan) int.push(["LMSSetValue", "cmi.interactions.0.latency", v], ERR);
  for (const v of ["1", "-2.5", "x", ""]) int.push(["LMSSetValue", "cmi.interactions.0.weighting", v], ERR);
  int.push(
    ["LMSSetValue", "cmi.interactions.0.id", "q1"], ERR,
    ["LMSSetValue", "cmi.interactions.0.student_response", "anything at all"], ERR,
    ["LMSGetValue", "cmi.interactions._count"], ERR,
    ["LMSGetValue", "cmi.interactions.0.id"], ERR,
    ["LMSGetValue", "cmi.interactions.0.objectives._count"], ERR,
    ["LMSSetValue", "cmi.interactions.0.objectives.0.id", "o1"], ERR,
    ["LMSSetValue", "cmi.interactions.0.objectives.1.id", "o 2"], ERR,
    ["LMSSetValue", "cmi.interactions.0.objectives.0.id", "o1b"], ERR,
    ["LMSSetValue", "cmi.interactions.0.objectives.5.id", "gap"], ERR,
    ["LMSSetValue", "cmi.interactions.0.objectives.x.id", "bad"], ERR,
    ["LMSGetValue", "cmi.interactions.0.objectives._count"], ERR,
    ["LMSSetValue", "cmi.interactions.0.correct_responses.0.pattern", "a"], ERR,
    ["LMSSetValue", "cmi.interactions.0.correct_responses.0.pattern", "b"], ERR,
    ["LMSSetValue", "cmi.interactions.0.correct_responses.1.pattern", "c"], ERR,
    ["LMSSetValue", "cmi.interactions.0.correct_responses.1.nothing", "c"], ERR,
    ["LMSSetValue", "cmi.interactions.0.correct_responses.0._children", "c"], ERR,
    ["LMSGetValue", "cmi.interactions.0.correct_responses._count"], ERR,
    ["LMSSetValue", "cmi.interactions.1.id", "q2"], ERR,
    ["LMSSetValue", "cmi.interactions.3.id", "gap"], ERR,
    ["LMSGetValue", "cmi.interactions._count"], ERR,
    ["LMSGetValue", "cmi.interactions.1.objectives._count"], ERR,
    ["LMSGetValue", "cmi.interactions.7.objectives._count"], ERR,
    ["LMSGetValue", "cmi.interactions.7.correct_responses._count"], ERR,
    ["LMSGetValue", "cmi.interactions.0.nothing._count"], ERR,
    ["LMSSetValue", "cmi.interactions.0.nothing", "x"], ERR,
    ["LMSSetValue", "cmi.interactions.0._count", "x"], ERR,
    ["LMSSetValue", "cmi.interactions.x.id", "x"], ERR,
    ["LMSSetValue", "cmi.interactions.0.objectives", "x"], ERR,
    ["LMSFinish", ""],
  );
  out.push({ name: "arrays/interactions", config: DEFAULT_CONFIG, calls: int });

  // 6. Inputs that make the reference implementation throw or misbehave.
  const weird: string[] = [
    "cmi", "", ".", "..", "cmi.", "cmi.core.5", "cmi.objectives.0", "cmi.5", "cmi.core.score.5",
    "cmi.a.b.c.d.e.f.g.h.i.j.k.l", "cmi.0.1.2.3.4.5.6.7.8.9.10.11", "cmi.core.score.raw.min.max",
    "cmi.objectives.0.score.raw.x", ",", "cmi,core", " cmi.core.student_id", "cmi.core.student_id ",
  ];
  const w: Call[] = [INIT];
  for (const p of weird) w.push(["LMSGetValue", p], ERR, ["LMSSetValue", p, "v"], ERR);
  w.push(["LMSGetValue", null], ERR, ["LMSSetValue", null, "v"], ERR, ["LMSSetValue", "cmi.core.lesson_location", null], ERR, ["LMSFinish", ""]);
  out.push({ name: "weird/paths", config: DEFAULT_CONFIG, calls: w });

  // 7. Seeded fuzz: random paths and values built from data-model vocabulary.
  const rand = rng(1207);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const segs = ["cmi", "core", "score", "raw", "min", "max", "objectives", "interactions", "correct_responses", "pattern", "id", "status", "time", "type", "result", "latency", "weighting", "student_preference", "audio", "student_data", "mastery_score", "suspend_data", "launch_data", "comments", "lesson_status", "session_time", "exit", "_children", "_count", "_version", "0", "1", "2", "-1", "x", ""];
  const allValues = Object.values(VALUES).flat();
  for (let s = 0; s < 60; s++) {
    const calls: Call[] = [INIT];
    for (let i = 0; i < 25; i++) {
      const depth = 2 + Math.floor(rand() * 5);
      const parts = ["cmi"];
      for (let d = 1; d < depth; d++) parts.push(pick(segs));
      const path = parts.join(".");
      if (rand() < 0.5) calls.push(["LMSGetValue", path], ERR);
      else calls.push(["LMSSetValue", path, pick(allValues)], ERR);
    }
    calls.push(["LMSFinish", ""]);
    out.push({ name: `fuzz/${String(s).padStart(2, "0")}`, config: s % 2 === 0 ? DEFAULT_CONFIG : ALT_CONFIG, calls });
  }

  return out;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("scenarios.ts")) {
  process.stdout.write(JSON.stringify(buildScenarios(), null, 0));
}
