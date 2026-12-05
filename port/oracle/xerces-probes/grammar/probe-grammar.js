// jjs probe: SchemaGrammar, XMLContentSpec.toString, Simple/DFA content models, decl round trips
// against legacy/testsuite.jar (agent-grammar, 2026-11-30).
load(__DIR__ + "cases.js");

var I = Java.type("java.lang.Integer");
var B = Java.type("java.lang.Boolean");
var IT = I.TYPE;
var ZT = B.TYPE;
var SP = Java.type("org.apache.xerces.utils.StringPool");
var QN = Java.type("org.apache.xerces.utils.QName");
var SG = Java.type("org.apache.xerces.validators.schema.SchemaGrammar");
var CS = Java.type("org.apache.xerces.framework.XMLContentSpec");
var AD = Java.type("org.apache.xerces.validators.common.XMLAttributeDecl");
var ED = Java.type("org.apache.xerces.validators.common.XMLElementDecl");
var DV = Java.type("org.apache.xerces.validators.datatype.DatatypeValidator");
var QNArr = Java.type("org.apache.xerces.utils.QName[]");
var Cls = Java.type("java.lang.Class");
var GrammarCls = Cls.forName("org.apache.xerces.validators.common.Grammar");
var SGCls = SG.class;
var QNCls = QN.class;
var DVCls = DV.class;
var StrCls = Java.type("java.lang.String").class;

function m(cls, name) {
  var types = Array.prototype.slice.call(arguments, 2);
  var mm = cls.getDeclaredMethod(name, Java.to(types, "java.lang.Class[]"));
  mm.setAccessible(true);
  return mm;
}
function f(cls, name) { var ff = cls.getDeclaredField(name); ff.setAccessible(true); return ff; }
function inv(mm, obj) {
  var args = Array.prototype.slice.call(arguments, 2);
  return mm.invoke(obj, Java.to(args, "java.lang.Object[]"));
}
function i(n) { return I.valueOf(n); }
function exc(e) {
  var t = e;
  if (t.getCause && t.getCause() !== null && String(t.getClass().getSimpleName()) === "InvocationTargetException") t = t.getCause();
  return t.getClass ? String(t.getClass().getSimpleName()) : String(e);
}

var mAddCS = m(SGCls, "addContentSpecNode", IT, IT, IT, ZT);
var mExpand = m(SGCls, "expandContentModel", IT, IT, IT);
var mAddElem = m(SGCls, "addElementDecl", QNCls, IT, IT, IT, IT, IT, DVCls);
var mAddAtt = m(SGCls, "addAttDef", IT, QNCls, IT, IT, IT, StrCls, DVCls, ZT);
var mAttIdx = m(SGCls, "getAttributeDeclIndex", IT, QNCls);
var mDefScope = m(SGCls, "setElementDefinedScope", IT, IT);
var mGetII = m(GrammarCls, "getElementDeclIndex", IT, IT);
var mGetIII = m(GrammarCls, "getElementDeclIndex", IT, IT, IT);
var fCSCount = f(GrammarCls, "fContentSpecCount");
var fEDCount = f(GrammarCls, "fElementDeclCount");

var sp = new SP();
var sym = {};
for (var k = 0; k < SYMBOLS.length; k++) { sym[SYMBOLS[k]] = sp.addSymbol(SYMBOLS[k]); }
print("symbols " + SYMBOLS.map(function (s) { return s + "=" + sym[s]; }).join(" "));

var g = new SG();

