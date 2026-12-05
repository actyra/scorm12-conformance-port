# SCORM 1.2 conformance MCP server

An MCP server that lets an AI agent check its own SCORM 1.2 course code against the TypeScript port of the
ADL SCORM 1.2 Conformance Test Suite 1.2.7 (SCO Run-Time Environment test). It has no runtime dependencies. It
uses only Node built-ins: stdio JSON-RPC, `node:http` on 127.0.0.1, and `node:module` type stripping for the
browser harness.

Tested on Node 22.16.0. Run from source it needs `--experimental-strip-types` and `node:module`'s
`stripTypeScriptTypes`. The Claude Desktop extension runs a compiled copy and needs neither.

## Claude Desktop

Download `scorm12-conformance-<version>.mcpb` from the [latest release](https://github.com/actyra/scorm12-conformance-port/releases/latest) and double-click it. The extension
is this server compiled to JavaScript (`npm run build:mcpb` builds it into `port/dist/`), with
`SCORM12_OPEN_BROWSER=1` set: `start_sco_session` then opens the test page in the user's default browser and tells
Claude to ask the user to go through the course and press End SCO. Only URLs of the harness's own form
(`http://127.0.0.1:<port>/s/<32 hex>/`) are ever passed to the browser launcher.

## Register it

The server is a stdio process. Use the absolute path of `port/mcp/server.ts` in your clone.

Claude Code:

```
claude mcp add scorm12 -- node --experimental-strip-types --no-warnings /path/to/scorm12-conformance-port/port/mcp/server.ts
```

Or a project `.mcp.json`:

```json
{
  "mcpServers": {
    "scorm12": {
      "command": "node",
      "args": ["--experimental-strip-types", "--no-warnings", "/path/to/scorm12-conformance-port/port/mcp/server.ts"]
    }
  }
}
```

`SCORM12_MCP_PORT` fixes the harness web server's port. Without it, a free port is chosen.

## Tools

| Tool | Needs a browser | What it does |
|---|---|---|
| `check_value` | no | Runs `LMSInitialize`, `LMSSetValue(element, value)` and `LMSGetValue(element)` in a fresh session. Says whether the value is accepted and what error code results |
| `explain_error` | no | Returns the suite's own description and diagnostic text for an error code |
| `run_api_script` | no | Runs an exact call sequence. Returns, per call, the return value, exception, error code, and warnings/failures. Also returns failures grouped by message, and the suite's verdict if `LMSFinish` succeeded |
| `start_sco_session` | yes | Serves a course folder or `.zip` and returns `harness_url`. The harness page is the LMS: `window.API` is the conformance engine, and the SCO named in `imsmanifest.xml` is launched in a frame |
| `get_sco_log` | yes | Lists the calls the course has made so far. It is paged, and `only_failures` lists just the failing calls |
| `finish_sco_session` | yes | Waits until every recorded call has arrived, then closes the session. Returns the verdict and the failures grouped by message |
| `check_content_package` | no (its SCO step does) | Replays the original's Content Package test on a `.zip` ("pif" option) or a folder ("media", or "manifest"). Returns the original's screen log word for word, the failed and warning lines of `CP_Log.htm` and of each `MD_<n>_Log.htm`, the SCOs in the original's order, and the original's verdict line once the SCO tests have run |
| `check_metadata` | no | Replays the original's Meta-data test on one meta-data file (`asset`, `sco` or `contentaggregation`). Returns the original's return value and screen log, and with `verbose` its `MD_Log.htm` |

### How an agent checks a package

1. Call `check_content_package` with the `.zip` or the folder. A zip is extracted in memory the way the original's
   Java 8 `ZipFile` and Windows write it.
2. If the package has SCOs, the result has no verdict. The original prints none until its page has run the SCO tests,
   so neither does the tool. `verdict_withheld` says so. `scos` lists each SCO in the original's order with its
   `launch_href`, and `sco_package_path` is the folder to test them from. For a zip, that is a new temporary folder
   holding the extraction as the original leaves it, because `start_sco_session`'s own zip reader is not the Java 8 /
   Windows model.
3. Run each listed SCO through `start_sco_session` (`package_path: sco_package_path`, `launch_href`) and
   `finish_sco_session`.
4. Call `check_content_package` again with `sco_verdict`, worked out from each `finish_sco_session` result's
   `content_package_sco_result`: `false` if any `passed` is false, `true` only if every one is true. The result's
   `original_verdict` is then the original's own line: "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant" or
   "The Package is Non-Conformant.".

The rule in step 4 is the original page's (`ContentPackageInstructions.htm`), not the SCO verdict. Once the SCO
tests start, its `writeLogEntry` counts any line of type failed or terminate against the package (lines 533-544),
and every line the run-time test writes reaches it (`LogWriterLocal.writeMsg` evals `writeLogEntry` in the page).
So a SCO whose verdict is SCO-RTE1 can still fail the package: two of the 117 recorded run-time scenarios do exactly
that. `passed` is `null`, with the reason, when the record cannot tell:

- **The SCO never called `LMSFinish`.** The original leaves this to the person: Complete Test writes no failure;
  Abort Test ends the test with no package verdict at all.
- **Every failed line holds text the original's log writer does not escape.** That is a message containing `href`
  with a quote or backslash, or U+2028/U+2029. Its `eval` can throw, so the page may never see the line.

A SCO whose launch line no `launch_href` can stand for has `launch_href: null` and a `launch_note`, and the summary
says the package verdict cannot be completed with these tools. This covers three kinds of line in the corpus:

- **A bare line** such as `nothere.htm`, which the original prints for an href whose file it does not find and for
  some `xml:base` cases.
- **A doubled separator** after the package folder, from an absolute href.
- **A name that matches no file.**

Every other SCO line in the corpus (1,409 of them) is handed on. For each, `start_sco_session` serves a file
byte-identical to the one the original's SCO test reads.

Paths in the log text are shown as `<pkg>` (the package folder) and `<ts>` (the suite's tempdir), and log file names
as `Log_<time>`; `placeholders` in each result maps them. A folder that no Windows folder could be (a symbolic link,
a name Windows forbids or trims, two names Windows takes for one) is refused rather than read with files skipped.

What the result is not: a verdict of this server's own, or ADL certification. The original says the latter itself
in the line it prints after every verdict. Whatever the port cannot replay exactly (a zip the original would write
outside its import folder, an NTFS stream, damaged deflate data, a file lookup that turns on the case of a letter
beyond Latin-1, and the XML constructs listed in the top-level README) comes back as `checked: false` with the reason,
not as a guess.

The original's output depends on absolute Windows paths: its log links, and the order of its SCO list, which comes
from a Java 8 `HashSet` of absolute paths. Each result names the paths it assumed in `assumed`: the suite's default
install (`C:\ADL\TestSuite1_2_7\TestSuite\contentpackage\tempdir`, from its ReadMe) and the package folder where it
is on Windows. On macOS and Linux the package folder is taken to be `C:\pkg`, and `package_folder_is_stand_in` is
true; a package with more than one SCO may then be listed in another order than the original would give on the
user's own Windows folder.

### How an agent tests a course

1. Call `start_sco_session` with the course folder or zip.
2. Open `harness_url` **once** in a browser tool (for example Playwright).
3. Go through the course along every path that matters. The test sees only the calls the course actually makes.
4. Press **End SCO** in the harness bar, or run `window.scormHarness.endSco()` in the page. This unloads the SCO the
   way the original suite's Complete Test button does (`endTest()` calls `scoWin.close()` while the API stays
   alive; see `SCORTEInstructions.htm:517-520`). Many courses call `LMSFinish` only when unloaded, so without this
   step they are reported as never finishing.
5. Call `finish_sco_session`. If the course never called `LMSFinish("")`, the verdict is NON-CONFORMANT with "LMSFinish() was never called", which is exactly what the original reports. The result then also notes whether End SCO was pressed.

### Session rules

- **One page load per session.** Loading the harness URL a second time (reload, revisit, or a course navigating the
  top window) shows a "session already opened" page and records nothing. Each page load has a run id, and
  batches from any other run are refused. This keeps the first run's record intact. To test again, start a new
  session.
- **finish waits for in-flight calls.** The harness streams calls on `setTimeout(0)` + `fetch`, so a call made right before
  finish may not have arrived yet. `finish_sco_session` waits until there are no sequence gaps and no new batch
  for 1.5 s, up to 10 s. It reports `settled` and `waited_ms`, and adds a note if it gave up waiting.
- **Results are size-limited.** Lists are paged against a character budget, and the result includes `next_offset`
  when there is more. Failures are grouped by message with the first five call indexes per group. On the
  4,340-call replay, 1,721 failing calls fold into 46 groups, and the finish result stays a few thousand
  characters instead of about 850,000.

### Chrome and the `unload` event

During verification Chrome reported "Permissions policy violation: unload is not allowed in this document" for a
course that registered an `unload` handler. Current Chrome no longer runs `unload` handlers in this context.
A course that calls `LMSFinish` only from `unload` will therefore never finish in Chrome, whatever the LMS. A
`pagehide` handler still runs. Use `pagehide` (or an explicit exit button) in course code.

## How it was verified

Each result below can be reproduced with the command shown. All results are from 2026-11-30.

| Check | Command | Result |
|---|---|---|
| Engine against the original jar's golden records (117 scenarios, call by call: return, exception, log lines, error code) | `npm test` (`test/mcp-engine.test.ts`) | identical |
| Same 117 scenarios through the real server process over stdio (`run_api_script`, paged), plus protocol lifecycle, error handling, the harness page, type-stripped modules, path confinement | `npm test` (`test/mcp-protocol.test.ts`) | identical; all pass |
| Session lifecycle: finish waits for a batch not yet sent; finish waits for an out-of-order batch; a second page load and a foreign run are refused; 3,000 failing calls stay under budget, and paging reaches every one | `npm test` (`test/mcp-protocol.test.ts`) | all pass. Each of the four mechanisms was removed in turn, and exactly its own test failed |
| Browser harness against the ORIGINAL applet's live record (4,340 calls replayed by a SCO inside the harness, in headless Chrome; in CI) | `npm run verify:harness` (opens the harness itself; `-- --manual` prints the URL for a browser of your choice) | 4,340/4,340 calls; 16,924 = 16,924 log entries; 54 = 54 exceptions; 0 divergent; the three altered records flagged |
| Discrimination for the above: 3 planted changes in a copy of the live record (one log line, one return, one exception flag) | same run | exactly those 3 flagged |
| Whole chain through MCP on the 4,340-call replay | `npm run verify:mcp-e2e -- replay`, open the URL, press End SCO | every call's return, exception and error code equal the engine's; verdict NON-CONFORMANT = engine; 1,721 = 1,721 failing calls |
| A course that finishes when a button is clicked | `npm run verify:mcp-e2e -- good`, open, click "Complete lesson", press End SCO | verdict SCO-RTE1+Mandatory = engine; 11/11 calls equal; 0 failures |
| A course that calls `LMSFinish` only from `pagehide`/`unload` | `npm run verify:mcp-e2e -- unload`, open, press End SCO | verdict SCO-RTE1+Mandatory = engine; 9/9 calls equal; finish waited 1,315 ms for the late `LMSFinish` |
| Control: the same course with End SCO not pressed | `npm run verify:mcp-e2e -- unload-noend`, open only | NON-CONFORMANT ("LMSFinish() was never called") plus the End SCO note; 8/8 calls equal |
| `check_content_package` and `check_metadata` on every corpus case, written to disk and given as a path | `node --test test/mcp-conformance.test.ts` | the original's screen log, package verdict line and SCO list on 428 manifest, 507 media and 553 pif cases; its return value and screen log on 369 Meta-data files; the cases it never finishes and the pif refusals come back "not checked". A dropped screen line, a verdict given while SCO tests are pending, or the verdict taken from the meta-data step's own Conformant line, each made the check fail |
| The handoff to `start_sco_session`, for every SCO the original lists in a media or pif case | same file | 1,409 launch hrefs open, through `start_sco_session`'s package opener, a file whose SHA-256 equals that of the file the original's SCO test reads (the case's file, or what the original's extraction wrote); the other 55 lines carry a `launch_note` (47 bare, 6 doubled separators, 2 matching no file). Handing on the text after the package folder unchecked, or giving `start_sco_session` the zip itself (its reader rejects a zip the original opens: "corrupt zip central directory"), each made the check fail |
| A SCO's part in the package verdict | same file | a recorded scenario with verdict SCO-RTE1 and 6 failed lines gives `passed: false`; a SCO that never finished, and failed lines the original's log writer may not deliver, give `null` with the reason |
| The packed Claude Desktop extension: unpacked with `mcpb unpack`, started with the manifest's command, args and env, all four cases above driven in headless Chrome | `npm run build:mcpb`, then `npm run verify:mcpb` | tools/list equals the manifest; harness loads compiled `.js` only; replay 0 divergent from the live record and the engine, 3 planted differences caught; good, unload, unload-noend as above; no request off the local server. Serving `.ts` from the compiled server, or a tool missing from the manifest, each made the check fail |

The e2e script calls `finish_sco_session` as soon as it sees End SCO, without knowing how many calls to expect, so
the in-flight race is real in those runs.

The first browser run of the harness check failed on 11 calls (values `"+3"` and `"0x10p0"`). The harness had used
the port's default Java 1.4 number-parsing profile. The original runs on a Java 8 plug-in, and every oracle record
was taken under Java 8. The fix is `setJavaProfile("8")` in `harness/harness.ts`. That failed run is also evidence
that the check catches real differences, not only planted ones.

## What it does not cover

- **The LMS test.** It is not ported yet.
- **Content Package conformance in `start_sco_session`.** It reads `imsmanifest.xml` only to find the launch file;
  the package test is `check_content_package`.
- **A Java runtime other than Java 8.** The SCO order of `check_content_package` is the one a Java 8 plug-in gives.
- **Files left in `PackageImport\` by an earlier run.** The original never empties that folder between zips, so a
  later manifest can find an earlier zip's files. `check_content_package` starts every run from an empty folder.
- **How the original's browser opens a SCO.** Its page launches `file:///` plus the launch line in Internet
  Explorer; `start_sco_session` serves the same file over a loopback web server to a current browser. The file is the
  same (see the handoff check); what a browser does with it differently is outside the Content Package test.
- **Paths through the course that were not taken.**
- **Multi-SCO packages.** A session launches one SCO: the default organization's first item, or `launch_href` if
  given. Start one session per SCO.
- **Courses that open their content in a popup** and look for the API through `window.opener`. The lookup should
  succeed, but this has not been tested.
- **Log text containing `href` or U+2028/U+2029.** The live comparison cannot check these, because the original's
  page-side escaping differs for them. The 4,340-call run contained none.

## Files

- `server.ts`: the MCP stdio protocol (`initialize`, `ping`, `tools/list`, `tools/call`; protocol versions 2025-06-18, 2025-03-26 and 2024-11-05)
- `tools.ts`: tool schemas and handlers, failure grouping, and paging
- `engine.ts`: stateless checks on a fresh `SCORTEDriver` (shared static state reset, Java 8 profile)
- `conformance.ts`: `check_content_package` and `check_metadata` (reading the package from disk with file-count and size limits, the assumed paths, and the result shape)
- `sessions.ts`: the loopback web server (harness page, package files, event stream, type-stripped port modules), plus run ids and quiet-wait
- `package.ts`: opening a folder or zip (with zip-slip and size limits), and finding the launch file
- `manifest.ts`: reading `imsmanifest.xml` (no Node imports; the course checker web page uses it too)
- `report.ts`: the verdict when `LMSFinish` never succeeded, and failure grouping (shared with the web page)
- `package-report.ts`: how a Content Package run is reported (log line types, the package verdict line picked out by
  its exact text, each SCO launch line mapped to the file it opens); no Node imports, shared with the web page
- `open.ts`: opening a harness URL in the user's browser (Claude Desktop extension only)
- `harness/harness.ts`: the in-browser LMS page (`window.API`, recording, streaming, End SCO)
- `verify/`: the verification scripts above (`cdp.ts` drives headless Chrome for `bundle-e2e.ts`)

Contact: hello@actyra.com · +1 (407) 222-5432 · https://actyra.com
