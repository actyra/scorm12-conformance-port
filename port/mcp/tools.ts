/**
 * MCP tool definitions and handlers for the SCORM 1.2 SCO RTE conformance port.
 *
 * Output size: MCP clients cap tool results (Claude Code at about 25k tokens by default), and a
 * buggy course can make thousands of failing calls. Lists are therefore paged against a character
 * budget (next_offset says where to continue) and failures are grouped by message.
 */
import {
  runApiScript,
  checkValue,
  explainError,
  validateScript,
  resolveLearner,
  InputError,
  type CallRecord,
  type LogLine,
} from "./engine.ts";
import { SessionServer, logLine, type Session, type CallEvent } from "./sessions.ts";
import { NOTABLE, FAILING, notable, failed, groupFailures, finishVerdict, packageScoResult, type Item, type FailureGroup } from "./report.ts";
import { openInBrowser, shouldOpenBrowser } from "./open.ts";
import { checkContentPackage, checkMetadata } from "./conformance.ts";

export { groupFailures, type FailureGroup };

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ToolResult {
  summary: string;
  data: Record<string, unknown>;
}

/** Characters of list items per result (the result also repeats them as text: keep both under the cap). */
const LIST_BUDGET = 40000;
const FAILURE_DETAILS = 25;

const LEARNER_SCHEMA = {
  type: "object",
  description:
    "Learner/launch values the LMS reports to the SCO. Omitted fields use the original suite's page defaults (student_id User01, student_name \"Student, Joe\", credit, normal, time_limit_action \"continue,no message\").",
  properties: {
    student_id: { type: "string" },
    student_name: { type: "string" },
    credit: { type: "string", description: "credit or no-credit" },
    lesson_mode: { type: "string", description: "normal, browse or review" },
    launch_data: { type: "string" },
    comments_from_lms: { type: "string" },
    mastery_score: { type: "string" },
    max_time_allowed: { type: "string" },
    time_limit_action: { type: "string" },
  },
  additionalProperties: false,
};

