/**
 * The Content Package port (src/cp) replayed against what the original ContentPackageDriver did with
 * every corpus case (oracle/cp-golden.json), under the rules of oracle/cp-expectations.json.
 *
 * Stage 3: every step runs as ported, nothing is injected. The schema step is the translated Xerces
 * second parse (src/cp/xerces, validateLikeAdl on the parser of the first parse). So:
 *   - a case the original found well-formed must come out exactly as the original's on-screen log,
 *     CP_Log.htm lines and finished flag: for a schema-valid case that is reading, parsing, pruning, the
 *     serializer, the validating second parse (its DOM is what the ADL checks read), the ADL
 *     application-profile checks and both message streams; for a schema-invalid case, every validity
 *     message Xerces raised, in order.
 *   - a case the original found not well-formed must come out exactly as well: every Xerces message, in
 *     order, then the rest of both logs. The second parse does not run for these.
 *   - a case the original never finishes (oracle timeout) must be refused (CpNotPorted) promptly.
 *   - a case the original aborted (an exception its run() swallows: the screen stops after three lines
 *     and the log file is left empty) must abort the same way. Those exceptions come from the ADL layer,
 *     which runs only on a schema-valid manifest.
 * Cases listed in cp-expectations.json knownDifferences are run and must still differ (each entry says
 * why and where); a listed case that becomes exact fails the test until it is taken off the list.
 *
 * Java platform calls (URLDecoder, java.net.URL, File.isFile on Windows) are replayed against
 * oracle/cp-platform-golden.json, taken from a Java 8 JRE.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import type { CpCase, CpGolden } from "../oracle/cp-oracle-run.ts";
import { CpNotPorted, makeReadyForPrint, runManifestTest, type ManifestTestResult } from "../src/cp/manifest-test.ts";
import { MessageType } from "../src/cp/log.ts";
import { PackageFiles, checkJavaUrl, urlDecode } from "../src/cp/platform.ts";
import { JavaException, setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => JSON.parse(readFileSync(join(here, "..", "oracle", f), "utf8"));
const golden: CpGolden[] = read("cp-golden.json");
const byId = new Map(golden.map((g) => [g.id, g]));
const expectations: {
  refusedAsNotModeled: Record<string, string>;
  originalNeverFinishes: Record<string, string>;
  knownDifferences: Record<string, string>;
} = read("cp-expectations.json");
const corpus: CpCase[] = await buildCorpus();

const says = (g: CpGolden, text: string) => g.applet.some(([, m]) => m === text);
type Outcome = "well-formed" | "not well-formed" | "aborted";
/** What the original's run came to: a timeout counts as not well-formed (see cp-expectations.json). */
function outcomeOf(g: CpGolden): Outcome {
  if (says(g, "The manifest is well-formed")) return "well-formed";
  if (says(g, "The manifest is NOT well-formed") || g.thr !== null) return "not well-formed";
  return "aborted";
}
const wellFormed = (g: CpGolden) => outcomeOf(g) === "well-formed";

/** The case's package as the oracle wrote it: text files as UTF-8, the rest from base64. */
function packageOf(k: CpCase): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [p, t] of Object.entries(k.files)) files.set(p, new TextEncoder().encode(t));
  for (const [p, b] of Object.entries(k.filesB64 ?? {})) files.set(p, new Uint8Array(Buffer.from(b, "base64")));
  return files;
}

function run(k: CpCase): ManifestTestResult {
  return runManifestTest({ files: packageOf(k), manifest: k.manifest, pifType: k.pifType });
}

