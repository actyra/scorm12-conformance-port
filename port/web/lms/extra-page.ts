/**
 * extra/extra.js, the script of the port's extra-checks SCO (ExtraLMSChecks.zip, built by
 * scripts/build-lms-extra.ts). What each launch checks and why: src/lms/extra-checks.ts.
 *
 * On load: find the LMS's API, LMSInitialize, read the five elements, decide the launch from the course's
 * record in this browser, make the launch's writes, LMSCommit, store the record, and show the results and what
 * to do next. Only then LMSFinish, from the "Finish this launch" button or when the page is left (finishLater):
 * many LMSs close the SCO on LMSFinish. It shows no pop-up dialog; everything is on the page.
 *
 * document.body.dataset.state tells a driver where the page stopped: "launched-1", "launched-2",
 * "launched-3", "done", "refused", "no-api" or "failed".
 */
import {
  EXTRA_KEY, LAUNCHES, READ_ELEMENTS, CHECK_TITLES, planLaunch, recordLaunch, finished, parseRecord, summarize, checkLine,
  type ExtraRecord, type Readings, type WriteResult,
} from "../../src/lms/extra-checks.ts";

interface Api {
  LMSInitialize(arg: string): unknown;
  LMSFinish(arg: string): unknown;
  LMSGetValue(element: string): unknown;
  LMSSetValue(element: string, value: string): unknown;
  LMSCommit(arg: string): unknown;
  LMSGetLastError(): unknown;
}

/** SCORM 1.2 RTE 3.3.6.1: the LMS's API object is named API, in a window above the SCO or in the opener's */
function apiIn(start: Window | null): Api | null {
  let w = start;
  for (let i = 0; w !== null && i < 10; i++) {
    try {
      const api = (w as unknown as { API?: Api }).API;
      if (api) return api;
    } catch {
      // a window on another origin: the API cannot be there for this SCO
    }
    if (w.parent === w) break;
    w = w.parent;
  }
  return null;
}

function findApi(): Api | null {
  return apiIn(window) ?? apiIn(window.opener as Window | null);
}

const statusEl = document.getElementById("status")!;
const nextEl = document.getElementById("next")!;
const checksEl = document.getElementById("checks")!;
const callsEl = document.getElementById("calls")!;
const resetButton = document.getElementById("reset") as HTMLButtonElement;
const finishButton = document.getElementById("finish") as HTMLButtonElement;

function setState(state: string, status: string, next: string): void {
  document.body.dataset.state = state;
  statusEl.textContent = status;
  nextEl.textContent = next;
}

function showChecks(record: ExtraRecord | null): void {
  const s = summarize(record);
  checksEl.replaceChildren(
    ...s.checks.map((c) => {
      const li = document.createElement("li");
      li.className = c.passed ? "passed" : "failed";
      li.textContent = checkLine(c);
      return li;
    }),
  );
}

function logCall(text: string): void {
  const li = document.createElement("li");
  li.textContent = text;
  callsEl.append(li);
}

let storage: Storage | null = null;
try {
  storage = window.localStorage;
  storage.getItem(EXTRA_KEY);
} catch {
  storage = null;
}

resetButton.addEventListener("click", () => {
  if (resetButton.dataset.armed !== "yes") {
    resetButton.dataset.armed = "yes";
    resetButton.textContent = "Press again to remove this browser's record of the extra checks";
    return;
  }
  storage?.removeItem(EXTRA_KEY);
  resetButton.dataset.armed = "";
  resetButton.textContent = "Start again in this browser";
  showChecks(null);
  setState(
    "reset",
    "This browser's record of the extra checks was removed.",
    "Have the LMS start a new attempt of this course for the learner (or enroll a learner who has never taken it), then launch it. That launch is launch 1 of 3.",
  );
});

