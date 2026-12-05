/*
 * Oracle: runs meta-data files through the ORIGINAL org.adl.testsuite.metadata.MetaDataDriver from
 * testsuite.jar, under Nashorn (jjs, Java 8), and records both message streams it produces.
 *
 *   jjs -J-Dfile.encoding=Cp1252 -J-Dhttp.proxyHost=127.0.0.1 -J-Dhttp.proxyPort=9 \
 *       -J-Dhttps.proxyHost=127.0.0.1 -J-Dhttps.proxyPort=9 \
 *       -J-Duser.language=en -J-Duser.country=US -J-Duser.timezone=UTC \
 *       -cp <testsuite.jar> oracle/md-oracle.js -- <cases.json> <out.json>
 *
 * Run it through oracle/md-oracle-run.ts, which writes the case files and starts jjs from a folder
 * holding the four XSDs. As for the Content Package test, the validating parse reads a serialized copy
 * of the document with no system id, so relative xsi:schemaLocation hints resolve against the JVM's
 * working directory. (MetaDataDriver passes its own folder to MetaDataTester as a schema location, but
 * MetaDataDOMParser ignores that argument.)
 *
 * The applet is never constructed. The driver is allocated with Unsafe.allocateInstance and the fields
 * its init() sets are filled in (tsPath, myLogWriter, messageType, buildVersion, mySchemaLocation), one
 * fresh driver per case, as the original page loads the applet once per test.
 *
 * Captured per case:
 *   applet  every (type, message) the driver sent to the suite's on-screen log (LogWriterLocal.writeMsg),
 *           raw, before the page's own escaping
 *   mdLog   the text of the <timestamp>_MD_Log.htm file the driver wrote
 *   ret     startValidateTest's return value ("true" or "false")
 * The per-case temp path is normalized to <ts> and the case folder to <dir>, so golden output does not
 * depend on where the run happened.
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var Class = Java.type("java.lang.Class");
var File = Java.type("java.io.File");
var Thread = Java.type("java.lang.Thread");
var Runnable = Java.type("java.lang.Runnable");
var CASE_TIMEOUT_MS = 20000;
var TIMESTAMP = "20030101000000";

var Driver = Java.type("org.adl.testsuite.metadata.MetaDataDriver");
var MessageType = Java.type("org.adl.util.MessageType");
var LogWriterLocal = Java.type("org.adl.util.LogWriterLocal");
var VersionHandler = Java.type("org.adl.testsuite.util.VersionHandler");

var args = arguments;
if (args.length < 2) {
  print("usage: jjs -cp testsuite.jar md-oracle.js -- <cases.json> <out.json>");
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

var sink = [];
var CapturingLog = Java.extend(LogWriterLocal, {
  writeMsg: function (type, msg) {
    sink.push([String(type), String(msg)]);
  },
});

var F = {
  tsPath: field(Driver, "tsPath"),
  msgType: field(Driver, "messageType"),
  log: field(Driver, "myLogWriter"),
  version: field(Driver, "buildVersion"),
  schemaLocation: field(Driver, "mySchemaLocation"),
};

function readAll(path) {
  return new JString(Files.readAllBytes(Paths.get(path)), "Cp1252");
}

function swap(t, from, to) {
  return t.split(from).join(to);
}

/* A folder appears plain, with doubled backslashes (the log escapes "\"), and with forward slashes. */
function normalizeDir(t, dir, name) {
  var p = String(dir);
  t = swap(t, p.replace(/\\/g, "\\\\"), name);
  t = swap(t, p, name);
  return swap(t, p.replace(/\\/g, "/"), name);
}

function normalize(s, tsDir, caseDir) {
  return normalizeDir(normalizeDir(String(s), tsDir, "<ts>"), caseDir, "<dir>");
}

var cases = JSON.parse(readAll(args[0]));
var out = [];
for (var c = 0; c < cases.length; c++) {
  var k = cases[c];
  sink = [];
  var tsPath = k.tsDir + "\\";
  new File(k.tsDir).mkdirs();
  var d = U.allocateInstance(Driver.class);
  F.tsPath.set(d, new JString(tsPath));
  F.msgType.set(d, new MessageType());
  F.log.set(d, U.allocateInstance(CapturingLog.class));
  F.version.set(d, new VersionHandler());
  F.schemaLocation.set(d, new JString(k.schemaLocation));
  var rec = { id: k.id, ret: null, thr: null, applet: null, mdLog: null };
  // Some inputs make the original loop forever (Xerces with continue-after-fatal-error). Each case runs
  // on its own thread; one that has not returned after CASE_TIMEOUT_MS is stopped and recorded as
  // thr "TIMEOUT", with whatever it had logged by then.
  var worker = new Thread(new Runnable(function () {
    try {
      rec.ret = String(d.startValidateTest(new JString(k.testType), new JString(k.fileArg), new JString(TIMESTAMP)));
    } catch (e) {
      rec.thr = String(e);
    }
  }));
  worker.setDaemon(true);
  worker.start();
  worker.join(CASE_TIMEOUT_MS);
  if (worker.isAlive()) {
    worker.stop();
    worker.join(5000);
    // a worker that survived would keep writing into the next case's record: stop the whole run instead
    if (worker.isAlive()) {
      print("md-oracle: case " + k.id + " timed out and its thread did not stop; output would not be trustworthy");
      exit(3);
    }
    rec.ret = null;
    rec.thr = "TIMEOUT";
  }
  rec.applet = sink.map(function (m) { return [m[0], normalize(m[1], k.tsDir, k.caseDir)]; });
  var logFile = new File(tsPath + "MDLogs\\" + TIMESTAMP + "_MD_Log.htm");
  rec.mdLog = logFile.isFile() ? normalize(readAll(String(logFile.getPath())), k.tsDir, k.caseDir) : null;
  out.push(rec);
}
Files.write(Paths.get(args[1]), new JString(JSON.stringify(out, null, 1)).getBytes("UTF-8"));
print("md-oracle: " + out.length + " cases written to " + args[1]);
