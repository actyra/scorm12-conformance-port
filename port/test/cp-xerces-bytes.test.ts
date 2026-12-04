/**
 * The Xerces-J 1.4.4 byte-stream reader path (DefaultReaderFactory, the encoding recognizers,
 * ChunkyByteArray, UTF8Reader / UTF8DataChunk, InputStreamReader + CharReader) checked four ways:
 *
 *   1. differential: every corpus manifest the byte path reads as UTF-8 (decided by running the real
 *      DefaultReaderFactory.createReader with a recording factory, not by a pattern) is parsed twice, as
 *      bytes (bytes-harness.ts parseBytesLikeAdl) and as the same text through the character path
 *      (index.ts parseLikeAdl on the UTF-8 decoding); messages, the thrown exception and the DOM must
 *      be identical, and a case that hangs must hang on both
 *   2. the four schema documents ADL's second parse loads (cp/xsd, read through JavaURL.openURLStream as
 *      the parser opens them) parse through the byte path with no messages, and to the same DOM as
 *      through the character path; imsmd_rootv1p2p1.xsd (22769 bytes) spans two 16K chunks
 *   3. rt-title-cdata-gt: the bytes the serializer writes for the second parse put "]]>" in content;
 *      UTF8Reader.scanContent must report it with the line oracle/cp-golden.json holds
 *   4. byte-level cases with the jar's answers recorded as literals (probe below)
 *
 * The jar's answers in 4: oracle/xerces-probes/readers/probe-bytes.js run by run-probes.mjs, one JVM per
 * case, on legacy/testsuite.jar (DOMParser set up as ADLDOMParser's first parse, parse(new
 * InputSource(new ByteArrayInputStream(bytes)))), 2026-11-30.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import type { CpGolden } from "../oracle/cp-oracle-run.ts";
import { decodeCp1252 } from "../src/cp/cp1252.ts";
import { makeReadyForPrint } from "../src/cp/manifest-test.ts";
import { serializeElement } from "../src/cp/reparse.ts";
import type { XNode, Element } from "../src/cp/dom.ts";
import { parseLikeAdl, XercesHang, XercesNotModeled, type XercesResult } from "../src/cp/xerces/index.ts";
import { parseBytesLikeAdl } from "../src/cp/xerces/bytes-harness.ts";
import { DefaultReaderFactory } from "../src/cp/xerces/DefaultReaderFactory.ts";
import type { JavaStringReader } from "../src/cp/xerces/CharReader.ts";
import type { InputStream } from "../src/cp/xerces/JavaIO.ts";
import { openURLStream } from "../src/cp/xerces/JavaURL.ts";
import { StringPool } from "../src/cp/xerces/StringPool.ts";
import type { EntityReader, ReaderOwner, XMLErrorReporter } from "../src/cp/xerces/XMLEntityHandler.ts";

const here = dirname(fileURLToPath(import.meta.url));
const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));

function actualMessages(r: XercesResult): string[] {
  const out = r.errors.map((e) => makeReadyForPrint(e.message));
  if (r.threw === "SAXException") out.push("Error in parsing new input source.  SAX Exception!");
  if (r.threw === "IOException") out.push("Error in parsing new input source.  IO Exception!");
  return out;
}

/** node types, names, namespaces, attributes and text of a DOM subtree (as in cp-xerces.test.ts) */
function shape(n: XNode): unknown {
  switch (n.nodeType) {
    case 1: {
      const e = n as Element;
      return {
        t: 1, name: e.name, localName: e.localName, ns: e.namespaceURI,
        attrs: e.attributes.map((a) => ({ name: a.name, localName: a.localName, ns: a.namespaceURI, value: a.value, specified: a.specified })),
        kids: e.children.map(shape),
      };
    }
    case 5:
      return { t: 5, name: n.name, kids: n.children.map(shape) };
    case 3:
    case 4:
      return { t: n.nodeType, v: n.value };
    case 7:
      return { t: 7, target: n.target, data: n.data };
    case 8:
      return { t: 8, v: n.value };
  }
}

type Outcome = { kind: "hang" } | { kind: "notModeled"; why: string } | { kind: "done"; messages: string[]; threw: string | null; dom: unknown };

function outcome(run: () => XercesResult): Outcome {
  try {
    const r = run();
    return { kind: "done", messages: actualMessages(r), threw: r.threw, dom: r.root === null ? null : shape(r.root) };
  } catch (e) {
    if (e instanceof XercesHang) return { kind: "hang" };
    if (e instanceof XercesNotModeled) return { kind: "notModeled", why: e.message };
    throw e;
  }
}

