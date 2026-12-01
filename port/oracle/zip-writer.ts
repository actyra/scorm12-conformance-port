/**
 * A zip writer for the "pif" corpus. Its output depends only on its input: entries are STORED (or carry
 * bytes the case gives literally, e.g. a deflate stream committed as base64), with a fixed DOS timestamp
 * (2000-01-01 00:00:00), no extra fields and no data descriptors. So the corpus' bytes, and the case
 * hashes the golden data carries, do not change with the Node or zlib version.
 *
 * Each field of an entry can be forged, to probe what java.util.zip.ZipFile (Java 8) does with an archive
 * that is not what it claims: the central and local names, the method, the CRC and both sizes.
 */

/** One entry. Text is written as UTF-8. */
export interface ZipEntrySpec {
  /** the central directory name: text (UTF-8) or exact bytes */
  name: string | Uint8Array;
  /** the uncompressed content (default empty) */
  data?: string | Uint8Array;
  /** the bytes stored for the entry, when not `data` itself (a deflate stream, or garbage) */
  stored?: Uint8Array;
  /** compression method in both headers (default 0, STORED; 8 when `stored` is a deflate stream) */
  method?: number;
  /** general purpose flags in both headers (default 0; bit 11 says the name is UTF-8) */
  flags?: number;
  /** forged values, in both headers: CRC-32, compressed and uncompressed size */
  crc?: number;
  csize?: number;
  usize?: number;
  /** the local header's name, when it should differ from the central one */
  localName?: string | Uint8Array;
}

const enc = (s: string | Uint8Array): Uint8Array => (typeof s === "string" ? new TextEncoder().encode(s) : s);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const DOS_TIME = 0x0000; // 00:00:00
const DOS_DATE = ((2000 - 1980) << 9) | (1 << 5) | 1; // 2000-01-01

/** The archive: local headers and data in order, then the central directory, then the end record. */
export function writeZip(entries: readonly ZipEntrySpec[], comment = ""): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc(e.name);
    const local = enc(e.localName ?? e.name);
    const data = enc(e.data ?? "");
    const stored = e.stored ?? data;
    const method = e.method ?? (e.stored !== undefined ? 8 : 0);
    const crc = e.crc ?? crc32(data);
    const csize = e.csize ?? stored.length;
    const usize = e.usize ?? data.length;
    const flags = e.flags ?? 0;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true); // version needed
    lh.setUint16(6, flags, true);
    lh.setUint16(8, method, true);
    lh.setUint16(10, DOS_TIME, true);
    lh.setUint16(12, DOS_DATE, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, csize, true);
    lh.setUint32(22, usize, true);
    lh.setUint16(26, local.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), local, stored);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true); // version made by (MS-DOS)
    ch.setUint16(6, 20, true);
    ch.setUint16(8, flags, true);
    ch.setUint16(10, method, true);
    ch.setUint16(12, DOS_TIME, true);
    ch.setUint16(14, DOS_DATE, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, csize, true);
    ch.setUint32(24, usize, true);
    ch.setUint16(28, name.length, true);
    ch.setUint16(30, 0, true); // extra
    ch.setUint16(32, 0, true); // comment
    ch.setUint16(34, 0, true); // disk
    ch.setUint16(36, 0, true); // internal attributes
    ch.setUint32(38, 0, true); // external attributes
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + local.length + stored.length;
  }
  const cenSize = central.reduce((a, b) => a + b.length, 0);
  const com = enc(comment);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, cenSize, true);
  end.setUint32(16, offset, true);
  end.setUint16(20, com.length, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer), com];
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0;
  for (const b of all) {
    out.set(b, p);
    p += b.length;
  }
  return out;
}

/** A package (path -> text or bytes) as a zip of STORED entries, in the order given. */
export function zipOf(files: Record<string, string | Uint8Array>): Uint8Array {
  return writeZip(Object.entries(files).map(([name, data]) => ({ name, data })));
}

/**
 * The central directory names of an archive this module wrote (or any archive without zip64), as raw
 * bytes; null when there is no end record. Used to check where a case could make the original write.
 */
export function centralNames(zip: Uint8Array): Uint8Array[] | null {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = -1;
  for (let p = zip.length - 22; p >= Math.max(0, zip.length - 22 - 0xffff); p--) {
    if (v.getUint32(p, true) === 0x06054b50) {
      end = p;
      break;
    }
  }
  if (end < 0) return null;
  const n = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const out: Uint8Array[] = [];
  for (let i = 0; i < n && p + 46 <= zip.length; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const nl = v.getUint16(p + 28, true);
    const xl = v.getUint16(p + 30, true);
    const cl = v.getUint16(p + 32, true);
    out.push(zip.slice(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
  }
  return out;
}
