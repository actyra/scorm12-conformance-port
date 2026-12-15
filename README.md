# SCORM 1.2 Conformance Test Suite: TypeScript port and preservation

This repository keeps the ADL **SCORM Version 1.2 Conformance Test Suite 1.2.7 (Self Test)** usable today. It does
that in two ways:

1. **A modern port** (`port/`). The suite's test logic is rewritten in TypeScript and runs on Node or in any
   modern browser, with no Java, no Internet Explorer and no runtime dependencies. It follows the original Java
   code statement by statement, quirks included, so it gives the same verdicts and writes the same log messages.
   It also includes a **course checker web page** that anyone can use with no install, and an **MCP server**, so AI
   coding tools can check the SCORM courses they write.
2. **A preserved copy of the original** (`legacy/`). It holds ADL's installer and the suite's `testsuite.jar`. The
   ADL Initiative has been formally sunset and its website no longer answers, so the original has no maintainer
   and no official download. The port's equivalence to the original can only be re-checked against the original,
   so the original is kept here. See [legacy/README.md](legacy/README.md).

## What has and has not been ported

The original suite has four conformance tests. Three are ported; the LMS test is not.

| Original test | What it checks | Status |
|---|---|---|
| Sharable Content Object (SCO) Run-Time Environment Conformance Test | Whether a course calls the SCORM 1.2 run-time API correctly: order of calls, valid values, read-only and write-only elements, `LMSFinish` | **Ported and verified** against the original (117 scenarios, 9,092 validator cases, a 4,340-call live run). Usable in the course checker web page, and through the MCP server and its browser harness |
| Learning Management System (LMS) Run-Time Environment Conformance Test | Whether an LMS provides the run-time API correctly | Not ported |
| Content Package Conformance Test | Whether a course's zip and `imsmanifest.xml` are valid | **Ported and verified; usable through the MCP server** (`check_content_package`) **and in the course checker web page** (on the chosen zip). The "manifest" option is ported in full, schema validation included. Its XML parsing and schema validation are a translation of the Xerces 1.4.4 parser the original runs, against the same four XSDs, and on all 434 corpus cases it gives the original's output word for word, except the 3 the original never finishes, which the port refuses. XML and schema constructs no corpus case reaches (DTD declarations other than ENTITY and an `<!ELEMENT>` with EMPTY or ANY content, external entities, identity constraints, schema include and redefine, and others) are refused rather than judged. The "media" option (a package already unzipped) is ported as well: the manifest test, then every meta-data record the manifest holds or points to, each with its own `MD_<n>_Log.htm`, then the list of SCOs the page tests in the browser, in the order the original lists them; the SCO tests themselves run in the browser and come in as a verdict. On all 513 media corpus cases it gives the original's output word for word, except the same 3 it never finishes. The "pif" option (a zip file) is ported too: the zip is extracted the way the original's Java 8 `ZipFile` and Windows write it (the end record found as Java 8 finds it, padding after it included; names compared without case for ASCII and Latin-1 letters, the first creator's case kept, trailing dots and spaces dropped, extraction stopping at an entry Windows cannot write, the run aborting at a name that is not UTF-8), into a folder in memory, then tested as "media". Zips the original would write outside its import folder, NTFS streams, damaged deflate data, and any file lookup that turns on the case of a letter beyond Latin-1 (where Windows and JavaScript disagree, and no rule short of the volume's own table settles it; this applies to all three options) are refused. The MCP server's `check_content_package` runs all three options on a zip or folder on disk and returns the original's own output (screen log, log files, SCO list, and its verdict line once the SCO tests have run), never a verdict of its own; a refusal comes back as "not checked" with the reason. The course checker web page runs the "pif" option on the chosen zip in the browser and shows the same: the original's screen log, its log files' failed and warning lines, its SCO list, and its verdict line, in a panel with no pass or fail mark. For a package with exactly one SCO, it completes the verdict from its own run-time test of that SCO, by the original page's rule, but only when the files it served are exactly the files the original's extraction leaves; with more SCOs it says the verdict needs the MCP server. A browser's decompressor rejects some deflate streams Java reads (one followed by extra bytes), so the page refuses such an entry, saying it cannot judge it, rather than call it damaged |
| Meta-data Conformance Test | Whether the course's metadata XML is valid | **Ported and verified; usable through the MCP server** (`check_metadata` for one file; a package's meta-data through `check_content_package`), and in the course checker web page for the meta-data a package holds or names (its Content Package test runs it); the page does not take a single meta-data file. All four kinds (asset, SCO, content aggregation, package) are ported: the first parse and its pruning of extension elements, the schema check, and the 15 rule classes for the IMS Metadata 1.2.1 elements, with the original's quirks kept. On all 408 corpus cases it gives the original's return value, on-screen log and `_MD_Log.htm` word for word, except the 2 the original never finishes, which the port detects. It uses the same Xerces translation as the Content Package test, so what that test refuses is refused here too (an `<!ELEMENT>` content model in parentheses, for one) |

