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
  compared without case, no "WARNING: " prefix, a null text sent as "null") each fail it
  (`npm run mutate:lms -- session`).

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
- Ten planted faults each fail a check (`npm run mutate:lms -- log-reader`):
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
  errors, "Please launch the next SCO", the out-of-sequence questions; 40 more sit behind `_Debug = false`.
  Both counts take each file once, so the script both courses share counts once, and leave out the wizard's
  four confirms); the wizard's `confirmQuit` warning on leaving; and the nine calls to `setAPIConformant`, a
  method the applet does not have, which throw as they did through the plug-in (seen in the browser: an
  out-of-sequence launch writes its failure, then stops there).

## The stand-in LMS

`web/verify/lms/` holds an LMS made only to run ADL's LMS test end to end. It is not on the site and is not
offered as an LMS. `npm run verify:lms` runs the test once. `npm run verify:lms-faults` runs it clean, once
per fault switch, once with the content on another site and once each with the session cleared and damaged
(16 runs), each in a fresh headless Chrome; CI runs the second.

### What it is built from

- **The data model is ADL's.** Vocabularies, read-only and write-only elements, `_children`, `_count` and
  error codes 201 to 405 come from `src/datamodel`. A SCO's first launch is built by
  `SCORTEDriver.initSCOData`, from the SCO test.
- **ADL's SCO-test adapter is not used.** `SCORTEDriver` judges a SCO, so it logs and returns "" for a call
  made before `LMSInitialize`. An LMS must set 301 there.
- **The rest comes from the SCORM 1.2 Run-Time Environment book** (`SCORM1.2Spec/SCORM_1.2_RunTimeEnv.doc`,
  sha256 `52ef9297cf673e732fa44836522491ae761741478e78d4ebc18b58f264f0579a`, read as text with
  `antiword -w 0`), section by section:
  - The adapter's states: 3.3.2.2. 301 before `LMSInitialize` and after `LMSFinish`; 201 for an argument other
    than "".
  - The error functions leave the code alone: 3.3.4.
  - What a launch inherits from the last one: 3.4.4, the LMS Behavior rows.
    - `entry`: "ab-initio" on a first launch, then "resume" only after `exit` was "suspend", and otherwise "".
      Addendum 6 (`SCORM_1.2_Addendums.doc`, sha256
      `3286e4c923d33057380f2c0cea49f7d0047b32df23c93e572e9f2f693100fff7`) corrects the row's "resume" to
      "suspend".
    - `total_time`: starts at "0000:00:00.00", and the last `session_time` set is added to it when the session
      ends.
    - `lesson_status`: "not attempted" becomes "completed". Then, for credit, the mastery score against a
      `score.raw` decides "passed" or "failed".
  - Which elements are optional: 3.4.4, each element's "LMS Mandatory" line. 14 are mandatory; `lesson_mode`,
    `score.max`, `score.min`, `comments`, `comments_from_lms` and everything under `objectives`,
    `student_data`, `student_preference` and `interactions` are not.
- **Choices the book leaves open:**
  - A second `LMSInitialize` gets 101.
  - null and undefined arguments count as "".
  - "browse" never gives "browsed", which the book says an LMS "may" set.
  - The mastery score decides "passed" or "failed" only when the SCO set no status. The row says "If a SCO
    sets the cmi.core.lesson_status then there is no problem", and puts the mastery check "after setting the
    cmi.core.lesson_status to "completed"" in the requirements for a SCO that does not.
- **A record is one learner's attempt at one item of one course.** Both courses name their items `I_SCO1` to
  `I_SCO3`, so the course is part of the key.

`test/lms-harness-runtime.test.ts` checks these rules. 24 faults planted one at a time in the runtime were all
caught (`npm run mutate:lms -- runtime`).

`scripts/mutate-lms.ts` holds every planted fault this file counts, 90 in all: the session (7), the log reader
(10), the applet stand-in (8), the test console and course build (17), this runtime (24), the driver (3), the
shipped pages in the cross-site and lost-session runs (6) and the port's extra-checks course (15: 10 in the
page, 5 in the plan).
Each source file is put back after its fault. `npm run mutate:lms` runs them all; it is not part of CI.

### How the run goes

