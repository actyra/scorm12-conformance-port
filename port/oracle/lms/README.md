# LMS Run-Time Environment test: how the original works

Findings that shape the port of the original's LMS Run-Time Environment Conformance Test. Each names its evidence:
the decompiled classes of `legacy/testsuite.jar` (CFR 0.152), and the suite's pages and test courses as the
installer ships them (`CTS1_2_7STSetup.exe`, cabinet `Data1.cab`; the two courses are also in
`port/oracle/cp/seeds/LMSTestCourse0{1,2}.zip`). Checked 2026-12-01.

## The parts

| Part | What it does | Evidence |
|---|---|---|
| `LMSRTEInstructions.htm` (suite page, run from the tester's disk) | The wizard: starts or deletes the test session, asks whether each course was imported, takes the two learners' ids, asks whether the LMS claims to support `cmi.core.credit` and `cmi.core.lesson_mode`, and at the end asks the applet for the verdict | applet calls listed by `applet-calls.ts` |
| Test courses `LMSTestCourse01` (9 SCOs) and `LMSTestCourse02` (3 SCOs) | Imported into the LMS under test and launched there by the tester, as the two learners. Each SCO's script (`lmsrtefunctions.js` plus the page's own) calls the LMS's API and judges every answer | the courses |
| `LMSRTEApplet` (`LMSTestCourse.jar`, signed, one in every SCO page and in the wizard) | Keeps the session; checks value types (`TypeVerifier`); sends log messages; computes the verdict | `org/adl/testsuite/rte/lms/` |
| `LogReader` / `LogReaderThread` (applet in the suite's log page) | Listens on TCP port 8083 for log messages and shows or files them | `org/adl/util/LogReader*.java` |

## The session

- A Java-serialized `LMSRTESession` in a file named `\lmsrte`: the root of the current drive
  (`LMSRTESessionInterface.LMSRTEDataFile`). The wizard and all 12 SCOs read and write the same file.
- Every applet getter re-reads the file; every setter reads it, changes one field and writes it back.
- A read that fails returns a fresh default session, with no error reaching the page (`getLMSRTESession`).
- `initializeSession` writes a fresh session only once per Java runtime: `sessionInitialized` is a static field.
- Defaults (`LMSRTESession()`): `apiConformant` true, `launchConformant` false, `dmMandatory` true,
  `dmSomeOptional` false, `dmAllOptional` true; learners "Student, Joe" and "Learner, Mary"; and each SCO's
  manifest values (launch data, mastery score, maximum time, time limit action) hard-coded for the checks.

## The verdict (`LMSRTEApplet.getConformanceCategory`, `reportConformance`)

Only when every one of the 12 SCOs has status "completed" (course 1 first, then course 2; the first other status
found is returned instead):

- API conformant, launch conformant and mandatory data model all true: LMS-RTE1; then all optional elements:
  LMS-RTE3, else some optional: LMS-RTE2.
- Otherwise: "The LMS is Non-conformant".
- Session not completed: "Error - Unable to determine conformance status."
- Then the line that a self-test is not ADL certification.

## The log

- `LogWriter.writeMsg(type, text)` sends `type + text` as one line to `localhost:8083`.
- `LogReaderThread` takes the first character of each line as the type and the rest as the text:
  - types 4 (terminate), 5 (conformant) and 6 (info, shown as 0) go to the page on screen, through
    `eval('writeLogEntry("<type>", "<text>")')`: the text is not escaped;
  - every other type (0 info, 1 warning, 2 passed, 3 failed, 9 other) goes only to the log file
    `LMSRTE\tempdir\LMSLogs\<date>_LMSRTE_Log.htm`, as HTML with the type's icon and colour.
- So the screen shows the summary; the per-check detail is only in the log file.
- `LMSRTEApplet.writeLogEntry` adds "ERROR: " to type 3 and "WARNING: " to type 1 before sending.

## Calls to the applet (`applet-calls.ts`)

200 calls to 40 methods, all through the global `lmsRTEApplet`. Every session write that sets up the test
(`initializeSession`, `deleteSession`, the import flags, the credit and mode claims, the learner ids and
registrations) and `reportConformance` are made by the wizard page, not by the courses.

Nine calls are to `setAPIConformant`, which the applet does not have (its method is `setApiConformant`):
`lmsrtefunctions.js` lines 220, 1007 and 1013 (in both courses) and course 2 `sco02.htm` lines 129, 135 and 321.
Through the Java plug-in such a call throws in the page, which ends the script that made it; the session's
`apiConformant` is not changed by these paths.

## The type check (`TypeVerifier.verifyType`)

The SCOs pass every value the LMS returns to `verifyElementType(element, value)`. It finds the element by Java
reflection over `SCODataVerifier`, with method names built from the request (`get` + the element name in camel
case; `getClass` becomes `getTheClass`). A lookup that fails prints the exception and falls back to an empty
category or element; an empty element has no check, so the value is judged "false".

- Ported in `src/lms/type-verifier.ts`, with reflection as explicit tables.
- `reflection-oracle.js` records what Java reflection reports on the original classes (`reflection-golden.json`);
  the test holds the port's tables to it.
- `type-verifier-cases.ts` makes 166 element names (every `cmi...` literal in the courses, every SCORM 1.2 element
  in plain, indexed and nested forms, keywords, and names that probe the lookup) times 94 values (aimed at every
  check). `type-verifier-oracle.js` runs all 15,604 through the original (`type-verifier-golden.json`): 4,119
  "true", 10,263 "false", and 1,222 exceptions the original does not catch (752 `ClassCastException`, 282
  `NoSuchElementException`, 188 `ArrayIndexOutOfBoundsException`), which reached the SCO's script. The port gives
  the same result, the same exception, and the same printed lines on every case (`test/lms-type-verifier.test.ts`).
- No request reaches `CMIInteractionDataUtil`: `cmi.interactions.n.<element>` stops at `CMIInteractionsUtil`,
  which has no `getId`, `getTime` and so on, so every interaction value is judged "false". The port keeps this.
- Like every golden record here, these were made on Java 8, whose `Integer.parseInt` takes a leading "+".

## The session and the verdict, ported

- Ported in `src/lms/session.ts`: the session's data (field names as the original's), the applet's 48 public
  methods, the verdict, and the log line format. The file becomes a `SessionStore`, the static fields an
  `AppletRuntime`, and the TCP connection a `LogSink`.
