/*
 * Oracle: runs every case of type-verifier-cases.json through the ORIGINAL
 * org.adl.testsuite.rte.lms.TypeVerifier.verifyType(element, value) (testsuite.jar) under jjs (Java 8).
 *
 *   jjs -cp <testsuite.jar> oracle/lms/type-verifier-oracle.js -- <type-verifier-cases.json> <out.json>
 *
 * Cases are every name with every value (names outer, values inner). Each result is the returned String
 * ("true" / "false"), or "!" + the simple class name of an exception the call threw (it would reach the SCO's
 * script through LiveConnect); then, if the call printed anything (the class prints the exceptions it
 * catches), a space and the index of that text in "printed". One TypeVerifier instance serves every case, as
 * the applet keeps one in a static field.
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var TypeVerifier = Java.type("org.adl.testsuite.rte.lms.TypeVerifier");
var Throwable = Java.type("java.lang.Throwable");
var System = Java.type("java.lang.System");
var PrintStream = Java.type("java.io.PrintStream");
var ByteArrayOutputStream = Java.type("java.io.ByteArrayOutputStream");

var args = arguments;
if (args.length < 2) {
  print("usage: jjs -cp testsuite.jar type-verifier-oracle.js -- <cases.json> <out.json>");
  exit(2);
}
var input = JSON.parse(new JString(Files.readAllBytes(Paths.get(args[0])), "UTF-8"));
var tv = new TypeVerifier();
var results = [];
// the class prints the exceptions it catches (System.out.println(e)); keep that output, it is part of what happened
var realOut = System.out;
var printed = 0;
var printedTexts = [];
var printedIndex = {};
var cases = [];
for (var a = 0; a < input.names.length; a++) {
  for (var b = 0; b < input.values.length; b++) cases.push({ name: input.names[a], value: input.values[b] });
}
for (var i = 0; i < cases.length; i++) {
  var c = cases[i];
  var buf = new ByteArrayOutputStream();
  System.setOut(new PrintStream(buf, true, "UTF-8"));
  var r;
  try {
    r = String(tv.verifyType(new JString(c.name), new JString(c.value)));
  } catch (e) {
    var t = e instanceof Throwable ? e : null;
    r = t !== null ? "!" + String(t.getClass().getSimpleName()) : "!JS:" + e;
  } finally {
    System.setOut(realOut);
  }
  var out = String(new JString(buf.toByteArray(), "UTF-8"));
  if (out.length > 0) {
    printed++;
    if (!Object.prototype.hasOwnProperty.call(printedIndex, out)) {
      printedIndex[out] = printedTexts.length;
      printedTexts.push(out);
    }
    results.push(r + " " + printedIndex[out]);
  } else {
    results.push(r);
  }
}
var golden = { jvm: String(System.getProperty("java.version")), results: results, printed: printedTexts };
Files.write(Paths.get(args[1]), new JString(JSON.stringify(golden) + "\n").getBytes("UTF-8"));
print("type verifier oracle: " + results.length + " results (" + printed + " with printed output) written to " + args[1]);
