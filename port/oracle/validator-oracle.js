/*
 * Oracle: runs every case from validator-cases.json through the ORIGINAL
 * org.adl.datamodels.DataModelValidator (testsuite.jar) under jjs (Java 8).
 *
 *   jjs -cp <testsuite.jar> oracle/validator-oracle.js -- <validator-cases.json> <out.json>
 *
 * Each result is "T" / "F", or the simple class name of an exception the check threw
 * (the CMICategory.validateType caller turns any such exception into 101 + false).
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var Element = Java.type("org.adl.datamodels.Element");
var Validator = Java.type("org.adl.datamodels.DataModelValidator");
var Throwable = Java.type("java.lang.Throwable");

var args = arguments;
if (args.length < 2) {
  print("usage: jjs -cp testsuite.jar validator-oracle.js -- <cases.json> <out.json>");
  exit(2);
}
var cases = JSON.parse(new JString(Files.readAllBytes(Paths.get(args[0])), "UTF-8"));
var v = new Validator();
var results = [];
for (var i = 0; i < cases.length; i++) {
  var c = cases[i];
  var el = new Element(new JString(""), new JString(c.check), new JString(c.vocab), true, true, true);
  var r;
  try {
    var m = Validator.class.getMethod(c.check, Element.class, JString.class);
    r = m.invoke(v, el, new JString(c.value)) ? "T" : "F";
  } catch (e) {
    var t = e instanceof Throwable ? e : null;
    if (t !== null && t.getClass().getName() === "java.lang.reflect.InvocationTargetException") t = t.getCause();
    r = t !== null ? String(t.getClass().getSimpleName()) : "JS:" + e;
  }
  results.push(r);
}
Files.write(Paths.get(args[1]), new JString(JSON.stringify({ jvm: String(java.lang.System.getProperty("java.version")), results: results })).getBytes("UTF-8"));
print("validator oracle: " + results.length + " results written to " + args[1]);
