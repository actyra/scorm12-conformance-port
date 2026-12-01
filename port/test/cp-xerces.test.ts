/**
 * The Xerces-J 1.4.4 translation (src/cp/xerces) replayed against what the original ADLDOMParser said
 * about every corpus manifest (oracle/cp-golden.json).
 *
 * For each case the manifest bytes are decoded the way the original read them (FileReader, Cp1252) and
 * handed to parseLikeAdl. The expected messages are the CP_Log.htm lines between the row of 41 stars that
 * follows "Testing the manifest for Well-Formedness" and "The manifest instance is (NOT)
 * well-formed": the error handler's getMessage() strings, through makeReadyForPrint, followed by the
 * SAX/IO exception line when parse() threw.
 *
 *   - every case with that log section must reproduce it exactly (same text, order and count)
 *   - a case the original timed out on must raise XercesHang
 *   - a case the original found well-formed must also build the same DOM as parseXml (src/cp/xml.ts)
 *   - a case whose log is missing (the original aborted later, in the ADL layer) has no expected
 *     messages; it is reported separately and only checked for "no errors, same DOM as parseXml"
 *
 * XERCES_CASE=<id> runs one case. The summary line printed at the end is the count the report quotes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import type { CpGolden } from "../oracle/cp-oracle-run.ts";
import { decodeCp1252 } from "../src/cp/cp1252.ts";
import { makeReadyForPrint } from "../src/cp/manifest-test.ts";
import { parseXml } from "../src/cp/xml.ts";
import type { XNode, Element } from "../src/cp/dom.ts";
import { parseLikeAdl, XercesHang, XercesNotModeled, type XercesResult } from "../src/cp/xerces/index.ts";

const here = dirname(fileURLToPath(import.meta.url));
const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));
const only = process.env["XERCES_CASE"];

const STARS_41 = "*****************************************";

/** The well-formedness block of the original's CP_Log.htm, or null when the log does not have one. */
function expectedMessages(g: CpGolden): string[] | null {
  const log = g.log;
  if (log === null) return null;
  const start = log.findIndex(([, m]) => m === "Testing the manifest for Well-Formedness");
  if (start < 0) return null;
  // the heading sits between two rows of stars; the messages start after the second row
  const i = start + 1;
  if (i >= log.length || log[i]![1] !== STARS_41) return null;
  const out: string[] = [];
  for (let j = i + 1; j < log.length; j++) {
    const m = log[j]![1];
    if (m === "The manifest instance is well-formed" || m === "The manifest instance is NOT well-formed") return out;
    out.push(m);
  }
  return null;
}

function actualMessages(r: XercesResult): string[] {
  const out = r.errors.map((e) => makeReadyForPrint(e.message));
  if (r.threw === "SAXException") out.push("Error in parsing new input source.  SAX Exception!");
  if (r.threw === "IOException") out.push("Error in parsing new input source.  IO Exception!");
  return out;
}

/** A plain, comparable picture of a DOM subtree: node types, names, namespaces, attributes, text. */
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

/** shape() with adjacent ordinary Text siblings joined into one, as parseXml builds them */
function joinText(sh: unknown): unknown {
  const o = sh as { t: number; kids?: unknown[] };
  if (o.kids === undefined) return sh;
  const kids: unknown[] = [];
  for (const k of o.kids.map(joinText)) {
    const last = kids[kids.length - 1] as { t: number; v: string } | undefined;
    const cur = k as { t: number; v: string };
    if (last !== undefined && last.t === 3 && cur.t === 3) kids[kids.length - 1] = { t: 3, v: last.v + cur.v };
    else kids.push(k);
  }
  return { ...o, kids };
}

/** the EntityReference children of the first reference to `name`, as shapes */
function entityKids(sh: unknown, name: string): unknown[] | null {
  const o = sh as { t: number; name?: string; kids?: unknown[] };
  if (o.t === 5 && o.name === name) return o.kids ?? [];
  for (const k of o.kids ?? []) {
    const f = entityKids(k, name);
    if (f !== null) return f;
  }
  return null;
}

