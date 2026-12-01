// jjs: the line and column of every SAXParseException the jar's DOMParser reports, for the parses ADL's
// ADLDOMParser runs. Usage (run lines-record.ts, which writes the inputs and calls this):
//
//   jjs -J-Dfile.encoding=Cp1252 -J-Dhttp.proxyHost=127.0.0.1 -J-Dhttp.proxyPort=9 \
//       -cp legacy/testsuite.jar lines.js -- list.tsv
//
// Run it from a folder holding the four XSDs (port/cp/xsd/*.xsd): the second parse resolves the schema
// locations against user.dir. The proxy settings make any network fetch fail fast instead of hanging.
//
// list.tsv has one input per line: id TAB mode TAB path. Modes:
//   first   ADL's first parse (ADLDOMParser constructor + parseFile): validation off, defer-node-expansion
//           off, continue-after-fatal-error on, include-ignorable-whitespace off, namespaces on, from
//           new InputSource(new FileReader(path)), so the file is decoded with file.encoding (Cp1252)
//   second  ADL's second parse setup (setValidationOn: validation, namespaces, validation/schema on, as
//           parse/jar-dom.js) on a new parser, from new InputSource(new FileInputStream(path)) (bytes)
//   bytes   the first-parse setup from new InputSource(new FileInputStream(path)) (as
//           readers/probe-bytes.js), for the reader-factory paths a character stream never reaches
//   nostream  the first-parse setup on new InputSource() (no stream, no system id): what ADL's
//           parseFile hands the parser for a manifest path that is not a file (path is ignored)
//
// Output: one JSON object per input line,
//   {"id":..,"mode":..,"msgs":[[severity,line,column,message],..],"threw":null|"class: message"}
// where severity is warning|error|fatal and line/column are SAXParseException.getLineNumber() and
// getColumnNumber(). Non-ASCII characters are written as \uXXXX, so the output is ASCII whatever the
// console encoding.
var DOMParser = Java.type("org.apache.xerces.parsers.DOMParser");
var InputSource = Java.type("org.xml.sax.InputSource");
var FileReader = Java.type("java.io.FileReader");
var FileInputStream = Java.type("java.io.FileInputStream");
var ErrorHandler = Java.type("org.xml.sax.ErrorHandler");
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var StandardCharsets = Java.type("java.nio.charset.StandardCharsets");

function q(s) {
  if (s === null || s === undefined) return "null";
  s = String(s);
  var o = "\"";
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c === 0x22) o += "\\\"";
    else if (c === 0x5c) o += "\\\\";
    else if (c >= 0x20 && c < 0x7f) o += String.fromCharCode(c);
    else { var h = c.toString(16); while (h.length < 4) h = "0" + h; o += "\\u" + h; }
  }
  return o + "\"";
}

function newParser(mode) {
  var p = new DOMParser();
  p.setFeature("http://xml.org/sax/features/validation", false);
  p.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
  p.setFeature("http://apache.org/xml/features/continue-after-fatal-error", true);
  p.setIncludeIgnorableWhitespace(false);
  if (mode === "second") {
    p.setFeature("http://xml.org/sax/features/validation", true);
    p.setFeature("http://xml.org/sax/features/namespaces", true);
    p.setFeature("http://apache.org/xml/features/validation/schema", true);
  }
  return p;
}

var lines = Files.readAllLines(Paths.get(arguments[0]), StandardCharsets.UTF_8);
for (var n = 0; n < lines.size(); n++) {
  var line = String(lines.get(n));
  if (line.length === 0) continue;
  var f = line.split("\t");
  var id = f[0], mode = f[1], path = f[2];
  var p = newParser(mode);
  var msgs = [];
  var rec = function (sev) {
    return function (e) { msgs.push("[" + q(sev) + "," + e.getLineNumber() + "," + e.getColumnNumber() + "," + q(e.getMessage()) + "]"); };
  };
  p.setErrorHandler(new ErrorHandler({ warning: rec("warning"), error: rec("error"), fatalError: rec("fatal") }));
  var threw = "null";
  var stream = null;
  try {
    if (mode === "nostream") {
      p.parse(new InputSource());
    } else {
      stream = mode === "first" ? new FileReader(path) : new FileInputStream(path);
      p.parse(new InputSource(stream));
    }
  } catch (e) {
    threw = q(String(e.getClass().getName()) + ": " + e.getMessage());
  } finally {
    if (stream !== null) stream.close();
  }
  print("{\"id\":" + q(id) + ",\"mode\":" + q(mode) + ",\"msgs\":[" + msgs.join(",") + "],\"threw\":" + threw + "}");
}
