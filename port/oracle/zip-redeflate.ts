/**
 * A deflated twin of a STORED zip: the same entries, names, flags, extra fields, comments and order, with
 * each entry's bytes compressed (raw DEFLATE, method 8) instead of stored.
 *
 * Why: nearly every case of the Content Package corpora is STORED (oracle/zip-writer.ts), so replaying them
 * says little about the inflate path. Java's ZipFile inflates a well-formed deflated entry to the same bytes
 * the STORED one holds, and nothing else the original reads (names, order, sizes) changes, so a twin must
 * give exactly the original's recorded result for its case. That checks an inflater (Node's zlib, a
 * browser's DecompressionStream) on hundreds of cases the oracle never saw deflated.
 *
 * Only a plain archive is twinned: every byte accounted for (local headers from offset 0, each followed
 * by its data, then the central directory, then the end record with its comment), every entry STORED with
 * true sizes and CRC, no data descriptor, no encryption, no ZIP64, and the local header agreeing with the
 * central one. Anything else (the probes of forged sizes, stray records, odd layouts) gives null: its
 * meaning could change when rebuilt, so it is not twinned.
 */
import { deflateRawSync } from "node:zlib";
import { crc32 } from "./zip-writer.ts";

const LOC = 0x04034b50;
const CEN = 0x02014b50;
const END = 0x06054b50;

const equal = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** the twin and how many entries it holds, or null when the archive is not plain */
export function redeflate(zip: Uint8Array): { zip: Uint8Array; entries: number } | null {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const u16 = (p: number): number => v.getUint16(p, true);
  const u32 = (p: number): number => v.getUint32(p, true);
  // the end record: exactly at the end, after its own comment
  let end = -1;
  for (let p = zip.length - 22; p >= 0 && p >= zip.length - 22 - 0xffff; p--) {
    if (u32(p) === END && p + 22 + u16(p + 20) === zip.length) { end = p; break; }
  }
  if (end < 0) return null;
  const count = u16(end + 10);
  if (u16(end + 4) !== 0 || u16(end + 6) !== 0 || u16(end + 8) !== count) return null;
  const cenSize = u32(end + 12);
  const cenOff = u32(end + 16);
  if (cenOff + cenSize !== end) return null;

  interface Entry { cen: Uint8Array; local: Uint8Array; data: Uint8Array }
  const entries: Entry[] = [];
  let c = cenOff;
  let next = 0;
  for (let i = 0; i < count; i++) {
    if (c + 46 > end || u32(c) !== CEN) return null;
    const flags = u16(c + 8);
    const method = u16(c + 10);
    const crc = u32(c + 16);
    const csize = u32(c + 20);
    const usize = u32(c + 24);
    const nlen = u16(c + 28);
    const xlen = u16(c + 30);
    const klen = u16(c + 32);
    const disk = u16(c + 34);
    const loc = u32(c + 42);
    const cenLen = 46 + nlen + xlen + klen;
    if (c + cenLen > end) return null;
    if (method !== 0 || (flags & 0x0009) !== 0 || csize !== usize || csize === 0xffffffff || disk !== 0 || loc !== next) return null;
    // the local header agrees with the central one, and the data follows it
    if (loc + 30 > cenOff || u32(loc) !== LOC) return null;
    const lnlen = u16(loc + 26);
    const lxlen = u16(loc + 28);
    if (u16(loc + 6) !== flags || u16(loc + 8) !== method || u32(loc + 14) !== crc || u32(loc + 18) !== csize || u32(loc + 22) !== usize) return null;
    const dataAt = loc + 30 + lnlen + lxlen;
    if (dataAt + csize > cenOff) return null;
    if (!equal(zip.subarray(loc + 30, loc + 30 + lnlen), zip.subarray(c + 46, c + 46 + nlen))) return null;
    const data = zip.subarray(dataAt, dataAt + csize);
    if (crc32(data) !== crc) return null;
    entries.push({ cen: zip.subarray(c, c + cenLen), local: zip.subarray(loc, dataAt), data });
    next = dataAt + csize;
    c += cenLen;
  }
  if (c !== end || next !== cenOff) return null;

  // rebuild: method 8 and the compressed size in both headers, new offsets; everything else as it was
  const parts: Uint8Array[] = [];
  const cens: Uint8Array[] = [];
  let off = 0;
  for (const e of entries) {
    const packed = new Uint8Array(deflateRawSync(e.data, { level: 9 }));
    const local = e.local.slice();
    const lv = new DataView(local.buffer);
    lv.setUint16(8, 8, true);
    lv.setUint32(18, packed.length, true);
    const cen = e.cen.slice();
    const cv = new DataView(cen.buffer);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, packed.length, true);
    cv.setUint32(42, off, true);
    parts.push(local, packed);
    cens.push(cen);
    off += local.length + packed.length;
  }
  const tail = zip.slice(end);
  const tv = new DataView(tail.buffer);
  const newCenSize = cens.reduce((n, x) => n + x.length, 0);
  tv.setUint32(12, newCenSize, true);
  tv.setUint32(16, off, true);
  const out = new Uint8Array(off + newCenSize + tail.length);
  let p = 0;
  for (const x of [...parts, ...cens, tail]) {
    out.set(x, p);
    p += x.length;
  }
  return { zip: out, entries: entries.length };
}
