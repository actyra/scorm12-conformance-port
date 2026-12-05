/**
 * The corpus for TypeVerifier.verifyType(element, value), the check the LMS test's SCOs run on every value
 * the LMS returns. Element names: every "cmi..." literal in the two test courses, every SCORM 1.2 element in
 * its plain, indexed and nested forms, the keywords, and names that probe the reflection walk (case, unknown
 * names, Java method names, too few or too many parts). Values: ones aimed at every validator, valid and not.
 *
 *   node --experimental-strip-types --no-warnings oracle/lms/type-verifier-cases.ts <course folder>... > oracle/lms/type-verifier-cases.json
 *
 * <course folder>: LMSTestCourse01/ and LMSTestCourse02/ (extracted; also port/oracle/cp/seeds/*.zip).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else if (/\.(html?|js)$/i.test(n)) out.push(p);
  }
  return out;
}

const PLAIN = [
  "cmi.core._children", "cmi.core.student_id", "cmi.core.student_name", "cmi.core.lesson_location", "cmi.core.credit",
  "cmi.core.lesson_status", "cmi.core.entry", "cmi.core.score._children", "cmi.core.score.raw", "cmi.core.score.max",
  "cmi.core.score.min", "cmi.core.total_time", "cmi.core.lesson_mode", "cmi.core.exit", "cmi.core.session_time",
  "cmi.suspend_data", "cmi.launch_data", "cmi.comments", "cmi.comments_from_lms",
  "cmi.objectives._children", "cmi.objectives._count",
  "cmi.student_data._children", "cmi.student_data.mastery_score", "cmi.student_data.max_time_allowed", "cmi.student_data.time_limit_action",
  "cmi.student_preference._children", "cmi.student_preference.audio", "cmi.student_preference.language",
  "cmi.student_preference.speed", "cmi.student_preference.text",
  "cmi.interactions._children", "cmi.interactions._count",
];
const OBJECTIVE = ["id", "score._children", "score.raw", "score.max", "score.min", "status"];
const INTERACTION = [
  "id", "objectives._count", "time", "type", "correct_responses._count", "weighting", "student_response", "result", "latency",
];
const ODD = [
  "", "cmi", "cmi.", "cmi.core", "cmi.core.", "cmi.core.class", "cmi.core.Credit", "cmi.CORE.credit", "cmi.core.nonexistent",
  "cmi.core.score", "cmi.core.score.nonexistent", "cmi.core.children", "cmi.nonexistent", "cmi.nonexistent.child",
  "cmi.objectives", "cmi.objectives.0", "cmi.objectives.0.nonexistent", "cmi.objectives.0.score", "cmi.objectives.0.score.class",
  "cmi.objectives.0.class", "cmi.objectives.x.id", "cmi.objectives.-1.id", "cmi.objectives.0.id.extra",
  "cmi.interactions", "cmi.interactions.0", "cmi.interactions.0.class", "cmi.interactions.0.nonexistent",
  "cmi.interactions.0.objectives", "cmi.interactions.0.objectives.0", "cmi.interactions.0.objectives.0.id",
  "cmi.interactions.0.correct_responses.0.pattern", "cmi.interactions.0.objectives.0.class",
  "cmi.interactions.0.correct_responses.0.class", "cmi._version", "cmi._children", "cmi._count", "cmi.core._count",
  "cmi.core._version", "cmi.student_data", "cmi.student_preference", "cmi.student_data.class", "cmi.comments.extra",
  "cmi.launch_data.class", "cmi.suspend_data.x", "adl.nav.request", "cmi..core", "cmi.core..credit", "CMI.core.credit",
];

export function elementNames(courseDirs: readonly string[]): string[] {
  const names = new Set<string>([...PLAIN, ...ODD]);
  for (const n of [0, 1, 12]) {
    for (const e of OBJECTIVE) names.add(`cmi.objectives.${n}.${e}`);
    for (const e of INTERACTION) names.add(`cmi.interactions.${n}.${e}`);
    names.add(`cmi.interactions.${n}.objectives.0.id`);
    names.add(`cmi.interactions.${n}.correct_responses.0.pattern`);
  }
  for (const d of courseDirs) {
    for (const f of filesUnder(d)) {
      for (const m of readFileSync(f, "latin1").matchAll(/["'](cmi\.[A-Za-z0-9_.]*)["']/g)) names.add(m[1]!);
    }
  }
  return [...names].sort();
}

const long = (n: number, ch = "a"): string => ch.repeat(n);
export const VALUES: readonly string[] = [
  "", " ", "a", "abc", "ab cd", "true", "false", "0", "1", "-1", "100", "101", "-0", "+5", "1.5", ".5", "5.", "1e2", "12.345",
  "-100.5", "007", "1,5", "NaN", "Infinity",
  "00:00:00", "00:00:05", "0000:00:00", "0000:00:00.00", "9999:99:99.99", "10:00:00.1", "1:2:3", "24:00:00", "23:59:59",
  "00:60:00", "00:00:60", "00:00:00.123", "000:00:00", "12:00", "",
  "passed", "completed", "failed", "incomplete", "browsed", "not attempted", "Passed", "unknown",
  "credit", "no-credit", "ab-initio", "resume", "time-out", "suspend", "logout", "normal", "review",
  "exit,message", "exit,no message", "continue,message", "continue,no message", "exit, message",
  "true-false", "choice", "fill-in", "matching", "performance", "likert", "sequencing", "numeric",
  "correct", "wrong", "unanticipated", "neutral",
  "t", "f", "a,b", "a.b", "{a}", "0.a", "a,b,c", "1-5", "1:5",
  "Student, Joe", "Learner, Mary", "id123", "id 123", "idé", "SCO1LaunchData", "SCO5 Launch Data",
  long(255), long(256), long(4096), long(4097), long(256, "1"),
];

if (process.argv[1]?.endsWith("type-verifier-cases.ts")) {
  const names = elementNames(process.argv.slice(2));
  // every name with every value, in this order: names outer, values inner
  process.stdout.write(JSON.stringify({ names, values: VALUES }, null, 1) + "\n");
}
