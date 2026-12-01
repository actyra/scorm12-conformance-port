# Xerces 1.4.4 probes

Scripts that ask the original jar (`legacy/testsuite.jar`, which bundles Xerces-J 1.4.4) what it does,
so the translation in `port/src/cp/xerces/` can be checked against it. The expected values in the
`port/test/cp-xerces*.test.ts` and `cp-schema.test.ts` files were recorded with these scripts. None of
them is run by `npm test`: they need a Java 8 JRE (for `jjs`, Nashorn) and the jar.

Each `.js` file is a `jjs` script. From the repository root, with `jjs` from a Java 8 JRE:

```
jjs -J-Dfile.encoding=UTF-8 -cp legacy/testsuite.jar port/oracle/xerces-probes/<folder>/<script>.js [-- args]
```

`-J-Dfile.encoding=UTF-8` matters only for scripts that print non-ASCII text (the datatype probe).

| Folder | Script | What it records | Used by |
|---|---|---|---|
| `datatype` | `probe.js`, `probe2.js` | datatype validators (facets, built-in types) and `utils.URI` | `cp-xerces-datatype.test.ts` |
| `grammar` | `probe-grammar.js` (loads `cases.js`) | content specs, content models and `validateContent`, `SubstitutionGroupComparator`, and (added 2026-12-01) `SimpleContentModel.validateContentSpecial` with a comparator | `cp-xerces-grammar.test.ts` |
| `regex` | `probe-regex.js`, `probe-regex-extra.js`, `probe-regex-union.js` | `utils.regex.RegularExpression` matches and parse errors | `cp-xerces-regex.test.ts` |
| `traverse` | `probe.js` with `instance.xml` | the schema grammars built from the four XSDs. Run it in a folder holding `instance.xml` and copies of `port/cp/xsd/*.xsd` (the original resolves the XSDs from its working directory) | `cp-xerces-traverse.test.ts` |
| `readers` | `probe-bytes.js` | one parse from a byte stream (hex argument) or, with `chars`, from a character stream | `cp-xerces-bytes.test.ts` |
| `readers` | `run-probes.mjs` | runs `probe-bytes.js` on each byte-level case, one JVM per case (`node run-probes.mjs`; set `JJS` if `jjs` is not on the PATH) | `cp-xerces-bytes.test.ts` |
| `readers` | `probe-corpus-case.mjs` | `probe-bytes.js` on one corpus manifest (run from `port/` with `--experimental-strip-types`, argument: case id) | `cp-xerces-bytes.test.ts` |
| `readers` | `probe-charsets.js`, `probe-serializer.js` | Java 8 charset aliases and decoding; what `XMLSerializer` writes before the root element | `JavaIO.ts`, `reparse.ts serializerOutput` |
| `readers` | `probe-dirlist.js` | what `openStream()` on a `file:` URL naming a folder returns (the Collator-sorted listing); run it on a folder holding the four XSDs with `-J-Duser.language=en -J-Duser.country=US -J-Dfile.encoding=Cp1252`. Recorded 2026-12-01 | `JavaURL.ts USER_DIR_LISTING` |
| `parse` | `jar-dom.js` | ADL's second (validating) parse of files named on the command line: messages and DOM | `cp-schema.test.ts` |
| `parse` | `titledom.js` | ADL's first parse: the children of every `<title>` | `cp-xerces.test.ts` |
| `parse` | `hangstack2.js` | where the parser loops on an input it never finishes (stack after 4 s) | `XMLDTDScanner.ts` |
| `parse` | `lines.js`, driven by `lines-record.ts` | `SAXParseException` line and column of every message: corpus first parses (FileReader, Cp1252), corpus second parses of the port's `serializerOutput` bytes, hand-made locator cases. From `port/`: `node --experimental-strip-types --no-warnings oracle/xerces-probes/parse/lines-record.ts [workDir]` (set `JJS`); it copies the XSDs into the work folder, runs one JVM with `-J-Dfile.encoding=Cp1252` and a dead proxy, and writes `oracle/cp-xerces-lines.json`. Recorded 2026-12-01 | `cp-xerces-lines.test.ts` |

Rerun on 2026-12-01 from these committed copies: the datatype, grammar, regex, traverse and readers
probes reproduced their recorded output exactly.