/**
 * Well-formed cases where Xerces 1.4.4 and parseXml build different DOMs. Each entry was checked against
 * the original jar (oracle/xerces-probes/parse/titledom.js, 2026-11-30); the translation must give what the jar
 * gave, and must otherwise equal parseXml once adjacent Text nodes are joined.
 *
 * rt-entity-title: DOMParser.characters() appends to the last Text child only while the current node
 * is an Element; inside an EntityReference every chunk the reader delivers becomes its own Text node.
 * The jar gives &t; two children, " Lesson" and "\n   Two "; parseXml gives one, " Lesson\n   Two ".
 */
const DISAGREEMENTS: Record<string, { entity: string; jarTexts: string[] }> = {
  "rt-entity-title": { entity: "t", jarTexts: [" Lesson", "\n   Two "] },
};

/**
 * The text parseXml (the stand-in parser, the tree reference here) is given. It does not read <!ELEMENT>
 * declarations, so they are taken out first. In ADL's first parse (validation off) an <!ELEMENT> with
 * EMPTY or ANY content cannot change the tree: a default attribute needs an <!ATTLIST>, and whitespace
 * becomes ignorable only in element-only content (XMLValidator.processWhitespace, fInElementContent is set
 * for TYPE_CHILDREN alone). A content model in parentheses would be refused by the translation first.
 */
function referenceText(text: string): string {
  return text.replace(/<!ELEMENT\s[^>]*>\s*/g, "");
}

function firstDiff(a: string[], b: string[]): string {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) return `line ${i} (of ${b.length} expected, ${a.length} actual)\n  expected: ${JSON.stringify(b[i])}\n  actual:   ${JSON.stringify(a[i])}`;
  }
  return "";
}

const corpus = (await buildCorpus()).filter((c) => only === undefined || c.id === only);

interface Row { id: string; kind: "nwf" | "wf" | "hang" | "aborted"; ok: boolean; detail: string; disagreement?: string }
const rows: Row[] = [];

for (const c of corpus) {
  const g = byId.get(c.id)!;
  let bytes: Uint8Array | null = null;
  if (c.filesB64 && c.filesB64[c.manifest] !== undefined) bytes = Buffer.from(c.filesB64[c.manifest]!, "base64");
  else if (c.files[c.manifest] !== undefined) bytes = Buffer.from(c.files[c.manifest]!, "utf8");
  // manifest-missing and manifest-is-directory: ADLDOMParser parses an empty InputSource
  const text = c.id === "manifest-missing" || c.id === "manifest-is-directory" || bytes === null ? null : decodeCp1252(bytes);
  const wf = g.applet.some(([, m]) => m === "The manifest is well-formed");
  const expected = expectedMessages(g);

  test(c.id, () => {
    if (g.thr === "TIMEOUT") {
      let hung = false;
      try {
        parseLikeAdl(text);
      } catch (e) {
        if (e instanceof XercesHang) hung = true;
        else throw e;
      }
      rows.push({ id: c.id, kind: "hang", ok: hung, detail: hung ? "" : "did not raise XercesHang" });
      assert.ok(hung, "the original never finished this parse; the translation must raise XercesHang");
      return;
    }
    let r: XercesResult;
    try {
      r = parseLikeAdl(text);
    } catch (e) {
      const why = e instanceof XercesNotModeled ? "XercesNotModeled: " + e.message : String(e instanceof Error ? e.stack : e);
      rows.push({ id: c.id, kind: expected === null ? "aborted" : wf ? "wf" : "nwf", ok: false, detail: why });
      throw e;
    }
    const actual = actualMessages(r);
    if (expected === null) {
      // the original's log for this case is empty (it aborted after the parse); nothing to compare messages with
      let detail = actual.length === 0 ? "" : "messages: " + JSON.stringify(actual.slice(0, 3));
      if (detail === "") {
        const ref = parseXml(referenceText(text!));
        try {
          assert.deepEqual(r.root === null ? null : shape(r.root), shape(ref.root));
        } catch {
          detail = "DOM differs from parseXml";
        }
      }
      rows.push({ id: c.id, kind: "aborted", ok: detail === "", detail });
      assert.equal(detail, "");
      return;
    }
    const d = firstDiff(actual, expected);
    let detail = d === "" ? "" : "messages differ at " + d + (r.threwCause ? "\n  cause: " + r.threwCause : "");
    let disagreement: string | undefined;
    if (detail === "" && wf) {
      const ref = parseXml(referenceText(text!));
      const known = DISAGREEMENTS[c.id];
      try {
        const got = r.root === null ? null : shape(r.root);
        if (known === undefined) {
          assert.deepEqual(got, shape(ref.root));
        } else {
          // the jar's DOM: the entity reference holds exactly these Text nodes ...
          assert.deepEqual(entityKids(got, known.entity), known.jarTexts.map((v) => ({ t: 3, v })));
          // ... and everything else is parseXml's DOM
          assert.deepEqual(joinText(got), joinText(shape(ref.root)));
          disagreement = `&${known.entity}; holds ${known.jarTexts.length} Text nodes (jar and translation); parseXml joins them`;
        }
      } catch (e) {
        detail = "DOM differs from parseXml: " + String((e as Error).message).slice(0, 2000);
      }
    }
    rows.push({ id: c.id, kind: wf ? "wf" : "nwf", ok: detail === "", detail, disagreement });
    assert.equal(detail, "", detail);
  });
}

