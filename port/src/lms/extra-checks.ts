/**
 * The port's two extra LMS checks: two things ADL's LMS test never asks of an LMS (oracle/lms/README.md, "Two
 * checks ADL's test does not make"). They run from a course of the port's own, ExtraLMSChecks.zip, never from
 * ADL's courses, and their results are not part of ADL's verdict.
 *
 * One SCO, launched three times by the same learner:
 *   1. the first launch must find cmi.core.entry "ab-initio" and a lesson_mode other than "browse"; it sets
 *      cmi.core.lesson_status "incomplete" and cmi.core.exit "suspend";
 *   2. the second launch must find cmi.core.entry "resume" and cmi.core.lesson_status "incomplete"; it sets
 *      cmi.core.lesson_status "completed" and leaves cmi.core.exit unset;
 *   3. the third launch must find cmi.core.lesson_status "completed".
 * Two values, not one, so an LMS that hands back one fixed status on every return launch is caught.
 *
 * The rules, from the SCORM 1.2 Run-Time Environment, 3.4.4 (quoted in RULES):
 *   - cmi.core.exit: "suspend" gives cmi.core.entry "resume" on the next launch. The cmi.core.entry row says
 *     the same; Addendum 6 corrects the "resume" in its text to "suspend".
 *   - cmi.core.lesson_status: without a mastery score in the manifest the LMS "cannot override SCO determined
 *     status". The course's manifest has no mastery score. On re-entry the LMS may give "browsed" only after a
 *     first launch in browse mode, so the first launch refuses browse mode.
 *
 * Which launch this is comes from the course's own record in this browser's storage, never from the values
 * under test. Where the record and the LMS cannot both be right (no record, but the LMS says this is not a
 * first launch; another learner's record; a write, commit or finish the LMS refused last time; a third launch
 * the LMS made a new attempt) the SCO judges nothing and writes nothing to the LMS.
 *
 * The page shows each launch's results before it calls LMSFinish (web/lms/extra-page.ts): many LMSs close the
 * SCO when they get LMSFinish, as ADL's sco04 allows for by showing its message first.
 */

export const EXTRA_KEY = "scorm12-lms-rte/extra-checks";
export const EXTRA_FORMAT = "scorm12-lms-rte-extra-checks/1";
export const LAUNCHES = 3;

/** what the SCO reads at the start of every launch, in this order */
export const READ_ELEMENTS = [
  "cmi.core.student_id",
  "cmi.core.entry",
  "cmi.core.lesson_status",
  "cmi.core.lesson_mode",
  "cmi.core.credit",
] as const;
export type ReadElement = (typeof READ_ELEMENTS)[number];

/** a value read and the error code the LMS set for that read */
export interface Reading {
  value: string;
  error: string;
}
export type Readings = Record<ReadElement, Reading>;

export interface Write {
  element: string;
  value: string;
}
export interface WriteResult extends Write {
  returned: string;
  error: string;
}

export type CheckId = "resume" | "status-incomplete-kept" | "status-completed-kept";

export interface Check {
  id: CheckId;
  launch: number;
  element: ReadElement;
  expected: string;
  got: string;
  error: string;
  passed: boolean;
  rule: string;
}

export interface LaunchRecord {
  launch: number;
  readings: Readings;
  writes: WriteResult[];
  /** what LMSCommit("") returned */
  commit: string;
  /** what LMSFinish("") returned; null until it has been called */
  finish: string | null;
  checks: Check[];
}

export interface ExtraRecord {
  format: typeof EXTRA_FORMAT;
  studentId: string;
  launches: LaunchRecord[];
}

const EXIT_RULE =
  'SCORM 1.2 Run-Time Environment 3.4.4, cmi.core.exit: "If the SCO set the cmi.core.exit to "suspend" the LMS should set the cmi.core.entry to "resume" upon the next launching of the SCO."';
const STATUS_RULE =
  'SCORM 1.2 Run-Time Environment 3.4.4, cmi.core.lesson_status: "If there is no mastery score in the manifest (adlcp:masteryscore), the LMS cannot override SCO determined status." This course has no mastery score.';

