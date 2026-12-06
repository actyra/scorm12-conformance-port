/**
 * The original suite's Content Package test ("pif" option: a .zip) in the browser, for the checker page.
 * It runs the same port as the MCP tool check_content_package (src/cp/manifest-test.ts) and reports through
 * the same module (mcp/package-report.ts): the original's screen log, its log files' notable lines, its SCO
 * list, and its package verdict line when it prints one. Never a verdict of the page's own.
 *
 * Inflating: the port reads zip entries synchronously, as Java's ZipFile does; a browser's only built-in
 * inflater, DecompressionStream("deflate-raw"), is asynchronous. So every deflated entry is inflated
 * before the run, and the run asks for the results. Where Chrome's decompressor rejects a stream, the
 * page cannot tell whether Java would read it: Java and Node stop at the end of the stream and ignore any
 * bytes after it; Chrome fails on them. Such an entry is refused only when the extraction reads it (the
 * original often stops earlier), and the refusal says the browser cannot tell, rather than calling the
 * stream damaged.
 */
import { CpNotPorted, runPifTest, type PifTestResult } from "../src/cp/manifest-test.ts";
import { deflatedSlices, type Inflate } from "../src/cp/pif.ts";
import { setJavaProfile } from "../src/java/runtime.ts";
import { CP_TEMPDIR, NOTABLE, STAND_IN_FOLDER, launchHandoff, lines, packageVerdictLine, type LaunchHandoff, type Line } from "../mcp/package-report.ts";

/** the most a zip may inflate to in the page (the course itself is held in memory too) */
export const MAX_INFLATED_BYTES = 512 * 1024 * 1024;

/** the start of the refusal for a stream this browser rejects */
export const BROWSER_INFLATE_REFUSAL = "a deflate stream this browser's decompressor rejects";

export class InflateLimitError extends Error {}

async function inflateOne(raw: Uint8Array, budget: { left: number }): Promise<Uint8Array> {
  const reader = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    budget.left -= value.length;
    if (budget.left < 0) {
      await reader.cancel().catch(() => undefined);
      throw new InflateLimitError(`the zip inflates to more than ${MAX_INFLATED_BYTES / 1024 / 1024} MB, more than this page takes`);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let p = 0;
  for (const x of parts) {
    out.set(x, p);
    p += x.length;
  }
  return out;
}

/**
 * Inflates every deflated entry of `zip` now, and returns the synchronous Inflate the run calls. A slice
 * is known by where it sits in `zip` (the run cuts the same slices: src/cp/pif.ts deflatedSlices).
 */
export async function browserInflate(zip: Uint8Array): Promise<Inflate> {
  const results = new Map<string, Uint8Array | null>();
  const budget = { left: MAX_INFLATED_BYTES };
  const key = (s: Uint8Array): string => `${s.byteOffset}:${s.length}`;
  for (const s of deflatedSlices(zip)) {
    if (results.has(key(s))) continue;
    try {
      results.set(key(s), await inflateOne(s, budget));
    } catch (e) {
      if (e instanceof InflateLimitError) throw e;
      results.set(key(s), null);
    }
  }
  return (raw) => {
    const r = results.get(key(raw));
    if (r === undefined) throw new CpNotPorted("a zip entry this page did not inflate beforehand (a fault of the page)");
    if (r === null) {
      throw new CpNotPorted(
        `${BROWSER_INFLATE_REFUSAL}: it may be damaged, or followed by bytes Java ignores, and the browser cannot tell which, so it cannot tell what the original does`,
      );
    }
    return r;
  };
}

export interface PifRunOptions {
  zipName: string;
  pifType: string;
  scoVerdict?: boolean | null;
  /** the Windows folders the original is taken to see (default: C:\pkg and the suite's default tempdir) */
  rootDir?: string;
  tsDir?: string;
  /** yyyyMMddHHmmss for log names; default now */
  time?: string;
  /** as ManifestTestInput.rawPaths: the folders and log time as the original wrote them */
  rawPaths?: boolean;
}

function timestamp(d = new Date()): string {
  const p = (n: number, w = 2): string => String(n).padStart(w, "0");
  return `${p(d.getFullYear(), 4)}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** the start of the refusal when this browser's decompressor fails the check below */
export const DECOMPRESSOR_REFUSAL = "this browser's decompressor did not pass the page's check";

/** "SCORM 1.2 Content Package test: decompressor check.\n" six times, deflated (raw, zlib level 9) */
const PROBE_TEXT = "SCORM 1.2 Content Package test: decompressor check.\n".repeat(6);
const PROBE = new Uint8Array([
  11, 118, 246, 15, 242, 85, 48, 212, 51, 82, 112, 206, 207, 43, 73, 205, 43, 81, 8, 72, 76, 206, 78, 76, 79, 85, 40, 73, 45, 46, 177, 82,
  72, 73, 77, 206, 207, 45, 40, 74, 45, 46, 206, 47, 82, 72, 206, 72, 77, 206, 214, 227, 10, 30, 213, 195, 5, 0,
]);

/** the check runs once per page load */
let decompressorChecked: Promise<string | null> | null = null;

/**
 * Whether this browser's decompressor can be trusted the way the run trusts it: the exact bytes of a known
 * stream, and an error (not a short result) for a cut-off stream and for an invalid one. Every stream the
 * decompressor rejects becomes a refusal, so a decompressor that returns what it could read of a damaged
 * stream, without an error, would make the page print a full log where the original stops partway.
 * Chrome passes; other browsers' decompressors are not otherwise checked, so the page checks before it
 * trusts one. Bytes after the end of a stream need no check: rejecting them refuses, and reading past
 * them is what Java does. Returns null, or the reason the page refuses every zip in this browser.
 */
export function decompressorUnsound(): Promise<string | null> {
  decompressorChecked ??= (async () => {
    const budget = { left: MAX_INFLATED_BYTES };
    const outcome = async (raw: Uint8Array): Promise<Uint8Array | null> => {
      try { return await inflateOne(raw, budget); } catch { return null; }
    };
    const known = await outcome(PROBE);
    const want = new TextEncoder().encode(PROBE_TEXT);
    const knownOk = known !== null && known.length === want.length && known.every((b, i) => b === want[i]);
    const cutOk = (await outcome(PROBE.subarray(0, PROBE.length >> 1))) === null;
    const invalidOk = (await outcome(new Uint8Array([0xff, 0xff, 0xff, 0xff]))) === null;
    if (knownOk && cutOk && invalidOk) return null;
    const what = [knownOk ? "" : "the wrong bytes for a known stream", cutOk ? "" : "no error for a cut-off stream", invalidOk ? "" : "no error for an invalid stream"].filter((s) => s);
    return `${DECOMPRESSOR_REFUSAL} (it gave ${what.join(", ")}), so the page cannot tell what the original reads from a zip in this browser; the course checker's Content Package test is verified in Chrome`;
  })();
  return decompressorChecked;
}