export const TOOLS: ToolDef[] = [
  {
    name: "check_value",
    title: "Check one SCORM 1.2 value",
    description:
      "Asks the SCORM 1.2 conformance engine (a verified port of the ADL Test Suite 1.2.7) whether LMSSetValue(element, value) is accepted in a fresh, initialized session, and what LMSGetValue(element) returns afterwards. Use it to check element names, formats (for example CMITimespan HH:MM:SS for cmi.core.session_time) and read-only/write-only rules before or while writing course code.",
    inputSchema: {
      type: "object",
      properties: {
        element: { type: "string", description: "Data model element, e.g. cmi.core.lesson_status" },
        value: { type: "string", description: "Value the course would send" },
        learner: LEARNER_SCHEMA,
      },
      required: ["element", "value"],
      additionalProperties: false,
    },
  },
  {
    name: "explain_error",
    title: "Explain a SCORM 1.2 error code",
    description: "Returns the original test suite's description and diagnostic text for a SCORM 1.2 API error code (0, 101, 201, 202, 203, 301, 401, 402, 403, 404, 405).",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string", description: "Error code as returned by LMSGetLastError()" } },
      required: ["code"],
      additionalProperties: false,
    },
  },
  {
    name: "run_api_script",
    title: "Run a SCORM 1.2 API call sequence",
    description:
      "Runs a sequence of SCORM 1.2 API calls against a fresh conformance-test session and returns, per call, the return value, any exception, the error code afterwards, and the suite's warnings and failures; plus failures grouped by message and the suite's verdict if LMSFinish succeeded. Use it to test the exact call sequence your course code makes without a browser. Each call is [method, ...args], e.g. [\"LMSInitialize\",\"\"], [\"LMSSetValue\",\"cmi.core.lesson_status\",\"completed\"], [\"LMSFinish\",\"\"]. Long results are paged: pass next_offset back as offset with the same calls.",
    inputSchema: {
      type: "object",
      properties: {
        calls: {
          type: "array",
          description: "Ordered calls. Methods: LMSInitialize, LMSFinish, LMSGetValue, LMSSetValue, LMSCommit, LMSGetLastError, LMSGetErrorString, LMSGetDiagnostic. Arguments are strings or null.",
          items: { type: "array", items: { type: ["string", "null"] }, minItems: 1 },
        },
        learner: LEARNER_SCHEMA,
        verbose: { type: "boolean", description: "Include every log line, not only warnings and failures. Default false." },
        offset: { type: "integer", minimum: 0, description: "First call index to list. Default 0. The whole script always runs; this only pages the per-call list." },
      },
      required: ["calls"],
      additionalProperties: false,
    },
  },
  {
    name: "start_sco_session",
    title: "Start a SCO run-time test of a course package",
    description:
      "Serves a SCORM 1.2 course package (folder or .zip) on a loopback web server and returns a harness URL. The harness page acts as the LMS: window.API is the conformance engine, and the SCO named in imsmanifest.xml is launched in a frame. Steps: open harness_url ONCE in a browser tool (for example Playwright); go through the course along every path you want tested (the test only sees calls the course actually makes); then press the harness's \"End SCO\" button (or run window.scormHarness.endSco() in the page), which unloads the SCO like the original suite's Complete Test so courses that call LMSFinish when unloaded can finish; then call finish_sco_session. A session records one page load; to test again, start a new session. Locating the launch file is not a Content Package conformance check.",
    inputSchema: {
      type: "object",
      properties: {
        package_path: { type: "string", description: "Absolute path to the course folder (containing imsmanifest.xml) or to the .zip" },
        launch_href: { type: "string", description: "Optional launch file relative to the package root, overriding the manifest" },
        learner: LEARNER_SCHEMA,
        init_timeout_seconds: { type: "string", description: "Seconds the SCO has to call LMSInitialize before the test fails. Default 20 (the original page's default)." },
      },
      required: ["package_path"],
      additionalProperties: false,
    },
  },
  {
    name: "get_sco_log",
    title: "Read a SCO test session's log",
    description: "Returns the API calls recorded so far in a session started with start_sco_session, in order, with return values, error codes and the suite's warnings and failures, plus failures grouped by message. Long sessions are paged: pass next_offset back as offset. only_failures lists just the calls with failed checks.",
    inputSchema: {
      type: "object",
      properties: {
        session_id: { type: "string" },
        offset: { type: "integer", minimum: 0, description: "First call index to list. Default 0." },
        limit: { type: "integer", minimum: 1, maximum: 1000, description: "Maximum calls to list. Default 100 (fewer if the size budget is reached)." },
        verbose: { type: "boolean", description: "Include every log line. Default false." },
        only_failures: { type: "boolean", description: "List only calls with failed checks or exceptions. Default false." },
      },
      required: ["session_id"],
      additionalProperties: false,
    },
  },
  {
    name: "finish_sco_session",
    title: "Finish a SCO test session and get the verdict",
    description:
      "Waits until the harness has sent every recorded call, closes the session and returns the verdict. Press End SCO in the harness first (see start_sco_session). If the course called LMSFinish(\"\") successfully, the verdict is the one the suite's conformance reporter wrote. If it never did, the result is NON-CONFORMANT with \"LMSFinish() was never called\", exactly what the original suite reports when a test is ended without LMSFinish. Failures are grouped by message with the first call indexes; page through all of them with get_sco_log only_failures. For a SCO tested as part of a package, content_package_sco_result is what the original's Content Package page makes of this test: passed false on any failed or terminate line, whatever the verdict.",
    inputSchema: {
      type: "object",
      properties: { session_id: { type: "string" } },
      required: ["session_id"],
      additionalProperties: false,
    },
  },
  {
    name: "check_content_package",
    title: "Run the Content Package conformance test on a course package",
    description:
      "Replays the original suite's Content Package Conformance Test on a package and returns what the original prints: its screen log word for word, failed and warning lines of CP_Log.htm and of each meta-data log, its list of SCOs in its own order, and its verdict line when it prints one. A .zip runs the \"pif\" option (the zip is extracted the way the original's Java 8 and Windows extract it, without writing anything to disk); a folder runs \"media\" (or \"manifest\"). A package with SCOs gets no verdict until its SCO tests have run: the result gives sco_package_path and each SCO's launch_href for start_sco_session (for a zip, a folder holding the extraction as the original leaves it); run each, then call this tool again with sco_verdict as next_step says. A SCO no launch_href can stand for has launch_href null and a launch_note, and the package verdict then cannot be completed with these tools. Anything the port cannot replay exactly is reported as not checked, with the reason. The result is a replay of the original's test, not ADL certification.",
    inputSchema: {
      type: "object",
      properties: {
        package_path: { type: "string", description: "Absolute path to the course .zip, or to the folder with imsmanifest.xml at its root" },
        option: { type: "string", enum: ["pif", "media", "manifest"], description: "The original's test option. Default: pif for a .zip, media for a folder. manifest tests the manifest alone and can never give a conformance verdict." },
        pif_type: { type: "string", enum: ["aggregation", "resource"], description: "What the package is, as the original's page asks: a content aggregation package (default) or a resource package" },
        sco_verdict: { type: "boolean", description: "The SCO tests' outcome by the original page's rule: false if any listed SCO's finish_sco_session gave content_package_sco_result.passed false; true only if every one gave true. If any gave null, do not guess: follow its reason. Omit until they have run." },
        verbose: { type: "boolean", description: "List every log line (within a size budget), not only failed, warning and verdict lines. Default false." },
      },
      required: ["package_path"],
      additionalProperties: false,
    },
  },
  {
    name: "check_metadata",
    title: "Run the Meta-data conformance test on a meta-data file",
    description:
      "Replays the original suite's Meta-data Conformance Test on one IMS meta-data XML file and returns the original's return value and screen log word for word (and, with verbose, its MD_Log.htm). Meta-data inside or referenced by a content package is tested by check_content_package instead. The result is a replay of the original's test, not ADL certification.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Absolute path to the meta-data .xml file" },
        test_type: { type: "string", enum: ["asset", "sco", "contentaggregation"], description: "What the meta-data describes, as the original's page asks" },
        verbose: { type: "boolean", description: "Include the MD_Log.htm text. Default false." },
      },
      required: ["path", "test_type"],
      additionalProperties: false,
    },
  },
];