- `session-scenarios.ts` makes 201 call sequences (7,171 calls) the way the pages make them: a fresh session
  read in full; every verdict flag combination with every SCO completed or one SCO not (incomplete,
  terminated, empty, "Completed"); current-SCO bookkeeping; the wizard's answers; indexes out of range; log
  messages of every type, with null and multi-line text; a session that was never started; a session deleted
  behind the applet's back; and `initializeSession` twice. `session-oracle.js` runs them on the original applet
  under `jjs`, listening on port 8083 itself, and records each call's return value or exception, each log line,
  and the applet's public methods with their signatures (`session-golden.json`). Reruns are byte-identical.
  It refuses to run if `\lmsrte` exists, and deletes the one it makes.
- The port gives the original's result or exception on every call and the original's log lines in every
  scenario (`test/lms-session.test.ts`). Seven planted faults (fresh session on every `initializeSession`, a
  cached session, the optional checks swapped, `setCurrentSCO` leaving the other course's index, statuses
  compared without case, no "WARNING: " prefix, a null text sent as "null") each fail it.

Findings the port keeps:

- The verdict's last line names an "ADL Accredited Auditor"; `VersionHandler`'s own copy says "Certified".
- Statuses are compared with `equals`: a SCO whose status is "Completed" is not complete, and the verdict is
  "Error - Unable to determine conformance status."
- A log type is sent as given, and the log reader takes the first character as the type: type "" with text
  "no type" arrives as type "n", type "12" as type "1"; a message with a line break arrives as two lines, the
  second with its first character as its type.
- `writeLogEntry(null, ...)` throws `NullPointerException`; so `LogWriter`'s own default for a null type ("9")
  is never reached.
- A course other than 1 or 2 prints "LMSRTESession.getLMSRTESco -- Invalid SCO requested" and the call then
  throws `NullPointerException`; an index outside a course throws `ArrayIndexOutOfBoundsException`.
- With no session file, every read prints a stack trace to the Java console (76 such reads, 1,492 console lines, in one oracle run)
  and carries on with the defaults. The port counts these reads (`readFailures`) so the course can say so
  instead of carrying on.

## Argument types at the call sites

From `applet-calls.ts --tsv` over the courses and the suite's pages (2026-12-01):

- No page calls `getLMSRTESco`, so no page calls Java methods on an object the applet returns.
- Every `int` argument is a number literal (`testLaunch(1, 3)`), a sum or difference of one (`sco-1`), or an
  `int` the applet itself returned (`counter` from `getCourseOneCurrentSCOIndex()`, then `counter++`;
  `visit` from `getCurrentSCOLaunchCount()`). Every `boolean` argument is `true` or `false`.
