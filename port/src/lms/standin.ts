/**
 * The stand-in for the LMS test applet that the test course pages call as `lmsRTEApplet`: the ported applet
 * (session.ts) behind the same 48 methods, with
 *  - the session kept in the browser's storage on the content's site, in place of the file "\lmsrte";
 *  - the log kept beside it, in place of the TCP connection to the suite's log page (no log page stays open
 *    while the LMS launches the SCOs, so the lines are stored and shown or downloaded later);
 *  - a session file, holding both, for moving a test between browsers or sites;
 *  - the project's rule that a page never guesses (decided 2026-12-01): where the original carried on with a
 *    fresh default session when it could not read one, the stand-in refuses every write after such a read,
 *    so a missing or damaged session is never overwritten with defaults. The core stays exactly the
 *    original's; the refusal lives in the store.
 *
 * Arguments cross from the page's script into the applet as they crossed the Java plug-in
 * (oracle/lms/README.md, "Argument types at the call sites"). Two String parameters receive non-strings:
 *  - the log type of writeLogEntry and writeSummaryLogInfo, which every page passes as a number constant
 *    (_INFO = 0 ... _OTHER = 9). It is taken as its JavaScript string ("3"). INFERRED, not on record: had the
 *    plug-in made "3.0", the applet's "ERROR: " prefix (type.equals("3")) would never appear and every line on
 *    the log page would carry ".0";
 *  - the value of verifyElementType, which is whatever the LMS under test returned from LMSGetValue. How the
 *    plug-in converted null, undefined, a number or a boolean there is not on record: the rule below is an
 *    ASSUMPTION, it decides some type-check verdicts, and every call that relies on it is listed (`assumed`).
 * Any other conversion no call site needs is refused with an error naming it.
 */
import { LMSRTEApplet, deserializeSession, type AppletRuntime, type LogSink, type SessionStore } from "./session.ts";

/** where the stand-in keeps its data: window.localStorage in a page; a Map-backed copy in tests */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SESSION_KEY = "scorm12-lms-rte/session";
export const LOG_KEY = "scorm12-lms-rte/log";
export const LOG_LOST_KEY = "scorm12-lms-rte/log-lost";
export const SESSION_FILE_FORMAT = "scorm12-lms-rte-session-file/1";

/** a write the stand-in will not make; it ends the page script that asked for it, as an exception would */
export class StandInRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StandInRefusal";
  }
}

export type SessionState = "present" | "missing" | "damaged";

export function sessionState(storage: StorageLike): SessionState {
  const text = storage.getItem(SESSION_KEY);
  if (text === null) return "missing";
  return deserializeSession(text) === null ? "damaged" : "present";
}

export const REFUSAL_MESSAGES: Record<Exclude<SessionState, "present">, string> = {
  missing:
    "No LMS test session was found in this browser for this site. Open the test console and start the test there, or load a saved session file. Nothing was written.",
  damaged:
    "The LMS test session stored in this browser for this site is damaged. Load a saved session file, or start the test again. Nothing was written.",
};

/**
 * The session in browser storage. A read that finds no session, or a damaged one, returns null (the core
 * then carries on with the defaults, as the original did) and from then on every write is refused, so the
 * defaults are never stored over what was there. Deleting the session (the start of a test) lifts the
 * refusal.
 */
export class GuardedSessionStore implements SessionStore {
  /** why writes are refused, or null */
  refusing: Exclude<SessionState, "present"> | null = null;
  private readonly storage: StorageLike;
  constructor(storage: StorageLike) {
    this.storage = storage;
  }
  read(): string | null {
    const state = sessionState(this.storage);
    if (state !== "present") {
      this.refusing ??= state;
      return null;
    }
    return this.storage.getItem(SESSION_KEY);
  }
  write(text: string): void {
    if (this.refusing !== null) throw new StandInRefusal(REFUSAL_MESSAGES[this.refusing]);
    try {
      this.storage.setItem(SESSION_KEY, text);
    } catch (e) {
      throw new StandInRefusal(`The browser would not store the LMS test session (${(e as Error).name ?? "error"}). Save the session to a file before going on.`);
    }
  }
  delete(): void {
    this.storage.removeItem(SESSION_KEY);
    this.storage.removeItem(LOG_KEY);
    this.storage.removeItem(LOG_LOST_KEY);
    this.refusing = null;
  }
}

