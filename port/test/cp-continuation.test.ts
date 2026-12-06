/**
 * The classic Content Package page shows the original's log in two parts, as the original's page did: what
 * startValidateTest wrote when Begin Test was pressed, and, after the SCO tests, what setSCOConformance
 * wrote. The port runs the whole test in one call (runMediaTest / runPifTest, with the SCO verdict as an
 * input), so the page runs it twice: without a verdict at Begin Test, then with the SCOs' verdict, and shows
 * the second run's messages after the first run's.
 *
 * That is only right if the first run's screen messages are exactly the start of the second run's: the
 * verdict must change nothing before setSCOConformance. Checked here on every corpus case whose original
 * run had SCOs and a verdict, for "media" and "pif", with the same folders and log time in both runs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { buildMediaCorpus } from "../oracle/cp-media-corpus.ts";
import { buildPifCorpus } from "../oracle/cp-pif-corpus.ts";
import { pinnedDirs, type CpCase, type CpGolden } from "../oracle/cp-oracle-run.ts";
import { CpNotPorted, runMediaTest, runPifTest, type MediaTestResult } from "../src/cp/manifest-test.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");
const here = dirname(fileURLToPath(import.meta.url));
const inflate = (raw: Uint8Array): Uint8Array => new Uint8Array(inflateRawSync(raw));

function filesOf(k: CpCase): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [p, t] of Object.entries(k.files)) files.set(p, new TextEncoder().encode(t));
  for (const [p, b] of Object.entries(k.filesB64 ?? {})) files.set(p, new Uint8Array(Buffer.from(b, "base64")));
  return files;
}

type Runner = (k: CpCase, verdict: boolean | null) => MediaTestResult;
const media: Runner = (k, v) => runMediaTest({ files: filesOf(k), manifest: k.manifest, pifType: k.pifType, scoVerdict: v, ...pinnedDirs(k.id) });
const pif: Runner = (k, v) =>
  runPifTest({ zip: new Uint8Array(Buffer.from(k.filesB64![k.manifest]!, "base64")), zipName: k.manifest, inflate, pifType: k.pifType, scoVerdict: v, ...pinnedDirs(k.id) });

function check(label: string, corpus: CpCase[], golden: CpGolden[], runner: Runner): { compared: number; tails: number } {
  const byId = new Map(golden.map((g) => [g.id, g]));
  let compared = 0;
  let tails = 0;
  const wrong: string[] = [];
  for (const k of corpus) {
    if (k.scoVerdict === undefined) continue;
    let first: MediaTestResult;
    let second: MediaTestResult;
    try {
      first = runner(k, null);
      second = runner(k, k.scoVerdict);
    } catch (e) {
      if (e instanceof CpNotPorted) continue; // the cases the port refuses: the page refuses them before any log line
      throw e;
    }
    compared++;
    const a = JSON.stringify(first.applet);
    const prefix = JSON.stringify(second.applet.slice(0, first.applet.length));
    if (a !== prefix) wrong.push(`${label} ${k.id}: the run without a verdict is not the start of the run with it`);
    if (second.applet.length > first.applet.length) tails++;
    // and the second run is the original's record (the golden tests check this too; here it ties the two)
    const g = byId.get(k.id);
    if (g !== undefined && g.applet !== undefined && second.scoCount > 0 && JSON.stringify(second.applet.length) !== JSON.stringify(g.applet.length)) {
      wrong.push(`${label} ${k.id}: ${second.applet.length} messages with the verdict, the original wrote ${g.applet.length}`);
    }
  }
  assert.deepEqual(wrong, []);
  return { compared, tails };
}

test("media: the run without the SCO verdict is exactly the start of the run with it", async (t) => {
  const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-media-golden.json"), "utf8"));
  const r = check("media", await buildMediaCorpus(), golden, media);
  t.diagnostic(`media: ${r.compared} cases compared, ${r.tails} write after the verdict`);
  assert.ok(r.compared >= 100, `only ${r.compared} media cases have a recorded verdict`);
  assert.ok(r.tails >= 100, `only ${r.tails} media cases write anything after the verdict`);
});

test("pif: the run without the SCO verdict is exactly the start of the run with it", async (t) => {
  const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-pif-golden.json"), "utf8"));
  const r = check("pif", await buildPifCorpus(), golden, pif);
  t.diagnostic(`pif: ${r.compared} cases compared, ${r.tails} write after the verdict`);
  assert.ok(r.compared >= 100, `only ${r.compared} pif cases have a recorded verdict`);
  assert.ok(r.tails >= 100, `only ${r.tails} pif cases write anything after the verdict`);
});
