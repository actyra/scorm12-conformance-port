/**
 * Port of org.adl.testsuite.rte.sco.SCORTEDriver - the SCORM 1.2 API Adapter that tests a SCO.
 *
 * The Java applet's browser plumbing is replaced by an injected host:
 *   JSObject.call("launchSCO", ...)      -> host.launchSCO(url, errors)
 *   JSObject.call("terminateTest", ...)  -> host.terminateTest(code)
 *   LogWriterLocal.writeMsg(type, msg)   -> host.log({type, message})
 *   Timer thread on Calendar.SECOND      -> host.setTimeout (real elapsed time; see note below)
 * Every API method, message string and session update is otherwise ported statement by statement.
 */
import { DMErrorManager } from "../datamodel/errors.ts";
import { CMIRequest } from "../datamodel/request.ts";
import { DataModelInterface, SCODataManager } from "../datamodel/manager.ts";
import { CMIComments, CMICommentsFromLms, CMICore, CMILaunchData, CMIScore, CMIStudentData, CMIStudentPreference, CMISuspendData } from "../datamodel/categories.ts";
import { javaSubstring, javaValueOf, parseJavaInt, isJava } from "../java/runtime.ts";
import { SCOSession } from "./session.ts";
import { SCOConformanceReporter, type ScoVerdict } from "./reporter.ts";
import { LogType, type LogSink } from "./log.ts";

export const SUITE_VERSION = { scorm: "Version 1.2", testsuite: "Version 1.2.7", jar: "Self Test" } as const;

/** The nine learner/launch values the original test form collected (startTest arguments 4..12). */
export interface ScoTestConfig {
  studentId: string;
  studentName: string;
  credit: string;
  lessonMode: string;
  launchData: string;
  commentsFromLms: string;
  masteryScore: string;
  maxTimeAllowed: string;
  timeLimitAction: string;
}

export interface ScoRteHost {
  log: LogSink;
  launchSCO(url: string, errorCount: string): void;
  terminateTest(code: string): void;
  /** Defaults to globalThis.setTimeout / clearTimeout. */
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
}

const NUM_SCO = 20;

/** LiveConnect String conversion of a JavaScript argument. */
function toJavaString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return typeof v === "string" ? v : String(v);
}

export class SCORTEDriver {
  private readonly host: ScoRteHost;
  private readonly scoData: SCODataManager[] = [];
  private readonly launchLines: string[] = new Array<string>(NUM_SCO).fill("");
  private readonly currentSCO = 0;
  private readonly errorManager = new DMErrorManager();
  private lmsInitializedFlag = false;
  private timeOutPeriod = 0;
  private timer: unknown = undefined;
  private readonly session = new SCOSession();
  /** Last verdict written by the reporter (null until LMSFinish succeeds). */
  verdict: ScoVerdict | null = null;

  constructor(host: ScoRteHost) {
    this.host = host;
  }

  private writeMsg(type: string, message: string): void {
    this.host.log({ type: type as (typeof LogType)[keyof typeof LogType], message });
  }

  /** startTest(launchLine, timeoutSeconds, ...9 learner values) */
  startTest(launchLine: string, timeoutSeconds: string, cfg: ScoTestConfig): void {
    const values = [
      cfg.studentId,
      cfg.studentName,
      cfg.credit,
      cfg.lessonMode,
      cfg.launchData,
      cfg.commentsFromLms,
      cfg.masteryScore,
      cfg.maxTimeAllowed,
      cfg.timeLimitAction,
    ];
    this.writeMsg(LogType.INFO, "Starting " + SUITE_VERSION.jar + "<br />");
    this.writeMsg(LogType.INFO, "Loading the Sharable Content Object");
    this.launchLines[0] = launchLine;
    try {
      this.timeOutPeriod = parseJavaInt(timeoutSeconds);
    } catch (e) {
      if (!isJava(e, "NumberFormatException")) throw e;
      this.writeMsg(LogType.WARNING, "Invalid Timeout Period: " + timeoutSeconds);
      this.writeMsg(LogType.INFO, "Aborting the test");
      this.abortTest();
    }
    this.setupDataModel(values);
    this.launchSCO(this.launchLines[this.currentSCO]);
  }

  /** Builds the data model exactly as initSCOData() did (also usable without launching). */
  setupDataModel(values: string[]): void {
    this.scoData.length = 0;
    for (let i = 0; i < NUM_SCO; i++) this.scoData.push(SCORTEDriver.initSCOData(values));
  }