export const RULES: Record<CheckId, string> = {
  resume: EXIT_RULE,
  "status-incomplete-kept": STATUS_RULE,
  "status-completed-kept": STATUS_RULE,
};

export const CHECK_TITLES: Record<CheckId, string> = {
  resume: 'Second launch, after the first set cmi.core.exit to "suspend": cmi.core.entry is "resume"',
  "status-incomplete-kept": 'Second launch: cmi.core.lesson_status is still "incomplete", as the first launch set it',
  "status-completed-kept": 'Third launch: cmi.core.lesson_status is still "completed", as the second launch set it',
};

export const FIRST_WRITES: readonly Write[] = [
  { element: "cmi.core.lesson_status", value: "incomplete" },
  { element: "cmi.core.exit", value: "suspend" },
];
export const SECOND_WRITES: readonly Write[] = [{ element: "cmi.core.lesson_status", value: "completed" }];

export type Plan =
  | { kind: "launch"; launch: 1 | 2 | 3; checks: Check[]; writes: readonly Write[] }
  | { kind: "refuse"; reason: string }
  | { kind: "done" };

const START_AGAIN =
  'To start the checks again, use "Start again in this browser" below, then have the LMS start a new attempt of this course for the learner (or enroll a learner who has never taken it).';

function check(id: CheckId, launch: number, element: ReadElement, expected: string, r: Readings): Check {
  const got = r[element];
  return { id, launch, element, expected, got: got.value, error: got.error, passed: got.value === expected && got.error === "0", rule: RULES[id] };
}

function quoted(r: Reading): string {
  return `"${r.value}"` + (r.error === "0" ? "" : ` (error ${r.error})`);
}

/** what this launch does, given the course's record in this browser and what the LMS returned */
export function planLaunch(record: ExtraRecord | null, r: Readings): Plan {
  const entry = r["cmi.core.entry"];
  if (record === null) {
    if (entry.value !== "ab-initio" || entry.error !== "0") {
      return {
        kind: "refuse",
        reason:
          `This browser holds no record of an earlier launch of this course, but the LMS gave cmi.core.entry ${quoted(entry)}, not "ab-initio", so this is not the learner's first launch. ` +
          "The checks cannot tell which launch this is, so they judge nothing and nothing was written. " + START_AGAIN,
      };
    }
    const mode = r["cmi.core.lesson_mode"];
    if (mode.value === "browse") {
      return {
        kind: "refuse",
        reason:
          'The LMS launched this course in browse mode (cmi.core.lesson_mode "browse"). After a first launch in browse mode the LMS may set cmi.core.lesson_status to "browsed", so the status check would not be fair. Nothing was written. ' +
          "The LMS now counts this as the learner's first launch, so start with a learner who has never taken this course, enrolled in normal mode.",
      };
    }
    return { kind: "launch", launch: 1, checks: [], writes: FIRST_WRITES };
  }
  const id = r["cmi.core.student_id"].value;
  if (id !== record.studentId) {
    return {
      kind: "refuse",
      reason:
        `The record in this browser is for the learner "${record.studentId}", but the LMS launched this course for "${id}". ` +
        "All three launches must be by the same learner, so the checks judge nothing and nothing was written. Log in as that learner and launch the course again. " + START_AGAIN,
    };
  }
  const n = record.launches.length;
  if (n >= LAUNCHES) return { kind: "done" };
  const last = record.launches[n - 1]!;
  const refused = last.writes.filter((w) => w.returned !== "true");
  // finish is null when the page was left before LMSFinish could be recorded: 3.4.4 has the LMS act on "the
  // user navigates away" as on LMSFinish, so that is not held against the LMS
  const problems = [
    ...refused.map((w) => `LMSSetValue("${w.element}", "${w.value}") returned "${w.returned}" (error ${w.error})`),
    ...(last.commit === "true" ? [] : [`LMSCommit("") returned "${last.commit}"`]),
    ...(last.finish === null || last.finish === "true" ? [] : [`LMSFinish("") returned "${last.finish}"`]),
  ];
  if (problems.length > 0) {
    return {
      kind: "refuse",
      reason:
        `In launch ${last.launch} the LMS did not take what the SCO stored: ${problems.join("; ")}. ADL's test reports that kind of failure; these checks cannot judge what the LMS kept. ` +
        START_AGAIN,
    };
  }
  if (n === 1) {
    return {
      kind: "launch",
      launch: 2,
      checks: [check("resume", 2, "cmi.core.entry", "resume", r), check("status-incomplete-kept", 2, "cmi.core.lesson_status", "incomplete", r)],
      writes: SECOND_WRITES,
    };
  }
  // launch 2 left normally with the status "completed". An LMS may start a new attempt when a completed SCO is
  // launched again; its entry is then "ab-initio" and the new attempt's status says nothing about the old one.
  // (On launch 2 a new attempt is not excused: after a suspend, it is the resume failure itself.)
  if (entry.value === "ab-initio") {
    return {
      kind: "refuse",
      reason:
        'On this third launch the LMS gave cmi.core.entry "ab-initio": it started a new attempt of the course instead of returning to the one launches 1 and 2 made, so the status those launches stored cannot be read here. ' +
        "The third check judges nothing and nothing was written. If the LMS can let a learner return to a completed course without a new attempt, set it that way. " + START_AGAIN,
    };
  }
  return { kind: "launch", launch: 3, checks: [check("status-completed-kept", 3, "cmi.core.lesson_status", "completed", r)], writes: [] };
}

