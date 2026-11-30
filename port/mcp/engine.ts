/**
 * Stateless checks built on the verified SCORTEDriver port, used by the MCP tools
 * run_api_script, check_value and explain_error.
 *
 * Each run uses a fresh driver with the shared (Java-static) state reset, exactly as the oracle
 * replay does, so a script's records are comparable with oracle/sco-golden.json.
 */
import { SCORTEDriver } from "../src/sco-rte/driver.ts";
import { CMIRequest } from "../src/datamodel/request.ts";
import { DMErrorManager, ERRORS, eqIgnoreCase } from "../src/datamodel/errors.ts";
import { JavaException, setJavaProfile } from "../src/java/runtime.ts";

export const API_METHODS = [
  "LMSInitialize",
  "LMSFinish",
  "LMSGetValue",
  "LMSSetValue",
  "LMSCommit",
  "LMSGetLastError",
  "LMSGetErrorString",
  "LMSGetDiagnostic",
] as const;
export type ApiMethod = (typeof API_METHODS)[number];

/** [method, ...args]; args are strings or null (JavaScript null reaches Java as null). */
export type ScriptCall = [string, ...(string | null)[]];

/** Suite log types (LogWriterLocal.writeMsg first argument) with readable names. */
export const LOG_KIND: Record<string, string> = {
  "0": "info",
  "1": "warning",
  "2": "passed",
  "3": "failed",
  "4": "terminate",
  "5": "conformant",
  "9": "other",
};

export interface LogLine {
  type: string;
  kind: string;
  message: string;
}

export interface CallRecord {
  index: number;
  call: ScriptCall;
  /** Value returned to the SCO, or null when the call threw. */
  returned: string | null;
  /** Java exception class the original would have thrown into the page, or null. */
  threw: string | null;
  /** The suite's current error code after the call (what LMSGetLastError would report next). */
  errorCode: string;
  log: LogLine[];
}

/** The nine learner/launch values; defaults are the original SCORTEInstructions.htm page defaults. */
export interface Learner {
  student_id: string;
  student_name: string;
  credit: string;
  lesson_mode: string;
  launch_data: string;
  comments_from_lms: string;
  mastery_score: string;
  max_time_allowed: string;
  time_limit_action: string;
}

export const DEFAULT_LEARNER: Learner = {
  student_id: "User01",
  student_name: "Student, Joe",
  credit: "credit",
  lesson_mode: "normal",
  launch_data: "",
  comments_from_lms: "",
  mastery_score: "",
  max_time_allowed: "",
  time_limit_action: "continue,no message",
};

export function learnerValues(l: Learner): string[] {
  return [
    l.student_id,
    l.student_name,
    l.credit,
    l.lesson_mode,
    l.launch_data,
    l.comments_from_lms,
    l.mastery_score,
    l.max_time_allowed,
    l.time_limit_action,
  ];
}

/** Fills missing learner fields from the defaults and rejects anything that is not a string. */
export function resolveLearner(partial: unknown): Learner {
  const out: Learner = { ...DEFAULT_LEARNER };
  if (partial === undefined || partial === null) return out;
  if (typeof partial !== "object" || Array.isArray(partial)) throw new InputError("learner must be an object");
  for (const [k, v] of Object.entries(partial as Record<string, unknown>)) {
    if (!(k in out)) throw new InputError(`learner has an unknown field "${k}"`);
    if (typeof v !== "string") throw new InputError(`learner.${k} must be a string`);
    (out as unknown as Record<string, string>)[k] = v;
  }
  return out;
}

/** A problem with the caller's input (reported to the AI as a tool error, not a crash). */
export class InputError extends Error {}

