/**
 * Deterministic corpus for the Content Package test's "pif" option, run through the ORIGINAL
 * ContentPackageDriver by oracle/cp-oracle-run.ts (always in the pinned folder) and replayed against the
 * port.
 *
 * "pif" takes a zip: ContentPackageHandler extracts every entry with java.util.zip.ZipFile into
 * <tsPath>PackageImport\, and the rest is the "media" test on <tsPath>PackageImport\imsmanifest.xml, with
 * meta-data locations taken relative to that folder. Each case is one file, course.zip, written by
 * oracle/zip-writer.ts (STORED entries, fixed timestamps, literal bytes where a case needs a deflate
 * stream), so its bytes do not depend on the Node version.
 *
 * Three parts:
 *   - "px-" probes of the extraction: archives that are not zips or are damaged, names Java cannot
 *     decode, unsupported methods, forged sizes and CRCs, duplicate names, names Windows treats specially
 *     ("..", case, a trailing dot, a colon, backslashes), a file where a folder is needed and the reverse
 *   - "pm-" the "media" corpus' written cases (mx-), zipped: meta-data at every level and the SCO list,
 *     through PackageImport\
 *   - "p-" every case of the "manifest" corpus, zipped as it stands, with the SCO test passed
 * No entry may make the original write outside its case's folder (cp-oracle-run.ts checks every name
 * before jjs starts).
 *
 * Usage (npm run oracle:cp-pif writes oracle/cp-pif-golden.json; needs Windows and a Java 8 jjs):
 *   node --experimental-strip-types --no-warnings oracle/cp-pif-corpus.ts --golden <golden-out.json> [--only <id prefix>]
 *   node --experimental-strip-types --no-warnings oracle/cp-pif-corpus.ts --corpus <corpus-out.json>
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BASE_FILES, BASE_MANIFEST, buildCorpus } from "./cp-corpus.ts";
import { buildMediaCorpus } from "./cp-media-corpus.ts";
import type { CpCase } from "./cp-oracle-run.ts";
import { writeZip, zipOf, type ZipEntrySpec } from "./zip-writer.ts";

const ZIP = "course.zip";
const b64 = (b: Uint8Array): string => Buffer.from(b).toString("base64");
const bytes = (...parts: (string | number[])[]): Uint8Array =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...new TextEncoder().encode(p)] : p)));

/** "<html><body>SCO 1</body></html>\n" as a raw deflate stream (zlib level 9), kept as a literal */
const SCO1_DEFLATED = new Uint8Array(Buffer.from("s8koyc2xs0nKT6m0C3b2VzC00QezbfTBElwA", "base64"));

const cases: CpCase[] = [];
const ids = new Set<string>();
function push(k: CpCase): void {
  if (ids.has(k.id)) throw new Error(`duplicate case id ${k.id}`);
  ids.add(k.id);
  cases.push(k);
}

function zipCase(id: string, zip: Uint8Array, extra: Partial<CpCase> = {}): void {
  push({ id, manifest: ZIP, testType: "pif", pifType: "aggregation", files: {}, filesB64: { [ZIP]: b64(zip) }, scoVerdict: true, ...extra });
}

/** the base package's entries, manifest first, as zip entries */
function baseEntries(): ZipEntrySpec[] {
  return [{ name: "imsmanifest.xml", data: BASE_MANIFEST }, ...Object.entries(BASE_FILES).map(([name, data]) => ({ name, data }))];
}

/** the base entries with `entry` put just before the entry named `before` (or at the end) */
function withEntry(entry: ZipEntrySpec, before?: string): ZipEntrySpec[] {
  const list = baseEntries();
  const at = before === undefined ? list.length : list.findIndex((e) => e.name === before);
  if (at < 0) throw new Error(`no entry ${before}`);
  list.splice(at, 0, entry);
  return list;
}

/** the base entries with the one named `name` replaced */
function replacing(name: string, entry: ZipEntrySpec): ZipEntrySpec[] {
  const list = baseEntries();
  const at = list.findIndex((e) => e.name === name);
  if (at < 0) throw new Error(`no entry ${name}`);
  list[at] = entry;
  return list;
}

