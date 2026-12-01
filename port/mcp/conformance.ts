/**
 * The Content Package and Meta-data conformance tests, as MCP tools: the port's replay of what the
 * original suite (ADL SCORM 1.2 Test Suite 1.2.7) prints for a package or a meta-data file.
 *
 * What the result is and is not:
 *   - It is the original's own output, replayed: its screen log word for word, its CP_Log.htm and
 *     MD_<n>_Log.htm lines, its SCO list in its own order, and its verdict line when it prints one.
 *   - It is never a verdict of this server's own. When the original prints no verdict (a package with SCOs
 *     whose SCO tests have not been run), the result says the verdict is withheld and why.
 *   - Anything the port cannot replay exactly is refused ("not checked", with the reason), not guessed.
 *   - It is not ADL certification; the original says so itself in every verdict.
 *
 * Paths: the original's output (log links, the SCO list's order) depends on absolute Windows paths. The
 * suite's own default install is assumed (legacy/SCORM1_2_TestSuite1_2_7ST_ReadMe.htm: C:\ADL\TestSuite1_2_7\
 * TestSuite\contentpackage\tempdir and ...\metadata\tempdir), and the package is taken to be where it is
 * on Windows, or at C:\pkg elsewhere. Every result names the paths it assumed. Java 8 only.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve, win32 } from "node:path";
import { inflateRawSync } from "node:zlib";
import { InputError } from "./engine.ts";
import { CpNotPorted, runManifestTest, runMediaTest, runPifTest, type MediaTestResult } from "../src/cp/manifest-test.ts";
import { PackageFiles } from "../src/cp/platform.ts";
import { startValidateTest as startMdTest } from "../src/md/driver.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

/** the original suite's tempdirs on its default install (its ReadMe) */
export const CP_TEMPDIR = "C:\\ADL\\TestSuite1_2_7\\TestSuite\\contentpackage\\tempdir";
export const MD_TEMPDIR = "C:\\ADL\\TestSuite1_2_7\\TestSuite\\metadata\\tempdir";
/** where a package is taken to sit when this server does not run on Windows */
export const STAND_IN_FOLDER = "C:\\pkg";

const MAX_FILES = 20000;
const MAX_BYTES = 1024 * 1024 * 1024;
/** characters of log text in one result */
const LOG_BUDGET = 40000;

const TYPE_NAMES: Record<number, string> = { 0: "info", 1: "warning", 2: "passed", 3: "failed", 4: "terminate", 5: "conformant", 9: "other" };
const typeName = (t: number): string => TYPE_NAMES[t] ?? String(t);
/** lines a reader must see: failures, warnings, and the verdict lines */
const NOTABLE = new Set(["warning", "failed", "terminate", "conformant"]);

interface Line {
  type: string;
  text: string;
}
const lines = (ls: readonly (readonly [number, string])[]): Line[] => ls.map(([t, text]) => ({ type: typeName(t), text }));

/** A Windows path the original would see for a local path. */
function windowsPath(local: string): { path: string; assumed: boolean } {
  if (process.platform === "win32") return { path: win32.resolve(local), assumed: false };
  return { path: STAND_IN_FOLDER, assumed: true };
}

