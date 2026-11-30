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
export function finishVerdict(finish: { verdict?: string | null } | null | undefined): { verdict: string; basis: string } {
  if (finish) {
    return { verdict: finish.verdict ?? "NON-CONFORMANT", basis: "Written by the suite's conformance reporter when LMSFinish(\"\") succeeded." };
  }
  return {
    verdict: "NON-CONFORMANT",
    basis: "LMSFinish() was never called. The original suite reports exactly this when a test is ended without LMSFinish.",
  };
}