The driver (`web/verify/lms-e2e.ts`) plays the tester:

1. The LMS launches Course I's first SCO. It has no test session, so it writes nothing and makes no API call.
2. "Open test console" opens the console. The wizard's steps 0 to 4 are answered: both imports succeeded,
   Joe Student and Mary Learner are enrolled with the stand-in's IDs, and credit and mode are supported.
3. "Run this SCO's checks" starts Course I.
4. Each SCO's dialogs are answered as their text asks. "Please launch the next SCO" gives the next item;
   "log out of the LMS, then return to this SCO" relaunches the same one.
5. On ADL's ad-hoc API page the driver calls Initialize, then Finish.
6. "Course I Complete", then Course II as Mary Learner, then "Course II Complete".

Before each launch the LMS unloads the SCO on screen, so that SCO's unload handler finishes its own launch,
not the next one.

### The clean run

- **Verdict:** "Conformant - Minimum with All Optional Data Model Elements (LMS-RTE3)".
- **Coverage:** all 12 SCOs ran, in order: sco01 to sco09 of Course I, then sco01 to sco03 of Course II.
- **Dialogs:** 13, each one listed in the driver (`DIALOGS`):
  - 10 times "Please launch the next SCO";
  - sco04's "Part I" and "Part 2";
  - Course II sco02's "Part I".
- **API calls:** 1,854. No warning, failed or terminate line.
- **The verdict:** it reaches the console through the applet's log, as the original's did. The original's
  reader sent type 5 lines to the screen only, so its results file never held the verdict, and the port's
  does not either.
- **What the clean run does not prove.** Its data-model results come from ADL's own data model answering
  ADL's own test, so they are not independent evidence that either is right. The fault switches below are
  what show the test can tell a broken LMS from a working one.

### What ADL's test makes of each fault

Each switch breaks one rule in the stand-in's adapter layer and leaves ADL's data model alone.

| Fault switch | Verdict | Named by |
|---|---|---|
| `total-time-not-accumulated` | Non-conformant | Course I sco04, launches 2 and 3: `ERROR: Expected cmi.core.total_time of ...` |
| `suspend-data-dropped` | Non-conformant | Course I sco04 and Course II sco02, launch 2 |
| `location-dropped` | Non-conformant | the same two SCOs, `lesson_location` |
| `no-301` | Non-conformant | Course I sco03: `LMSGetValue returned "JOE-STUDENT-01", expected empty string` and two more |
| `wrong-student-id` | Non-conformant | Course I sco01, against the ID typed in wizard step 3 |
| `read-only-accepts-set` | Non-conformant | Course I sco 02 and sco08 set `cmi.core.student_id` and expect 403 |
| `comments-not-supported` | RTE2 | WARNING only: Course I sco05's audit (3 lines), sco07 (1), sco08 (3) |
| `no-optional-elements` | RTE1 | 431 WARNING lines; all 427 element names in them are optional: Course I sco02 and sco05 to sco08, Course II sco01 and sco02. sco07 notices the shortened `_children` lists |
| `credit-ignored` | RTE3 | WARNING only, Course II sco01 and sco02 |
| `mode-ignored` | RTE3 | WARNING only, Course II sco01 and sco02 |
| `entry-never-resume` | RTE3 | nothing |
| `status-not-kept` | RTE3 | nothing |

Each run must reach its verdict and name its fault with the lines in `EXPECT`, and no other warning or failure
may appear. Three planted wrong expectations (a wrong category, a verdict reader that cannot see RTE1, and a
mandatory element counted as optional) each made the run fail and name the cause
(`npm run mutate:lms -- driver`).

### The content on another site

Many LMSs serve course content from another site than their own pages (a CDN, a content host). Browsers
then keep a framed SCO's storage apart from a window opened on its own, so the console and the SCOs cannot
share the test session through storage. `web/verify/partition-probe.mjs` measures this. With Chrome
158.0.8127.88 and hosts mapped to 127.0.0.1:

| Page | Reads the content site's top-level storage | Reads what its frame wrote |
|---|---|---|
| `cdn.test` framed by `lms.test` (cross-site) | no | (it is the frame) |
| a `cdn.test` popup opened by that frame | yes | no |
| `localhost:Q` framed by `localhost:P` (same site, control) | yes | (it is the frame) |
| a `localhost:Q` popup opened by that frame | yes | yes |

