/**
 * check_content_package and check_metadata (mcp/conformance.ts), driven the way an agent drives them: files
 * on disk, a path in.
 *
 * Part 1 replays the recorded corpora through the tools themselves and compares with what the ORIGINAL
 * printed (the goldens): the manifest, media and pif options on every case whose manifest is imsmanifest.xml
 * at the package root (the tools take a package, not a manifest), with the folders the golden was recorded
 * in so the SCO order (a Java 8 HashSet of absolute paths) compares too, and the Meta-data test on every
 * single-file case. So the tools are shown to hand
 * on the original's output, not only the port's.
 *
 * Part 2 covers the routes around that: a verdict withheld while SCO tests have not run, given once they
 * have, refusals, an aborted run, a file that is not a zip, an empty folder, and bad input.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkContentPackage, checkMetadata, CP_TEMPDIR, MD_TEMPDIR } from "../mcp/conformance.ts";
import { callTool } from "../mcp/tools.ts";
import { InputError } from "../mcp/engine.ts";
import { buildCorpus } from "../oracle/cp-corpus.ts";
import { buildMediaCorpus } from "../oracle/cp-media-corpus.ts";
import { buildPifCorpus } from "../oracle/cp-pif-corpus.ts";
import { buildMdCorpus } from "../oracle/md-corpus.ts";
import { pinnedDirs, type CpCase, type CpGolden } from "../oracle/cp-oracle-run.ts";
import type { MdGolden } from "../oracle/md-oracle-run.ts";
import type { SessionServer } from "../mcp/sessions.ts";

const here = dirname(fileURLToPath(import.meta.url));
const readGolden = <T>(name: string): T[] => JSON.parse(readFileSync(join(here, "..", "oracle", name), "utf8"));
const work = mkdtempSync(join(tmpdir(), "scorm12-mcp-cp-"));
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

// every corpus built before any test starts (the builders share state, and a test may start while a
// later top-level await is still running)
const manifestCorpus = await buildCorpus();
const mediaCorpus = await buildMediaCorpus();
const pifCorpus = await buildPifCorpus();
const mdCorpus = await buildMdCorpus();

const TYPES = ["info", "warning", "passed", "failed", "terminate", "conformant"];
const typeName = (t: number): string => (t === 9 ? "other" : (TYPES[t] ?? String(t)));
const asLines = (applet: [number, string][]): { type: string; text: string }[] => applet.map(([t, text]) => ({ type: typeName(t), text }));

let dirs = 0;
/** the folders a golden was recorded in */
const pinned = (id: string) => { const d = pinnedDirs(id); return { packageFolder: d.rootDir, tempdir: d.tsDir }; };

/** writes a case's files to a new folder and returns it */
function writeCase(k: { files: Record<string, string>; filesB64?: Record<string, string> }): string {
  const dir = join(work, String(dirs++));
  const put = (p: string, b: Uint8Array | string): void => {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), b);
  };
  mkdirSync(dir, { recursive: true });
  for (const [p, t] of Object.entries(k.files)) put(p, t);
  for (const [p, b] of Object.entries(k.filesB64 ?? {})) put(p, Buffer.from(b, "base64"));
  return dir;
}

type Data = Record<string, unknown> & { screen: { type: string; text: string }[]; scos: { launch_line: string; launch_href: string | null }[] };

