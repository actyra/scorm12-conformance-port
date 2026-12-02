/**
 * A stand-in LMS run-time, used only to drive ADL's LMS test end to end (web/verify/lms-e2e.ts).
 * It is not part of the site and is not offered as an LMS.
 *
 * The data model is ADL's own (src/datamodel: SCODataManager, DataModelInterface, DMErrorManager), and a
 * SCO's first-launch record is built by ADL's SCORTEDriver.initSCOData. What ADL's SCO test never needed,
 * and this adds, is what an LMS owns:
 *   - the API adapter's states (SCORM 1.2 Run-Time Environment, 3.3.2.2 "API Adapter State Transitions",
 *     and the 301 row of 3.3.3 "API Error Code Usage");
 *   - what changes between two launches of a SCO (3.4.4, the LMS Behavior rows of cmi.core.entry,
 *     cmi.core.exit, cmi.core.total_time, cmi.core.session_time and cmi.core.lesson_status; Addendum 6
 *     corrects the entry row's "resume" to "suspend").
 * Line references are to the book converted to text with antiword (SCORM_1.2_RunTimeEnv.doc, sha256
 * 52ef9297...579a); see oracle/lms/README.md, "The stand-in LMS".
 *
 * Choices the book leaves open, made here and named so a reader can disagree:
 *   - LMSInitialize("") while initialized or finished: "false" and 101 (the book does not permit the call in
 *     either state but names no code for it).
 *   - Data calls after LMSFinish(""): "false"/"" and 301; the adapter is no longer initialized.
 *   - null or undefined arguments count as "" (LiveConnect passed a JavaScript null as "null", which ADL's
 *     own adapter accepted as empty).
 *   - lesson_mode "browse" never changes the status to "browsed" (the book says the LMS "may").
 */
import { DataModelInterface, SCODataManager } from "../../../src/datamodel/manager.ts";
import { DMErrorManager } from "../../../src/datamodel/errors.ts";
import { SCORTEDriver } from "../../../src/sco-rte/driver.ts";

export interface Learner {
  id: string;
  /** "last, first", as the book's student_name row asks */
  name: string;
  credit: "credit" | "no-credit";
  lessonMode: "normal" | "browse" | "review";
}

/** One launchable item: its identifier and the values its manifest gives (adlcp:*). */
export interface ItemSpec {
  id: string;
  launchData: string;
  masteryScore: string;
  maxTimeAllowed: string;
  timeLimitAction: string;
}

/**
 * Each switch breaks one LMS rule, so a run with it on shows which of ADL's checks catches that rule.
 * None is on in a clean run.
 */
export const FAULTS = {
  "entry-never-resume": "cmi.core.entry is never \"resume\", even after cmi.core.exit was \"suspend\"",
  "total-time-not-accumulated": "cmi.core.session_time is never added to cmi.core.total_time",
  "suspend-data-dropped": "cmi.suspend_data is not kept from one launch to the next",
  "location-dropped": "cmi.core.lesson_location is not kept from one launch to the next",
  "status-not-kept": "cmi.core.lesson_status goes back to \"not attempted\" on every launch",
  "no-301": "calls before LMSInitialize(\"\") succeed instead of failing with 301",
  "wrong-student-id": "cmi.core.student_id is not the ID the learner was enrolled with",
  "credit-ignored": "cmi.core.credit is \"credit\" for every learner",
  "mode-ignored": "cmi.core.lesson_mode is \"normal\" for every learner",
} as const;
export type Fault = keyof typeof FAULTS;

export type AdapterState = "not-initialized" | "initialized" | "finished";

export interface CallRecord {
  method: string;
  args: string[];
  returned: string;
  error: string;
}

interface ScoRecord {
  dm: SCODataManager;
  item: ItemSpec;
  learner: Learner;
  launches: number;
  /** cmi.core.entry for the next launch, decided when the last session ended */
  nextEntry: string;
}

const CS_PER_HOUR = 360000;

/**
 * A CMITimespan ("HHHH:MM:SS.SS": 2 to 4 hours digits, 2 minutes digits, 2 seconds digits with an optional
 * 1 or 2 digit fraction; 3.4.4, cmi.core.total_time "Format") in hundredths of a second, or null.
 */
export function timespanToCentis(s: string): number | null {
  const m = /^(\d{2,4}):(\d{2}):(\d{2})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const [h, min, sec] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (min > 59 || sec > 59) return null;
  const frac = m[4] === undefined ? 0 : Number(m[4].padEnd(2, "0"));
  return h * CS_PER_HOUR + min * 6000 + sec * 100 + frac;
}