function str(args: Record<string, unknown>, key: string, required: boolean): string | undefined {
  const v = args[key];
  if (v === undefined) {
    if (required) throw new InputError(`${key} is required`);
    return undefined;
  }
  if (typeof v !== "string") throw new InputError(`${key} must be a string`);
  return v;
}

function intArg(args: Record<string, unknown>, key: string, dflt: number, min: number, max: number): number {
  const v = args[key];
  if (v === undefined) return dflt;
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new InputError(`${key} must be an integer from ${min} to ${max}`);
  return v;
}

function boolArg(args: Record<string, unknown>, key: string): boolean {
  const v = args[key];
  if (v === undefined) return false;
  if (typeof v !== "boolean") throw new InputError(`${key} must be a boolean`);
  return v;
}

function fromRecord(r: CallRecord): Item {
  const [method, ...args] = r.call;
  return { index: r.index, method, args, returned: r.returned, threw: r.threw, errorCode: r.errorCode, log: r.log };
}

function fromEvent(e: CallEvent, index: number): Item {
  const item: Item = { index, method: e.method, args: e.args, returned: e.returned, threw: e.threw, errorCode: e.errorCode, log: e.log.map(logLine) };
  if (e.verdict !== undefined) item.verdict = e.verdict;
  return item;
}

