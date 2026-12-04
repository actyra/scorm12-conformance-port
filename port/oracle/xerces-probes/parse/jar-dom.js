// jjs: parse each file named on the command line the way ADL's second parse does (validation,
// namespaces, schema on, defer off, continue-after-fatal on, ignorable whitespace off), from bytes,
// and print every validity message and the DOM (elements and text nodes).
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var InputSource = Java.type("org.xml.sax.InputSource");
var FileInputStream = Java.type("java.io.FileInputStream");
var ErrorHandler = Java.type("org.xml.sax.ErrorHandler");
function dump(n, d, out) {
  var pad = "";
  for (var i = 0; i < d; i++) pad += " ";
  var t = n.getNodeType();
  if (t == 1) {
    out.push(pad + "<" + n.getNodeName() + ">");
    var c = n.getChildNodes();
    for (var j = 0; j < c.getLength(); j++) dump(c.item(j), d + 1, out);
  } else if (t == 3) out.push(pad + "#text " + JSON.stringify(String(n.getNodeValue())));
  else out.push(pad + "#" + t + " " + JSON.stringify(String(n.getNodeValue() == null ? "" : n.getNodeValue())));
}
for (var a = 0; a < arguments.length; a++) {
  var p = new DOMParser();
  p.setFeature("http://xml.org/sax/features/validation", false);
  p.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
  p.setFeature("http://apache.org/xml/features/continue-after-fatal-error", true);
  p.setIncludeIgnorableWhitespace(false);
  p.setFeature("http://xml.org/sax/features/validation", true);
  p.setFeature("http://xml.org/sax/features/namespaces", true);
  p.setFeature("http://apache.org/xml/features/validation/schema", true);
  var msgs = [];
  p.setErrorHandler(new ErrorHandler({
    warning: function (e) { msgs.push("W " + e.getMessage()); },
    error: function (e) { msgs.push("E " + e.getMessage()); },
    fatalError: function (e) { msgs.push("F " + e.getMessage()); }
  }));
  p.parse(new InputSource(new FileInputStream(arguments[a])));
  var out = [];
  dump(p.getDocument().getDocumentElement(), 0, out);
  print("== " + arguments[a]);
  for (var m = 0; m < msgs.length; m++) print(msgs[m]);
  print(out.join("\n"));
}
