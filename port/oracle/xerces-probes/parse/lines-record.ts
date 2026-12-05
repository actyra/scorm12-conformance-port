/**
 * Records the jar's line and column for every SAXParseException of ADL's two Xerces parses, into
 * oracle/cp-xerces-lines.json, which test/cp-xerces-lines.test.ts compares with the translation.
 *
 * From port/, with a Java 8 jjs (set JJS to its path when it is not on the PATH):
 *
 *   node --experimental-strip-types --no-warnings oracle/xerces-probes/parse/lines-record.ts [workDir]
 *
 * What it does, deterministically:
 *   1. every Content Package corpus case except the two the original never finishes
 *      (cp-expectations.json originalNeverFinishes): the manifest's raw bytes go to a file for the probe's
 *      "first" mode (FileReader under file.encoding=Cp1252, as ADL's parseFile). When the port's first
 *      parse is clean, the port's own second-parse input (pruneTree, then reparse.ts serializerOutput, the
 *      exact bytes ADL's parseDocumentNode is given) goes to a file for the "second" mode. Each input's
 *      SHA-256 is recorded, so the test can tell that it gives the port the same bytes the jar parsed.
 *   2. the hand-made cases below (HAND), each for one locator source the corpus does not reach or
 *      reaches only once, with their bytes stored in the JSON
 *   3. copies port/cp/xsd/*.xsd into workDir (the second parse resolves schema locations against
 *      user.dir), writes list.tsv and runs lines.js there in one JVM:
 *      jjs -J-Dfile.encoding=Cp1252 -J-Dhttp.proxyHost=127.0.0.1 -J-Dhttp.proxyPort=9 -cp testsuite.jar
 *   4. writes oracle/cp-xerces-lines.json
 *
 * No answer is computed here: every msgs entry is what the jar printed.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BASE_MANIFEST, buildCorpus } from "../../cp-corpus.ts";
import { decodeCp1252 } from "../../../src/cp/cp1252.ts";
import { pruneTree } from "../../../src/cp/prune.ts";
import { serializerOutput } from "../../../src/cp/reparse.ts";
import { AdlParser, XercesHang, XercesNotModeled } from "../../../src/cp/xerces/index.ts";
import { setJavaProfile } from "../../../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const portDir = resolve(here, "..", "..", "..");
const jar = resolve(portDir, "..", "legacy", "testsuite.jar");
const probe = join(here, "lines.js");
const out = join(portDir, "oracle", "cp-xerces-lines.json");
const workDir = resolve(process.argv[2] ?? join(tmpdir(), "cp-xerces-lines"));
const jjs = process.env.JJS ?? "jjs";

export type Mode = "first" | "second" | "bytes" | "nostream";
/** [severity, line, column, message] as the jar's ErrorHandler received them */
export type JarMsg = [string, number, number, string];

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const latin = (s: string) => Uint8Array.from(s, (c) => {
  const v = c.charCodeAt(0);
  if (v > 0xff) throw new Error("hand-made first/bytes input must be single-byte: " + JSON.stringify(c));
  return v;
});
const utf8 = (s: string) => new TextEncoder().encode(s);

/**
 * Hand-made cases. "first" inputs are bytes decoded as Cp1252 (FileReader); "bytes" inputs go through the
 * reader factory as ADL's second parse would take them; "second" inputs are whole manifests for the
 * validating parse (BASE_MANIFEST edited, UTF-8).
 */
