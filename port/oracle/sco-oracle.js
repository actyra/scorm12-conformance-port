/*
 * Oracle: replays SCO-RTE call scenarios against the ORIGINAL org.adl.testsuite.rte.sco.SCORTEDriver
 * from testsuite.jar, under Nashorn (jjs, Java 8), and records what it returned and logged.
 *
 *   jjs -cp <testsuite.jar> oracle/sco-oracle.js -- <scenarios.json> <golden-out.json>
 *
 * The applet is never constructed (Applet() throws HeadlessException and JSObject.getWindow is a
 * native stub). Instead the driver is allocated with Unsafe.allocateInstance and its private fields
 * are filled in exactly as SCORTEDriver.init() + startTest() would, minus the browser calls:
 *   - jsroot stays null. The only jsroot use reachable from the API methods is the final statement of
 *     a successful LMSFinish (jsroot.call("terminateTest")), so a NullPointerException thrown from
 *     LMSFinish after its log is complete is recorded as the return value "true".
 *   - myLogWriter is a Nashorn subclass of LogWriterLocal whose writeMsg captures (type, message)
 *     BEFORE the original's HTML/JS escaping, i.e. the raw strings the Java code built.
 * Static state (DMErrorManager.currentErrorCode, CMIRequest.pattern_counter) is reset per scenario.
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var Vector = Java.type("java.util.Vector");
var Class = Java.type("java.lang.Class");

var Driver = Java.type("org.adl.testsuite.rte.sco.SCORTEDriver");
var SCOSession = Java.type("org.adl.testsuite.rte.sco.SCOSession");
var DMErrorManager = Java.type("org.adl.datamodels.cmi.DMErrorManager");
var VersionHandler = Java.type("org.adl.testsuite.util.VersionHandler");
var LogWriterLocal = Java.type("org.adl.util.LogWriterLocal");

var args = arguments;
if (args.length < 2) {
  print("usage: jjs -cp testsuite.jar sco-oracle.js -- <scenarios.json> <out.json>");
  exit(2);
}

var unsafeField = Class.forName("sun.misc.Unsafe").getDeclaredField("theUnsafe");
unsafeField.setAccessible(true);
var U = unsafeField.get(null);

function field(cls, name) {
  var f = cls.class.getDeclaredField(name);
  f.setAccessible(true);
  return f;
}
function method(cls, name, types) {
  var m = cls.class.getDeclaredMethod(name, Java.to(types, "java.lang.Class[]"));
  m.setAccessible(true);
  return m;
}

var sink = [];
var CapturingLog = Java.extend(LogWriterLocal, {
  writeMsg: function (type, msg) {
    sink.push([String(type), String(msg)]);
  },
});

var F = {
  scoData: field(Driver, "mySCOData"),
  launch: field(Driver, "mySCOLaunchLines"),
  errMgr: field(Driver, "myErrorManager"),
  log: field(Driver, "myLogWriter"),
  session: field(Driver, "mySCOSession"),
  version: field(Driver, "buildVersion"),
  initFlag: field(Driver, "myLMSInitializedFlag"),
  timeout: field(Driver, "myTimeOutPeriod"),
};
var setupDataModel = method(Driver, "setupDataModel", [Vector.class]);
var patternCounter = Class.forName("org.adl.datamodels.cmi.CMIRequest").getDeclaredField("pattern_counter");
patternCounter.setAccessible(true);

function newDriver(config) {
  var d = U.allocateInstance(Driver.class);
  var lines = new (Java.type("java.lang.String[]"))(20);
  for (var i = 0; i < 20; i++) lines[i] = new JString("");
  lines[0] = new JString("sco.htm");
  F.launch.set(d, lines);
  F.errMgr.set(d, new DMErrorManager()); // constructor resets the static current error code to "0"
  F.log.set(d, U.allocateInstance(CapturingLog.class));
  F.session.set(d, new SCOSession());
  F.version.set(d, new VersionHandler());
  F.initFlag.setBoolean(d, false);
  F.timeout.setInt(d, 300);
  F.scoData.set(d, new Vector());
  var v = new Vector();
  for (var j = 0; j < config.length; j++) v.add(new JString(config[j]));
  setupDataModel.invoke(d, Java.to([v], "java.lang.Object[]"));
  patternCounter.setInt(null, 2);
  return d;
}

function jarg(a) {
  return a === null ? null : new JString(a);
}

function runCall(d, call) {
  sink = [];
  var name = call[0];
  var rec = { ret: null, thr: null, log: null, err: null };
  try {
    var r;
    switch (name) {
      case "LMSInitialize": r = d.LMSInitialize(jarg(call[1])); break;
      case "LMSFinish": r = d.LMSFinish(jarg(call[1])); break;
      case "LMSGetValue": r = d.LMSGetValue(jarg(call[1])); break;
      case "LMSSetValue": r = d.LMSSetValue(jarg(call[1]), jarg(call[2])); break;
      case "LMSCommit": r = d.LMSCommit(jarg(call[1])); break;
      case "LMSGetLastError": r = d.LMSGetLastError(); break;
      case "LMSGetErrorString": r = d.LMSGetErrorString(jarg(call[1])); break;
      case "LMSGetDiagnostic": r = d.LMSGetDiagnostic(jarg(call[1])); break;
      default: throw new Error("unknown call " + name);
    }
    rec.ret = r === null ? null : String(r);
  } catch (e) {
    var je = e instanceof Java.type("java.lang.Throwable") ? e : null;
    var cls = je !== null ? je.getClass().getName() : "JS:" + e;
    var top = je !== null && je.getStackTrace().length > 0 ? je.getStackTrace()[0] : null;
    var fromTerminate = name === "LMSFinish" && cls === "java.lang.NullPointerException" && top !== null &&
      String(top.getClassName()) === "org.adl.testsuite.rte.sco.SCORTEDriver" && String(top.getMethodName()) === "LMSFinish" &&
      sink.length > 2 && sink[sink.length - 2][1] === "==========================================";
    if (fromTerminate) {
      rec.ret = "true"; // jsroot.call("terminateTest") is the last statement; everything before it ran
    } else {
      rec.thr = cls.replace(/^java\.(lang|util)\./, "");
    }
  }
  rec.log = sink;
  rec.err = String(F.errMgr.get(d).GetCurrentErrorCode());
  return rec;
}

var text = new JString(Files.readAllBytes(Paths.get(args[0])), "UTF-8");
var scenarios = JSON.parse(text);
var out = { generator: "sco-oracle.js", jvm: String(java.lang.System.getProperty("java.version")), jarVersion: String(new VersionHandler().getJarVersion()), scenarios: [] };
for (var s = 0; s < scenarios.length; s++) {
  var sc = scenarios[s];
  var d = newDriver(sc.config);
  var results = [];
  for (var c = 0; c < sc.calls.length; c++) results.push(runCall(d, sc.calls[c]));
  out.scenarios.push({ name: sc.name, results: results });
}
Files.write(Paths.get(args[1]), new JString(JSON.stringify(out)).getBytes("UTF-8"));
print("oracle: " + out.scenarios.length + " scenarios written to " + args[1] + " (jvm " + out.jvm + ")");
