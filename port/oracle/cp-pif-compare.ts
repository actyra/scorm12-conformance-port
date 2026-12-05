/**
 * How a "pif" run is judged against the original's record (oracle/cp-pif-golden.json), shared by the Node
 * test (test/cp-pif.test.ts) and the browser replay (web/verify/cp-corpus-e2e.ts), so both apply one rule.
 *
 * A run is compared without its file bytes: the extraction comes as rows [path, size, SHA-256], which a
 * browser can hash itself, so a whole tree never has to cross from the page to the test.
 */
import type { CpGolden, TreeRow } from "./cp-oracle-run.ts";
import type { PifTestResult } from "../src/cp/manifest-test.ts";

/** id -> the start of the refusal it must get */
export const REFUSED: Record<string, string> = {
  // the original writes these outside PackageImport\ (the probes saw where); a checker must not
  "px-dotdot-out-one": "a zip entry the original writes outside PackageImport\\",
  "px-dotdot-out-two": "a zip entry the original writes outside PackageImport\\",
  // an NTFS alternate data stream: the original makes the file "a" and writes to its stream "b.htm"
  "px-colon-name": "a zip entry name with a colon",
  // the original writes what inflates before the damage (10 bytes, and 0), then stops
  "px-deflate-truncated": "a damaged or cut-off deflate stream",
  "px-deflate-garbage": "a damaged or cut-off deflate stream",
  // two names that differ only in the case of a letter beyond ASCII and Latin-1. Windows kept every one
  // of these pairs apart; JavaScript's case mappings join each of them, and no rule short of NTFS's own
  // upcase table tells which pairs a given volume joins, so a lookup that turns on one is refused
  ...Object.fromEntries(
    // (href-long-s: the manifest's own lookup of sco1.htm, where the zip has "ſco1.htm"; the original
    // does not find it and the package fails, so a port that matched the two would pass it)
    ["final-sigma", "kelvin", "ohm", "dotless-i", "sharp-s", "long-s", "georgian", "cherokee", "deseret", "href-long-s"].map((p) => [
      `px-fold-${p}`,
      "a file name lookup Windows may answer either way",
    ]),
  ),
};

/** the cases redeflate() declines: archives that are not plain, so rebuilding one could change its meaning */
export const TWIN_DECLINED = [
  "px-not-a-zip", "px-empty-file", "px-no-end-record", "px-junk-before", "px-end-padded", "px-end-comment-longer",
  "px-end-comment-shorter", "px-end-stray-record", "px-end-stray-record-padded", "px-end-padded-junk-before", "px-deflate",
  "px-method-99", "px-method-99-in-folder", "px-deflate-truncated", "px-deflate-garbage", "px-encrypted-flag", "px-wrong-crc",
  "px-usize-larger", "px-usize-smaller", "px-csize-smaller", "px-csize-larger", "px-local-name-differs", "px-local-name-longer",
];

/** what a run is compared on: the result without the extraction's bytes */
export type PifComparable = Omit<PifTestResult, "extracted">;

/** The first place where the port and the original part ways, or null. */
export function firstDifference(r: PifComparable, rows: readonly TreeRow[], g: CpGolden): string | null {
  const lines = (name: string, got: readonly unknown[], want: readonly unknown[]): string | null => {
    for (let i = 0; i < Math.max(got.length, want.length); i++) {
      if (JSON.stringify(got[i]) !== JSON.stringify(want[i])) return `${name}[${i}]: original ${JSON.stringify(want[i])}, port ${JSON.stringify(got[i])}`;
    }
    return null;
  };
  const same = (name: string, got: unknown, want: unknown): string | null =>
    JSON.stringify(got) === JSON.stringify(want) ? null : `${name}: original ${JSON.stringify(want)}, port ${JSON.stringify(got)}`;
  const md = (): string | null => {
    const want = g.mdLogs ?? [];
    const got = [...r.mdLogs].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const d = same("MD log files", got.map((f) => f.name), want.map((f) => f.name));
    if (d !== null) return d;
    for (let i = 0; i < want.length; i++) {
      const [a, b] = [got[i]!, want[i]!];
      const e = lines(b.name, a.log ?? [], b.log ?? []) ?? same(`${b.name} finished`, a.logFinished, b.logFinished) ?? same(`${b.name} raw`, a.logRaw, b.logRaw);
      if (e !== null) return e;
    }
    return null;
  };
  return (
    lines("extracted", rows, g.extracted ?? []) ??
    same("written outside PackageImport", [], g.outside ?? []) ??
    lines("applet", r.applet, g.applet) ??
    same("log present", r.log !== null, g.log !== null) ??
    lines("log", r.log ?? [], g.log ?? []) ??
    same("log finished", r.logFinished, g.logFinished) ??
    same("raw log", r.logRaw, g.logRaw) ??
    same("return value", String(r.ret), g.ret) ??
    same("returned at", r.returnedAt, g.returnedAt) ??
    same("SCO count", r.scoCount, g.scoCount) ??
    lines("jsroot calls", r.jsCalls, g.jsCalls ?? []) ??
    same("SCO verdict", r.sco, g.sco) ??
    md()
  );
}

export type Outcome =
  | { kind: "exact" }
  | { kind: "refused" }
  | { kind: "refusedNeverFinishes" }
  | { kind: "wrong"; why: string };

/**
 * One case's outcome: a run (with its rows) or the refusal it threw, against the original's record.
 * `refused` is the list of required refusals (default REFUSED); a browser passes its own reasons for the
 * cases its decompressor cannot judge.
 */
export function judge(id: string, g: CpGolden, run: { r: PifComparable; rows: readonly TreeRow[] } | { refusal: string }, refused: Record<string, string> = REFUSED): Outcome {
  const refusal = "refusal" in run ? run.refusal : null;
  if (g.thr === "TIMEOUT") {
    if (refusal === null) return { kind: "wrong", why: `${id}: the original never finishes it, the port reported on it` };
    if (!refusal.startsWith("a manifest the original never finishes parsing")) return { kind: "wrong", why: `${id}: refused for the wrong reason: ${refusal}` };
    return { kind: "refusedNeverFinishes" };
  }
  if (id in refused) {
    if (refusal === null) return { kind: "wrong", why: `${id}: listed as refused, but the port reports on it; take it off the list` };
    if (!refusal.startsWith(refused[id]!)) return { kind: "wrong", why: `${id}: refused for the wrong reason: ${refusal}` };
    return { kind: "refused" };
  }
  if (refusal !== null) return { kind: "wrong", why: `${id}: the port refused it: ${refusal}` };
  const ok = run as { r: PifComparable; rows: readonly TreeRow[] };
  const d = firstDifference(ok.r, ok.rows, g);
  return d === null ? { kind: "exact" } : { kind: "wrong", why: `${id}: ${d}` };
}
