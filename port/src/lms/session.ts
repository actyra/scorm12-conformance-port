/**
 * Port of the LMS test's session and applet logic: org.adl.testsuite.rte.lms.LMSRTESession, LMSRTESco,
 * LMSRTEStudent, LMSRTESessionInterface and LMSRTEApplet (all but the applet's Java plug-in plumbing), and the
 * message format of org.adl.util.LogWriter.
 *
 * What the original kept in places the port cannot reach is passed in:
 *  - the session file "\lmsrte" (Java serialization) is a SessionStore; reading it may fail, and then, as in
 *    the original, the applet carries on with a fresh default session;
 *  - the applet's static fields (sessionInitialized, shared by every applet of one Java runtime) are an
 *    AppletRuntime;
 *  - the TCP log connection to port 8083 is a LogSink, which receives each line the original sent.
 *
 * Checked against the original under jjs (oracle/lms/session-oracle.js, test/lms-session.test.ts).
 */
import { TypeVerifier } from "./type-verifier.ts";
import { throwJava } from "../java/runtime.ts";

const COURSE_ONE_SCOS = 9;
const COURSE_TWO_SCOS = 3;

/** a Java array read: an index outside it throws ArrayIndexOutOfBoundsException */
function at<T>(a: T[], n: number): T {
  if (!Number.isInteger(n) || n < 0 || n >= a.length) throwJava("ArrayIndexOutOfBoundsException", String(n));
  return a[n]!;
}

export class LMSRTESco {
  scoCPMasteryScore = "";
  scoCPLaunchData = "";
  scoCPMaxTimeAllowed = "";
  scoCPTimeLimitAction = "";
  scoStatus: string | null = "incomplete";
  scoLaunchCount = 0;
}

export class LMSRTEStudent {
  studentName: string | null = "";
  studentId: string | null = "";
  isRegistered = false;
}

/** the session's data, as the original serialized it; the field names are the original's */
export class LMSRTESession {
  sessionCompleted = false;
  courseOneSCOs: LMSRTESco[];
  courseTwoSCOs: LMSRTESco[];
  students: LMSRTEStudent[];
  currentStudentIndex = -1;
  courseOneCPImport = false;
  courseTwoCPImport = false;
  claimCreditSupport = false;
  claimModeSupport = false;
  courseOneCurrentSCOIndex = -1;
  courseTwoCurrentSCOIndex = -1;
  apiConformant = true;
  launchConformant = false;
  dmMandatory = true;
  dmSomeOptional = false;
  dmAllOptional = true;

  constructor() {
    this.courseOneSCOs = Array.from({ length: COURSE_ONE_SCOS }, () => new LMSRTESco());
    const one = this.courseOneSCOs;
    one[0]!.scoCPLaunchData = "SCO1LaunchData";
    one[4]!.scoCPLaunchData = "SCO5 Launch Data";
    one[4]!.scoCPMasteryScore = "80";
    one[4]!.scoCPMaxTimeAllowed = "00:00:05";
    one[4]!.scoCPTimeLimitAction = "continue,message";
    one[5]!.scoCPMasteryScore = "80";
    one[6]!.scoCPMasteryScore = "80";
    this.courseTwoSCOs = Array.from({ length: COURSE_TWO_SCOS }, () => new LMSRTESco());
    const two = this.courseTwoSCOs;
    two[0]!.scoCPLaunchData = "SCO01 Launch Data";
    two[0]!.scoCPMasteryScore = "70";
    two[0]!.scoCPMaxTimeAllowed = "00:00:05";
    two[0]!.scoCPTimeLimitAction = "continue,message";
    two[1]!.scoCPLaunchData = "SCO02 Launch Data";
    two[1]!.scoCPMasteryScore = "80";
    two[1]!.scoCPMaxTimeAllowed = "00:00:10";
    two[1]!.scoCPTimeLimitAction = "continue,no message";
    two[2]!.scoCPLaunchData = "SCO03 Launch Data";
    two[2]!.scoCPMasteryScore = "90";
    two[2]!.scoCPMaxTimeAllowed = "00:00:15";
    two[2]!.scoCPTimeLimitAction = "exit,no message";
    this.students = [new LMSRTEStudent(), new LMSRTEStudent()];
    this.students[0]!.studentName = "Student, Joe";
    this.students[1]!.studentName = "Learner, Mary";
  }

