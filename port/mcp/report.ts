/**
 * Classifies recorded API calls, groups their failures and states the finish verdict.
 *
 * Has no Node imports, so the MCP server (tools.ts) and the in-browser checker (web/) report
 * results by the same rules.
 */
import type { LogLine } from "./engine.ts";

/** Suite log types worth showing (warning, failed, terminate) and the ones that count as failures. */
export const NOTABLE = new Set(["1", "3", "4"]);
export const FAILING = new Set(["3", "4"]);

export function notable(log: LogLine[]): LogLine[] {
  return log.filter((l) => NOTABLE.has(l.type));
}

/** A call in the neutral shape used for grouping and listing. */
export interface Item {
  index: number;
  method: string;
  args: unknown[];
  returned: string | null;
  threw: string | null;
  errorCode: string;
  log: LogLine[];
  verdict?: string | null;
}

export function failed(i: Item): boolean {
  return i.threw !== null || i.log.some((l) => FAILING.has(l.type));
}

export const FIRST_CALLS_PER_GROUP = 5;

export interface FailureGroup {
  message: string;
  kind: string;
  calls: number;
  first_calls: number[];
}

/** Groups failed checks by message (exceptions as "threw <class>"), in order of first occurrence. */
export function groupFailures(items: Item[]): FailureGroup[] {
  const groups = new Map<string, FailureGroup>();
  for (const i of items) {
    const seen = new Set<string>();
    const msgs: { message: string; kind: string }[] = i.log.filter((l) => FAILING.has(l.type)).map((l) => ({ message: l.message, kind: l.kind }));
    if (i.threw) msgs.push({ message: `threw ${i.threw}`, kind: "exception" });
    for (const m of msgs) {
      const key = m.kind + "\u0000" + m.message;
      if (seen.has(key)) continue;
      seen.add(key);
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { message: m.message, kind: m.kind, calls: 0, first_calls: [] }));
      g.calls++;
      if (g.first_calls.length < FIRST_CALLS_PER_GROUP) g.first_calls.push(i.index);
    }
  }
  return [...groups.values()];
}

/**
 * The verdict when a SCO test ends. If LMSFinish("") succeeded, it is what the suite's conformance
 * reporter wrote at that moment. If it never did, the original suite's End Test path writes
 * "LMSFinish() was never called" and NON-CONFORMANT, so this reports the same.
 */
/**
 * One SCO's part in a Content Package verdict, by the rule of the original's Content Package page
 * (ContentPackageInstructions.htm). Once the SCO tests start, its writeLogEntry sets overallSCOResult false
 * on any line of type FAILED (3) or TERMINATE (4) (lines 533-544), and every line the run-time test writes
 * passes through it: org.adl.util.LogWriterLocal.writeMsg evals writeLogEntry("<type>", "<message>") in
 * the page. The verdict a SCO's reporter writes plays no part of its own; only line types do.
 * Complete Test (endTest) writes nothing of its own. Abort Test (abortTest) writes FAILED and TERMINATE and
 * never calls setSCOConformance, so after it the package gets no verdict at all.
 */
export interface PackageScoResult {
  /** true: counts as passed; false: fails the package; null: the original's outcome cannot be told from the record */
  passed: boolean | null;
  reason: string;
}

export function packageScoResult(lines: readonly { type: string; message: string }[], lmsFinishSucceeded: boolean): PackageScoResult {
  const failing = lines.filter((l) => FAILING.has(l.type));
  // LogWriterLocal does not escape quotes or backslashes in a message containing "href", and JScript ends a
  // string literal at U+2028/U+2029: the eval of such a line can throw, and the page never sees it
  const unsure = failing.filter((l) => /[\u2028\u2029]/.test(l.message) || (l.message.includes("href") && /["\\]/.test(l.message)));
  if (failing.length > unsure.length) {
    return { passed: false, reason: `${failing.length - unsure.length} failed or terminate line(s) logged; the original's page counts the SCO test as failed` };
  }
  if (unsure.length > 0) {
    return { passed: null, reason: `every failed or terminate line (${unsure.length}) holds text the original's log writer does not escape, so whether its page saw them cannot be told from the record` };
  }
  if (!lmsFinishSucceeded) {
    return {
      passed: null,
      reason:
        "LMSFinish never succeeded. In the original the person decides: Complete Test writes no failure, so this SCO would not count against the package; Abort Test ends the test with no package verdict at all. Ask the person, or report that the package has no verdict.",
    };
  }
  return { passed: true, reason: "no failed or terminate line was logged" };
}

export function finishVerdict(finish: { verdict?: string | null } | null | undefined): { verdict: string; basis: string } {
  if (finish) {
    return { verdict: finish.verdict ?? "NON-CONFORMANT", basis: "Written by the suite's conformance reporter when LMSFinish(\"\") succeeded." };
  }
  return {
    verdict: "NON-CONFORMANT",
    basis: "LMSFinish() was never called. The original suite reports exactly this when a test is ended without LMSFinish.",
  };
}
