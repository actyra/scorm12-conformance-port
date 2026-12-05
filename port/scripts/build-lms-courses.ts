/**
 * Builds ADL's two LMS test courses for today's browsers.
 *
 *   node --experimental-strip-types --no-warnings scripts/build-lms-courses.ts <out folder>
 *
 * From the original courses (oracle/cp/seeds/LMSTestCourse0{1,2}.zip) it writes <out>/LMSTestCourse01.zip and
 * <out>/LMSTestCourse02.zip, and <out>/lms-courses.json: for every file of each course, whether it is ADL's
 * unchanged, ADL's with named patches (src/lms/course-patches.ts), added by the port, or removed.
 *
 * Every SCO page gets the stand-in in place of the Java applet and the session gate on its onload; the jar is
 * removed; the folder lmsrte/ is added (the stand-in, the test console and ADL's wizard page, patched); the
 * manifest's jar resource lists the added files instead. All else, "sco 02.htm" with its space included, is
 * ADL's bytes. A patch that does not match exactly as written stops the build. The same sources give the
 * same bytes on the same Node and esbuild versions.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { readZip } from "../web/zip.ts";
import { zipEntries, type ZipEntry } from "../web/verify/zipdir.ts";
import {
  applyPatches, SCO_PATCHES, WIZARD_PATCHES, MANIFEST_PATCHES, PORT_FILES, PORT_FOLDER, REMOVED_FILE, type Patch,
} from "../src/lms/course-patches.ts";

const port = join(dirname(fileURLToPath(import.meta.url)), "..");
const legacy = join(port, "..", "legacy", "TestSuite");
const version: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;

export type FileFate = { file: string; fate: "unchanged" | "patched" | "added" | "removed"; patches?: string[] };

export function bundle(entry: string): Uint8Array {
  const r = buildSync({
    entryPoints: [join(port, entry)],
    bundle: true,
    format: "iife",
    target: "es2020",
    write: false,
    charset: "utf8",
    legalComments: "none",
    banner: { js: `/* SCORM 1.2 LMS Run-Time Environment Test, port v${version}: ${entry}. Source: https://github.com/actyra/scorm12-conformance-port */` },
  });
  return r.outputFiles[0]!.contents;
}

/** ADL's files are single-byte text: latin1 keeps every byte as it was */
function patchBytes(data: Uint8Array, patches: readonly Patch[], where: string): Uint8Array {
  return Buffer.from(applyPatches(Buffer.from(data).toString("latin1"), patches, where), "latin1");
}

/** the files the port adds, under lmsrte/ */
export function portFiles(): Map<string, Uint8Array> {
  const m = new Map<string, Uint8Array>();
  m.set("standin.js", bundle("web/lms/standin-page.ts"));
  m.set("console.js", bundle("web/lms/console.ts"));
  m.set("console.html", Buffer.from(readFileSync(join(port, "web", "lms", "console.html"), "utf8").replaceAll("__VERSION__", version), "utf8"));
  m.set("LMSRTE/LMSRTEInstructions.htm", patchBytes(readFileSync(join(legacy, "LMSRTE", "LMSRTEInstructions.htm")), WIZARD_PATCHES, "LMSRTEInstructions.htm"));
  m.set("css/CPTS_Styles.css", readFileSync(join(legacy, "css", "CPTS_Styles.css")));
  for (const g of ["smallcheck", "smallinfo", "smallstop", "smallwarning", "smallxuser"]) m.set(`images/${g}.gif`, readFileSync(join(legacy, "images", `${g}.gif`)));
  const listed = [...PORT_FILES].sort().join("\n");
  if ([...m.keys()].sort().join("\n") !== listed) throw new Error("the added files and PORT_FILES differ");
  return m;
}

const SCO_PAGE = /^Lesson01\/Resources\/[^/]+\.htm$/;

export async function buildCourse(seed: Uint8Array, added: Map<string, Uint8Array>, label: string): Promise<{ zip: Buffer; files: FileFate[] }> {
  const { files } = await readZip(seed.buffer.slice(seed.byteOffset, seed.byteOffset + seed.byteLength) as ArrayBuffer);
  const entries: ZipEntry[] = [];
  const fates: FileFate[] = [];
  let scoPages = 0;
  for (const [name, data] of files) {
    if (name === REMOVED_FILE) {
      fates.push({ file: name, fate: "removed" });
    } else if (SCO_PAGE.test(name)) {
      entries.push({ name, data: patchBytes(data, SCO_PATCHES, `${label}/${name}`) });
      fates.push({ file: name, fate: "patched", patches: SCO_PATCHES.map((p) => p.id) });
      scoPages++;
    } else if (name === "imsmanifest.xml") {
      entries.push({ name, data: patchBytes(data, MANIFEST_PATCHES, `${label}/${name}`) });
      fates.push({ file: name, fate: "patched", patches: MANIFEST_PATCHES.map((p) => p.id) });
    } else {
      entries.push({ name, data });
      fates.push({ file: name, fate: "unchanged" });
    }
  }
  if (!fates.some((f) => f.fate === "removed")) throw new Error(`${label}: ${REMOVED_FILE} not found`);
  if (scoPages === 0) throw new Error(`${label}: no SCO pages found`);
  for (const [name, data] of added) {
    entries.push({ name: `${PORT_FOLDER}/${name}`, data });
    fates.push({ file: `${PORT_FOLDER}/${name}`, fate: "added", ...(name.endsWith(".htm") ? { patches: WIZARD_PATCHES.map((p) => p.id) } : {}) });
  }
  fates.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { zip: zipEntries(entries), files: fates };
}

export const COURSES = ["LMSTestCourse01", "LMSTestCourse02"] as const;

export async function buildCourses(out: string): Promise<{ course: string; files: FileFate[] }[]> {
  mkdirSync(out, { recursive: true });
  const added = portFiles();
  const report: { course: string; files: FileFate[] }[] = [];
  for (const c of COURSES) {
    const seed = readFileSync(join(port, "oracle", "cp", "seeds", `${c}.zip`));
    const { zip, files } = await buildCourse(seed, added, c);
    writeFileSync(join(out, `${c}.zip`), zip);
    report.push({ course: c, files });
  }
  writeFileSync(join(out, "lms-courses.json"), JSON.stringify({ version, courses: report }, null, 1) + "\n");
  return report;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2];
  if (out === undefined) {
    console.error("usage: build-lms-courses.ts <out folder>");
    process.exit(2);
  }
  const report = await buildCourses(out);
  for (const r of report) {
    const n = (f: FileFate["fate"]): number => r.files.filter((x) => x.fate === f).length;
    console.log(`${r.course}: ${n("unchanged")} unchanged, ${n("patched")} patched, ${n("added")} added, ${n("removed")} removed`);
  }
}
