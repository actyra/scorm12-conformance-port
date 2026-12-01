/**
 * Locators: the line and column of every SAXParseException the translated Xerces 1.4.4 reports must be
 * the jar's, message for message. ADL's Meta-data test prints "Parser error on line " +
 * getLineNumber() + ...; the Content Package test does not, which is why the corpus goldens never
 * pinned them.
 *
 * The jar's answers are in oracle/cp-xerces-lines.json, recorded 2026-12-01 from legacy/testsuite.jar by
 * oracle/xerces-probes/parse/lines-record.ts, which writes each input to a file and runs
 * oracle/xerces-probes/parse/lines.js on them in one JVM (jjs from Java 8, -Dfile.encoding=Cp1252, in a
 * folder holding the four XSDs):
 *   - corpus, first parse: every Content Package corpus case but the two the original never finishes,
 *     its manifest bytes through ADL's parseFile setup (FileReader, Cp1252); the two cases with no
 *     manifest file through new InputSource() ("nostream"), as ADL's parseFile builds it
 *   - corpus, second parse: for each case whose first parse is clean, the port's serializerOutput bytes
 *     (the input ADL's parseDocumentNode gets) through the validating setup from a byte stream; the
 *     recorded SHA-256 shows the port is given the very bytes the jar parsed
 *   - hand-made cases, one per locator source the corpus reaches rarely or not at all (internal entity
 *     replacement text, CR-only and mixed line ends, Cp1252 and UTF-8 columns, encoding errors after the
 *     reader is dropped, the validator's attribute-name locator); their bytes are in the JSON
 * Rerun the recorder (see its header) to refresh the file; nothing here is computed from the port.
 *
 * Each case compares [severity, line, column, message] for every message, so a line that is right for
 * the wrong message cannot pass, and whether parse() threw.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import type { CpCase } from "../oracle/cp-oracle-run.ts";
import { decodeCp1252 } from "../src/cp/cp1252.ts";
import { pruneTree } from "../src/cp/prune.ts";
import { serializerOutput } from "../src/cp/reparse.ts";
import { parseBytesLikeAdl } from "../src/cp/xerces/bytes-harness.ts";
import { AdlParser, validateLikeAdl, XercesHang, XercesNotModeled, type XercesResult } from "../src/cp/xerces/index.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

type Mode = "first" | "second" | "bytes" | "nostream";
/** [severity, line, column, message] */
type Msg = [string, number, number, string];
interface Answer { sha256: string; msgs: Msg[]; threw: string | null }
interface Recorded {
  recorded: string;
  skipped: string[];
  corpus: Record<string, Partial<Record<Mode, Answer>>>;
  hand: { id: string; mode: Mode; what: string; b64: string; msgs: Msg[]; threw: string | null }[];
}

const here = dirname(fileURLToPath(import.meta.url));
const rec: Recorded = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-xerces-lines.json"), "utf8"));
const corpus: CpCase[] = await buildCorpus();
const byId = new Map(corpus.map((k) => [k.id, k]));

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const portMsgs = (r: XercesResult): Msg[] => r.errors.map((e) => [e.severity, e.line, e.column, e.message]);
/** the jar's exception class as ADL's catch blocks tell them apart (SAXException or IOException) */
const threwKind = (t: string | null) => (t === null ? null : /^org\.xml\.sax\./.test(t) ? "SAXException" : "IOException");

function manifestBytes(k: CpCase): Uint8Array | undefined {
  const b64 = k.filesB64?.[k.manifest];
  if (b64 !== undefined) return new Uint8Array(Buffer.from(b64, "base64"));
  const text = k.files[k.manifest];
  return text === undefined ? undefined : new TextEncoder().encode(text);
}

/** Every difference between the jar's answer and the port's result, as "where: jar ..., port ..." lines. */
function compare(where: string, jar: Answer | { msgs: Msg[]; threw: string | null }, r: XercesResult, wrong: string[]): number {
  const got = portMsgs(r);
  for (let i = 0; i < Math.max(got.length, jar.msgs.length); i++) {
    if (JSON.stringify(got[i]) !== JSON.stringify(jar.msgs[i])) {
      wrong.push(`${where}[${i}]: jar ${JSON.stringify(jar.msgs[i])}, port ${JSON.stringify(got[i])}`);
    }
  }
  if (threwKind(jar.threw) !== r.threw) wrong.push(`${where}: jar threw ${jar.threw}, port ${r.threw}`);
  return jar.msgs.length;
}

