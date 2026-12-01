/**
 * Content models, Grammar and SchemaGrammar (src/cp/xerces/common, src/cp/xerces/schema/SchemaGrammar.ts,
 * src/cp/xerces/XMLContentSpec.ts) against Xerces-J 1.4.4 as shipped in legacy/testsuite.jar.
 *
 * Every expected value below was recorded on 2026-11-30 by the jjs probe probe-grammar.js (with its case
 * table cases.js; oracle/xerces-probes/grammar), which drives the jar's own SchemaGrammar through reflection:
 * addContentSpecNode / expandContentModel build each content spec, XMLContentSpec.toString prints it,
 * addElementDecl declares an element over it, getElementContentModel builds the model, and
 * validateContent runs over each child sequence. The table here is the same table, and the build steps
 * are the same calls in the same order, so the string pool and grammar indices line up with the probe.
 *
 * Child sequence notation: space separated; "name" has uri "" (EMPTY_STRING), "name@uri" names its uri,
 * "#" is character data (localpart -1). validateContent returns -1 when the content is valid, else the
 * index of the first child in error (or the child count when the content ends too early).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QName } from "../src/cp/xerces/CharDataChunk.ts";
import { StringPool } from "../src/cp/xerces/StringPool.ts";
import { XMLContentSpec } from "../src/cp/xerces/XMLContentSpec.ts";
import { JavaThrowable } from "../src/cp/xerces/java.ts";
import { XMLAttributeDecl } from "../src/cp/xerces/common/XMLAttributeDecl.ts";
import { XMLElementDecl } from "../src/cp/xerces/common/XMLElementDecl.ts";
import type { XMLContentModel } from "../src/cp/xerces/common/XMLContentModel.ts";
import { SchemaGrammar } from "../src/cp/xerces/schema/SchemaGrammar.ts";
import { SubstitutionGroupComparator } from "../src/cp/xerces/schema/SubstitutionGroupComparator.ts";
import { GrammarResolverImpl } from "../src/cp/xerces/common/GrammarResolverImpl.ts";
import { DTDGrammar } from "../src/cp/xerces/DTDGrammar.ts";
import { SimpleContentModel } from "../src/cp/xerces/common/SimpleContentModel.ts";

type Node =
  | readonly ["leaf" | "leafn", string]
  | readonly ["empty"]
  | readonly ["pcdata"]
  | readonly ["any"]
  | readonly ["any", number]
  | readonly ["anyns" | "anyother", string]
  | readonly ["anyns" | "anyother", string, number]
  | readonly ["seq" | "choice" | "all", Node, Node]
  | readonly ["opt" | "star" | "plus", Node]
  | readonly ["occ", Node, number, number];

interface Model {
  id: string;
  type: number;
  spec: Node;
  kids: string[];
}

const SYMBOLS = ["a", "b", "c", "d", "x", "urn:x", "urn:y", "att1", "att2", "dflt"];
// cases.js, unchanged
const MODELS: Model[] = [
  { id: "M1 leaf", type: 4, spec: ["leaf", "a"], kids: ["", "a", "a a", "b", "a@urn:x"] },
  { id: "M2 a?", type: 4, spec: ["opt", ["leaf", "a"]], kids: ["", "a", "a a", "b"] },
  { id: "M3 a|b", type: 4, spec: ["choice", ["leaf", "a"], ["leaf", "b"]], kids: ["", "a", "b", "a b", "c"] },
  { id: "M4 a,b", type: 4, spec: ["seq", ["leaf", "a"], ["leaf", "b"]], kids: ["", "a", "a b", "b a", "a b c"] },
  { id: "M5 a+", type: 4, spec: ["plus", ["leaf", "a"]], kids: ["", "a", "a a a", "a b"] },
  {
    id: "M6 nested",
    type: 4,
    spec: ["seq", ["leaf", "a"], ["seq", ["star", ["choice", ["leaf", "b"], ["leaf", "c"]]], ["opt", ["leaf", "d"]]]],
    kids: ["", "a", "a d", "a b c b", "a b c d", "a d d", "b", "a c x"],
  },
  {
    id: "M7 same-type seq",
    type: 4,
    spec: ["seq", ["seq", ["leaf", "a"], ["leaf", "b"]], ["seq", ["leaf", "c"], ["leaf", "d"]]],
    kids: ["a b c d", "a b c", "a b d c", "", "a b c d a", "a@urn:x b c d"],
  },
  {
    id: "M8 occ{2,4}",
    type: 4,
    spec: ["seq", ["occ", ["leaf", "a"], 2, 4], ["leaf", "b"]],
    kids: ["a b", "a a b", "a a a b", "a a a a b", "a a a a a b", "a a"],
  },
  {
    id: "M9 occ{0,3},{3,unb}",
    type: 4,
    spec: ["seq", ["occ", ["leaf", "a"], 0, 3], ["occ", ["leaf", "b"], 3, -2]],
    kids: ["b b b", "a b b b", "a a a b b b b b", "a a a a b b b", "b b", "a b b b a"],
  },
  { id: "M10 any", type: 4, spec: ["seq", ["leaf", "a"], ["star", ["any"]]], kids: ["a", "a x", "a x@urn:x b@urn:y", "x", "a a a", ""] },
  {
    id: "M11 anyns/anyother",
    type: 4,
    spec: ["seq", ["anyns", "urn:x"], ["choice", ["anyother", "urn:x"], ["leaf", "c"]]],
    kids: ["x@urn:x c", "a@urn:x b@urn:y", "a@urn:x b@urn:x", "a c", "a@urn:x b", "c@urn:x"],
  },
  { id: "M12 lax any +", type: 4, spec: ["plus", ["seq", ["any", 22], ["leaf", "b"]]], kids: ["x b", "x b a b", "b", "x b x", ""] },
  { id: "M13 mixed a,b", type: 3, spec: ["seq", ["leaf", "a"], ["leaf", "b"]], kids: ["a b", "# a # b #", "#", "a # # c", ""] },
  { id: "M14 mixed empty", type: 3, spec: ["empty"], kids: ["", "#", "# #", "a"] },
  {
    id: "M15 (a,b)+ choice",
    type: 4,
    spec: ["plus", ["choice", ["seq", ["leaf", "a"], ["leaf", "b"]], ["seq", ["leaf", "a"], ["leaf", "c"]]]],
    kids: ["a b", "a c", "a b a c", "a", "a d"],
  },
];

// probe-grammar.js output, 2026-11-30: id | spec <index> count <nodes added> | toString | elem <index> | model class | results
const EXPECTED = `
M1 leaf | spec 0 count 1 | (a) | elem 0 | SimpleContentModel | 0,-1,1,0,0
M2 a? | spec 2 count 2 | (a)? | elem 1 | SimpleContentModel | -1,-1,1,0
M3 a|b | spec 5 count 3 | (a|b) | elem 2 | SimpleContentModel | 0,-1,-1,1,0
M4 a,b | spec 8 count 3 | (a,b) | elem 3 | SimpleContentModel | 0,1,-1,0,2
M5 a+ | spec 10 count 2 | (##any:uri=)+ | elem 4 | SimpleContentModel | 0,-1,-1,1
M6 nested | spec 19 count 9 | (a,((b|c)*,d?)) | elem 5 | DFAContentModel | 0,-1,-1,-1,-1,2,0,2
M7 same-type seq | spec 26 count 7 | (a,b,(c,d)) | elem 6 | DFAContentModel | -1,3,2,0,4,0
M8 occ{2,4} | spec 33 count 7 | (a,a,a?,a?,b) | elem 7 | DFAContentModel | 1,-1,-1,-1,4,2
M9 occ{0,3},{3,unb} | spec 42 count 9 | (a?,a?,a?,(b,(b,b+))) | elem 8 | DFAContentModel | -1,-1,-1,3,2,4
M10 any | spec 46 count 4 | (a,##any*) | elem 9 | DFAContentModel | -1,-1,-1,0,-1,0
M11 anyns/anyother | spec 51 count 5 | (namespace:uri=urn:x,(##other:uri=urn:x|c)) | elem 10 | DFAContentModel | -1,-1,1,0,-1,1
M12 lax any + | spec 55 count 4 | (##any,b)+ | elem 11 | DFAContentModel | -1,-1,1,3,0
M13 mixed a,b | spec 58 count 3 | (a,b) | elem 12 | DFAContentModel | -1,-1,1,3,0
M14 mixed empty | spec 59 count 1 | (null) | elem 13 | DFAContentModel | 0,1,2,0
M15 (a,b)+ choice | spec 67 count 8 | ((a,b)|(a,c))+ | elem 14 | DFAContentModel | -1,-1,-1,1,1
`
  .trim()
  .split("\n");

// cases.js STRINGS: toString only, built on a second grammar
const STRINGS: Node[] = [
  ["star", ["leaf", "a"]], ["star", ["leafn", "a"]], ["plus", ["leafn", "a"]], ["opt", ["leafn", "a"]],
  ["pcdata"], ["star", ["pcdata"]], ["plus", ["pcdata"]], ["star", ["any"]],
  ["any"], ["any", 38], ["anyother", "urn:x"], ["anyns", "urn:x"], ["anyns", "urn:y", 40],
  ["star", ["opt", ["leaf", "a"]]], ["opt", ["star", ["leaf", "a"]]], ["plus", ["plus", ["leaf", "a"]]],
  ["opt", ["any"]], ["opt", ["seq", ["leaf", "a"], ["leaf", "b"]]],
  ["all", ["leaf", "a"], ["leaf", "b"]], ["all", ["all", ["leaf", "a"], ["leaf", "b"]], ["opt", ["leaf", "c"]]],
  ["choice", ["leaf", "a"], ["choice", ["leaf", "b"], ["leaf", "c"]]],
  ["choice", ["choice", ["leaf", "a"], ["leaf", "b"]], ["leaf", "c"]],
  ["seq", ["star", ["leafn", "a"]], ["plus", ["pcdata"]]],
  ["seq", ["opt", ["choice", ["leaf", "a"], ["leaf", "b"]]], ["star", ["seq", ["leaf", "c"], ["any"]]]],
  ["choice", ["anyother", "urn:x"], ["anyns", "urn:y"]],
  ["seq", ["leaf", "a"], ["choice", ["pcdata"], ["star", ["plus", ["leaf", "b"]]]]],
];

function setup(): { sp: StringPool; sym: Map<string, number>; g: SchemaGrammar } {
  const sp = new StringPool();
  const sym = new Map<string, number>();
  for (const s of SYMBOLS) sym.set(s, sp.addSymbol(s));
  return { sp, sym, g: new SchemaGrammar() };
}

function idx(sym: Map<string, number>, s: string): number {
  const v = sym.get(s);
  if (v === undefined) throw new Error("no symbol " + s);
  return v;
}

function build(g: SchemaGrammar, sym: Map<string, number>, n: Node): number {
  const cs = (type: number, value: number, other: number): number => g.addContentSpecNode(type, value, other, false);
  switch (n[0]) {
    case "leaf":
      return cs(0, idx(sym, n[1]), 0);
    case "leafn":
      return cs(0, idx(sym, n[1]), -1);
    case "pcdata":
      return cs(0, -1, -1);
    case "empty":
      return cs(0, -1, 0);
    case "any":
      return cs(n.length > 1 ? n[1]! : 6, -1, 0);
    case "anyns":
      return cs(n.length > 2 ? n[2]! : 8, -1, idx(sym, n[1]));
    case "anyother":
      return cs(n.length > 2 ? n[2]! : 7, -1, idx(sym, n[1]));
    case "all": {
      const l = build(g, sym, n[1]);
      const r = build(g, sym, n[2]);
      return cs(9, l, r);
    }
    case "seq": {
      const l = build(g, sym, n[1]);
      const r = build(g, sym, n[2]);
      return cs(5, l, r);
    }
    case "choice": {
      const l = build(g, sym, n[1]);
      const r = build(g, sym, n[2]);
      return cs(4, l, r);
    }
    case "opt":
      return cs(1, build(g, sym, n[1]), -1);
    case "star":
      return cs(2, build(g, sym, n[1]), -1);
    case "plus":
      return cs(3, build(g, sym, n[1]), -1);
    case "occ":
      return g.expandContentModel(build(g, sym, n[1]), n[2], n[3]);
  }
}

function kids(sym: Map<string, number>, s: string): QName[] {
  const toks = s === "" ? [] : s.split(" ");
  return toks.map((tk) => {
    if (tk === "#") return new QName(-1, -1, -1, -1);
    const at = tk.indexOf("@");
    const name = at < 0 ? tk : tk.substring(0, at);
    const uri = at < 0 ? 0 : idx(sym, tk.substring(at + 1));
    return new QName(-1, idx(sym, name), idx(sym, name), uri);
  });
}

function javaClass(e: unknown): string {
  return e instanceof JavaThrowable ? e.javaClass : String(e);
}

/** Runs the whole table on one grammar, as the probe does, and returns one line per model. */
function runModels(): { lines: string[]; g: SchemaGrammar; sp: StringPool; sym: Map<string, number> } {
  const { sp, sym, g } = setup();
  const lines: string[] = [];
  MODELS.forEach((md, c) => {
    const before = g["fContentSpecCount"];
    const index = build(g, sym, md.spec);
    const after = g["fContentSpecCount"];
    const str = XMLContentSpec.toString_OOI(g, sp, index);
    const en = sp.addSymbol("elem" + c);
    const ei = g.addElementDecl(new QName(-1, en, en, 0), -1, c, md.type, index, -1, null);
    let line = md.id + " | spec " + index + " count " + (after - before) + " | " + str + " | elem " + ei;
    let model: XMLContentModel | null;
    try {
      model = g.getElementContentModel(ei, null);
      line += " | " + model!.constructor.name;
    } catch (e) {
      lines.push(line + " | build threw " + javaClass(e));
      return;
    }
    const res = md.kids.map((k) => {
      const arr = kids(sym, k);
      try {
        return String(model!.validateContent(arr, 0, arr.length));
      } catch (e) {
        return javaClass(e);
      }
    });
    lines.push(line + " | " + res.join(","));
  });
  return { lines, g, sp, sym };
}

