/**
 * org.adl.testsuite.metadata.MetaDataDriver.startValidateTest (its PrivilegedMetaSave.run), ported
 * exactly: the two message streams the original produces and the string it returns.
 *
 *   applet  every (type, message) sent to the suite's on-screen log (LogWriterLocal.writeMsg), raw;
 *           types are the driver's _INFO.._OTHER strings as numbers
 *   mdLog   the text of <tsPath>MDLogs\<timestamp>_MD_Log.htm as written through a Cp1252 FileWriter
 *   ret     "true" or "false"
 *
 * Quirks kept:
 *   - the on-screen stream and the log file differ: the version line and the log link go only to the
 *     screen; "The following errors were encountered:" and the reported messages go only to the file
 *   - reported messages go through makeReadyForPrint (HTML escaping, "[" "]" "'" as character
 *     references, and every backslash doubled), the file name on screen too
 *   - "package" skips the mandatory and optional checks, and a valid package gets no verdict line but
 *     returns "true"
 *   - a document that is not well-formed still prints "Meta-data is not valid against the Schema"
 *   - the optional verdict: optional elements not used makes the optional result false, and an optional
 *     failure that was used makes the mandatory result false as well
 *   - any exception inside run() is caught (printStackTrace) and the result is "false"; the log file is
 *     then never closed, so it holds only what the FileWriter's 8192-byte encoder buffer had already
 *     pushed out (whole buffers). In the corpus every such case stops long before 8192 bytes, so the file
 *     is empty; a longer one would depend on the byte length of the paths written before it
 */
import { MessageType, type Message } from "../cp/messages.ts";
import { throughCp1252 } from "../cp/cp1252.ts";
import { JavaThrowable, XercesHang, XercesNotModeled } from "../cp/xerces/java.ts";
import { eqIgnoreCase } from "../datamodel/errors.ts";
import { JavaException } from "../java/runtime.ts";
import { SUITE_VERSION } from "../sco-rte/driver.ts";
import { MetaDataTester, type MdHost } from "./parser.ts";

export const _INFO = 0;
export const _WARNING = 1;
export const _PASSED = 2;
export const _FAILED = 3;
export const _TERMINATE = 4;
export const _CONFORMANT = 5;
export const _OTHER = 9;

export interface MdRun {
  /** startValidateTest's return value; null when the original never returns (see hang) */
  ret: "true" | "false" | null;
  /** the input makes the original loop forever (the oracle records thr "TIMEOUT") */
  hang: boolean;
  /** the Java exception class run() caught, if any (printed only to the console in the original) */
  caught: string | null;
  applet: [number, string][];
  mdLog: string;
}

export interface MdRunOptions {
  /** testType as the page passes it: "asset", "sco", "contentaggregation" or "package" */
  testType: string;
  /** the file name as typed */
  fileArg: string;
  /** the 14-digit timestamp the page passes */
  timestamp: string;
  /** the driver's tsPath: <page folder>\tempdir\ (with the trailing backslash) */
  tsPath: string;
  host: MdHost;
}

/** MetaDataDriver.replace: every occurrence, scanning on past each replacement. */
function replace(s: string, from: string, to: string): string {
  let n = 0;
  let i: number;
  while ((i = s.indexOf(from, n)) !== -1) {
    s = s.substring(0, i) + to + s.substring(i + from.length);
    n = i + to.length;
  }
  return s;
}

export function makeReadyForPrint(s: string): string {
  let t = replace(s, "&", "&amp;");
  t = replace(t, '"', "&quot;");
  t = replace(t, "<", "&lt;");
  t = replace(t, ">", "&gt;");
  t = replace(t, "[", "&#91;");
  t = replace(t, "]", "&#93;");
  t = replace(t, "'", "&#39;");
  t = replace(t, "\\", "\\\\");
  return t;
}

function logLine(n: number, s: string): string {
  let p = "";
  p =
    n === 0
      ? p + '     <img src="../../../images/smallinfo.gif">     <font style="font-size:15px;" color="blue">'
      : n === 1
        ? p + '     <img src="../../../images/smallwarning.gif">     <font style="font-size:15px;" color="darkorange"> WARNING:'
        : n === 2
          ? p + '     <img src="../../../images/smallcheck.gif">     <font style="font-size:15px;" color="green">'
          : n === 3
            ? p + '     <img src="../../../images/smallxuser.gif">     <font style="font-size:15px;" color="red"> ERROR:'
            : n === 4
              ? p + '     <img src="../../../images/smallstop.gif">     <font style="font-size:15px;" color="red"> ERROR:'
              : n === 5
                ? p + '     <img src="../../../../images/adl_tm_24x16.jpg">     <font style="font-size:15px;" color="purple">'
                : p + '     <font style="font-size:15px;" color="black">';
  p = p + "&nbsp;&nbsp;&nbsp;" + s + "</font>";
  return p + "<br>\n";
}

