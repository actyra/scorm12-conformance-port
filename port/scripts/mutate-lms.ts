/**
 * Plants faults one at a time and checks that the tests catch each one: the evidence behind the planted-fault
 * counts in oracle/lms/README.md and the LMS pull requests. Not run in CI (the driver set starts Chrome).
 *
 *   npm run mutate:lms -- [session|log-reader|standin|console|runtime|extra-plan|driver|origins|extra|all]
 *
 * session:    the applet's port (src/lms/session.ts), against test/lms-session.test.ts.
 * log-reader: the log page and its reader (src/lms/log-reader.ts), against test/lms-log-reader.test.ts.
 * standin:    the applet stand-in's store and bridge (src/lms/standin.ts), against test/lms-standin.test.ts.
 * console:    the test console's log model, the session store and the course build, against
 *             test/lms-console.test.ts.
 * runtime:    the stand-in LMS (web/verify/lms/runtime.ts), against test/lms-harness-runtime.test.ts.
 * extra-plan: the extra checks' plan and record (src/lms/extra-checks.ts), against test/lms-extra-checks.test.ts.
 * driver:    the end-to-end driver's own checks (web/verify/lms-e2e.ts). Each mutation runs on a copy of the
 *             driver, next to it, against one fault switch; it is caught when the run fails and names the
 *             cause. Needs the built site (npm run build:web).
 * origins:    the shipped LMS pages (the SCO bar, the console, the session file), for the cross-site and
 *             lost-session runs. Each mutation is built into scratch copies of both courses (the site is not
 *             touched), then the driver runs on them in that mode; caught when the run fails naming the cause.
 * extra:      the port's extra-checks course (src/lms/extra-checks.ts, web/lms/extra-page.ts). Each mutation is
 *             built into a scratch copy of the course, then web/verify/lms-extra-e2e.ts runs on it; caught when
 *             the run fails naming the cause.
 *
 * Each source file is restored after its mutation, and on Ctrl+C. Exit code 1 if any mutation survived or did
 * not apply.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const port = join(dirname(fileURLToPath(import.meta.url)), "..");

interface Mutation {
  id: string;
  file: string;
  find: string;
  replace: string;
}

const CONSOLE: Mutation[] = [
  { id: "c1 stamp <= becomes <", file: "src/lms/console-log.ts", find: "wizard[w]!.stamp <= n", replace: "wizard[w]!.stamp < n" },
  { id: "c2 nothing marked lost", file: "src/lms/console-log.ts", find: "r.evalSource, r.sentType, line.substring(1), stopped)", replace: "r.evalSource, r.sentType, line.substring(1), false)" },
  { id: "c3 file keeps going past the stop", file: "src/lms/console-log.ts", find: "if (typeof r === \"string\") break;", replace: "if (typeof r === \"string\") continue;" },
  { id: "c4 file lines shown on screen", file: "src/lms/console-log.ts", find: "if (r.kind === \"screen\") out.push(", replace: "if (r.kind !== \"nothing\") out.push(" },
  { id: "c5 stamp taken after the line", file: "src/lms/console-log.ts", find: "stamp: readLog(storage).lines.length,", replace: "stamp: readLog(storage).lines.length + 1," },
  { id: "c6 stop marked every time", file: "src/lms/console-log.ts", find: "if (!stopped) out.push({ kind: \"stop\", reason: r });", replace: "out.push({ kind: \"stop\", reason: r });" },
  { id: "c7 storage-full not reported", file: "src/lms/console-log.ts", find: "if (scoLost > 0) out.push", replace: "if (scoLost > 1e9) out.push" },
  { id: "c8 damaged stamps accepted", file: "src/lms/console-log.ts", find: "Number.isInteger((x as WizardLine).stamp) &&", replace: "" },
  { id: "c9 new log file keeps old lines", file: "src/lms/console-log.ts", find: "storage.removeItem(CONSOLE_LOG_KEY);", replace: "" },
  { id: "d1 deleteSession keeps the old log", file: "src/lms/standin.ts", find: "    this.storage.removeItem(LOG_KEY);\n", replace: "" },
  { id: "d2 deleteSession keeps the lost count", file: "src/lms/standin.ts", find: "    this.storage.removeItem(LOG_LOST_KEY);\n", replace: "" },
  { id: "b1 jar kept", file: "scripts/build-lms-courses.ts", find: "fates.push({ file: name, fate: \"removed\" });", replace: "fates.push({ file: name, fate: \"removed\" }); entries.push({ name, data });" },
  { id: "b2 SCO page left unpatched", file: "scripts/build-lms-courses.ts", find: "entries.push({ name, data: patchBytes(data, SCO_PATCHES, `${label}/${name}`) });", replace: "entries.push({ name, data });" },
  { id: "b3 unchanged file altered", file: "scripts/build-lms-courses.ts", find: "      entries.push({ name, data });\n      fates.push({ file: name, fate: \"unchanged\" });", replace: "      entries.push({ name, data: Buffer.concat([Buffer.from(data), Buffer.from(\" \")]) });\n      fates.push({ file: name, fate: \"unchanged\" });" },
  { id: "p1 gate dropped", file: "src/lms/course-patches.ts", find: "replace: '<body onload=\"lmsRTEStandIn.run($1);\">',", replace: "replace: '<body onload=\"$1();\">'," },
  { id: "p2 manifest omits a port file", file: "src/lms/course-patches.ts", find: "replace: PORT_FILES.map(", replace: "replace: PORT_FILES.slice(1).map(" },
  { id: "p3 wizard log reader not redirected", file: "src/lms/course-patches.ts", find: "replace: \"var summaryLog = parent.lmsConsole.logReader;\",", replace: "replace: \"var summaryLog = parent.log.logReader;\"," },
];

const S = "src/lms/session.ts";
const SESSION: Mutation[] = [
  { id: "s1 initializeSession ignores the static flag (always a fresh session)", file: S, find: "    if (!this.runtime.sessionInitialized) {\n      this.session = new LMSRTESession();", replace: "    if (true) {\n      this.session = new LMSRTESession();" },
  { id: "s2 the session is read once and cached", file: S, find: "  private getSession(): void {\n    const text", replace: "  private cached = false;\n  private getSession(): void {\n    if (this.cached) return;\n    this.cached = true;\n    const text" },
  { id: "s3 some-optional checked before all-optional", file: S, find: "        if (s.dmAllOptional) n = 4;\n        else if (s.dmSomeOptional) n = 3;", replace: "        if (s.dmSomeOptional) n = 3;\n        else if (s.dmAllOptional) n = 4;" },
  { id: "s4 setCurrentSCO leaves the other course's index", file: S, find: "        s.courseOneCurrentSCOIndex = sco;\n        s.courseTwoCurrentSCOIndex = -1;", replace: "        s.courseOneCurrentSCOIndex = sco;" },
  { id: "s5 status compared without case", file: S, find: "  return receiver === other;", replace: "  return receiver.toLowerCase() === other.toLowerCase();" },
  { id: "s6 no WARNING prefix", file: S, find: ": javaEquals(type, WARNING) ? `WARNING: ${text}` : text;", replace: ": text;" },
  { id: "s7 a null log text sent as \"null\" instead of empty", file: S, find: "this.log.println(type! + (t ?? \"\"));", replace: "this.log.println(type! + t);" },
];

const L = "src/lms/log-reader.ts";
const LOG_READER: Mutation[] = [
  { id: "l1 lines split only at LF", file: L, find: '.join("").split(/\\r\\n|\\r|\\n/);', replace: '.join("").split(/\\r?\\n/);' },
  { id: "l2 type 6 routed to the file", file: L, find: 'if (type === "6" || type === "4" || type === "5")', replace: 'if (type === "4" || type === "5")' },
  { id: "l3 type 6 shown as 6", file: L, find: "(type === \"6\" ? \"0\" : type)", replace: "type" },
  { id: "l4 log page compares types as strings", file: L, find: "const n = Number(type); // what `type == 0` compares when type is a string", replace: "const n = /^[0-9]$/.test(type) ? Number(type) : -1;" },
  { id: "l5 type 3 file icon", file: L, find: "icon(\"smallxuser.gif\", \"red\")", replace: "icon(\"smallstop.gif\", \"red\")" },
  { id: "l6 reading goes on past an empty line", file: L, find: "  if (line === \"\") return \"empty line\";\n", replace: "  if (line === \"\") return { kind: \"file\", sentType: \"\", text: \"\", html: \"\" };\n" },
  { id: "l7 an unknown escape keeps its backslash", file: L, find: "          out += e; // any other escaped character is itself", replace: "          out += \"\\\\\" + e;" },
  { id: "l8 the year as today's getYear", file: L, find: "return y >= 1900 && y <= 1999 ? y - 1900 : y;", replace: "return y - 1900;" },
  { id: "l9 header spaces normalised", file: L, find: "'&nbsp&nbsp&nbsp&nbsp&nbsp;<a href=\"#c1s'", replace: "'&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<a href=\"#c1s'" },
  { id: "l10 a raw quote decoded as if escaped", file: L, find: "const m = /^writeLogEntry\\(\"((?:[^\"\\\\\\r\\n]|\\\\[\\s\\S])*)\", \"((?:[^\"\\\\\\r\\n]|\\\\[\\s\\S])*)\"\\)$/.exec(src);", replace: "const m = /^writeLogEntry\\(\"((?:[^\"\\\\\\r\\n]|\\\\[\\s\\S])*)\", \"([\\s\\S]*)\"\\)$/.exec(src);" },
];

const F = "src/lms/standin.ts";
const STANDIN: Mutation[] = [
  { id: "f1 writes allowed after a failed read", file: F, find: "    if (this.refusing !== null) throw new StandInRefusal", replace: "    if (false) throw new StandInRefusal" },
  { id: "f2 lost-line count not reserved", file: F, find: "    if (this.storage.getItem(LOG_LOST_KEY) === null) {", replace: "    if (false) {" },
  { id: "f3 undefined to the string \"undefined\"", file: F, find: "      if (v === null || v === undefined) return null;", replace: "      if (v === null) return null;\n      if (v === undefined) return \"undefined\";" },
  { id: "f4 applet object answers any name", file: F, find: "  return { applet: Object.freeze(applet), store, core, assumed };", replace: "  const any = new Proxy(applet, { get: (t, k) => (k in t ? t[k as string] : () => undefined) });\n  return { applet: any, store, core, assumed };" },
  { id: "f5 a failed import is not rolled back", file: F, find: "    // put back what was there, so a half-loaded file never stands as a session\n    for (", replace: "    for (const _ of [] as const) break;\n    if (false) for (" },
  { id: "f6 an int parameter takes a numeric string", file: F, find: "      if (typeof v === \"number\" && Number.isInteger(v)", replace: "      if (typeof v === \"string\" && /^\\d+$/.test(v)) return Number(v);\n      if (typeof v === \"number\" && Number.isInteger(v)" },
  { id: "f7 deleting the session does not lift the refusal", file: F, find: "    this.storage.removeItem(LOG_LOST_KEY);\n    this.refusing = null;", replace: "    this.storage.removeItem(LOG_LOST_KEY);" },
  { id: "f8 a damaged session read as missing", file: F, find: "  return deserializeSession(text) === null ? \"damaged\" : \"present\";", replace: "  return deserializeSession(text) === null ? \"missing\" : \"present\";" },
];

const R = "web/verify/lms/runtime.ts";
const RUNTIME: Mutation[] = [
  { id: "r1 no 301 before LMSInitialize", file: R, find: "if (!this.ready()) {\n      this.err.SetCurrentErrorCode(\"301\");\n      return this.record(\"LMSGetValue\"", replace: "if (!this.ready()) {\n      return this.record(\"LMSGetValue\"" },
  { id: "r2 second LMSInitialize allowed", file: R, find: "if (this.stateNow !== \"not-initialized\" || this.current === null) {", replace: "if (this.current === null) {" },
  { id: "r3 entry resume for every exit", file: R, find: "exit === \"suspend\" && !this.faults", replace: "exit !== \"x\" && !this.faults" },
  { id: "r4 session time not added", file: R, find: "core.total_time.setValue(addTimespans(core.total_time.getValue(), session));", replace: "" },
  { id: "r5 not attempted kept at finish", file: R, find: "core.lesson_status.setValue(\"completed\");", replace: "" },
  { id: "r5b mastery overrides the SCO's own status", file: R, find: "if (core.lesson_status.getValue() === \"not attempted\") {", replace: "if (core.lesson_status.getValue() === \"not attempted\") core.lesson_status.setValue(\"completed\"); {" },
  { id: "r6 mastery strict >", file: R, find: "Number(raw) >= Number(mastery)", replace: "Number(raw) > Number(mastery)" },
  { id: "r7 mastery for no-credit too", file: R, find: "if (core.credit.getValue() === \"credit\" && mastery", replace: "if (mastery" },
  { id: "r8 exit carried to next session", file: R, find: "    core.exit.setValue(\"\");\n", replace: "" },
  { id: "r9 hours not padded", file: R, find: "return `${two(h)}:", replace: "return `${h}:" },
  { id: "r10 minutes carry lost", file: R, find: "const min = Math.floor((capped % CS_PER_HOUR) / 6000);", replace: "const min = Math.floor((capped % CS_PER_HOUR) / 6000) % 59;" },
  { id: "r11 one-digit fraction read as hundredths", file: R, find: "Number(m[4].padEnd(2, \"0\"))", replace: "Number(m[4])" },
  { id: "r12 total starts at ADL's 00:00:00.0", file: R, find: "dm.core.total_time.setValue(\"0000:00:00.00\");", replace: "" },
  { id: "r13 error functions reset the code", file: R, find: "LMSGetLastError(): string {\n    return", replace: "LMSGetLastError(): string {\n    const c = this.err.GetCurrentErrorCode(); this.err.ClearCurrentErrorCode();\n    return this.record(\"LMSGetLastError\", [], c);\n    return" },
  { id: "r14 commit with an argument allowed", file: R, find: "return this.record(\"LMSCommit\", [arg], \"false\");\n    }\n    if (!this.ready())", replace: "}\n    if (!this.ready())" },
  { id: "r15 leaving without finish not ended", file: R, find: "if (this.stateNow === \"initialized\") this.endSession();", replace: "" },
  { id: "r16 fault switch does nothing", file: R, find: "if (this.faults.has(\"suspend-data-dropped\")) rec.dm.suspend_data.suspend_data.setValue(\"\");", replace: "" },
  { id: "r17 comments switch does nothing", file: R, find: "(this.faults.has(\"comments-not-supported\") && name === \"cmi.comments\")", replace: "false" },
  { id: "r18 _children lists not trimmed", file: R, find: "v = v.split(\",\").filter((c) => !OPTIONAL_ELEMENT.test(parent + c)).join(\",\");", replace: "" },
  { id: "r19 optional list misses interactions", file: R, find: "(?:objectives|student_data|student_preference|interactions)", replace: "(?:objectives|student_data|student_preference)" },
  { id: "r20 optional list takes in a mandatory element", file: R, find: "comments$|comments_from_lms$", replace: "comments$|comments_from_lms$|launch_data$" },
  { id: "r21 read-only switch does nothing", file: R, find: "this.faults.has(\"read-only-accepts-set\") && asArg(name) === \"cmi.core.student_id\"", replace: "false" },
  { id: "r22 read-only switch on every element", file: R, find: "this.faults.has(\"read-only-accepts-set\") && asArg(name) === \"cmi.core.student_id\"", replace: "this.faults.has(\"read-only-accepts-set\")" },
  { id: "r23 records not keyed by course", file: R, find: "[courseId, learnerId, itemId].join(", replace: "[learnerId, itemId].join(" },
];

/** A mutation of the driver, run on a copy against one fault switch; `cause` must appear in the failure. */
interface DriverMutation {
  id: string;
  find: string;
  replace: string;
  fault: string;
  cause: string;
}
const D = "web/verify/lms-e2e.ts";
const DRIVER: DriverMutation[] = [
  { id: "e1 wrong category expected", fault: "comments-not-supported", cause: "the verdict is RTE3 (RTE2",
    find: "verdict: \"RTE2\", why: \"Course I sco05", replace: "verdict: \"RTE3\", why: \"Course I sco05" },
  { id: "e2 verdict reader cannot see RTE1", fault: "no-optional-elements", cause: "the verdict is RTE1 (none",
    find: "(RTE[123])", replace: "(RTE[23])" },
  { id: "e3 a mandatory element counted as optional", fault: "no-optional-elements", cause: "mandatory: cmi.comments",
    find: "named.filter((n) => !OPTIONAL_ELEMENT.test(n))", replace: "named.filter((n) => !OPTIONAL_ELEMENT.test(n) || n === \"cmi.comments\")" },
];