Two ports of one host are one site, so a cross-site test needs two host names, not two ports.

`lms-e2e.ts --cross-site` runs the whole test that way: the LMS's page is on `lms.test` and frames the
stand-in's player and both courses on `cdn.test`. What the run checks:

- The first SCO has no session, makes no API call, and its bar explains storage kept apart for a frame
  under another site. The console says it and the SCO page do not share storage. Neither note appears in the
  same-site run.
- After wizard step 4 the session is in the console's storage only. The waiting SCO still says "no test
  session", offers no run and makes no call: no session is made up on its side.
- The tester carries the session with session files, as the console's note says: console to SCO after step 4
  (the SCO then offers to run its checks), SCO to console after each course. After each load, the receiving
  side holds the file's session byte for byte and the same log.
- The run ends RTE3, all 12 SCOs in order, the same 13 dialogs, and no warning or failed line.

### A session lost mid-course

`lms-e2e.ts --interrupt cleared|damaged`: after Course I's sco03 ends, the tester saves a session file from
its bar. Then the SCO side's stored session is removed ("cleared"), or cut in half as a broken write would
leave it ("damaged"), before sco04 launches. In both runs:

- sco04's bar says "This SCO's checks did not run." with the message for that state: "No LMS test session was
  found ..." or "The LMS test session stored in this browser for this site is damaged ...".
- sco04 makes no API call and shows no dialog.
- Storage stays as sco04 found it: no new session in place of the cleared one, and the damaged text kept, not
  replaced.
- The tester loads the saved file, as the message says, and presses "Run the checks". The run goes on and
  ends RTE3 with all 12 SCOs in order.

**One gap, recorded, not changed:** the console says nothing when the session is lost during a course. Only
the SCO's bar tells the tester, at the next SCO.

Six planted faults in the shipped pages each made one of these runs fail and name the cause
(`npm run mutate:lms -- origins`; each is built into scratch copies of the courses, so the site is not
touched):

- a SCO that runs on a damaged session;
- a SCO that runs with no session;
- a damaged session reported as missing;
- a loaded session file that drops the log;
- a SCO bar that never explains kept-apart storage;
- a console that never says storage is not shared.

### No live recording of the original

The SCO test has a live recording: ADL's original page and applet, run in Edge's IE mode with the Java 8
plugin, compared call by call with the port (`oracle/live/README.md`, 0 divergent calls in 4,340). The plan
was to record the original LMS test the same way, with ADL's original course pages against the stand-in
LMS above. There is no such recording, for this reason.

**ADL's LMS applet cannot keep its session under Java 8 as installed here.** Probe (`live-probe/`): a page
with the course's applet tag, copied from `sco01.htm`, and the course's own `LMSTestCourse.jar`, taken from
the installed suite (`H:\ADL\TestSuite1_2_7\TestSuite\LMSRTE\Courses\LMSTestCourse01.zip`). It was opened
with `msedge --ie-mode-file-url` from `file:///H:/`, the one location on Java's exception site list.
Seen, 2026-12-03, JRE 1.8.0_491, Edge 158:

- Java stopped with "Do you want to run this application?" and: "The following resource is signed with a weak
  signature algorithm MD5withRSA and is treated as unsigned: file:/H:/ADL/lms-live-probe/LMSTestCourse.jar".
- This JRE's `lib/security/java.security` (line 711) has `jdk.jar.disabledAlgorithms=MD2, MD5, ...`.
- The jar's signing chain runs through "VeriSign Class 3 Code Signing 2001 CA", valid until 2011-12-02. The
  jar's manifest has no `Permissions`, `Codebase` or `Application-Name` attribute.

An unsigned applet runs in Java's sandbox, which cannot read or write local files. The applet keeps the whole
test session in `\lmsrte` at the root of the drive (see "The session"): every getter re-reads it and every
setter writes it. So under this Java the wizard's session cannot reach any SCO. A read that fails gives a
default session with no error, so the SCOs would judge against defaults and the run would not show the
original's behaviour. The probe was cancelled at Java's prompt. Nothing ran, and `H:\lmsrte` was not
created.

