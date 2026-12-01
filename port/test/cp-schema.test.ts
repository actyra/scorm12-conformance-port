/**
 * The schema step on its own: for every corpus case the original found well-formed, the translated
 * Xerces second parse (src/cp/xerces validateLikeAdl, on the AdlParser that ran the first parse) must
 * raise exactly the messages the original lists in its CP_Log.htm validity section, in order, plus the
 * one line ADL adds for an exception out of parse().
 *
 * For a schema-valid case it also compares the DOM the second parse built with the stage-1 rebuild
 * (serialize, parse with the plain XML reader, add the two attribute defaults the XSDs declare). That
 * rebuild is what the ADL layer read before stage 3 and what produced the stage-2 exact results; the
 * translated parse replaces it, so any difference between the two is listed by case (a diagnostic: the
 * golden logs, checked in cp-port.test.ts, are the judge of which one is right).
 *
 * Steps are those of CPDOMParser.checkManifest: the manifest's bytes decoded as Cp1252 (FileReader),
 * parseFile, pruneTree, XMLSerializer, setValidationOn + parseDocumentNode on the same parser.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import type { CpCase, CpGolden } from "../oracle/cp-oracle-run.ts";
import { decodeCp1252 } from "../src/cp/cp1252.ts";
import { CDATA_SECTION_NODE, COMMENT_NODE, ELEMENT_NODE, ENTITY_REFERENCE_NODE, NS, PROCESSING_INSTRUCTION_NODE, TEXT_NODE, type Element, type XNode } from "../src/cp/dom.ts";
import { MessageType } from "../src/cp/log.ts";
import { makeReadyForPrint } from "../src/cp/manifest-test.ts";
import { pruneTree } from "../src/cp/prune.ts";
import { serializeElement, serializerOutput } from "../src/cp/reparse.ts";
import { parseXml } from "../src/cp/xml.ts";
import { AdlParser, validateLikeAdl, XercesHang, XercesNotModeled, type XercesResult } from "../src/cp/xerces/index.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => JSON.parse(readFileSync(join(here, "..", "oracle", f), "utf8"));
const golden: CpGolden[] = read("cp-golden.json");
const byId = new Map(golden.map((g) => [g.id, g]));
const expectations: { knownDifferences: Record<string, string>; originalNeverFinishes: Record<string, string> } = read("cp-expectations.json");
const corpus: CpCase[] = await buildCorpus();

const says = (g: CpGolden, text: string) => g.applet.some(([, m]) => m === text);

function packageOf(k: CpCase): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [p, t] of Object.entries(k.files)) files.set(p, new TextEncoder().encode(t));
  for (const [p, b] of Object.entries(k.filesB64 ?? {})) files.set(p, new Uint8Array(Buffer.from(b, "base64")));
  return files;
}

/** makeReadyForPrint undone (it escapes "&" first, so this is exact). */
function unprint(s: string): string {
  return [["\\\\", "\\"], ["&#39;", "'"], ["&#93;", "]"], ["&#91;", "["], ["&gt;", ">"], ["&lt;", "<"], ["&quot;", '"'], ["&amp;", "&"]].reduce(
    (t, [from, to]) => t.split(from!).join(to!),
    s,
  );
}

/** The validity section of the original's CP_Log.htm: the FAILED lines between its header and verdict. */
function validitySection(g: CpGolden): string[] {
  const log = g.log ?? [];
  const head = log.findIndex(([, m]) => m === "Testing the manifest for validity against the controlling documents");
  const tail = log.findIndex(([, m]) => m === "The manifest instance is valid" || m === "The manifest instance is NOT valid");
  assert.ok(head > 0 && tail > head, `${g.id}: validity section not found`);
  const lines = log.slice(head + 2, tail);
  for (const [type, m] of lines) {
    assert.equal(type, MessageType.FAILED, `${g.id}: a validity message that is not FAILED`);
    assert.equal(makeReadyForPrint(unprint(m)), m, `${g.id}: escaping does not round-trip`);
  }
  return lines.map(([, m]) => unprint(m));
}

