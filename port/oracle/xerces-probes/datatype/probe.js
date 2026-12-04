// jjs probe for Xerces 1.4.4 datatype validators and utils.URI (agent-datatype, 2026-11-30)
var F = Java.type("org.apache.xerces.validators.datatype.DatatypeValidatorFactoryImpl");
var H = Java.type("java.util.Hashtable");
var V = Java.type("java.util.Vector");
var U = Java.type("org.apache.xerces.utils.URI");
var SMD = Java.type("org.apache.xerces.validators.datatype.StateMessageDatatype");
var Short = Java.type("java.lang.Short");
// A real parse has initialized the char flags (the readers do) before any datatype sees a name; the
// standalone probe must do the same, or validName on a char above 0x7A throws NullPointerException.
Java.type("org.apache.xerces.utils.XMLCharacterProperties").initCharFlags();

function j(s) { return s === null ? "null" : JSON.stringify(String(s)); }
function out(label, v) { print(label + " => " + v); }
function val(v, label, s, state) {
  try { v.validate(s, state === undefined ? null : state); out(label + " " + j(s), "ok"); }
  catch (e) {
    var m = e.getMessage ? e.getMessage() : String(e);
    var cls = e.getClass ? e.getClass().getSimpleName() : "?";
    var extra = "";
    if (e.getMajorCode) extra = " major=" + e.getMajorCode() + " minor=" + e.getMinorCode();
    out(label + " " + j(s), cls + ": " + j(m) + extra);
  }
}
function mk(f, name, baseName, facets, list) {
  try {
    var h = new H();
    for (var k in facets) {
      var fv = facets[k];
      if (Array.isArray(fv)) { var vv = new V(); for (var i = 0; i < fv.length; i++) vv.addElement(fv[i]); h.put(k, vv); }
      else if (typeof fv === "number") h.put(k, new Short(fv));
      else h.put(k, fv);
    }
    var dv = f.createDatatypeValidator(name, f.getDatatypeValidator(baseName), h, list);
    out("create " + name, dv === null ? "null" : dv.getClass().getSimpleName());
    return dv;
  } catch (e) {
    out("create " + name, e.getClass().getSimpleName() + ": " + j(e.getMessage()));
    return null;
  }
}

var NAMES = ["ITEM2", "2ITEM", "ITEM 2", "I:TEM2", "\u00C9TAPE2", "", "1 2", "_x", "a:", ":a", "a-b.c", "-ab"];

// DTD-only registry
var fd = new F();
fd.initializeDTDRegistry();
["ID", "IDREF", "NMTOKEN", "string", "ENTITY", "NOTATION", "NCName", "boolean"].forEach(function (t) {
  var v = fd.getDatatypeValidator(t);
  out("dtd get " + t, v === null ? "null" : v.getClass().getSimpleName() + " ws=" + v.getWSFacet());
});
NAMES.forEach(function (n) { val(fd.getDatatypeValidator("ID"), "dtd ID", n); });
NAMES.forEach(function (n) { val(fd.getDatatypeValidator("IDREF"), "dtd IDREF", n); });
NAMES.forEach(function (n) { val(fd.getDatatypeValidator("NMTOKEN"), "dtd NMTOKEN", n); });

// full schema registry
var f = new F();
f.expandRegistryToFullSchemaSet();
["anySimpleType", "boolean", "float", "double", "decimal", "hexBinary", "base64Binary", "anyURI", "QName", "duration", "gDay", "time", "dateTime", "date",
 "gMonthDay", "gYearMonth", "gYear", "gMonth", "string", "ID", "IDREF", "ENTITY", "NOTATION", "IDREFS", "ENTITIES", "NMTOKEN", "NMTOKENS",
 "normalizedString", "token", "language", "Name", "NCName", "integer", "nonPositiveInteger", "negativeInteger", "long", "int", "short", "byte",
 "nonNegativeInteger", "unsignedLong", "unsignedInt", "unsignedShort", "unsignedByte", "positiveInteger", "nosuch"].forEach(function (t) {
  var v = f.getDatatypeValidator(t);
  out("get " + t, v === null ? "null" : v.getClass().getSimpleName() + " ws=" + v.getWSFacet());
});

["true", "false", "1", "0", "TRUE", "yes", "", " true"].forEach(function (s) { val(f.getDatatypeValidator("boolean"), "boolean", s); });
["ID", "IDREF", "NCName", "NMTOKEN", "QName", "Name", "ENTITY", "string", "token"].forEach(function (t) {
  NAMES.forEach(function (n) { val(f.getDatatypeValidator(t), t, n); });
});

// ID uniqueness, state is a Hashtable as XMLValidator passes fIdDefs
var ids = new H();
val(f.getDatatypeValidator("ID"), "ID-state", "ITEM1", ids);
val(f.getDatatypeValidator("ID"), "ID-state", "ITEM2", ids);
val(f.getDatatypeValidator("ID"), "ID-state", "ITEM1", ids);
val(f.getDatatypeValidator("ID"), "ID-state", "2BAD", ids);
out("ids size", ids.size());