/** the record after a launch's writes and commit; finish is filled in by finished() */
export function recordLaunch(record: ExtraRecord | null, r: Readings, plan: Extract<Plan, { kind: "launch" }>, writes: WriteResult[], commit: string): ExtraRecord {
  const base: ExtraRecord = record ?? { format: EXTRA_FORMAT, studentId: r["cmi.core.student_id"].value, launches: [] };
  return { ...base, launches: [...base.launches, { launch: plan.launch, readings: r, writes, commit, finish: null, checks: plan.checks }] };
}

/** the record with the last launch's LMSFinish result */
export function finished(record: ExtraRecord, returned: string): ExtraRecord {
  const launches = record.launches.slice();
  launches[launches.length - 1] = { ...launches[launches.length - 1]!, finish: returned };
  return { ...record, launches };
}

/** the stored record: null when there is none, "damaged" when it cannot be read */
export function parseRecord(text: string | null): ExtraRecord | null | "damaged" {
  if (text === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return "damaged";
  }
  const rec = v as Partial<ExtraRecord> | null;
  if (rec === null || typeof rec !== "object" || rec.format !== EXTRA_FORMAT || typeof rec.studentId !== "string" || !Array.isArray(rec.launches)) return "damaged";
  for (const [i, l] of rec.launches.entries()) {
    if (l === null || typeof l !== "object" || l.launch !== i + 1 || !Array.isArray(l.writes) || !Array.isArray(l.checks) || typeof l.commit !== "string") return "damaged";
    if (l.finish !== null && typeof l.finish !== "string") return "damaged";
    for (const e of READ_ELEMENTS) if (typeof l.readings?.[e]?.value !== "string" || typeof l.readings?.[e]?.error !== "string") return "damaged";
  }
  if (rec.launches.length > LAUNCHES) return "damaged";
  return rec as ExtraRecord;
}

export interface Summary {
  checks: Check[];
  /** all three launches made */
  complete: boolean;
  /** complete, and every check passed */
  passed: boolean;
}

export function summarize(record: ExtraRecord | null): Summary {
  const checks = record?.launches.flatMap((l) => l.checks) ?? [];
  const complete = (record?.launches.length ?? 0) >= LAUNCHES;
  return { checks, complete, passed: complete && checks.every((c) => c.passed) };
}

/** the line shown for one check */
export function checkLine(c: Check): string {
  return `${c.passed ? "PASSED" : "FAILED"}: ${CHECK_TITLES[c.id]}. ` + (c.passed ? "" : `The LMS gave ${quoted({ value: c.got, error: c.error })}. `) + c.rule;
}