**Looked for and not found:**
- ADL's SCORM 1.2 Sample RTE, as an LMS of the same era. Both copies of `SCORM1_2_SampleRTE1_2_2.zip` in the
  resources folder are 130 KB saved web pages, not archives.
- The only real copy, `SRTE1_2_2Setup.exe` (2009, InstallShield), cannot be listed without being run, so it
  was not run.
- A different LMS would not help anyway: the plan is a comparison with the port against the same stand-in
  rules.

**What a recording would need (a decision for the project owner, not taken):**
- either re-enable MD5 jar signatures in this JRE's `java.security`, which weakens Java's checks for every
  applet on the machine;
- or re-sign `LMSTestCourse.jar` with a local certificate and a `Permissions: all-permissions` manifest
  attribute. That changes the jar's signature and manifest, not its classes.

Either way, the remaining pieces would be: the original pages under `H:\`, an ES5 bridge page whose `API`
forwards each call by synchronous request to the stand-in LMS running in Node, and the suite's log page
listening on port 8083.

**What stays unproven without it:** that ADL's own SCO pages and applet, as shipped, produce the same log
lines as the port against the same LMS, in a browser. What is checked instead, piece by piece:

- **The applet:** the original jar itself, run under `jjs` outside a browser, where the sandbox does not
  apply. 201 call sequences, 7,171 calls; the port gives the same results, exceptions and log lines ("The
  session and the verdict, ported").
- **The log page's reader** ("The log page, ported").
- **The course build,** which keeps ADL's SCO pages byte for byte except the listed patches ("The test
  courses and the console, ported").

The end-to-end runs above then drive the port, not the original.

### Findings about ADL's test

- **It never checks `cmi.core.entry` "resume".** sco04 exits with "logout" on its first launch, which makes
  the second launch check for an empty entry. It suspends only on its second launch, and its third launch does
  not read entry. sco07 and sco08 read entry only to check its data type. An LMS that never gives "resume" is
  rated conformant.
- **It never checks that `cmi.core.lesson_status` is kept between launches.** Only sco07 reads it, once, on
  its only launch.
- **Credit and mode give warnings only.** That follows the wizard's own text: how an LMS sets credit and mode
  is "outside the scope of the SCORM 1.2 specification".
- **For an element name outside the data model it prefers 201 to the book's 401.** Course I sco 02 calls
  `LMSSetValue("cmi.core.none", "10")`. Its comment expects 201 and says 401 "is also acceptable but may be
  deprecated". It logs PASSED for 201 and a WARNING for 401. ADL's data model returns 201, so the stand-in
  does too. An LMS that follows the book gets a warning, not a failure.

These are properties of ADL's test, reproduced faithfully: inside ADL's two courses the port adds no check ADL
did not have. The first two are covered by a separate course of the port's own, outside ADL's verdict (next
section).

### Two checks ADL's test does not make

`ExtraLMSChecks.zip` (`scripts/build-lms-extra.ts`, built into `site/lms/` with the other two) is a one-SCO
course of the port's own. Nothing of ADL's is in it, and nothing it finds changes ADL's verdict. Its logic is
`src/lms/extra-checks.ts`; its page script is `web/lms/extra-page.ts`. The same learner launches the SCO three
times, logging out between launches:

| Launch | Must find | Then sets |
|---|---|---|
| 1 | `cmi.core.entry` "ab-initio", and `cmi.core.lesson_mode` other than "browse" | `lesson_status` "incomplete", `exit` "suspend" |
| 2 | `cmi.core.entry` "resume"; `cmi.core.lesson_status` "incomplete" | `lesson_status` "completed" |
| 3 | `cmi.core.lesson_status` "completed" | nothing |

The rules, from the Run-Time Environment's 3.4.4 (text taken from `SCORM_1.2_RunTimeEnv.doc` and
`SCORM_1.2_Addendums.doc` with Word, 2026-12-04):

- `cmi.core.exit`: "If the SCO set the cmi.core.exit to "suspend" the LMS should set the cmi.core.entry to
  "resume" upon the next launching of the SCO." The `cmi.core.entry` row says the same; Addendum 6 corrects
  the "resume" it wrote for the exit value to "suspend".
- `cmi.core.lesson_status`: "If there is no mastery score in the manifest (adlcp:masteryscore), the LMS cannot
  override SCO determined status." The course's manifest has no mastery score. "On re-entry into the SCO, the
  LMS may change the status to either passed, failed, or browsed": passed or failed only against a mastery
  score, browsed only after a first launch in browse mode. So the first launch refuses browse mode.
- The same row says that on LMSFinish the LMS "should set the cmi.core.lesson_status for the SCO to
  "completed"". It sits under the cases where the SCO does not set the status itself. Here the SCO sets it on
  launches 1 and 2, so the check reads the mastery-score rule as the one that applies. **INTERPRETATION**, the
  one this check rests on: an LMS that turns every status into "completed" on LMSFinish fails launch 2.

Two values, not one: an LMS that answers "incomplete" on every return launch passes launch 2 and fails
launch 3.

Which launch this is comes from the course's own record in the browser's storage (`scorm12-lms-rte/extra-checks`),
never from the values under test. Where the record and the LMS cannot both be right, the SCO judges nothing and
makes no `LMSSetValue` call:
- no record, but `cmi.core.entry` is not "ab-initio" (the record was removed, or another browser was used);
- the record is another learner's;
- the LMS did not take an earlier launch's write, commit or finish;
- on launch 3, `cmi.core.entry` "ab-initio": the LMS started a new attempt when the completed SCO was launched
  again, so the old attempt's status cannot be read. On launch 2 the same answer is not excused: after a
  suspend, a new attempt is the resume failure itself;
- a damaged record.
"Start again in this browser", pressed twice, removes the record. The page shows no pop-up dialogs.

Each launch shows its results, or why it judged nothing, before it calls `LMSFinish`. Many LMSs close the SCO
as soon as they get `LMSFinish`, which is why ADL's sco04 shows its message first. `LMSFinish` comes from the
page's "Finish this launch" button, or when the page is left without it (`pagehide`). A launch left before its
finish could be recorded is not held against the LMS: 3.4.4 has the LMS act on "the user navigates away" as on
`LMSFinish`.

`web/verify/lms-extra-e2e.ts` (`npm run verify:lms-extra`, in CI) runs the course in headless Chrome against
the stand-in LMS. It runs once clean and once with each fault switch, four launches each, pressing Finish after
each launch as a tester would.
- The fourth launch must write nothing.
- Every launch must call `LMSFinish` once.
- At that moment the page must already show that launch's result. The driver wraps the stand-in's `LMSFinish`
  to record what the page showed.
- The outcome of each check was predicted before the first run (its `EXPECT`), and every run matched.

It then drives:
- an LMS that closes the SCO on `LMSFinish`;
- a tester who leaves each launch without pressing Finish;
- each refusal it can reach in the stand-in LMS;
- the start-again button.

That makes 19 runs. Against ADL's verdict:

| Stand-in LMS fault | ADL's verdict (`verify:lms-faults`) | Extra checks |
|---|---|---|
| none | RTE3 | all three passed |
| `entry-never-resume` | RTE3, no warning | resume FAILED |
| `status-not-kept` | RTE3, no warning | both status checks FAILED |
| each of the other ten | as in "What ADL's test makes of each fault" | all three passed |

Ten planted faults in the course's code (`npm run mutate:lms -- extra`) were each caught by the browser run,
which named each one:
- an empty entry taken as "resume";
- "not attempted" taken as a kept status;
- launch 1 exiting with "logout";
- launch 2 not setting "completed";
- no record taken as launch 1;
- browse mode not refused;
- every check shown as passed;
- one press removing the record;
- a damaged record judged;
- `LMSFinish` before the results are shown.

The last of these was first caught for the wrong reason. The driver had looked only at the last `LMSFinish` of
a launch, so an early one went unseen. It now requires exactly one, after the result is on screen.

Five more, in the plan, were caught by `test/lms-extra-checks.test.ts` (`npm run mutate:lms -- extra-plan`):
- a new attempt on launch 3 judged;
- another learner's record judged;
- a refused write unnoticed;
- a launch left before `LMSFinish` refused;
- a record of another format read.

The course passes the port's own Content Package test with no warning, failure or termination
(`test/lms-extra-checks.test.ts`).
