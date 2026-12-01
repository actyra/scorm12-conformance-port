// Usage: jjs -cp testsuite.jar probe-bytes.js -- <hex bytes> [chars]
// Parses the bytes with org.apache.xerces.parsers.DOMParser set up as ADL's ADLDOMParser does for the
// well-formedness parse (validation off, defer off, continue-after-fatal-error on, ignorable whitespace
// off, namespaces on), from new InputSource(new ByteArrayInputStream(bytes)); with "chars" the same bytes
// are first decoded as ISO-8859-1 code units... no: with "chars" the hex is taken as UTF-16 code units
// (4 hex digits each) and parsed from new InputSource(new StringReader(text)).
// Prints the error handler's messages and a structural dump of the DOM, non-ASCII as \uXXXX.
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var InputSource = Java.type("org.xml.sax.InputSource");
var BAIS = Java.type("java.io.ByteArrayInputStream");
var JStringReader = Java.type("java.io.StringReader");
var ErrorHandler = Java.type("org.xml.sax.ErrorHandler");
var hex = arguments[0];
var chars = arguments.length > 1 && arguments[1] === "chars";
function esc(s) {
  if (s === null) return "null";
  var o = "";
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c >= 0x20 && c < 0x7f && c !== 0x5c) o += String.fromCharCode(c);
    else { var h = c.toString(16); while (h.length < 4) h = "0" + h; o += "\\u" + h; }
  }
  return o;
}
var p = new DOMParser();
p.setFeature("http://xml.org/sax/features/validation", false);
p.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
p.setFeature("http://apache.org/xml/features/continue-after-fatal-error", true);
p.setIncludeIgnorableWhitespace(false);
var msgs = [];
p.setErrorHandler(new ErrorHandler({
  warning: function (e) { msgs.push("warning: " + esc(e.getMessage())); },
  error: function (e) { msgs.push("error: " + esc(e.getMessage())); },
  fatalError: function (e) { msgs.push("fatal: " + esc(e.getMessage())); }
}));
var src;
if (chars) {
  var t = "";
  for (var i = 0; i < hex.length; i += 4) t += String.fromCharCode(parseInt(hex.substr(i, 4), 16));
  src = new InputSource(new JStringReader(t));
} else {
  var bytes = Java.to(new Array(hex.length / 2), "byte[]");
  for (var i = 0; i < hex.length; i += 2) { var v = parseInt(hex.substr(i, 2), 16); bytes[i / 2] = v > 127 ? v - 256 : v; }
  src = new InputSource(new BAIS(bytes));
}
try {
  p.parse(src);
} catch (e) {
  msgs.push("threw: " + esc(String(e.getClass().getName())) + ": " + esc(e.getMessage()));
}
for (var i = 0; i < msgs.length; i++) print(msgs[i]);
function dump(n) {
  var t = n.getNodeType();
  if (t === 1) {
    var s = "<" + esc(n.getNodeName());
    var as = n.getAttributes();
    for (var i = 0; i < as.getLength(); i++) s += " " + esc(as.item(i).getNodeName()) + "=\"" + esc(as.item(i).getNodeValue()) + "\"";
    s += ">";
    var k = n.getChildNodes();
    for (var i = 0; i < k.getLength(); i++) s += dump(k.item(i));
    return s + "</" + esc(n.getNodeName()) + ">";
  }
  if (t === 3) return "T[" + esc(n.getNodeValue()) + "]";
  if (t === 4) return "C[" + esc(n.getNodeValue()) + "]";
  if (t === 8) return "!--[" + esc(n.getNodeValue()) + "]";
  if (t === 7) return "?[" + esc(n.getNodeName()) + " " + esc(n.getNodeValue()) + "]";
  return "#" + t;
}
var d = p.getDocument();
print("dom: " + (d === null || d.getDocumentElement() === null ? "null" : dump(d.getDocumentElement())));