/** The first line where the port and the original part ways, or null. */
function firstDifference(r: ManifestTestResult, g: CpGolden): string | null {
  const lines = (name: string, got: [number, string][], want: [number, string][]): string | null => {
    for (let i = 0; i < Math.max(got.length, want.length); i++) {
      if (JSON.stringify(got[i]) !== JSON.stringify(want[i])) return `${name}[${i}]: original ${JSON.stringify(want[i])}, port ${JSON.stringify(got[i])}`;
    }
    return null;
  };
  return (
    lines("applet", r.applet, g.applet) ??
    ((r.log === null) !== (g.log === null) ? `log lines: original ${g.log === null ? "none" : "some"}, port ${r.log === null ? "none" : "some"}` : null) ??
    lines("log", r.log ?? [], g.log ?? []) ??
    (r.logFinished !== g.logFinished ? `log finished: original ${g.logFinished}, port ${r.logFinished}` : null) ??
    (r.logRaw !== g.logRaw ? `raw log: original ${JSON.stringify(g.logRaw)}, port ${JSON.stringify(r.logRaw)}` : null) ??
    (String(r.ret) !== g.ret ? `return value: original ${g.ret}, port ${r.ret}` : null)
  );
}

test("corpus: every case is exact, except the runs the original never finishes, which are refused", () => {
  const outcome = { exactSchemaValid: 0, exactSchemaInvalid: 0, exactNotWellFormed: 0, exactAborted: 0, refusedNeverFinishes: 0, refusedNotModeled: 0 };
  const wrong: string[] = [];
  for (const k of corpus) {
    const g = byId.get(k.id)!;
    assert.equal(k.testType, "manifest", `${k.id}: only the manifest test type is ported`);
    let r: ManifestTestResult | null = null;
    let refusal: CpNotPorted | null = null;
    try {
      r = run(k);
    } catch (e) {
      if (!(e instanceof CpNotPorted)) throw e;
      refusal = e;
    }
    if (k.id in expectations.originalNeverFinishes) {
      if (refusal === null) wrong.push(`${k.id}: the original never finishes it, the port reported on it`);
      else if (!refusal.message.startsWith("a manifest the original never finishes parsing")) wrong.push(`${k.id}: refused for the wrong reason: ${refusal.message}`);
      else outcome.refusedNeverFinishes++;
      continue;
    }
    if (k.id in expectations.refusedAsNotModeled) {
      if (refusal === null) wrong.push(`${k.id}: listed as not modeled but the port now reports on it; take it off the list`);
      else if (!refusal.message.startsWith("XML construct not modeled")) wrong.push(`${k.id}: listed as not modeled, refused as: ${refusal.message}`);
      else outcome.refusedNotModeled++;
      continue;
    }
    if (refusal !== null) {
      wrong.push(`${k.id}: ${outcomeOf(g)} in the original, but the port refused it: ${refusal.message}`);
      continue;
    }
    const aborted = outcomeOf(g) === "aborted";
    if (aborted !== (r!.exception !== null)) wrong.push(`${k.id}: original ${aborted ? "aborted" : "finished"}, port ${r!.exception ?? "finished"}`);
    const d = firstDifference(r!, g);
    if (k.id in expectations.knownDifferences) {
      if (d === null) wrong.push(`${k.id}: listed as a known difference but now exact; take it off the list`);
    } else if (d !== null) wrong.push(`${k.id}: ${d}`);
    else if (aborted) outcome.exactAborted++;
    else if (outcomeOf(g) === "not well-formed") outcome.exactNotWellFormed++;
    else if (says(g, "The manifest is valid against the controlling documents")) outcome.exactSchemaValid++;
    else outcome.exactSchemaInvalid++;
  }
  assert.deepEqual(wrong, []);
  // the counts a reader can check against the golden data; a corpus change shows up here first
  assert.deepEqual(outcome, { exactSchemaValid: 259, exactSchemaInvalid: 107, exactNotWellFormed: 56, exactAborted: 5, refusedNeverFinishes: 2, refusedNotModeled: 0 });
});

