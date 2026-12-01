/**
 * The Content Package "media" option (runMediaTest) replayed against what the original did with every case
 * of oracle/cp-media-corpus.ts (oracle/cp-media-golden.json): the 434 manifest cases run as "media", the
 * base and seed packages with a failing SCO verdict, and the cases written for the meta-data step and the
 * SCO list.
 *
 * Compared per case, exactly: the on-screen log, CP_Log.htm (lines, finished flag, raw text), the return
 * value, where startValidateTest returned in the on-screen log, getSCOCount, every jsroot call (the SCO
 * list, in Java 8 HashSet order), the verdict the page passed to setSCOConformance, and every
 * MD_<n>_Log.htm.
 *
 * The oracle ran these cases at fixed folders (cp-oracle-run.ts pinnedDirs), and the port runs them at the
 * same ones: the SCO list's order depends on the absolute launch paths.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMediaCorpus } from "../oracle/cp-media-corpus.ts";
import { caseHash, pinnedDirs, type CpCase, type CpGolden } from "../oracle/cp-oracle-run.ts";
import { CpNotPorted, runMediaTest, type MediaTestResult } from "../src/cp/manifest-test.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-media-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));
const corpus: CpCase[] = await buildMediaCorpus();

function packageOf(k: CpCase): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [p, t] of Object.entries(k.files)) files.set(p, new TextEncoder().encode(t));
  for (const [p, b] of Object.entries(k.filesB64 ?? {})) files.set(p, new Uint8Array(Buffer.from(b, "base64")));
  return files;
}

function run(k: CpCase, dirsOf = k.id): MediaTestResult {
  return runMediaTest({ files: packageOf(k), manifest: k.manifest, pifType: k.pifType, scoVerdict: k.scoVerdict ?? null, ...pinnedDirs(dirsOf) });
}

/** The first place where the port and the original part ways, or null. */
function firstDifference(r: MediaTestResult, g: CpGolden): string | null {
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
    // the oracle lists the folder sorted by name as a string (MD_11 before MD_1_); the port gives the
    // files in the order they were written
    const got = [...r.mdLogs].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const d = same("MD log files", got.map((f) => f.name), want.map((f) => f.name));
    if (d !== null) return d;
    for (let i = 0; i < want.length; i++) {
      const [a, b] = [got[i]!, want[i]!];
      const e =
        lines(`${b.name}`, a.log ?? [], b.log ?? []) ??
        same(`${b.name} finished`, a.logFinished, b.logFinished) ??
        same(`${b.name} raw`, a.logRaw, b.logRaw);
      if (e !== null) return e;
    }
    return null;
  };
  return (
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

test("corpus: every case is exact, except the runs the original never finishes, which are refused", () => {
  const outcome = { exact: 0, exactWithMetadata: 0, exactWithScos: 0, refusedNeverFinishes: 0 };
  const wrong: string[] = [];
  for (const k of corpus) {
    const g = byId.get(k.id)!;
    let r: MediaTestResult | null = null;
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
    if (r!.mdLogs.length > 0) outcome.exactWithMetadata++;
    if (r!.scoCount > 0) outcome.exactWithScos++;
  }
  assert.deepEqual(wrong, []);
  // the counts a reader can check against the golden data (records with MD logs, with SCOs)
  assert.deepEqual(outcome, { exact: 510, exactWithMetadata: 74, exactWithScos: 333, refusedNeverFinishes: 3 });
});

test("the replay sees what it claims to: a case checked against another case's record fails", () => {
  const k = corpus.find((c) => c.id === "mx-inline-sco")!;
  const r = run(k);
  assert.equal(firstDifference(r, byId.get("mx-inline-sco")!), null);
  // the same package with its <lom> on an asset instead: the meta-data step's messages differ
  assert.match(firstDifference(r, byId.get("mx-inline-asset")!) ?? "", /^applet\[\d+\]/);
  // a package whose SCO test failed, replayed with a passing verdict instead: only the package verdict
  // differs (same folder: another folder would also reorder its two SCOs)
  const failed = corpus.find((c) => c.id === "mx-base-sco-failed")!;
  assert.equal(failed.scoVerdict, false);
  const passed = run({ ...failed, scoVerdict: true });
  assert.match(firstDifference(passed, byId.get(failed.id)!) ?? "", /^applet\[\d+\]: original \[4,"The Package is Non-Conformant\."\], port \[5,"Package is SCORM Version 1\.2 ADLCP-PIF1 Conformant"\]$/);
});

test("the SCO list's order comes from the package's absolute path, and the port reproduces it", () => {
  const k = corpus.find((c) => c.id === "mx-scos-many")!;
  const g = byId.get(k.id)!;
  assert.equal(firstDifference(run(k), g), null);
  // the same package one folder over: the same 16 SCOs, in another order
  const moved = run(k, k.id + "-moved");
  const names = (calls: readonly (readonly string[])[]) => calls.map((c) => c[1]!);
  assert.deepEqual([...names(moved.jsCalls)].sort(), [...names(g.jsCalls!)].sort());
  assert.notDeepEqual(names(moved.jsCalls), names(g.jsCalls!));
  assert.equal(g.jsCalls!.length, 16);
});