  /** LMSRTESession.getLMSRTESco: course 1 or 2; any other course prints a line and gives null */
  getLMSRTESco(course: number, sco: number, console: string[]): LMSRTESco | null {
    if (course === 1) return at(this.courseOneSCOs, sco);
    if (course === 2) return at(this.courseTwoSCOs, sco);
    console.push("LMSRTESession.getLMSRTESco -- Invalid SCO requested");
    return null;
  }
}

/** the stored form of a session (the port's stand-in for the Java-serialized file) */
export const SESSION_FORMAT = "scorm12-lms-rte-session/1";

export function serializeSession(s: LMSRTESession): string {
  return JSON.stringify({ format: SESSION_FORMAT, session: s });
}

const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= -2147483648 && v <= 2147483647;
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";

/**
 * The stored form back to a session, or null when it is not one: what readObject failing was in the
 * original. Every field is checked, so a session changed by hand or by another program cannot give the
 * applet a value of the wrong type.
 */
export function deserializeSession(text: string): LMSRTESession | null {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof o !== "object" || o === null || (o as { format?: unknown }).format !== SESSION_FORMAT) return null;
  const d = (o as { session?: unknown }).session as Record<string, unknown> | undefined;
  if (typeof d !== "object" || d === null) return null;
  const s = new LMSRTESession();
  const bools = ["sessionCompleted", "courseOneCPImport", "courseTwoCPImport", "claimCreditSupport", "claimModeSupport", "apiConformant", "launchConformant", "dmMandatory", "dmSomeOptional", "dmAllOptional"] as const;
  const ints = ["currentStudentIndex", "courseOneCurrentSCOIndex", "courseTwoCurrentSCOIndex"] as const;
  for (const k of bools) {
    if (!isBool(d[k])) return null;
    s[k] = d[k];
  }
  for (const k of ints) {
    if (!isInt(d[k])) return null;
    s[k] = d[k];
  }
  const scos = (v: unknown, n: number): LMSRTESco[] | null => {
    if (!Array.isArray(v) || v.length !== n) return null;
    const out: LMSRTESco[] = [];
    for (const x of v as Record<string, unknown>[]) {
      if (typeof x !== "object" || x === null) return null;
      const c = new LMSRTESco();
      for (const k of ["scoCPMasteryScore", "scoCPLaunchData", "scoCPMaxTimeAllowed", "scoCPTimeLimitAction"] as const) {
        if (!isStr(x[k])) return null;
        c[k] = x[k];
      }
      if (!isStrOrNull(x.scoStatus) || !isInt(x.scoLaunchCount)) return null;
      c.scoStatus = x.scoStatus;
      c.scoLaunchCount = x.scoLaunchCount;
      out.push(c);
    }
    return out;
  };
  const one = scos(d.courseOneSCOs, COURSE_ONE_SCOS);
  const two = scos(d.courseTwoSCOs, COURSE_TWO_SCOS);
  if (one === null || two === null) return null;
  s.courseOneSCOs = one;
  s.courseTwoSCOs = two;
  if (!Array.isArray(d.students) || d.students.length !== 2) return null;
  const students: LMSRTEStudent[] = [];
  for (const x of d.students as Record<string, unknown>[]) {
    if (typeof x !== "object" || x === null || !isStrOrNull(x.studentName) || !isStrOrNull(x.studentId) || !isBool(x.isRegistered)) return null;
    const st = new LMSRTEStudent();
    st.studentName = x.studentName;
    st.studentId = x.studentId;
    st.isRegistered = x.isRegistered;
    students.push(st);
  }
  s.students = students;
  return s;
}