/**
 * Which reader DefaultReaderFactory.createReader picks for these bytes as a document entity: the real
 * method (recognizers and prescan included), with the two create methods recording instead of reading.
 */
class RecordingFactory extends DefaultReaderFactory {
  chosen: string | null = null;
  override createUTF8Reader(_o: ReaderOwner, _r: XMLErrorReporter, _s: boolean, _d: InputStream, _p: StringPool): EntityReader {
    this.chosen ??= "UTF8Reader";
    return {} as EntityReader;
  }
  override createCharReader(_o: ReaderOwner, _r: XMLErrorReporter, _s: boolean, _reader: JavaStringReader, _p: StringPool): EntityReader {
    this.chosen ??= "CharReader";
    return {} as EntityReader;
  }
}

function readerFor(bytes: Uint8Array): string {
  const f = new RecordingFactory();
  const owner = { getCharDataHandler: () => null } as unknown as ReaderOwner;
  try {
    f.createReader(owner, {} as XMLErrorReporter, { characterStream: null, byteStream: bytes, systemId: null, publicId: null }, null, true, new StringPool());
  } catch (e) {
    return "threw " + (e instanceof Error ? e.name : String(e));
  }
  return f.chosen ?? "none";
}

function hasUtf8Bom(b: Uint8Array): boolean {
  return b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf;
}

// ---------------------------------------------------------------- 1. differential over the corpus

/**
 * Where Xerces' own two readers disagree, the byte path must give what the jar's byte path gave.
 *
 * wfr-eof-in-start-tag (the file ends inside an attribute value): AbstractCharReader.scanAttValue tests
 * the next character with lookingAtChar, which at the end of input calls changeReaders(), and the parse
 * ends with "SAX Exception!" (the golden log); UTF8Reader.scanAttValue looks the chunk's 0 terminator up
 * in fgAsciiAttValueChar ("invalid"), so the scanner reports the missing quote and carries on. The jar's
 * byte path (oracle/xerces-probes/readers/probe-corpus-case.mjs on this manifest, 2026-11-30) printed these two
 * messages, no exception, and a DOM line; jarSha256 is the SHA-256 of those three lines in probe-bytes.js's
 * format, each followed by a line feed.
 */
const READERS_DIFFER: Record<string, { messages: string[]; jarSha256: string }> = {
  "wfr-eof-in-start-tag": {
    messages: [
      'fatal: The value for attribute "identifier" must end with the matching quote character.',
      'fatal: The element type "organization" must be terminated by the matching end-tag "</organization>".',
    ],
    jarSha256: "6cb6950c69a182c60d3785924f39c36260268a9eea00dcc7e85d53a85b423ddf",
  },
};

/**
 * UTF8Reader methods the original never ran (cp-xerces-coverage.txt) and that stay XercesNotModeled; a
 * corpus manifest read as bytes may reach them (character references, entity values in an internal
 * subset, an invalid character). Such a case is counted and listed, not compared.
 */
const NOT_MODELED = ["scanCharRef", "scanEntityValue", "scanInvalidChar", "skippedMultiByteCharWithFlag", "getMultiByteSymbolChar"];

const corpus = await buildCorpus();
interface DiffRow { id: string; ok: boolean; detail: string; notModeled?: string; readersDiffer?: boolean }
const diffRows: DiffRow[] = [];
const skipped: Record<string, string[]> = {};

