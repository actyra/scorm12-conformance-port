/**
 * The Content Package test as the built checker page runs it (site/web/cp.js, in real headless Chrome,
 * with Chrome's own DecompressionStream), replayed against the original's record of every case.
 *
 *   corpus   every "pif" case (oracle/cp-pif-corpus.ts), judged by the same rule as test/cp-pif.test.ts
 *            (oracle/cp-pif-compare.ts): 553 exact, 15 refused for their listed reasons, the 3 the
 *            original never finishes refused as such. Nothing else is allowed.
 *   twins    every plain case recompressed with deflate (oracle/zip-redeflate.ts): nearly every corpus
 *            entry is STORED, so this is what puts the browser's decompressor under the 2,471 entries.
 *            Each twin must get exactly its case's record: 532 exact, 13 refused, 3 never finish.
 *   trailing a zip whose entries' deflate streams are followed by extra bytes, which Java (and Node) ignore
 *            and Chrome rejects: the page must refuse it as a stream the browser cannot judge, never call
 *            it damaged and never report on it. And the same bytes after a folder entry's stream, which
 *            the original never reads: no refusal, and the same result as Node's.
 *
 * Only Chrome (or Edge) is run here. Firefox's and Safari's DecompressionStream are not checked.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/cp-corpus-e2e.ts
 *   Builds nothing: run scripts/build-web.ts first.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { launchChrome } from "../../mcp/verify/cdp.ts";
import { buildPifCorpus } from "../../oracle/cp-pif-corpus.ts";
import { BASE_FILES } from "../../oracle/cp-corpus.ts";
import { pinnedDirs, type CpCase, type CpGolden, type TreeRow } from "../../oracle/cp-oracle-run.ts";
import { REFUSED, TWIN_DECLINED, judge, type PifComparable } from "../../oracle/cp-pif-compare.ts";
import { redeflate } from "../../oracle/zip-redeflate.ts";
import { writeZip } from "../../oracle/zip-writer.ts";
import { runPifTest } from "../../src/cp/manifest-test.ts";
import { setJavaProfile } from "../../src/java/runtime.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const site = join(port, "site");
const PREFIX = "/scorm12-conformance-port/";
const TIME = "20000101000000";
const BROWSER_REFUSAL = "a deflate stream this browser's decompressor rejects";
/**
 * The refusals the page must give: the Node list, except the two damaged deflate streams. Chrome rejects
 * those too, but it also rejects streams Java reads (extra bytes after the end), so the page cannot call
 * them damaged; it refuses them as streams it cannot judge.
 */
const PAGE_REFUSED: Record<string, string> = { ...REFUSED, "px-deflate-truncated": BROWSER_REFUSAL, "px-deflate-garbage": BROWSER_REFUSAL };
if (!existsSync(join(site, "web", "cp.js"))) {
  console.error("site/ not built (or built without web/cp.js): run scripts/build-web.ts first");
  process.exit(2);
}