/** where the session is kept: the file "\lmsrte" in the original */
export interface SessionStore {
  /** the stored text, or null when there is none or it cannot be read */
  read(): string | null;
  write(text: string): void;
  delete(): void;
}

/** a store held in memory: for tests, and for a page that has no other */
export class MemorySessionStore implements SessionStore {
  text: string | null = null;
  read(): string | null {
    return this.text;
  }
  write(text: string): void {
    this.text = text;
  }
  delete(): void {
    this.text = null;
  }
}

/** the applet's static fields: one set per Java runtime in the original, shared by every page's applet */
export interface AppletRuntime {
  sessionInitialized: boolean;
}

/** where log lines go: the TCP connection to port 8083 in the original. Each call is one println. */
export interface LogSink {
  println(line: string): void;
}

const WARNING = "1";
const FAILED = "3";
const TERMINATE = "4";
const CONFORMANT = "5";
const INFO = "6";

export const CERTIFICATION_STATEMENT =
  "Successful outcome of this test does not constitute ADL Certification unless the test was conducted by an ADL Accredited Auditor.";

export const VERDICTS: Record<number, [string, string]> = {
  0: [TERMINATE, "Error - Unable to determine conformance status."],
  1: [TERMINATE, "The LMS is <strong>Non-conformant</strong>"],
  2: [CONFORMANT, "The LMS is <strong>SCORM Version 1.2 Run-Time Environment Conformant - Minimum (LMS-RTE1)</strong>"],
  3: [CONFORMANT, "The LMS is <strong>SCORM Version 1.2 Run-Time Environment Conformant - Minimum with Some Optional Data Model Elements (LMS-RTE2)</strong>"],
  4: [CONFORMANT, "The LMS is <strong>SCORM Version 1.2 Run-Time Environment Conformant - Minimum with All Optional Data Model Elements (LMS-RTE3)</strong>"],
};

/** Java String.equals on a value that may be null: a null receiver throws NullPointerException */
function javaEquals(receiver: string | null, other: string): boolean {
  if (receiver === null) throwJava("NullPointerException");
  return receiver === other;
}

export class LMSRTEApplet {
  /** what the original printed to the Java console (System.out), oldest first */
  readonly console: string[] = [];
  /** how many session reads found no readable session and fell back to a fresh one */
  readFailures = 0;
  private session: LMSRTESession = new LMSRTESession();
  private readonly typeVerifier = new TypeVerifier();
  private readonly store: SessionStore;
  private readonly runtime: AppletRuntime;
  private readonly log: LogSink | null;

  constructor(store: SessionStore, runtime: AppletRuntime, log: LogSink | null) {
    this.store = store;
    this.runtime = runtime;
    this.log = log;
  }

  init(): void {}

  // LMSRTESessionInterface
  private getSession(): void {
    const text = this.store.read();
    const s = text === null ? null : deserializeSession(text);
    if (s === null) this.readFailures++;
    this.session = s ?? new LMSRTESession();
  }
  private putSession(): void {
    this.store.write(serializeSession(this.session));
  }

  initializeSession(): void {
    if (!this.runtime.sessionInitialized) {
      this.session = new LMSRTESession();
      this.putSession();
      this.runtime.sessionInitialized = true;
    }
  }
  deleteSession(): void {
    this.store.delete();
    this.runtime.sessionInitialized = false;
  }

  private getConformanceCategory(): number {
    let n = 0;
    if (javaEquals(this.getSessionStatus(), "completed")) {
      this.getSession();
      const s = this.session;
      if (s.apiConformant && s.launchConformant && s.dmMandatory) {
        n = 2;
        if (s.dmAllOptional) n = 4;
        else if (s.dmSomeOptional) n = 3;
      } else {
        n = 1;
      }
    }
    return n;
  }

  reportConformance(): void {
    const [type, text] = VERDICTS[this.getConformanceCategory()]!;
    this.writeSummaryLogInfo(type, text);
    // AuditorIndicator.OFF: the self test
    this.writeSummaryLogInfo(INFO, "");
    this.writeSummaryLogInfo(INFO, CERTIFICATION_STATEMENT);
  }