function cs(type, value, other) { return inv(mAddCS, g, i(type), i(value), i(other), B.FALSE); }
function build(n) {
  switch (n[0]) {
    case "leafn": return cs(0, sym[n[1]], -1);
    case "pcdata": return cs(0, -1, -1);
    case "all": { var l3 = build(n[1]); var r3 = build(n[2]); return cs(9, l3, r3); }
    case "leaf": return cs(0, sym[n[1]], n.length > 2 ? sym[n[2]] : 0);
    case "empty": return cs(0, -1, 0);
    case "any": return cs(n.length > 1 ? n[1] : 6, -1, 0);
    case "anyns": return cs(n.length > 2 ? n[2] : 8, -1, sym[n[1]]);
    case "anyother": return cs(n.length > 2 ? n[2] : 7, -1, sym[n[1]]);
    case "seq": { var l = build(n[1]); var r = build(n[2]); return cs(5, l, r); }
    case "choice": { var l2 = build(n[1]); var r2 = build(n[2]); return cs(4, l2, r2); }
    case "opt": return cs(1, build(n[1]), -1);
    case "star": return cs(2, build(n[1]), -1);
    case "plus": return cs(3, build(n[1]), -1);
    case "occ": return inv(mExpand, g, i(build(n[1])), i(n[2]), i(n[3]));
  }
  throw "bad node " + n[0];
}
function kids(s) {
  var toks = s === "" ? [] : s.split(" ");
  var arr = new QNArr(toks.length);
  for (var t = 0; t < toks.length; t++) {
    var tk = toks[t];
    if (tk === "#") { arr[t] = new QN(-1, -1, -1, -1); continue; }
    var at = tk.indexOf("@");
    var name = at < 0 ? tk : tk.substring(0, at);
    var uri = at < 0 ? 0 : sym[tk.substring(at + 1)];
    arr[t] = new QN(-1, sym[name], sym[name], uri);
  }
  return arr;
}

for (var c = 0; c < MODELS.length; c++) {
  var md = MODELS[c];
  var before = fCSCount.getInt(g);
  var idx = build(md.spec);
  var after = fCSCount.getInt(g);
  var str = CS.toString(g, sp, idx);
  var en = sp.addSymbol("elem" + c);
  var ei = inv(mAddElem, g, new QN(-1, en, en, 0), i(-1), i(c), i(md.type), i(idx), i(-1), null);
  var line = md.id + " | spec " + idx + " count " + (after - before) + " | " + str + " | elem " + ei;
  var model;
  try {
    model = g.getElementContentModel(ei, null);
    line += " | " + model.getClass().getSimpleName();
  } catch (e) { print(line + " | build threw " + exc(e)); continue; }
  var res = [];
  for (var q = 0; q < md.kids.length; q++) {
    var arr = kids(md.kids[q]);
    try { res.push(String(model.validateContent(arr, 0, arr.length))); }
    catch (e2) { res.push(exc(e2)); }
  }
  print(line + " | " + res.join(","));
}

// offset != 0: M4 (a,b) model over "x a b" from offset 1
(function () {
  var mdl = g.getElementContentModel(3, null);
  var arr = kids("x a b");
  print("offset " + mdl.validateContent(arr, 1, 2) + " " + mdl.validateContent(arr, 0, 3));
})();

