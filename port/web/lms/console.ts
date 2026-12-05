/**
 * lmsrte/console.js: the test console (lmsrte/console.html), opened from a SCO page's "Open test console".
 *
 * The console is ADL's wizard page (patched: src/lms/course-patches.ts) beside a log view, like the original's
 * LMSRTEMain.htm frameset. It provides what the wizard reached through the log frame: lmsConsole.logReader,
 * the port of the log page's LogReader applet. The log view shows the wizard's lines and the SCOs' lines
 * merged in order (src/lms/console-log.ts) and updates as SCOs in other windows write (storage events).
 */
import { sessionState, exportSessionFile, importSessionFile, readLog, SESSION_KEY, LOG_KEY, LOG_LOST_KEY, type StorageLike } from "../../src/lms/standin.ts";
import {
  screenItems, readWizardLines, appendWizardLine, startLogFile, logFileDate, logFileText, commentText, savedLogPage, savedLogName,
  CONSOLE_LOG_KEY, CONSOLE_META_KEY, type ScreenItem,
} from "../../src/lms/console-log.ts";
import { logPageEntry, logFileName, type LogPageImages } from "../../src/lms/log-reader.ts";
import { showDialog, downloadText, pickTextFile, sessionFileName } from "./ui.ts";

const IMAGES: LogPageImages = {
  info: "images/smallinfo.gif", warning: "images/smallwarning.gif", check: "images/smallcheck.gif",
  xuser: "images/smallxuser.gif", stop: "images/smallstop.gif",
  adl: null, // ADL's trademark image is not shipped: the port is not ADL's
};

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const logEl = $<HTMLDivElement>("log");
const notices = $<HTMLDivElement>("notices");

let storage: StorageLike | null = null;
try {
  storage = window.localStorage;
  storage.getItem("scorm12-lms-rte/probe");
} catch {
  storage = null;
}

function notice(kind: "warn" | "info", text: string): void {
  const p = document.createElement("p");
  p.className = "notice " + kind;
  p.textContent = text;
  notices.append(p);
}

function currentLogFileName(s: StorageLike): string {
  return logFileName(logFileDate(s) ?? "undated");
}

// ---- the log view ----------------------------------------------------------------------------------------

const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "FRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "LINK", "META", "BASE", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT", "SVG", "MATH"]);
const KEEP = new Set(["A", "IMG", "FONT", "STRONG", "B", "I", "EM", "U", "BR", "P", "SPAN", "SUB", "SUP"]);
const IMAGE_SRCS = new Set(Object.values(IMAGES).filter((v): v is string => v !== null));

/**
 * The log's HTML, kept to the tags the log page's lines use. Anything else is shown as its text (scripts and
 * embedded content are dropped): text an LMS returned can reach these lines.
 */