  getCourseOneStatus(): string | null {
    this.getSession();
    for (let i = 0; i < COURSE_ONE_SCOS; i++) {
      const st = this.session.courseOneSCOs[i]!.scoStatus;
      if (!javaEquals(st, "completed")) return st;
    }
    return "completed";
  }

  getSessionStatus(): string | null {
    this.getSession();
    for (const list of [this.session.courseOneSCOs, this.session.courseTwoSCOs]) {
      for (const sco of list) {
        if (!javaEquals(sco.scoStatus, "completed")) return sco.scoStatus;
      }
    }
    return "completed";
  }

  writeLogEntry(type: string | null, text: string | null): void {
    // a null type throws NullPointerException here, so LogWriter.writeMsg's own null type ("9") is never reached
    const t = javaEquals(type, FAILED) ? `ERROR: ${text}` : javaEquals(type, WARNING) ? `WARNING: ${text}` : text;
    if (this.log === null) {
      // the original's logWriter was null: writeMsg threw NullPointerException, caught here, whose message is null
      this.console.push(`Unable to log message> ${type}: ${text}`, "null");
      return;
    }
    // LogWriter.writeMsg: a null text is "", and the line is the type and the text joined
    this.log.println(type! + (t ?? ""));
  }
  writeSummaryLogInfo(type: string | null, text: string | null): void {
    this.writeLogEntry(type, text);
  }

  verifyElementType(element: string, value: string | null): string {
    return this.typeVerifier.verifyType(element, value);
  }
  /** what the type check printed to the Java console, oldest first */
  get typeVerifierConsole(): readonly string[] {
    return this.typeVerifier.printed;
  }

  getJarVersion(): string {
    return "Self Test";
  }

  // getters re-read the session; setters read it, change one field and write it back
  private read<T>(f: (s: LMSRTESession) => T): T {
    this.getSession();
    return f(this.session);
  }
  private change(f: (s: LMSRTESession) => void): void {
    this.getSession();
    f(this.session);
    this.putSession();
  }

  getSessionCompleted(): boolean { return this.read((s) => s.sessionCompleted); }
  setSessionCompleted(b: boolean): void { this.change((s) => { s.sessionCompleted = b; }); }
  getStudentId(n: number): string | null { return this.read((s) => at(s.students, n).studentId); }
  setStudentId(n: number, id: string | null): void { this.change((s) => { at(s.students, n).studentId = id; }); }
  getStudentName(n: number): string | null { return this.read((s) => at(s.students, n).studentName); }
  getIsStudentRegistered(n: number): boolean { return this.read((s) => at(s.students, n).isRegistered); }
  setIsStudentRegistered(n: number, b: boolean): void { this.change((s) => { at(s.students, n).isRegistered = b; }); }
  getCourseOneCPImport(): boolean { return this.read((s) => s.courseOneCPImport); }
  setCourseOneCPImport(b: boolean): void { this.change((s) => { s.courseOneCPImport = b; }); }
  getCourseTwoCPImport(): boolean { return this.read((s) => s.courseTwoCPImport); }
  setCourseTwoCPImport(b: boolean): void { this.change((s) => { s.courseTwoCPImport = b; }); }
  getClaimCreditSupport(): boolean { return this.read((s) => s.claimCreditSupport); }
  setClaimCreditSupport(b: boolean): void { this.change((s) => { s.claimCreditSupport = b; }); }
  getClaimModeSupport(): boolean { return this.read((s) => s.claimModeSupport); }
  setClaimModeSupport(b: boolean): void { this.change((s) => { s.claimModeSupport = b; }); }
  getApiConformant(): boolean { return this.read((s) => s.apiConformant); }
  setApiConformant(b: boolean): void { this.change((s) => { s.apiConformant = b; }); }
  getLaunchConformant(): boolean { return this.read((s) => s.launchConformant); }
  setLaunchConformant(b: boolean): void { this.change((s) => { s.launchConformant = b; }); }
  getDMSomeOptional(): boolean { return this.read((s) => s.dmSomeOptional); }
  setDMSomeOptional(b: boolean): void { this.change((s) => { s.dmSomeOptional = b; }); }
  getDMAllOptional(): boolean { return this.read((s) => s.dmAllOptional); }
  setDMAllOptional(b: boolean): void { this.change((s) => { s.dmAllOptional = b; }); }
  getDMMandatory(): boolean { return this.read((s) => s.dmMandatory); }
  setDMMandatory(b: boolean): void { this.change((s) => { s.dmMandatory = b; }); }
  getCourseOneCurrentSCOIndex(): number { return this.read((s) => s.courseOneCurrentSCOIndex); }
  setCourseOneCurrentSCOIndex(n: number): void { this.change((s) => { s.courseOneCurrentSCOIndex = n; }); }
  getCourseTwoCurrentSCOIndex(): number { return this.read((s) => s.courseTwoCurrentSCOIndex); }
  setCourseTwoCurrentSCOIndex(n: number): void { this.change((s) => { s.courseTwoCurrentSCOIndex = n; }); }

