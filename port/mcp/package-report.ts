/**
 * How a Content Package run is reported, shared by the MCP tool (mcp/conformance.ts) and the in-browser
 * checker (web/cp.ts), so the two cannot drift apart. No Node modules: this file is compiled into the site.
 *
 *   - the log lines, by type name;
 *   - the package verdict line, picked out by the exact text of the two lines the original prints;
 *   - each SCO launch line, mapped to the file the original's page would open, or to the reason no href
 *     can stand for it.
 */
import { PackageFiles } from "../src/cp/platform.ts";
import { NameFoldNotModeled } from "../src/cp/win-names.ts";

/** the original suite's tempdirs on its default install (legacy/SCORM1_2_TestSuite1_2_7ST_ReadMe.htm) */
export const CP_TEMPDIR = "C:\\ADL\\TestSuite1_2_7\\TestSuite\\contentpackage\\tempdir";
export const MD_TEMPDIR = "C:\\ADL\\TestSuite1_2_7\\TestSuite\\metadata\\tempdir";
/** where a package is taken to sit when its own Windows folder is not known */
export const STAND_IN_FOLDER = "C:\\pkg";

const TYPE_NAMES: Record<number, string> = { 0: "info", 1: "warning", 2: "passed", 3: "failed", 4: "terminate", 5: "conformant", 9: "other" };
export const typeName = (t: number): string => TYPE_NAMES[t] ?? String(t);
/** lines a reader must see: failures, warnings, and the verdict lines */
export const NOTABLE: ReadonlySet<string> = new Set(["warning", "failed", "terminate", "conformant"]);

export interface Line {
  type: string;
  text: string;
}
export const lines = (ls: readonly (readonly [number, string])[]): Line[] => ls.map(([t, text]) => ({ type: typeName(t), text }));

/** ContentPackageTester.determinePackageConformance's two lines (src/cp/manifest-test.ts) */
export const PACKAGE_VERDICTS: readonly (readonly [string, string])[] = [
  ["conformant", "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant"],
  ["terminate", "The Package is Non-Conformant."],
];

/**
 * The package verdict line of a screen log, or null. The meta-data step prints CONFORMANT and TERMINATE
 * lines of its own ("Meta-data is ... Conformant<br>"), so the type alone does not pick the verdict out.
 */
export function packageVerdictLine(screen: readonly Line[]): Line | null {
  return [...screen].reverse().find((l) => PACKAGE_VERDICTS.some(([type, text]) => l.type === type && l.text === text)) ?? null;
}

export interface LaunchHandoff {
  /** the href start_sco_session (or the browser page) takes, relative to the package folder; null when none can stand for the line */
  launch_href: string | null;
  launch_note: string | null;
}

/**
 * For the files the original's SCO test would find (a folder, or what the extraction left in
 * PackageImport\), a function from each launch line the original hands its page (paths shown as <pkg> and
 * <ts>) to the href that opens the same file, or null and the reason. The original's page launches the line
 * as given, after "file:///".
 */
export function launchHandoff(tree: Iterable<string>): { handOn: (line: string) => LaunchHandoff; stored: (href: string) => string | null } {
  const byKey = new Map<string, string>();
  for (const p of tree) byKey.set(PackageFiles.keyOf(p), p);
  const pkgFiles = new PackageFiles(byKey.values(), STAND_IN_FOLDER);
  const handOn = (line: string): LaunchHandoff => {
    const m = /^(?:<pkg>\/|<ts>\/+PackageImport\/)(.*)$/.exec(line);
    if (m === null) return { launch_href: null, launch_note: "the original launches this line as given, which is not a path inside the package; no start_sco_session run tests what its page would open" };
    const rest = m[1]!;
    if (rest.startsWith("/")) return { launch_href: null, launch_note: "the line has a doubled separator after the package folder; how the original's browser resolves it is not modeled" };
    if (/[\u0000-\u001f]/.test(rest)) return { launch_href: null, launch_note: "the line holds a control character; how the original's browser opens it is not modeled" };
    const path = rest.split(/[?#]/)[0]!;
    let key: string | null;
    try {
      key = pkgFiles.resolve(STAND_IN_FOLDER + "\\" + path.replace(/\//g, "\\"));
    } catch (e) {
      if (!(e instanceof NameFoldNotModeled)) throw e;
      return { launch_href: null, launch_note: `which file Windows would open is not modeled: ${e.message}` };
    }
    if (key === null) return { launch_href: null, launch_note: "no file of the package has this name, so the original's page would open a missing page" };
    // the file's own name (its case as stored), URL-encoded per segment, then the line's query or fragment
    const name = byKey.get(key)!;
    return { launch_href: name.split("/").map(encodeURIComponent).join("/") + rest.slice(path.length), launch_note: null };
  };
  /** the stored path a launch_href names (its query or fragment dropped), or null */
  const stored = (href: string): string | null => {
    const path = href.split(/[?#]/)[0]!.split("/").map(decodeURIComponent).join("/");
    return byKey.get(PackageFiles.keyOf(path)) ?? null;
  };
  return { handOn, stored };
}