function run(): void {
  if (storage === null) {
    setState("failed", "This browser does not let this page keep data, so the extra checks cannot count the launches.", "Allow this site to keep data, or use another browser.");
    return;
  }
  const api = findApi();
  if (api === null) {
    setState("no-api", "No SCORM 1.2 API was found above this page.", "Launch this course from the LMS.");
    return;
  }
  const call = (name: string, f: () => unknown): string => {
    const v = String(f());
    logCall(`${name} returned "${v}"`);
    return v;
  };
  const lastError = (): string => String(api.LMSGetLastError());
  const init = call('LMSInitialize("")', () => api.LMSInitialize(""));
  if (init !== "true") {
    setState("failed", `LMSInitialize("") returned "${init}" (error ${lastError()}). The extra checks did not run.`, "ADL's test reports that kind of failure.");
    return;
  }
  const readings = {} as Readings;
  for (const e of READ_ELEMENTS) {
    const value = call(`LMSGetValue("${e}")`, () => api.LMSGetValue(e));
    readings[e] = { value, error: lastError() };
  }
  // From here on the page always shows what it found before it calls LMSFinish (finishLater).
  const stored = parseRecord(storage.getItem(EXTRA_KEY));
  if (stored === "damaged") {
    setState("refused", "This browser's record of the extra checks is damaged, so the launches cannot be counted. Nothing was written to the LMS.", `Use "Start again in this browser" below. ${FINISH_THEN_LEAVE}`);
    finishLater(api, call);
    return;
  }
  const plan = planLaunch(stored, readings);
  if (plan.kind === "refuse") {
    showChecks(stored);
    setState("refused", plan.reason, FINISH_THEN_LEAVE);
    finishLater(api, call);
    return;
  }
  if (plan.kind === "done") {
    showChecks(stored);
    const s = summarize(stored);
    setState("done", `All ${LAUNCHES} launches were made earlier. ${s.passed ? "Both extra checks passed." : "At least one extra check failed."} These checks are not part of ADL's verdict.`, `Nothing more to do. Nothing was written to the LMS in this launch. ${FINISH_THEN_LEAVE}`);
    finishLater(api, call);
    return;
  }
  const writes: WriteResult[] = plan.writes.map((w) => {
    const returned = call(`LMSSetValue("${w.element}", "${w.value}")`, () => api.LMSSetValue(w.element, w.value));
    return { ...w, returned, error: lastError() };
  });
  const commit = call('LMSCommit("")', () => api.LMSCommit(""));
  const record = recordLaunch(stored, readings, plan, writes, commit);
  storage.setItem(EXTRA_KEY, JSON.stringify(record));
  showChecks(record);
  if (plan.launch < LAUNCHES) {
    setState(
      `launched-${plan.launch}`,
      `Launch ${plan.launch} of ${LAUNCHES} is done.`,
      `${FINISH_THEN_LEAVE} Then log out of the LMS, log in again as the same learner, and launch this course again, in this same browser.`,
    );
  } else {
    const s = summarize(record);
    setState(
      "launched-3",
      `Launch ${LAUNCHES} of ${LAUNCHES} is done. ${s.passed ? "Both extra checks passed." : "At least one extra check failed."} These checks are not part of ADL's verdict.`,
      `Nothing more to do. ${FINISH_THEN_LEAVE}`,
    );
  }
  finishLater(api, call, (returned) => {
    const now = parseRecord(storage!.getItem(EXTRA_KEY));
    if (now !== null && now !== "damaged" && now.launches.length === record.launches.length) storage!.setItem(EXTRA_KEY, JSON.stringify(finished(now, returned)));
  });
}

const FINISH_THEN_LEAVE = 'Press "Finish this launch", then leave the course.';

/**
 * Calls LMSFinish only after the page shows what it found: from the "Finish this launch" button, or when the
 * page is left without it (pagehide). Many LMSs close the SCO as soon as they get LMSFinish, so a page that
 * finished first would never show its results there. `after` gets what LMSFinish returned.
 */
function finishLater(api: Api, call: (name: string, f: () => unknown) => string, after?: (returned: string) => void): void {
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    finishButton.disabled = true;
    finishButton.textContent = "This launch is finished";
    let returned: string;
    try {
      returned = call('LMSFinish("")', () => api.LMSFinish(""));
    } catch (e) {
      returned = `threw ${e instanceof Error ? e.message : String(e)}`;
    }
    after?.(returned);
  };
  finishButton.hidden = false;
  finishButton.addEventListener("click", finish);
  window.addEventListener("pagehide", finish);
}

// the titles of the checks, before any has run
document.getElementById("plan")!.replaceChildren(
  ...Object.values(CHECK_TITLES).map((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    return li;
  }),
);
try {
  run();
} catch (e) {
  setState("failed", `The extra checks stopped: ${e instanceof Error ? e.message : String(e)}`, "If an LMS call threw this, the LMS's API is at fault; ADL's test checks the API itself.");
}