test("string pool symbols get the probe's indices", () => {
  const { sym } = setup();
  // probe: symbols a=1 b=2 c=3 d=4 x=5 urn:x=6 urn:y=7 att1=8 att2=9 dflt=10
  assert.deepEqual(
    SYMBOLS.map((s) => s + "=" + sym.get(s)).join(" "),
    "a=1 b=2 c=3 d=4 x=5 urn:x=6 urn:y=7 att1=8 att2=9 dflt=10",
  );
});

const run = runModels();
for (let c = 0; c < MODELS.length; c++) {
  test("content model " + MODELS[c]!.id + ": spec index, expansion count, toString, model class, validateContent", () => {
    assert.equal(run.lines[c], EXPECTED[c]);
  });
}

test("validateContent from a non-zero offset (M4 a,b over 'x a b')", () => {
  const model = run.g.getElementContentModel(3, null)!;
  const arr = kids(run.sym, "x a b");
  // probe: offset -1 2
  assert.equal("offset " + model.validateContent(arr, 1, 2) + " " + model.validateContent(arr, 0, 3), "offset -1 2");
});

test("element and attribute declarations round-trip with scopes", () => {
  const { g, sym } = run;
  const a = idx(sym, "a");
  const ux = idx(sym, "urn:x");
  const qa = new QName(-1, a, a, 0);
  const qax = new QName(-1, a, a, ux);
  const e1 = g.addElementDecl(qa, -1, 7, 4, -1, -1, null);
  const e2 = g.addElementDecl(qa, 7, 8, 5, -1, -1, null);
  const e3 = g.addElementDecl(qax, 7, 9, 1, -1, -1, null);
  const e1b = g.addElementDecl(qa, -1, 99, 0, -1, -1, null);
  const out: string[] = [];
  out.push("decl " + e1 + " " + e2 + " " + e3 + " dup " + e1b + " count " + g["fElementDeclCount"]);
  out.push(
    "lookupQI " +
      [g.getElementDeclIndex_QI(qa, -1), g.getElementDeclIndex_QI(qa, 7), g.getElementDeclIndex_QI(qax, 7), g.getElementDeclIndex_QI(qax, -1), g.getElementDeclIndex_QI(qa, -2), g.getElementDeclIndex(qa, 3)].join(" "),
  );
  out.push("lookupII " + [g.getElementDeclIndex_II(a, -1), g.getElementDeclIndex_II(a, 7), g.getElementDeclIndex_II(-1, 7)].join(" "));
  out.push("lookupIII " + [g.getElementDeclIndex_III(ux, a, 7), g.getElementDeclIndex_III(0, a, 7), g.getElementDeclIndex_III(ux, a, -1)].join(" "));
  out.push("definedScope " + [g.getElementDefinedScope(e1), g.getElementDefinedScope(e2), g.getElementDefinedScope(e3), g.getElementDefinedScope(-2)].join(" "));
  const attempt = (label: string, f: () => unknown): void => {
    try {
      out.push(label + " " + String(f()));
    } catch (e) {
      out.push(label + " " + javaClass(e));
    }
  };
  attempt("definedScope(-1)", () => g.getElementDefinedScope(-1));
  attempt("complexTypeInfo(-1)", () => g.getElementComplexTypeInfo(-1));
  attempt("setDefinedScope(-1)", () => {
    g.setElementDefinedScope(-1, 3);
    return "ok";
  });
  const ed = new XMLElementDecl();
  const got = g.getElementDecl(e2, ed);
  out.push(
    "getElementDecl " + got + " name " + ed.name.localpart + "/" + ed.name.uri + " type " + ed.type + " cs " + ed.contentSpecIndex +
      " list " + ed.list + " | missing " + g.getElementDecl(999, ed) + " " + g.getElementDecl(-1, ed),
  );

  const att1 = idx(sym, "att1");
  const att2 = idx(sym, "att2");
  const q1 = new QName(-1, att1, att1, 0);
  const q2 = new QName(-1, att2, att2, ux);
  const q3 = new QName(-1, att1, att1, ux);
  g.addAttDef(e2, q1, 0, -1, 2, "dflt", null, false);
  g.addAttDef(e2, q2, 5, -1, 1, null, null, true);
  g.addAttDef(e3, q1, 3, -1, 4, "v", null, false);
  const first = g.getFirstAttributeDeclIndex(e2);
  const nxt = g.getNextAttributeDeclIndex(first);
  const nxt2 = g.getNextAttributeDeclIndex(nxt);
  out.push(
    "attrs e2 first " + first + " next " + nxt + " next " + nxt2 + " | e3 first " + g.getFirstAttributeDeclIndex(e3) +
      " | e1 first " + g.getFirstAttributeDeclIndex(e1),
  );
  out.push(
    "attIdx " +
      [g.getAttributeDeclIndex(e2, q1), g.getAttributeDeclIndex(e2, q2), g.getAttributeDeclIndex(e2, q3), g.getAttributeDeclIndex(e3, q1), g.getAttributeDeclIndex(-1, q1), g.getAttributeDeclIndex(e1, q1)].join(" "),
  );
  const ad = new XMLAttributeDecl();
  for (let x = 0; x < 3; x++) {
    const ok = g.getAttributeDecl(x, ad);
    out.push(
      "attr " + x + " " + ok + " name " + ad.name.localpart + "/" + ad.name.uri + " type " + ad.type + " list " + ad.list +
        " enum " + ad.enumeration + " defType " + ad.defaultType + " default " + ad.defaultValue,
    );
  }
  out.push("attr missing " + g.getAttributeDecl(3, ad) + " " + g.getAttributeDecl(-1, ad));

  // probe-grammar.js output, 2026-11-30
  assert.deepEqual(out, [
    "decl 15 16 17 dup 15 count 18",
    "lookupQI 15 16 17 -1 -1 -1",
    "lookupII 15 16 -1",
    "lookupIII 17 16 -1",
    "definedScope 7 8 9 -1",
    "definedScope(-1) ArrayIndexOutOfBoundsException",
    "complexTypeInfo(-1) ArrayIndexOutOfBoundsException",
    "setDefinedScope(-1) ArrayIndexOutOfBoundsException",
    "getElementDecl true name 1/0 type 5 cs -1 list false | missing false false",
    "attrs e2 first 0 next 1 next -1 | e3 first 2 | e1 first -1",
    "attIdx 0 1 -1 2 -1 -1",
    "attr 0 true name 8/0 type 0 list false enum -1 defType 2 default dflt",
    "attr 1 true name 9/6 type 5 list true enum -1 defType 1 default null",
    "attr 2 true name 8/0 type 3 list false enum -1 defType 4 default v",
    "attr missing false false",
  ]);
});

