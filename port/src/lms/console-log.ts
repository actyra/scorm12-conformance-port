/**
 * What the test console's log shows, and the log file it offers: the two paths of the original log page
 * (src/lms/log-reader.ts) put back together in the order they happened.
 *
 *  - The wizard's own lines (LogReader.writeSummaryLogInfo) are kept by the console under CONSOLE_LOG_KEY.
 *    Each is stamped with the number of SCO log lines stored when it was written, so the two are merged in
 *    order without the console ever writing to the SCOs' log key (two windows rewriting one key could lose
 *    lines).
 *  - The SCOs' lines, and the wizard's applet's own (the verdict), are the stand-in's log (LOG_KEY): they
 *    went over the one connection the original's reader thread read, and are routed as it routed them.
 *
 * No DOM here. Every item says what the original showed; where the port shows more than the original did
 * (lines after the reader stopped, text the original could not show), the item says so.
 */
import { readLog, type StorageLike } from "./standin.ts";
import { readLines, routeLine, summaryEval, decodeEval, transformMessage, LOG_FILE_HEADER, type StopReason } from "./log-reader.ts";

export const CONSOLE_LOG_KEY = "scorm12-lms-rte/console-log";
export const CONSOLE_META_KEY = "scorm12-lms-rte/console-meta";

/** one wizard line (or tester's comment) as the console keeps it */
export interface WizardLine {
  /** how many SCO log lines were stored when the wizard wrote this one */
  stamp: number;
  type: string;
  text: string;
  /**
   * true for a comment: the log page's "Add Comments" window (LogEditor.htm) called writeLogEntry("6", text)
   * itself, so the text was never evaluated as a script and its type was not changed
   */
  comment?: true;
}

/** LogEditor.htm's sendToLog: the tester's text between two rules, as type "6" */
export function commentText(typed: string): string {
  return "<br />************************<br />" + typed + "<br />************************<br />";
}

export type ScreenItem =
  /** a line the log page showed (type and text as its writeLogEntry received them). lost: the original's reader had stopped, so it never showed this one */
  | { kind: "entry"; source: "wizard" | "sco" | "comment"; type: string; text: string; lost: boolean }
  /** a line whose script would not run as writeLogEntry("<type>", "<text>"): the original showed nothing (or ran the text) */
  | { kind: "not-shown"; source: "wizard" | "sco"; type: string; text: string; lost: boolean }
  /** where the original's reader stopped reading the SCOs' lines */
  | { kind: "stop"; reason: StopReason }
  /** log lines the browser's storage could not hold */
  | { kind: "storage-full"; lost: number };

/** reads the wizard's lines; a missing or damaged record reads as none */
export function readWizardLines(storage: StorageLike): WizardLine[] {
  const text = storage.getItem(CONSOLE_LOG_KEY);
  if (text === null) return [];
  try {
    const v: unknown = JSON.parse(text);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x): x is WizardLine =>
        typeof x === "object" &&
        x !== null &&
        Number.isInteger((x as WizardLine).stamp) &&
        typeof (x as WizardLine).type === "string" &&
        typeof (x as WizardLine).text === "string" &&
        ((x as WizardLine).comment === undefined || (x as WizardLine).comment === true),
    );
  } catch {
    return [];
  }
}

/** appends one wizard line (or, with comment, a tester's comment), stamped; returns false if the storage would not hold it */
export function appendWizardLine(storage: StorageLike, type: string, text: string, comment = false): boolean {
  const lines = readWizardLines(storage);
  lines.push({ stamp: readLog(storage).lines.length, type, text, ...(comment ? { comment: true as const } : {}) });
  try {
    storage.setItem(CONSOLE_LOG_KEY, JSON.stringify(lines));
    return true;
  } catch {
    return false;
  }
}

/** a new log file: the wizard's lines start again (setLogFileName, called once per test, right after deleteSession) */
export function startLogFile(storage: StorageLike, date: string): void {
  storage.removeItem(CONSOLE_LOG_KEY);
  storage.setItem(CONSOLE_META_KEY, JSON.stringify({ date }));
}

/** the date the wizard gave the log file, or null before the test started */
export function logFileDate(storage: StorageLike): string | null {
  try {
    const v = JSON.parse(storage.getItem(CONSOLE_META_KEY) ?? "null") as { date?: unknown } | null;
    return v !== null && typeof v.date === "string" ? v.date : null;
  } catch {
    return null;
  }
}

function shown(source: "wizard" | "sco", evalSource: string, type: string, text: string, lost: boolean): ScreenItem {
  const d = decodeEval(evalSource);
  return d === null ? { kind: "not-shown", source, type, text, lost } : { kind: "entry", source, type: d.type, text: d.text, lost };
}

/** the console's log, in order */
export function screenItems(wizard: readonly WizardLine[], scoSent: readonly string[], scoLost = 0): ScreenItem[] {
  const out: ScreenItem[] = [];
  let w = 0;
  let stopped = false;
  const wizardUpTo = (n: number): void => {
    for (; w < wizard.length && wizard[w]!.stamp <= n; w++) {
      const l = wizard[w]!;
      out.push(l.comment ? { kind: "entry", source: "comment", type: l.type, text: l.text, lost: false } : shown("wizard", summaryEval(l.type, l.text), l.type, l.text, false));
    }
  };
  for (let i = 0; i < scoSent.length; i++) {
    wizardUpTo(i);
    // each stored line was one println, ending in the separator: splitting it alone splits it as the stream did
    for (const line of readLines([scoSent[i]!])) {
      const r = routeLine(line);
      if (typeof r === "string") {
        if (!stopped) out.push({ kind: "stop", reason: r });
        stopped = true;
        continue;
      }
      if (r.kind === "screen") out.push(shown("sco", r.evalSource, r.sentType, line.substring(1), stopped));
    }
  }
  wizardUpTo(Number.MAX_SAFE_INTEGER);
  if (scoLost > 0) out.push({ kind: "storage-full", lost: scoLost });
  return out;
}

/** the log page's Save Log (readInLog, the Internet Explorer path): the log pane's HTML in this page */
export function savedLogPage(logHtml: string): string {
  return (
    "<html>\n   <head>\n" +
    '      <meta http-equiv="expires" content="Tue, 20 Aug 1999 01:00:00 GMT">\n' +
    '      <meta http-equiv="Pragma" content="no-cache">\n\n' +
    "      <title>Test Log</title>\n      <style>\n         table.logTitle\n         {\n" +
    "            font-size: 12px;\n            font-family :  Arial, Helvetica, sans-serif;\n" +
    "            color: Purple;\n            text-align: center;\n         }\n      </style>\n   </head>\n\n   <body>\n " +
    logHtml +
    "   </body>\n</html>"
  );
}

/** the name Save Log offered: TestLog_<month>_<day>_<hour><minute>.htm, unpadded (saveLog, LogFileManager's ".htm") */
export function savedLogName(d: Date): string {
  return "TestLog_" + (d.getMonth() + 1) + "_" + d.getDate() + "_" + d.getHours() + d.getMinutes() + ".htm";
}

/** the log file as the original's reader wrote it: the header, then each line routed to the file before it stopped */
export function logFileText(scoSent: readonly string[]): string {
  let body = "";
  for (const line of readLines(scoSent)) {
    const r = routeLine(line);
    if (typeof r === "string") break;
    if (r.kind === "file") body += transformMessage(r.sentType, r.text);
  }
  return LOG_FILE_HEADER + body;
}
