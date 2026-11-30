/** Port of org.adl.testsuite.rte.sco.SCOSession: what the SCO called and whether each call succeeded. */

const MANDATORY_ELEMENTS = new Set(
  [
    "cmi.core._children",
    "cmi.core.student_id",
    "cmi.core.student_name",
    "cmi.core.lesson_location",
    "cmi.core.credit",
    "cmi.core.lesson_status",
    "cmi.core.entry",
    "cmi.core.score._children",
    "cmi.core.score.raw",
    "cmi.core.total_time",
    "cmi.core.exit",
    "cmi.core.session_time",
    "cmi.suspend_data",
    "cmi.launch_data",
  ].map((s) => s.toLowerCase()),
);

/** Java Vector.contains on Strings (exact equals). */
function addUnique(list: string[], s: string): void {
  if (!list.includes(s)) list.push(s);
}

export class SCOSession {
  private scoRTE1 = false;
  private scoRTE2 = false;
  private scoRTE3 = false;
  private lmsInitializeCalled = false;
  private lmsFinishedCalled = false;
  private lmsGetValueCalled: boolean[] = [];
  private lmsSetValueCalled: boolean[] = [];
  private lmsCommitCalled: boolean[] = [];
  private lmsGetLastErrorCalled: boolean[] = [];
  private lmsGetErrorStringCalled: boolean[] = [];
  private lmsGetDiagnosticCalled: boolean[] = [];
  private executionStateCalled = false;
  private dataTransferCalled = false;
  private stateManagementCalled = false;
  private findAPI = false;
  private lmsInitializeStatus = true;
  private lmsFinishStatus = true;
  private lmsGetValueStatus: boolean[] = [];
  private lmsSetValueStatus: boolean[] = [];
  private lmsCommitStatus: boolean[] = [];
  private lmsGetLastErrorStatus: boolean[] = [];
  private lmsGetErrorStringStatus: boolean[] = [];
  private lmsGetDiagnosticStatus: boolean[] = [];
  private errors = 0;
  private dmElementsSupported: string[] = [];
  private dataTransferCallsSupported: string[] = [];
  private stateManagementCallsSupported: string[] = [];

  lmsInitializedCalled(): void {
    this.lmsInitializeCalled = true;
  }
  lmsFinishCalled(): void {
    this.lmsFinishedCalled = true;
  }
  lmsGetValueCalledMark(): void {
    this.lmsGetValueCalled.push(true);
  }
  lmsSetValueCalledMark(): void {
    this.lmsSetValueCalled.push(true);
  }
  lmsCommitCalledMark(): void {
    this.lmsCommitCalled.push(true);
  }
  lmsGetLastErrorCalledMark(): void {
    this.lmsGetLastErrorCalled.push(true);
  }
  lmsGetErrorStringCalledMark(): void {
    this.lmsGetErrorStringCalled.push(true);
  }
  lmsGetDiagnosticCalledMark(): void {
    this.lmsGetDiagnosticCalled.push(true);
  }
  setInitializeStatus(): void {
    this.lmsInitializeStatus = false;
  }
  setFinishStatus(): void {
    this.lmsFinishStatus = false;
  }
  setGetValueStatus(b: boolean): void {
    this.lmsGetValueStatus.push(b);
  }
  setSetValueStatus(b: boolean): void {
    this.lmsSetValueStatus.push(b);
  }
  setCommitStatus(b: boolean): void {
    this.lmsCommitStatus.push(b);
  }
  setGetLastErrorStatus(b: boolean): void {
    this.lmsGetLastErrorStatus.push(b);
  }
  setGetErrorStringStatus(b: boolean): void {
    this.lmsGetErrorStringStatus.push(b);
  }
  setGetDiagnosticStatus(b: boolean): void {
    this.lmsGetDiagnosticStatus.push(b);
  }