/**
 * A mutation of the shipped LMS pages: the courses are rebuilt with it into a scratch folder (the site is not
 * touched) and the driver runs on them in the given mode; `cause` must appear in the failure.
 */
interface OriginMutation extends Mutation {
  args: string[];
  cause: string;
}
const PAGE = "web/lms/standin-page.ts";
const ORIGINS: OriginMutation[] = [
  { id: "o1 a SCO runs on a damaged session", file: PAGE, args: ["--interrupt", "damaged"], cause: "sco04's bar after the session was lost",
    find: "if (!storageBlocked && state() === \"present\") {", replace: "if (!storageBlocked && state() !== \"missing\") {" },
  { id: "o2 a SCO runs with no session", file: PAGE, args: ["--interrupt", "cleared"], cause: "the first SCO's bar",
    find: "if (!storageBlocked && state() === \"present\") {", replace: "if (!storageBlocked && state() !== \"damaged\") {" },
  { id: "o3 a damaged session reported as missing", file: PAGE, args: ["--interrupt", "damaged"], cause: "sco04 says its checks did not run",
    find: "const m = REFUSAL_MESSAGES[st];", replace: "const m = REFUSAL_MESSAGES.missing;" },
  { id: "o4 a loaded session file drops the log", file: "src/lms/standin.ts", args: ["--cross-site"], cause: "storage now holds the file's session and log",
    find: "storage.setItem(LOG_KEY, JSON.stringify(o.log));", replace: "storage.setItem(LOG_KEY, \"[]\");" },
  { id: "o5 the SCO bar never explains kept-apart storage", file: PAGE, args: ["--cross-site"], cause: "explains storage kept apart",
    find: "function framedByAnotherOrigin(): boolean {", replace: "function framedByAnotherOrigin(): boolean {\n  return false;" },
  { id: "o6 the console never says storage is not shared", file: "web/lms/console.ts", args: ["--cross-site"], cause: "do not share storage",
    find: "if (sharesStorageWithOpener(s) === \"no\") {", replace: "if (sharesStorageWithOpener(s) === \"never\") {" },
];

