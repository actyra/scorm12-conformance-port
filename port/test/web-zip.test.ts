/**
 * The in-browser checker's zip reader and path helpers (web/zip.ts, web/course.ts), run in Node,
 * which has the same DecompressionStream, Blob and Response as browsers. Zips are written byte by
 * byte here so each awkward case is present on purpose.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, crc32 } from "node:zlib";
import { readZip, ZipError } from "../web/zip.ts";
import { canonicalPath, encodePath, locateManifest, splitHref, normalizeInside, contentType } from "../web/course.ts";

interface Entry { name: string; data?: string | Uint8Array; deflate?: boolean; descriptor?: boolean; utf8Flag?: boolean; encrypted?: boolean; method?: number }

function makeZip(entries: Entry[], opts: { zip64Count?: boolean; badSize?: string } = {}): ArrayBuffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const raw = Buffer.from(typeof e.data === "string" ? e.data : e.data ?? new Uint8Array());
    const body = e.deflate ? deflateRawSync(raw) : raw;
    const method = e.method ?? (e.deflate ? 8 : 0);
    const name = Buffer.from(e.name, "utf8");
    let flags = 0;
    if (e.descriptor) flags |= 0x8;
    if (e.utf8Flag) flags |= 0x800;
    if (e.encrypted) flags |= 0x1;
    const crc = crc32(raw) >>> 0;
    const usize = opts.badSize === e.name ? raw.length + 1 : raw.length;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(flags, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(e.descriptor ? 0 : crc, 14);
    lh.writeUInt32LE(e.descriptor ? 0 : body.length, 18);
    lh.writeUInt32LE(e.descriptor ? 0 : usize, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    const dd = e.descriptor ? Buffer.alloc(16) : Buffer.alloc(0);
    if (e.descriptor) { dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(body.length, 8); dd.writeUInt32LE(usize, 12); }
    const local = Buffer.concat([lh, name, body, dd]);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(usize, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([ch, name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(opts.zip64Count ? 0xffff : entries.length, 8);
  eocd.writeUInt16LE(opts.zip64Count ? 0xffff : entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, cd, eocd]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}

const text = (b: Uint8Array | undefined) => new TextDecoder().decode(b);

test("reads stored and deflated entries; folders are not listed", async () => {
  const z = await readZip(makeZip([
    { name: "imsmanifest.xml", data: "<manifest/>" },
    { name: "lesson/" },
    { name: "lesson/index.html", data: "<p>hello hello hello hello</p>", deflate: true },
  ]));
  assert.deepEqual([...z.files.keys()], ["imsmanifest.xml", "lesson/index.html"]);
  assert.equal(text(z.files.get("lesson/index.html")), "<p>hello hello hello hello</p>");
});

test("data descriptors: sizes come from the central directory, not the zeroed local header", async () => {
  const z = await readZip(makeZip([{ name: "a.js", data: "var x = 1; var y = 2; var z = 3;", deflate: true, descriptor: true }]));
  assert.equal(text(z.files.get("a.js")), "var x = 1; var y = 2; var z = 3;");
});

test("UTF-8 names with and without the UTF-8 flag", async () => {
  const z = await readZip(makeZip([
    { name: "médias/vidéo 1.mp4", data: "v", utf8Flag: true },
    { name: "pièce.html", data: "p" },
  ]));
  assert.ok(z.files.has("médias/vidéo 1.mp4"));
  assert.ok(z.files.has("pièce.html"));
});

test("__MACOSX entries are skipped and reported; ./ and backslashes are normalized", async () => {
  const z = await readZip(makeZip([
    { name: "__MACOSX/._index.html", data: "junk" },
    { name: "./index.html", data: "i" },
    { name: "img\\logo.png", data: "l" },
  ]));
  assert.deepEqual([...z.files.keys()].sort(), ["img/logo.png", "index.html"]);
  assert.deepEqual(z.skipped, ["__MACOSX/._index.html"]);
});

test("refuses entries that climb out of the package, absolute paths, encryption, ZIP64, odd methods, bad sizes", async () => {
  const cases: [ArrayBuffer, RegExp][] = [
    [makeZip([{ name: "../evil.html", data: "x" }]), /outside the package/],
    [makeZip([{ name: "a/../../evil.html", data: "x" }]), /outside the package/],
    [makeZip([{ name: "/etc/passwd", data: "x" }]), /absolute path/],
    [makeZip([{ name: "C:/x.html", data: "x" }]), /absolute path/],
    [makeZip([{ name: "a.html", data: "x", encrypted: true }]), /password-protected/],
    [makeZip([{ name: "a.html", data: "x" }], { zip64Count: true }), /ZIP64/],
    [makeZip([{ name: "a.html", data: "x", method: 12 }]), /compression method 12/],
    [makeZip([{ name: "a.html", data: "abc", deflate: true }], { badSize: "a.html" }), /wrong size/],
  ];
  for (const [zip, msg] of cases) await assert.rejects(readZip(zip), (e: unknown) => e instanceof ZipError && msg.test(e.message));
});

test("not a zip, and too small, give plain messages", async () => {
  await assert.rejects(readZip(new TextEncoder().encode("this is a text file, not a zip file at all").buffer as ArrayBuffer), /not a zip file/);
  await assert.rejects(readZip(new ArrayBuffer(5)), /too small/);
});

test("size limits are enforced", async () => {
  const zip = makeZip([{ name: "a.bin", data: "x".repeat(100) }, { name: "b.bin", data: "y".repeat(100) }]);
  await assert.rejects(readZip(zip, { entries: 1, totalBytes: 1e9 }), /2 entries/);
  await assert.rejects(readZip(zip, { entries: 10, totalBytes: 150 }), /unpacks to more than/);
});

test("locateManifest: top level, wrong case, nested folder (shallowest wins), none", () => {
  assert.deepEqual(locateManifest(["imsmanifest.xml", "x/imsmanifest.xml"]), { root: "", path: "imsmanifest.xml", problem: null });
  const cased = locateManifest(["IMSManifest.xml"]);
  assert.equal(cased.path, "IMSManifest.xml");
  assert.match(cased.problem ?? "", /must be exactly "imsmanifest.xml"/);
  const nested = locateManifest(["course/deep/imsmanifest.xml", "course/imsmanifest.xml", "course/index.html"]);
  assert.equal(nested.root, "course/");
  assert.equal(nested.path, "course/imsmanifest.xml");
  assert.match(nested.problem ?? "", /inside the folder "course\/"/);
  const none = locateManifest(["index.html"]);
  assert.equal(none.path, null);
  assert.match(none.problem ?? "", /no imsmanifest.xml/);
});

test("stored keys and request lookups agree for awkward file names", () => {
  // encodePath is applied to the raw zip name when storing; canonicalPath to whatever the browser requests.
  const names = ["a b.html", "vidéo/é.mp4", "100%.html", "x[1].js", "it's (final)!.css", "#hash.html", "q?.html", "plus+sign.png"];
  for (const n of names) {
    const stored = encodePath(n);
    const asBrowserSends = n.split("/").map((s) => encodeURI(s).replace(/#/g, "%23").replace(/\?/g, "%3F")).join("/");
    assert.equal(canonicalPath(asBrowserSends), stored, n);
    assert.equal(canonicalPath(stored), stored, `${n} (already canonical)`);
  }
});

test("splitHref, normalizeInside, contentType", () => {
  assert.deepEqual(splitHref("index.html?lang=en#top"), { file: "index.html", suffix: "?lang=en#top" });
  assert.deepEqual(splitHref("scormdriver/indexAPI.html"), { file: "scormdriver/indexAPI.html", suffix: "" });
  assert.equal(normalizeInside("a/./b/../c.html"), "a/c.html");
  assert.equal(normalizeInside("../x"), null);
  assert.equal(contentType("lesson/Index.HTML"), "text/html");
  assert.equal(contentType("player.js"), "text/javascript");
  assert.equal(contentType("data/story.json"), "application/json");
  assert.equal(contentType("noext"), "application/octet-stream");
  assert.equal(contentType("dir.v2/noext"), "application/octet-stream");
});