const HAND: { id: string; mode: Mode; what: string; bytes: Uint8Array }[] = [
  {
    id: "entity-replacement-error", mode: "first",
    what: "an error inside an internal entity's replacement text (StringReader seeded with the outer position)",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n<!ENTITY e "abc <b>def</c> ghi">\n]>\n<r>\n  text &e; more\n</r>\n'),
  },
  {
    id: "entity-replacement-newline", mode: "first",
    what: "a replacement text holding a line feed (from &#10;) before its error",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n<!ENTITY e "one&#10;two <b>x</c>">\n]>\n<r>\n    &e;\n</r>\n'),
  },
  {
    id: "entity-replacement-undeclared-ref", mode: "first",
    what: "an undeclared entity referenced inside a replacement text (reported while the StringReader is current)",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n<!ENTITY e "abc &y; def">\n]>\n<r>\n  text &e; more\n</r>\n'),
  },
  {
    id: "entity-replacement-newline-ref", mode: "first",
    what: "the same after a line feed (from &#10;) in the replacement text",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n<!ENTITY e "one&#10;two &y; three">\n]>\n<r>\n    &e;\n</r>\n'),
  },
  {
    id: "entity-replacement-duplicate-attribute", mode: "first",
    what: "a duplicate attribute in an element inside a replacement text",
    bytes: latin("<?xml version=\"1.0\"?>\n<!DOCTYPE r [\n<!ENTITY e \"x <a b='1' b='2'/> y\">\n]>\n<r>\n  t &e; u\n</r>\n"),
  },
  {
    id: "entity-element-mismatch", mode: "first",
    what: "an element started in an entity and ended outside it (XMLValidator ElementEntityMismatch)",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n<!ENTITY e "<a>">\n]>\n<r>\n  &e;</a>\n</r>\n'),
  },
  {
    id: "entity-undeclared-content", mode: "first",
    what: "an undeclared entity referenced in content (DefaultEntityHandler.startReadingFromEntity)",
    bytes: latin("<r>\n  abc &x; def\n</r>\n"),
  },
  {
    id: "entity-undeclared-attribute", mode: "first",
    what: "an undeclared entity referenced in an attribute value",
    bytes: latin('<r>\n<a b="1 &x; 2"/>\n</r>\n'),
  },
  {
    id: "entity-recursive", mode: "first",
    what: "a recursive entity reference (WFC: No Recursion)",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n<!ENTITY a "x&b;">\n<!ENTITY b "y&a;">\n]>\n<r>\n  &a;\n</r>\n'),
  },
  {
    id: "eof-inside-element", mode: "first",
    what: "the document ends inside an element: reported once the document reader is popped",
    bytes: latin("<r>\n  <a>text\n"),
  },
  {
    id: "cr-only", mode: "first",
    what: "carriage-return line ends only (the line comes from the CR counter)",
    bytes: latin("<r>\r  <a>\r  </b>\r</r>\r"),
  },
  {
    id: "crlf", mode: "first",
    what: "CR LF line ends",
    bytes: latin("<r>\r\n  <a>\r\n  </b>\r\n</r>\r\n"),
  },
  {
    id: "cr-then-lf", mode: "first",
    what: "three CR line ends, then LF ones: getLineNumber prefers the LF counter once it passes 1",
    bytes: latin("<r>\r\r\r<a>\n\n</b>\n</r>\n"),
  },
  {
    id: "cp1252-columns", mode: "first",
    what: "non-ASCII Cp1252 characters before an error on the same line",
    bytes: latin("<r>\n  caf\xe9 \x80 \x93x\x94 <a></b>\n</r>\n"),
  },
  {
    id: "two-colons", mode: "first",
    what: "a QName with two colons (XMLDocumentScanner)",
    bytes: latin("<r>\n   <a:b:c/>\n</r>\n"),
  },
  {
    id: "version-not-supported", mode: "first",
    what: "an XML declaration with version 2.0 (a recoverable error from the declaration scan)",
    bytes: latin('<?xml version="2.0"?>\n<r/>\n'),
  },
  {
    id: "prefix-undeclared", mode: "first",
    what: "undeclared element and attribute prefixes (XMLValidator namespace binding)",
    bytes: latin('<r>\n  <p:a/>\n  <b\n     q:x="1"/>\n</r>\n'),
  },
  {
    id: "attribute-not-unique-ns", mode: "first",
    what: "two attributes with one expanded name (XMLValidator MSG_ATTRIBUTE_NOT_UNIQUE)",
    bytes: latin('<r xmlns:p="urn:u" xmlns:q="urn:u">\n  <a p:x="1"\n     q:x="2"/>\n</r>\n'),
  },
  {
    id: "dtd-unknown-declaration", mode: "first",
    what: "an unknown declaration on the third line of the internal subset (XMLDTDScanner; ELEMENT and ATTLIST are not translated)",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n  <!-- c -->\n    <!FOO bar>\n]>\n<r/>\n'),
  },
  {
    id: "dtd-entity-missing-value", mode: "first",
    what: "an entity declaration without a value (XMLDTDScanner)",
    bytes: latin('<?xml version="1.0"?>\n<!DOCTYPE r [\n  <!ENTITY x >\n]>\n<r/>\n'),
  },
  {
    id: "bytes-encoding-unsupported", mode: "bytes",
    what: "an unsupported encoding: reported after the reader is popped and set to null (0, 0)",
    bytes: latin('<?xml version="1.0" encoding="X-NOPE"?>\n<r/>\n'),
  },
  {
    id: "bytes-encoding-invalid-name", mode: "bytes",
    what: "an invalid encoding name (0, 0)",
    bytes: latin('<?xml version="1.0" encoding="1bad"?>\n<r/>\n'),
  },
  {
    id: "bytes-utf8-bom-columns", mode: "bytes",
    what: "a UTF-8 byte order mark, then an error on the first line (UTF8Reader.scanInvalidChar is not translated)",
    bytes: latin("\xef\xbb\xbf<r><a></b></r>\n"),
  },
  {
    id: "bytes-utf8-multibyte-columns", mode: "bytes",
    what: "two- and three-byte UTF-8 characters before an error on the same line",
    bytes: utf8("<r>\n  é€ü <a></b>\n</r>\n"),
  },
  {
    id: "bytes-utf8-cr-only", mode: "bytes",
    what: "CR-only line ends through UTF8Reader",
    bytes: latin("<r>\r  <a>\r  </b>\r</r>\r"),
  },
  {
    id: "second-undeclared-attribute", mode: "second",
    what: "an attribute the schema does not declare (XMLValidator fAttrNameLocator, Java 3695)",
    bytes: utf8(BASE_MANIFEST.replace('<organization identifier="ORG1">', '<organization identifier="ORG1"\n         bogus="1">')),
  },
  {
    id: "second-undeclared-attribute-no-wildcard", mode: "second",
    what: "an undeclared attribute on an element type with no attribute wildcard (fAttrNameLocator, Java 3695)",
    bytes: utf8(BASE_MANIFEST.replace("<adlcp:masteryscore>", '<adlcp:masteryscore\n               bogus="1">')),
  },
  {
    id: "second-any-attribute-strict", mode: "second",
    what: "a foreign-namespace attribute under a strict anyAttribute with no grammar for it (fAttrNameLocator, Java 3800)",
    bytes: utf8(BASE_MANIFEST.replace('<item identifier="ITEM2" identifierref="RES2">', '<item identifier="ITEM2" identifierref="RES2"\n            xmlns:foo="urn:foo" foo:bar="x">')),
  },
  {
    id: "second-non-ascii-columns", mode: "second",
    what: "multibyte UTF-8 text, then a content-model error on the same line",
    bytes: utf8(BASE_MANIFEST.replace("<title>Lesson Two</title>", "<title>Leçon € deux</title><bogus/>")),
  },
  {
    id: "second-datatype-error", mode: "second",
    what: "an attribute datatype error",
    bytes: utf8(BASE_MANIFEST.replace('isvisible="true"', 'isvisible="maybe"')),
  },
  {
    id: "second-missing-child-at-end", mode: "second",
    what: "a content model left incomplete, reported at the parent's end tag on the last line",
    bytes: utf8(BASE_MANIFEST.slice(0, BASE_MANIFEST.indexOf("   <resources>")) + "</manifest>\n"),
  },
  {
    id: "second-cr-only", mode: "second",
    what: "CR-only line ends in the validating parse, with an undeclared attribute",
    bytes: utf8(BASE_MANIFEST.replace('<file href="sco2.htm"/>', '<file href="sco2.htm" bogus="2"/>').split("\n").join("\r")),
  },
  {
    id: "second-crlf", mode: "second",
    what: "CR LF line ends in the validating parse, with an undeclared attribute",
    bytes: utf8(BASE_MANIFEST.replace('<file href="sco2.htm"/>', '<file href="sco2.htm" bogus="2"/>').split("\n").join("\r\n")),
  },
];