/** the stored log: the lines the original sent to the log page, oldest first */
export interface StoredLog {
  lines: string[];
  /** lines the browser would not store */
  lost: number;
}

export function readLog(storage: StorageLike): StoredLog {
  let lines: string[] = [];
  const text = storage.getItem(LOG_KEY);
  if (text !== null) {
    try {
      const v: unknown = JSON.parse(text);
      if (Array.isArray(v) && v.every((l) => typeof l === "string")) lines = v;
    } catch {
      // a damaged log reads as empty; the lost count says nothing about it, so the results view says so
    }
  }
  const lost = Number(storage.getItem(LOG_LOST_KEY) ?? "0");
  return { lines, lost: Number.isInteger(lost) && lost >= 0 ? lost : 0 };
}

/**
 * The log sink: each line is appended to the stored log. A line the browser will not store (its storage is
 * full) is counted, never silently dropped; the original likewise reported and carried on when a log
 * message could not be sent.
 */
export class StorageLogSink implements LogSink {
  private readonly storage: StorageLike;
  constructor(storage: StorageLike) {
    this.storage = storage;
  }
  println(line: string): void {
    // the count of lost lines is reserved before the first line is stored, at a fixed width: once the storage
    // is full, a count created or lengthened then would not fit either, and the loss would go unrecorded
    if (this.storage.getItem(LOG_LOST_KEY) === null) {
      try {
        this.storage.setItem(LOG_LOST_KEY, lostCount(0));
      } catch {
        // the storage is full before the log began: neither line nor count can be kept (the results view
        // reports an empty log)
      }
    }
    const log = readLog(this.storage);
    log.lines.push(line);
    try {
      this.storage.setItem(LOG_KEY, JSON.stringify(log.lines));
    } catch {
      try {
        this.storage.setItem(LOG_LOST_KEY, lostCount(log.lost + 1));
      } catch {
        // only when the count could not be reserved above
      }
    }
  }
}

/** the stored count of lost lines: always ten digits, so a new count takes no more room than the last */
function lostCount(n: number): string {
  return String(n).padStart(10, "0");
}

/** the session file: the session and the log, for saving and loading */
export function exportSessionFile(storage: StorageLike, savedAt: string): string {
  const log = readLog(storage);
  return JSON.stringify({ format: SESSION_FILE_FORMAT, savedAt, session: storage.getItem(SESSION_KEY), log: log.lines, logLost: log.lost }, null, 1) + "\n";
}

/** loads a session file into storage; returns why it was refused, or null. A refused file changes nothing. */
export function importSessionFile(storage: StorageLike, text: string): string | null {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return "This is not an LMS test session file: it is not JSON.";
  }
  if (typeof o !== "object" || o === null || o.format !== SESSION_FILE_FORMAT) return "This is not an LMS test session file.";
  if (typeof o.session !== "string" || deserializeSession(o.session) === null) return "The session in this file is missing or damaged.";
  if (!Array.isArray(o.log) || !o.log.every((l) => typeof l === "string")) return "The log in this file is damaged.";
  const lost = o.logLost;
  if (!(typeof lost === "number" && Number.isInteger(lost) && lost >= 0)) return "The log in this file is damaged.";
  const before = { session: storage.getItem(SESSION_KEY), log: storage.getItem(LOG_KEY), lost: storage.getItem(LOG_LOST_KEY) };
  try {
    storage.setItem(SESSION_KEY, o.session);
    storage.setItem(LOG_KEY, JSON.stringify(o.log));
    storage.setItem(LOG_LOST_KEY, lostCount(lost));
  } catch (e) {
    // put back what was there, so a half-loaded file never stands as a session
    for (const [k, v] of [[SESSION_KEY, before.session], [LOG_KEY, before.log], [LOG_LOST_KEY, before.lost]] as const) {
      try {
        if (v === null) storage.removeItem(k);
        else storage.setItem(k, v);
      } catch {
        // nothing more can be done; the message below says the load failed
      }
    }
    return `The browser would not store the session file (${(e as Error).name ?? "error"}).`;
  }
  return null;
}