/** A FileWriter on the log file: written text, and whether close() was reached. */
class LogFile {
  text = "";
  closed = false;
  write(s: string): void {
    this.text += s;
  }
  /** what the file holds: everything once closed; otherwise only the encoder's full 8192-byte buffers */
  contents(): string {
    const t = throughCp1252(this.text);
    if (this.closed) return t;
    // Cp1252 is one byte per char after the round trip (a surrogate pair is already one "?")
    return t.slice(0, Math.floor(t.length / 8192) * 8192);
  }
}

/** Throwables the driver's catch (Exception) takes; anything else is a defect of the port and propagates. */
function isJavaException(e: unknown): string | null {
  if (e instanceof JavaException && e.isA("Exception")) return e.javaClass;
  if (e instanceof JavaThrowable && e.isA("Exception")) return e.javaClass;
  return null;
}

export function startValidateTest(o: MdRunOptions): MdRun {
  const applet: [number, string][] = [];
  const file = new LogFile();
  const out: MdRun = { ret: "true", hang: false, caught: null, applet, mdLog: "" };
  const writeMsg = (t: number, m: string) => applet.push([t, m]);
  const logMessage = (n: number, s: string) => file.write(logLine(n, s));
  const reportMessages = (msgs: readonly Message[]) => {
    for (const m of msgs) logMessage(m.type, makeReadyForPrint(m.text));
  };
  try {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let result: "true" | "false" = "true";
    const logPath = o.tsPath + "MDLogs\\" + o.timestamp + "_MD_Log.htm";
    // new FileWriter(file) after mkdirs: the file exists (empty) from here on
    file.write("<head>\n");
    file.write('<meta http-equiv="expires" content="Tue, 20 Aug 1999 01:00:00 GMT">\n');
    file.write('<meta http-equiv="Pragma" content="no-cache">\n');
    file.write("<title>Meta-data Test Log</title>\n");
    file.write("</head>\n");
    file.write("<body>\n");
    writeMsg(_INFO, "Starting " + SUITE_VERSION.jar + "<br />");
    const shownName = makeReadyForPrint(o.fileArg);
    writeMsg(_INFO, "Processing Meta-data: " + shownName);
    logMessage(MessageType.INFO, "Processing Meta-data: " + shownName);
    const link = '<a href=\\"' + replace(logPath, "\\", "/") + '\\" target=\\"_blank\\">Click here to view complete meta-data test log </a><br>';
    writeMsg(_OTHER, link);
    writeMsg(_OTHER, "<br/>***************************************");
    logMessage(MessageType.OTHER, "<br/>***************************************");
    writeMsg(_INFO, "Checking Meta-data for Minimum Conformance");
    logMessage(MessageType.INFO, "Checking Meta-data for Minimum Conformance");
    writeMsg(_INFO, "Checking Meta-data for well-formedness...");
    logMessage(MessageType.INFO, "Checking Meta-data for well-formedness...");
    writeMsg(_OTHER, "***************************************");
    logMessage(MessageType.OTHER, "***************************************");
    const tester = new MetaDataTester(o.testType, o.fileArg, o.host);
    let messages = tester.getMessages(false);
    if (messages.length > 0) {
      writeMsg(_FAILED, "Meta-data has errors with well-formedness");
      logMessage(MessageType.FAILED, "Meta-data has errors with well-formedness");
      logMessage(MessageType.FAILED, "The following errors were encountered:");
      reportMessages(messages);
    } else {
      writeMsg(_PASSED, "Meta-data is well-formed<br/><br/>");
      logMessage(MessageType.PASSED, "Meta-data is well-formed<br/><br/>");
    }
    tester.clearMessages();
    let bl5 = false;
    if (tester.isWellFormed()) {
      writeMsg(_OTHER, "***************************************");
      logMessage(MessageType.OTHER, "***************************************");
      writeMsg(_INFO, "Validating Meta-data against Schema...");
      logMessage(MessageType.INFO, "Validating Meta-data against Schema...");
      writeMsg(_OTHER, "***************************************");
      logMessage(MessageType.OTHER, "***************************************");
      bl5 = tester.validate();
    }
    const isPackage = eqIgnoreCase(o.testType, "package");
    if (bl5) {
      writeMsg(_PASSED, "Meta-data is valid against the Schema<br/><br/>");
      logMessage(MessageType.PASSED, "Meta-data is valid against the Schema<br/><br/>");
      tester.clearMessages();
      if (!isPackage) {
        writeMsg(_OTHER, "<br>*******************************************");
        logMessage(MessageType.OTHER, "<br>*******************************************");
        writeMsg(_INFO, "Checking Meta-data for Mandatory Elements...");
        logMessage(MessageType.INFO, "Checking Meta-data for Mandatory Elements...");
        writeMsg(_OTHER, "*******************************************");
        logMessage(MessageType.OTHER, "*******************************************");
        if ((bl = tester.verifyMandatory())) {
          messages = tester.getMessages(false);
          reportMessages(messages);
          writeMsg(_PASSED, "Meta-data contains all mandatory elements<br/><br/>");
          logMessage(MessageType.PASSED, "Meta-data contains all mandatory elements<br/><br/>");
        } else {
          bl = false;
          messages = tester.getMessages(false);
          reportMessages(messages);
          writeMsg(_FAILED, "Meta-data contains errors with mandatory elements<br/><br/>");
          logMessage(MessageType.FAILED, "Meta-data contains errors with mandatory elements<br/><br/>");
        }
        tester.clearMessages();
        writeMsg(_OTHER, "<br>*******************************************");
        logMessage(MessageType.OTHER, "<br>*******************************************");
        writeMsg(_INFO, "Checking Meta-data for Optional Elements...");
        logMessage(MessageType.INFO, "Checking Meta-data for Optional Elements...");
        writeMsg(_OTHER, "*******************************************");
        logMessage(MessageType.OTHER, "*******************************************");
        bl2 = tester.verifyOptional();
        bl3 = tester.isOptionalNotUsed();
        if (bl3) {
          writeMsg(_PASSED, "Meta-data did not use optional elements<br/><br/>");
          logMessage(MessageType.PASSED, "Meta-data did not use optional elements<br/><br/>");
        } else if (bl2) {
          messages = tester.getMessages(false);
          reportMessages(messages);
          writeMsg(_PASSED, "Meta-data used optional elements correctly<br/><br/>");
          logMessage(MessageType.PASSED, "Meta-data used optional elements correctly<br/><br/>");
        } else {
          bl2 = false;
          messages = tester.getMessages(false);
          reportMessages(messages);
          writeMsg(_FAILED, "Meta-data has errors with optional elements<br/><br/>");
          logMessage(MessageType.FAILED, "Meta-data has errors with optional elements<br/><br/>");
        }
        tester.clearMessages();
      }
      writeMsg(_OTHER, "<br>*******************************************");
      logMessage(MessageType.OTHER, "<br>*******************************************");
      writeMsg(_INFO, "Checking Meta-data for Extension Elements...");
      logMessage(MessageType.INFO, "Checking Meta-data for Extension Elements...");
      writeMsg(_OTHER, "*******************************************");
      logMessage(MessageType.OTHER, "*******************************************");
      bl4 = tester.isExtensionsUsed();
      if (!bl4) {
        writeMsg(_PASSED, "Extension element(s) have not been used<br/><br/>");
        logMessage(MessageType.PASSED, "Extension element(s) have not been used<br/><br/>");
      } else {
        writeMsg(_PASSED, "Extension element(s) have been used<br/><br/>");
        logMessage(MessageType.PASSED, "Extension element(s) have been used<br/><br/>");
      }
    } else {
      bl = false;
      bl2 = false;
      messages = tester.getMessages(false);
      reportMessages(messages);
      writeMsg(_FAILED, "Meta-data is not valid against the Schema<br/><br/>");
      logMessage(MessageType.FAILED, "Meta-data is not valid against the Schema<br/><br/>");
    }
    writeMsg(_OTHER, "*******************************************");
    logMessage(MessageType.OTHER, "*******************************************");
    writeMsg(_OTHER, "*******************************************");
    logMessage(MessageType.OTHER, "*******************************************");
    if (!isPackage) {
      if (!bl3 && !bl2) bl = false;
      if (bl3) bl2 = false;
    }
    if (!isPackage) {
      if (bl && bl2 && bl4) {
        writeMsg(_CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Optional + Extensions Conformant");
        logMessage(MessageType.CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Optional + Extensions Conformant");
        result = "true";
      } else if (bl && bl2) {
        writeMsg(_CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Optional Conformant");
        logMessage(MessageType.CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Optional Conformant");
        result = "true";
      } else if (bl && bl4) {
        writeMsg(_CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Extensions Conformant");
        logMessage(MessageType.CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Extensions Conformant");
        result = "true";
      } else if (bl) {
        writeMsg(_CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 Conformant");
        logMessage(MessageType.CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 Conformant");
        result = "true";
      } else {
        writeMsg(_TERMINATE, "The Meta-data is Non-Conformant.");
        logMessage(MessageType.TERMINATE, "The Meta-data is Non-Conformant.");
        result = "false";
      }
    } else if (!bl5) {
      writeMsg(_TERMINATE, "The Meta-data is Non-Conformant.");
      logMessage(MessageType.TERMINATE, "The Meta-data is Non-Conformant.");
      result = "false";
    }
    // AuditorIndicator.OFF is true in the shipped jar
    writeMsg(_OTHER, "");
    logMessage(MessageType.OTHER, "");
    writeMsg(_INFO, "Successful outcome of this test does not constitute ADL Certification unless the test was conducted by an ADL Accredited Auditor.");
    logMessage(MessageType.INFO, "Successful outcome of this test does not constitute ADL Certification unless the test was conducted by an ADL Accredited Auditor.");
    file.write("</body>\n");
    file.closed = true;
    out.ret = result;
  } catch (e) {
    if (e instanceof XercesHang) {
      out.ret = null;
      out.hang = true;
      // the oracle stops the thread; the unclosed file holds no full buffer at that point in the corpus
      out.mdLog = file.contents();
      return out;
    }
    if (e instanceof XercesNotModeled) throw e;
    const cls = isJavaException(e);
    if (cls === null) throw e;
    out.ret = "false";
    out.caught = cls;
  }
  out.mdLog = file.contents();
  return out;
}