const failures: string[] = [];
function check(cond: boolean, msg: string): void {
  if (!cond) failures.push(msg);
  console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`);
}

// ------------------------------------------------------------------ static server for site/

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".ico": "image/x-icon" };
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  if (!path.startsWith(PREFIX)) { res.writeHead(404).end(); return; }
  let file = resolve(site, "." + path.slice(PREFIX.length - 1));
  if (file !== site && !file.startsWith(site + sep)) { res.writeHead(403).end(); return; }
  if (path.endsWith("/")) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const addr = server.address();
const base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}${PREFIX}`;

// ------------------------------------------------------------------ the page's run of one zip

type PageRun = { r: PifComparable; rows: TreeRow[] } | { refusal: string };

const b = await launchChrome();
await b.cdp("Page.navigate", { url: base + "modern/" });
await b.until<boolean>("document.readyState === 'complete' && !!window.scormChecker", "the checker page");
await b.js(`import(${JSON.stringify(base + "web/cp.js")}).then((m) => { window.__cp = m; return true; })`);

/** runs the page's module on a zip; the extraction comes back as [path, size, SHA-256] rows */
async function inPage(zip: Uint8Array, k: CpCase): Promise<PageRun> {
  const opts = { zipName: k.manifest, pifType: k.pifType, scoVerdict: k.scoVerdict ?? null, time: TIME, ...pinnedDirs(k.id) };
  return b.js<PageRun>(`(async () => {
    const zip = Uint8Array.from(atob(${JSON.stringify(Buffer.from(zip).toString("base64"))}), (c) => c.charCodeAt(0));
    const out = await window.__cp.runPifInBrowser(zip, ${JSON.stringify(opts)});
    if ("refusal" in out) return out;
    const { extracted, ...r } = out.r;
    const rows = [];
    for (const [p, bytes] of extracted) {
      if (bytes === null) { rows.push([p, -1, ""]); continue; }
      const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      rows.push([p, bytes.length, [...h].map((x) => x.toString(16).padStart(2, "0")).join("")]);
    }
    return { r, rows };
  })()`);
}

const golden: CpGolden[] = JSON.parse(readFileSync(join(port, "oracle", "cp-pif-golden.json"), "utf8"));
const byId = new Map(golden.map((g) => [g.id, g]));
const corpus: CpCase[] = await buildPifCorpus();
const zipOf = (k: CpCase): Uint8Array => new Uint8Array(Buffer.from(k.filesB64![k.manifest]!, "base64"));

async function replay(label: string, cases: { k: CpCase; zip: Uint8Array }[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = { exact: 0, refused: 0, refusedNeverFinishes: 0 };
  const wrong: string[] = [];
  const started = Date.now();
  for (const { k, zip } of cases) {
    const o = judge(k.id, byId.get(k.id)!, await inPage(zip, k), PAGE_REFUSED);
    if (o.kind === "wrong") wrong.push(o.why);
    else counts[o.kind] = (counts[o.kind] ?? 0) + 1;
  }
  console.log(`${label}: ${cases.length} zips in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  check(wrong.length === 0, `${label}: no case differs from the original's record${wrong.length ? `; ${wrong.length} do, first: ${wrong.slice(0, 3).join(" | ")}` : ""}`);
  return counts;
}

try {
  console.log(`Chrome: ${await b.js<string>("navigator.userAgent")}`);

  // ---------------------------------------------------------------- the corpus as recorded
  const c = await replay("corpus", corpus.map((k) => ({ k, zip: zipOf(k) })));
  check(JSON.stringify(c) === JSON.stringify({ exact: 553, refused: 15, refusedNeverFinishes: 3 }), `corpus: 553 exact, 15 refused, 3 never finish (${JSON.stringify(c)})`);

  // ---------------------------------------------------------------- the deflated twins
  const twins: { k: CpCase; zip: Uint8Array }[] = [];
  const declined: string[] = [];
  let entries = 0;
  for (const k of corpus) {
    const t = redeflate(zipOf(k));
    if (t === null) declined.push(k.id);
    else {
      twins.push({ k, zip: t.zip });
      entries += t.entries;
    }
  }
  check(JSON.stringify(declined) === JSON.stringify(TWIN_DECLINED) && entries === 2471, `twins: 548 built with 2,471 deflated entries; the 23 probes of odd layouts declined (${twins.length}, ${entries})`);
  const t = await replay("twins", twins);
  check(JSON.stringify(t) === JSON.stringify({ exact: 532, refused: 13, refusedNeverFinishes: 3 }), `twins: 532 exact, 13 refused, 3 never finish (${JSON.stringify(t)})`);

  // ---------------------------------------------------------------- bytes after a deflate stream
  setJavaProfile("8");
  const tail = new Uint8Array([1, 2, 3]);
  const withTail = (data: string): Uint8Array => {
    const d = deflateRawSync(Buffer.from(data, "utf8"));
    const out = new Uint8Array(d.length + tail.length);
    out.set(d);
    out.set(tail, d.length);
    return out;
  };
  const files = Object.entries(BASE_FILES);
  const probe = (k: CpCase): CpCase => ({ ...k, id: "trailing-probe", manifest: "course.zip", pifType: "aggregation", scoVerdict: undefined });
  const kProbe = probe(corpus[0]!);
  const inNode = (zip: Uint8Array) => runPifTest({ zip, zipName: "course.zip", inflate: (raw) => new Uint8Array(inflateRawSync(raw)), pifType: "aggregation", time: TIME, ...pinnedDirs("trailing-probe") });

  const everyEntry = writeZip(files.map(([name, data]) => ({ name, data, stored: withTail(data) })));
  const nodeRun = inNode(everyEntry);
  check(nodeRun.extracted.filter(([, x]) => x !== null).length === files.length, `trailing bytes: Node (like Java) reads every entry and ignores the extra bytes (${nodeRun.extracted.length} extracted)`);
  const pageRun = await inPage(everyEntry, kProbe);
  const refusal = "refusal" in pageRun ? pageRun.refusal : null;
  check(refusal !== null && refusal.startsWith(BROWSER_REFUSAL) && !/damaged or cut-off/.test(refusal),
    `trailing bytes: the page refuses, saying the browser cannot judge the stream (${refusal ?? "it reported on the zip"})`);

  const folderOnly = writeZip([{ name: "extra/", data: "", stored: withTail("") }, ...files.map(([name, data]) => ({ name, data }))]);
  const nodeFolder = inNode(folderOnly);
  const pageFolder = await inPage(folderOnly, kProbe);
  const sameAsNode = "r" in pageFolder && JSON.stringify(pageFolder.r.applet) === JSON.stringify(nodeFolder.applet) && JSON.stringify(pageFolder.r.log) === JSON.stringify(nodeFolder.log) && pageFolder.rows.length === nodeFolder.extracted.length;
  check(sameAsNode, `trailing bytes after a folder entry's stream, which the original never reads: no refusal, and the page's result equals Node's${"refusal" in pageFolder ? ` (refused: ${pageFolder.refusal})` : ""}`);

  // ---------------------------------------------------------------- nothing left the test server
  const foreign = b.requests.filter((u) => !u.startsWith(base) && !u.startsWith("data:") && !u.startsWith("blob:") && u !== "about:blank");
  check(foreign.length === 0, `every request went to the test server (${foreign.length} did not${foreign.length ? `: ${foreign.slice(0, 3).join(", ")}` : ""})`);
} finally {
  await b.close();
  server.close();
}

console.log(failures.length ? `\n${failures.length} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures.length ? 1 : 0);