/** The lines checkManifest adds under VALID for the second parse. */
function validityLines(r: XercesResult): string[] {
  const lines = r.errors.map((e) => e.message);
  if (r.threw === "SAXException") lines.push("Error in parsing new input source.  SAX Exception!");
  if (r.threw === "IOException") lines.push("Error in parsing new input source.  IO Exception!");
  return lines;
}

/** Stage 1's rebuild of the second parse's DOM (src/cp/reparse.ts reparse() before stage 3). */
const STAGE1_DEFAULTS: { ns: string; local: string; attr: string; value: string }[] = [
  { ns: NS.CP, local: "organization", attr: "structure", value: "hierarchical" },
  { ns: NS.MD, local: "location", attr: "type", value: "URI" },
];
function stage1Defaults(e: Element): void {
  for (const d of STAGE1_DEFAULTS) {
    if (e.namespaceURI === d.ns && e.localName === d.local && !e.attributes.some((a) => a.namespaceURI === null && a.localName === d.attr)) {
      e.setAttribute({ name: d.attr, localName: d.attr, namespaceURI: null, value: d.value, specified: false });
    }
  }
  for (const c of e.children) if (c.nodeType === ELEMENT_NODE) stage1Defaults(c);
}
function stage1Reparse(root: Element): Element {
  const second = parseXml(serializeElement(root)).root;
  stage1Defaults(second);
  return second;
}

/** A DOM subtree as lines, for a first-difference report. */
function domLines(n: XNode, depth = 0, out: string[] = []): string[] {
  const pad = " ".repeat(depth);
  switch (n.nodeType) {
    case ELEMENT_NODE:
      out.push(`${pad}<${n.name} ns=${JSON.stringify(n.namespaceURI)} local=${n.localName}>`);
      for (const a of n.attributes) out.push(`${pad}  @${a.name} ns=${JSON.stringify(a.namespaceURI)} local=${a.localName} specified=${a.specified} = ${JSON.stringify(a.value)}`);
      for (const c of n.children) domLines(c, depth + 1, out);
      break;
    case TEXT_NODE:
      out.push(`${pad}#text ${JSON.stringify(n.value)}`);
      break;
    case CDATA_SECTION_NODE:
      out.push(`${pad}#cdata ${JSON.stringify(n.value)}`);
      break;
    case COMMENT_NODE:
      out.push(`${pad}#comment ${JSON.stringify(n.value)}`);
      break;
    case PROCESSING_INSTRUCTION_NODE:
      out.push(`${pad}#pi ${n.target} ${JSON.stringify(n.data)}`);
      break;
    case ENTITY_REFERENCE_NODE:
      out.push(`${pad}&${n.name};`);
      for (const c of n.children) domLines(c, depth + 1, out);
      break;
  }
  return out;
}

function firstLineDifference(name: string, got: string[], want: string[]): string | null {
  for (let i = 0; i < Math.max(got.length, want.length); i++) {
    if (got[i] !== want[i]) return `${name}[${i}]: expected ${JSON.stringify(want[i])}, port ${JSON.stringify(got[i])}`;
  }
  return null;
}

interface SchemaRun {
  first: XercesResult;
  second: XercesResult | null;
  pruned: Element | null;
}

/** checkManifest's Xerces steps for one case; second is null when the first parse was not clean. */
function schemaRun(k: CpCase, session = new AdlParser()): SchemaRun {
  const bytes = packageOf(k).get(k.manifest);
  const first = session.parseFile(bytes === undefined ? null : decodeCp1252(bytes));
  if (first.errors.length > 0 || first.threw !== null || first.root === null) return { first, second: null, pruned: null };
  pruneTree(first.root, true);
  const second = validateLikeAdl(serializerOutput(first.root), session);
  return { first, second, pruned: first.root };
}

const wellFormedCases = corpus.filter((k) => says(byId.get(k.id)!, "The manifest is well-formed"));

