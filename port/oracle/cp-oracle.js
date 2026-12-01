/*
 * Oracle: runs content packages through the ORIGINAL org.adl.testsuite.contentpackage.ContentPackageDriver
 * from testsuite.jar, under Nashorn (jjs, Java 8), and records both message streams it produces.
 *
 *   jjs -J-Dfile.encoding=Cp1252 -J-Dhttp.proxyHost=127.0.0.1 -J-Dhttp.proxyPort=9 \
 *       -cp <testsuite.jar> oracle/cp-oracle.js -- <cases.json> <out.json>
 *
 * Run it through oracle/cp-oracle-run.ts, which writes the case folders and starts jjs from a folder
 * holding the four XSDs. That folder matters: the validating parse reads a serialized copy of the
 * manifest with no system id, so relative xsi:schemaLocation hints resolve against the JVM's working
 * directory (the original installer put the XSDs on the Desktop for this reason).
 *
 * The applet is never constructed. The driver is allocated with Unsafe.allocateInstance and the fields
 * its init() sets are filled in (tsPath, cpTester, messageType, myLogWriter), one fresh driver per case:
 * the original page loads the applet once per test, and ContentPackageTester keeps state (minimum,
 * tsParent) that is never reset. jsroot (the page's window, which init() takes from JSObject.getWindow) is
 * a stub that records each call; only the "media" and "pif" test types call it (addTestSCO).
 *
 * Captured per case:
 *   applet  every (type, message) the driver sent to the suite's on-screen log (LogWriterLocal.writeMsg),
 *           raw, before the page's own escaping
 *   cpLog   the text of the CP_Log.htm file the driver wrote
 *   ret     startValidateTest's return value
 * and, for "media" and "pif" only, what ContentPackageInstructions.htm's validate() does next:
 *   returnedAt  how many applet messages there were when startValidateTest returned
 *   scoCount    getSCOCount()
 *   jsCalls     every jsroot.call(name, args) as [name, args...]
 *   sco         the value then passed to setSCOConformance: true when no SCO was found (the page skips
 *               the SCO test), otherwise the case's scoVerdict (the SCO test's outcome, which the page
 *               computes from the interactive SCO runs); null when the case gives none
 *   mdLogs      every MD_<n>_Log.htm the run wrote, as [name, text]
 * The timestamped log folder is normalized to Log_<time>, the per-case temp path to <ts> and the
 * package folder to <pkg> (so golden output does not depend on where the run happened).
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var Class = Java.type("java.lang.Class");
var File = Java.type("java.io.File");
var Thread = Java.type("java.lang.Thread");
var Runnable = Java.type("java.lang.Runnable");
var CASE_TIMEOUT_MS = 20000;

var Driver = Java.type("org.adl.testsuite.contentpackage.ContentPackageDriver");
var Tester = Java.type("org.adl.testsuite.contentpackage.ContentPackageTester");
var MessageType = Java.type("org.adl.util.MessageType");
var LogWriterLocal = Java.type("org.adl.util.LogWriterLocal");

var args = arguments;
if (args.length < 2) {
  print("usage: jjs -cp testsuite.jar cp-oracle.js -- <cases.json> <out.json>");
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

var jsCalls = [];
var WindowStub = Java.extend(Java.type("netscape.javascript.JSObject"), {
  call: function (name, args) {
    var row = [String(name)];
    for (var i = 0; args !== null && i < args.length; i++) row.push(String(args[i]));
    jsCalls.push(row);
    return null;
  },
});

var F = {
  jsroot: field(Driver, "jsroot"),
  tsPath: field(Driver, "tsPath"),
  tester: field(Driver, "cpTester"),
  msgType: field(Driver, "messageType"),
  log: field(Driver, "myLogWriter"),
  testType: field(Driver, "testType"),
  pifType: field(Driver, "pifType"),
};

function readAll(path) {
  return new JString(Files.readAllBytes(Paths.get(path)), "Cp1252");
}

function findLog(dir) {
  var top = new File(dir);
  var kids = top.listFiles();
  if (kids === null) return null;
  for (var i = 0; i < kids.length; i++) {
    if (kids[i].isDirectory() && String(kids[i].getName()).indexOf("Log_") === 0) {
      var f = new File(kids[i], "CP_Log.htm");
      if (f.isFile()) return String(f.getPath());
    }
  }
  return null;
}

/* every MD_<n>_Log.htm in the run's Log_ folder, sorted by name */
function findMdLogs(dir) {
  var out = [];
  var top = new File(dir);
  var kids = top.listFiles();
  if (kids === null) return out;
  for (var i = 0; i < kids.length; i++) {
    if (!kids[i].isDirectory() || String(kids[i].getName()).indexOf("Log_") !== 0) continue;
    var logs = kids[i].listFiles();
    for (var j = 0; j < logs.length; j++) {
      var name = String(logs[j].getName());
      if (/^MD_\d+_Log\.htm$/.test(name)) out.push([name, String(logs[j].getPath())]);
    }
  }
  out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  return out;
}

/*
 * Every folder and file under dir, as [path relative to dir with "/" separators (a folder ends in "/"),
 * size in bytes (-1 for a folder), sha256 hex ("" for a folder)], sorted by path. Names are as Windows
 * stores them (the case of whoever created them first). skip(rel) leaves a path, and all below it, out.
 */
