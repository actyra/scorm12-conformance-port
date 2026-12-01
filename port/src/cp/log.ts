/**
 * The Content Package test's log file (CP_Log.htm), as the original writes it.
 *
 * Ported from org.adl.testsuite.contentpackage.ContentPackageDriver.prepareCPFile/logMessage and
 * org.adl.parsers.util.MessageHandler.logMessage (the two logMessage methods are identical). The file is
 * a head, one line per message, then "</body>\n" when the test finishes.
 */

/** org.adl.util.MessageType */
export const MessageType = { INFO: 0, WARNING: 1, PASSED: 2, FAILED: 3, TERMINATE: 4, CONFORMANT: 5, OTHER: 9 } as const;

export const CP_LOG_HEAD =
  "<head>\n" +
  '<meta http-equiv="expires" content="Tue, 20 Aug 1999 01:00:00 GMT">\n' +
  '<meta http-equiv="Pragma" content="no-cache">\n' +
  "<title>Manifest Test Log</title>\n" +
  "</head>\n" +
  "<body>\n";

/** CPDOMParser.prepareMDFile: the head of each MD_<n>_Log.htm the "media" and "pif" options write */
export const MD_LOG_HEAD = CP_LOG_HEAD.replace("<title>Manifest Test Log</title>", "<title>Meta-data Test Log</title>");

export const CP_LOG_TAIL = "</body>\n";

const PREFIX: Record<number, string> = {
  0: '     <img src="../../../images/smallinfo.gif">     <font style="font-size:15px;" color="blue">',
  1: '     <img src="../../../images/smallwarning.gif">     <font style="font-size:15px;" color="darkorange"> WARNING:',
  2: '     <img src="../../../images/smallcheck.gif">     <font style="font-size:15px;" color="green">',
  3: '     <img src="../../../images/smallxuser.gif">     <font style="font-size:15px;" color="red"> ERROR:',
  4: '     <img src="../../../images/smallstop.gif">     <font style="font-size:15px;" color="red"> ERROR:',
  5: '     <img src="../../../../images/adl_tm_24x16.jpg">     <font style="font-size:15px;" color="purple">',
};
const OTHER_PREFIX = '     <font style="font-size:15px;" color="black">';
const SPACER = "&nbsp;&nbsp;&nbsp;";
const LINE_END = "</font><br>\n";

/** One line of the log file. Any type other than 0-5 is written in black with no icon, like OTHER (9). */
export function renderLogLine(type: number, message: string): string {
  return (PREFIX[type] ?? OTHER_PREFIX) + SPACER + message + LINE_END;
}

export type LogLine = [type: number, message: string];

export function renderCpLog(lines: LogLine[], finished = true, head = CP_LOG_HEAD): string {
  return head + lines.map(([t, m]) => renderLogLine(t, m)).join("") + (finished ? CP_LOG_TAIL : "");
}

/**
 * Reads a CP_Log.htm back into its lines, or returns null if the text is not exactly what renderCpLog
 * would write for some list of lines (the caller then keeps the raw text). Types are recovered as 0-5,
 * or 9 for the black, icon-less form.
 */
export function parseCpLog(text: string, head = CP_LOG_HEAD): { lines: LogLine[]; finished: boolean } | null {
  if (!text.startsWith(head)) return null;
  let rest = text.slice(head.length);
  const finished = rest.endsWith(CP_LOG_TAIL);
  if (finished) rest = rest.slice(0, -CP_LOG_TAIL.length);
  const lines: LogLine[] = [];
  const kinds: [number, string][] = [...Object.entries(PREFIX).map(([t, p]) => [Number(t), p] as [number, string]), [9, OTHER_PREFIX]];
  while (rest.length > 0) {
    const kind = kinds.find(([, p]) => rest.startsWith(p + SPACER));
    if (!kind) return null;
    const start = kind[1].length + SPACER.length;
    const end = rest.indexOf(LINE_END, start);
    if (end < 0) return null;
    lines.push([kind[0], rest.slice(start, end)]);
    rest = rest.slice(end + LINE_END.length);
  }
  return renderCpLog(lines, finished, head) === text ? { lines, finished } : null;
}