/**
 * A mutation of the port's extra-checks course (src/lms/extra-checks.ts, web/lms/extra-page.ts): the course is
 * rebuilt with it into a scratch folder and web/verify/lms-extra-e2e.ts runs on it; `cause` must appear in the
 * failure.
 */
interface ExtraMutation extends Mutation {
  cause: string;
}
const XC = "src/lms/extra-checks.ts";
const XP = "web/lms/extra-page.ts";
const PASSED = "passed: got.value === expected && got.error === \"0\"";
const EXTRA: ExtraMutation[] = [
  { id: "x1 an empty entry passes as resume", file: XC, cause: "entry-never-resume: check resume passed, expected it to fail",
    find: PASSED, replace: "passed: (got.value === expected || (id === \"resume\" && got.value === \"\")) && got.error === \"0\"" },
  { id: "x2 \"not attempted\" passes as a kept status", file: XC, cause: "status-not-kept: check status-incomplete-kept passed, expected it to fail",
    find: PASSED, replace: "passed: (got.value === expected || got.value === \"not attempted\") && got.error === \"0\"" },
  { id: "x3 launch 1 exits with logout, not suspend", file: XC, cause: "clean: check resume failed, expected it to pass",
    find: "{ element: \"cmi.core.exit\", value: \"suspend\" },", replace: "{ element: \"cmi.core.exit\", value: \"logout\" }," },
  { id: "x4 launch 2 does not set completed", file: XC, cause: "clean: check status-completed-kept failed, expected it to pass",
    find: "export const SECOND_WRITES: readonly Write[] = [{ element: \"cmi.core.lesson_status\", value: \"completed\" }];", replace: "export const SECOND_WRITES: readonly Write[] = [];" },
  { id: "x5 no record taken as launch 1 whatever the entry", file: XC, cause: "record removed after launch 1: the page ended in",
    find: "if (entry.value !== \"ab-initio\" || entry.error !== \"0\") {", replace: "if (false) {" },
  { id: "x6 browse mode not refused", file: XC, cause: "first launch in browse mode: the page ended in",
    find: "if (mode.value === \"browse\") {", replace: "if (mode.value === \"browsed\") {" },
  { id: "x7 the page marks every check passed", file: XP, cause: "entry-never-resume: the page shows",
    find: "li.className = c.passed ? \"passed\" : \"failed\";", replace: "li.className = \"passed\";" },
  { id: "x8 one press removes the record", file: XP, cause: "start again: one press removed the record",
    find: "if (resetButton.dataset.armed !== \"yes\") {", replace: "if (false) {" },
  { id: "x9 a damaged record is judged", file: XP, cause: "damaged record: the page",
    find: "if (stored === \"damaged\") {", replace: "if (stored === null && stored !== null) {" },
  { id: "x10 LMSFinish before the results are shown", file: XP, cause: "launch 1: status at LMSFinish was",
    find: "  showChecks(record);\n  if (plan.launch < LAUNCHES) {", replace: "  call('LMSFinish(\"\")', () => api.LMSFinish(\"\"));\n  showChecks(record);\n  if (plan.launch < LAUNCHES) {" },
];

