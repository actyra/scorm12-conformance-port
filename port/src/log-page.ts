/**
 * The original suite's on-screen log, for the SCO, Meta-data and Content Package tests: what one message
 * becomes on the page, ported from the three steps it took in the original.
 *
 *   1. org.adl.util.LogWriterLocal.writeMsg (re/decompiled/org/adl/util/LogWriterLocal.java): CR and LF
 *      become spaces, makeReadyForPrint escapes the text, and the applet builds the string
 *      writeLogEntry("<type>", "<text>") and hands it to the page's JavaScript eval.
 *   2. That eval: the text is a JavaScript string literal, so its escapes (\\, \", ...) are undone.
 *      makeReadyForPrint escapes quotes and backslashes only for a message without "href"; a message
 *      with "href" relies on its own escapes (the Meta-data test's log link is built with \" in Java).
 *   3. Log.htm's writeLogEntry (legacy/TestSuite/Log.htm): the icon, the colour, a " WARNING:" or
 *      " ERROR:" prefix for types 1, 3 and 4, three spaces, the text and <br>.
 *
 * The LMS test used a different log page (remoteLog.htm, src/lms/log-reader.ts logPageEntry), without the
 * prefixes. Pages that test this module run Log.htm's own writeLogEntry against it (test/log-page.test.ts).
 */

/** LogWriterLocal.replaceString: every occurrence, scanning on past each replacement */
function replaceString(s: string, from: string, to: string): string {
  let n = 0;
  let i: number;
  while ((i = s.indexOf(from, n)) !== -1) {
    s = s.substring(0, i) + to + s.substring(i + from.length);
    n = i + to.length;
  }
  return s;
}

/** LogWriterLocal.makeReadyForPrint, exactly (its escapes for the eval transport included) */
export function writerMakeReadyForPrint(s: string): string {
  let t = replaceString(s, "[", "&#91;");
  t = replaceString(t, "]", "&#93;");
  if (t.indexOf("<br") === -1 && t.indexOf("<BR") === -1) {
    t = replaceString(t, "<", "&lt;");
    t = replaceString(t, ">", "&gt;");
  }
  if (t.indexOf("href") === -1) {
    t = replaceString(t, "'", "&#39;");
    t = replaceString(t, "\\", "\\\\");
    t = replaceString(t, '"', '\\"');
  }
  return t;
}

/**
 * The value of the JavaScript string literal "<body>" (double quotes), as the page's eval read it, or null
 * when <body> does not form one: an unescaped " ends the literal early, and a raw line or paragraph
 * separator is not allowed inside one. In those cases the original's eval did not call writeLogEntry with
 * this text (it threw, or ran something else), so nothing of the message can be shown as the original
 * showed it.
 */
export function jsStringValue(body: string): string | null {
  let out = "";
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c === '"') return null;
    if (c === " " || c === " " || c === "\n" || c === "\r") return null;
    if (c !== "\\") {
      out += c;
      continue;
    }
    i++;
    if (i >= body.length) return null; // a lone backslash escapes the closing quote
    const e = body[i]!;
    switch (e) {
      case "b": out += "\b"; break;
      case "f": out += "\f"; break;
      case "n": out += "\n"; break;
      case "r": out += "\r"; break;
      case "t": out += "\t"; break;
      case "v": out += "\v"; break;
      case "x": {
        const h = body.slice(i + 1, i + 3);
        if (!/^[0-9a-fA-F]{2}$/.test(h)) return null;
        out += String.fromCharCode(parseInt(h, 16));
        i += 2;
        break;
      }
      case "u": {
        const h = body.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(h)) return null;
        out += String.fromCharCode(parseInt(h, 16));
        i += 4;
        break;
      }
      case "\n": case " ": case " ": break; // line continuation
      case "\r": if (body[i + 1] === "\n") i++; break;
      default:
        if (e >= "0" && e <= "7") {
          // legacy octal escape (non-strict code): \0-\377
          let digits = e;
          const max = e <= "3" ? 3 : 2;
          while (digits.length < max && body[i + 1] !== undefined && body[i + 1]! >= "0" && body[i + 1]! <= "7") digits += body[++i];
          out += String.fromCharCode(parseInt(digits, 8));
        } else out += e; // any other escaped character is itself
    }
  }
  return out;
}

/** The text Log.htm's writeLogEntry received for a message the applet logged, or null (see jsStringValue). */
export function screenText(raw: string): string | null {
  let s = raw.replace(/\r/g, " ").replace(/\n/g, " ");
  s = writerMakeReadyForPrint(s);
  return jsStringValue(s);
}

/** where the log page's icons are, relative to the page showing them */
export interface LogImages {
  info: string; warning: string; check: string; xuser: string; stop: string;
  /** ADL's trademark image in the original; the port does not ship it, so it may be null */
  conformant: string | null;
}

/** Log.htm's own paths (the page sits in the suite's TestSuite folder) */
export const LOG_HTM_IMAGES: LogImages = {
  info: "images/smallinfo.gif", warning: "images/smallwarning.gif", check: "images/smallcheck.gif",
  xuser: "images/smallxuser.gif", stop: "images/smallstop.gif", conformant: "../images/adl_tm_24x16.jpg",
};

/**
 * The HTML Log.htm's writeLogEntry(type, msg) added. Its tests are `type == 0` ... `type == 5`; the applet
 * passes the type as a string, so they compare as numbers ("" counts as 0), and "9" falls to the default.
 */
export function logEntryHtml(type: string | number, msg: string, images: LogImages = LOG_HTM_IMAGES): string {
  const n = Number(type);
  const img = (src: string | null): string => (src === null ? "" : '     <img src="' + src + '">');
  const font = (color: string, prefix = ""): string => '     <font style="font-size:15px;" color="' + color + '">' + prefix;
  let s: string;
  if (n === 0) s = img(images.info) + font("blue");
  else if (n === 1) s = img(images.warning) + font("darkorange", " WARNING:");
  else if (n === 2) s = img(images.check) + font("green");
  else if (n === 3) s = img(images.xuser) + font("red", " ERROR:");
  else if (n === 4) s = img(images.stop) + font("red", " ERROR:");
  else if (n === 5) s = img(images.conformant) + font("purple");
  else s = font("black");
  return s + "&nbsp;&nbsp;&nbsp;" + msg + "</font>" + "<br>";
}

/** the four lines of Log.htm's title table (displayInterface), from the applet's version getters */
export interface LogTitle { first: string; scorm: string; testsuite: string; testlog: string }

/** Log.htm's displayInterface: the title table it put above the log */
export function logTitleHtml(t: LogTitle): string {
  const row = (text: string, open: string, close: string): string =>
    "         <tr>\n            <td>\n" + open + text + close + "            </td>\n         </tr>\n";
  return (
    '      <table class="logTitle">\n' +
    row(t.first, "               <strong>\n              ", "\n               </strong>\n") +
    row(t.scorm, "               <strong>\n                 ", "\n             </strong>\n") +
    row(t.testsuite, "               <strong>\n                 ", "\n             </strong>\n") +
    row(t.testlog, "               <strong>\n                 ", "\n             </strong>\n") +
    "      </table>\n"
  );
}