test("expectations ledger: every listed case exists and is what it is listed as", () => {
  for (const group of [expectations.refusedAsNotModeled, expectations.originalNeverFinishes, expectations.knownDifferences]) {
    for (const id of Object.keys(group)) assert.ok(byId.has(id), `${id} is not a golden case`);
  }
  for (const id of Object.keys(expectations.refusedAsNotModeled)) assert.ok(!wellFormed(byId.get(id)!), `${id} is listed as refused, but the original found it well-formed`);
  // the original's only non-returning case, and the port's answer to it is a prompt refusal
  assert.deepEqual(golden.filter((g) => g.thr !== null).map((g) => [g.id, g.thr]), Object.keys(expectations.originalNeverFinishes).map((id) => [id, "TIMEOUT"]));
  for (const id of Object.keys(expectations.originalNeverFinishes)) {
    const k = corpus.find((c) => c.id === id)!;
    assert.throws(() => run(k), CpNotPorted);
  }
});

test("the replay sees what it claims to: a case checked against another case's record fails", () => {
  const k = corpus.find((c) => c.id === "base@agg")!;
  const r = run(k);
  assert.equal(firstDifference(r, byId.get("base@agg")!), null);
  // same manifest, other package type: only the application-profile verdict and its log lines differ
  assert.match(firstDifference(r, byId.get("base@res")!) ?? "", /SCORM Application Profiles/);
  // the serialize-and-reparse step: comments go, then the two text nodes either side join
  const title = (id: string) => byId.get(id)!.log!.find(([, m]) => m.includes("Two") && m.includes("of element &lt;title&gt;"))![1];
  assert.match(title("rt-title-comment-spaces"), /&quot;Lesson {2}Two&quot;/);
  assert.match(title("rt-title-text-then-cdata"), /&quot;LessonTwo&quot;/);
});

test("the schema verdict is the port's own: no validator is taken, and a broken manifest is caught", () => {
  const k = corpus.find((c) => c.id === "base@agg")!;
  // @ts-expect-error runManifestTest no longer takes a validator: nothing can be injected
  runManifestTest({ files: packageOf(k), manifest: k.manifest, pifType: k.pifType, validator: () => ({ valid: true, messages: [] }) });
  // the same package with an element the XSD does not allow: the translated second parse must reject it
  const files = packageOf(k);
  const text = new TextDecoder().decode(files.get(k.manifest)!);
  const broken = text.replace("</organizations>", "</organizations><bogus/>");
  assert.notEqual(broken, text, "base@agg's manifest has no </organizations> to break");
  files.set(k.manifest, new TextEncoder().encode(broken));
  const r = runManifestTest({ files, manifest: k.manifest, pifType: k.pifType });
  assert.ok(r.applet.some(([, m]) => m === "The manifest is NOT valid against the controlling documents"), "the broken manifest was not rejected");
  assert.ok(r.log!.some(([t, m]) => t === MessageType.FAILED && m.includes("bogus")), "no validity message names the bogus element");
});

const platform: {
  decode: { in: string; units?: number[]; error?: string }[];
  url: { in: string; protocol?: string; error?: string }[];
  isFile: { files: string[]; path: string; isFile: boolean }[];
} = read("cp-platform-golden.json");

test("URLDecoder.decode: as Java 8 with the Cp1252 default charset", () => {
  for (const t of platform.decode) {
    let got: { units?: number[]; error?: string };
    try {
      got = { units: [...urlDecode(t.in)].flatMap((c) => [...Array(c.length).keys()].map((i) => c.charCodeAt(i))) };
    } catch (e) {
      if (!(e instanceof JavaException)) throw e;
      got = { error: `java.lang.${e.message}` };
    }
    assert.deepEqual(got, t.units ? { units: t.units } : { error: t.error }, t.in);
  }
});

test("new java.net.URL: the protocol, or the MalformedURLException message", () => {
  for (const t of platform.url) {
    const r = checkJavaUrl(t.in);
    assert.equal(r.ok ? r.protocol : `java.net.MalformedURLException: ${r.message}`, t.protocol ?? t.error, t.in);
  }
});

test("File.isFile on Windows: case, dot segments, trailing dots and spaces, reserved characters, folders", () => {
  for (const t of platform.isFile) {
    const fs = new PackageFiles(t.files, "C:\\pkg");
    assert.equal(fs.isFile("C:\\pkg\\" + t.path), t.isFile, JSON.stringify(t.path));
  }
});
