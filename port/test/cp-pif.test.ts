/**
 * The Content Package "pif" option (runPifTest) replayed against what the original did with every case of
 * oracle/cp-pif-corpus.ts (oracle/cp-pif-golden.json): the zip probes, the media corpus' written cases
 * zipped, and the 434 manifest cases zipped.
 *
 * Compared per case, exactly: everything runMediaTest is compared on (cp-media.test.ts), plus what the
 * extraction left in PackageImport\ (every folder and file: path as Windows names it, size, SHA-256), and
 * that nothing was written outside it. Cases the port must refuse are listed below with the reason they
 * must be refused for; a listed case the port starts reporting on fails until it is taken off the list.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { buildPifCorpus } from "../oracle/cp-pif-corpus.ts";
import { caseHash, pinnedDirs, type CpCase, type CpGolden, type TreeRow } from "../oracle/cp-oracle-run.ts";
import { CpNotPorted, runPifTest, type PifTestResult } from "../src/cp/manifest-test.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-pif-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));
const corpus: CpCase[] = await buildPifCorpus();

/** id -> the start of the refusal it must get */
const REFUSED: Record<string, string> = {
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

const inflate = (raw: Uint8Array): Uint8Array => new Uint8Array(inflateRawSync(raw));

function run(k: CpCase): PifTestResult {
  const zip = new Uint8Array(Buffer.from(k.filesB64![k.manifest]!, "base64"));
  return runPifTest({ zip, zipName: k.manifest, inflate, pifType: k.pifType, scoVerdict: k.scoVerdict ?? null, ...pinnedDirs(k.id) });
}

const sha = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");
const rows = (r: PifTestResult): TreeRow[] => r.extracted.map(([p, b]) => (b === null ? [p, -1, ""] : [p, b.length, sha(b)]));

/** The first place where the port and the original part ways, or null. */
function firstDifference(r: PifTestResult, g: CpGolden): string | null {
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
    lines("extracted", rows(r), g.extracted ?? []) ??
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

test("golden data: one record per case, made from the case as it is now", () => {
  assert.deepEqual(golden.map((g) => g.id), corpus.map((k) => k.id));
  for (const k of corpus) assert.equal(byId.get(k.id)!.input, caseHash(k), `${k.id}: the case changed since the golden data was recorded`);
});

test("corpus: every case is exact, except the listed refusals and the runs the original never finishes", () => {
  const outcome = { exact: 0, exactAborted: 0, exactStopped: 0, exactNotOpened: 0, exactWithMetadata: 0, refused: 0, refusedNeverFinishes: 0 };
  const wrong: string[] = [];
  for (const k of corpus) {
    const g = byId.get(k.id)!;
    let r: PifTestResult | null = null;
    let refusal: CpNotPorted | null = null;
    try {
      r = run(k);
    } catch (e) {
      if (!(e instanceof CpNotPorted)) throw e;
      refusal = e;
    }
    if (g.thr === "TIMEOUT") {
      if (refusal === null) wrong.push(`${k.id}: the original never finishes it, the port reported on it`);
      else if (!refusal.message.startsWith("a manifest the original never finishes parsing")) wrong.push(`${k.id}: refused for the wrong reason: ${refusal.message}`);
      else outcome.refusedNeverFinishes++;
      continue;
    }
    if (k.id in REFUSED) {
      if (refusal === null) wrong.push(`${k.id}: listed as refused, but the port reports on it; take it off the list`);
      else if (!refusal.message.startsWith(REFUSED[k.id]!)) wrong.push(`${k.id}: refused for the wrong reason: ${refusal.message}`);
      else outcome.refused++;
      continue;
    }
    if (refusal !== null) {
      wrong.push(`${k.id}: the port refused it: ${refusal.message}`);
      continue;
    }
    const d = firstDifference(r!, g);
    if (d !== null) {
      wrong.push(`${k.id}: ${d}`);
      continue;
    }
    outcome.exact++;
    if (r!.exception !== null) outcome.exactAborted++;
    if (r!.stoppedBy !== null && r!.opened) outcome.exactStopped++;
    if (!r!.opened) outcome.exactNotOpened++;
    if (r!.mdLogs.length > 0) outcome.exactWithMetadata++;
  }
  assert.deepEqual(wrong, []);
  // checkable against the golden data alone: 9 runs abort (an empty CP_Log.htm: the 4 names that are not
  // UTF-8, and the 5 manifest cases that abort as "manifest" too); 7 zips ZipFile cannot open (the 9 with
  // nothing extracted, less px-no-entries and px-end-stray-record, which open and are empty); 7
  // extractions stop at an entry Windows cannot write; 62 cases with meta-data
  assert.deepEqual(outcome, { exact: 553, exactAborted: 9, exactStopped: 7, exactNotOpened: 7, exactWithMetadata: 62, refused: 15, refusedNeverFinishes: 3 });
});

test("the refusals are where the original wrote outside PackageImport\\, and only there", () => {
  for (const [id, want] of Object.entries(REFUSED)) {
    const outside = (byId.get(id)!.outside ?? []).length > 0;
    assert.equal(outside, want.startsWith("a zip entry the original writes outside"), `${id}: the original ${outside ? "did" : "did not"} write outside`);
  }
  assert.deepEqual(golden.filter((g) => (g.outside ?? []).length > 0).map((g) => g.id).sort(), ["px-dotdot-out-one", "px-dotdot-out-two"]);
});
