/**
 * Scenarios for the LMS test applet's session and verdict (LMSRTEApplet, LMSRTESession): sequences of calls,
 * the way the suite's pages make them. session-oracle.js runs them on the original applet under jjs; the
 * port's test replays them on src/lms/session.ts.
 *
 *   node --experimental-strip-types --no-warnings oracle/lms/session-scenarios.ts > oracle/lms/session-scenarios.json
 *
 * Every scenario starts as the wizard starts a test: deleteSession, then initializeSession.
 */

export type Arg = string | number | boolean | null;
export interface Step {
  call: string;
  args: Arg[];
}
export interface Scenario {
  id: string;
  steps: Step[];
}

const s = (call: string, ...args: Arg[]): Step => ({ call, args });
const START = [s("deleteSession"), s("initializeSession")];

/** every getter, as a page would read the whole session */
function readAll(): Step[] {
  const steps: Step[] = [];
  for (const g of [
    "getSessionCompleted", "getCourseOneCPImport", "getCourseTwoCPImport", "getClaimCreditSupport", "getClaimModeSupport",
    "getApiConformant", "getLaunchConformant", "getDMSomeOptional", "getDMAllOptional", "getDMMandatory",
    "getCourseOneCurrentSCOIndex", "getCourseTwoCurrentSCOIndex", "getCurrentSCOLaunchCount", "getSessionStatus",
    "getCourseOneStatus", "getJarVersion",
  ]) steps.push(s(g));
  for (const n of [0, 1]) steps.push(s("getStudentId", n), s("getStudentName", n), s("getIsStudentRegistered", n));
  for (const [course, count] of [[1, 9], [2, 3]] as const) {
    for (let i = 0; i < count; i++) {
      steps.push(s("getSCOCPLaunchData", course, i), s("getSCOCPMasteryScore", course, i), s("getSCOCPMaxTimeAllowed", course, i), s("getSCOCPTimeLimitAction", course, i));
    }
  }
  return steps;
}

/** set one SCO's status through the calls the courses use */
const status = (course: number, sco: number, st: string): Step[] => [s("setCurrentSCO", course, sco), s("setCurrentSCOStatus", st)];

