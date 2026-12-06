/**
 * The classic view's log frame: the original's Log.htm (legacy/TestSuite/Log.htm) for the SCO, Meta-data and
 * Content Package tests. The HTML of each line is the original's (src/log-page.ts); this file puts it on
 * the page and gives the frame's three links their actions:
 *
 *   Save Log      readInLog + saveLogContentIE: the log frame's HTML in the original's page, offered as
 *                 TestLog_<month>_<day>_<hour><minute>.htm (the browser downloads it)
 *   Add Comments  LogEditor.htm: the tester's text between two rules, written as type "6"
 *   Log Legend    LogLegend.htm, in a dialog instead of a pop-up window
 *
 * Every line is kept to the tags the log uses before it reaches the page: a tested file's text can reach the
 * messages, and the original inserted them as HTML.
 */
import { logEntryHtml, logTitleHtml, screenText, type LogImages, type LogTitle } from "../../src/log-page.ts";
import { commentText, savedLogName, savedLogPage } from "../../src/lms/console-log.ts";
import { downloadText } from "../lms/ui.ts";

/** the log icons, beside the classic pages; ADL's trademark image (type 5) is not shipped: the port is not ADL's */
export const CLASSIC_IMAGES: LogImages = {
  info: "images/smallinfo.gif", warning: "images/smallwarning.gif", check: "images/smallcheck.gif",
  xuser: "images/smallxuser.gif", stop: "images/smallstop.gif", conformant: null,
};

/**
 * The title table's lines. The original's first line was "Advanced Distributed Learning (ADL)"; this is not
 * ADL's product, so the port names itself there. The other three are the applet's own version getters.
 */
export const CLASSIC_TITLE: LogTitle = {
  first: "SCORM 1.2 Conformance Test Suite, ported",
  scorm: "Sharable Content Object Reference Model (SCORM&reg;) Version 1.2",
  testsuite: "Test Suite Version 1.2.7",
  testlog: "Self Test Log",
};

const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "FRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "LINK", "META", "BASE", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT", "SVG", "MATH"]);
const KEEP = new Set(["A", "IMG", "FONT", "STRONG", "B", "I", "EM", "U", "BR", "P", "SPAN", "SUB", "SUP", "CENTER"]);
const IMAGE_SRCS = new Set(Object.values(CLASSIC_IMAGES).filter((v): v is string => v !== null));

/**
 * A log file the run wrote (an MD_Log.htm, CP_Log.htm or MD_<n>_Log.htm) as the new tab gets it. A tested
 * file's text reaches these logs as HTML, and the tab is a blob: URL in this site's origin, so a
 * Content-Security-Policy comes first: no scripts, no frames, no requests but this site's images. The icons
 * point at this site's (imagesBase); ADL's trademark image is left out.
 */
export function logFileHtml(text: string, imagesBase: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${new URL(imagesBase).origin}; style-src 'unsafe-inline'">\n`;
  return csp + text.split("../../../images/").join(imagesBase).split('<img src="../../../../images/adl_tm_24x16.jpg">').join("");
}