/** replays one CP corpus against its golden through check_content_package; returns what differed */
async function replayCp(cases: CpCase[], golden: CpGolden[], option: "manifest" | "media" | "pif"): Promise<{ compared: number; notChecked: string[]; wrong: string[] }> {
  const byId = new Map(golden.map((g) => [g.id, g]));
  const out = { compared: 0, notChecked: [] as string[], wrong: [] as string[] };
  for (const k of cases) {
    const g = byId.get(k.id)!;
    if (k.manifest !== (option === "pif" ? "course.zip" : "imsmanifest.xml")) continue;
    const dir = writeCase(k);
    const r = checkContentPackage({ path: option === "pif" ? join(dir, "course.zip") : dir, option, pifType: k.pifType, scoVerdict: k.scoVerdict, time: "20000101000000", paths: pinned(k.id) });
    if (r.data.checked === false) {
      out.notChecked.push(k.id);
      continue;
    }
    const d = r.data as Data;
    const want = asLines(g.applet);
    for (let i = 0; i < Math.max(want.length, d.screen.length); i++) {
      if (JSON.stringify(d.screen[i]) !== JSON.stringify(want[i])) {
        out.wrong.push(`${k.id} screen[${i}]: original ${JSON.stringify(want[i])}, tool ${JSON.stringify(d.screen[i])}`);
        break;
      }
    }
    // the package verdict line the original printed (at most one per record; the meta-data step prints
    // CONFORMANT and TERMINATE lines of its own, which are not it)
    const printed = g.applet.filter(([t, m]) => (t === 5 && m === "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant") || (t === 4 && m === "The Package is Non-Conformant."));
    if (printed.length > 1) out.wrong.push(`${k.id}: the original printed ${printed.length} package verdicts`);
    const wantVerdict = printed.length === 0 ? null : printed[0]![1];
    if (d.original_verdict !== wantVerdict) out.wrong.push(`${k.id} original_verdict: original ${JSON.stringify(wantVerdict)}, tool ${JSON.stringify(d.original_verdict)}`);
    const launch = (g.jsCalls ?? []).map((c) => c[1]);
    if (JSON.stringify(d.scos.map((s) => s.launch_line)) !== JSON.stringify(launch)) out.wrong.push(`${k.id} scos: original ${JSON.stringify(launch)}, tool ${JSON.stringify(d.scos)}`);
    out.compared++;
  }
  return out;
}

test("check_content_package, manifest option: the original's screen log on every manifest case", async () => {
  const r = await replayCp(manifestCorpus, readGolden<CpGolden>("cp-golden.json"), "manifest");
  assert.deepEqual(r.wrong, []);
  // 434 cases; 3 pick a manifest that is not imsmanifest.xml at the root (skipped here), and the 3 the
  // original never finishes are not checked; nothing else is refused
  assert.equal(r.notChecked.length, 3);
  assert.equal(r.compared, 428);
});

test("check_content_package, media option: the original's screen log and SCO list (in its order) on every case", async () => {
  const r = await replayCp(mediaCorpus, readGolden<CpGolden>("cp-media-golden.json"), "media");
  assert.deepEqual(r.wrong, []);
  assert.equal(r.notChecked.length, 3);
  // the 3 the original never finishes
  assert.equal(r.compared, 507);
});

test("check_content_package, pif option: the original's screen log and SCO list, from the zip on disk", async () => {
  const r = await replayCp(pifCorpus, readGolden<CpGolden>("cp-pif-golden.json"), "pif");
  assert.deepEqual(r.wrong, []);
  assert.ok(r.notChecked.every((id) => /^(px-|p-wf)/.test(id)), `unexpected refusals: ${r.notChecked.join(" ")}`);
  // 553 + 18 = all 571: the same 553 exact, 15 refused and 3 never finishing as test/cp-pif.test.ts
  assert.equal(r.notChecked.length, 18);
  assert.equal(r.compared, 553);
});