/** the extra checks' plan and record (src/lms/extra-checks.ts), against test/lms-extra-checks.test.ts */
const EXTRA_PLAN: Mutation[] = [
  { id: "p1 a new attempt on launch 3 is judged", file: XC, find: "if (entry.value === \"ab-initio\") {", replace: "if (false) {" },
  { id: "p2 another learner's record is judged", file: XC, find: "if (id !== record.studentId) {", replace: "if (false) {" },
  { id: "p3 a refused write goes unnoticed", file: XC, find: "const refused = last.writes.filter((w) => w.returned !== \"true\");", replace: "const refused = last.writes.filter(() => false);" },
  { id: "p4 a launch left before LMSFinish is refused", file: XC, find: "...(last.finish === null || last.finish === \"true\" ? [] :", replace: "...(last.finish === \"true\" ? [] :" },
  { id: "p5 a record of another format is read", file: XC, find: "rec.format !== EXTRA_FORMAT || ", replace: "" },
];

const restore = new Map<string, string>();
function restoreAll(): void {
  for (const [path, text] of restore) writeFileSync(path, text);
  restore.clear();
}
process.on("SIGINT", () => {
  restoreAll();
  process.exit(130);
});

/** The file's text with one exact occurrence replaced; throws unless it occurs exactly once (find uses \n). */
function mutated(text: string, find: string, replace: string): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const f = find.replaceAll("\n", eol);
  const count = text.split(f).length - 1;
  if (count !== 1) throw new Error(`found ${count} times`);
  return text.replace(f, () => replace.replaceAll("\n", eol));
}