/** Opens a log file the run wrote in a new tab: the original linked to it on the tester's disk. */
export function openLogFile(text: string): void {
  const html = logFileHtml(text, new URL("../../images/", import.meta.url).href); // the classic images/ folder, at the site root (this module is web/classic/log-pane.js)
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** What a link in the log does: the original linked to log files on the tester's disk. */
export type LinkAction = (anchor: HTMLAnchorElement) => void;

export class LogPane {
  private readonly doc: Document;
  private readonly logText: HTMLElement;
  private readonly links = new Map<string, LinkAction>();

  constructor(doc: Document, root: HTMLElement) {
    this.doc = doc;
    root.replaceChildren();
    const bar = doc.createElement("table");
    bar.className = "loglinks";
    bar.setAttribute("border", "0");
    const tr = bar.insertRow();
    const link = (text: string, id: string, run: () => void): void => {
      const td = tr.insertCell();
      const a = doc.createElement("a");
      a.href = "#";
      a.id = id;
      a.textContent = text;
      a.addEventListener("click", (e) => { e.preventDefault(); run(); });
      td.append(a);
    };
    const gap = (): void => { tr.insertCell().textContent = "   "; };
    link("Save Log", "save-log", () => this.save());
    gap();
    link("Add Comments", "add-comments", () => this.openComments());
    gap();
    link("Log Legend", "log-legend", () => this.openLegend());
    this.logText = doc.createElement("div");
    this.logText.id = "logText";
    root.append(bar, doc.createElement("br"), this.logText);
    // displayInterface: the title table goes into the log itself, so Save Log keeps it (constant text only)
    this.logText.insertAdjacentHTML("beforeend", logTitleHtml(CLASSIC_TITLE));
    this.logText.addEventListener("click", (e) => {
      const a = (e.target as Element).closest?.("a[data-action]") as HTMLAnchorElement | null;
      if (a === null) return;
      e.preventDefault();
      this.links.get(a.dataset.action ?? "")?.(a);
    });
  }

  /** the log frame's HTML: what Save Log saves */
  html(): string {
    return this.logText.innerHTML;
  }

  /** gives a link the log writes (by its exact href) an action in this page */
  onLink(href: string, action: LinkAction): void {
    this.links.set(href, action);
  }

  /** Log.htm's writeLogEntry(type, msg), called by the page itself (msg is the text writeLogEntry received) */
  writeLogEntry(type: string | number, msg: string): void {
    this.logText.append(this.sanitize(logEntryHtml(type, msg, CLASSIC_IMAGES)));
    this.logText.lastElementChild?.scrollIntoView?.({ block: "end" });
  }

  /**
   * a message the applet logged (LogWriterLocal.writeMsg): through the eval transport, then writeLogEntry.
   * Returns the text writeLogEntry received, or null when the eval failed and the page never saw the message.
   */
  appletMessage(type: number | string, raw: string): string | null {
    const text = screenText(raw);
    if (text === null) {
      const p = this.doc.createElement("div");
      p.className = "not-shown";
      p.textContent = "Not shown by the original: its page could not read this message as a script string. The message was: " + raw;
      this.logText.append(p);
      return null;
    }
    this.writeLogEntry(String(type), text);
    return text;
  }

  private sanitize(html: string): DocumentFragment {
    const doc = this.doc;
    const parsed = new DOMParser().parseFromString("<!doctype html><body>" + html, "text/html");
    const out = doc.createDocumentFragment();
    const copy = (from: Node, to: Node): void => {
      for (const n of Array.from(from.childNodes)) {
        if (n.nodeType === Node.TEXT_NODE) {
          to.appendChild(doc.createTextNode(n.textContent ?? ""));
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
        const c = doc.createElement(tag.toLowerCase());
        if (tag === "A") {
          const href = el.getAttribute("href");
          if (href !== null && this.links.has(href)) {
            c.setAttribute("href", "#");
            c.dataset.action = href;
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

  private save(): void {
    downloadText(this.doc, savedLogName(new Date()), savedLogPage(this.html()), "text/html;charset=utf-8");
  }

  private openComments(): void {
    const doc = this.doc;
    const dlg = doc.createElement("dialog");
    dlg.setAttribute("aria-label", "Add Comments");
    const p = doc.createElement("p");
    p.textContent = "Enter comments to be added to the log:";
    const ta = doc.createElement("textarea");
    ta.id = "comments-text";
    const row = doc.createElement("div");
    row.className = "row";
    const ok = doc.createElement("input");
    ok.type = "button";
    ok.value = "Submit";
    ok.id = "comments-send";
    const cancel = doc.createElement("input");
    cancel.type = "button";
    cancel.value = "Cancel";
    row.append(ok, " ", cancel);
    dlg.append(p, ta, row);
    doc.body.append(dlg);
    const close = (): void => { dlg.close(); dlg.remove(); };
    // LogEditor.htm's sendToLog: opener.writeLogEntry("6", data), no eval in between
    ok.addEventListener("click", () => { const typed = ta.value; close(); this.writeLogEntry("6", commentText(typed)); });
    cancel.addEventListener("click", close);
    dlg.addEventListener("cancel", () => dlg.remove());
    dlg.showModal();
    ta.focus();
  }

  private openLegend(): void {
    const doc = this.doc;
    const dlg = doc.createElement("dialog");
    dlg.setAttribute("aria-label", "Log Legend");
    const rows: [string | null, string, string][] = [
      [CLASSIC_IMAGES.info, "tdInfo", "Informational Message"],
      [CLASSIC_IMAGES.warning, "tdWarning", "Warning Message"],
      [CLASSIC_IMAGES.check, "tdPassed", "Conformance Check Passed Message"],
      [CLASSIC_IMAGES.xuser, "tdFailed", "Conformance Check Failed Message"],
      [CLASSIC_IMAGES.stop, "tdFailed", "Test Suite Termination due to Non-Conformance or Error Message"],
      [null, "tdConformance", "Conformance Level (the original showed ADL's trademark image here)"],
      [null, "tdOther", "Other"],
    ];
    const t = doc.createElement("table");
    t.className = "legend";
    const head = t.insertRow();
    head.className = "trSubTitle";
    head.insertCell().textContent = "Icon";
    head.insertCell().textContent = "Color / Defined Use";
    for (const [src, cls, text] of rows) {
      const r = t.insertRow();
      const icon = r.insertCell();
      if (src !== null) {
        const img = doc.createElement("img");
        img.src = src;
        img.alt = "";
        icon.append(img);
      }
      const d = r.insertCell();
      d.className = cls;
      d.textContent = text;
    }
    const title = doc.createElement("p");
    title.textContent = "Log Legend";
    const row = doc.createElement("div");
    row.className = "row";
    const close = doc.createElement("input");
    close.type = "button";
    close.value = "Close";
    row.append(close);
    dlg.append(title, t, row);
    doc.body.append(dlg);
    close.addEventListener("click", () => { dlg.close(); dlg.remove(); });
    dlg.addEventListener("cancel", () => dlg.remove());
    dlg.showModal();
  }
}