for (const c of corpus) {
  let bytes: Uint8Array | null = null;
  if (c.filesB64 && c.filesB64[c.manifest] !== undefined) bytes = Buffer.from(c.filesB64[c.manifest]!, "base64");
  else if (c.files[c.manifest] !== undefined) bytes = Buffer.from(c.files[c.manifest]!, "utf8");
  if (bytes === null || c.id === "manifest-missing" || c.id === "manifest-is-directory") {
    (skipped["no manifest bytes"] ??= []).push(c.id);
    continue;
  }
  // UTF-8 safe: the byte path reads it with a UTF8Reader, the bytes are valid UTF-8 (so one text is the
  // same document for both paths), and there is no byte order mark (the byte path consumes it, a
  // character stream would hand U+FEFF to the scanner)
  const reader = readerFor(bytes);
  let text: string | null = null;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    text = null;
  }
  const why = reader !== "UTF8Reader" ? "byte path reader: " + reader : text === null ? "not valid UTF-8" : hasUtf8Bom(bytes) ? "UTF-8 byte order mark" : null;
  if (why !== null) {
    (skipped[why] ??= []).push(c.id);
    continue;
  }
  const b = bytes;
  const t = text!;
  test("differential " + c.id, () => {
    const viaChars = outcome(() => parseLikeAdl(t));
    const viaBytes = outcome(() => parseBytesLikeAdl(b));
    if (viaBytes.kind === "notModeled") {
      const method = NOT_MODELED.find((m) => viaBytes.why.startsWith("UTF8Reader." + m));
      const ok = method !== undefined && viaChars.kind !== "notModeled";
      diffRows.push({ id: c.id, ok, detail: ok ? "" : viaBytes.why, notModeled: method });
      assert.ok(ok, "byte path: " + viaBytes.why);
      return;
    }
    const known = READERS_DIFFER[c.id];
    if (known !== undefined) {
      const r = parseBytesLikeAdl(b);
      const lines = r.errors.map((e) => e.severity + ": " + esc(e.message));
      assert.deepEqual(lines, known.messages);
      assert.equal(r.threw, null);
      const printed = [...lines, "dom: " + (r.root === null ? "null" : dump(r.root))].join("\n") + "\n";
      assert.equal(createHash("sha256").update(printed, "latin1").digest("hex"), known.jarSha256);
      // the character path still gives what the golden log holds (cp-xerces.test.ts checks it in full)
      assert.equal(viaChars.kind === "done" && viaChars.threw, "SAXException");
      diffRows.push({ id: c.id, ok: true, detail: "", readersDiffer: true });
      return;
    }
    let detail = "";
    try {
      assert.deepEqual(viaBytes, viaChars);
    } catch (e) {
      detail = String((e as Error).message).slice(0, 1500);
    }
    diffRows.push({ id: c.id, ok: detail === "", detail });
    assert.equal(detail, "", detail);
  });
}

test("differential summary", () => {
  const same = diffRows.filter((r) => r.ok && r.notModeled === undefined && r.readersDiffer !== true).length;
  const nm = diffRows.filter((r) => r.notModeled !== undefined);
  const rd = diffRows.filter((r) => r.readersDiffer === true);
  console.log(`bytes-vs-chars: ${diffRows.length} UTF-8-safe corpus manifests; identical ${same}; Xerces' readers differ (byte path equals the jar) ${rd.length}; byte path reached a never-run method ${nm.length}; failed ${diffRows.filter((r) => !r.ok).length}`);
  console.log(`left out of the differential: ${JSON.stringify(skipped)}`);
  const byMethod: Record<string, string[]> = {};
  for (const r of nm) (byMethod[r.notModeled!] ??= []).push(r.id);
  for (const [m, ids] of Object.entries(byMethod)) console.log(`NOT MODELED UTF8Reader.${m}: ${ids.join(", ")}`);
  for (const r of diffRows.filter((x) => !x.ok)) console.log(`DIFF ${r.id}: ${r.detail.split("\n").slice(0, 6).join(" | ")}`);
  assert.ok(diffRows.length > 0);
});

// ---------------------------------------------------------------- 2. the schema documents

const XSDS: [string, number][] = [["adlcp_rootv1p2.xsd", 4508], ["ims_xml.xsd", 1213], ["imscp_rootv1p1p2.xsd", 14905], ["imsmd_rootv1p2p1.xsd", 22769]];
for (const [name, size] of XSDS) {
  test("schema document through the byte path: " + name, () => {
    const bytes = openURLStream("file:///C:/Desktop/" + name);
    assert.equal(bytes.length, size);
    assert.equal(bytes.length, statSync(join(here, "..", "cp", "xsd", name)).size);
    assert.equal(readerFor(bytes), "UTF8Reader");
    const r = parseBytesLikeAdl(bytes);
    assert.deepEqual(r.errors, []);
    assert.equal(r.threw, null);
    assert.ok(r.root !== null);
    assert.equal(r.root.localName, "schema");
    const viaChars = parseLikeAdl(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    assert.deepEqual(shape(r.root), shape(viaChars.root!));
  });
}

// ---------------------------------------------------------------- 3. the "]]>" of rt-title-cdata-gt

test("rt-title-cdata-gt: the serialized second-parse bytes give the golden \"]]>\" message through UTF8Reader", () => {
  const c = corpus.find((x) => x.id === "rt-title-cdata-gt")!;
  const manifest = c.filesB64?.[c.manifest] !== undefined ? Buffer.from(c.filesB64[c.manifest]!, "base64") : Buffer.from(c.files[c.manifest]!, "utf8");
  const first = parseLikeAdl(decodeCp1252(manifest));
  assert.deepEqual(first.errors, []);
  // XMLSerializer writes the declaration and a line feed before the element (oracle/xerces-probes/readers/probe-serializer.js,
  // 2026-11-30); serializeElement writes the element
  const serialized = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializeElement(first.root!);
  assert.ok(serialized.includes("<![CDATA[a]]>b]]>"), "the serializer merges the two sections");
  const bytes = new TextEncoder().encode(serialized);
  assert.equal(readerFor(bytes), "UTF8Reader");
  const second = parseBytesLikeAdl(bytes);
  const g = byId.get("rt-title-cdata-gt")!;
  const goldenLine = g.log!.map(([, m]) => m).find((m) => m.startsWith("The character sequence"))!;
  assert.deepEqual(second.errors.map((e) => e.severity), ["fatal"]);
  assert.deepEqual(second.errors.map((e) => makeReadyForPrint(e.message)), [goldenLine]);
});

// ---------------------------------------------------------------- 4. byte-level cases against the jar

function esc(s: string | null): string {
  if (s === null) return "null";
  let o = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    if (ch >= 0x20 && ch < 0x7f && ch !== 0x5c) o += String.fromCharCode(ch);
    else o += "\\u" + ch.toString(16).padStart(4, "0");
  }
  return o;
}

