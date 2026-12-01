// jjs probe: what the JVM's new java.lang.Long(String) and Character.digit(char, 10) answer.
// Records the expected values for port/src/md/rules/java-num.ts (test/md-javanum.test.ts).
//
// From port/:
//   "C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe" oracle/md-probes/javanum-probe.js -- oracle/md-probes/javanum-cases.json > oracle/md-probes/javanum-golden.json
//
// Output is pure ASCII JSON: every non-ASCII char in a message is written as a \u escape.

var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var JLong = Java.type("java.lang.Long");
var Character = Java.type("java.lang.Character");
var System = Java.type("java.lang.System");

function ascii(s) {
  var out = "";
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x20 || c > 0x7e || c === 0x22 || c === 0x5c) {
      var h = c.toString(16);
      while (h.length < 4) h = "0" + h;
      out += "\\u" + h;
    } else {
      out += s.charAt(i);
    }
  }
  return out;
}

var casesPath = arguments[0];
var text = new JString(Files.readAllBytes(Paths.get(casesPath)), "UTF-8");
var cases = JSON.parse(String(text));

// The Long(String) constructor through reflection, so Nashorn cannot pick Long(long) and convert the
// JavaScript string itself. A constructor's exception arrives wrapped in InvocationTargetException.
var longFromString = JLong.class.getConstructor(JString.class);
function newLong(s) {
  try {
    return longFromString.newInstance(s);
  } catch (e) {
    if (e instanceof Java.type("java.lang.reflect.InvocationTargetException")) throw e.getCause();
    throw e;
  }
}

var longResults = [];
for (var i = 0; i < cases.long.length; i++) {
  var s = cases.long[i];
  var r;
  try {
    var l = newLong(s);
    // toString() on the Java object, so a value past 2^53 keeps all its digits
    r = '{"ok":"' + String(l.toString()) + '","cmp0":' + l.compareTo(newLong("0")) + "}";
  } catch (e) {
    var cls = String(e.getClass().getSimpleName());
    var msg = e.getMessage() === null ? "null" : String(e.getMessage());
    r = '{"ex":"' + cls + '","msg":"' + ascii(msg) + '"}';
  }
  longResults.push(r);
}

// Character.digit(c, 10) for every UTF-16 code unit, as runs [first, last, digitOfFirst]
var runs = [];
var start = -1;
var startVal = -1;
var prev = -2;
var prevVal = -2;
for (var c = 0; c <= 0xffff; c++) {
  var d = Character.digit(c, 10);
  if (d >= 0 && c === prev + 1 && d === prevVal + 1) {
    prev = c;
    prevVal = d;
    continue;
  }
  if (start >= 0) runs.push("[" + start + "," + prev + "," + startVal + "]");
  if (d >= 0) {
    start = c;
    startVal = d;
    prev = c;
    prevVal = d;
  } else {
    start = -1;
    prev = -2;
    prevVal = -2;
  }
}
if (start >= 0) runs.push("[" + start + "," + prev + "," + startVal + "]");

print("{");
print('  "java": "' + String(System.getProperty("java.version")) + '",');
print('  "long": [');
for (var k = 0; k < longResults.length; k++) print("    " + longResults[k] + (k + 1 < longResults.length ? "," : ""));
print("  ],");
print('  "digitRuns": [' + runs.join(",") + "]");
print("}");
