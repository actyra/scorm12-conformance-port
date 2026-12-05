// jjs: parse a file with Xerces 1.4.4 DOMParser configured like ADLDOMParser in a thread; dump its stack after 4 s.
var file = arguments[0]; var n = 0;
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var InputSource = Java.type("org.xml.sax.InputSource");
var FileReader = Java.type("java.io.FileReader");
var Thread = Java.type("java.lang.Thread");
var p = new DOMParser();
p.setFeature("http://xml.org/sax/features/validation", false);
p.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
p.setFeature("http://apache.org/xml/features/continue-after-fatal-error", true);
p.setFeature("http://apache.org/xml/features/dom/include-ignorable-whitespace", false);
var EH = Java.extend(Java.type("org.xml.sax.ErrorHandler"), {
  warning: function (e) { print("W " + e.getMessage()); },
  error: function (e) { print("E " + e.getMessage()); },
  fatalError: function (e) { n++; if (n < 4) print("F " + e.getMessage()); }
});
p.setErrorHandler(new EH());
var t = new Thread(function () { try { p.parse(new InputSource(new FileReader(file))); print("RETURNED"); } catch (e) { print("THREW " + e); } });
t.setDaemon(true);
t.start();
t.join(4000);
if (t.isAlive()) {
  print("STILL RUNNING after 4 s; fatal errors so far: " + n + "; stack:");
  var st = t.getStackTrace();
  for (var i = 0; i < st.length && i < 12; i++) print("  at " + st[i]);
  java.lang.System.exit(0);
}
