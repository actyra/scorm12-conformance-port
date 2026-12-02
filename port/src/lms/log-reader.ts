/**
 * The log page of the LMS Run-Time Environment test: what became of each log line.
 *
 * Ported from org.adl.util.LogReader and LogReaderThread (testsuite.jar) and the log page remoteLog.htm. The
 * evidence and the findings are in oracle/lms/README.md, "The log page"; log-reader-golden.json is what the
 * original Java classes did, and the test also runs remoteLog.htm's own writeLogEntry against logPageEntry.
 *
 * Two paths reach the screen:
 *  - the wizard calls the log page's applet directly (LogReader.writeSummaryLogInfo): every type is shown;
 *  - the SCOs' lines arrive over one connection and are routed (LogReaderThread): types 4, 5 and 6 are shown
 *    (6 as 0), every other type goes only to the log file.
 * Both reach the page as a string the applet evaluates, writeLogEntry("<type>", "<text>"), with the text
 * unescaped. No DOM here: the console renders what these functions return.
 */

/** the line separator PrintWriter.println added on the Windows machines the suite ran on */
export const LINE_SEPARATOR = "\r\n";

/**
 * What BufferedReader.readLine read from what was sent: each println adds the separator, and lines end at
 * \r\n, \r or \n. So a text holding a line break arrives as two lines, and a text ending in \r adds an
 * empty line.
 */
export function readLines(sent: readonly string[]): string[] {
  const out = sent.map((l) => l + LINE_SEPARATOR).join("").split(/\r\n|\r|\n/);
  out.pop();
  return out;
}

/** the string the log page's applet evaluated for one screen line (LogReader / LogReaderThread.writeSummaryLogInfo) */
export function summaryEval(type: string, text: string): string {
  return 'writeLogEntry("' + (type === "6" ? "0" : type) + '", "' + text + '")';
}

/** one line as the reader routed it */
export type Routed =
  | { kind: "screen"; sentType: string; evalSource: string }
  | { kind: "file"; sentType: string; text: string; html: string };

/** why the reader thread stopped reading */
export type StopReason = "ENDTHREAD" | "empty line";

/**
 * Routes one line as LogReaderThread.run did. Returns the reason the thread stops instead, for "ENDTHREAD"
 * (it breaks out of its loop) and for "" (string.substring(0, 1) throws StringIndexOutOfBoundsException,
 * which nothing catches).
 */
export function routeLine(line: string): Routed | StopReason {
  if (line === "ENDTHREAD") return "ENDTHREAD";
  if (line === "") return "empty line";
  const type = line.substring(0, 1);
  const text = line.substring(1);
  if (type === "6" || type === "4" || type === "5") return { kind: "screen", sentType: type, evalSource: summaryEval(type, text) };
  return { kind: "file", sentType: type, text, html: transformMessage(type, text) };
}

/** what the reader made of everything the SCOs sent, in order */
export interface ReaderRun {
  /** the lines read before the thread stopped (all of them if it did not) */
  read: Routed[];
  /** where and why the thread stopped; null if it read every line */
  stop: { line: number; reason: StopReason } | null;
  /** the lines after the stop, which the original never read (not the stopping line itself) */
  unread: string[];
}

export function runReader(sent: readonly string[]): ReaderRun {
  const lines = readLines(sent);
  const read: Routed[] = [];
  for (let i = 0; i < lines.length; i++) {
    const r = routeLine(lines[i]!);
    if (typeof r === "string") return { read, stop: { line: i, reason: r }, unread: lines.slice(i + 1) };
    read.push(r);
  }
  return { read, stop: null, unread: [] };
}

/**
 * One line of the log file, as LogReaderThread.transformMessage wrote it, for a line routeLine sent to the
 * file. Types 4, 5 and 6 never reach it (they go to the screen), so the original's branches for 4 and 5 (the
 * stop icon, and ADL's trademark image) can never run and are left out.
 */
export function transformMessage(type: string, text: string): string {
  const icon = (name: string, color: string): string =>
    '     <img src="../../../images/' + name + '">     <font style="font-size:15px;" color="' + color + '">';
  let s: string;
  if (type === "0") s = icon("smallinfo.gif", "blue");
  else if (type === "1") s = icon("smallwarning.gif", "darkorange");
  else if (type === "2") s = icon("smallcheck.gif", "green");
  else if (type === "3") s = icon("smallxuser.gif", "red");
  else s = '     <font style="font-size:15px;" color="black">';
  return s + "&nbsp;&nbsp;&nbsp;" + text + "</font><br/>";
}

/** the start of every log file (LogReader.setupFile); the lines follow it, after its closing </html> */
export const LOG_FILE_HEADER =
  '<html><head><title>SCORM Conformance Test Suite LMS RTE Test Log</title></head><body><center>' +
  '<h1>SCORM Conformance Test Suite</h1><h3>LMS Run-Time Environment Test Suite Test Results</h3>' +
  '<table border="0" cellpadding="5" cellspacing="5"><tr><td valign="top">Course 1 Results<br>' +
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '&nbsp&nbsp&nbsp&nbsp&nbsp;<a href="#c1s' + n + '">SCO ' + n + ' Results</a><br>').join("") +
  '</td><td valign="top">Course 2 Results<br>' +
  [1, 2, 3].map((n) => '&nbsp&nbsp&nbsp&nbsp&nbsp;<a href="#c2s' + n + '">SCO ' + n + ' Results</a><br>').join("") +
  '</td><td valign="center"></td></tr></table></center><br><hr></html>';

/** the log file's name: LogReader.setLogFileName(date) */
export function logFileName(date: string): string {
  return date + "_LMSRTE_Log.htm";
}