The supporting code the SCO test needs (the SCORM 1.2 data model, its validators and error codes) is ported and verified with it.

## Quick start

**To check a course, no install:** open the Course Checker, **https://actyra.github.io/scorm12-conformance-port/modern/**, choose your course's
.zip, click Start test, go through the course, then click End course and show results. The page also runs the
original's Content Package test on the zip and shows what the original prints; that part is verified in Chrome
only (in another browser the page first checks its decompressor, and refuses if it does not behave as Chrome's
does). The course is unpacked and
run inside your browser tab; it is not uploaded anywhere. Works in current Chrome, Edge, Firefox and Safari (not in
Firefox private windows, which turn off the service workers the checker needs).

**To use the suite as ADL laid it out:** open **https://actyra.github.io/scorm12-conformance-port/**. The site's
front page is the classic view: the four tests (Meta-data, Content Package, SCO and LMS Run-Time Environment) in
the original's layout and words, with ADL's About pages and Conformance Matrix. Each page links to its counterpart
in the modern view (`modern/`), which holds the Course Checker and the LMS test page.

**To let Claude check a course (Claude Desktop):** download `scorm12-conformance-<version>.mcpb` from the
[latest release](https://github.com/actyra/scorm12-conformance-port/releases/latest) and double-click it; Claude Desktop asks to install the extension. Then ask Claude to
check a course and give it the path of the .zip or folder. The test page opens in your browser: go through the
course, press End SCO, and tell Claude you are done. Claude Desktop runs the extension with its own Node; nothing
else needs installing.

**To work on the code:** requires Node 22 (tested on 22.16.0).

```
cd port
npm install
npm run check        # typecheck + tests (golden records from the original, MCP protocol, session lifecycle, zip reader)
npm run build:web    # builds the course checker web page into port/site/
npm run verify:web   # runs the built page in headless Chrome against the original's live record and test courses
npm run verify:web-cp  # runs the built page's Content Package test in headless Chrome on every corpus zip
npm run build:mcpb   # builds the Claude Desktop extension into port/dist/
npm run verify:mcpb  # unpacks that extension, starts it as Claude Desktop would, and drives it in headless Chrome
```

To use the MCP server with Claude Code (or any MCP client), see [port/mcp/README.md](port/mcp/README.md):

```
claude mcp add scorm12 -- node --experimental-strip-types --no-warnings /path/to/scorm12-conformance-port/port/mcp/server.ts
```

## How the port is known to match the original

Every claim below can be re-run.

| Check | Result |
|---|---|
| 117 run-time API scenarios run through ADL's original Java classes (`legacy/testsuite.jar` under Java 8 `jjs`) and through the port | every call identical: return value, exception, every log line, error code |
| 9,092 data-validation cases (time formats, scores, vocabularies, ...) | identical |
| Live run of the original suite in Edge IE mode, with a test course making 4,340 API calls | the port matched every call and all 16,924 log messages |
| The same 4,340 calls through the MCP server's browser harness in Chromium | 0 divergent calls |
| The same 4,340 calls through the course checker web page, built and served as on GitHub Pages, in headless Chrome (`npm run verify:web`) | 0 divergent calls, 16,924 log entries; test courses (finish on click, finish on unload, never finish, manifest in a subfolder, awkward file names, byte ranges, missing files) all as expected; no request to any other site |
| The packed Claude Desktop extension, unpacked with the official `mcpb` tool and started as its manifest says, driven in headless Chrome (`npm run verify:mcpb`) | tools match the manifest; compiled modules load; the 4,340 calls: 0 divergent from the live record and the engine; click, unload and never-ended courses as expected |
| Regenerating the golden records from `legacy/testsuite.jar` (`npm run oracle:sco`, `npm run oracle:validator` with Java 8 `jjs` on the PATH) | byte-identical to the committed `port/oracle/*-golden.json` |
| Content Package test, "manifest" option: 434 corpus cases run through the original `ContentPackageDriver` (`npm run oracle:cp`) and through the port, which validates against the schemas itself | identical on-screen log and `CP_Log.htm` for the 263 schema-valid cases (full application-profile checks), the 107 schema-invalid ones (no profile checks run) and the 56 not well-formed ones (every Xerces message, in order); the 5 runs the original aborts abort the same way; the 3 runs the original never finishes are refused. Rules and exceptions: `port/oracle/cp-expectations.json` |
| The Xerces 1.4.4 translation (`port/src/cp/xerces/`) on its own, against the same 434 records (`port/test/cp-xerces.test.ts`, `cp-schema.test.ts`) | first parse: every message of all 56 not well-formed cases, and no message on the well-formed ones; schema step: exactly the original's validity messages on all 370 well-formed cases (263 valid, 107 invalid); all 3 non-returning inputs detected. Where the translation's document tree differs from the earlier stand-in parser (7 cases), it was checked against `testsuite.jar` and follows the original |
| The schema validator's parts against `testsuite.jar` (`port/test/cp-xerces-*.test.ts`) | the grammars built from the four XSDs, the datatypes, the regular-expression engine for pattern facets, and the byte-stream reader the second parse uses, each compared with what the jar produced on the same input |
| Content Package test, "media" option: 513 corpus cases (the 434 manifest cases as media, 17 of them (the sample courses and the inline meta-data cases) again with a failing SCO verdict, and 62 written for the meta-data step and the SCO list) run through the original driver plus what its page does next (`npm run oracle:cp-media`, at a fixed folder: the SCO order depends on the package's absolute path) and through the port (`port/test/cp-media.test.ts`) | identical on-screen log, `CP_Log.htm`, return value, SCO count, SCO list and order (Java 8 `HashSet` iteration), the verdict passed back, and all 166 `MD_<n>_Log.htm` files of the 74 cases with meta-data, on all 510 runs that finish; the 3 the original never finishes are refused. Not reached by the corpus: a meta-data record whose test throws (the port refuses it if its log would have filled the writer's buffer), and a package with SCOs but no verdict from the page |
| Content Package test, "pif" option: 571 zips (the 434 manifest cases and the 62 media cases zipped, and 75 probes of the zip reader and of Windows file names: data before the archive, bytes after it, comment lengths that do not match, a stray end record, forged sizes and CRCs, local names that differ from the central ones, deflate, unknown methods, encryption, duplicate names in other cases, every Latin-1 letter against its capital, ten letter pairs beyond Latin-1 that Windows and JavaScript case differently, names that are not UTF-8, names Windows forbids, folders and files that collide, `..`) run through the original (`npm run oracle:cp-pif`, at the same fixed folder) and through the port (`port/test/cp-pif.test.ts`) | everything the "media" row compares, plus every folder and file the extraction left (name as Windows keeps it, size, SHA-256: 2,371 files), and that nothing was written outside the import folder, on all 553 runs the port reports on; 15 are refused (the 2 that write outside the import folder, an NTFS stream, 2 damaged deflate streams, and 10 whose file lookups turn on a letter's case beyond Latin-1) and the 3 the original never finishes are refused. The original never empties its import folder between runs; the port starts each run from an empty one, as every corpus case does |
| Java's `URLDecoder`, `java.net.URL` and Windows `File.isFile` as the Content Package checks use them, against a Java 8 JRE (`port/oracle/cp-platform-oracle.js`) | identical on all 88 recorded inputs |
| Meta-data test: 408 corpus cases (all four kinds, every rule class, the 50-message cap, extension pruning, broken encodings, DTD declarations, 20 of ADL's sample courses) run through the original `MetaDataDriver` (`npm run oracle:md`) and through the port (`port/test/md-golden.test.ts`) | identical return value, on-screen log and `_MD_Log.htm` on all 406 runs that finish; the 2 the original never finishes are detected. The corpus reaches 482 of the 501 distinct messages in the original's metadata classes; `port/oracle/md-coverage.ts` lists the 19 it does not reach. It also runs 27 Xerces methods the Content Package corpus never did (DTD element declarations, substitution-group content checks, a folder named as a schema location, and others). Each is translated from the Xerces source; the corpus checks their effect on the output, and the content-model check with a substitution group and the decimal bounds are also compared directly with the jar. Where a message comes from (its location string) never reaches the output, so no case can check it |
| Java's lenient `SimpleDateFormat` parse and `new Long(String)` as the Meta-data rules use them, against a Java 8 JRE (`port/oracle/md-probes/`) | identical on all 1,091 date strings and 60 number strings; the digit tables match Java 8's `Character.digit` on all 65,536 UTF-16 code units |
| The MCP server's `check_content_package` and `check_metadata`, given each corpus case as files on disk the way an agent gives a package (`port/test/mcp-conformance.test.ts`), compared with what the original printed | the original's screen log, its package verdict line, and its SCO list in its order, on all 428 manifest, 507 media and 553 pif cases with `imsmanifest.xml` at the package root; the cases the original never finishes and the pif refusals (18 zips) come back as "not checked"; the original's return value and screen log on all 369 single-file Meta-data cases, the 2 it never finishes "not checked". Breaking the tool (one screen line dropped, the verdict not withheld while SCO tests are pending, or the verdict taken from the meta-data step's own Conformant line) fails the check. For the SCO step, the 1,409 launch hrefs it hands to `start_sco_session` open a file byte-identical to the one the original's SCO test reads (for a zip, from the extraction as the original leaves it), and the other 55 launch lines say why no href can stand for them; each SCO's part in the package verdict follows the original page's rule (any failed line counts, whatever the SCO verdict) |
| Content Package test, "pif" option, on deflated twins of the corpus (`port/test/cp-pif.test.ts`): every zip of plain layout, 548 of the 571, rebuilt with each entry compressed (2,471 deflated entries; `port/oracle/zip-redeflate.ts`), since nearly every corpus entry is stored | each twin gives exactly its case's record (532 exact, 13 refused, 3 never finish): Java inflates a deflated entry to the bytes the stored one holds, and nothing else it reads changes. The 23 zips not rebuilt are the probes of odd layouts and forged headers, where a rebuild could change the meaning |
| The course checker web page's Content Package test, built and served as on GitHub Pages, in headless Chrome with Chrome's own decompressor (`npm run verify:web-cp`) | all 571 corpus zips judged by the same rule as the Node test: 553 exact, 15 refused, the 3 the original never finishes refused (the 2 damaged deflate streams are refused as streams the browser cannot judge, not as damaged); all 548 twins exact as in Node; a zip whose deflate streams carry extra bytes after their end (Java reads it) refused, and the same bytes after a folder entry the original never reads not refused, with Node's result. Chrome only: Firefox's and Safari's decompressors are not run. Before trusting any browser's decompressor, the page checks it on a known stream (exact bytes), a cut-off one and an invalid one (an error for each), and refuses every zip if it fails |
| The course checker web page's Content Package panel (`npm run verify:web`) | its screen log and SCO list equal the port's run in Node; log lines that start with a path placeholder show it as text; no pass or fail mark of any kind. A one-SCO package: no verdict before the run-time test; after a clean run, the original's Conformant line; after a run whose verdict is SCO-RTE1+Mandatory but which logged a failed line, "The Package is Non-Conformant.", as the original's page counts it; no verdict when the SCO never finished, or when the page served a file the original's extraction does not leave (a `__MACOSX` entry); a refused zip leaves the run-time test running; two SCOs: no verdict, the reason given; a zip whose streams carry extra bytes: neither the panel nor the course reader calls it damaged; a planted decompressor that returns half its output and never an error: every zip refused, naming what failed, the run-time test run all the same. Putting back each fault on its own (the run-time verdict in place of the page's rule, no file comparison, log text read as HTML, a stream the browser rejects refusing the whole zip, the stream called damaged, no decompressor check) fails its check |
| Comparison tools given planted differences | caught every one |

Details: [port/oracle/live/README.md](port/oracle/live/README.md) for the live run, and [port/mcp/README.md](port/mcp/README.md) for the
MCP server and harness.

## Repository layout

| Path | What it is |
|---|---|
| `port/src/` | The ported test logic: data model, validators and SCO Run-Time Environment driver; `port/src/cp/` holds the Content Package test, `port/src/cp/xerces/` the translation of the Xerces 1.4.4 parser it uses, and `port/src/md/` the Meta-data test, which uses the same parser |
| `port/test/` | Tests against the golden records, plus MCP protocol and session tests |
| `port/oracle/` | Scenario definitions, the `jjs` scripts that run the original jar, and the recorded golden output |
| `port/oracle/live/` | Tools and the record of the live comparison against the original running in Edge IE mode |
| `port/mcp/` | The MCP server, the browser harness and the verification scripts |
| `port/web/` | The course checker web page: page, script, zip reader, the service worker that serves the course, and its browser check |
| `port/scripts/` | Builds the checker site (`build-web.ts`), its icons (`make-icons.ts`) and the Claude Desktop extension (`build-mcpb.ts`) |
| `.github/workflows/pages.yml` | Runs the tests and the browser check, then publishes the checker to GitHub Pages |
| `docs/` | Plain-language guides (Markdown and HTML): what the suite is, how to run the original in Edge IE mode, and how to check AI-written courses |
| `legacy/` | The original ADL installer, `testsuite.jar`, ADL's ReadMe (with its license), and checksums |
| `re/live/` | PowerShell scripts that apply and revert the Windows, Edge and Java settings the original suite needs in Edge IE mode |
| `tools/make_notice.py` | Rebuilds `NOTICE`, copying ADL's license text verbatim from the original ReadMe |

## Independence, licensing and disclaimer

This project is an independently developed TypeScript port (translation and adaptation) of the ADL SCORM Version 1.2 Conformance Test Suite 1.2.7 (Self Test), bringing its four conformance test areas into modern computing environments. Version 1.2.7 refers to the test suite, which tests adherence to SCORM 1.2.

Actyra claims no ownership of ADL’s original software, standards or intellectual property. Original materials remain subject to their respective licenses. Project-developed code, documentation and tooling are released under the MIT License, subject to applicable third-party rights and licensing restrictions. See the repository’s NOTICE for details.

This project is not affiliated with, endorsed by or certified by ADL. It is provided “as is,” without warranties of any kind, express or implied, including accuracy, completeness, merchantability, fitness for a particular purpose and noninfringement. Test results do not constitute official SCORM certification or guarantee compatibility with any learning management system.

Use is at your own risk. Independently validate results in your intended environment before relying on them. To the extent permitted by applicable law, Actyra and the project contributors disclaim liability for claims, losses or damages arising from use of the software or reliance on its results. Nothing in this notice limits liability that cannot lawfully be limited.

See [DISCLAIMER.md](DISCLAIMER.md) and [NOTICE](NOTICE).

## License

The port, the MCP server, the documentation and the test tooling written for this project are released under the
[MIT License](LICENSE). The files in `legacy/` are ADL's original software and remain under ADL's own license,
which is reproduced in [NOTICE](NOTICE) and in `legacy/SCORM1_2_TestSuite1_2_7ST_ReadMe.htm`. Read NOTICE before
reusing anything here.

Contact: hello@actyra.com · +1 (407) 222-5432 · https://actyra.com