  calledOtherAPIs(): boolean {
    return this.calledDataTransfer() || this.calledStateManagment();
  }
  calledDataTransfer(): boolean {
    return !(this.lmsGetValueCalled.length === 0 && this.lmsSetValueCalled.length === 0 && this.lmsCommitCalled.length === 0);
  }
  calledStateManagment(): boolean {
    return !(
      this.lmsGetLastErrorCalled.length === 0 &&
      this.lmsGetErrorStringCalled.length === 0 &&
      this.lmsGetDiagnosticCalled.length === 0
    );
  }
  isLMSFinished(): boolean {
    return this.lmsFinishedCalled;
  }
  isLMSInitialized(): boolean {
    return this.lmsInitializeCalled;
  }
  setFindAPI(): void {
    this.findAPI = true;
  }
  getStateManagement(): boolean {
    return this.stateManagementCalled;
  }
  supportsMinAPI(): boolean {
    return this.findAPI && this.lmsInitializeCalled && this.lmsInitializeStatus && this.lmsFinishedCalled && this.lmsFinishStatus;
  }
  supportsFindAPI(): boolean {
    return this.findAPI;
  }
  supportsExecutionState(): boolean {
    return this.lmsInitializeStatus && this.lmsFinishStatus;
  }
  supportsDataTransfer(): boolean {
    const allTrue = (called: boolean[], status: boolean[]) => called.length === 0 || status.every((b) => b);
    return (
      allTrue(this.lmsCommitCalled, this.lmsCommitStatus) &&
      allTrue(this.lmsGetValueCalled, this.lmsGetValueStatus) &&
      allTrue(this.lmsSetValueCalled, this.lmsSetValueStatus)
    );
  }
  supportsStateManagement(): boolean {
    const allTrue = (called: boolean[], status: boolean[]) => called.length === 0 || status.every((b) => b);
    return (
      allTrue(this.lmsGetLastErrorCalled, this.lmsGetLastErrorStatus) &&
      allTrue(this.lmsGetErrorStringCalled, this.lmsGetErrorStringStatus) &&
      allTrue(this.lmsGetDiagnosticCalled, this.lmsGetDiagnosticStatus)
    );
  }
  setError(): void {
    this.errors++;
  }
  getErrors(): number {
    return this.errors;
  }
  isDMElementsUsed(): boolean {
    return this.dmElementsSupported.length > 0;
  }
  /**
   * Quirk: when an element was used but LMSGetValue was called with an empty status list
   * (impossible in practice) the loop leaves the flag false; ported literally.
   */
  isDataModelConformant(): boolean {
    let set = false;
    let get = false;
    if (this.dmElementsSupported.length > 0) {
      if (this.lmsGetValueCalled.length > 0) {
        for (const b of this.lmsGetValueStatus) {
          if (!b) {
            get = false;
            break;
          }
          get = true;
        }
      } else {
        get = true;
      }
      if (this.lmsSetValueCalled.length > 0) {
        for (const b of this.lmsSetValueStatus) {
          if (!b) {
            set = false;
            break;
          }
          set = true;
        }
      } else {
        set = true;
      }
    }
    return get && set;
  }
  setDataModel(name: string): void {
    if (MANDATORY_ELEMENTS.has(name.toLowerCase())) this.scoRTE2 = true;
    else this.scoRTE3 = true;
    addUnique(this.dmElementsSupported, name);
  }
  isSCORTE1(): boolean {
    return this.scoRTE1;
  }
  isSCORTE2(): boolean {
    return this.scoRTE2;
  }
  isSCORTE3(): boolean {
    return this.scoRTE3;
  }
  getDataModelItems(): string[] {
    return [...this.dmElementsSupported];
  }
  getDataTransferCalls(): string[] {
    return [...this.dataTransferCallsSupported];
  }
  getStateMgmtCalls(): string[] {
    return [...this.stateManagementCallsSupported];
  }
  setDataTransferCall(s: string): void {
    addUnique(this.dataTransferCallsSupported, s);
  }
  setStateMgmtCall(s: string): void {
    addUnique(this.stateManagementCallsSupported, s);
  }
  clearSession(): void {
    Object.assign(this, new SCOSession());
  }
}
