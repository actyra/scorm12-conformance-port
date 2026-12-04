// jjs: parse like ADLDOMParser and print the children of every <title> (type and value)
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var InputSource = Java.type("org.xml.sax.InputSource");
var FileReader = Java.type("java.io.FileReader");
var p = new DOMParser();
p.setFeature("http://xml.org/sax/features/validation", false);
p.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
p.setFeature("http://apache.org/xml/features/continue-after-fatal-error", true);
p.setFeature("http://apache.org/xml/features/dom/include-ignorable-whitespace", false);
p.parse(new InputSource(new FileReader(arguments[0])));
function dump(n, pad) {
  for (var k = n.getFirstChild(); k != null; k = k.getNextSibling()) {
    print(pad + k.getNodeType() + " " + k.getNodeName() + (k.getNodeType() == 3 ? " " + JSON.stringify(String(k.getNodeValue())) : ""));
    if (k.getNodeType() == 5) dump(k, pad + "  ");
  }
}
var ts = p.getDocument().getElementsByTagName("title");
for (var i = 0; i < ts.getLength(); i++) { print("title " + i + ":"); dump(ts.item(i), "  "); }
