// jjs probe (agent-traverse, 2026-11-30): structural dump of the SchemaGrammars Xerces 1.4.4 builds
// from the four CP XSDs, and every message the parser reports while doing so.
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var XMLParser = Java.type("org.apache.xerces.framework.XMLParser");
var XMLElementDecl = Java.type("org.apache.xerces.validators.common.XMLElementDecl");
var XMLAttributeDecl = Java.type("org.apache.xerces.validators.common.XMLAttributeDecl");
var XMLContentSpec = Java.type("org.apache.xerces.framework.XMLContentSpec");
var InputSource = Java.type("org.xml.sax.InputSource");
var File = Java.type("java.io.File");

var parser = new DOMParser();
parser.setFeature("http://xml.org/sax/features/validation", true);
parser.setFeature("http://xml.org/sax/features/namespaces", true);
parser.setFeature("http://apache.org/xml/features/validation/schema", true);
parser.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
var EH = Java.extend(Java.type("org.xml.sax.ErrorHandler"), {
  warning: function (e) { print("MSG warning " + e.getMessage()); },
  error: function (e) { print("MSG error " + e.getMessage()); },
  fatalError: function (e) { print("MSG fatal " + e.getMessage()); throw e; }
});
parser.setErrorHandler(new EH());
var sysId = new File("instance.xml").toURI().toString();
print("SYSID " + sysId);
parser.parse(new InputSource(sysId));

function field(name) {
  var f = XMLParser.class.getDeclaredField(name);
  f.setAccessible(true);
  return f.get(parser);
}
var gr = field("fGrammarResolver");
var sp = field("fStringPool");

function s(i) { return i < 0 ? "#" + i : String(sp.toString(i)); }
function dvName(dv) { return dv == null ? "null" : dv.getClass().getSimpleName(); }

function cs(g, h, depth) {
  if (depth > 60) return "...";
  var c = new XMLContentSpec();
  if (h < 0 || !g.getContentSpec(h, c)) return "" + h;
  var t = c.type, v = c.value, o = c.otherValue;
  var low = t & 0x0f;
  if (t == 0) return h + ":LEAF(" + s(o) + "," + s(v) + ")";
  if (low == 6 || low == 7 || low == 8) return h + ":ANY" + t + "(" + s(o) + "," + v + ")";
  if (t == 1 || t == 2 || t == 3) return h + ":U" + t + "(" + cs(g, v, depth + 1) + ")";
  if (t == 4 || t == 5 || t == 9) return h + ":B" + t + "(" + cs(g, v, depth + 1) + "," + cs(g, o, depth + 1) + ")";
  return h + ":T" + t + "(" + v + "," + o + ")";
}

var namespaces = ["http://www.imsproject.org/xsd/imscp_rootv1p1p2", "http://www.imsglobal.org/xsd/imsmd_rootv1p2p1",
  "http://www.adlnet.org/xsd/adlcp_rootv1p2", "http://www.w3.org/XML/1998/namespace"];
for (var n = 0; n < namespaces.length; n++) {
  var g = gr.getGrammar(namespaces[n]);
  print("GRAMMAR " + namespaces[n] + " " + (g == null ? "null" : g.getClass().getSimpleName()));
  if (g == null) continue;
  var keys = [];
  for (var e = g.getComplexTypeRegistry().keys(); e.hasMoreElements();) keys.push(e.nextElement());
  print("CTREG " + keys.join(" | "));
  var akeys = [];
  for (var e2 = g.getAttributeDeclRegistry().keys(); e2.hasMoreElements();) {
    var k = e2.nextElement();
    var ad = g.getAttributeDeclRegistry().get(k);
    akeys.push(k + "=" + s(ad.name.uri) + "," + s(ad.name.localpart) + "," + ad.type + "," + ad.defaultType + "," + ad.defaultValue + "," + dvName(ad.datatypeValidator));
  }
  print("ATTREG " + akeys.join(" | "));
  var ed = new XMLElementDecl();
  for (var i = 0; g.getElementDecl(i, ed); i++) {
    var line = "E " + i + " " + s(ed.name.prefix) + "|" + s(ed.name.localpart) + "|" + s(ed.name.rawname) + "|" + s(ed.name.uri) +
      " scope=" + ed.enclosingScope + " type=" + ed.type + " list=" + ed.list + " dv=" + dvName(ed.datatypeValidator) +
      " cs=" + cs(g, ed.contentSpecIndex, 0) +
      " def=" + g.getElementDefinedScope(i) + " misc=" + g.getElementDeclMiscFlags(i) + " another=" + g.getElementFromAnotherSchemaURI(i) +
      " dflt=" + g.getElementDefaultValue(i) + " subst=" + g.getElementDeclSubstitutionGroupAffFullName(i);
    var ti = g.getElementComplexTypeInfo(i);
    if (ti != null) line += " CT=" + ti.typeName + "/" + ti.contentType + "/" + ti.derivedBy + "/" + ti.scopeDefined + "/" + ti.contentSpecHandle + "/" + ti.templateElementIndex + "/" + ti.attlistHead + "/" + ti.miscFlags + "/" + dvName(ti.datatypeValidator) + "/" + dvName(ti.baseDataTypeValidator) + "/" + (ti.baseComplexTypeInfo == null ? "null" : ti.baseComplexTypeInfo.typeName);
    print(line);
    var ad2 = new XMLAttributeDecl();
    for (var a = g.getFirstAttributeDeclIndex(i); a > -1; a = g.getNextAttributeDeclIndex(a)) {
      g.getAttributeDecl(a, ad2);
      var en = (ad2.type == 11) ? "list" : s(ad2.enumeration);
      print("  A " + a + " " + s(ad2.name.prefix) + "|" + s(ad2.name.localpart) + "|" + s(ad2.name.rawname) + "|" + s(ad2.name.uri) +
        " type=" + ad2.type + " dtype=" + ad2.defaultType + " dval=" + ad2.defaultValue + " list=" + ad2.list + " enum=" + en + " dv=" + dvName(ad2.datatypeValidator));
    }
  }
}
print("END");