/**
 * The date part the wizard builds (LMSRTEInstructions.htm, startTest): year, month, day, hours, minutes and
 * seconds run together with no padding. The year is IE's getYear(), which gives the full year outside
 * 1900-1999; other browsers give the year minus 1900, so the port computes IE's value.
 */
export function wizardLogDate(d: Date): string {
  return String(ieGetYear(d)) + String(d.getMonth() + 1) + String(d.getDate()) + String(d.getHours()) + String(d.getMinutes()) + String(d.getSeconds());
}

/** Internet Explorer's Date.prototype.getYear: the year minus 1900 for 1900-1999, else the full year */
export function ieGetYear(d: Date): number {
  const y = d.getFullYear();
  return y >= 1900 && y <= 1999 ? y - 1900 : y;
}

/**
 * What a browser's eval made of a screen line: the two string literals of writeLogEntry("<type>", "<text>"),
 * decoded as JavaScript decodes them. Returns null when the source is not that call with two well-formed
 * literals: then eval would have thrown (a raw double quote in the text ends the literal early), and the
 * original showed nothing for the line.
 *
 * Decoded as today's engines decode it, the reference the test holds this to. One difference from IE's engine:
 * a raw line or paragraph separator (U+2028, U+2029) is allowed in a string literal since ES2019, where IE
 * treated it as a line break and threw. Only a tester typing one into the product name could send it.
 */
export function decodeEval(src: string): { type: string; text: string } | null {
  const m = /^writeLogEntry\("((?:[^"\\\r\n]|\\[\s\S])*)", "((?:[^"\\\r\n]|\\[\s\S])*)"\)$/.exec(src);
  if (m === null) return null;
  const type = decodeLiteralBody(m[1]!);
  const text = decodeLiteralBody(m[2]!);
  return type === null || text === null ? null : { type, text };
}

/** the value of a double-quoted JavaScript string literal's body, in sloppy mode (as eval runs); null if malformed */
function decodeLiteralBody(body: string): string | null {
  let out = "";
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c !== "\\") {
      out += c;
      continue;
    }
    const e = body[++i];
    if (e === undefined) return null;
    switch (e) {
      case "n": out += "\n"; break;
      case "r": out += "\r"; break;
      case "t": out += "\t"; break;
      case "b": out += "\b"; break;
      case "f": out += "\f"; break;
      case "v": out += "\v"; break;
      case "\r":
        if (body[i + 1] === "\n") i++;
        break; // a line continuation adds nothing
      case "\n":
        break;
      case "x": {
        const h = body.slice(i + 1, i + 3);
        if (!/^[0-9a-fA-F]{2}$/.test(h)) return null;
        out += String.fromCharCode(parseInt(h, 16));
        i += 2;
        break;
      }
      case "u": {
        if (body[i + 1] === "{") {
          const close = body.indexOf("}", i + 2);
          const h = close < 0 ? "" : body.slice(i + 2, close);
          if (!/^[0-9a-fA-F]+$/.test(h) || parseInt(h, 16) > 0x10ffff) return null;
          out += String.fromCodePoint(parseInt(h, 16));
          i = close;
        } else {
          const h = body.slice(i + 1, i + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(h)) return null;
          out += String.fromCharCode(parseInt(h, 16));
          i += 4;
        }
        break;
      }
      default:
        if (e >= "0" && e <= "7") {
          // legacy octal escape (sloppy mode): up to three digits, value at most 0o377
          let digits = e;
          const max = e <= "3" ? 3 : 2;
          while (digits.length < max && body[i + 1] !== undefined && body[i + 1]! >= "0" && body[i + 1]! <= "7") digits += body[++i];
          out += String.fromCharCode(parseInt(digits, 8));
        } else if (e.charCodeAt(0) === 0x2028 || e.charCodeAt(0) === 0x2029) {
          // a line continuation at a line or paragraph separator adds nothing
        } else if (e === "8" || e === "9") {
          out += e; // \8 and \9 are the digits themselves in sloppy mode
        } else {
          out += e; // any other escaped character is itself
        }
    }
  }
  return out;
}

/** the images the log page shows; the port does not ship ADL's trademark image (type 5), so it may be null */
export interface LogPageImages {
  info: string; warning: string; check: string; xuser: string; stop: string; adl: string | null;
}

/** remoteLog.htm's own paths, relative to the suite's folder */
export const ORIGINAL_LOG_PAGE_IMAGES: LogPageImages = {
  info: "images/smallinfo.gif", warning: "images/smallwarning.gif", check: "images/smallcheck.gif",
  xuser: "images/smallxuser.gif", stop: "images/smallstop.gif", adl: "../images/adl_tm_24x16.jpg",
};

/**
 * The HTML the log page added for one entry (remoteLog.htm, writeLogEntry). Its tests are `type == 0` ...
 * `type == 5` against a string, so they compare as numbers: "" counts as 0, and "_OTHER" (outputLogFileRef)
 * and "9" fall to the default.
 */
export function logPageEntry(type: string, msg: string, images: LogPageImages = ORIGINAL_LOG_PAGE_IMAGES): string {
  const n = Number(type); // what `type == 0` compares when type is a string
  const font = (color: string): string => '     <font style="font-size:15px;" color="' + color + '">';
  const img = (src: string | null): string => (src === null ? "" : '     <img src="' + src + '">');
  let s: string;
  if (n === 0) s = img(images.info) + font("blue");
  else if (n === 1) s = img(images.warning) + font("darkorange");
  else if (n === 2) s = img(images.check) + font("green");
  else if (n === 3) s = img(images.xuser) + font("red");
  else if (n === 4) s = img(images.stop) + font("red");
  else if (n === 5) s = img(images.adl) + font("purple");
  else s = font("black");
  return s + "&nbsp;&nbsp;&nbsp;" + msg + "</font>" + "<br>";
}