test("check_metadata: the original's return value and screen log on every single-file Meta-data case", async () => {
  const golden = new Map(readGolden<MdGolden>("md-golden.json").map((g) => [g.id, g]));
  const wrong: string[] = [];
  let compared = 0;
  for (const k of mdCorpus) {
    if (k.fileArg !== undefined || k.testType === "package" || k.file.includes("/")) continue;
    if (Object.keys(k.files).length + Object.keys(k.filesB64 ?? {}).length !== 1) continue;
    const g = golden.get(k.id)!;
    const dir = writeCase(k);
    const r = checkMetadata({ path: join(dir, k.file), testType: k.testType, time: "20030101000000" });
    if (g.thr === "TIMEOUT") {
      if (r.data.checked !== false) wrong.push(`${k.id}: the original never finishes; the tool reported`);
      continue;
    }
    const folder = String((r.data.assumed as { file: string }).file).replace(/\\[^\\]*$/, "");
    const norm = (t: string): string => {
      for (const [from, to] of [[MD_TEMPDIR, "<ts>"], [folder, "<dir>"]] as const) {
        t = t.split(from.replace(/\\/g, "\\\\")).join(to).split(from).join(to).split(from.replace(/\\/g, "/")).join(to);
      }
      return t;
    };
    if (r.data.return_value !== g.ret) wrong.push(`${k.id}: return original ${g.ret}, tool ${String(r.data.return_value)}`);
    const screen = (r.data.screen as { type: string; text: string }[]).map((l) => ({ type: l.type, text: norm(l.text) }));
    const want = asLines(g.applet);
    for (let i = 0; i < Math.max(want.length, screen.length); i++) {
      if (JSON.stringify(screen[i]) !== JSON.stringify(want[i])) {
        wrong.push(`${k.id} screen[${i}]: original ${JSON.stringify(want[i])}, tool ${JSON.stringify(screen[i])}`);
        break;
      }
    }
    compared++;
  }
  assert.deepEqual(wrong, []);
  assert.equal(compared, 369);
});

// ---- routes

const pifCases = new Map(pifCorpus.map((k) => [k.id, k]));
/** a pif probe's zip, written to a new folder as course.zip */
const zipOf = (id: string): string => join(writeCase(pifCases.get(id)!), "course.zip");

test("a package with SCOs: no verdict until the SCO tests have run, then the original's own verdict line", () => {
  const zip = zipOf("px-base");
  const before = checkContentPackage({ path: zip });
  const d = before.data as Data;
  assert.equal(d.checked, true);
  assert.equal(d.option, "pif");
  assert.equal(d.original_verdict, null);
  assert.match(String(d.verdict_withheld), /^2 SCO\(s\) found/);
  assert.deepEqual(d.scos.map((s) => s.launch_href).sort(), ["sco1.htm", "sco2.htm"]);
  assert.doesNotMatch(before.summary, /Conformant/);
  assert.ok(!d.screen.some((l) => l.type === "conformant" || l.type === "terminate"), "no verdict line may appear before the SCO tests");

  const passed = checkContentPackage({ path: zip, scoVerdict: true });
  assert.equal(passed.data.original_verdict, "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant");
  assert.match(passed.summary, /not ADL certification/);
  const failed = checkContentPackage({ path: zip, scoVerdict: false });
  assert.equal(failed.data.original_verdict, "The Package is Non-Conformant.");
  assert.equal(failed.data.verdict_withheld, null);
});

test("one of ADL's sample courses with failed SCO tests: the package verdict, not the meta-data's Conformant line", () => {
  const seed = manifestCorpus.find((k) => k.id === "seed-LMSTestCourse01@agg")!;
  const r = checkContentPackage({ path: writeCase(seed), scoVerdict: false });
  const d = r.data as Data;
  // its meta-data passes: the screen has a CONFORMANT line before the package verdict
  assert.ok(d.screen.some((l) => l.type === "conformant" && l.text.startsWith("Meta-data is SCORM Version 1.2")));
  assert.equal(d.original_verdict, "The Package is Non-Conformant.");
  assert.doesNotMatch(r.summary, / Conformant/);
  assert.equal(checkContentPackage({ path: writeCase(seed), scoVerdict: true }).data.original_verdict, "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant");
});

test("the same package as a folder (media) and with the manifest option", () => {
  const dir = writeCase(buildMediaCase());
  const media = checkContentPackage({ path: dir });
  assert.equal(media.data.option, "media");
  assert.equal(media.data.original_verdict, null);
  assert.equal(checkContentPackage({ path: dir, scoVerdict: true }).data.original_verdict, "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant");
  const manifest = checkContentPackage({ path: dir, option: "manifest" });
  assert.equal(manifest.data.original_verdict, null);
  assert.equal(manifest.data.verdict_withheld, null);
  assert.match(manifest.summary, /conformance cannot be achieved/);
});