// IDREF with StateMessageDatatype
var refs = new H();
var validateRef = new SMD({ getDatatypeObject: function () { return refs; }, setDatatypeObject: function (d) {}, getDatatypeState: function () { return 0; } });
var idsArr = Java.to([ids, refs], "java.lang.Object[]");
var checkRef = new SMD({ getDatatypeObject: function () { return idsArr; }, setDatatypeObject: function (d) {}, getDatatypeState: function () { return 1; } });
var idref = f.getDatatypeValidator("IDREF");
["ITEM1", "RES-1", "zeta", "alpha", "ITEM2", "m9", "RES-1", "b"].forEach(function (s) { val(idref, "IDREF-state", s, validateRef); });
val(idref, "IDREF-state", "2BAD", validateRef);
var ks = []; for (var en = refs.keys(); en.hasMoreElements();) ks.push(en.nextElement());
out("refs keys", ks.join(","));
val(idref, "IDREF-check", null, checkRef);
ids.put("RES-1", "x"); ids.put("zeta", "x");
val(idref, "IDREF-check2", null, checkRef);
ids.put("alpha", "x"); ids.put("m9", "x"); ids.put("b", "x");
val(idref, "IDREF-check3", null, checkRef);

// anyURI
["100%.htm", "bad%zz.htm", "shared\\api.js", "C:\\Windows\\win.ini", "http://[::1/x", "caf\u00E9.htm", "file:///C:/sco.htm", "jar:file:/x.jar!/a",
 "a b.htm", "#frag", "?q", "../up.htm", "", " ", "http://host:80/x", "http://host:8a/x", "http://user@host/x", "http://us er@host/x", "http://-bad/x",
 "http://1.2.3/x", "http://1.2.3.4/x", "mailto:x@y", "x:y", "%41.htm", "a%4", "a?b%zz", "a#b%zz", "a#b#c", "a?b?c", "http://", "http:///x", "http:",
 "a{b}.htm", "a|b", "a^b", "a`b", "a\"b", "a<b", "1abc:foo", "a+b:c", "HTTP://X.ORG/Y"].forEach(function (s) {
  val(f.getDatatypeValidator("anyURI"), "anyURI", s);
});

// string facets
var s5 = mk(f, "s5", "string", { maxLength: "5" }, false);
val(s5, "s5", "abcdef"); val(s5, "s5", "abcde");
var se = mk(f, "senum", "string", { enumeration: ["asset", "sco"] }, false);
val(se, "senum", "SCO"); val(se, "senum", "sco");
var sl = mk(f, "slen", "string", { length: "3" }, false);
val(sl, "slen", "ab"); val(sl, "slen", "abc");
var smin = mk(f, "smin", "string", { minLength: "2" }, false);
val(smin, "smin", "a");
mk(f, "sbad1", "string", { maxLength: "abc" }, false);
mk(f, "sbad2", "string", { maxLength: "-1" }, false);
mk(f, "sbad3", "string", { foo: "x" }, false);
mk(f, "sbad4", "string", { whiteSpace: "nope" }, false);
mk(f, "sbad5", "string", { length: "2", maxLength: "3" }, false);
mk(f, "sbad6", "string", { minLength: "4", maxLength: "3" }, false);
mk(f, "sbad7", "s5", { maxLength: "6" }, false);
mk(f, "sbad8", "token", { whiteSpace: "preserve" }, false);
mk(f, "sbad9", "NCName", { enumeration: ["ok", "2bad"] }, false);
var s5d = mk(f, "s5d", "s5", { minLength: "2" }, false);
val(s5d, "s5d", "a"); val(s5d, "s5d", "abcdef"); val(s5d, "s5d", "abc");
var tokd = mk(f, "tokd", "NCName", { maxLength: "3" }, false);
val(tokd, "tokd", "abcd"); val(tokd, "tokd", "2a"); val(tokd, "tokd", "ab");
mk(f, "uribad", "anyURI", { whiteSpace: "collapse" }, false);
mk(f, "uribad2", "anyURI", { foo: "x" }, false);
var urid = mk(f, "urid", "anyURI", { maxLength: "4" }, false);
val(urid, "urid", "a.htm"); val(urid, "urid", "%zz");
var qd = mk(f, "qd", "QName", { maxLength: "4" }, false);
val(qd, "qd", "a:bcd"); val(qd, "qd", "a:b");
mk(f, "bbad", "boolean", { length: "1" }, false);
mk(f, "intws", "integer", { whiteSpace: "preserve" }, false);
mk(f, "intws2", "integer", { whiteSpace: "collapse" }, false);
mk(f, "fixedS", "string", { maxLength: "5", fixed: 4 }, false);
mk(f, "fixedS2", "fixedS", { maxLength: "4" }, false);
mk(f, "sfx", "s5", { maxLength: "5" }, false);
var idd = mk(f, "idd", "ID", { maxLength: "3" }, false);
val(idd, "idd", "abcd"); val(idd, "idd", "2a"); val(idd, "idd", "ab");

