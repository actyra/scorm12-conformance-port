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
import { REFUSED, TWIN_DECLINED, judge } from "../oracle/cp-pif-compare.ts";
import { redeflate } from "../oracle/zip-redeflate.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-pif-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));
const corpus: CpCase[] = await buildPifCorpus();

const inflate = (raw: Uint8Array): Uint8Array => new Uint8Array(inflateRawSync(raw));

const zipOfCase = (k: CpCase): Uint8Array => new Uint8Array(Buffer.from(k.filesB64![k.manifest]!, "base64"));

function run(k: CpCase, zip = zipOfCase(k)): PifTestResult {
  return runPifTest({ zip, zipName: k.manifest, inflate, pifType: k.pifType, scoVerdict: k.scoVerdict ?? null, ...pinnedDirs(k.id) });
}

const sha = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");
const rows = (r: PifTestResult): TreeRow[] => r.extracted.map(([p, b]) => (b === null ? [p, -1, ""] : [p, b.length, sha(b)]));

/** run and judge one case (or its twin), as web/verify/cp-corpus-e2e.ts does in a browser */
function judged(k: CpCase, zip?: Uint8Array): { outcome: ReturnType<typeof judge>; r: PifTestResult | null } {
  try {
    const r = run(k, zip);
    return { outcome: judge(k.id, byId.get(k.id)!, { r, rows: rows(r) }), r };
  } catch (e) {
    if (!(e instanceof CpNotPorted)) throw e;
    return { outcome: judge(k.id, byId.get(k.id)!, { refusal: e.message }), r: null };
  }
}

test("golden data: one record per case, made from the case as it is now", () => {
  assert.deepEqual(golden.map((g) => g.id), corpus.map((k) => k.id));
  for (const k of corpus) assert.equal(byId.get(k.id)!.input, caseHash(k), `${k.id}: the case changed since the golden data was recorded`);
});

test("corpus: every case is exact, except the listed refusals and the runs the original never finishes", () => {
  const outcome = { exact: 0, exactAborted: 0, exactStopped: 0, exactNotOpened: 0, exactWithMetadata: 0, refused: 0, refusedNeverFinishes: 0 };
  const wrong: string[] = [];
  for (const k of corpus) {
    const { outcome: o, r } = judged(k);
    if (o.kind === "wrong") {
      wrong.push(o.why);
      continue;
    }
    if (o.kind !== "exact") {
      outcome[o.kind]++;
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

test("deflated twins: every plain case, recompressed, gives exactly the original's record for it", () => {
  // Nearly every case is STORED; Java inflates a deflated entry to the same bytes, so a twin must match
  // the same record. This is what makes the browser replay (DecompressionStream) mean something.
  let twinned = 0;
  let deflatedEntries = 0;
  const notPlain: string[] = [];
  const wrong: string[] = [];
  const outcome = { exact: 0, refused: 0, refusedNeverFinishes: 0 };
  for (const k of corpus) {
    const twin = redeflate(zipOfCase(k));
    if (twin === null) {
      notPlain.push(k.id);
      continue;
    }
    twinned++;
    deflatedEntries += twin.entries;
    const { outcome: o } = judged(k, twin.zip);
    if (o.kind === "wrong") wrong.push(o.why);
    else outcome[o.kind]++;
  }
  assert.deepEqual(wrong, []);
  // every case is twinned but the probes of odd layouts, forged headers and data that is not STORED
  assert.deepEqual(notPlain, TWIN_DECLINED);
  // 532 of the 553 exact cases (the other 21 are among the declined), 13 of the 15 refusals (not the two
  // damaged deflate streams), the 3 the original never finishes
  assert.deepEqual({ twinned, deflatedEntries, ...outcome }, { twinned: 548, deflatedEntries: 2471, exact: 532, refused: 13, refusedNeverFinishes: 3 });
});

test("the refusals are where the original wrote outside PackageImport\\, and only there", () => {
  for (const [id, want] of Object.entries(REFUSED)) {
    const outside = (byId.get(id)!.outside ?? []).length > 0;
    assert.equal(outside, want.startsWith("a zip entry the original writes outside"), `${id}: the original ${outside ? "did" : "did not"} write outside`);
  }
  assert.deepEqual(golden.filter((g) => (g.outside ?? []).length > 0).map((g) => g.id).sort(), ["px-dotdot-out-one", "px-dotdot-out-two"]);
});