/** Hundredths of a second as a CMITimespan: at least 2 hours digits, at most 4 (9999:59:59.99 is the cap). */
export function centisToTimespan(cs: number): string {
  const capped = Math.min(Math.max(0, Math.round(cs)), 9999 * CS_PER_HOUR + 59 * 6000 + 59 * 100 + 99);
  const h = Math.floor(capped / CS_PER_HOUR);
  const min = Math.floor((capped % CS_PER_HOUR) / 6000);
  const sec = Math.floor((capped % 6000) / 100);
  const frac = capped % 100;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(h)}:${two(min)}:${two(sec)}.${two(frac)}`;
}

/** total + session, both CMITimespans; an unreadable session time adds nothing. */
export function addTimespans(total: string, session: string): string {
  const t = timespanToCentis(total) ?? 0;
  const s = timespanToCentis(session);
  return centisToTimespan(t + (s ?? 0));
}

const asArg = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

export class StandInLms {
  private readonly records = new Map<string, ScoRecord>();
  private readonly err = new DMErrorManager();
  private readonly dmi = new DataModelInterface();
  private current: ScoRecord | null = null;
  private stateNow: AdapterState = "not-initialized";
  readonly calls: CallRecord[] = [];
  private readonly faults: ReadonlySet<Fault>;

  constructor(faults: ReadonlySet<Fault> = new Set()) {
    this.faults = faults;
  }

  get state(): AdapterState {
    return this.stateNow;
  }

  /** How many times this learner has launched this item. */
  launchCount(learnerId: string, itemId: string): number {
    return this.records.get(learnerId + "\u0000" + itemId)?.launches ?? 0;
  }

  /**
   * Starts a launch of the item for the learner. A session still open (the SCO never called LMSFinish) ends
   * first, as the book's rows say for "the user navigates away".
   */
  launch(learner: Learner, item: ItemSpec): void {
    if (this.stateNow === "initialized") this.endSession();
    const key = learner.id + "\u0000" + item.id;
    let rec = this.records.get(key);
    if (!rec) {
      const credit = this.faults.has("credit-ignored") ? "credit" : learner.credit;
      const mode = this.faults.has("mode-ignored") ? "normal" : learner.lessonMode;
      const id = this.faults.has("wrong-student-id") ? learner.id + "X" : learner.id;
      const dm = SCORTEDriver.initSCOData([
        id, learner.name, credit, mode, item.launchData, "", item.masteryScore, item.maxTimeAllowed, item.timeLimitAction,
      ]);
      // 3.4.4 cmi.core.total_time, LMS Behavior: "initialize this to "0000:00:00.00" upon initial launch"
      dm.core.total_time.setValue("0000:00:00.00");
      rec = { dm, item, learner, launches: 0, nextEntry: "ab-initio" };
      this.records.set(key, rec);
    } else {
      const core = rec.dm.core;
      core.entry.setValue(rec.nextEntry);
      if (this.faults.has("suspend-data-dropped")) rec.dm.suspend_data.suspend_data.setValue("");
      if (this.faults.has("location-dropped")) core.lesson_location.setValue("");
      if (this.faults.has("status-not-kept")) core.lesson_status.setValue("not attempted");
    }
    rec.launches++;
    this.current = rec;
    this.stateNow = "not-initialized";
  }

  /** The SCO's session ends: LMSFinish(""), or the SCO was left without it. */
  private endSession(): void {
    const rec = this.current;
    this.stateNow = "finished";
    if (!rec) return;
    const core = rec.dm.core;
    // 3.4.4 cmi.core.session_time / total_time: the last session_time set is added to total_time
    const session = core.session_time.getValue();
    if (session !== "" && !this.faults.has("total-time-not-accumulated")) {
      core.total_time.setValue(addTimespans(core.total_time.getValue(), session));
    }
    // 3.4.4 cmi.core.exit (with Addendum 6): "suspend" gives entry "resume" next time; anything else ""
    const exit = core.exit.getValue();
    rec.nextEntry = exit === "suspend" && !this.faults.has("entry-never-resume") ? "resume" : "";
    // 3.4.4 cmi.core.lesson_status: "not attempted" becomes "completed"; then, for credit, a mastery score
    // and a score.raw the SCO set decide "passed" or "failed" (no-credit: "no change to the lesson_status")
    const status = core.lesson_status.getValue();
    if (status === "not attempted") core.lesson_status.setValue("completed");
    const mastery = rec.dm.student_data.mastery_score.getValue();
    const raw = core.score.raw.getValue();
    if (core.credit.getValue() === "credit" && mastery !== "" && raw !== "") {
      core.lesson_status.setValue(Number(raw) >= Number(mastery) ? "passed" : "failed");
    }
    // write-only, per session: nothing carries over
    core.exit.setValue("");
    core.session_time.setValue("");
  }

  private record(method: string, args: unknown[], returned: string): string {
    this.calls.push({ method, args: args.map(asArg), returned, error: this.err.GetCurrentErrorCode() });
    return returned;
  }

  private ready(): boolean {
    return this.stateNow === "initialized" || (this.faults.has("no-301") && this.current !== null);
  }

  LMSInitialize(arg?: unknown): string {
    this.err.ClearCurrentErrorCode();
    if (asArg(arg) !== "") {
      this.err.SetCurrentErrorCode("201");
      return this.record("LMSInitialize", [arg], "false");
    }
    // 3.3.2.2: only "Not Initialized" permits LMSInitialize(""); "Finished" permits the error functions only
    if (this.stateNow !== "not-initialized" || this.current === null) {
      this.err.SetCurrentErrorCode("101");
      return this.record("LMSInitialize", [arg], "false");
    }
    this.stateNow = "initialized";
    return this.record("LMSInitialize", [arg], "true");
  }

  LMSFinish(arg?: unknown): string {
    this.err.ClearCurrentErrorCode();
    if (asArg(arg) !== "") {
      this.err.SetCurrentErrorCode("201");
      return this.record("LMSFinish", [arg], "false");
    }
    if (this.stateNow !== "initialized") {
      this.err.SetCurrentErrorCode("301");
      return this.record("LMSFinish", [arg], "false");
    }
    this.endSession();
    return this.record("LMSFinish", [arg], "true");
  }

  LMSGetValue(name?: unknown): string {
    this.err.ClearCurrentErrorCode();
    if (!this.ready()) {
      this.err.SetCurrentErrorCode("301");
      return this.record("LMSGetValue", [name], "");
    }
    return this.record("LMSGetValue", [name], this.dmi.processGet(asArg(name), this.current!.dm, this.err));
  }

  LMSSetValue(name?: unknown, value?: unknown): string {
    this.err.ClearCurrentErrorCode();
    if (!this.ready()) {
      this.err.SetCurrentErrorCode("301");
      return this.record("LMSSetValue", [name, value], "false");
    }
    this.dmi.processSet(asArg(name) + "," + asArg(value), this.current!.dm, this.err);
    return this.record("LMSSetValue", [name, value], this.err.GetCurrentErrorCode() === "0" ? "true" : "false");
  }

  LMSCommit(arg?: unknown): string {
    this.err.ClearCurrentErrorCode();
    if (asArg(arg) !== "") {
      this.err.SetCurrentErrorCode("201");
      return this.record("LMSCommit", [arg], "false");
    }
    if (!this.ready()) {
      this.err.SetCurrentErrorCode("301");
      return this.record("LMSCommit", [arg], "false");
    }
    return this.record("LMSCommit", [arg], "true");
  }

  /** 3.3.4 "API General Rules": the error functions do not reset the error code. */
  LMSGetLastError(): string {
    return this.record("LMSGetLastError", [], this.err.GetCurrentErrorCode());
  }

  LMSGetErrorString(code?: unknown): string {
    return this.record("LMSGetErrorString", [code], this.err.GetErrorDescription(asArg(code)));
  }

  LMSGetDiagnostic(arg?: unknown): string {
    const code = asArg(arg) === "" ? this.err.GetCurrentErrorCode() : asArg(arg);
    return this.record("LMSGetDiagnostic", [arg], this.err.GetErrorDiagnostic(code));
  }

  /** The eight functions as a window.API object, each bound to this LMS. */
  adapter(): Record<string, (...a: unknown[]) => string> {
    return {
      LMSInitialize: (a) => this.LMSInitialize(a),
      LMSFinish: (a) => this.LMSFinish(a),
      LMSGetValue: (a) => this.LMSGetValue(a),
      LMSSetValue: (a, b) => this.LMSSetValue(a, b),
      LMSCommit: (a) => this.LMSCommit(a),
      LMSGetLastError: () => this.LMSGetLastError(),
      LMSGetErrorString: (a) => this.LMSGetErrorString(a),
      LMSGetDiagnostic: (a) => this.LMSGetDiagnostic(a),
    };
  }
}
