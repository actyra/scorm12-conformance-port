/** Log message types used by the ADL suite (LogWriterLocal.writeMsg first argument). */
export const LogType = {
  INFO: "0",
  WARNING: "1",
  PASSED: "2",
  FAILED: "3",
  TERMINATE: "4",
  CONFORMANT: "5",
  OTHER: "9",
} as const;

export type LogTypeCode = (typeof LogType)[keyof typeof LogType];

export interface LogEntry {
  type: LogTypeCode;
  /** The raw message exactly as the Java code built it (may contain the suite's <BR> / &nbsp; markup). */
  message: string;
}

export type LogSink = (entry: LogEntry) => void;

function replaceAll(s: string, from: string, to: string): string {
  return s.split(from).join(to);
}

/**
 * LogWriterLocal.makeReadyForPrint + the CR/LF replacement: the HTML-ish text the original log
 * page displayed. Messages containing "<br"/"<BR" keep their markup; messages containing "href"
 * skip quote escaping. (The final quote/backslash escaping only served the JS eval() transport.)
 */
export function toDisplayHtml(message: string): string {
  let s = message.replace(/\r/g, " ").replace(/\n/g, " ");
  s = replaceAll(s, "[", "&#91;");
  s = replaceAll(s, "]", "&#93;");
  if (s.indexOf("<br") === -1 && s.indexOf("<BR") === -1) {
    s = replaceAll(s, "<", "&lt;");
    s = replaceAll(s, ">", "&gt;");
  }
  if (s.indexOf("href") === -1) s = replaceAll(s, "'", "&#39;");
  return s;
}
