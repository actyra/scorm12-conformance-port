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
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, readdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { MD_LOG_HEAD, parseCpLog, type LogLine } from "../src/cp/log.ts";
import { centralNames } from "./zip-writer.ts";

export interface CpCase {
  id: string;
  /** Path inside the package to the manifest the user picks (usually imsmanifest.xml). */
  manifest: string;
  testType: "manifest" | "media" | "pif";
  pifType: "aggregation" | "resource";
  /** Text files, written as UTF-8 unless the case gives exact bytes in filesB64. */
  files: Record<string, string>;
  filesB64?: Record<string, string>;
  /**
   * "media" and "pif": what the page's SCO test concluded (ContentPackageInstructions.htm passes its
   * overallSCOResult to setSCOConformance). Used only when the driver found SCOs; with none found the
   * page passes true. Omitted: setSCOConformance is not called for a package with SCOs.
   */
  scoVerdict?: boolean;
}

/** sha256 of a case's JSON: golden records carry it, so a case edited under the same id is caught. */
export function caseHash(k: CpCase): string {
  return createHash("sha256").update(JSON.stringify(k)).digest("hex");
}

export const XSD_FILES = ["adlcp_rootv1p2.xsd", "imscp_rootv1p1p2.xsd", "imsmd_rootv1p2p1.xsd", "ims_xml.xsd"];

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..");

/**
 * The folder the "media" and "pif" golden data was recorded in. Their output depends on where the package
 * sits, not only through paths in messages (which are normalized) but through the order of the SCO list:
 * a java.util.HashSet of absolute launch paths, ordered by their hash codes. So those cases run at a fixed
 * path the port can name: <folder>\cases\<id>, with the temp folder <folder>\ts\<id>\tempdir. The tests
 * replay at this folder whatever the environment says.
 */
export const GOLDEN_WORK = "C:\\scorm12-oracle";

/**
 * Where a pinned run happens on this machine: GOLDEN_WORK, or SCORM12_ORACLE_WORK for a trial run where
 * C:\ is not writable (such a run cannot replace the committed golden data; see cp-media-corpus.ts).
 */
export const PINNED_WORK = process.env.SCORM12_ORACLE_WORK ?? GOLDEN_WORK;

/** The package folder and temp folder of a case run at `work` (by default where the golden data was made). */
export function pinnedDirs(id: string, work = GOLDEN_WORK): { rootDir: string; tsDir: string } {
  return { rootDir: `${work}\\cases\\${id}`, tsDir: `${work}\\ts\\${id}\\tempdir` };
}

const DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9]|conin\$|conout\$)$/i;

/**
 * Why a zip entry name could make ContentPackageHandler.extract() write outside the case's own folder
 * (<work>\ts\<id>\), or null when it cannot. The original writes tsPath + "PackageImport\" + name, with "/"
 * turned into "\", and nothing stops "..". Each byte is taken as one character (Java decodes names as
 * UTF-8, which never turns bytes into a separator or a dot). Refused rather than resolved: a colon before
 * a separator (a drive), a device name, and a segment of only dots and spaces other than "." and "..".
 */
export function escapesCaseFolder(name: Uint8Array): string | null {
  const s = String.fromCharCode(...name);
  const colon = s.indexOf(":");
  if (colon >= 0 && /[\\/]/.test(s.slice(colon))) return "a colon before a separator";
  // the case folder is two levels above PackageImport\ (tempdir\PackageImport\)
  let depth = 2;
  for (const seg of s.split(/[\\/]/)) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (--depth < 0) return "it climbs out of the case folder";
      continue;
    }
    if (/^[. ]+$/.test(seg)) return `the segment "${seg}"`;
    if (DEVICE.test(seg.split(".")[0]!.replace(/[ ]+$/, ""))) return `the device name "${seg}"`;
    depth++;
  }
  return null;
}

/** The file that marks a folder as one this runner made, so it may clear its own entries there. */
const WORK_MARKER = ".scorm12-oracle-work";

/**
 * withoutXsd: start jjs in an empty folder instead (only to show that the working directory matters).
 * pinned: run in PINNED_WORK instead of a fresh temp folder. The runner creates the folder and marks it
 * (WORK_MARKER); it clears its own entries there (cases\, ts\, desktop\, cases.json, raw.json) before and
 * after a run only in a folder carrying the mark, and refuses a folder that exists, is not empty and has
 * no mark. The folder itself is left in place.
 */