export function scenarios(): Scenario[] {
  const out: Scenario[] = [];
  out.push({ id: "fresh session", steps: [...START, ...readAll()] });

  // the verdict: every flag combination, with every SCO completed or one not
  const flags = ["setApiConformant", "setLaunchConformant", "setDMMandatory", "setDMSomeOptional", "setDMAllOptional"];
  const statusCases: [string, Step[]][] = [
    ["all completed", []],
    ["course 1 SCO 1 incomplete", status(1, 0, "incomplete")],
    ["course 1 SCO 9 terminated", status(1, 8, "terminated")],
    ["course 2 SCO 3 incomplete", status(2, 2, "incomplete")],
    ["course 1 SCO 5 empty", status(1, 4, "")],
    ["course 2 SCO 1 Completed (case)", status(2, 0, "Completed")],
  ];
  for (const [label, override] of statusCases) {
    for (let bits = 0; bits < 32; bits++) {
      const steps: Step[] = [...START];
      for (let i = 0; i < 9; i++) steps.push(...status(1, i, "completed"));
      for (let i = 0; i < 3; i++) steps.push(...status(2, i, "completed"));
      steps.push(...override);
      flags.forEach((f, k) => steps.push(s(f, ((bits >> k) & 1) === 1)));
      steps.push(s("getSessionStatus"), s("getCourseOneStatus"), s("reportConformance"));
      out.push({ id: `verdict: ${label}, flags ${bits.toString(2).padStart(5, "0")}`, steps });
    }
  }
  out.push({ id: "verdict: fresh session", steps: [...START, s("reportConformance")] });

  out.push({
    id: "current SCO and launch counts",
    steps: [
      ...START,
      s("getCurrentSCOLaunchCount"), s("setCurrentSCOLaunchCount", 3), s("setCurrentSCOStatus", "completed"), s("getSessionStatus"),
      s("setCurrentSCO", 1, 3), s("getCourseOneCurrentSCOIndex"), s("getCourseTwoCurrentSCOIndex"), s("getCurrentSCOLaunchCount"),
      s("setCurrentSCOLaunchCount", 2), s("getCurrentSCOLaunchCount"),
      s("setCurrentSCO", 2, 1), s("getCourseOneCurrentSCOIndex"), s("getCourseTwoCurrentSCOIndex"), s("getCurrentSCOLaunchCount"),
      s("setCurrentSCOLaunchCount", 5), s("setCurrentSCOStatus", "completed"),
      s("setCurrentSCO", 1, 3), s("getCurrentSCOLaunchCount"),
      s("setCurrentSCO", 3, 0), s("getCourseOneCurrentSCOIndex"), s("getCourseTwoCurrentSCOIndex"), s("getCurrentSCOLaunchCount"),
      s("setCourseOneCurrentSCOIndex", 4), s("setCourseTwoCurrentSCOIndex", 2), s("getCurrentSCOLaunchCount"), s("setCurrentSCOStatus", "terminated"),
      s("getCourseOneStatus"), s("getSessionStatus"),
      s("setCourseOneCurrentSCOIndex", -1), s("setCurrentSCOStatus", "completed"), s("getSessionStatus"),
    ],
  });

  out.push({
    id: "wizard answers",
    steps: [
      ...START,
      s("setCourseOneCPImport", true), s("setCourseTwoCPImport", true), s("setClaimCreditSupport", true), s("setClaimModeSupport", true),
      s("setStudentId", 0, "joe-1"), s("setStudentId", 1, "mary 2"), s("setIsStudentRegistered", 0, true), s("setIsStudentRegistered", 1, true),
      s("setSessionCompleted", true), ...readAll(),
      s("setStudentId", 0, ""), s("getStudentId", 0), s("setStudentId", 1, null), s("getStudentId", 1),
    ],
  });

  out.push({
    id: "out of range",
    steps: [
      ...START,
      s("getSCOCPLaunchData", 1, 9), s("getSCOCPLaunchData", 2, 3), s("getSCOCPLaunchData", 3, 0), s("getSCOCPMasteryScore", 0, 0),
      s("getStudentId", 2), s("getStudentName", -1), s("setStudentId", 2, "x"), s("getIsStudentRegistered", 5),
      s("setCurrentSCO", 1, 9), s("getCurrentSCOLaunchCount"), s("setCurrentSCOStatus", "completed"), s("getSessionStatus"),
    ],
  });

  out.push({
    id: "log messages",
    steps: [
      ...START,
      s("writeLogEntry", "0", "info"), s("writeLogEntry", "1", "a warning"), s("writeLogEntry", "2", "passed"), s("writeLogEntry", "3", "failed"),
      s("writeLogEntry", "4", "terminate"), s("writeLogEntry", "5", "conformant"), s("writeLogEntry", "6", "info 6"), s("writeLogEntry", "9", "other"),
      s("writeLogEntry", "", "no type"), s("writeLogEntry", null, "null type"), s("writeLogEntry", "3", null), s("writeLogEntry", "0", null), s("writeLogEntry", "12", "two chars"),
      s("writeLogEntry", "2", "line one\nline two"), s("writeLogEntry", "2", "has \"quotes\" and \\ backslash"),
      s("writeSummaryLogInfo", "1", "summary warning"), s("writeSummaryLogInfo", "3", "summary error"), s("writeSummaryLogInfo", "6", ""),
    ],
  });

  out.push({
    id: "session not started",
    steps: [s("deleteSession"), ...readAll(), s("setApiConformant", false), s("getApiConformant"), s("reportConformance")],
  });

  // every call re-reads the stored session: a change made behind the applet's back shows at once
  out.push({
    id: "every call re-reads the session",
    steps: [
      ...START, s("setApiConformant", false), s("setCurrentSCO", 2, 1), s("setCurrentSCOStatus", "completed"), s("deleteSession"),
      s("getApiConformant"), s("getCourseTwoCurrentSCOIndex"), s("getCurrentSCOLaunchCount"), s("setCurrentSCOStatus", "completed"),
      s("getSessionStatus"), s("setDMMandatory", false), s("getApiConformant"), s("getDMMandatory"),
    ],
  });

  out.push({
    id: "initializeSession twice keeps the session",
    steps: [...START, s("setApiConformant", false), s("initializeSession"), s("getApiConformant"), s("deleteSession"), s("initializeSession"), s("getApiConformant")],
  });
  return out;
}

if (process.argv[1]?.endsWith("session-scenarios.ts")) {
  // one scenario per line: readable in a diff, and a fraction of the size of an indented file
  process.stdout.write("[\n" + scenarios().map((s) => JSON.stringify(s)).join(",\n") + "\n]\n");
}