  /** a copy of one SCO's record, read from the session as it is now (the original returned a deserialized copy) */
  getLMSRTESco(course: number, sco: number): LMSRTESco | null {
    this.getSession();
    return this.session.getLMSRTESco(course, sco, this.console);
  }
  private scoField(course: number, sco: number, f: (c: LMSRTESco) => string): string {
    const c = this.getLMSRTESco(course, sco);
    if (c === null) throwJava("NullPointerException");
    return f(c);
  }
  getSCOCPLaunchData(course: number, sco: number): string { return this.scoField(course, sco, (c) => c.scoCPLaunchData); }
  getSCOCPMasteryScore(course: number, sco: number): string { return this.scoField(course, sco, (c) => c.scoCPMasteryScore); }
  getSCOCPMaxTimeAllowed(course: number, sco: number): string { return this.scoField(course, sco, (c) => c.scoCPMaxTimeAllowed); }
  getSCOCPTimeLimitAction(course: number, sco: number): string { return this.scoField(course, sco, (c) => c.scoCPTimeLimitAction); }

  setCurrentSCO(course: number, sco: number): void {
    this.change((s) => {
      if (course === 1) {
        s.courseOneCurrentSCOIndex = sco;
        s.courseTwoCurrentSCOIndex = -1;
      } else if (course === 2) {
        s.courseTwoCurrentSCOIndex = sco;
        s.courseOneCurrentSCOIndex = -1;
      }
    });
  }

  /** the current SCO's record in this.session: course 1's index first, then course 2's; null when neither is set */
  private currentSco(): LMSRTESco | null {
    this.getSession();
    const one = this.session.courseOneCurrentSCOIndex;
    const two = this.session.courseTwoCurrentSCOIndex;
    if (one !== -1) return this.session.getLMSRTESco(1, one, this.console);
    if (two !== -1) return this.session.getLMSRTESco(2, two, this.console);
    return null;
  }
  setCurrentSCOStatus(status: string | null): void {
    const c = this.currentSco();
    if (c === null) return;
    c.scoStatus = status;
    this.putSession();
  }
  getCurrentSCOLaunchCount(): number {
    const c = this.currentSco();
    return c === null ? -1 : c.scoLaunchCount;
  }
  setCurrentSCOLaunchCount(n: number): void {
    const c = this.currentSco();
    if (c === null) return;
    c.scoLaunchCount = n;
    this.putSession();
  }
}

/** the applet's public methods, as the pages call them (LMSRTEApplet's own, not those it inherits from Applet) */
const PORT_ONLY = new Set(["constructor", "getSession", "putSession", "getConformanceCategory", "read", "change", "scoField", "currentSco", "typeVerifierConsole"]);
export const APPLET_METHOD_NAMES: readonly string[] = Object.getOwnPropertyNames(LMSRTEApplet.prototype).filter((n) => !PORT_ONLY.has(n)).sort();