type JavaType = "String" | "int" | "boolean" | "void" | "LMSRTESco";
/** the applet's public methods and their Java signatures (checked against reflection on the original) */
export const SIGNATURES: Readonly<Record<string, { params: JavaType[]; returns: JavaType }>> = {
  deleteSession: { params: [], returns: "void" },
  getApiConformant: { params: [], returns: "boolean" },
  getClaimCreditSupport: { params: [], returns: "boolean" },
  getClaimModeSupport: { params: [], returns: "boolean" },
  getCourseOneCPImport: { params: [], returns: "boolean" },
  getCourseOneCurrentSCOIndex: { params: [], returns: "int" },
  getCourseOneStatus: { params: [], returns: "String" },
  getCourseTwoCPImport: { params: [], returns: "boolean" },
  getCourseTwoCurrentSCOIndex: { params: [], returns: "int" },
  getCurrentSCOLaunchCount: { params: [], returns: "int" },
  getDMAllOptional: { params: [], returns: "boolean" },
  getDMMandatory: { params: [], returns: "boolean" },
  getDMSomeOptional: { params: [], returns: "boolean" },
  getIsStudentRegistered: { params: ["int"], returns: "boolean" },
  getJarVersion: { params: [], returns: "String" },
  getLaunchConformant: { params: [], returns: "boolean" },
  getSCOCPLaunchData: { params: ["int", "int"], returns: "String" },
  getSCOCPMasteryScore: { params: ["int", "int"], returns: "String" },
  getSCOCPMaxTimeAllowed: { params: ["int", "int"], returns: "String" },
  getSCOCPTimeLimitAction: { params: ["int", "int"], returns: "String" },
  getSessionCompleted: { params: [], returns: "boolean" },
  getSessionStatus: { params: [], returns: "String" },
  getStudentId: { params: ["int"], returns: "String" },
  getStudentName: { params: ["int"], returns: "String" },
  init: { params: [], returns: "void" },
  initializeSession: { params: [], returns: "void" },
  reportConformance: { params: [], returns: "void" },
  setApiConformant: { params: ["boolean"], returns: "void" },
  setClaimCreditSupport: { params: ["boolean"], returns: "void" },
  setClaimModeSupport: { params: ["boolean"], returns: "void" },
  setCourseOneCPImport: { params: ["boolean"], returns: "void" },
  setCourseOneCurrentSCOIndex: { params: ["int"], returns: "void" },
  setCourseTwoCPImport: { params: ["boolean"], returns: "void" },
  setCourseTwoCurrentSCOIndex: { params: ["int"], returns: "void" },
  setCurrentSCO: { params: ["int", "int"], returns: "void" },
  setCurrentSCOLaunchCount: { params: ["int"], returns: "void" },
  setCurrentSCOStatus: { params: ["String"], returns: "void" },
  setDMAllOptional: { params: ["boolean"], returns: "void" },
  setDMMandatory: { params: ["boolean"], returns: "void" },
  setDMSomeOptional: { params: ["boolean"], returns: "void" },
  setIsStudentRegistered: { params: ["int", "boolean"], returns: "void" },
  setLaunchConformant: { params: ["boolean"], returns: "void" },
  setSessionCompleted: { params: ["boolean"], returns: "void" },
  setStudentId: { params: ["int", "String"], returns: "void" },
  verifyElementType: { params: ["String", "String"], returns: "String" },
  writeLogEntry: { params: ["String", "String"], returns: "void" },
  writeSummaryLogInfo: { params: ["String", "String"], returns: "void" },
  // no page calls it; through the stand-in it gives the SCO's record as a plain object
  getLMSRTESco: { params: ["int", "int"], returns: "LMSRTESco" },
};