test("schema step: every well-formed case raises exactly the original's validity messages", () => {
  const counts = { valid: 0, invalid: 0 };
  const wrong: string[] = [];
  const domDiffs: string[] = [];
  for (const k of wellFormedCases) {
    const g = byId.get(k.id)!;
    let run: SchemaRun;
    try {
      run = schemaRun(k);
    } catch (e) {
      if (e instanceof XercesHang || e instanceof XercesNotModeled) {
        wrong.push(`${k.id}: refused: ${e.message}`);
        continue;
      }
      throw e;
    }
    if (run.second === null) {
      wrong.push(`${k.id}: the original found it well-formed, the first parse did not`);
      continue;
    }
    const d = firstLineDifference("validity", validityLines(run.second), validitySection(g));
    const originalValid = says(g, "The manifest is valid against the controlling documents");
    if (d !== null) {
      if (!(k.id in expectations.knownDifferences)) wrong.push(`${k.id}: ${d}`);
      continue;
    }
    if (originalValid) {
      counts.valid++;
      if (run.second.root === null) wrong.push(`${k.id}: valid, but the second parse left no document element`);
      else {
        const dd = firstLineDifference("dom", domLines(run.second.root), domLines(stage1Reparse(run.pruned!)));
        if (dd !== null) domDiffs.push(`${k.id}: ${dd}`);
      }
    } else counts.invalid++;
  }
  assert.deepEqual(wrong, []);
  // the original's well-formed verdicts as its screen shows them; the 5 aborted runs stop before that
  // line, so they are covered by cp-port.test.ts only
  assert.deepEqual(counts, { valid: 263, invalid: 107 });
  // The stage-1 rebuild and the translated parse differ on exactly these six cases, all the same way:
  // pruneTree removed an extension element, leaving the whitespace on either side as one text node
  // directly inside an element whose content type is element-only. The validating parse reports that
  // text as ignorable whitespace, which DOMParser drops (include-ignorable-whitespace off); stage 1 kept
  // it. The jar agrees with the translation: the same serialized bytes parsed by testsuite.jar's
  // DOMParser with ADL's features give the port's DOM line for line (oracle/xerces-probes/parse/jar-dom.js,
  // 2026-12-01). The ADL layer never reads those text nodes, which is why stage 2 was exact anyway.
  assert.deepEqual(
    domDiffs.map((s) => s.slice(0, s.indexOf(":"))),
    ["adlcp-wrong-namespace-uri", "ext-element", "ext-element-inline-ns", "ext-two-elements-spaced", "ext-element-in-item", "ext-element-nested-cp"],
  );
  for (const s of domDiffs) assert.match(s, /expected "\s*#text \\"\s+\\""/, s);
});

test("validateLikeAdl: the same messages whether or not it runs on the first parse's parser", () => {
  const ids = ["base@agg", "xsd-unknown-cp-element", "xsd-two-titles", "xsi-nil-on-title", "sl-odd-tokens", "xsi-type-on-item"];
  for (const id of ids) {
    const k = corpus.find((c) => c.id === id);
    assert.ok(k !== undefined, `${id} is not a corpus case`);
    const shared = schemaRun(k);
    assert.ok(shared.second !== null, `${id}: first parse not clean`);
    const fresh = validateLikeAdl(serializerOutput(shared.pruned!));
    assert.deepEqual(validityLines(fresh), validityLines(shared.second), id);
    assert.deepEqual(validityLines(shared.second), validitySection(byId.get(id)!), id);
  }
});

test("the schema check discriminates: a valid case's messages are not another case's", () => {
  const valid = schemaRun(corpus.find((c) => c.id === "base@agg")!).second!;
  assert.deepEqual(validityLines(valid), []);
  const invalid = schemaRun(corpus.find((c) => c.id === "xsd-unknown-cp-element")!).second!;
  assert.ok(validityLines(invalid).length > 0, "xsd-unknown-cp-element must raise a validity message");
  assert.notDeepEqual(validityLines(invalid), validitySection(byId.get("xsd-two-titles")!));
});