// decimal family
["1", "1.0", "-1", "+5", "+-5", "abc", "", "1e3", "1E-2", ".5", "5.", "-0", "00012", "1,5", " 1"].forEach(function (s) {
  val(f.getDatatypeValidator("decimal"), "decimal", s);
  val(f.getDatatypeValidator("integer"), "integer", s);
  val(f.getDatatypeValidator("nonNegativeInteger"), "nonNegativeInteger", s);
  val(f.getDatatypeValidator("positiveInteger"), "positiveInteger", s);
});
var dtd = mk(f, "dtd3", "decimal", { totalDigits: "3" }, false);
["123", "1234", "12.3", "1.234", "-123", "-1234", "0.001", "1E+3"].forEach(function (s) { val(dtd, "dtd3", s); });
var dfd = mk(f, "dfd2", "decimal", { fractionDigits: "2", totalDigits: "4" }, false);
["1.23", "1.234", "12.34", "123.45"].forEach(function (s) { val(dfd, "dfd2", s); });
mk(f, "dbad1", "decimal", { totalDigits: "0" }, false);
mk(f, "dbad2", "decimal", { totalDigits: "x" }, false);
mk(f, "dbad3", "decimal", { length: "1" }, false);
mk(f, "dbad4", "decimal", { minInclusive: "x" }, false);
mk(f, "dbad5", "decimal", { fractionDigits: "3", totalDigits: "2" }, false);
mk(f, "dbad6", "decimal", { minInclusive: "5", maxInclusive: "1" }, false);
mk(f, "dbad7", "nonNegativeInteger", { minInclusive: "-5" }, false);
mk(f, "dbad8", "integer", { fractionDigits: "-1" }, false);
var dmin = mk(f, "dmin", "decimal", { minInclusive: "1.5" }, false);
["1.5", "1.49", "2", "-3"].forEach(function (s) { val(dmin, "dmin", s); });
var dmm = mk(f, "dmm", "decimal", { minInclusive: "1", maxInclusive: "10" }, false);
["1", "10", "11", "0"].forEach(function (s) { val(dmm, "dmm", s); });
["9223372036854775808", "9223372036854775807", "-129", "127"].forEach(function (s) { val(f.getDatatypeValidator("long"), "long", s); val(f.getDatatypeValidator("byte"), "byte", s); });

// language
var lang = f.getDatatypeValidator("language");
["en", "en-US", "english", "i-klingon", "x-a", "", "e1", "EN-gb-x"].forEach(function (s) { val(lang, "language", s); });

// other primitives (validate not covered)
mk(f, "dbl", "double", {}, false);
mk(f, "flt", "float", {}, false);
mk(f, "dbl2", "double", { minInclusive: "1" }, false);

// URI shapes
function u(label, fn) {
  try { var x = fn(); out(label, "ok " + j(x.toString()) + " scheme=" + j(x.getScheme()) + " host=" + j(x.getHost()) + " path=" + j(x.getPath()) + " port=" + x.getPort() + " ssp=" + j(x.getSchemeSpecificPart())); }
  catch (e) { out(label, e.getClass().getSimpleName() + ": " + j(e.getMessage())); }
}
var base = new U("file", "", "/C:/Desktop/", null, null);
u("base", function () { return base; });
["imscp_rootv1p1p2.xsd", "../x.xsd", "IMSCP.XSD", "sub/a b.xsd", "./a.xsd", "a/../b.xsd", "../../../x.xsd", "/abs.xsd", "//host/x.xsd", "#f", "?q", "http://www.imsglobal.org/xsd/x.xsd",
 "sub/./c/../d.xsd", "a/..", "a/.", "..", "../", "x/../../y", "C:/x.xsd", "C:\\x.xsd", "file:x.xsd"].forEach(function (s) {
  u("rel " + j(s), function () { return new U(base, s); });
});
var base2 = new U("file", "", "/C:/Program Files/ADL/a.xml", null, null);
u("base2", function () { return base2; });
["b.xsd", "../c.xsd", ""].forEach(function (s) { u("rel2 " + j(s), function () { return new U(base2, s); }); });
["http://www.imsglobal.org/xsd/x.xsd", "imscp.xsd", "C:/x", "file:///C:/a/b.xml", "file:/C:/a b.xml", "", "  ", "http://WWW.X.org:8080/p?q#f", "HTTP://x/", "ab:c", "http://a@b:1/x",
 "http://a:99999/x", "urn:isbn:1", "http://x.y./z", "http://x..y/z", "http://-x/z", "http://x-/z", "http://1.2.3.4./z", "http://256.1.1.1/z"].forEach(function (s) {
  u("S " + j(s), function () { return new U(s); });
});
u("SSSSS null host", function () { return new U("file", null, "/x", null, null); });
u("SSSSS bad scheme", function () { return new U("1file", "", "/x", null, null); });
u("SSSSS empty scheme", function () { return new U("", "", "/x", null, null); });
u("SSSSS host", function () { return new U("http", "www.x.org", "/x y", null, null); });
u("SSSSS bad path", function () { return new U("file", "", "/x%zz", null, null); });
u("SSSSS path q", function () { return new U("file", "", "/x?a#b", null, null); });
u("SSSSS null path", function () { return new U("file", "", null, null, null); });
