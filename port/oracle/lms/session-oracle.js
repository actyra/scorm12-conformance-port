/*
 * Oracle: runs every scenario of session-scenarios.json on the ORIGINAL org.adl.testsuite.rte.lms.LMSRTEApplet
 * (testsuite.jar) under jjs (Java 8), and records each call's return value (or the exception it threw) and every
 * log line the applet sent.
 *
 *   jjs -cp <testsuite.jar> oracle/lms/session-oracle.js -- <session-scenarios.json> <out.json>
 *
 * As in the browser, the applet keeps its session in the file "\lmsrte" at the root of the current drive and
 * sends its log over TCP to port 8083 of the local host. This script listens on 8083 itself (before the first
 * applet is made: the log connection is opened once, by the class) and records each line received. It refuses
 * to run if "\lmsrte" already exists, and deletes the one the run leaves.
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var JFile = Java.type("java.io.File");
var Thread = Java.type("java.lang.Thread");
var ServerSocket = Java.type("java.net.ServerSocket");
var BufferedReader = Java.type("java.io.BufferedReader");
var InputStreamReader = Java.type("java.io.InputStreamReader");
var Collections = Java.type("java.util.Collections");
var ArrayList = Java.type("java.util.ArrayList");
var Throwable = Java.type("java.lang.Throwable");
var System = Java.type("java.lang.System");

var args = arguments;
if (args.length < 2) {
  print("usage: jjs -cp testsuite.jar session-oracle.js -- <scenarios.json> <out.json>");
  exit(2);
}
var sessionFile = new JFile("\\lmsrte");
if (sessionFile.exists()) {
  print("session oracle: " + sessionFile.getAbsolutePath() + " already exists; not touching it");
  exit(2);
}

var lines = Collections.synchronizedList(new ArrayList());
var server = new ServerSocket(8083);
var listener = new Thread(function () {
  try {
    while (true) {
      var sock = server.accept();
      var reader = new BufferedReader(new InputStreamReader(sock.getInputStream()));
      var line;
      while ((line = reader.readLine()) !== null) lines.add(line);
    }
  } catch (e) {
    // the server is closed at the end of the run
  }
});
listener.setDaemon(true);
listener.start();

var Applet = Java.type("org.adl.testsuite.rte.lms.LMSRTEApplet");
var applet = new Applet();

function call(step) {
  // a Java method looked up as applet[name] is not a JS function (no .call); invoke it through the property
  var a = step.args;
  var m = step.call;
  if (typeof applet[m] === "undefined") throw new Error("no such method: " + m);
  switch (a.length) {
    case 0: return applet[m]();
    case 1: return applet[m](a[0]);
    case 2: return applet[m](a[0], a[1]);
    default: throw new Error("too many arguments");
  }
}

function waitFor(marker) {
  var end = System.currentTimeMillis() + 10000;
  while (System.currentTimeMillis() < end) {
    if (lines.contains(marker)) return;
    Thread.sleep(5);
  }
  throw new Error("log marker never arrived: " + marker);
}

var scenarios = JSON.parse(new JString(Files.readAllBytes(Paths.get(args[0])), "UTF-8"));
var out = [];
try {
  for (var i = 0; i < scenarios.length; i++) {
    var sc = scenarios[i];
    var results = [];
    var from = lines.size();
    for (var j = 0; j < sc.steps.length; j++) {
      var r;
      try {
        var v = call(sc.steps[j]);
        r = v === undefined || v === null ? null : (typeof v === "boolean" || typeof v === "number" ? v : String(v));
      } catch (e) {
        var t = e instanceof Throwable ? e : null;
        r = { threw: t !== null ? String(t.getClass().getSimpleName()) : "JS:" + e };
      }
      results.push(r);
    }
    var marker = "9@@end of scenario " + i;
    applet.writeLogEntry("9", "@@end of scenario " + i);
    waitFor(marker);
    var sent = [];
    for (var k = from; k < lines.size(); k++) {
      var l = String(lines.get(k));
      if (l !== marker) sent.push(l);
    }
    out.push({ id: sc.id, results: results, log: sent });
  }
} finally {
  server.close();
  if (sessionFile.exists()) sessionFile["delete"]();
}

// the applet's own public methods (not those it inherits from java.applet.Applet), with their signatures
var Modifier = Java.type("java.lang.reflect.Modifier");
var methods = {};
var declared = Applet.class.getDeclaredMethods();
for (var d = 0; d < declared.length; d++) {
  var dm = declared[d];
  if (!Modifier.isPublic(dm.getModifiers())) continue;
  var ps = [];
  var pt = dm.getParameterTypes();
  for (var p = 0; p < pt.length; p++) ps.push(String(pt[p].getSimpleName()));
  methods[String(dm.getName())] = { params: ps, returns: String(dm.getReturnType().getSimpleName()) };
}
var sortedMethods = {};
Object.keys(methods).sort().forEach(function (k) { sortedMethods[k] = methods[k]; });

Files.write(Paths.get(args[1]), new JString(JSON.stringify({ jvm: String(System.getProperty("java.version")), methods: sortedMethods, scenarios: out }) + "\n").getBytes("UTF-8"));
print("session oracle: " + out.length + " scenarios written to " + args[1] + (sessionFile.exists() ? " (\\lmsrte left behind!)" : ""));