/** a conversion no call site in the suite needs: refused, naming it, rather than guessed */
export class UnknownConversion extends Error {
  constructor(method: string, index: number, type: JavaType, value: unknown) {
    super(`lmsRTEApplet.${method}: argument ${index + 1} should be a Java ${type}, but the page passed ${describe(value)}. No page of the original suite passes such a value, so how the Java plug-in converted it is not known.`);
    this.name = "UnknownConversion";
  }
}
function describe(v: unknown): string {
  if (v === null) return "null";
  if (typeof v === "string") return `the string ${JSON.stringify(v.slice(0, 40))}`;
  if (typeof v === "number" || typeof v === "boolean" || typeof v === "undefined") return `${typeof v} ${String(v)}`;
  return typeof v;
}

/**
 * One argument, as the page's script passed it, to the Java parameter's type.
 * String: a string as it is; null and undefined to null (the type check reads null as ""); a number or a
 * boolean to its JavaScript string. ASSUMPTION: the original's plug-in conversion for these is not on record.
 * int: an integer number in Java's int range. boolean: a boolean. Anything else is refused.
 */
export function toJava(method: string, index: number, type: JavaType, v: unknown): unknown {
  switch (type) {
    case "String":
      if (typeof v === "string") return v;
      if (v === null || v === undefined) return null;
      if (typeof v === "number" || typeof v === "boolean") return String(v);
      break;
    case "int":
      if (typeof v === "number" && Number.isInteger(v) && v >= -2147483648 && v <= 2147483647) return v;
      break;
    case "boolean":
      if (typeof v === "boolean") return v;
      break;
    default:
      break;
  }
  throw new UnknownConversion(method, index, type, v);
}

export interface StandIn {
  /** the object the course pages call as lmsRTEApplet */
  applet: Record<string, (...args: unknown[]) => unknown>;
  store: GuardedSessionStore;
  core: LMSRTEApplet;
  /**
   * one line for each verifyElementType call where the LMS's value was not a string: the calls whose outcome
   * rests on the ASSUMED conversion ("" and "undefined" are judged differently)
   */
  assumed: string[];
}

/**
 * Makes the page's lmsRTEApplet. A plain object with exactly the original's methods: a call to any other name
 * (the suite's nine calls to setAPIConformant) fails in the page as it did through the plug-in.
 */
export function createStandIn(storage: StorageLike, runtime: AppletRuntime = { sessionInitialized: false }): StandIn {
  const store = new GuardedSessionStore(storage);
  const core = new LMSRTEApplet(store, runtime, new StorageLogSink(storage));
  const applet: Record<string, (...args: unknown[]) => unknown> = {};
  const assumed: string[] = [];
  for (const [name, sig] of Object.entries(SIGNATURES)) {
    const f = (core as unknown as Record<string, (...a: unknown[]) => unknown>)[name];
    if (typeof f !== "function") throw new Error(`stand-in: the ported applet has no ${name}`);
    applet[name] = (...args: unknown[]) => {
      if (args.length !== sig.params.length) {
        throw new Error(`lmsRTEApplet.${name} takes ${sig.params.length} arguments; the page passed ${args.length}. The original applet has no such method.`);
      }
      const javaArgs = sig.params.map((t, i) => toJava(name, i, t, args[i]));
      sig.params.forEach((t, i) => {
        // only the LMS's values: the pages' own number log types are the inferred case above, on every log call
        if (name === "verifyElementType" && t === "String" && typeof args[i] !== "string") {
          assumed.push(`${name}(${args.map((a) => describe(a)).join(", ")}): argument ${i + 1} taken as ${javaArgs[i] === null ? "null" : JSON.stringify(javaArgs[i])}`);
        }
      });
      const v = f.apply(core, javaArgs);
      return v === undefined ? undefined : v;
    };
  }
  return { applet: Object.freeze(applet), store, core, assumed };
}