function sanitize(html: string, fileName: string): DocumentFragment {
  const parsed = new DOMParser().parseFromString("<!doctype html><body>" + html, "text/html");
  const out = document.createDocumentFragment();
  const copy = (from: Node, to: Node): void => {
    for (const n of Array.from(from.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(n.textContent ?? ""));
        continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const el = n as Element;
      const tag = el.tagName.toUpperCase();
      if (DROP.has(tag)) continue;
      if (!KEEP.has(tag)) {
        copy(el, to);
        continue;
      }
      const c = document.createElement(tag.toLowerCase());
      if (tag === "A") {
        const href = el.getAttribute("href");
        const name = el.getAttribute("name");
        if (name !== null) c.setAttribute("name", name);
        if (href === fileName) {
          // outputLogFileRef's link to the log file: the console shows the file
          c.setAttribute("href", "#");
          c.dataset.logfile = "1";
        }
      } else if (tag === "IMG") {
        const src = el.getAttribute("src");
        if (src === null || !IMAGE_SRCS.has(src)) continue;
        c.setAttribute("src", src);
        c.setAttribute("alt", "");
      } else if (tag === "FONT") {
        const color = el.getAttribute("color");
        const style = el.getAttribute("style");
        if (color !== null && /^[a-z]+$|^#[0-9a-f]{3,6}$/i.test(color)) c.setAttribute("color", color);
        if (style !== null && /^font-size:\s*\d{1,2}px;?$/.test(style)) c.setAttribute("style", style);
      }
      copy(el, c);
      to.appendChild(c);
    }
  };
  copy(parsed.body, out);
  return out;
}

function renderItem(item: ScreenItem, fileName: string): HTMLElement {
  const div = document.createElement("div");
  switch (item.kind) {
    case "entry":
      div.className = "entry" + (item.lost ? " lost" : "");
      if (item.lost) div.title = "The original's log page had stopped reading by this line, so it never showed it.";
      div.append(sanitize(logPageEntry(item.type, item.text, IMAGES), fileName));
      break;
    case "not-shown": {
      // the note, then the line as it would have looked, greyed: its text is the line's, sent as it was
      div.className = item.lost ? "lost" : "";
      const note = document.createElement("div");
      note.className = "port-note";
      note.textContent =
        "[The original could not show the next line: its text holds a double quote, so the log page's script for it would not run as written. The port shows it greyed.]";
      const line = document.createElement("div");
      line.className = "entry not-shown";
      line.append(sanitize(logPageEntry(item.type === "6" ? "0" : item.type, item.text, IMAGES), fileName));
      div.append(note, line);
      break;
    }
    case "stop":
      div.className = "port-note stop";
      div.textContent =
        item.reason === "empty line"
          ? "[Here the original's log page stopped reading the test's messages: a message held a blank line or ended in a carriage return, which arrives as an empty line, and the reader failed on it. In the original, every later message from the SCOs and the verdict were lost. The port shows them below, greyed.]"
          : "[Here the original's log page stopped reading the test's messages (an end-of-log line). The port shows the later ones below, greyed.]";
      break;
    case "storage-full":
      div.className = "port-note stop";
      div.textContent = `[${item.lost} log line(s) could not be stored: the browser's storage for this site is full. They are missing from this log and from the log file.]`;
      break;
  }
  return div;
}

function render(): void {
  if (storage === null) return;
  const atBottom = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 8;
  const log = readLog(storage);
  const fileName = currentLogFileName(storage);
  const items = screenItems(readWizardLines(storage), log.lines, log.lost);
  logEl.replaceChildren(...items.map((i) => renderItem(i, fileName)));
  if (atBottom) logEl.scrollTop = logEl.scrollHeight;
}

/**
 * A SCO writes its lines in bursts, each a storage event: render once per frame, not once per line
 * (measured: a full run's log, about 1,500 lines, takes about 15 ms to render)
 */
let renderPending = false;
function scheduleRender(): void {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    render();
  });
}

logEl.addEventListener("click", (e) => {
  const a = (e.target as Element).closest("a[data-logfile]");
  if (a !== null) {
    e.preventDefault();
    viewLogFile();
  }
});

// ---- the log file ----------------------------------------------------------------------------------------

function viewLogFile(): void {
  if (storage === null) return;
  const imagesUrl = new URL("images/", location.href).href;
  const text = logFileText(readLog(storage).lines).split('src="../../../images/').join('src="' + imagesUrl);
  const dlg = $<HTMLDialogElement>("logfile");
  const frame = $<HTMLIFrameElement>("logfile-frame");
  frame.srcdoc = text; // sandbox="" on the frame: no scripts, no access to this page
  $<HTMLHeadingElement>("logfile-title").textContent = currentLogFileName(storage);
  dlg.showModal();
}

function saveLogFile(): void {
  if (storage === null) return;
  // the file as the original wrote it, its image paths unchanged
  downloadText(document, currentLogFileName(storage), logFileText(readLog(storage).lines), "text/html;charset=utf-8");
}

// ---- the log page's own links: Save Log and Add Comments --------------------------------------------------

/** Save Log: the log as shown (the port's notes included), in the page the original saved it in */
function saveShownLog(): void {
  render(); // a render may be waiting for the next frame: save what is stored now
  downloadText(document, savedLogName(new Date()), savedLogPage(logEl.innerHTML), "text/html;charset=utf-8");
}

function openComments(): void {
  const dlg = $<HTMLDialogElement>("comments");
  $<HTMLTextAreaElement>("comments-text").value = "";
  dlg.showModal();
  $<HTMLTextAreaElement>("comments-text").focus();
}

function sendComments(): void {
  const dlg = $<HTMLDialogElement>("comments");
  const typed = $<HTMLTextAreaElement>("comments-text").value;
  dlg.close();
  if (storage === null) return;
  if (!appendWizardLine(storage, "6", commentText(typed), true)) notice("warn", "Your comments could not be stored: the browser's storage for this site is full.");
  render();
}