// Declaration round trips with scopes.
(function () {
  var a = sym["a"], ux = sym["urn:x"];
  var qa = new QN(-1, a, a, 0);
  var qax = new QN(-1, a, a, ux);
  var e1 = inv(mAddElem, g, qa, i(-1), i(7), i(4), i(-1), i(-1), null);
  var e2 = inv(mAddElem, g, qa, i(7), i(8), i(5), i(-1), i(-1), null);
  var e3 = inv(mAddElem, g, qax, i(7), i(9), i(1), i(-1), i(-1), null);
  var e1b = inv(mAddElem, g, qa, i(-1), i(99), i(0), i(-1), i(-1), null);
  print("decl " + e1 + " " + e2 + " " + e3 + " dup " + e1b + " count " + fEDCount.getInt(g));
  print("lookupQI " + g.getElementDeclIndex(qa, -1) + " " + g.getElementDeclIndex(qa, 7) + " " + g.getElementDeclIndex(qax, 7) +
    " " + g.getElementDeclIndex(qax, -1) + " " + g.getElementDeclIndex(qa, -2) + " " + g.getElementDeclIndex(qa, 3));
  print("lookupII " + inv(mGetII, g, i(a), i(-1)) + " " + inv(mGetII, g, i(a), i(7)) + " " + inv(mGetII, g, i(-1), i(7)));
  print("lookupIII " + inv(mGetIII, g, i(ux), i(a), i(7)) + " " + inv(mGetIII, g, i(0), i(a), i(7)) + " " + inv(mGetIII, g, i(ux), i(a), i(-1)));
  print("definedScope " + g.getElementDefinedScope(e1) + " " + g.getElementDefinedScope(e2) + " " + g.getElementDefinedScope(e3) +
    " " + g.getElementDefinedScope(-2));
  try { print("definedScope(-1) " + g.getElementDefinedScope(-1)); } catch (e) { print("definedScope(-1) " + exc(e)); }
  try { print("complexTypeInfo(-1) " + g.getElementComplexTypeInfo(-1)); } catch (e) { print("complexTypeInfo(-1) " + exc(e)); }
  try { inv(mDefScope, g, i(-1), i(3)); print("setDefinedScope(-1) ok"); } catch (e) { print("setDefinedScope(-1) " + exc(e)); }
  var ed = new ED();
  print("getElementDecl " + g.getElementDecl(e2, ed) + " name " + ed.name.localpart + "/" + ed.name.uri + " type " + ed.type +
    " cs " + ed.contentSpecIndex + " list " + ed.list + " | missing " + g.getElementDecl(999, ed) + " " + g.getElementDecl(-1, ed));

  var att1 = sym["att1"], att2 = sym["att2"];
  var q1 = new QN(-1, att1, att1, 0), q2 = new QN(-1, att2, att2, ux), q3 = new QN(-1, att1, att1, ux);
  inv(mAddAtt, g, i(e2), q1, i(0), i(-1), i(2), "dflt", null, B.FALSE);
  inv(mAddAtt, g, i(e2), q2, i(5), i(-1), i(1), null, null, B.TRUE);
  inv(mAddAtt, g, i(e3), q1, i(3), i(-1), i(4), "v", null, B.FALSE);
  var first = g.getFirstAttributeDeclIndex(e2);
  var nxt = g.getNextAttributeDeclIndex(first);
  var nxt2 = g.getNextAttributeDeclIndex(nxt);
  print("attrs e2 first " + first + " next " + nxt + " next " + nxt2 + " | e3 first " + g.getFirstAttributeDeclIndex(e3) +
    " | e1 first " + g.getFirstAttributeDeclIndex(e1));
  print("attIdx " + inv(mAttIdx, g, i(e2), q1) + " " + inv(mAttIdx, g, i(e2), q2) + " " + inv(mAttIdx, g, i(e2), q3) +
    " " + inv(mAttIdx, g, i(e3), q1) + " " + inv(mAttIdx, g, i(-1), q1) + " " + inv(mAttIdx, g, i(e1), q1));
  var adecl = new AD();
  for (var x = 0; x < 3; x++) {
    var ok = g.getAttributeDecl(x, adecl);
    print("attr " + x + " " + ok + " name " + adecl.name.localpart + "/" + adecl.name.uri + " type " + adecl.type + " list " + adecl.list +
      " enum " + adecl.enumeration + " defType " + adecl.defaultType + " default " + adecl.defaultValue);
  }
  print("attr missing " + g.getAttributeDecl(3, adecl) + " " + g.getAttributeDecl(-1, adecl));
})();

// toString-only rows, on a second grammar (the first grammar's indices stay as above).
(function () {
  var g1 = g;
  g = new SG();
  var out = [];
  for (var r = 0; r < STRINGS.length; r++) {
    var ix = build(STRINGS[r]);
    out.push(ix + "=" + CS.toString(g, sp, ix));
  }
  print("strings " + out.join(" ; "));
  g = g1;
})();