test("XMLContentSpec.toString over every top-level branch (leaf, #PCDATA, ?, *, +, wildcards, ALL, nesting)", () => {
  const { sp, sym, g } = setup();
  const out = STRINGS.map((n) => {
    const ix = build(g, sym, n);
    return ix + "=" + XMLContentSpec.toString_OOI(g, sp, ix);
  });
  // probe-grammar.js output, 2026-11-30 ("strings" line, split at " ; ")
  const expected =
    "1=(##any:uri=)* ; 3=(a)* ; 5=(a)+ ; 7=(a)? ; 8=(#PCDATA) ; 10=(#PCDATA)* ; 12=(#PCDATA)+ ; 14=##any* ; 15=##any ; 16=##any ; " +
    "17=##other:uri=urn:x ; 18=namespace:uri=urn:x ; 19=namespace:uri=urn:y ; 22=((a)?)* ; 25=((a)*)? ; 28=((a)+)+ ; 30=##any? ; " +
    "34=(a,b)? ; 37=all(a,b) ; 43=all(a,b,c?) ; 48=(a|(b|c)) ; 53=(a|b|c) ; 58=(a*,#PCDATA+) ; 67=((a|b)?,(c,##any)*) ; " +
    "70=(##other:uri=urn:x|namespace:uri=urn:y) ; 77=(a,(#PCDATA|(b)+*))";
  assert.deepEqual(out, expected.split(" ; "));
});