// ---- the session file ------------------------------------------------------------------------------------

async function saveSession(): Promise<void> {
  if (storage === null) return;
  if (sessionState(storage) !== "present") {
    await showDialog(document, "No session to save", "There is no test session in this browser for this site yet. It starts when you press Continue in the first step.");
    return;
  }
  downloadText(document, sessionFileName(new Date()), exportSessionFile(storage, new Date().toISOString()), "application/json");
}

async function loadSession(): Promise<void> {
  if (storage === null) return;
  const text = await pickTextFile(document, ".json,application/json");
  if (text === null) return;
  const refused = importSessionFile(storage, text);
  if (refused !== null) {
    await showDialog(document, "Session file not loaded", refused + " Nothing was changed.");
    return;
  }
  render();
  await showDialog(document, "Session loaded", "The test session and the SCOs' log were loaded from the file. The wizard's own log lines are kept.");
}

// ---- the log page's applet, for the wizard ---------------------------------------------------------------

/** org.adl.util.LogReader as the wizard calls it (summaryLog); the wizard passes its log types as numbers */
const logReader = {
  writeSummaryLogInfo(type: unknown, text: unknown): void {
    if (storage === null) return;
    if (!appendWizardLine(storage, String(type), String(text))) notice("warn", "A log line from the wizard could not be stored: the browser's storage for this site is full.");
    render();
  },
  setLogFileName(date: unknown): void {
    if (storage === null) return;
    startLogFile(storage, String(date));
    render();
  },
  outputLogFileRef(): void {
    if (storage === null) return;
    // the original linked the file on the tester's disk; the port links the console's view of it
    const name = currentLogFileName(storage);
    this.writeSummaryLogInfo("_OTHER", '<a href=\\"' + name + '\\" target=\\"_blank\\">Click here to view the LMS RTE Test Suite Results</a><br>');
  },
  closeFile(): void {
    // the original flushed its file; the port writes the file when it is viewed or saved
  },
};

// ---- start -----------------------------------------------------------------------------------------------

/** whether this window sees the same storage as the SCO page that opened it */
function sharesStorageWithOpener(s: StorageLike): "yes" | "no" | "unknown" {
  const op = window.opener as Window | null;
  if (op === null) return "unknown";
  const probe = "scorm12-lms-rte/probe-" + Math.random().toString(36).slice(2);
  try {
    s.setItem(probe, "1");
    const seen = op.localStorage.getItem(probe);
    return seen === "1" ? "yes" : "no";
  } catch {
    return "unknown";
  } finally {
    s.removeItem(probe);
  }
}

$("save-session").addEventListener("click", () => void saveSession());
$("load-session").addEventListener("click", () => void loadSession());
$("view-results").addEventListener("click", viewLogFile);
$("save-results").addEventListener("click", saveLogFile);
$("save-log").addEventListener("click", saveShownLog);
$("add-comments").addEventListener("click", openComments);
$("comments-send").addEventListener("click", sendComments);
$("comments-cancel").addEventListener("click", () => $<HTMLDialogElement>("comments").close());
$("print-log").addEventListener("click", () => window.print());
$("logfile-close").addEventListener("click", () => $<HTMLDialogElement>("logfile").close());

Object.assign(window, { lmsConsole: { logReader } });

if (storage === null) {
  notice("warn", "This browser does not let this page keep data (site data is blocked for it), so the LMS test cannot run here.");
} else {
  const s = storage;
  if (sharesStorageWithOpener(s) === "no") {
    notice(
      "warn",
      "This console and the SCO page that opened it do not share storage: the browser keeps the storage of a frame inside another site's page apart from a window opened on its own. " +
        "The test can still be run: after step 4, press Save session file here and load that file from a SCO page's bar; after each course, save the session file from a SCO page and load it here.",
    );
  }
  if (sessionState(s) === "present") notice("info", "A test session already exists in this browser for this site. Pressing Continue in the first step deletes it and starts a new test.");
  window.addEventListener("storage", (e) => {
    if (e.key === null || [SESSION_KEY, LOG_KEY, LOG_LOST_KEY, CONSOLE_LOG_KEY, CONSOLE_META_KEY].includes(e.key)) scheduleRender();
  });
  render();
  // last, as LMSRTEMain.htm loaded the instructions only once the log frame was ready
  $<HTMLIFrameElement>("instructions").src = "LMSRTE/LMSRTEInstructions.htm";
}