  static initSCOData(v: string[]): SCODataManager {
    const dm = new SCODataManager();
    const score = new CMIScore();
    score.raw.setValue("");
    score.max.setValue("");
    score.min.setValue("");
    const core = new CMICore();
    core.student_id.setValue(v[0]);
    core.student_name.setValue(v[1]);
    core.lesson_location.setValue("");
    core.credit.setValue(v[2]);
    core.lesson_status.setValue("not attempted");
    core.entry.setValue("ab-initio");
    core.total_time.setValue("00:00:00.0");
    core.lesson_mode.setValue(v[3]);
    core.exit.setValue("");
    core.score.raw.setValue(score.raw.getValue());
    core.score.min.setValue(score.min.getValue());
    core.score.max.setValue(score.max.getValue());
    dm.core = core;
    const sd = new CMISuspendData();
    sd.suspend_data.setValue("");
    dm.suspend_data = sd;
    const ld = new CMILaunchData();
    ld.launch_data.setValue(v[4]);
    dm.launch_data = ld;
    const cfl = new CMICommentsFromLms();
    cfl.comments_from_lms.setValue(v[5]);
    dm.comments_from_lms = cfl;
    dm.comments = new CMIComments();
    const stud = new CMIStudentData();
    stud.mastery_score.setValue(v[6]);
    stud.max_time_allowed.setValue(v[7]);
    stud.time_limit_action.setValue(v[8]);
    dm.student_data = stud;
    const pref = new CMIStudentPreference();
    pref.audio.setValue("0");
    pref.language.setValue("");
    pref.speed.setValue("0");
    pref.text.setValue("0");
    dm.student_preference = pref;
    return dm;
  }

  /**
   * Original: compared Calendar.SECOND readings once per second, so periods of 60s or more never
   * expired reliably. The port measures real elapsed time; the configured period is honored as written.
   */
  private launchSCO(url: string): void {
    this.session.clearSession();
    this.host.launchSCO(url, String(this.session.getErrors()));
    const st = this.host.setTimeout ?? ((fn: () => void, ms: number) => globalThis.setTimeout(fn, ms));
    this.timer = st(() => {
      if (!this.lmsInitializedFlag) {
        this.writeMsg(LogType.FAILED, "Time out exceeded");
        this.writeMsg(LogType.FAILED, "LMSInitialize() never invoked");
        this.abortTest();
      }
    }, (this.timeOutPeriod + 1) * 1000);
  }