function shape(i: Item, verbose: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = { index: i.index, call: [i.method, ...i.args], returned: i.returned, errorCode: i.errorCode };
  if (i.threw) out.threw = i.threw;
  const lines = verbose ? i.log : notable(i.log);
  if (lines.length) out[verbose ? "log" : "problems"] = lines;
  if (i.verdict !== undefined) out.verdict = i.verdict;
  return out;
}

/** Takes items from the list in order until the count limit or the character budget is reached. */
function page(items: Item[], verbose: boolean, limit: number): { listed: Record<string, unknown>[]; next: number | null } {
  const listed: Record<string, unknown>[] = [];
  let used = 0;
  for (let k = 0; k < items.length; k++) {
    if (listed.length >= limit) return { listed, next: items[k].index };
    const s = shape(items[k], verbose);
    const size = JSON.stringify(s).length + 1;
    if (listed.length > 0 && used + size > LIST_BUDGET) return { listed, next: items[k].index };
    listed.push(s);
    used += size;
  }
  return { listed, next: null };
}

function sessionOrThrow(server: SessionServer, args: Record<string, unknown>): Session {
  const id = str(args, "session_id", true)!;
  const s = server.get(id);
  if (!s) throw new InputError(`unknown session_id ${id}`);
  return s;
}

function sessionState(server: SessionServer, s: Session) {
  const events = server.orderedEvents(s);
  const items: Item[] = [];
  const other = [];
  for (const e of events) {
    if (e.kind === "call") items.push(fromEvent(e, items.length));
    else other.push(e);
  }
  const initialized = items.some((c) => c.method === "LMSInitialize" && c.returned === "true");
  const finish = items.find((c) => c.method === "LMSFinish" && c.returned === "true");
  const scoEnded = other.some((e) => e.kind === "sco-ended");
  const sessionMessages = other.map((e) =>
    e.kind === "log" ? { event: "log", ...logLine(e) } : e.kind === "launch" ? { event: "launch", url: e.url } : e.kind === "terminate" ? { event: "terminate", code: e.code } : { event: "sco-ended" },
  );
  return { items, sessionMessages, initialized, finish, scoEnded, inFlight: server.inFlight(s) };
}

function runNotes(s: Session): string[] {
  const notes: string[] = [];
  if (s.pageLoads > 1) notes.push(`the harness URL was loaded ${s.pageLoads} times; only the first load ran (a session records one run; start a new session to test again)`);
  if (s.rejectedBatches > 0) notes.push(`${s.rejectedBatches} event batches from another page load were refused`);
  return notes;
}