test("SubstitutionGroupComparator.isEquivalentTo", () => {
  const { sp, sym } = setup();
  const a = idx(sym, "a"), b = idx(sym, "b"), c = idx(sym, "c"), d = idx(sym, "d"), x = idx(sym, "x");
  const ux = idx(sym, "urn:x"), uy = idx(sym, "urn:y");
  const q = (l: number, u: number): QName => new QName(-1, l, l, u);
  const eq = (cmp: SubstitutionGroupComparator, p: QName, r: QName): string => {
    try {
      return String(cmp.isEquivalentTo(p, r));
    } catch (e) {
      return javaClass(e);
    }
  };
  const res = new GrammarResolverImpl();
  const sg = new SchemaGrammar();
  res.putGrammar("", sg);
  res.putGrammar("urn:x", new DTDGrammar(sp));
  const ea = sg.addElementDecl(q(a, 0), -1, 0, 4, -1, -1, null);
  const eb = sg.addElementDecl(q(b, 0), -1, 0, 4, -1, -1, null);
  const ec = sg.addElementDecl(q(c, 0), -1, 0, 4, -1, -1, null);
  const ed = sg.addElementDecl(q(d, 0), -1, 0, 4, -1, -1, null);
  sg.setElementDeclSubstitutionGroupAffFullName(ea, ",b"); // a in b's substitution group
  sg.setElementDeclSubstitutionGroupAffFullName(ec, ",b");
  sg.setElementDeclSubstitutionGroupAffFullName(ed, ",zz"); // d names an undeclared head
  const cmp = new SubstitutionGroupComparator(res, sp, null);
  const noRes = new SubstitutionGroupComparator(null, sp, null);
  const out = [
    "same " + eq(cmp, q(a, 0), q(a, 0)),
    "noResolver " + eq(noRes, q(a, 0), q(b, 0)),
    "noResolverSame " + eq(noRes, q(a, 0), q(a, 0)),
    "unregisteredUri " + eq(cmp, q(a, uy), q(b, 0)),
    "notSchemaGrammar " + eq(cmp, q(a, ux), q(b, 0)),
    "noGroup " + eq(cmp, q(b, 0), q(a, 0)),
    "undeclared " + eq(cmp, q(x, 0), q(a, 0)),
    "aInB " + eq(cmp, q(a, 0), q(b, 0)),
    "aNotInC " + eq(cmp, q(a, 0), q(c, 0)),
    "dUndeclaredHead " + eq(cmp, q(d, 0), q(b, 0)),
  ];
  sg.setElementDeclBlockSet(eb, 32);
  out.push("aInBlockedB " + eq(cmp, q(a, 0), q(b, 0)));
  sg.setElementDeclBlockSet(eb, 2);
  out.push("aInRestrictionBlockedB " + eq(cmp, q(a, 0), q(b, 0)));
  // probe-grammar.js output, 2026-11-30 ("equiv" line, split at " ; ")
  const expected =
    "same true ; noResolver SAXException ; noResolverSame true ; unregisteredUri false ; notSchemaGrammar NullPointerException ; " +
    "noGroup false ; undeclared false ; aInB true ; aNotInC false ; dUndeclaredHead false ; aInBlockedB false ; aInRestrictionBlockedB true";
  assert.deepEqual(out, expected.split(" ; "));
});