/** The port's run of the original's "pif" test on a zip, or the reason it refuses to replay it. */
export async function runPifInBrowser(zip: Uint8Array, o: PifRunOptions): Promise<{ r: PifTestResult } | { refusal: string }> {
  setJavaProfile("8");
  const unsound = await decompressorUnsound();
  if (unsound !== null) return { refusal: unsound };
  try {
    const inflate = await browserInflate(zip);
    const r = runPifTest({
      zip,
      zipName: o.zipName,
      inflate,
      pifType: o.pifType,
      scoVerdict: o.scoVerdict ?? null,
      rootDir: o.rootDir ?? STAND_IN_FOLDER,
      tsDir: o.tsDir ?? CP_TEMPDIR,
      time: o.time ?? timestamp(),
      rawPaths: o.rawPaths ?? false,
    });
    return { r };
  } catch (e) {
    if (e instanceof CpNotPorted) return { refusal: e.message };
    throw e;
  }
}

/** What the page shows of a run. */
export interface PackageReport {
  /** the original's screen log, every line */
  screen: Line[];
  /** the package verdict line, or null (withheld, aborted, or none printed) */
  verdict: Line | null;
  /** why there is no verdict yet, or null */
  withheld: string | null;
  scoCount: number;
  /** the exception that ended the original's run early, or null */
  abortedWith: string | null;
  scos: (LaunchHandoff & { launch_line: string })[];
  /** the failed, warning and verdict lines of CP_Log.htm and each MD_<n>_Log.htm */
  logFiles: { name: string; lines: Line[]; omitted: number }[];
  /** what the extraction left in PackageImport\, by path ("/" separators): the files the original's SCO test reads */
  tree: Map<string, Uint8Array>;
  /** the stored path a launch_href names, or null */
  stored: (href: string) => string | null;
}

export function reportOf(r: PifTestResult, scoVerdict: boolean | null): PackageReport {
  const screen = lines(r.applet);
  const tree = new Map<string, Uint8Array>();
  for (const [p, b] of r.extracted) if (b !== null) tree.set(p, b);
  const { handOn, stored } = launchHandoff(tree.keys());
  const scos = r.jsCalls.filter((c) => c[0] === "addTestSCO").map((c) => ({ launch_line: c[1]!, ...handOn(c[1]!) }));
  const withheld = r.exception === null && r.scoCount > 0 && scoVerdict === null ? `${r.scoCount} SCO(s) found; the original prints no package verdict until their SCO tests have run` : null;
  const notableOf = (name: string, ls: readonly (readonly [number, string])[] | null) => {
    const all = lines(ls ?? []);
    const keep = all.filter((l) => NOTABLE.has(l.type));
    return { name, lines: keep, omitted: all.length - keep.length };
  };
  return {
    screen,
    verdict: withheld === null ? packageVerdictLine(screen) : null,
    withheld,
    scoCount: r.scoCount,
    abortedWith: r.exception,
    scos,
    logFiles: [...(r.log === null ? [] : [notableOf("CP_Log.htm", r.log)]), ...r.mdLogs.map((f) => notableOf(f.name, f.log))],
    tree,
    stored,
  };
}