export async function callTool(server: SessionServer, name: string, rawArgs: unknown): Promise<ToolResult> {
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  if (typeof args !== "object" || Array.isArray(args)) throw new InputError("arguments must be an object");

  switch (name) {
    case "check_value": {
      const r = checkValue(str(args, "element", true)!, str(args, "value", true)!, resolveLearner(args.learner));
      const summary = r.accepted
        ? `Accepted: LMSSetValue("${r.element}", "${r.value}") returned "true", error 0. LMSGetValue afterwards returned ${JSON.stringify(r.readBack.returned)} (error ${r.readBack.errorCode}).`
        : `Refused: LMSSetValue("${r.element}", "${r.value}") returned ${JSON.stringify(r.setReturned)}, error ${r.errorCode} (${r.error.description || "unknown"}).`;
      return { summary, data: r as unknown as Record<string, unknown> };
    }

    case "explain_error": {
      const e = explainError(str(args, "code", true)!);
      const summary = e.known
        ? `${e.code}: ${e.description}${e.diagnostic ? ". " + e.diagnostic : ""}`
        : `"${e.code}" is not a SCORM 1.2 error code known to the suite (LMSGetErrorString would return "101" for it).`;
      return { summary, data: e as unknown as Record<string, unknown> };
    }

    case "run_api_script": {
      const calls = validateScript(args.calls);
      const verbose = boolArg(args, "verbose");
      const offset = intArg(args, "offset", 0, 0, Number.MAX_SAFE_INTEGER);
      const { records, verdict } = runApiScript(calls, resolveLearner(args.learner));
      const items = records.map(fromRecord);
      const failing = items.filter(failed);
      const { listed, next } = page(items.slice(offset), verbose, Number.MAX_SAFE_INTEGER);
      const summary =
        `${records.length} calls run, ${failing.length} with failed checks.` +
        (verdict ? ` Verdict from the suite's reporter: ${verdict}.` : " LMSFinish did not succeed, so the suite wrote no verdict.") +
        (next !== null ? ` Listed calls ${offset}-${next - 1}; pass offset ${next} for more.` : "");
      return {
        summary,
        data: { verdict, total_calls: records.length, failing_calls: failing.length, failure_groups: groupFailures(failing), offset, next_offset: next, calls: listed },
      };
    }

    case "start_sco_session": {
      const timeout = str(args, "init_timeout_seconds", false) ?? "20";
      const { session, harnessUrl } = await server.createSession(
        str(args, "package_path", true)!,
        resolveLearner(args.learner),
        timeout,
        str(args, "launch_href", false),
      );
      const p = session.pkg;
      const ready = p.launch !== null;
      // In Claude Desktop there is usually no browser tool: the page opens in the person's own browser
      // and the person goes through the course.
      const opened = ready && shouldOpenBrowser() && openInBrowser(harnessUrl);
      const summary = !ready
        ? `Session ${session.id} created but no launch file was found; pass launch_href. Notes: ${p.notes.join("; ")}`
        : opened
          ? `Session ${session.id} ready and the test page is open in the user's browser (${harnessUrl}). Ask the user to go through the course there, press End SCO in the bar at the top, and tell you when that is done; then call finish_sco_session. Launch file: ${p.launch}.`
          : `Session ${session.id} ready. Open ${harnessUrl} once in a browser tool, go through the course, press End SCO in the harness bar (or call window.scormHarness.endSco()), then call finish_sco_session. Launch file: ${p.launch}.`;
      return {
        summary,
        data: {
          session_id: session.id,
          harness_url: ready ? harnessUrl : null,
          opened_in_browser: opened,
          package_root: p.root,
          extracted_from_zip: p.extracted,
          manifest_found: p.manifestFound,
          schema_version: p.schemaVersion,
          sco_resources: p.scos,
          launch: p.launch,
          notes: p.notes,
          not_checked: "The Content Package conformance test is not ported yet; the manifest was only read to find the launch file.",
        },
      };
    }

    case "get_sco_log": {
      const s = sessionOrThrow(server, args);
      const offset = intArg(args, "offset", 0, 0, Number.MAX_SAFE_INTEGER);
      const limit = intArg(args, "limit", 100, 1, 1000);
      const verbose = boolArg(args, "verbose");
      const onlyFailures = boolArg(args, "only_failures");
      const st = sessionState(server, s);
      const failing = st.items.filter(failed);
      const pool = (onlyFailures ? failing : st.items).filter((i) => i.index >= offset);
      const { listed, next } = page(pool, verbose, limit);
      const summary =
        s.events.size === 0
          ? "No events yet: the harness page has not been opened, or the SCO has not loaded."
          : `${st.items.length} API calls recorded, ${failing.length} with failed checks. Initialized: ${st.initialized}. LMSFinish succeeded: ${Boolean(st.finish)}. SCO ended: ${st.scoEnded}.` +
            (st.inFlight ? ` ${st.inFlight} events still arriving.` : "") +
            (next !== null ? ` More: pass offset ${next}.` : "");
      return {
        summary,
        data: {
          session_id: s.id,
          closed: s.closed,
          last_event_at: s.lastEventAt,
          total_calls: st.items.length,
          failing_calls: failing.length,
          initialized: st.initialized,
          finished: Boolean(st.finish),
          sco_ended: st.scoEnded,
          events_in_flight: st.inFlight,
          notes: runNotes(s),
          session_messages: st.sessionMessages,
          failure_groups: groupFailures(failing),
          offset,
          next_offset: next,
          calls: listed,
        },
      };
    }

    case "finish_sco_session": {
      const s = sessionOrThrow(server, args);
      const wait = await server.waitForQuiet(s);
      const st = sessionState(server, s);
      server.close(s.id);
      const failing = st.items.filter(failed);
      const sessionFailures = st.sessionMessages.filter((m) => m.event === "log" && "type" in m && FAILING.has(m.type as string));
      const notes = runNotes(s);
      if (!wait.settled) notes.push(`events were still arriving after ${wait.waitedMs} ms; the record may be incomplete (${st.inFlight} out of order)`);
      const { verdict, basis } = finishVerdict(st.finish);
      // every line the run-time test wrote: each call's (the reporter's lines are on LMSFinish's) and the session's own
      const written = [...st.items.flatMap((i) => i.log), ...st.sessionMessages.flatMap((m) => (m.event === "log" && "type" in m ? [{ type: String(m.type), message: String(m.message) }] : []))];
      const forPackage = packageScoResult(written, Boolean(st.finish));
      if (!st.finish) {
        if (!st.scoEnded) {
          notes.push(
            "The SCO was never ended. Many courses call LMSFinish only when unloaded; press End SCO in the harness (or call window.scormHarness.endSco()) before finish_sco_session. This session is now closed: start a new one to retest.",
          );
        }
      }
      const details = failing.slice(0, FAILURE_DETAILS).map((i) => ({
        index: i.index,
        call: [i.method, ...i.args],
        errorCode: i.errorCode,
        threw: i.threw ?? undefined,
        lines: i.log.filter((l) => NOTABLE.has(l.type)),
      }));
      const summary =
        `Verdict: ${verdict}. ${basis} ${st.items.length} calls, ${failing.length} with failed checks` +
        (failing.length ? ` (${groupFailures(failing).length} distinct failure messages).` : ".") +
        (notes.length ? " NOTE: " + notes.join(" ") : "");
      return {
        summary,
        data: {
          session_id: s.id,
          verdict,
          basis,
          total_calls: st.items.length,
          initialized: st.initialized,
          finished: Boolean(st.finish),
          sco_ended: st.scoEnded,
          settled: wait.settled,
          waited_ms: wait.waitedMs,
          notes,
          failing_calls: failing.length,
          failure_groups: groupFailures(failing),
          failures: details,
          failures_listed: details.length,
          more_failures: failing.length > details.length ? "use get_sco_log with only_failures and next_offset to page through the rest" : null,
          session_failures: sessionFailures,
          reporter_log: st.finish ? st.finish.log : [],
          content_package_sco_result: forPackage,
          caveat: "Only calls made along the paths taken in the browser were tested. Content Package and Meta-data conformance are checked by check_content_package and check_metadata, not by this tool.",
        },
      };
    }

    case "check_content_package": {
      const option = str(args, "option", false);
      if (option !== undefined && option !== "pif" && option !== "media" && option !== "manifest") throw new InputError('option must be "pif", "media" or "manifest"');
      const v = args.sco_verdict;
      if (v !== undefined && typeof v !== "boolean") throw new InputError("sco_verdict must be a boolean");
      return checkContentPackage({
        path: str(args, "package_path", true)!,
        option,
        pifType: str(args, "pif_type", false),
        scoVerdict: v as boolean | undefined,
        verbose: boolArg(args, "verbose"),
      });
    }

    case "check_metadata":
      return checkMetadata({ path: str(args, "path", true)!, testType: str(args, "test_type", true)!, verbose: boolArg(args, "verbose") });
  }
  throw new InputError(`unknown tool ${name}`);
}