export function runOracle(cases: CpCase[], goldenOut: string, withoutXsd = false, pinned = false): void {
  const jjs = process.env.JJS ?? "C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe";
  const xsdDir = process.env.SCORM12_XSD_DIR ?? join(port, "cp", "xsd");
  if (!XSD_FILES.every((f) => existsSync(join(xsdDir, f)))) throw new Error(`${xsdDir} does not hold the four XSDs`);
  // the original really writes every entry of a "pif" zip to disk: check each name first
  for (const k of cases) {
    if (k.testType !== "pif") continue;
    if (!pinned) throw new Error(`${k.id}: "pif" cases run only in the pinned folder`);
    for (const [p, b64] of Object.entries(k.filesB64 ?? {})) {
      const names = centralNames(new Uint8Array(Buffer.from(b64, "base64")));
      for (const n of names ?? []) {
        const why = escapesCaseFolder(n);
        if (why !== null) throw new Error(`${k.id}: ${p} entry ${JSON.stringify(String.fromCharCode(...n))} could write outside the case folder (${why})`);
      }
    }
  }
  const OWN = ["cases", "ts", "desktop", "cases.json", "raw.json"];
  let work: string;
  if (pinned) {
    work = PINNED_WORK;
    const marker = join(work, WORK_MARKER);
    if (existsSync(work) && !existsSync(marker) && readdirSync(work).length > 0) {
      throw new Error(`${work} exists, is not empty and was not made by this runner (no ${WORK_MARKER}); set SCORM12_ORACLE_WORK to another folder`);
    }
    mkdirSync(work, { recursive: true });
    writeFileSync(marker, "Made by port/oracle/cp-oracle-run.ts for pinned oracle runs; safe to delete with this folder.\n", "utf8");
    for (const f of OWN) rmSync(join(work, f), { recursive: true, force: true });
  } else {
    work = mkdtempSync(join(tmpdir(), "scorm12-cp-oracle-"));
  }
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
    return {
      id: k.id, manifestPath: resolve(dir, k.manifest), pkgDir: dir, testType: k.testType, pifType: k.pifType, tsDir: join(work, "ts", k.id, "tempdir"),
      scoVerdict: k.scoVerdict ?? null,
    };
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
    const g: CpGolden = {
      id: r.id, input: hashes.get(r.id)!, ret: r.ret, thr: r.thr, applet: r.applet.map(([t, m]) => [Number(t), m] as LogLine),
      log: parsed?.lines ?? null, logFinished: parsed?.finished ?? null, logRaw: parsed === null ? r.cpLog : null,
    };
    if (r.scoCount === undefined) return g;
    // "media" and "pif": the page's part
    const mdLogs = (r.mdLogs ?? []).map(([name, text]): MdLogRecord => {
      const p = parseCpLog(text, MD_LOG_HEAD);
      if (p === null) kept++;
      return { name, log: p?.lines ?? null, logFinished: p?.finished ?? null, logRaw: p === null ? text : null };
    });
    const page = { ...g, returnedAt: r.returnedAt ?? null, scoCount: r.scoCount, jsCalls: r.jsCalls ?? null, sco: r.sco ?? null, mdLogs };
    return r.extracted === undefined ? page : { ...page, extracted: r.extracted, outside: r.outside ?? [] };
  });
  // one case per line: small, and a re-run that changes one case changes one line of the diff
  writeFileSync(goldenOut, "[\n" + golden.map((g) => JSON.stringify(g)).join(",\n") + "\n]\n", "utf8");
  if (pinned) for (const f of OWN) rmSync(join(work, f), { recursive: true, force: true });
  else rmSync(work, { recursive: true, force: true });
  console.log(`cp-oracle: ${golden.length} cases; ${kept} log files kept raw (did not round-trip)`);
}

interface RawRecord {
  id: string;
  ret: string | null;
  thr: string | null;
  applet: [string, string][];
  cpLog: string | null;
  // "media" and "pif" only
  returnedAt?: number | null;
  scoCount?: number | null;
  jsCalls?: string[][] | null;
  sco?: boolean | null;
  mdLogs?: [string, string][] | null;
  // "pif" only
  extracted?: TreeRow[];
  outside?: TreeRow[];
}

/** One row of a folder listing: [path ("/" separators, a folder ends in "/"), size (-1 for a folder), sha256 ("" for a folder)]. */
export type TreeRow = [string, number, string];

/** One MD_<n>_Log.htm, as lines (or raw text when it does not round-trip). */
export interface MdLogRecord {
  name: string;
  log: LogLine[] | null;
  logFinished: boolean | null;
  logRaw: string | null;
}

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
  // "media" and "pif" only (see cp-oracle.js)
  returnedAt?: number | null;
  scoCount?: number | null;
  jsCalls?: string[][] | null;
  sco?: boolean | null;
  mdLogs?: MdLogRecord[];
  // "pif" only: what the extraction left in PackageImport\, and anything else written in the case folder
  extracted?: TreeRow[];
  outside?: TreeRow[];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [corpus, out] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!corpus || !out) { console.error("usage: cp-oracle-run.ts <corpus.json> <golden-out.json> [--without-xsd]"); process.exit(2); }
  runOracle(JSON.parse(readFileSync(corpus, "utf8")), out, process.argv.includes("--without-xsd"));
}
