/** Port of org.adl.testsuite.rte.sco.SCOConformanceReporter: writes the final verdict after LMSFinish. */
import type { SCOSession } from "./session.ts";
import { LogType, type LogSink } from "./log.ts";

const IND1 = "&nbsp;".repeat(6);
const IND2 = "&nbsp;".repeat(12);
const IND3 = "&nbsp;".repeat(16);

export type ScoVerdict =
  | "SCO-RTE1"
  | "SCO-RTE1+Mandatory and Optional"
  | "SCO-RTE1+Mandatory"
  | "SCO-RTE1+Optional"
  | "NON-CONFORMANT"
  | "CONFORMANT-UNLABELED";

export class SCOConformanceReporter {
  private readonly session: SCOSession;
  private readonly write: (type: string, msg: string) => void;

  constructor(session: SCOSession, sink: LogSink) {
    this.session = session;
    this.write = (type, message) => sink({ type: type as (typeof LogType)[keyof typeof LogType], message });
  }

  supportsAPI(): boolean {
    let dt = true;
    let sm = true;
    if (this.session.calledDataTransfer() && !this.session.supportsDataTransfer()) dt = false;
    if (this.session.calledStateManagment() && !this.session.supportsStateManagement()) sm = false;
    return dt && sm;
  }

  /** Writes the report and returns the verdict it expressed. */
  reportConformance(): ScoVerdict {
    let verdict: ScoVerdict = "NON-CONFORMANT";
    let apiOk = true;
    const minApi = this.session.supportsMinAPI();
    if (this.session.calledOtherAPIs()) apiOk = this.supportsAPI();
    const dmUsed = this.session.isDMElementsUsed();
    let dmOk = dmUsed;
    if (dmUsed) dmOk = this.session.isDataModelConformant();

    if (minApi && apiOk) {
      if (!dmUsed) {
        this.write(LogType.CONFORMANT, "SCORM 1.2 Run-Time Environment Conformant");
        this.write(LogType.CONFORMANT, IND1 + "SCO-RTE1");
        verdict = "SCO-RTE1";
      } else if (dmUsed && dmOk) {
        let label = "";
        this.write(LogType.CONFORMANT, "SCORM 1.2 Run-Time Environment Conformant");
        if (this.session.isSCORTE2() && this.session.isSCORTE3()) label = "SCO-RTE1+Mandatory and Optional";
        else if (this.session.isSCORTE2()) label = "SCO-RTE1+Mandatory";
        else if (this.session.isSCORTE3()) label = "SCO-RTE1+Optional";
        this.write(LogType.CONFORMANT, label === "" ? "" : IND1 + label);
        verdict = label === "" ? "CONFORMANT-UNLABELED" : (label as ScoVerdict);
      }
      this.write(LogType.INFO, "Features Supported:");
      this.write(LogType.INFO, "API Support");
      this.write(LogType.PASSED, IND1 + "Find an LMS provided API Adapter");
      this.write(LogType.INFO, IND1 + "Execution State:");
      this.write(LogType.PASSED, IND2 + "LMSInitialize()");
      this.write(LogType.PASSED, IND2 + "LMSFinish()");
      if (apiOk) {
        if (this.session.supportsDataTransfer()) {
          this.write(LogType.INFO, IND1 + "Data Transfer:");
          const calls = this.session.getDataTransferCalls();
          if (calls.length > 0) for (const c of calls) this.write(LogType.PASSED, IND2 + c);
          else this.write(LogType.OTHER, IND3 + "None Supported");
        }
        if (this.session.supportsStateManagement()) {
          this.write(LogType.INFO, IND1 + "State Management:");
          const calls = this.session.getStateMgmtCalls();
          if (calls.length > 0) for (const c of calls) this.write(LogType.PASSED, IND2 + c);
          else this.write(LogType.OTHER, IND3 + "None Supported");
        }
      }
      if (dmUsed && dmOk) {
        this.write(LogType.INFO, "Data Model Support");
        this.write(LogType.PASSED, IND1 + "SCORM Run-Time Environment Data Model");
        for (const item of this.session.getDataModelItems()) this.write(LogType.PASSED, IND2 + item);
      } else if (dmUsed && !dmOk) {
        this.write(LogType.TERMINATE, "<br />NON-CONFORMANT Sharable Content Object");
        verdict = "NON-CONFORMANT";
      }
    } else {
      this.write(LogType.TERMINATE, "NON-CONFORMANT Sharable Content Object");
    }
    this.write(LogType.OTHER, "");
    this.write(LogType.OTHER, "==========================================");
    this.write(LogType.OTHER, "");
    return verdict;
  }
}