function probes(): void {
  const base = writeZip(baseEntries());
  zipCase("px-base", base);
  zipCase("px-base-resource", base, { pifType: "resource" });
  // not a zip, or no end record
  zipCase("px-not-a-zip", bytes("this is not a zip file\n"));
  zipCase("px-empty-file", new Uint8Array(0));
  zipCase("px-no-end-record", base.slice(0, base.length - 22));
  zipCase("px-no-entries", writeZip([]));
  zipCase("px-junk-before", new Uint8Array([...bytes("MZ self-extractor stub\n"), ...base]));
  zipCase("px-comment", writeZip(baseEntries(), "a zip comment"));
  // where the end record is not flush with the end of the file: padding after it, a comment length that
  // says more or less than is there, a stray end record after the real one, and padding with data before
  // the archive (the central directory is then not where the end record's sizes alone put it)
  const commented = writeZip(baseEntries(), "hello world");
  const commentLength = (zip: Uint8Array, n: number): Uint8Array => {
    const z = zip.slice();
    new DataView(z.buffer).setUint16(z.length - 11 - 2, n, true);
    return z;
  };
  const strayEnd = bytes("PK", [5, 6], new Array<number>(18).fill(0));
  zipCase("px-end-padded", new Uint8Array([...base, ...new Array<number>(16).fill(0)]));
  zipCase("px-end-comment-longer", commentLength(commented, 16));
  zipCase("px-end-comment-shorter", commentLength(commented, 6));
  zipCase("px-end-stray-record", new Uint8Array([...base, ...strayEnd]));
  zipCase("px-end-stray-record-padded", new Uint8Array([...base, ...strayEnd, ...new Array<number>(8).fill(0)]));
  zipCase("px-end-padded-junk-before", new Uint8Array([...bytes("MZ self-extractor stub\n"), ...base, ...new Array<number>(16).fill(0)]));
  // names
  zipCase("px-name-cp437", writeZip(withEntry({ name: bytes("caf", [0x82], ".htm"), data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-utf8-no-flag", writeZip(withEntry({ name: "café.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-utf8-flag", writeZip(withEntry({ name: "café.htm", data: "<html></html>\n", flags: 0x800 }, "sco2.htm")));
  // UTF-8 as Java's decoder reads it: an overlong "/" (a lenient decoder would make it a separator), an
  // encoded surrogate, a truncated sequence, and a 4-byte character
  zipCase("px-name-overlong-slash", writeZip(withEntry({ name: bytes("shared", [0xc0, 0xaf], "x.htm"), data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-surrogate", writeZip(withEntry({ name: bytes("a", [0xed, 0xa0, 0x80], ".htm"), data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-truncated-utf8", writeZip(withEntry({ name: bytes("a", [0xe2, 0x82], ".htm"), data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-4-byte", writeZip(withEntry({ name: "a\u{1F600}.htm", data: "<html></html>\n" }, "sco2.htm")));
  // names Windows will not create, and an empty name
  zipCase("px-name-question-mark", writeZip(withEntry({ name: "a?b.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-less-than", writeZip(withEntry({ name: "a<b.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-tab", writeZip(withEntry({ name: "a\tb.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-empty", writeZip(withEntry({ name: "", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-only-slash", writeZip(withEntry({ name: "/", data: "" }, "sco2.htm")));
  // a folder segment ending in a dot or a space (mkdirs and FileOutputStream each normalize the path)
  zipCase("px-name-folder-dot", writeZip(withEntry({ name: "d./x.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-folder-space", writeZip(withEntry({ name: "d /x.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-name-folder-dot-then-same", writeZip(withEntry({ name: "d./x.htm", data: "<html></html>\n" }, "sco2.htm").concat([{ name: "d/y.htm", data: "<html></html>\n" }])));
  // a path past Windows' old 260-character limit
  zipCase("px-name-long-path", writeZip(withEntry({ name: "d".repeat(120) + "/" + "e".repeat(120) + "/x.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-upper-manifest", writeZip(replacing("imsmanifest.xml", { name: "IMSMANIFEST.XML", data: BASE_MANIFEST })));
  zipCase("px-manifest-in-folder", writeZip(baseEntries().map((e) => ({ ...e, name: "course/" + String(e.name) }))));
  zipCase("px-no-manifest", writeZip(baseEntries().slice(1)));
  zipCase("px-backslash-name", writeZip(replacing("shared/api.js", { name: "shared\\api.js", data: "// shared\n" })));
  zipCase("px-leading-slash", writeZip(replacing("sco2.htm", { name: "/sco2.htm", data: "<html><body>SCO 2</body></html>\n" })));
  zipCase("px-trailing-dot", writeZip(replacing("sco2.htm", { name: "sco2.htm.", data: "<html><body>SCO 2</body></html>\n" })));
  zipCase("px-trailing-space", writeZip(replacing("sco2.htm", { name: "sco2.htm ", data: "<html><body>SCO 2</body></html>\n" })));
  zipCase("px-dotdot-inside", writeZip(replacing("sco2.htm", { name: "shared/../sco2.htm", data: "<html><body>SCO 2</body></html>\n" })));
  zipCase("px-dotdot-out-one", writeZip(withEntry({ name: "../outside.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-dotdot-out-two", writeZip(withEntry({ name: "../../outside.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-colon-name", writeZip(withEntry({ name: "a:b.htm", data: "<html></html>\n" }, "sco2.htm")));
  zipCase("px-dir-entries", writeZip([{ name: "shared/" }, { name: "empty/" }, ...baseEntries()]));
  // a file where a folder is needed, and a folder where a file is
  zipCase("px-file-then-folder", writeZip(withEntry({ name: "shared", data: "a file named shared\n" }, "sco1.htm")));
  zipCase("px-folder-then-file", writeZip(withEntry({ name: "sco1.htm/inner.htm", data: "<html></html>\n" }, "sco1.htm")));
  // the same name twice, and twice in different case
  zipCase("px-duplicate-name", writeZip(withEntry({ name: "sco1.htm", data: "<html><body>the second sco1</body></html>\n" })));
  zipCase("px-duplicate-name-case", writeZip(withEntry({ name: "SCO1.HTM", data: "<html><body>the second, upper case</body></html>\n" })));
  // a folder named again in another case: the file goes into the folder that is there, under its first name
  zipCase("px-folder-case-differs", writeZip(withEntry({ name: "SHARED/extra.htm", data: "<html></html>\n" })));
  zipCase("px-folder-case-differs-first", writeZip(withEntry({ name: "SHARED/extra.htm", data: "<html></html>\n" }, "imsmanifest.xml")));
  // case beyond ASCII, where NTFS's upcase table and JavaScript's case mappings may part ways: the second
  // name of each pair has other bytes, so the listing shows whether Windows took the two for one file
  const pair = (a: string, b: string): ZipEntrySpec[] =>
    baseEntries().concat([{ name: a, data: "<html>first</html>\n" }, { name: b, data: "<html>second, other case</html>\n" }]);
  zipCase("px-fold-latin1", writeZip(pair("café.htm", "CAFÉ.HTM")));
  // every Latin-1 letter with a capital in Latin-1 (U+00E0-U+00FE but the division sign), lower case first
  const latin1 = [...Array(31).keys()].map((i) => 0xe0 + i).filter((c) => c !== 0xf7);
  zipCase("px-fold-latin1-all", writeZip(baseEntries().concat(latin1.flatMap((c) => [
    { name: `l${c.toString(16)}-${String.fromCharCode(c)}.htm`, data: "<html>first</html>\n" },
    { name: `l${c.toString(16)}-${String.fromCharCode(c - 0x20)}.htm`, data: "<html>second, other case</html>\n" },
  ]))));
  zipCase("px-fold-final-sigma", writeZip(pair("aσ.htm", "aς.htm")));
  zipCase("px-fold-kelvin", writeZip(pair("k.htm", "K.htm")));
  zipCase("px-fold-ohm", writeZip(pair("ω.htm", "Ω.htm")));
  zipCase("px-fold-dotted-capital-i", writeZip(pair("i.htm", "İ.htm")));
  zipCase("px-fold-dotless-i", writeZip(pair("i.htm", "ı.htm")));
  zipCase("px-fold-sharp-s", writeZip(pair("ß.htm", "SS.htm")));
  zipCase("px-fold-long-s", writeZip(pair("s.htm", "ſ.htm")));
  zipCase("px-fold-georgian", writeZip(pair("ა.htm", "Ა.htm")));
  zipCase("px-fold-cherokee", writeZip(pair("Ꭰ.htm", "ꭰ.htm")));
  zipCase("px-fold-deseret", writeZip(pair("\u{10400}.htm", "\u{10428}.htm")));
  // no two entries collide, but the manifest's sco1.htm is looked for where the zip has "ſco1.htm" (long
  // s): the lookup the manifest test makes, not the extraction, turns on the fold
  zipCase("px-fold-href-long-s", writeZip(replacing("sco1.htm", { name: "ſco1.htm", data: BASE_FILES["sco1.htm"]! })));
  // methods
  zipCase("px-deflate", writeZip(replacing("sco1.htm", { name: "sco1.htm", data: "<html><body>SCO 1</body></html>\n", stored: SCO1_DEFLATED })));
  zipCase("px-method-99", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", method: 99 })));
  zipCase("px-method-99-in-folder", writeZip(withEntry({ name: "deep/er/x.htm", data: "<html></html>\n", method: 99 }, "sco2.htm")));
  zipCase("px-deflate-truncated", writeZip(replacing("sco1.htm", { name: "sco1.htm", data: "<html><body>SCO 1</body></html>\n", stored: SCO1_DEFLATED.slice(0, 10) })));
  zipCase("px-deflate-garbage", writeZip(replacing("sco1.htm", { name: "sco1.htm", data: "<html><body>SCO 1</body></html>\n", stored: bytes([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]) })));
  zipCase("px-encrypted-flag", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", flags: 0x1 })));
  // forged header fields
  zipCase("px-wrong-crc", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", crc: 0x12345678 })));
  zipCase("px-usize-larger", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", usize: 100 })));
  zipCase("px-usize-smaller", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", usize: 5 })));
  zipCase("px-csize-smaller", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", csize: 5 })));
  zipCase("px-csize-larger", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", csize: 40 })));
  zipCase("px-local-name-differs", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", localName: "other-name.htm" })));
  zipCase("px-local-name-longer", writeZip(replacing("sco2.htm", { name: "sco2.htm", data: "<html><body>SCO 2</body></html>\n", localName: "a-much-longer-local-name.htm" })));
  // the SCO test failed
  zipCase("px-base-sco-failed", base, { scoVerdict: false });
}

async function build(): Promise<CpCase[]> {
  if (cases.length > 0) return cases;
  probes();
  for (const k of await buildMediaCorpus()) {
    if (!k.id.startsWith("mx-")) continue;
    zipCase("pm-" + k.id.slice(3), zipOf({ ...k.files, ...Object.fromEntries(Object.entries(k.filesB64 ?? {}).map(([p, b]) => [p, new Uint8Array(Buffer.from(b, "base64"))])) }), { pifType: k.pifType, scoVerdict: k.scoVerdict });
  }
  for (const k of await buildCorpus()) {
    const files: Record<string, string | Uint8Array> = { ...k.files };
    for (const [p, b] of Object.entries(k.filesB64 ?? {})) files[p] = new Uint8Array(Buffer.from(b, "base64"));
    zipCase("p-" + k.id, zipOf(files), { pifType: k.pifType });
  }
  return cases;
}

export { build as buildPifCorpus };

if (process.argv[1] && fileURLToPath(import.meta.url) === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const [flag, out] = args;
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
  const selected = async (): Promise<CpCase[]> => (await build()).filter((k) => only === undefined || k.id.startsWith(only));
  if (flag === "--golden" && out) {
    const { runOracle, GOLDEN_WORK, PINNED_WORK } = await import("./cp-oracle-run.ts");
    const { resolve } = await import("node:path");
    const committed = resolve(fileURLToPath(new URL("./cp-pif-golden.json", import.meta.url)));
    if (resolve(out) === committed && (PINNED_WORK !== GOLDEN_WORK || only !== undefined)) {
      console.error(`cp-pif-corpus: ${committed} is the whole corpus recorded at ${GOLDEN_WORK}; write a trial run elsewhere.`);
      process.exit(2);
    }
    runOracle(await selected(), out, false, true);
  } else if (flag === "--corpus" && out) {
    const all = await selected();
    writeFileSync(out, JSON.stringify(all), "utf8");
    console.log(`cp-pif-corpus: ${all.length} cases`);
  } else {
    console.error("usage: cp-pif-corpus.ts --golden <golden-out.json> [--only <id prefix>] | --corpus <corpus-out.json>");
    process.exit(2);
  }
}