const node = (args: string[]) => spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", ...args], { cwd: port, encoding: "utf8", timeout: 600000 });

let total = 0;
const bad: string[] = [];

function runUnit(set: Mutation[], testFile: string): void {
  for (const m of set) {
    total++;
    const path = join(port, m.file);
    const orig = readFileSync(path, "utf8");
    let next: string;
    try {
      next = mutated(orig, m.find, m.replace);
    } catch (e) {
      bad.push(m.id);
      console.log(`${m.id}: NOT APPLIED (${(e as Error).message})`);
      continue;
    }
    restore.set(path, orig);
    writeFileSync(path, next);
    try {
      const r = node(["--test", testFile]);
      const failed = (r.stdout.match(/^not ok \d+ - (.*)$/gm) ?? []).map((s) => s.replace(/^not ok \d+ - /, "").slice(0, 60));
      if (r.status === 0) bad.push(m.id);
      console.log(`${m.id}: ${r.status !== 0 ? "caught" : "SURVIVED"}${failed.length ? " by: " + failed.join(" | ") : ""}`);
    } finally {
      writeFileSync(path, orig);
      restore.delete(path);
    }
  }
}

function runDriver(): void {
  const orig = readFileSync(join(port, D), "utf8");
  for (const m of DRIVER) {
    total++;
    const copy = join(port, "web/verify", `mutant-${m.id.split(" ")[0]}.ts`);
    try {
      writeFileSync(copy, mutated(orig, m.find, m.replace));
    } catch (e) {
      bad.push(m.id);
      console.log(`${m.id}: NOT APPLIED (${(e as Error).message})`);
      continue;
    }
    try {
      const r = node([copy, "--faults", m.fault]);
      const out = (r.stdout ?? "") + (r.stderr ?? "");
      const caught = r.status !== 0 && out.includes(m.cause);
      if (!caught) bad.push(m.id);
      const line = out.split("\n").find((l) => l.includes("FAIL ")) ?? "";
      console.log(`${m.id}: ${caught ? "caught" : "SURVIVED"} (${m.fault})${line ? ": " + line.trim().slice(0, 140) : ""}`);
    } finally {
      if (existsSync(copy)) rmSync(copy);
    }
  }
}