- Most `String` arguments are literals, strings built by concatenation, or form field values
  (`inst.student1Id.value`). Two are not strings:
  - **The log type.** `lmsrtefunctions.js` (identical in both courses) defines `_INFO = 0` ... `_OTHER = 9`
    as **numbers** and passes them straight to `writeLogEntry(String, String)`; the wizard does the same
    through `summaryLog.writeSummaryLogInfo`. So almost every log call converts a number to a Java String.
    The stand-in takes it as its JavaScript string ("3"). This is **inferred**: had the plug-in made "3.0",
    the applet's `type.equals("3")` would never add "ERROR: ", and every line on the log page would show a
    stray ".0".
  - **What the LMS under test returned from `LMSGetValue`**, passed to `verifyElementType`. The suite does
    not control its type. The stand-in takes null and undefined as Java `null` (which the type check reads as
    ""), and a number or boolean as its JavaScript string. **This is an assumption.** How IE's Java plug-in
    converted these was not found: Oracle's LiveConnect page refused the fetch (HTTP 403), and the WebKit and
    Mozilla LiveConnect 3 tests describe other browsers. The choice decides some verdicts: for
    `cmi.core.score.raw`, `entry`, `exit`, `session_time`, `total_time` and the `student_data` elements, ""
    passes the type check and the string "undefined" fails it. The stand-in lists every call that relied on it.
- The stand-in refuses any other conversion with an error naming it.
- An earlier version of this section (PR #15 as first opened) said every call site passes a literal of the
  parameter's type; that missed the number log types.

## The log page

Recorded by `log-reader-oracle.js` (`npm run oracle:lms-log-reader`, `log-reader-golden.json`, reruns
byte-identical), from `org.adl.util.LogReader`, `LogReaderThread` and `LogWriter`, and from the suite's pages
(2026-12-02):

- **Two paths to the screen.**
  - The wizard calls the log page's applet directly (`summaryLog = parent.log.logReader`, then
    `summaryLog.writeSummaryLogInfo(type, text)`). Every wizard message reaches the screen, whatever its type
    (passed, failed, other, info); none goes to the file.
  - The SCOs' applets send lines over TCP. The reader routes those: types 4, 5 and 6 to the screen (6 shown
    as 0), every other type only to the log file.
- **One connection per browser.** `LMSRTEApplet.logWriter` is static, so every SCO page in one browser shares
  a single connection and a single reader thread.
- **The reader thread's end.**
  - A line "ENDTHREAD" ends it and closes the shared log file. `LogWriter.sendEOF`, the only sender of that
    line, is never called, so this does not happen in the suite.
  - An empty line ends it with `StringIndexOutOfBoundsException`. Every later line on that connection, from
    every SCO and from the wizard's own applet (the verdict), is lost.
  - An empty line arises when a message text holds a blank line or ends in a carriage return. Lines are split
    as `BufferedReader.readLine` splits them (at `\r\n`, `\r` or `\n`), after `println` adds the Windows line
    separator. Message texts include values the LMS under test returned (error strings, diagnostics), so this
    is reachable by an LMS's answers.
  - When the sender has gone, `readLine` returns null and the thread's loop goes round again without end.
- **Screen text goes through `eval`, unescaped**: `writeLogEntry("<type>", "<text>")`. No text the pages send
  to the screen holds a raw double quote or backslash (the wizard writes `&quot;`). The one escape that
  matters is `outputLogFileRef`'s link, whose `\"` the eval turns into `"`. That call passes the type
  "_OTHER", which the log page's `type == 0` ... `type == 5` tests all reject, so the link is shown in the
  default black.
- **The log file** is `<date>_LMSRTE_Log.htm`: a fixed header (`LogReader.setupFile`) and then each line as
  HTML with its type's icon and colour (`transformMessage`), the text unescaped.
- The wizard builds the file's date from `getYear()`, which in IE gives the full year and in other browsers
  the year minus 1900.
- Not recorded: text outside ASCII. Sender and reader both used the platform's charset, so what survived
  depended on the tester's machine.

## The log page, ported

- Ported in `src/lms/log-reader.ts`:
  - `readLines` splits what was sent as `readLine` split it.
  - `routeLine` and `runReader` route lines and record where and why the reader stopped, with what it never read.
  - `summaryEval` builds the string the page evaluated; `transformMessage` and `LOG_FILE_HEADER` make the log file.
  - `logPageEntry` is the log page's `writeLogEntry`, and `wizardLogDate` the wizard's file date.
  - `decodeEval` gives what a browser's eval showed for a screen line, or null where it would not have
    shown the text.