/** probe-bytes.js's dump of the document element */
function dump(n: XNode): string {
  switch (n.nodeType) {
    case 1: {
      const e = n as Element;
      let s = "<" + esc(e.name);
      for (const a of e.attributes) s += " " + esc(a.name) + '="' + esc(a.value) + '"';
      s += ">";
      for (const k of e.children) s += dump(k);
      return s + "</" + esc(e.name) + ">";
    }
    case 3:
      return "T[" + esc(n.value) + "]";
    case 4:
      return "C[" + esc(n.value) + "]";
    case 8:
      return "!--[" + esc(n.value) + "]";
    case 7:
      return "?[" + esc(n.target) + " " + esc(n.data) + "]";
    default:
      return "#" + n.nodeType;
  }
}

const latin1 = (s: string) => [...Buffer.from(s, "latin1")];
const utf8 = (s: string) => [...Buffer.from(s, "utf8")];

/** [id, bytes, the jar's output lines] (probe-bytes.js via run-probes.mjs, 2026-11-30) */
const JAR_CASES: [string, number[], string[]][] = [
  // C3 28: a 2-byte lead with a non-continuation byte; nothing checks continuation bytes
  ["c3-28", [...latin1("<a>"), 0xc3, 0x28, ...latin1("</a>")], ["dom: <a>T[\\u00e8]</a>"]],
  // a lone 0x80 is taken as a 4-byte lead: 80 61 62 63 decodes to a surrogate pair
  ["lone-80", [...latin1("<a>"), 0x80, ...latin1("abc</a>")], ["dom: <a>T[\\ud846\\udca3]</a>"]],
  ["trunc3-eof-after-root", [...latin1("<a/>"), 0xe2, 0x82], ["fatal: The markup in the document following the root element must be well-formed.", "dom: <a></a>"]],
  // E2 82 then the chunk's 0 terminator: one character U+2080
  ["trunc3-eof-in-content", [...latin1("<a>x"), 0xe2, 0x82], ['fatal: The element type "a" must be terminated by the matching end-tag "</a>".', "dom: <a>T[x\\u2080]</a>"]],
  // after a UTF-8 BOM the declaration is not seen (UTF8Recognizer tests absolute offsets): read as UTF-8
  ["bom-latin1-decl", [0xef, 0xbb, 0xbf, ...utf8('<?xml version="1.0" encoding="ISO-8859-1"?><a>\u00e9</a>')], ["dom: <a>T[\\u00e9]</a>"]],
  ["latin1-decl-e9", [...latin1('<?xml version="1.0" encoding="ISO-8859-1"?><a>'), 0xe9, ...latin1("</a>")], ["dom: <a>T[\\u00e9]</a>"]],
  ["supplementary", utf8('<a b="\u{1F600}">\u{1F600}</a>'), ['dom: <a b="\\ud83d\\ude00">T[\\ud83d\\ude00]</a>']],
  ["cp1252-decl-80-81", [...latin1('<?xml version="1.0" encoding="windows-1252"?><a>'), 0x80, 0x81, ...latin1("</a>")], ["dom: <a>T[\\u20ac\\ufffd]</a>"]],
  ["ascii-decl-e9", [...latin1('<?xml version="1.0" encoding="US-ASCII"?><a>'), 0xe9, ...latin1("</a>")], ["dom: <a>T[\\ufffd]</a>"]],
  ["utf8-decl-lowercase", utf8('<?xml version="1.0" encoding="utf-8"?><a>\u00e9</a>'), ["dom: <a>T[\\u00e9]</a>"]],
  ["decl-utf16", utf8('<?xml version="1.0" encoding="UTF-16"?><a/>'), ['fatal: The encoding "UTF-16" is not supported.', "dom: null"]],
  ["decl-unknown", utf8('<?xml version="1.0" encoding="x-nope"?><a/>'), ['fatal: The encoding "x-nope" is not supported.', "dom: null"]],
  // MIME2Java has no "UTF8" key (only the Java name), so the IANA-only lookup refuses it
  ["decl-UTF8", utf8('<?xml version="1.0" encoding="UTF8"?><a/>'), ['fatal: The encoding "UTF8" is not supported.', "dom: null"]],
  ["no-decl-crlf", utf8("<a>\r\n<b x='1\r\n2'>t\r</b></a>\r\n"), ['dom: <a>T[\\u000a]<b x="1 2">T[t\\u000a]</b></a>']],
  ["etag-mismatch", utf8("<a><b></c></a>"), [
    'fatal: The element type "b" must be terminated by the matching end-tag "</b>".',
    'fatal: The element type "b" must be terminated by the matching end-tag "</b>".',
    'fatal: The element type "b" must be terminated by the matching end-tag "</b>".',
    "dom: <a><b></b></a>",
  ]],
  ["etag-space", utf8("<a><b></b \r\n ></a>"), ["dom: <a><b></b></a>"]],
  // the document entity is prescanned as an XMLDecl (xmlDecl true): without "version" the prescan gives up,
  // the bytes are read as UTF-8 and E9 3C 2F is one character, U+9F2F (as a TextDecl it would be Latin-1);
  // probe-bytes.js on the jar, 2026-11-30 (probe-noversion.txt)
  ["decl-no-version-latin1", [...latin1('<?xml encoding="ISO-8859-1"?><a>'), 0xe9, ...latin1("</a>")], [
    "fatal: The version is required in the XML declaration.",
    'fatal: The element type "a" must be terminated by the matching end-tag "</a>".',
    "dom: <a>T[\\u9f2fa>]</a>",
  ]],
  ["cdata-gt", utf8('<?xml version="1.0" encoding="UTF-8"?>\n<a><![CDATA[a]]>b]]></a>'), [
    'fatal: The character sequence "]]>" must not appear in content unless used to mark the end of a CDATA section.',
    "dom: <a>C[a]T[b]</a>",
  ]],
];