interface Input { key: string; mode: Mode; bytes: Uint8Array }

async function main(): Promise<void> {
  const expectations = JSON.parse(readFileSync(join(portDir, "oracle", "cp-expectations.json"), "utf8")) as { originalNeverFinishes: Record<string, string> };
  const corpus = await buildCorpus();
  const inputs: Input[] = [];
  const skipped: string[] = [];
  for (const k of corpus) {
    if (k.id in expectations.originalNeverFinishes) {
      skipped.push(`${k.id}: the original never finishes`);
      continue;
    }
    const b64 = k.filesB64?.[k.manifest];
    const text = k.files[k.manifest];
    const bytes = b64 !== undefined ? new Uint8Array(Buffer.from(b64, "base64")) : text !== undefined ? new TextEncoder().encode(text) : undefined;
    if (bytes === undefined) {
      // ADL's parseFile: new InputSource() with no stream and no system id (the port: parseFile(null))
      inputs.push({ key: "c:" + k.id, mode: "nostream", bytes: new Uint8Array(0) });
      continue;
    }
    inputs.push({ key: "c:" + k.id, mode: "first", bytes });
    const session = new AdlParser();
    let first;
    try {
      first = session.parseFile(decodeCp1252(bytes));
    } catch (e) {
      if (e instanceof XercesHang || e instanceof XercesNotModeled) {
        skipped.push(`${k.id}: the port refuses the first parse (${e.message})`);
        continue;
      }
      throw e;
    }
    if (first.errors.length > 0 || first.threw !== null || first.root === null) continue;
    pruneTree(first.root, true);
    inputs.push({ key: "c:" + k.id, mode: "second", bytes: serializerOutput(first.root) });
  }
  for (const h of HAND) inputs.push({ key: "h:" + h.id, mode: h.mode, bytes: h.bytes });

  mkdirSync(join(workDir, "in"), { recursive: true });
  for (const f of readdirSync(join(portDir, "cp", "xsd"))) {
    if (f.endsWith(".xsd")) copyFileSync(join(portDir, "cp", "xsd", f), join(workDir, f));
  }
  const list: string[] = [];
  inputs.forEach((inp, i) => {
    const file = join(workDir, "in", `${String(i).padStart(4, "0")}-${inp.mode}.xml`);
    writeFileSync(file, inp.bytes);
    list.push(`${inp.key}\t${inp.mode}\t${file}`);
  });
  writeFileSync(join(workDir, "list.tsv"), list.join("\n") + "\n", "utf8");

  const r = spawnSync(jjs, ["-J-Dfile.encoding=Cp1252", "-J-Dhttp.proxyHost=127.0.0.1", "-J-Dhttp.proxyPort=9", "-cp", jar, probe, "--", join(workDir, "list.tsv")], {
    cwd: workDir, encoding: "latin1", maxBuffer: 1 << 28,
  });
  if (r.status !== 0) throw new Error(`jjs exited ${r.status}: ${r.stderr}`);
  const results = r.stdout.split(/\r?\n/).filter((l) => l.startsWith("{")).map((l) => JSON.parse(l) as { id: string; mode: Mode; msgs: JarMsg[]; threw: string | null });
  if (results.length !== inputs.length) throw new Error(`the probe answered ${results.length} of ${inputs.length} inputs`);

  const corpusOut: Record<string, Partial<Record<Mode, { sha256: string; msgs: JarMsg[]; threw: string | null }>>> = {};
  const handOut: { id: string; mode: Mode; what: string; b64: string; msgs: JarMsg[]; threw: string | null }[] = [];
  results.forEach((res, i) => {
    const inp = inputs[i]!;
    if (res.id !== inp.key || res.mode !== inp.mode) throw new Error(`answer ${i} is for ${res.id}/${res.mode}, not ${inp.key}/${inp.mode}`);
    if (inp.key.startsWith("c:")) {
      const id = inp.key.slice(2);
      (corpusOut[id] ??= {})[inp.mode] = { sha256: sha256(inp.bytes), msgs: res.msgs, threw: res.threw };
    } else {
      const h = HAND.find((x) => "h:" + x.id === inp.key)!;
      handOut.push({ id: h.id, mode: h.mode, what: h.what, b64: Buffer.from(h.bytes).toString("base64"), msgs: res.msgs, threw: res.threw });
    }
  });

  const jarSha = sha256(readFileSync(jar));
  const lines: string[] = [];
  lines.push("{");
  lines.push(`"about": ${JSON.stringify("The jar's SAXParseException line and column for every message of ADL's Xerces parses: corpus first parses (FileReader, Cp1252), corpus second parses of the port's serializerOutput bytes, and hand-made cases. Recorded by oracle/xerces-probes/parse/lines-record.ts with lines.js; read by test/cp-xerces-lines.test.ts. msgs entries are [severity, line, column, message].")},`);
  lines.push(`"recorded": ${JSON.stringify(new Date().toISOString().slice(0, 10))},`);
  lines.push(`"jarSha256": ${JSON.stringify(jarSha)},`);
  lines.push(`"skipped": ${JSON.stringify(skipped)},`);
  lines.push(`"corpus": {`);
  const ids = Object.keys(corpusOut);
  ids.forEach((id, i) => lines.push(`${JSON.stringify(id)}: ${JSON.stringify(corpusOut[id])}${i < ids.length - 1 ? "," : ""}`));
  lines.push("},");
  lines.push(`"hand": [`);
  handOut.forEach((h, i) => lines.push(`${JSON.stringify(h)}${i < handOut.length - 1 ? "," : ""}`));
  lines.push("]");
  lines.push("}");
  writeFileSync(out, lines.join("\n") + "\n", "utf8");

  const count = (m: Mode) => results.filter((x) => x.mode === m).length;
  const msgs = (m: Mode) => results.filter((x) => x.mode === m).reduce((n, x) => n + x.msgs.length, 0);
  console.log(`inputs: ${inputs.length} (first ${count("first")}, second ${count("second")}, bytes ${count("bytes")}, nostream ${count("nostream")}); messages: first ${msgs("first")}, second ${msgs("second")}, bytes ${msgs("bytes")}, nostream ${msgs("nostream")}; skipped ${skipped.length}`);
  console.log(`wrote ${out}`);
}

await main();