- `test/lms-log-reader.test.ts` holds the port to the original three ways:
  - the Java classes, through `log-reader-golden.json`;
  - the log page's own `writeLogEntry`, cut from `legacy/TestSuite/remoteLog.htm` and run, for 72 type and
    message pairs;
  - a real eval in sloppy mode for 75 screen lines, including every escape form, malformed escapes and raw quotes.
- Ten planted faults each fail a check:
  - splitting only at LF;
  - type 6 sent to the file;
  - type 6 shown as 6;
  - types compared as strings on the log page;
  - the wrong icon for type 3;
  - reading on past an empty line;
  - an unknown escape keeping its backslash;
  - today's `getYear`;
  - the header's `&nbsp` normalised;
  - a raw quote decoded as if escaped.
- Left out: `transformMessage`'s branches for types 4 and 5. Those types always go to the screen, so the
  branches can never run (a planted fault in one survived for that reason).

## The session's lifetime

- `initializeSession` is called once, by the suite's wizard (`LMSRTEInstructions.htm:161`), directly after
  `deleteSession` (`:160`), on the "continue" button. `deleteSession` clears `sessionInitialized`, so on that
  path the static flag always lets the fresh session through. No course page calls either method. So whether
  the flag lasts for one Java runtime (the original) or one page (the port) changes nothing the suite does.

## What this means for the port

- The session moves from `\lmsrte` to the browser's storage on the LMS's content site, with a session file as
  the fallback (decided by the project owner, 2026-12-01). A page on another site cannot write there, so the
  wizard's steps and the verdict move into the test course.
- The applet becomes a script object with the same 40 methods and the same Java behaviour; a call to a method it
  does not have still throws.
- The log keeps the original's split: the on-screen summary, and the detail as the original's log file.

## The test courses and the console, ported

`scripts/build-lms-courses.ts` rebuilds ADL's two courses from `oracle/cp/seeds/` (the site serves them at
`lms/`). Every patch is in `src/lms/course-patches.ts`, with its reason, and must match exactly as many times
as it says or the build stops. `lms-courses.json`, written next to the zips, lists every file's fate.

- Each of the 12 SCO pages: the applet `<object>` becomes `<script src="../../lmsrte/standin.js">`, and the body's
  `onload` function is passed to `lmsRTEStandIn.run`, which calls it only when a test session is present.
  Otherwise the page says why it did not run and writes nothing. If a session arrives later (started in the
  console, or loaded from a file), the page offers a button to run its checks; it never starts them by itself.
- The jar is removed. The manifest's jar resource lists the added `lmsrte/` files instead. The port's Content
  Package test reports each rebuilt course as it reports ADL's, except two meta-data log numbers, which move 9
  further on because that resource now lists 10 files, not 1 (`test/lms-console.test.ts`).
- `lmsrte/` holds the stand-in, the test console, ADL's wizard page (patched: the stand-in in place of its
  applet, `parent.lmsConsole.logReader` in place of the log frame's applet, IE's `getYear`, the course links
  on the site), its stylesheet and the five log icons. ADL's trademark image is not shipped.
- The console (`web/lms/console.ts`) plays the log frame. Its `logReader` is the log page's applet as the
  wizard calls it. The wizard's lines (and the tester's comments, as `LogEditor.htm` sent them, straight to
  `writeLogEntry("6", ...)`) are kept under their own key, each stamped with the number of SCO log lines stored
  when it was written, so the two merge in order (`src/lms/console-log.ts`) without two windows rewriting one
  key. The SCOs' lines are routed as the reader routed them; where it would have stopped, the console marks the
  spot and greys what follows. A line whose script would not have run is shown greyed under a note.
- Save log writes the log as shown in the page `readInLog` built, named as `saveLog` named it
  (`TestLog_<month>_<day>_<hour><minute>.htm`, unpadded). The results file is the reader's file, named as
  the wizard named it. Both are written as UTF-8.
- Kept as ADL wrote them: the pages' own `alert` and `confirm` calls (44 of them are part of the test: API
  errors, "Please launch the next SCO", the out-of-sequence questions); the wizard's `confirmQuit` warning on
  leaving; and the nine calls to `setAPIConformant`, a method the applet does not have, which throw as they
  did through the plug-in (seen in the browser: an out-of-sequence launch writes its failure, then stops there).