// SubstitutionGroupComparator.isEquivalentTo
(function () {
  var GRI = Java.type("org.apache.xerces.validators.common.GrammarResolverImpl");
  var SGC = Java.type("org.apache.xerces.validators.schema.SubstitutionGroupComparator");
  var DTDG = Java.type("org.apache.xerces.validators.dtd.DTDGrammar");
  var mSubAff = m(SGCls, "setElementDeclSubstitutionGroupAffFullName", IT, StrCls);
  var mBlock = m(SGCls, "setElementDeclBlockSet", IT, IT);
  var a = sym["a"], b = sym["b"], c = sym["c"], d = sym["d"], ux = sym["urn:x"], uy = sym["urn:y"];
  function q(l, u) { return new QN(-1, l, l, u); }
  function eq(cmp, x, y) {
    try { return String(cmp.isEquivalentTo(x, y)); } catch (e) { return exc(e); }
  }
  var res = new GRI();
  var sg = new SG();
  res.putGrammar("", sg);
  res.putGrammar("urn:x", new DTDG(sp));
  var ea = inv(mAddElem, sg, q(a, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  var eb = inv(mAddElem, sg, q(b, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  var ec = inv(mAddElem, sg, q(c, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  var ed = inv(mAddElem, sg, q(d, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  inv(mSubAff, sg, i(ea), ",b");   // a in b's substitution group
  inv(mSubAff, sg, i(ec), ",b");   // c in b's substitution group, b blocks substitution
  inv(mSubAff, sg, i(ed), ",zz");  // d names an undeclared head
  var cmp = new SGC(res, sp, null);
  var noRes = new SGC(null, sp, null);
  var out = [
    "same " + eq(cmp, q(a, 0), q(a, 0)),
    "noResolver " + eq(noRes, q(a, 0), q(b, 0)),
    "noResolverSame " + eq(noRes, q(a, 0), q(a, 0)),
    "unregisteredUri " + eq(cmp, q(a, uy), q(b, 0)),
    "notSchemaGrammar " + eq(cmp, q(a, ux), q(b, 0)),
    "noGroup " + eq(cmp, q(b, 0), q(a, 0)),
    "undeclared " + eq(cmp, q(x0(), 0), q(a, 0)),
    "aInB " + eq(cmp, q(a, 0), q(b, 0)),
    "aNotInC " + eq(cmp, q(a, 0), q(c, 0)),
    "dUndeclaredHead " + eq(cmp, q(d, 0), q(b, 0))
  ];
  inv(mBlock, sg, i(eb), i(32));
  out.push("aInBlockedB " + eq(cmp, q(a, 0), q(b, 0)));
  inv(mBlock, sg, i(eb), i(2));
  out.push("aInRestrictionBlockedB " + eq(cmp, q(a, 0), q(b, 0)));
  print("equiv " + out.join(" ; "));
  function x0() { return sym["x"]; }
})();

// SimpleContentModel.validateContentSpecial with a SubstitutionGroupComparator (added 2026-12-01):
// a is in b's substitution group; c and d are in none. One line per operation; the child lists use the
// kids() notation, "a@urn:x" names a uri whose grammar is a DTDGrammar (isEquivalentTo reports through a
// null error reporter), "a@urn:y" a uri with no grammar.
(function () {
  var GRI = Java.type("org.apache.xerces.validators.common.GrammarResolverImpl");
  var SGC = Java.type("org.apache.xerces.validators.schema.SubstitutionGroupComparator");
  var DTDG = Java.type("org.apache.xerces.validators.dtd.DTDGrammar");
  var SCM = Java.type("org.apache.xerces.validators.common.SimpleContentModel");
  var mSubAff = m(SGCls, "setElementDeclSubstitutionGroupAffFullName", IT, StrCls);
  var a = sym["a"], b = sym["b"], c = sym["c"], d = sym["d"];
  function q(l, u) { return new QN(-1, l, l, u); }
  var res = new GRI();
  var sg = new SG();
  res.putGrammar("", sg);
  res.putGrammar("urn:x", new DTDG(sp));
  var ea = inv(mAddElem, sg, q(a, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  inv(mAddElem, sg, q(b, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  inv(mAddElem, sg, q(c, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  inv(mAddElem, sg, q(d, 0), i(-1), i(0), i(4), i(-1), i(-1), null);
  inv(mSubAff, sg, i(ea), ",b");
  var cmp = new SGC(res, sp, null);
  var OPS = [
    ["leaf", 0, ["", "b", "a", "c", "b b", "a c", "a@urn:y", "a@urn:x"]],
    ["opt", 1, ["", "b", "a", "c", "a a"]],
    ["star", 2, ["", "a b a", "a c", "c", "b a@urn:y"]],
    ["plus", 3, ["", "a", "b a c", "c"]],
    ["choice", 4, ["", "a", "d", "c", "a d"]],
    ["seq", 5, ["a d", "b d", "d a", "a c", "c d", "a", "a d d"]],
    ["any", 6, ["a"]]
  ];
  for (var o = 0; o < OPS.length; o++) {
    var mdl = new SCM(q(b, 0), q(d, 0), OPS[o][1], false);
    mdl.setSubstitutionGroupComparator(cmp);
    var r = [];
    for (var k2 = 0; k2 < OPS[o][2].length; k2++) {
      var arr = kids(OPS[o][2][k2]);
      try { r.push(String(mdl.validateContentSpecial(arr, 0, arr.length))); }
      catch (e) { r.push(exc(e)); }
    }
    print("special " + OPS[o][0] + " " + r.join(","));
  }
  var leaf = new SCM(q(b, 0), null, 0, false);
  leaf.setSubstitutionGroupComparator(cmp);
  var arr2 = kids("c a");
  print("special offset " + leaf.validateContentSpecial(arr2, 1, 1) + " " + leaf.validateContentSpecial(arr2, 0, 1));
})();