/** yyyyMMddHHmmss, local time: only used in log names */
function timestamp(d = new Date()): string {
  const p = (n: number, w = 2): string => String(n).padStart(w, "0");
  return `${p(d.getFullYear(), 4)}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Every file under a folder, by its path inside it ("/" separators). Symbolic links are not followed. */
export function readFolder(root: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  let total = 0;
  const walk = (dir: string, prefix: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const rel = prefix + e.name;
      if (e.isDirectory()) walk(join(dir, e.name), rel + "/");
      else if (e.isFile()) {
        if (out.size >= MAX_FILES) throw new InputError(`the package has more than ${MAX_FILES} files (refused)`);
        const b = readFileSync(join(dir, e.name));
        total += b.length;
        if (total > MAX_BYTES) throw new InputError("the package is larger than 1 GB (refused)");
        out.set(rel, new Uint8Array(b.buffer, b.byteOffset, b.length));
      }
    }
  };
  walk(root, "");
  return out;
}

/** Keeps a log under the character budget: notable lines always, the rest while room is left. */
function budgeted(all: Line[], verbose: boolean, budget: { left: number }): { lines: Line[]; omitted: number } {
  const keep: Line[] = [];
  let omitted = 0;
  for (const l of all) {
    const wanted = verbose || NOTABLE.has(l.type);
    if (!wanted || budget.left - l.text.length < 0) {
      omitted++;
      continue;
    }
    budget.left -= l.text.length;
    keep.push(l);
  }
  return { lines: keep, omitted };
}

export type CpOption = "manifest" | "media" | "pif";

export interface CheckPackageArgs {
  /** absolute path of a package folder (imsmanifest.xml at its root) or of a .zip */
  path: string;
  /** default: "pif" for a zip, "media" for a folder */
  option?: CpOption;
  /** "aggregation" (default) or "resource", as the original's page asks */
  pifType?: string;
  /** the outcome of the SCO tests (start_sco_session for each SCO); omitted: not run yet */
  scoVerdict?: boolean;
  verbose?: boolean;
  /** yyyyMMddHHmmss for log names (tests); default now */
  time?: string;
  /**
   * The Windows folders the original is taken to see, in place of the defaults (tests: the folders a
   * golden was recorded in, so the SCO order can be compared too). Not offered to tool callers.
   */
  paths?: { packageFolder: string; tempdir: string };
}

export interface CheckResult {
  summary: string;
  data: Record<string, unknown>;
}

/** ContentPackageTester.determinePackageConformance's two lines (src/cp/manifest-test.ts) */
const PACKAGE_VERDICTS: readonly (readonly [string, string])[] = [
  ["conformant", "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant"],
  ["terminate", "The Package is Non-Conformant."],
];

const SCO_STEP =
  "Run each SCO listed through start_sco_session (package_path as here, launch_href as listed; the original tests them one after another in this order), then call check_content_package again with sco_verdict true if every SCO passed and false otherwise.";

/** check_content_package */
export function checkContentPackage(a: CheckPackageArgs): CheckResult {
  setJavaProfile("8");
  const local = resolve(a.path);
  let st;
  try {
    st = statSync(local);
  } catch {
    throw new InputError(`path does not exist: ${local}`);
  }
  const isZip = st.isFile();
  if (isZip && !/\.zip$/i.test(local)) throw new InputError("path must be a package folder or a .zip file");
  const option: CpOption = a.option ?? (isZip ? "pif" : "media");
  if (option === "pif" && !isZip) throw new InputError('option "pif" takes a .zip file; for a folder use "media" or "manifest"');
  if (option !== "pif" && isZip) throw new InputError(`option "${option}" takes a package folder; for a .zip use "pif"`);
  const pifType = a.pifType ?? "aggregation";
  if (pifType !== "aggregation" && pifType !== "resource") throw new InputError('pif_type must be "aggregation" or "resource"');
  const folder = a.paths === undefined ? windowsPath(isZip ? dirname(local) : local) : { path: a.paths.packageFolder, assumed: true };
  const tempdir = a.paths?.tempdir ?? CP_TEMPDIR;
  const assumed = {
    java: "8",
    testsuite_tempdir: tempdir,
    package_folder: folder.path,
    package_folder_is_stand_in: folder.assumed,
  };
  const common = { pifType, rootDir: folder.path, tsDir: tempdir, time: a.time ?? timestamp() };
  const scoVerdict = a.scoVerdict ?? null;

  let r: MediaTestResult & { extracted?: [string, Uint8Array | null][]; opened?: boolean; stoppedBy?: string | null };
  try {
    if (option === "pif") {
      const b = readFileSync(local);
      r = runPifTest({ ...common, zip: new Uint8Array(b.buffer, b.byteOffset, b.length), zipName: basename(local), inflate: (raw) => new Uint8Array(inflateRawSync(raw)), scoVerdict });
    } else {
      const files = readFolder(local);
      const input = { ...common, files, manifest: "imsmanifest.xml" };
      if (option === "manifest") {
        const m = runManifestTest(input);
        r = { ...m, returnedAt: m.applet.length, scoCount: 0, jsCalls: [], sco: null, mdLogs: [] };
      } else r = runMediaTest({ ...input, scoVerdict });
    }
  } catch (e) {
    if (!(e instanceof CpNotPorted)) throw e;
    return {
      summary: `Not checked: ${e.message}. The port refuses what it cannot replay exactly rather than guess at the original's answer; nothing about the package's conformance follows from this.`,
      data: { checked: false, option, reason: e.message, assumed },
    };
  }

  const budget = { left: LOG_BUDGET };
  const screen = lines(r.applet);
  // The package verdict is one of the two lines determinePackageConformance prints. The meta-data step
  // prints CONFORMANT and TERMINATE lines of its own ("Meta-data is ... Conformant<br>"), so the type
  // alone does not pick the package verdict out.
  const verdictLine = [...screen].reverse().find((l) => PACKAGE_VERDICTS.some(([type, text]) => l.type === type && l.text === text)) ?? null;
  // the launch lines as the original hands them to its page (paths shown as <pkg> and <ts>), each with the
  // href inside the package that start_sco_session takes
  const scos = r.jsCalls
    .filter((c) => c[0] === "addTestSCO")
    .map((c) => {
      const line = c[1]!;
      const m = /^(?:<pkg>\/|<ts>\/+PackageImport\/)(.*)$/.exec(line);
      return { launch_line: line, launch_href: m === null ? null : m[1]! };
    });
  const withheld = option !== "manifest" && r.scoCount > 0 && scoVerdict === null;
  const log = r.log === null ? null : budgeted(lines(r.log), a.verbose === true, budget);
  const mdLogs = r.mdLogs.map((f) => ({ name: f.name, ...(f.log === null ? { lines: [], omitted: 0, aborted: true } : budgeted(lines(f.log), a.verbose === true, budget)) }));

  let summary: string;
  if (r.exception !== null) {
    summary = `The original's test stops with ${r.exception} on this package (its run() catches it and prints nothing more), so it gives no verdict.`;
  } else if (option === "manifest") {
    summary = "Manifest option: the original tests the manifest only and states that conformance cannot be achieved with this option.";
  } else if (withheld) {
    summary = `The original found ${r.scoCount} SCO(s) and prints no package verdict until their SCO tests have run. ${SCO_STEP}`;
  } else if (verdictLine !== null) {
    summary = `The port's replay of the original suite prints: "${verdictLine.text}"${verdictLine.type === "conformant" ? " (this replay is not ADL certification, as the original's own next line says)" : ""}.`;
  } else {
    summary = "The original printed no verdict line for this package.";
  }
  const failures = screen.filter((l) => l.type === "failed").length;
  if (failures > 0) summary += ` Its screen log has ${failures} failed check(s).`;

  return {
    summary,
    data: {
      checked: true,
      option,
      pif_type: pifType,
      assumed,
      original_verdict: withheld ? null : (verdictLine?.text ?? null),
      verdict_withheld: withheld ? `${r.scoCount} SCO(s) found; SCO tests not run` : null,
      sco_verdict_given: scoVerdict,
      aborted_with: r.exception,
      scos,
      next_step: withheld ? SCO_STEP : null,
      screen,
      cp_log: log === null ? null : { lines: log.lines, omitted_lines: log.omitted, finished: r.logFinished },
      metadata_logs: mdLogs,
      ...(option === "pif"
        ? { extraction: { opened: r.opened ?? null, stopped_by: r.stoppedBy ?? null, files: (r.extracted ?? []).filter(([, b]) => b !== null).map(([p, b]) => ({ path: p, bytes: b!.length })) } }
        : {}),
      note: a.verbose === true ? "every log line is listed while the budget lasts" : "logs list only failed, warning and verdict lines; pass verbose for all",
    },
  };
}