test("summary", () => {
  const count = (k: Row["kind"]) => {
    const all = rows.filter((r) => r.kind === k);
    return `${all.filter((r) => r.ok).length} of ${all.length}`;
  };
  console.log(`xerces: not-well-formed messages exact ${count("nwf")}; well-formed messages+DOM exact ${count("wf")}; hangs detected ${count("hang")}; aborted-later cases clean ${count("aborted")}`);
  for (const r of rows.filter((x) => x.disagreement !== undefined)) console.log(`DISAGREEMENT parseXml-vs-Xerces ${r.id}: ${r.disagreement}`);
  for (const r of rows.filter((x) => !x.ok)) console.log(`MISMATCH ${r.kind} ${r.id}: ${r.detail.split("\n").slice(0, 4).join(" | ")}`);
});

/**
 * The hang guards (NoProgressGuard in java.ts) must fire only when a loop stops making progress, never
 * because a valid document is large. Each guarded loop is driven hard with legitimate input: thousands
 * of elements (parseSome's dispatch loop), a long text node, and an internal subset with many
 * declarations and comments (scanDecls) whose entity values hold references (scanComplexEntityValue).
 */
test("the hang guards do not fire on large well-formed input", () => {
  const N = 5000;
  // each entity's value refers to the one before it, so &e49; expands fifty levels deep
  const decls = Array.from({ length: N }, (_, i) => `<!ENTITY e${i} "value ${i} &amp; &#65;${i === 0 ? "" : `&e${i - 1};`}">`).join("\n<!-- c -->\n");
  const items = Array.from({ length: N }, (_, i) => `<item identifier="I${i}"><title>T ${i} &e${i % 50};</title></item>`).join("\n");
  const long = "x".repeat(200000);
  const text = `<?xml version="1.0"?>\n<!DOCTYPE manifest [\n${decls}\n]>\n<manifest identifier="M" xmlns="urn:cp">\n<organizations><organization identifier="O"><title>${long}</title>\n${items}\n</organization></organizations>\n<resources/>\n</manifest>\n`;
  const r = parseLikeAdl(text);
  assert.deepEqual(r.errors, []);
  assert.equal(r.threw, null);
  const org = r.root!.children.find((c) => c.nodeType === 1)!.children.find((c) => c.nodeType === 1) as Element;
  assert.equal(org.children.filter((c) => c.nodeType === 1 && (c as Element).name === "item").length, N);
  const title = org.children.find((c) => c.nodeType === 1 && (c as Element).name === "title") as Element;
  assert.equal(title.children.map((c) => (c.nodeType === 3 ? c.value : "")).join("").length, long.length);
});