test("corpus: every message of ADL's first and second parse has the jar's line and column", () => {
  const wrong: string[] = [];
  const compared = { first: 0, second: 0, nostream: 0 };
  const cases = { notWellFormed: 0, schemaInvalid: 0 };
  for (const [id, answers] of Object.entries(rec.corpus)) {
    const k = byId.get(id);
    assert.ok(k !== undefined, `${id} is recorded but is not a corpus case`);
    const session = new AdlParser();
    if (answers.nostream !== undefined) {
      assert.equal(manifestBytes(k), undefined, `${id}: recorded without a manifest file, but the corpus has one`);
      compared.nostream += compare(`${id}/nostream`, answers.nostream, session.parseFile(null), wrong);
      cases.notWellFormed++;
      continue;
    }
    const bytes = manifestBytes(k);
    assert.ok(bytes !== undefined && answers.first !== undefined, `${id}: no first-parse answer`);
    assert.equal(sha256(bytes), answers.first.sha256, `${id}: the corpus manifest is not the file the jar parsed`);
    const first = session.parseFile(decodeCp1252(bytes));
    compared.first += compare(`${id}/first`, answers.first, first, wrong);
    if (answers.first.msgs.length > 0 || answers.first.threw !== null) cases.notWellFormed++;
    const clean = first.errors.length === 0 && first.threw === null && first.root !== null;
    assert.equal(clean, answers.second !== undefined, `${id}: the port's first parse is ${clean ? "" : "not "}clean, the recording says otherwise`);
    if (!clean || answers.second === undefined) continue;
    pruneTree(first.root!, true);
    const serialized = serializerOutput(first.root!);
    assert.equal(sha256(serialized), answers.second.sha256, `${id}: serializerOutput is not the bytes the jar parsed`);
    compared.second += compare(`${id}/second`, answers.second, validateLikeAdl(serialized, session), wrong);
    if (answers.second.msgs.length > 0 || answers.second.threw !== null) cases.schemaInvalid++;
  }
  assert.deepEqual(wrong.slice(0, 40), [], `${wrong.length} differences`);
  // 56 not-well-formed cases (54 parsed from the file, 2 with no manifest file) and 107 schema-invalid ones
  assert.deepEqual(cases, { notWellFormed: 56, schemaInvalid: 107 });
  assert.deepEqual(compared, { first: 2983, second: 262, nostream: 2 });
  assert.deepEqual(rec.skipped.map((s) => s.slice(0, s.indexOf(":"))), ["wf-whitespace-only", "wfr-subset-unterminated-value"]);
});

test("hand-made cases: each locator source has the jar's line and column", () => {
  const wrong: string[] = [];
  let compared = 0;
  for (const h of rec.hand) {
    const bytes = new Uint8Array(Buffer.from(h.b64, "base64"));
    let r: XercesResult;
    try {
      if (h.mode === "first") r = new AdlParser().parseFile(decodeCp1252(bytes));
      else if (h.mode === "second") r = validateLikeAdl(bytes);
      else if (h.mode === "bytes") r = parseBytesLikeAdl(bytes);
      else throw new Error(`${h.id}: mode ${h.mode} is not a hand-made mode`);
    } catch (e) {
      if (e instanceof XercesHang || e instanceof XercesNotModeled) {
        wrong.push(`${h.id}/${h.mode}: refused: ${e.message}`);
        continue;
      }
      throw e;
    }
    compared += compare(`${h.id}/${h.mode}`, h, r, wrong);
  }
  assert.deepEqual(wrong, []);
  assert.equal(rec.hand.length, 33);
  assert.equal(compared, 46);
});

test("the recording pins the locator sources it is meant to", () => {
  const hand = new Map(rec.hand.map((h) => [h.id, h.msgs]));
  // a null reader (the encoding catch in startReadingFromDocument) is 0/0, not -1/-1 or a position
  assert.deepEqual(hand.get("bytes-encoding-unsupported")!.map((m) => [m[1], m[2]]), [[0, 0]]);
  // the attribute-name snapshot: the position after the start tag, on the attribute's own line
  assert.deepEqual(hand.get("second-undeclared-attribute-no-wildcard")!.map((m) => [m[1], m[2]]), [[13, 26]]);
  // a StringReader starts at the outer reader's position (line 6, just after "&e;")
  assert.deepEqual(hand.get("entity-replacement-duplicate-attribute")!.map((m) => [m[1], m[2]]), [[6, 8]]);
  // three CR line ends and then LF ones: both kinds count toward the line
  assert.deepEqual(hand.get("cr-then-lf")!.map((m) => m[1]), [6, 7, 8]);
  // the corpus's second parses are mostly one long line: columns well past 255 are compared
  const columns = Object.values(rec.corpus).flatMap((a) => a.second?.msgs.map((m) => m[2]) ?? []);
  assert.ok(Math.max(...columns) > 1000, "a second-parse column past 1000");
});