var MessageDigest = Java.type("java.security.MessageDigest");
function listTree(dir, skip) {
  var out = [];
  function hex(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += ((bytes[i] & 0xff) + 0x100).toString(16).substring(1);
    return s;
  }
  function walk(f, rel) {
    var kids = f.listFiles();
    if (kids === null) return;
    for (var i = 0; i < kids.length; i++) {
      var name = rel + String(kids[i].getName());
      if (kids[i].isDirectory()) {
        if (skip && skip(name + "/")) continue;
        out.push([name + "/", -1, ""]);
        walk(kids[i], name + "/");
      } else {
        if (skip && skip(name)) continue;
        var bytes = Files.readAllBytes(kids[i].toPath());
        out.push([name, bytes.length, hex(MessageDigest.getInstance("SHA-256").digest(bytes))]);
      }
    }
  }
  walk(new File(dir), "");
  out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  return out;
}

function swap(t, from, to) {
  return t.split(from).join(to);
}

/* The package folder appears plain, with doubled backslashes, and with forward slashes. */
function normalize(s, tsPath, pkgDir) {
  var t = String(s);
  var a = String(tsPath);
  t = swap(swap(t, a, "<ts>\\"), a.replace(/\\/g, "/"), "<ts>/");
  var p = String(pkgDir);
  t = swap(t, p.replace(/\\/g, "\\\\"), "<pkg>");
  t = swap(t, p, "<pkg>");
  t = swap(t, p.replace(/\\/g, "/"), "<pkg>");
  return t.replace(/Log_\d{14}/g, "Log_<time>");
}

var cases = JSON.parse(readAll(args[0]));
var out = [];
for (var c = 0; c < cases.length; c++) {
  var k = cases[c];
  sink = [];
  var tsPath = k.tsDir + "\\";
  new File(k.tsDir).mkdirs();
  // a "media" or "pif" case states what the page's SCO test concluded, if any SCO is found
  if (k.scoVerdict === undefined) k.scoVerdict = null;
  var d = U.allocateInstance(Driver.class);
  F.tsPath.set(d, new JString(tsPath));
  F.tester.set(d, new Tester());
  F.msgType.set(d, new MessageType());
  F.log.set(d, U.allocateInstance(CapturingLog.class));
  F.testType.set(d, new JString(""));
  F.pifType.set(d, new JString(""));
  jsCalls = [];
  F.jsroot.set(d, new WindowStub());
  var page = k.testType !== "manifest";
  var rec = { id: k.id, ret: null, thr: null, applet: null, cpLog: null };
  if (page) {
    rec.returnedAt = null;
    rec.scoCount = null;
    rec.jsCalls = null;
    rec.sco = null;
    rec.mdLogs = null;
  }
  // Some inputs make the original loop forever (Xerces with continue-after-fatal-error). Each case runs
  // on its own thread; one that has not returned after CASE_TIMEOUT_MS is stopped and recorded as
  // thr "TIMEOUT", with whatever it had logged by then.
  var worker = new Thread(new Runnable(function () {
    try {
      rec.ret = d.startValidateTest(new JString(k.manifestPath), new JString(k.testType), new JString(k.pifType)) ? "true" : "false";
      if (page) {
        // ContentPackageInstructions.htm validate(), after startValidateTest returns
        rec.returnedAt = sink.length;
        rec.scoCount = d.getSCOCount();
        var verdict = rec.scoCount === 0 ? true : k.scoVerdict;
        if (verdict === true || verdict === false) {
          rec.sco = verdict;
          d.setSCOConformance(verdict);
        }
      }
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
      print("cp-oracle: case " + k.id + " timed out and its thread did not stop; output would not be trustworthy");
      exit(3);
    }
    rec.ret = null;
    rec.thr = "TIMEOUT";
  }
  rec.applet = sink.map(function (m) { return [m[0], normalize(m[1], k.tsDir, k.pkgDir)]; });
  var logPath = findLog(k.tsDir);
  rec.cpLog = logPath === null ? null : normalize(readAll(logPath), k.tsDir, k.pkgDir);
  if (page) {
    rec.jsCalls = jsCalls.map(function (row) { return row.map(function (s) { return normalize(s, k.tsDir, k.pkgDir); }); });
    rec.mdLogs = findMdLogs(k.tsDir).map(function (e) { return [e[0], normalize(readAll(e[1]), k.tsDir, k.pkgDir)]; });
  }
  if (k.testType === "pif") {
    // what ContentPackageHandler.extract() left on disk: PackageImport\, and anything else it wrote in
    // this case's own folder (the parent of tsDir), the logs aside
    rec.extracted = listTree(k.tsDir + "\\PackageImport", null);
    rec.outside = listTree(new File(k.tsDir).getParent(), function (rel) {
      return rel.indexOf("tempdir/PackageImport/") === 0 || /^tempdir\/Log_\d{14}\//.test(rel);
    }).filter(function (row) { return row[0] !== "tempdir/"; });
  }
  out.push(rec);
}
Files.write(Paths.get(args[1]), new JString(JSON.stringify(out, null, 1)).getBytes("UTF-8"));
print("cp-oracle: " + out.length + " cases written to " + args[1]);