/** px-base's entries (all STORED), written out as a folder */
function buildMediaCase(): { files: Record<string, string> } {
  const base = pifCases.get("px-base")!;
  const zip = Buffer.from(base.filesB64!["course.zip"]!, "base64");
  const files: Record<string, string> = {};
  for (let p = 0; p + 30 <= zip.length && zip.readUInt32LE(p) === 0x04034b50; ) {
    const csize = zip.readUInt32LE(p + 18);
    const nl = zip.readUInt16LE(p + 26);
    const xl = zip.readUInt16LE(p + 28);
    const name = zip.toString("utf8", p + 30, p + 30 + nl);
    files[name] = zip.toString("utf8", p + 30 + nl + xl, p + 30 + nl + xl + csize);
    p += 30 + nl + xl + csize;
  }
  return { files };
}

test("refusals come back as not checked, with the reason", () => {
  const r = checkContentPackage({ path: zipOf("px-colon-name") });
  assert.equal(r.data.checked, false);
  assert.match(String(r.data.reason), /^a zip entry name with a colon/);
  assert.match(r.summary, /^Not checked: /);
  assert.equal("original_verdict" in r.data, false);
  const fold = checkContentPackage({ path: zipOf("px-fold-href-long-s") });
  assert.equal(fold.data.checked, false);
  assert.match(String(fold.data.reason), /Windows may answer either way/);
});

test("an aborted run, a .zip that is not a zip, and an empty folder", () => {
  const aborted = checkContentPackage({ path: zipOf("px-name-cp437"), scoVerdict: true });
  assert.match(String(aborted.data.aborted_with), /^java.lang.IllegalArgumentException/);
  assert.match(aborted.summary, /stops with java.lang.IllegalArgumentException/);

  const notZip = checkContentPackage({ path: zipOf("px-not-a-zip") });
  assert.deepEqual((notZip.data.extraction as { opened: boolean }).opened, false);
  assert.equal(notZip.data.original_verdict, "The Package is Non-Conformant.");

  const empty = join(work, "empty");
  mkdirSync(empty);
  const e = checkContentPackage({ path: empty });
  assert.equal(e.data.checked, true);
  assert.equal(e.data.original_verdict, "The Package is Non-Conformant.");
  assert.ok((e.data.screen as { text: string }[]).some((l) => l.text === "The manifest is NOT well-formed"));
});

test("the paths a result assumes are named in it", () => {
  const r = checkContentPackage({ path: zipOf("px-base") });
  const a = r.data.assumed as Record<string, unknown>;
  assert.equal(a.java, "8");
  assert.equal(a.testsuite_tempdir, CP_TEMPDIR);
  assert.equal(typeof a.package_folder, "string");
  assert.equal(a.package_folder_is_stand_in, process.platform !== "win32");
});

test("bad input is an input error, not a result", async () => {
  const dir = writeCase(buildMediaCase());
  const zip = zipOf("px-base");
  assert.throws(() => checkContentPackage({ path: join(work, "missing") }), InputError);
  assert.throws(() => checkContentPackage({ path: dir, option: "pif" }), /takes a .zip file/);
  assert.throws(() => checkContentPackage({ path: zip, option: "media" }), /takes a package folder/);
  assert.throws(() => checkContentPackage({ path: zip, pifType: "other" }), /pif_type/);
  const txt = join(work, "a.txt");
  writeFileSync(txt, "x");
  assert.throws(() => checkContentPackage({ path: txt }), /folder or a .zip/);
  assert.throws(() => checkMetadata({ path: txt, testType: "package" }), /test_type/);
  assert.throws(() => checkMetadata({ path: dir, testType: "asset" }), /meta-data XML file/);
  const server = {} as SessionServer;
  await assert.rejects(callTool(server, "check_content_package", { package_path: zip, sco_verdict: "yes" }), /sco_verdict must be a boolean/);
  await assert.rejects(callTool(server, "check_content_package", { package_path: zip, option: "zip" }), /option must be/);
  const viaTool = await callTool(server, "check_content_package", { package_path: zip, sco_verdict: true });
  assert.equal(viaTool.data.original_verdict, "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant");
});
