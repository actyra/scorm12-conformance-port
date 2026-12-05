// What does ADLDOMParser.parseDocumentNode's XMLSerializer write before the root element?
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var InputSource = Java.type("org.xml.sax.InputSource");
var StringReader = Java.type("java.io.StringReader");
var BAOS = Java.type("java.io.ByteArrayOutputStream");
var OutputFormat = Java.type("org.apache.xml.serialize.OutputFormat");
var XMLSerializer = Java.type("org.apache.xml.serialize.XMLSerializer");
var p = new DOMParser();
p.parse(new InputSource(new StringReader("<a x='1'><b>t</b></a>")));
var doc = p.getDocument();
[false, true].forEach(function (ind) {
  var out = new BAOS();
  var fmt = new OutputFormat(doc);
  fmt.setIndenting(ind);
  var ser = new XMLSerializer(out, fmt);
  ser.asDOMSerializer().serialize(doc.getDocumentElement());
  var bytes = out.toByteArray();
  var s = "";
  for (var i = 0; i < bytes.length; i++) { var b = bytes[i] & 0xff; s += (b >= 0x20 && b < 0x7f) ? String.fromCharCode(b) : "\\x" + (b < 16 ? "0" : "") + b.toString(16); }
  print("indenting=" + ind + ": " + s);
});