test("SimpleContentModel.validateContentSpecial with a SubstitutionGroupComparator (a in b's group)", () => {
  const { sp, sym } = setup();
  const a = idx(sym, "a"), b = idx(sym, "b"), c = idx(sym, "c"), d = idx(sym, "d");
  const q = (l: number, u: number): QName => new QName(-1, l, l, u);
  const res = new GrammarResolverImpl();
  const sg = new SchemaGrammar();
  res.putGrammar("", sg);
  res.putGrammar("urn:x", new DTDGrammar(sp));
  const ea = sg.addElementDecl(q(a, 0), -1, 0, 4, -1, -1, null);
  sg.addElementDecl(q(b, 0), -1, 0, 4, -1, -1, null);
  sg.addElementDecl(q(c, 0), -1, 0, 4, -1, -1, null);
  sg.addElementDecl(q(d, 0), -1, 0, 4, -1, -1, null);
  sg.setElementDeclSubstitutionGroupAffFullName(ea, ",b");
  const cmp = new SubstitutionGroupComparator(res, sp, null);
  const OPS: [string, number, string[]][] = [
    ["leaf", 0, ["", "b", "a", "c", "b b", "a c", "a@urn:y", "a@urn:x"]],
    ["opt", 1, ["", "b", "a", "c", "a a"]],
    ["star", 2, ["", "a b a", "a c", "c", "b a@urn:y"]],
    ["plus", 3, ["", "a", "b a c", "c"]],
    ["choice", 4, ["", "a", "d", "c", "a d"]],
    ["seq", 5, ["a d", "b d", "d a", "a c", "c d", "a", "a d d"]],
    ["any", 6, ["a"]],
  ];
  const out = OPS.map(([name, op, lists]) => {
    const mdl = new SimpleContentModel(q(b, 0), q(d, 0), op, false);
    mdl.setSubstitutionGroupComparator(cmp);
    const r = lists.map((s) => {
      const arr = kids(sym, s);
      try {
        return String(mdl.validateContentSpecial(arr, 0, arr.length));
      } catch (e) {
        return javaClass(e);
      }
    });
    return "special " + name + " " + r.join(",");
  });
  const leaf = new SimpleContentModel(q(b, 0), null, 0, false);
  leaf.setSubstitutionGroupComparator(cmp);
  const arr2 = kids(sym, "c a");
  out.push("special offset " + leaf.validateContentSpecial(arr2, 1, 1) + " " + leaf.validateContentSpecial(arr2, 0, 1));
  // probe-grammar.js output, 2026-12-01 (the "special" lines)
  assert.deepEqual(out, [
    "special leaf 0,-1,-1,0,1,1,0,NullPointerException",
    "special opt -1,-1,-1,0,1",
    "special star -1,-1,1,0,1",
    "special plus 0,-1,2,0",
    "special choice 0,-1,-1,0,1",
    "special seq -1,-1,0,1,0,1,2",
    "special any CMException",
    "special offset -1 0",
  ]);
});
