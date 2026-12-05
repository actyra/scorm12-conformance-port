/**
 * lmsrte/standin.js: loaded where ADL's pages embedded the LMSRTEApplet (src/lms/course-patches.ts).
 *
 * Defines the two globals the patched pages use:
 *  - lmsRTEApplet: the stand-in (src/lms/standin.ts) over this site's localStorage;
 *  - lmsRTEStandIn: run(fn), which starts a SCO's checks only when a test session is present, and
 *    ieGetYear(date) for the wizard.
 * On a SCO page (data-page="sco") it also adds a bar at the top: the session's state, "Open test console",
 * and saving or loading a session file. The wizard page (data-page="wizard") gets no bar.
 */
import { createStandIn, sessionState, exportSessionFile, importSessionFile, REFUSAL_MESSAGES, SESSION_KEY, type StorageLike, type SessionState } from "../../src/lms/standin.ts";
import { ieGetYear } from "../../src/lms/log-reader.ts";
import { showDialog, downloadText, pickTextFile, sessionFileName, CONSOLE_WINDOW_NAME } from "./ui.ts";

/** storage that holds nothing: used when the browser will not let the page keep data */
class BlockedStorage implements StorageLike {
  getItem(): string | null {
    return null;
  }
  setItem(): void {
    throw new Error("This browser does not let this page keep data.");
  }
  removeItem(): void {}
}

const script = document.currentScript as HTMLScriptElement | null;
const role = script?.dataset.page === "wizard" ? "wizard" : "sco";
const base = new URL(".", script?.src ?? location.href).href; // the lmsrte/ folder

let storage: StorageLike;
let storageBlocked = false;
try {
  storage = window.localStorage;
  storage.getItem("scorm12-lms-rte/probe");
} catch {
  storage = new BlockedStorage();
  storageBlocked = true;
}

const { applet } = createStandIn(storage, { sessionInitialized: false });
let waiting: (() => void) | null = null;

/** true when this page is shown in a frame whose top page is on another origin */
function framedByAnotherOrigin(): boolean {
  if (window.top === window) return false;
  try {
    void window.top!.location.href;
    return false;
  } catch {
    return true;
  }
}

function state(): SessionState {
  return sessionState(storage);
}

const PARTITION_NOTE =
  "This page is shown inside a frame of a page from another site. Browsers keep the storage of such a frame apart from a window opened on its own, so a test session started in the test console may not be visible here. If so, save a session file in the console and load it here (and later, the other way round).";

const BLOCKED_MESSAGE = "This browser does not let this page keep data (site data is blocked for it), so the LMS test cannot run here. Nothing was written.";

function blockedMessage(st: Exclude<SessionState, "present">): string {
  const m = REFUSAL_MESSAGES[st];
  return framedByAnotherOrigin() ? m + "\n\n" + PARTITION_NOTE : m;
}

/** opens the test console, or brings the open one forward (never reloads it: that would restart the wizard) */
function openConsole(): void {
  const url = new URL("console.html", base).href;
  const w = window.open("", CONSOLE_WINDOW_NAME);
  if (w === null) {
    void showDialog(document, "The console could not open", "The browser blocked the test console's window. Allow pop-up windows for this site, or open this address in a new window:\n\n" + url);
    return;
  }
  let blank = true;
  try {
    blank = w.location.href === "about:blank";
  } catch {
    blank = true;
  }
  if (blank) w.location.href = url;
  w.focus();
}

async function saveSession(): Promise<void> {
  if (state() !== "present") {
    await showDialog(document, "No session to save", "There is no test session in this browser for this site.");
    return;
  }
  downloadText(document, sessionFileName(new Date()), exportSessionFile(storage, new Date().toISOString()), "application/json");
}

async function loadSession(): Promise<void> {
  const text = await pickTextFile(document, ".json,application/json");
  if (text === null) return;
  const refused = importSessionFile(storage, text);
  if (refused !== null) {
    await showDialog(document, "Session file not loaded", refused + " Nothing was changed.");
    return;
  }
  renderBar();
  if (waiting !== null && state() === "present") {
    const run = waiting;
    const answer = await showDialog(document, "Session loaded", "The test session was loaded. Run this SCO's checks now?", ["Run the checks", "Not now"]);
    if (answer === "Run the checks") {
      waiting = null;
      renderBar();
      run();
    }
  } else {
    await showDialog(document, "Session loaded", "The test session was loaded.");
  }
}

let bar: HTMLElement | null = null;

function renderBar(): void {
  if (role !== "sco" || document.body === null) return;
  if (bar === null) {
    bar = document.createElement("div");
    bar.id = "lmsrte-bar";
    bar.attachShadow({ mode: "open" });
    document.body.prepend(bar);
  }
  const st = state();
  const root = bar.shadowRoot!;
  const status =
    storageBlocked ? "site data blocked" : st === "present" ? "a test session is present" : st === "missing" ? "no test session" : "the test session is damaged";
  root.replaceChildren();
  const style = document.createElement("style");
  style.textContent =
    ":host{all:initial;display:block}" +
    ".bar{font:13px/1.4 system-ui,sans-serif;color:#111;background:#eef1f6;border-bottom:1px solid #b8c0cc;padding:.35rem .6rem;display:flex;flex-wrap:wrap;gap:.4rem .8rem;align-items:center}" +
    ".bar strong{font-weight:600}button{font:inherit;padding:.15rem .6rem;cursor:pointer}" +
    ".notice{flex-basis:100%;background:#fff4e5;border:1px solid #d9a441;padding:.4rem .6rem;white-space:pre-wrap}";
  const div = document.createElement("div");
  div.className = "bar";
  const label = document.createElement("span");
  const strong = document.createElement("strong");
  strong.textContent = "LMS test";
  label.append(strong, ": " + status);
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Open test console";
  open.addEventListener("click", openConsole);
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save session file";
  save.addEventListener("click", () => void saveSession());
  const load = document.createElement("button");
  load.type = "button";
  load.textContent = "Load session file";
  load.addEventListener("click", () => void loadSession());
  div.append(label, open, save, load);
  if (waiting !== null) {
    const notice = document.createElement("div");
    notice.className = "notice";
    notice.setAttribute("role", "alert");
    if (storageBlocked) {
      notice.textContent = "This SCO's checks did not run. " + BLOCKED_MESSAGE;
    } else if (st === "present") {
      // a session arrived after this page loaded (started in the console, or loaded from a file): the tester decides
      notice.append("A test session is present now. This SCO's checks have not run yet. ");
      const run = document.createElement("button");
      run.type = "button";
      run.textContent = "Run this SCO's checks";
      run.addEventListener("click", () => standIn.run(waiting!));
      notice.append(run);
    } else {
      notice.textContent = "This SCO's checks did not run. " + blockedMessage(st);
    }
    div.append(notice);
  }
  root.append(style, div);
}

const standIn = {
  /** runs a SCO's checks (its onload function) only when a test session is present */
  run(fn: () => void): void {
    if (!storageBlocked && state() === "present") {
      waiting = null;
      renderBar();
      fn();
      return;
    }
    waiting = fn;
    renderBar();
  },
  ieGetYear,
  openConsole,
  /** what this page found: for the console and for tests */
  get storageBlocked(): boolean {
    return storageBlocked;
  },
};

Object.assign(window, { lmsRTEApplet: applet, lmsRTEStandIn: standIn });
if (role === "sco") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderBar);
  else renderBar();
  // the session can start or end in another window (the console): keep the bar's state current
  window.addEventListener("storage", (e) => {
    if (e.key === null || e.key === SESSION_KEY) renderBar();
  });
}
