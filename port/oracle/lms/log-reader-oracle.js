/*
 * Oracle: the ORIGINAL log reader of the LMS test (org.adl.util.LogReaderThread, LogReader) under jjs (Java 8).
 *
 *   jjs -cp ../legacy/testsuite.jar oracle/lms/log-reader-oracle.js -- <out.json>      (run from port/)
 *
 * netscape.javascript.JSObject comes from the JRE's own lib/plugin.jar, which this jjs finds without help.
 * Reruns are byte-identical. The run ends with System.exit (see the end of the file).
 *
 * For each group of lines below, a fresh LogReaderThread reads them from a socket, as it read what the test
 * applet sent. Its page is a stand-in JSObject that records each string the thread evaluates; its log file is
 * a temporary file. Recorded per group: the evaluated strings, the log file's text, and whether the thread was
 * still alive after the lines (an exception it does not catch ends it). Also recorded: LogReader's own
 * writeSummaryLogInfo (what the wizard calls) and the header it writes at the top of every log file.
 *
 * What the record cannot show: the stand-in page records the string the thread hands to eval and never throws.
 * In a browser, a string that is not valid script (a text with a raw double quote) would throw a JSException
 * outside the thread's try, ending it. So "aliveAfter" here says only how the thread's own code behaves; for
 * the screen lines it is not evidence of what a browser did. No text the suite's pages send to the screen holds
 * a raw quote or backslash (oracle/lms/README.md, "The log page").
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var Thread = Java.type("java.lang.Thread");
var ServerSocket = Java.type("java.net.ServerSocket");
var Socket = Java.type("java.net.Socket");
var PrintWriter = Java.type("java.io.PrintWriter");
var OutputStreamWriter = Java.type("java.io.OutputStreamWriter");
var FileWriter = Java.type("java.io.FileWriter");
var File = Java.type("java.io.File");
var System = Java.type("java.lang.System");
var JSObject = Java.type("netscape.javascript.JSObject");
var LogReaderThread = Java.type("org.adl.util.LogReaderThread");
var LogReader = Java.type("org.adl.util.LogReader");

if (arguments.length < 1) {
  print("usage: jjs -cp testsuite.jar log-reader-oracle.js -- <out.json>");
  exit(2);
}

function recorder(list) {
  var Rec = Java.extend(JSObject, {
    eval: function (s) { list.push(String(s)); return null; },
    call: function () { return null; },
    getMember: function () { return null; },
    setMember: function () {},
    removeMember: function () {},
    getSlot: function () { return null; },
    setSlot: function () {},
  });
  return new Rec();
}

var GROUPS = [
  { id: "every type", lines: ["0info", "1WARNING: careful", "2passed", "3ERROR: failed", "4terminate", "5conformant", "6info six", "7seven", "8eight", "9other", "nno type", "12two digits", "a"] },
  { id: "screen text as sent", lines: ["4has \"quotes\"", "5back\\slash", "6<strong>bold</strong> & more", "6", "4It's"] },
  { id: "file text as sent", lines: ["2<a name=\"c1s1\">*****</a>", "0&nbsp;x", "3ERROR: \"q\" \\ b", "0"] },
  { id: "empty line ends the thread", lines: ["0before", "", "0after", "4after"] },
  { id: "ENDTHREAD ends it", lines: ["0before", "ENDTHREAD", "0after", "4after"] },
  { id: "text after ENDTHREAD-like", lines: ["ENDTHREADx", " ENDTHREAD", "0done"] },
];
// Not recorded: text outside ASCII. The original's sender and reader both used the platform's charset (on a
// Windows of its day, windows-1252), so what survived depended on the tester's machine; the port keeps the
// text as the page wrote it.

var server = new ServerSocket(0);
var out = { jvm: String(System.getProperty("java.version")), groups: [] };
for (var g = 0; g < GROUPS.length; g++) {
  var group = GROUPS[g];
  var evals = [];
  var tmp = File.createTempFile("lmsrte-log", ".htm");
  var fw = new FileWriter(tmp);
  var client = new Socket("127.0.0.1", server.getLocalPort());
  var accepted = server.accept();
  var thread = new LogReaderThread(accepted, recorder(evals), fw);
  // the platform charset, as LogWriter used (every line here is ASCII)
  var pw = new PrintWriter(new OutputStreamWriter(client.getOutputStream()), true);
  for (var i = 0; i < group.lines.length; i++) pw.println(group.lines[i]);
  // let the thread read everything it will read
  var end = System.currentTimeMillis() + 1500;
  while (System.currentTimeMillis() < end && thread.isAlive()) Thread.sleep(20);
  var alive = thread.isAlive();
  try { fw.flush(); } catch (e) { /* closed by the thread at ENDTHREAD */ }
  client.close();
  thread.join(3000);
  try { fw.close(); } catch (e) {}
  var text = new JString(Files.readAllBytes(tmp.toPath()), "UTF-8");
  tmp["delete"]();
  out.groups.push({ id: group.id, lines: group.lines, evals: evals, file: String(text), aliveAfter: alive });
}
server.close();

// LogReader.writeSummaryLogInfo, as the wizard calls it
var evals2 = [];
var reader = new LogReader();
var f = LogReader.class.getDeclaredField("jsroot");
f.setAccessible(true);
f.set(reader, recorder(evals2));
var summary = [["0", "Starting"], ["6", "six"], ["4", "The test has been \"terminated\""], ["_OTHER", "<a href=\\\"x\\\">link</a>"], ["9", ""]];
for (var s = 0; s < summary.length; s++) reader.writeSummaryLogInfo(summary[s][0], summary[s][1]);
out.summary = { calls: summary, evals: evals2 };

// the header of every log file (LogReader.setupFile)
var tmp2 = File.createTempFile("lmsrte-head", ".htm");
var fw2 = new FileWriter(tmp2);
var fwField = LogReader.class.getDeclaredField("myFileWriter");
fwField.setAccessible(true);
fwField.set(reader, fw2);
var setup = LogReader.class.getDeclaredMethod("setupFile");
setup.setAccessible(true);
setup.invoke(reader);
fw2.close();
out.header = String(new JString(Files.readAllBytes(tmp2.toPath()), "UTF-8"));
tmp2["delete"]();

Files.write(Paths.get(arguments[0]), new JString(JSON.stringify(out, null, 1) + "\n").getBytes("UTF-8"));
print("log reader oracle: " + out.groups.length + " groups written to " + arguments[0]);
// a LogReaderThread whose sender has closed never ends: readLine() returns null and its loop goes round
// again (`continue`), at full speed. Its threads are not daemons, so the run ends here.
System.exit(0);