async function runOrigins(): Promise<void> {
  const { buildCourses } = await import("./build-lms-courses.ts");
  const scratch = mkdtempSync(join(tmpdir(), "scorm12-mutate-origins-"));
  try {
    for (const m of ORIGINS) {
      total++;
      const path = join(port, m.file);
      const orig = readFileSync(path, "utf8");
      let next: string;
      try {
        next = mutated(orig, m.find, m.replace);
      } catch (e) {
        bad.push(m.id);
        console.log(`${m.id}: NOT APPLIED (${(e as Error).message})`);
        continue;
      }
      const courses = join(scratch, m.id.split(" ")[0]!);
      restore.set(path, orig);
      writeFileSync(path, next);
      try {
        await buildCourses(courses);
      } finally {
        writeFileSync(path, orig);
        restore.delete(path);
      }
      const r = node(["web/verify/lms-e2e.ts", ...m.args, "--courses", courses]);
      const out = (r.stdout ?? "") + (r.stderr ?? "");
      const caught = r.status !== 0 && out.includes(m.cause);
      if (!caught) bad.push(m.id);
      const line = out.split("\n").find((l) => l.includes("FAIL ")) ?? "";
      console.log(`${m.id}: ${caught ? "caught" : "SURVIVED"} (${m.args.join(" ")})${line ? ": " + line.trim().slice(0, 140) : ""}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function runExtra(): Promise<void> {
  const { writeExtraCourse } = await import("./build-lms-extra.ts");
  const scratch = mkdtempSync(join(tmpdir(), "scorm12-mutate-extra-"));
  try {
    for (const m of EXTRA) {
      total++;
      const path = join(port, m.file);
      const orig = readFileSync(path, "utf8");
      let next: string;
      try {
        next = mutated(orig, m.find, m.replace);
      } catch (e) {
        bad.push(m.id);
        console.log(`${m.id}: NOT APPLIED (${(e as Error).message})`);
        continue;
      }
      const courses = join(scratch, m.id.split(" ")[0]!);
      restore.set(path, orig);
      writeFileSync(path, next);
      try {
        writeExtraCourse(courses);
      } finally {
        writeFileSync(path, orig);
        restore.delete(path);
      }
      const r = node(["web/verify/lms-extra-e2e.ts", "--courses", courses]);
      const out = (r.stdout ?? "") + (r.stderr ?? "");
      const caught = r.status !== 0 && out.includes(m.cause);
      if (!caught) bad.push(m.id);
      const line = out.split("\n").find((l) => l.includes(m.cause)) ?? out.split("\n").find((l) => l.trim().startsWith("- ")) ?? "";
      console.log(`${m.id}: ${caught ? "caught" : "SURVIVED"}${line ? ": " + line.trim().slice(0, 160) : ""}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const UNIT_SETS: Record<string, [Mutation[], string]> = {
  session: [SESSION, "test/lms-session.test.ts"],
  "log-reader": [LOG_READER, "test/lms-log-reader.test.ts"],
  standin: [STANDIN, "test/lms-standin.test.ts"],
  console: [CONSOLE, "test/lms-console.test.ts"],
  runtime: [RUNTIME, "test/lms-harness-runtime.test.ts"],
  "extra-plan": [EXTRA_PLAN, "test/lms-extra-checks.test.ts"],
};
const which = process.argv[2] ?? "all";
if (!(which in UNIT_SETS) && which !== "driver" && which !== "origins" && which !== "extra" && which !== "all") {
  console.error(`usage: mutate-lms.ts [${[...Object.keys(UNIT_SETS), "driver", "origins", "extra", "all"].join("|")}]`);
  process.exit(2);
}
try {
  for (const [name, [set, testFile]] of Object.entries(UNIT_SETS)) {
    if (which === name || which === "all") {
      console.log(`--- ${name} (${testFile})`);
      runUnit(set, testFile);
    }
  }
  if (which === "driver" || which === "all") {
    console.log("--- driver (web/verify/lms-e2e.ts, in Chrome)");
    runDriver();
  }
  if (which === "origins" || which === "all") {
    console.log("--- origins (the shipped LMS pages, rebuilt into scratch courses; web/verify/lms-e2e.ts in Chrome)");
    await runOrigins();
  }
  if (which === "extra" || which === "all") {
    console.log("--- extra (the port's extra-checks course, rebuilt into scratch; web/verify/lms-extra-e2e.ts in Chrome)");
    await runExtra();
  }
} finally {
  restoreAll();
}
console.log(`\n${total - bad.length}/${total} caught${bad.length ? "; not caught or not applied: " + bad.join(", ") : ""}`);
process.exit(bad.length ? 1 : 0);
