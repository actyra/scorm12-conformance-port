// jjs probe: java.text.SimpleDateFormat as org.adl.testsuite.metadata.rules.DatetypeRules.verifyDatetime
// uses it, recorded for port/src/md/rules/DatetypeRules.ts and port/test/md-dateformat.test.ts.
//
// For every string in the input file it runs exactly the original's two calls, each on a fresh formatter:
//   new SimpleDateFormat("yyyy-mm-dd").parse(s)
//   new SimpleDateFormat("hh:mm:ss").parse(s)
// and records "ok", "ParseException", or the class of any other exception. It also records
// toLocalizedPattern() of both formatters, the number format the formatters parse fields with, and the
// Java 8 Character.digit(c, 10) table for every UTF-16 code unit (DecimalFormat accepts any digit).
//
// Run from port/ with a Java 8 JRE (no class path needed; only the JDK is probed):
//   "C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe" -J-Duser.language=en -J-Duser.country=US -J-Duser.timezone=UTC oracle/md-probes/dateformat.js -- oracle/md-probes/dateformat-cases.json oracle/md-dateformat.json
// The input is made by oracle/md-probes/make-dateformat-cases.mjs. Input and output are ASCII JSON
// (every character above U+007E written as \uXXXX), so the console and file encodings never matter.

var COMMAND = '"C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe" -J-Duser.language=en -J-Duser.country=US -J-Duser.timezone=UTC oracle/md-probes/dateformat.js -- oracle/md-probes/dateformat-cases.json oracle/md-dateformat.json';

var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var SimpleDateFormat = Java.type("java.text.SimpleDateFormat");
var ParseException = Java.type("java.text.ParseException");
var DecimalFormat = Java.type("java.text.DecimalFormat");
var Character = Java.type("java.lang.Character");
var System = Java.type("java.lang.System");
var Locale = Java.type("java.util.Locale");
var TimeZone = Java.type("java.util.TimeZone");
var Instant = Java.type("java.time.Instant");

var args = arguments;
if (args.length !== 2) {
  print("usage: jjs ... dateformat.js -- <cases.json> <out.json>");
  exit(2);
}

var input = new JString(Files.readAllBytes(Paths.get(args[0])), "UTF-8");
var cases = JSON.parse(String(input));

/** JSON string literal with every char outside U+0020..U+007E escaped, so the file is pure ASCII. */
function q(s) {
  s = String(s);
  var out = '"';
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c === 0x22) out += '\\"';
    else if (c === 0x5c) out += "\\\\";
    else if (c >= 0x20 && c <= 0x7e) out += s.charAt(i);
    else out += "\\u" + ("0000" + c.toString(16).toUpperCase()).slice(-4);
  }
  return out + '"';
}

function tryParse(pattern, s) {
  var f = new SimpleDateFormat(pattern);
  try {
    f.parse(s);
    return "ok";
  } catch (e) {
    if (e instanceof ParseException) return "ParseException";
    return "exception:" + e.getClass().getName();
  }
}

var dateFmt = new SimpleDateFormat("yyyy-mm-dd");
var timeFmt = new SimpleDateFormat("hh:mm:ss");
var nf = dateFmt.getNumberFormat();
var sym = nf instanceof DecimalFormat ? nf.getDecimalFormatSymbols() : null;

// Character.digit(c, 10) for every UTF-16 code unit, as runs [first, last, digitOfFirst]
var runs = [];
var cur = null;
for (var c = 0; c <= 0xffff; c++) {
  var d = Character.digit(c, 10);
  if (d >= 0 && cur !== null && c === cur[1] + 1 && d === cur[2] + (c - cur[0])) {
    cur[1] = c;
  } else if (d >= 0) {
    cur = [c, c, d];
    runs.push(cur);
  } else {
    cur = null;
  }
}

var lines = [];
lines.push("{");
lines.push('  "recorded": ' + q(Instant.now().toString()) + ",");
lines.push('  "command": ' + q(COMMAND) + ",");
lines.push('  "java": ' + q(System.getProperty("java.version") + " " + System.getProperty("java.vendor")) + ",");
lines.push('  "locale": ' + q(Locale.getDefault().toString()) + ",");
lines.push('  "timeZone": ' + q(TimeZone.getDefault().getID()) + ",");
lines.push('  "dateLocalizedPattern": ' + q(dateFmt.toLocalizedPattern()) + ",");
lines.push('  "timeLocalizedPattern": ' + q(timeFmt.toLocalizedPattern()) + ",");
lines.push('  "lenient": ' + (dateFmt.isLenient() && timeFmt.isLenient()) + ",");
lines.push('  "numberFormat": {');
lines.push('    "class": ' + q(nf.getClass().getName()) + ",");
lines.push('    "pattern": ' + q(nf instanceof DecimalFormat ? nf.toPattern() : "") + ",");
lines.push('    "parseIntegerOnly": ' + nf.isParseIntegerOnly() + ",");
lines.push('    "groupingUsed": ' + nf.isGroupingUsed() + ",");
lines.push('    "nan": ' + q(sym === null ? "" : sym.getNaN()) + ",");
lines.push('    "infinity": ' + q(sym === null ? "" : sym.getInfinity()) + ",");
lines.push('    "minusSign": ' + q(sym === null ? "" : String(sym.getMinusSign())) + ",");
lines.push('    "zeroDigit": ' + q(sym === null ? "" : String(sym.getZeroDigit())) + ",");
lines.push('    "exponentSeparator": ' + q(sym === null ? "" : sym.getExponentSeparator()) + ",");
lines.push('    "decimalSeparator": ' + q(sym === null ? "" : String(sym.getDecimalSeparator())) + ",");
lines.push('    "groupingSeparator": ' + q(sym === null ? "" : String(sym.getGroupingSeparator())));
lines.push("  },");
lines.push('  "digitRuns": [');
for (var r = 0; r < runs.length; r++) {
  lines.push("    [" + runs[r][0] + ", " + runs[r][1] + ", " + runs[r][2] + "]" + (r < runs.length - 1 ? "," : ""));
}
lines.push("  ],");
lines.push('  "cases": [');
for (var i = 0; i < cases.length; i++) {
  var s = cases[i];
  var dr = tryParse("yyyy-mm-dd", s);
  var tr = tryParse("hh:mm:ss", s);
  lines.push("    { \"s\": " + q(s) + ", \"date\": " + q(dr) + ", \"time\": " + q(tr) + " }" + (i < cases.length - 1 ? "," : ""));
}
lines.push("  ]");
lines.push("}");

var text = lines.join("\n") + "\n";
Files.write(Paths.get(args[1]), new JString(text).getBytes("UTF-8"));
print("wrote " + cases.length + " cases, " + runs.length + " digit runs to " + args[1]);
