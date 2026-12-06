# Preserved original: ADL SCORM 1.2 Conformance Test Suite 1.2.7 (Self Test)

This folder holds unmodified copies of the original ADL software that the TypeScript port in `../port/` reproduces.

## Why these files are here

- **The publisher is gone.** The ADL Initiative, which published SCORM and its conformance test suites, has been
  formally sunset. Its archived reference site says "The ADL Initiative has been formally sunset." and "While the
  program has ended, its repositories have been archived and remain available for continued public use."
  ([adlnet.github.io/dodireference](https://adlnet.github.io/dodireference/), checked 2026-11-30). adlnet.gov
  refused connections on the same date. The 2004 license names the "ADL Co-Laboratory (ADL Co-Lab)" as
  licensor, and that body no longer exists in that form either. There is no maintained download of this suite.
- **The port's claim of equivalence depends on it.** The port says it behaves exactly like the original. That claim
  can only be re-checked by running the original. The oracle scripts in `../port/oracle/` load `testsuite.jar`
  under Java 8 and record what ADL's own classes return and log. Those recordings are the golden data every port
  test compares against. Without the jar, nobody could regenerate or extend that data, and the claim would have to
  be taken on trust.
- **Preservation.** SCORM 1.2 is still the format most learning management systems accept, and this suite was the
  reference for what "SCORM 1.2 conformant" means. Keeping the original lets anyone compare the port, an LMS or a
  course against the real thing.

## What is here

| File | What it is | Why it is kept |
|---|---|---|
| `CTS1_2_7STSetup.exe` | ADL's original Windows installer for the suite (May 2004) | Installs the complete original suite (applet pages, LMS test courses, Content Package and Metadata tests) to run it as it shipped. See `../docs/running-the-original-suite-in-edge-ie-mode.md` |
| `testsuite.jar` | The suite's Java code, taken unmodified from the installer's cabinet (byte-identical to the copy the installer puts in `ADL/TestSuite1_2_7/TestSuite/`) | Lets the oracle scripts run the original logic directly, without installing anything |
| `SCORM1_2_TestSuite1_2_7ST_ReadMe.htm` | ADL's original ReadMe | Holds the suite's license (section VI), installation notes and revision history. The license requires its notice to travel with every copy |
| `TestSuite/LMSRTE/LMSRTEInstructions.htm`, `TestSuite/remoteLog.htm`, `TestSuite/LogEditor.htm`, `TestSuite/css/CPTS_Styles.css`, `TestSuite/images/small{check,stop,info,warning,xuser}.gif` | The LMS Run-Time Environment test's wizard page, its log page and the log page's Add Comments window, the stylesheet and the log icons, taken unmodified from the installer's cabinet (byte-identical to the copies the installer puts in `ADL/TestSuite1_2_7/TestSuite/`, at the same paths) | The ported LMS test ships the wizard page with named, checked patches applied (`../port/oracle/lms/README.md`), and its tests run the log page's own `writeLogEntry` and the comment window's `sendToLog` against the port |
| `TestSuite/main.htm`, `TestSuite/Log.htm`, `TestSuite/LogLegend.htm`, `TestSuite/metadata/MetaData{Main,Topframe,Instructions,About}.htm`, `TestSuite/css/{About,Topframe}.css`, `TestSuite/css/About.js`, `TestSuite/scripts/EmulationCode.js` | The suite's front page, the log page the SCO, Meta-data and Content Package tests share and its legend, the Meta-data test's frameset and its three frames, and their stylesheets and scripts, taken unmodified from the installed suite (`ADL/TestSuite1_2_7/TestSuite/`, at the same paths) | The classic view (`../port/web/classic/`) mirrors these pages' layout and wording; `../port/test/log-page.test.ts` runs `Log.htm`'s own `writeLogEntry` and `displayInterface` against the port |
| `TestSuite/contentpackage/ContentPackage{Main,Topframe,Instructions,About}.htm`, `TestSuite/contentpackage/CP_SCO{Wrapper,RTEFooter}.htm` | The Content Package test's frameset, its three frames, and the window it opens for each SCO with that window's footer, taken unmodified from the installed suite (`ADL/TestSuite1_2_7/TestSuite/`, at the same paths) | The classic view's Content Package page (`../port/web/classic/cp.html`, `cp.ts`, `sco-wrapper.html`) mirrors these pages' layout, wording and steps |
| `TestSuite/scoRTE/SCORTE{Main,Topframe,Instructions,About,Footer}.htm`, `TestSuite/scoRTE/SCOWrapper.htm` | The SCO Run-Time Environment test's frameset, its three frames, and the window it opens for each SCO with that window's footer, taken unmodified from the installed suite (`ADL/TestSuite1_2_7/TestSuite/`, at the same paths) | The classic view's SCO page (`../port/web/classic/sco.html`, `sco.ts`, `sco-wrapper.html`) mirrors these pages' layout, wording and steps |
| `TestSuite/LMSRTE/LMSRTE{Main,Topframe,About}.htm` | The LMS Run-Time Environment test's frameset, its top frame and its About page, taken unmodified from the installed suite (`ADL/TestSuite1_2_7/TestSuite/`, at the same paths) | The classic view's LMS page (`../port/web/classic/lms.html`) mirrors the frameset's layout and the wizard page's opening instructions; the wizard itself runs in the test console the test courses carry |
| `TestSuite/About.htm`, `TestSuite/ConformanceMatrix.htm`, `TestSuite/Certification.htm` | The suite's About page, its Conformance Matrix, and the certification note the About pages framed, taken unmodified from the installed suite (`ADL/TestSuite1_2_7/TestSuite/`, at the same paths) | `../port/scripts/classic-docs.ts` turns these and the four tests' About pages into the classic view's documentation pages, by a fixed list of changes; `../port/web/verify/classic-docs-e2e.ts` checks their words against these files |
| `SHA256SUMS` | SHA-256 checksums of the files above | Lets you confirm the files are the unmodified originals (`sha256sum -c SHA256SUMS`) |

The 2005 Sun Java 1.3.1 runtime installer that sat next to these files in the original download set is **not**
included. Nothing here needs it, because the suite was verified running on a Java 8 plug-in. It is also third-party
software under Sun's own license.

## Regenerating the golden data from the original

Requires a Java 8 runtime, whose `jjs` (Nashorn) can run the scripts:

```
cd port
npm run oracle:sco         # 117 run-time scenarios  -> oracle/sco-golden.json
npm run oracle:validator   # 9,092 validator cases   -> oracle/validator-golden.json
```

On 2026-11-30, both commands run from this folder's `testsuite.jar` (Java 1.8.0_491) produced files byte-identical
to the committed golden data.

## Running the original suite

The original's pages are a Java applet, so the suite only runs in Microsoft Edge's IE mode with the Java 8
plug-in and several security settings changed. `../docs/running-the-original-suite-in-edge-ie-mode.md` gives the
exact steps and how to undo them.

## License

These files are ADL's software. They are redistributed unmodified under ADL's license, reproduced verbatim in
`../NOTICE` and in the ReadMe (section VI). `testsuite.jar` also contains Apache Xerces under the Apache Software
License 1.1, reproduced in the same places. The MIT license in `../LICENSE` does not apply to this folder.