export interface CheckMetadataArgs {
  /** absolute path of the meta-data XML file */
  path: string;
  /** what the meta-data describes: "asset", "sco" or "contentaggregation" */
  testType: string;
  verbose?: boolean;
  /** yyyyMMddHHmmss for log names (tests); default now */
  time?: string;
}

/** check_metadata */
export function checkMetadata(a: CheckMetadataArgs): CheckResult {
  setJavaProfile("8");
  const local = resolve(a.path);
  let st;
  try {
    st = statSync(local);
  } catch {
    throw new InputError(`path does not exist: ${local}`);
  }
  if (!st.isFile()) throw new InputError("path must be a meta-data XML file");
  if (!["asset", "sco", "contentaggregation"].includes(a.testType)) throw new InputError('test_type must be "asset", "sco" or "contentaggregation"');
  const folder = windowsPath(dirname(local));
  const name = basename(local);
  const bytes = readFileSync(local);
  const files = new PackageFiles([name], folder.path);
  const fileArg = folder.path + "\\" + name;
  const run = startMdTest({
    testType: a.testType,
    fileArg,
    timestamp: a.time ?? timestamp(),
    tsPath: MD_TEMPDIR + "\\",
    host: {
      isFile: (p) => files.isFile(p),
      readFile: (p) => {
        if (files.resolve(p) === null) throw new Error(`no bytes for ${p}`);
        return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
      },
    },
  });
  const assumed = { java: "8", testsuite_tempdir: MD_TEMPDIR, file: fileArg, file_folder_is_stand_in: folder.assumed };
  if (run.hang) {
    return {
      summary: "Not checked: the original never finishes parsing this file (it loops), so there is no result to replay.",
      data: { checked: false, reason: "the original never finishes parsing this file", assumed },
    };
  }
  const screen = lines(run.applet);
  const failures = screen.filter((l) => l.type === "failed").length;
  const passedAll = run.ret === "true";
  const budget = { left: LOG_BUDGET };
  const logLines = budgeted(
    run.mdLog.split(/\r?\n/).map((text) => ({ type: "other", text })),
    a.verbose === true,
    budget,
  );
  return {
    summary:
      `The port's replay of the original Meta-data test returns ${run.ret}` +
      (run.caught !== null ? `, after its run() caught ${run.caught}` : "") +
      `; its screen log has ${failures} failed check(s).` +
      (passedAll ? " (A replay of the original's test, not ADL certification.)" : ""),
    data: {
      checked: true,
      test_type: a.testType,
      assumed,
      return_value: run.ret,
      caught: run.caught,
      screen,
      md_log: a.verbose === true ? { lines: logLines.lines.map((l) => l.text), omitted_lines: logLines.omitted } : null,
      note: a.verbose === true ? "MD_Log.htm is listed while the budget lasts" : "pass verbose for the MD_Log.htm text",
    },
  };
}
