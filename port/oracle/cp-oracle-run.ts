/**
 * Runs a Content Package corpus through the original suite (oracle/cp-oracle.js under jjs, Java 8).
 *
 * Each case is a small package: files (text, or base64 for exact bytes), the manifest's path inside it,
 * the test type ("manifest", "media" or "pif") and the package type ("aggregation" or "resource"), as
 * the original page passes them to ContentPackageDriver.startValidateTest.
 *
 * Environment pinned for every run (see cp-oracle.js for why each matters):
 *   - jjs starts in a folder holding the four XSDs, like the original's Desktop install
 *   - -Dfile.encoding=Cp1252, the default of the Windows JVMs the original ran on
 *   - http requests go to a dead proxy (127.0.0.1:9), so URL schema locations fail fast and repeatably
 *   - Windows paths: the original builds paths by splitting on backslashes, so golden data is made on Windows
 *
 * Usage: node --experimental-strip-types --no-warnings oracle/cp-oracle-run.ts <corpus.json> <golden-out.json>
 *   JJS        path to jjs.exe (default: the Java 8 JRE install)
 *   SCORM12_XSD_DIR   folder with adlcp_rootv1p2.xsd, imscp_rootv1p1p2.xsd, imsmd_rootv1p2p1.xsd, ims_xml.xsd
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseCpLog, type LogLine } from "../src/cp/log.ts";

export interface CpCase {
  id: string;
  /** Path inside the package to the manifest the user picks (usually imsmanifest.xml). */
  manifest: string;
  testType: "manifest" | "media" | "pif";
  pifType: "aggregation" | "resource";
  /** Text files, written as UTF-8 unless the case gives exact bytes in filesB64. */
  files: Record<string, string>;
  filesB64?: Record<string, string>;
}

/** sha256 of a case's JSON: golden records carry it, so a case edited under the same id is caught. */
export function caseHash(k: CpCase): string {
  return createHash("sha256").update(JSON.stringify(k)).digest("hex");
}

export const XSD_FILES = ["adlcp_rootv1p2.xsd", "imscp_rootv1p1p2.xsd", "imsmd_rootv1p2p1.xsd", "ims_xml.xsd"];

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..");

/** withoutXsd: start jjs in an empty folder instead (only to show that the working directory matters). */
export function runOracle(cases: CpCase[], goldenOut: string, withoutXsd = false): void {
  const jjs = process.env.JJS ?? "C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe";
  const xsdDir = process.env.SCORM12_XSD_DIR ?? join(port, "cp", "xsd");
  if (!XSD_FILES.every((f) => existsSync(join(xsdDir, f)))) throw new Error(`${xsdDir} does not hold the four XSDs`);
  const work = mkdtempSync(join(tmpdir(), "scorm12-cp-oracle-"));
  const cwd = join(work, "desktop");
  mkdirSync(cwd);
  if (!withoutXsd) for (const f of XSD_FILES) copyFileSync(join(xsdDir, f), join(cwd, f));
  const spec = cases.map((k) => {
    const dir = join(work, "cases", k.id);
    for (const [p, text] of Object.entries(k.files)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), text, "utf8");
    }
    for (const [p, b64] of Object.entries(k.filesB64 ?? {})) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), Buffer.from(b64, "base64"));
    }
    return { id: k.id, manifestPath: resolve(dir, k.manifest), pkgDir: dir, testType: k.testType, pifType: k.pifType, tsDir: join(work, "ts", k.id, "tempdir") };
  });
  writeFileSync(join(work, "cases.json"), JSON.stringify(spec), "utf8");
  const raw = join(work, "raw.json");
  execFileSync(jjs, [
    "-J-Dfile.encoding=Cp1252", "-J-Dhttp.proxyHost=127.0.0.1", "-J-Dhttp.proxyPort=9",
    "-cp", join(port, "..", "legacy", "testsuite.jar"), join(here, "cp-oracle.js"), "--", join(work, "cases.json"), raw,
  ], { cwd, stdio: ["ignore", "inherit", "pipe"], maxBuffer: 256 * 1024 * 1024 }); // stderr (Xerces stack traces) is shown only if jjs fails
  // Keep each CP_Log.htm as its lines; parseCpLog only accepts text it re-renders byte for byte.
  let kept = 0;
  const hashes = new Map(cases.map((k) => [k.id, caseHash(k)]));
  const golden: CpGolden[] = (JSON.parse(readFileSync(raw, "utf8")) as RawRecord[]).map((r) => {
    const parsed = r.cpLog === null ? null : parseCpLog(r.cpLog);
    if (r.cpLog !== null && parsed === null) kept++;
    return {
      id: r.id, input: hashes.get(r.id)!, ret: r.ret, thr: r.thr, applet: r.applet.map(([t, m]) => [Number(t), m] as LogLine),
      log: parsed?.lines ?? null, logFinished: parsed?.finished ?? null, logRaw: parsed === null ? r.cpLog : null,
    };
  });
  // one case per line: small, and a re-run that changes one case changes one line of the diff
  writeFileSync(goldenOut, "[\n" + golden.map((g) => JSON.stringify(g)).join(",\n") + "\n]\n", "utf8");
  rmSync(work, { recursive: true, force: true });
  console.log(`cp-oracle: ${golden.length} cases; ${kept} log files kept raw (did not round-trip)`);
}

interface RawRecord { id: string; ret: string | null; thr: string | null; applet: [string, string][]; cpLog: string | null }

/** One case of golden output: the on-screen log, and the CP_Log.htm file as lines (or raw text). */
export interface CpGolden {
  id: string;
  /** caseHash of the case that produced this record */
  input: string;
  ret: string | null;
  thr: string | null;
  applet: LogLine[];
  log: LogLine[] | null;
  logFinished: boolean | null;
  logRaw: string | null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [corpus, out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!corpus || !out) { console.error("usage: cp-oracle-run.ts <corpus.json> <golden-out.json> [--without-xsd]"); process.exit(2); }
  runOracle(JSON.parse(readFileSync(corpus, "utf8")), out, process.argv.includes("--without-xsd"));
}
