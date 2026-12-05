/**
 * Content Package oracle output (oracle/cp-golden.json, made by `npm run oracle:cp` from the original
 * ContentPackageDriver) and the CP_Log.htm format port (src/cp/log.ts).
 *
 * These tests do not run Java. They check that the committed golden data still matches the corpus
 * generator, that it says what the original is known to say for the anchor cases, and that the log
 * format port reproduces every log file the original wrote, byte for byte.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import { caseHash, type CpGolden } from "../oracle/cp-oracle-run.ts";
import { parseCpLog, renderCpLog, renderLogLine, CP_LOG_HEAD, CP_LOG_TAIL, MessageType } from "../src/cp/log.ts";

const here = dirname(fileURLToPath(import.meta.url));
const golden: CpGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "cp-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));

const says = (id: string, text: string) => byId.get(id)!.applet.some(([, m]) => m === text);

test("golden data covers exactly the cases the corpus generator makes, in order, with the same inputs", async () => {
  const corpus = await buildCorpus();
  assert.deepEqual(golden.map((g) => g.id), corpus.map((c) => c.id));
  assert.equal(new Set(golden.map((g) => g.id)).size, golden.length);
  // a case changed under the same id makes its golden record stale: npm run oracle:cp regenerates it
  const stale = corpus.filter((c, i) => golden[i]!.input !== caseHash(c)).map((c) => c.id);
  assert.deepEqual(stale, []);
});

test("golden data holds no machine-specific paths", () => {
  const text = readFileSync(join(here, "..", "oracle", "cp-golden.json"), "utf8");
  assert.doesNotMatch(text, /scorm12-cp-oracle-/);
  assert.doesNotMatch(text, /Users\\\\|Users\//);
  assert.doesNotMatch(text, /Log_\d{14}/);
});

test("anchor cases: what the original says about them", () => {
  // the base package passes every layer as an aggregation, and fails the profile as a resource package
  assert.ok(says("base@agg", "The manifest is valid against the SCORM Application Profiles"));
  assert.ok(says("base@res", "The manifest is NOT valid against the SCORM Application Profiles"));
  assert.ok(says("wf-raw-ampersand", "The manifest is NOT well-formed"));
  assert.ok(says("xsd-title-201", "The manifest is NOT valid against the controlling documents"));
  assert.ok(says("ext-element", "The manifest contains extensions"));
  // a package's own copy of the schema is ignored: the 5-character title limit in it has no effect
  assert.ok(says("sl-package-xsd-modified", "The manifest is valid against the controlling documents"));
  // the original never finishes these; the oracle stops them and records that
  assert.deepEqual(golden.filter((g) => g.thr !== null).map((g) => [g.id, g.thr]), [["wfr-subset-element-unterminated", "TIMEOUT"], ["wf-whitespace-only", "TIMEOUT"], ["wfr-subset-unterminated-value", "TIMEOUT"]]);
});

test("CP_Log.htm: every log file the original wrote re-renders byte for byte", () => {
  const raw: string[] = [];
  for (const g of golden) {
    if (g.log === null) {
      raw.push(g.id);
      continue;
    }
    const text = renderCpLog(g.log, g.logFinished ?? true);
    assert.deepEqual(parseCpLog(text), { lines: g.log, finished: g.logFinished }, g.id);
  }
  // the only logs kept raw: the runs the oracle had to stop, and the runs the original aborted, whose
  // log is left empty (an exception swallowed in run() before FileWriter flushed anything)
  const aborted = golden.filter((g) => g.thr === null && g.logRaw === "").map((g) => g.id);
  assert.deepEqual(raw.sort(), [...golden.filter((g) => g.thr !== null).map((g) => g.id), ...aborted].sort());
  assert.ok(aborted.length > 0);
  for (const id of aborted) assert.deepEqual(byId.get(id)!.applet.map(([, m]) => m), ["", "*".repeat(51), "Manifest Test Conformance Summary"], id);
});

test("CP_Log.htm: structure and the parser's refusals", () => {
  const lines: [number, string][] = [[MessageType.INFO, "a"], [MessageType.FAILED, "b &amp; c"], [9, ""]];
  const done = renderCpLog(lines, true);
  assert.ok(done.startsWith(CP_LOG_HEAD) && done.endsWith(CP_LOG_TAIL));
  assert.equal(done, CP_LOG_HEAD + lines.map(([t, m]) => renderLogLine(t, m)).join("") + CP_LOG_TAIL);
  assert.deepEqual(parseCpLog(done), { lines, finished: true });
  const open = renderCpLog(lines, false);
  assert.ok(!open.endsWith(CP_LOG_TAIL));
  assert.deepEqual(parseCpLog(open), { lines, finished: false });
  // anything the renderer would not have produced is refused rather than read loosely
  assert.equal(parseCpLog(done.replace("color=\"red\"", "color=\"pink\"")), null);
  assert.equal(parseCpLog(done + "x"), null);
  assert.equal(parseCpLog(done.slice(1)), null);
});