export function validateScript(calls: unknown): ScriptCall[] {
  if (!Array.isArray(calls)) throw new InputError("calls must be an array of [method, ...args] arrays");
  if (calls.length > 20000) throw new InputError("calls is limited to 20000 entries");
  return calls.map((c, i) => {
    if (!Array.isArray(c) || c.length === 0) throw new InputError(`calls[${i}] must be a non-empty array`);
    const [m, ...args] = c;
    if (typeof m !== "string" || !(API_METHODS as readonly string[]).includes(m)) {
      throw new InputError(`calls[${i}][0] must be one of ${API_METHODS.join(", ")}`);
    }
    for (const [j, a] of args.entries()) {
      if (a !== null && typeof a !== "string") throw new InputError(`calls[${i}][${j + 1}] must be a string or null`);
    }
    return [m, ...args] as ScriptCall;
  });
}

function invoke(driver: SCORTEDriver, call: ScriptCall): string {
  const [m, a, b] = call;
  switch (m as ApiMethod) {
    case "LMSInitialize": return driver.LMSInitialize(a);
    case "LMSFinish": return driver.LMSFinish(a);
    case "LMSGetValue": return driver.LMSGetValue(a);
    case "LMSSetValue": return driver.LMSSetValue(a, b);
    case "LMSCommit": return driver.LMSCommit(a);
    case "LMSGetLastError": return driver.LMSGetLastError();
    case "LMSGetErrorString": return driver.LMSGetErrorString(a);
    case "LMSGetDiagnostic": return driver.LMSGetDiagnostic(a);
  }
  throw new InputError(`unknown method ${m}`);
}

export interface ScriptResult {
  records: CallRecord[];
  /** Verdict written by the suite's conformance reporter, or null if LMSFinish never succeeded. */
  verdict: string | null;
}

/** Runs a call script against a fresh SCO RTE driver (no launch, no timeout). */
export function runApiScript(calls: ScriptCall[], learner: Learner = DEFAULT_LEARNER): ScriptResult {
  setJavaProfile("8");
  DMErrorManager.resetShared();
  CMIRequest.resetShared();
  let sink: LogLine[] = [];
  const driver = new SCORTEDriver({
    log: (e) => sink.push({ type: e.type, kind: LOG_KIND[e.type] ?? "other", message: e.message }),
    launchSCO: () => {},
    terminateTest: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  driver.setupDataModel(learnerValues(learner));
  const records: CallRecord[] = [];
  calls.forEach((call, index) => {
    sink = [];
    let returned: string | null = null;
    let threw: string | null = null;
    try {
      returned = invoke(driver, call);
    } catch (e) {
      if (!(e instanceof JavaException)) throw e;
      threw = e.javaClass;
    }
    records.push({ index, call, returned, threw, errorCode: driver.peekErrorCode(), log: sink });
  });
  return { records, verdict: driver.verdict };
}

export interface ErrorInfo {
  code: string;
  known: boolean;
  description: string;
  diagnostic: string;
}

/** The suite's own error table entry (DMErrorManager), matched the way the original matched it. */
export function explainError(code: string): ErrorInfo {
  const row = ERRORS.find((r) => eqIgnoreCase(r[0], code));
  if (!row) return { code, known: false, description: "", diagnostic: "" };
  return { code: row[0], known: true, description: row[1], diagnostic: row[2] };
}

export interface ValueCheck {
  element: string;
  value: string;
  accepted: boolean;
  setReturned: string | null;
  errorCode: string;
  error: ErrorInfo;
  setLog: LogLine[];
  /** What LMSGetValue returns afterwards in the same session (shows write-only/read-only effects). */
  readBack: { returned: string | null; errorCode: string };
}

/** LMSInitialize, LMSSetValue(element, value), LMSGetValue(element) in a fresh session. */
export function checkValue(element: string, value: string, learner: Learner = DEFAULT_LEARNER): ValueCheck {
  const { records } = runApiScript(
    [
      ["LMSInitialize", ""],
      ["LMSSetValue", element, value],
      ["LMSGetValue", element],
    ],
    learner,
  );
  const set = records[1];
  const get = records[2];
  return {
    element,
    value,
    accepted: set.returned === "true" && set.errorCode === "0",
    setReturned: set.returned,
    errorCode: set.errorCode,
    error: explainError(set.errorCode),
    setLog: set.log,
    readBack: { returned: get.returned, errorCode: get.errorCode },
  };
}