for (const [id, bytes, jar] of JAR_CASES) {
  test("jar byte case " + id, () => {
    const r = parseBytesLikeAdl(new Uint8Array(bytes));
    const lines = r.errors.map((e) => e.severity + ": " + esc(e.message));
    if (r.threw !== null) lines.push("threw: " + r.threw);
    lines.push("dom: " + (r.root === null ? "null" : dump(r.root)));
    assert.deepEqual(lines, jar);
  });
}

test("a multi-chunk document: a CDATA end and a name split across the 16K chunk boundary", () => {
  // the second "]" of "]]>" sits at byte pad + 14, so pad 16369 runs scanContent's
  // fCurrentIndex + 1 == CHUNK_SIZE branch (shown reached with a temporary throw, 2026-11-30)
  for (let pad = 16330; pad <= 16400; pad++) {
    const head = "<a>" + "x".repeat(pad);
    const text = head + "<![CDATA[q]]>" + "<bb>t</bb><?xml-stylesheet z?></a>";
    const bytes = new TextEncoder().encode(text);
    assert.deepEqual(outcome(() => parseBytesLikeAdl(bytes)), outcome(() => parseLikeAdl(text)), "pad " + pad);
  }
});

test("a multi-chunk document: skippedString(\"DOCTYPE\") across the 16K chunk boundary", () => {
  // "D" sits at byte pad + 9; for pad 16368..16374 the word runs past the chunk's end, which takes
  // skippedString's ArrayIndexOutOfBoundsException path (shown reached with a temporary throw,
  // 2026-11-30); "DOCTYQ" fails the comparison after the chunk change and restores the reader
  for (const word of ["DOCTYPE", "DOCTYQE"]) {
    for (let pad = 16360; pad <= 16390; pad++) {
      const text = "<!--" + "c".repeat(pad) + "--><!" + word + " a><a/>";
      const bytes = new TextEncoder().encode(text);
      assert.deepEqual(outcome(() => parseBytesLikeAdl(bytes)), outcome(() => parseLikeAdl(text)), word + " pad " + pad);
    }
  }
});