  private cancelTimer(): void {
    if (this.timer === undefined) return;
    const ct = this.host.clearTimeout ?? ((h: unknown) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>));
    ct(this.timer);
    this.timer = undefined;
  }

  abortTest(): void {
    this.writeMsg(LogType.TERMINATE, "Sharable Content Object is Non-Conformant");
    this.host.terminateTest("1");
  }

  private checkInitialization(): boolean {
    const b = this.lmsInitializedFlag;
    if (!b) this.errorManager.SetCurrentErrorCode("301");
    return b;
  }

  private shallProceed(kind: "ExecutionState" | "DataTransfer" | "StateManagement"): boolean {
    if (this.checkInitialization()) return !this.session.isLMSFinished();
    if (kind === "StateManagement") {
      this.errorManager.SetCurrentErrorCode("0");
      return true;
    }
    this.errorManager.SetCurrentErrorCode("301");
    return false;
  }

  LMSInitialize(arg: unknown): string {
    const s = toJavaString(arg);
    this.errorManager.ClearCurrentErrorCode();
    this.writeMsg(LogType.INFO, "SCO is searching for the API Adapter");
    this.writeMsg(LogType.PASSED, "SCO was able to find the API Adapter");
    this.writeMsg(LogType.OTHER, "");
    this.session.setFindAPI();
    this.writeMsg(LogType.INFO, "LMSInitialize() has been invoked");
    let result = "false";
    const v = javaValueOf(s);
    if (v === "null" || v === "") {
      if (!this.session.isLMSInitialized()) {
        this.lmsInitializedFlag = true;
        this.cancelTimer();
        this.session.lmsInitializedCalled();
        this.writeMsg(LogType.PASSED, "LMSInitialize() finished successfully<BR>");
        result = "true";
      } else {
        this.errorManager.SetCurrentErrorCode("101");
        this.writeMsg(LogType.OTHER, "***************************");
        this.writeMsg(LogType.FAILED, "LMS was ALREADY initialized");
        this.writeMsg(LogType.FAILED, "Invalid call to LMSInitialize()");
        this.writeMsg(LogType.OTHER, "***************************");
        this.session.setError();
        this.session.setInitializeStatus();
      }
    } else {
      this.errorManager.SetCurrentErrorCode("201");
      this.writeMsg(LogType.OTHER, "******************************************");
      this.writeMsg(LogType.FAILED, "LMS was NOT initialized");
      this.writeMsg(LogType.FAILED, "Invalid argument passed to LMSInitialize()");
      this.writeMsg(LogType.FAILED, "Argument received: " + javaValueOf(s));
      this.writeMsg(LogType.OTHER, "******************************************");
      this.session.setError();
      this.session.setInitializeStatus();
    }
    return result;
  }

  LMSFinish(arg: unknown): string {
    const s = toJavaString(arg);
    this.errorManager.ClearCurrentErrorCode();
    this.writeMsg(LogType.INFO, "LMSFinish() has been invoked");
    let result = "false";
    const v = javaValueOf(s);
    if (v === "null" || v === "") {
      if (this.shallProceed("ExecutionState")) {
        this.session.lmsFinishCalled();
        this.writeMsg(LogType.PASSED, "LMSFinish() finished successfully");
        this.writeMsg(LogType.OTHER, "");
        this.writeMsg(LogType.INFO, "SCO is no longer initialized<BR>");
        result = "true";
        const errors = "" + this.session.getErrors();
        this.verdict = new SCOConformanceReporter(this.session, this.host.log).reportConformance();
        this.lmsInitializedFlag = false;
        this.host.terminateTest(errors);
      } else {
        this.writeMsg(LogType.OTHER, "*************************************");
        this.writeMsg(LogType.TERMINATE, "LMS not initialized");
        this.writeMsg(LogType.TERMINATE, "Invalid LMSFinish() call");
        this.writeMsg(LogType.TERMINATE, "SCO invoked API calls out of order");
        this.writeMsg(LogType.OTHER, "*************************************");
        this.session.setError();
        this.session.setFinishStatus();
        this.writeMsg(LogType.TERMINATE, "NON-CONFORMANT Sharable Content Object");
      }
    } else {
      this.errorManager.SetCurrentErrorCode("201");
      this.writeMsg(LogType.OTHER, "**************************************");
      this.writeMsg(LogType.FAILED, "LMSFinish() was NOT successful");
      this.writeMsg(LogType.FAILED, "Invalid argument passed to LMSFinish()");
      this.writeMsg(LogType.FAILED, "Argument received: " + javaValueOf(s));
      this.writeMsg(LogType.INFO, "LMS still initialized");
      this.writeMsg(LogType.OTHER, "**************************************");
      this.session.setError();
      this.session.setFinishStatus();
    }
    return result;
  }

  LMSGetValue(arg: unknown): string {
    const name = toJavaString(arg);
    this.errorManager.ClearCurrentErrorCode();
    this.writeMsg(LogType.INFO, "LMSGetValue(" + javaValueOf(name) + ") has been invoked");
    let out = "";
    this.session.lmsGetValueCalledMark();
    if (this.shallProceed("DataTransfer")) {
      const req = new CMIRequest(name, true);
      const dm = this.scoData[this.currentSCO];
      out = new DataModelInterface().processGet(name, dm, this.errorManager);
      const code = this.errorManager.GetCurrentErrorCode();
      if (code === "0") {
        this.writeMsg(LogType.INFO, "Value returned from LMS: [" + out + "]");
        this.writeMsg(LogType.PASSED, "LMSGetValue() finished successfully<BR>");
        this.session.setGetValueStatus(true);
        if (req.getModel().toLowerCase() === "cmi" && req.getModel().length === 3) this.session.setDataModel(name as string);
        this.session.setDataTransferCall("LMSGetValue()");
      } else if (code === "201") {
        this.writeMsg(LogType.WARNING, "Data Model Not Supported By SCORM");
        this.writeMsg(LogType.WARNING, "LMSGetValue(" + javaValueOf(name) + ")");
        this.writeMsg(LogType.WARNING, "Return Value: [" + out + "]");
      } else {
        this.writeMsg(LogType.OTHER, "***********************");
        this.writeMsg(LogType.FAILED, "LMSGetValue() failed");
        this.writeMsg(LogType.FAILED, this.errorManager.GetErrorDescription(code));
        this.writeMsg(LogType.FAILED, "Value returned from LMS: [" + out + "]");
        this.writeMsg(LogType.OTHER, "***********************");
        this.session.setError();
        this.session.setGetValueStatus(false);
      }
    } else {
      this.writeMsg(LogType.OTHER, "*************************************");
      this.writeMsg(LogType.TERMINATE, "LMS not initialized");
      this.writeMsg(LogType.TERMINATE, "Invalid LMSGetValue() call");
      this.writeMsg(LogType.TERMINATE, "SCO invoked API calls out of order");
      this.writeMsg(LogType.OTHER, "*************************************");
      this.session.setError();
      this.session.setGetValueStatus(false);
      this.writeMsg(LogType.TERMINATE, "NON-CONFORMANT Sharable Content Object");
    }
    return out;
  }

  LMSSetValue(argName: unknown, argValue: unknown): string {
    const name = toJavaString(argName);
    const rawValue = toJavaString(argValue);
    let result = "false";
    this.errorManager.ClearCurrentErrorCode();
    this.session.lmsSetValueCalledMark();
    const v4 = javaValueOf(rawValue);
    const value = v4 === "null" ? "" : v4;
    this.writeMsg(LogType.INFO, "LMSSetValue(" + javaValueOf(name) + "," + value + ") has been invoked");
    if (this.shallProceed("DataTransfer")) {
      const combined = javaValueOf(name) + "," + value;
      new DataModelInterface().processSet(combined, this.scoData[this.currentSCO], this.errorManager);
      const code = this.errorManager.GetCurrentErrorCode();
      if (code === "0") {
        this.writeMsg(LogType.PASSED, "LMSSetValue() finished successfully<BR>");
        result = "true";
        const prefix = javaSubstring(combined, 0, 4);
        this.session.setSetValueStatus(true);
        if (prefix === "cmi.") this.session.setDataModel(javaValueOf(name));
        this.session.setDataTransferCall("LMSSetValue()");
      } else if (code === "201") {
        const prefix = javaSubstring(combined, 0, 4);
        if (prefix !== "cmi.") {
          this.writeMsg(LogType.WARNING, "Data Model Not Supported By SCORM");
          this.writeMsg(LogType.WARNING, "LMSSetValue(" + javaValueOf(name) + ")");
          this.writeMsg(LogType.WARNING, "Return Value: [" + result + "]");
        } else {
          this.writeMsg(LogType.FAILED, "LMSSetValue() call was NOT successful");
          this.writeMsg(LogType.FAILED, "LMSSetValue(" + javaValueOf(name) + ")");
          this.writeMsg(LogType.FAILED, "Return Value: [" + result + "]");
        }
        result = "false";
      } else {
        const desc = this.errorManager.GetErrorDescription(code);
        this.writeMsg(LogType.OTHER, "***********************");
        this.writeMsg(LogType.FAILED, "LMSSetValue() call was NOT successful");
        this.session.setError();
        this.session.setSetValueStatus(false);
        this.writeMsg(LogType.FAILED, desc);
        this.writeMsg(LogType.OTHER, "***********************");
      }
    } else {
      this.writeMsg(LogType.OTHER, "*************************************");
      this.writeMsg(LogType.TERMINATE, "LMS not initialized");
      this.writeMsg(LogType.TERMINATE, "Invalid LMSSetValue() call");
      this.writeMsg(LogType.TERMINATE, "SCO invoked API calls out of order");
      this.writeMsg(LogType.OTHER, "*************************************");
      this.session.setError();
      this.session.setSetValueStatus(false);
      this.writeMsg(LogType.TERMINATE, "NON-CONFORMANT Sharable Content Object");
    }
    return result;
  }

  LMSCommit(arg: unknown): string {
    const s = toJavaString(arg);
    this.errorManager.ClearCurrentErrorCode();
    this.writeMsg(LogType.INFO, "LMSCommit() has been invoked");
    this.session.lmsCommitCalledMark();
    let result = "false";
    const v = javaValueOf(s);
    if (v === "null" || v === "") {
      if (this.shallProceed("DataTransfer")) {
        this.writeMsg(LogType.PASSED, "LMSCommit() finished successfully<BR>");
        this.session.setCommitStatus(true);
        this.session.setDataTransferCall("LMSCommit()");
        result = "true";
      } else {
        this.writeMsg(LogType.OTHER, "*************************************");
        this.writeMsg(LogType.TERMINATE, "LMS Not initialized");
        this.writeMsg(LogType.TERMINATE, "SCO invoked API calls out of order");
        this.writeMsg(LogType.OTHER, "*************************************");
        this.session.setError();
        this.session.setCommitStatus(false);
      }
    } else {
      this.errorManager.SetCurrentErrorCode("201");
      this.writeMsg(LogType.OTHER, "**************************************");
      this.writeMsg(LogType.FAILED, "LMSCommit() was NOT successful");
      this.writeMsg(LogType.FAILED, "Invalid argument passed to LMSCommit()");
      this.writeMsg(LogType.FAILED, "Argument received: " + javaValueOf(s));
      this.writeMsg(LogType.OTHER, "**************************************");
      this.session.setError();
      this.session.setCommitStatus(false);
    }
    return result;
  }

  LMSGetLastError(): string {
    this.session.lmsGetLastErrorCalledMark();
    this.writeMsg(LogType.INFO, "LMSGetLastError() has been invoked");
    const code = this.errorManager.GetCurrentErrorCode();
    this.writeMsg(LogType.INFO, "Last Error: " + code);
    this.writeMsg(LogType.PASSED, "LMSGetLastError() finished successfully<BR>");
    this.session.setStateMgmtCall("LMSGetLastError()");
    this.session.setGetLastErrorStatus(true);
    return code;
  }

  LMSGetErrorString(arg: unknown): string {
    const code = toJavaString(arg);
    let out: string;
    this.session.lmsGetErrorStringCalledMark();
    this.writeMsg(LogType.INFO, "LMSGetErrorString() has been invoked");
    if (this.errorManager.isValidErrorCode(code)) {
      out = this.errorManager.GetErrorDescription(code);
      this.writeMsg(LogType.INFO, "Error String: " + out);
      this.writeMsg(LogType.PASSED, "LMSGetErrorString() finished successfully<BR>");
      this.session.setGetErrorStringStatus(true);
      this.session.setStateMgmtCall("LMSGetErrorString()");
    } else {
      out = "101";
      this.session.setError();
      this.writeMsg(LogType.INFO, "Error String: " + out);
      this.writeMsg(LogType.FAILED, "LMSGetErrorString() was passed an invalid");
      this.writeMsg(LogType.FAILED, "Error Code: " + javaValueOf(code) + " not recognized<BR>");
      this.session.setGetErrorStringStatus(false);
    }
    return out;
  }

  LMSGetDiagnostic(arg: unknown): string {
    const s = toJavaString(arg);
    let out: string;
    this.session.lmsGetDiagnosticCalledMark();
    const v = javaValueOf(s);
    this.writeMsg(LogType.INFO, "LMSGetDiagnostic() has been invoked");
    if (v === "null" || v === "") {
      const code = this.LMSGetLastError();
      out = this.errorManager.GetErrorDiagnostic(code);
      this.session.setStateMgmtCall("LMSGetDiagnostic()");
      this.session.setGetDiagnosticStatus(true);
      this.writeMsg(LogType.INFO, "Diagnostic Info: " + out);
      this.writeMsg(LogType.PASSED, "LMSGetDiagnostic() finished successfully<BR>");
    } else if (!this.errorManager.isValidErrorCode(v)) {
      out = "101";
      this.session.setError();
      this.writeMsg(LogType.INFO, "Error String: " + out);
      this.writeMsg(LogType.FAILED, "LMSGetDiagnostic() was passed an invalid");
      this.writeMsg(LogType.FAILED, "Error Code: " + v + " not recognized<BR>");
      this.session.setGetDiagnosticStatus(false);
    } else {
      out = this.errorManager.GetErrorDiagnostic(v);
      this.session.setStateMgmtCall("LMSGetDiagnostic()");
      this.session.setGetDiagnosticStatus(true);
      this.writeMsg(LogType.INFO, "Diagnostic Info: " + out);
      this.writeMsg(LogType.PASSED, "LMSGetDiagnostic() finished successfully<BR>");
    }
    return out;
  }

  /** The current error code without the logging side effects of LMSGetLastError(). */
  peekErrorCode(): string {
    return this.errorManager.GetCurrentErrorCode();
  }

  /** Read-only view for harnesses and the oracle comparison. */
  sessionSnapshot(): { errors: number; minApi: boolean; dmItems: string[]; dataTransfer: string[]; stateMgmt: string[] } {
    return {
      errors: this.session.getErrors(),
      minApi: this.session.supportsMinAPI(),
      dmItems: this.session.getDataModelItems(),
      dataTransfer: this.session.getDataTransferCalls(),
      stateMgmt: this.session.getStateMgmtCalls(),
    };
  }
}
