/**
 * Runs a Meta-data corpus through the original suite (oracle/md-oracle.js under jjs, Java 8).
 *
 * Each case is one meta-data document (text, or base64 for exact bytes) plus any other files, and the
 * test type the original page passes to MetaDataDriver.startValidateTest ("asset", "sco",
 * "contentaggregation" or "package"). The file name the page passes is the absolute path of `file`
 * inside the case folder, unless the case gives `fileArg` to pass something else as typed (a missing
 * file, a folder, an empty name, an http: URL).
 *
 * Environment pinned for every run, as for the Content Package oracle (see cp-oracle-run.ts):
 *   - jjs starts in a folder holding the four XSDs, like the original's Desktop install
 *   - -Dfile.encoding=Cp1252, the default of the Windows JVMs the original ran on
 *   - http and https requests go to a dead proxy (127.0.0.1:9), so URL file names, DTDs and schema
 *     locations fail fast and repeatably and never reach the network (MetaDataDOMParser.setupFileSource
 *     opens http: and https: names)
 *   - locale en_US and time zone UTC: DatetypeRules parses with SimpleDateFormat and prints
 *     toLocalizedPattern(), both locale-dependent
 *   - Windows paths, so golden data is made on Windows
 *
 * Usage: node --experimental-strip-types --no-warnings oracle/md-oracle-run.ts <corpus.json> <golden-out.json>
 *   JJS               path to jjs.exe (default: the Java 8 JRE install)
 *   SCORM12_XSD_DIR   folder with the four XSDs (default port/cp/xsd)
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { XSD_FILES } from "./cp-oracle-run.ts";

export type MdTestType = "asset" | "sco" | "contentaggregation" | "package";

export interface MdCase {
  id: string;
  testType: MdTestType;
  /** Path inside the case folder of the document under test. */
  file: string;
  /** Passed to the driver instead of the absolute path of `file`; "<dir>" stands for the case folder. */
  fileArg?: string;
  /** Text files, written as UTF-8 unless the case gives exact bytes in filesB64. */
  files: Record<string, string>;
  filesB64?: Record<string, string>;
}

/** sha256 of a case's JSON: golden records carry it, so a case edited under the same id is caught. */
export function mdCaseHash(k: MdCase): string {
  return createHash("sha256").update(JSON.stringify(k)).digest("hex");
}

/** One case of golden output. */
export interface MdGolden {
  id: string;
  /** mdCaseHash of the case that produced this record */
  input: string;
  ret: string | null;
  thr: string | null;
  /** (type, message) as the driver sent them to the on-screen log; types are MetaDataDriver's _INFO.. strings as numbers */
  applet: [number, string][];
  /** the _MD_Log.htm file, as written (null when the driver wrote none) */
  mdLog: string | null;
}

interface RawRecord { id: string; ret: string | null; thr: string | null; applet: [string, string][]; mdLog: string | null }

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..");

export function runMdOracle(cases: MdCase[], goldenOut: string): void {
  const jjs = process.env.JJS ?? "C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe";
  const xsdDir = process.env.SCORM12_XSD_DIR ?? join(port, "cp", "xsd");
  if (!XSD_FILES.every((f) => existsSync(join(xsdDir, f)))) throw new Error(`${xsdDir} does not hold the four XSDs`);
  const work = mkdtempSync(join(tmpdir(), "scorm12-md-oracle-"));
  const cwd = join(work, "desktop");
  mkdirSync(cwd);
  for (const f of XSD_FILES) copyFileSync(join(xsdDir, f), join(cwd, f));
  const spec = cases.map((k) => {
    const dir = join(work, "cases", k.id);
    mkdirSync(dir, { recursive: true });
    for (const [p, text] of Object.entries(k.files)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), text, "utf8");
    }
    for (const [p, b64] of Object.entries(k.filesB64 ?? {})) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), Buffer.from(b64, "base64"));
    }
    const fileArg = k.fileArg === undefined ? resolve(dir, k.file) : k.fileArg.split("<dir>").join(dir);
    return { id: k.id, testType: k.testType, fileArg, caseDir: dir, schemaLocation: cwd, tsDir: join(work, "ts", k.id, "tempdir") };
  });
  writeFileSync(join(work, "cases.json"), JSON.stringify(spec), "utf8");
  const raw = join(work, "raw.json");
  execFileSync(jjs, [
    "-J-Dfile.encoding=Cp1252", "-J-Dhttp.proxyHost=127.0.0.1", "-J-Dhttp.proxyPort=9",
    "-J-Dhttps.proxyHost=127.0.0.1", "-J-Dhttps.proxyPort=9",
    "-J-Duser.language=en", "-J-Duser.country=US", "-J-Duser.timezone=UTC",
    "-cp", join(port, "..", "legacy", "testsuite.jar"), join(here, "md-oracle.js"), "--", join(work, "cases.json"), raw,
  ], { cwd, stdio: ["ignore", "inherit", "pipe"], maxBuffer: 256 * 1024 * 1024 });
  const hashes = new Map(cases.map((k) => [k.id, mdCaseHash(k)]));
  const golden: MdGolden[] = (JSON.parse(readFileSync(raw, "utf8")) as RawRecord[]).map((r) => ({
    id: r.id, input: hashes.get(r.id)!, ret: r.ret, thr: r.thr, applet: r.applet.map(([t, m]) => [Number(t), m] as [number, string]), mdLog: r.mdLog,
  }));
  // one case per line: a re-run that changes one case changes one line of the diff
  writeFileSync(goldenOut, "[\n" + golden.map((g) => JSON.stringify(g)).join(",\n") + "\n]\n", "utf8");
  rmSync(work, { recursive: true, force: true });
  console.log(`md-oracle: ${golden.length} cases`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [corpus, out] = process.argv.slice(2);
  if (!corpus || !out) { console.error("usage: md-oracle-run.ts <corpus.json> <golden-out.json>"); process.exit(2); }
  runMdOracle(JSON.parse(readFileSync(corpus, "utf8")), out);
}
