/**
 * Reads a .zip in the browser (or Node 18+), using DecompressionStream for deflate.
 *
 * Entries come from the central directory, never from local headers alone: archives written with
 * data descriptors (bit 3) leave the sizes in the local header at zero. Stored and deflate only;
 * ZIP64, encrypted entries and paths that climb out of the package are refused with a plain message.
 */
import { normalizeInside } from "./course.ts";

export class ZipError extends Error {}

export const ZIP_LIMITS = { entries: 20000, totalBytes: 512 * 1024 * 1024 };

export interface ZipContents {
  /** File path (forward slashes, no leading "./") to its bytes. Folders are not listed. */
  files: Map<string, Uint8Array>;
  /** Entries left out on purpose (macOS resource forks). */
  skipped: string[];
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Names without the UTF-8 flag: ASCII is decoded exactly; anything else is read as UTF-8, because
 * most current tools write UTF-8 without setting the flag (true code page 437 names are rare).
 */
function decodeName(bytes: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder("utf-8").decode(bytes);
  let ascii = true;
  for (const b of bytes) if (b > 0x7e) { ascii = false; break; }
  return ascii ? String.fromCharCode(...bytes) : new TextDecoder("utf-8").decode(bytes);
}

interface CentralEntry { name: string; method: number; flags: number; csize: number; usize: number; local: number }

export async function readZip(buffer: ArrayBuffer, limits = ZIP_LIMITS): Promise<ZipContents> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) throw new ZipError("This file is too small to be a zip file.");

  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError("This is not a zip file. Choose the course's .zip package (the file you would upload to an LMS).");
  const count = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    throw new ZipError("This zip uses the ZIP64 format, which this checker cannot read. Most LMSs cannot either; re-zip it with a standard zip tool.");
  }
  if (count > limits.entries) throw new ZipError(`This zip has ${count} entries; the checker's limit is ${limits.entries}.`);

  const entries: CentralEntry[] = [];
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw new ZipError("The zip's table of contents is damaged.");
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nlen = view.getUint16(p + 28, true);
    const xlen = view.getUint16(p + 30, true);
    const clen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = decodeName(bytes.subarray(p + 46, p + 46 + nlen), (flags & 0x800) !== 0).replace(/\\/g, "/");
    p += 46 + nlen + xlen + clen;
    if (csize === 0xffffffff || usize === 0xffffffff || local === 0xffffffff) {
      throw new ZipError("This zip uses the ZIP64 format, which this checker cannot read. Most LMSs cannot either; re-zip it with a standard zip tool.");
    }
    entries.push({ name, method, flags, csize, usize, local });
  }

  const files = new Map<string, Uint8Array>();
  const skipped: string[] = [];
  let total = 0;
  for (const e of entries) {
    if (e.name.endsWith("/")) continue;
    if (e.name.startsWith("__MACOSX/")) { skipped.push(e.name); continue; }
    if (/^[a-zA-Z]:/.test(e.name) || e.name.startsWith("/")) throw new ZipError(`The zip entry "${e.name}" has an absolute path. Refused.`);
    const path = normalizeInside(e.name);
    if (path === null) throw new ZipError(`The zip entry "${e.name}" points outside the package. Refused.`);
    if (path === "") continue;
    if (e.flags & 0x1) throw new ZipError(`The zip entry "${e.name}" is password-protected. An LMS cannot open it either.`);
    if (e.local + 30 > bytes.length || view.getUint32(e.local, true) !== 0x04034b50) throw new ZipError(`The zip entry "${e.name}" is damaged.`);
    const start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
    if (start + e.csize > bytes.length) throw new ZipError(`The zip entry "${e.name}" is cut off; the zip file is incomplete.`);
    const raw = bytes.subarray(start, start + e.csize);
    let data: Uint8Array;
    if (e.method === 0) data = raw.slice();
    else if (e.method === 8) {
      // the browser's decompressor also rejects a sound stream followed by extra bytes, which Java and most
      // zip readers ignore, so the zip is not called damaged
      try { data = await inflateRaw(raw); } catch {
        throw new ZipError(`This browser could not decompress the zip entry "${e.name}". The entry may be damaged, or have extra bytes after its data, which this browser rejects and many zip readers ignore.`);
      }
    } else throw new ZipError(`The zip entry "${e.name}" uses compression method ${e.method}. Only the standard methods (stored, deflate) are supported, as in most LMSs.`);
    if (data.length !== e.usize) throw new ZipError(`The zip entry "${e.name}" has the wrong size after decompression; the zip is damaged.`);
    total += data.length;
    if (total > limits.totalBytes) throw new ZipError(`This course unpacks to more than ${Math.round(limits.totalBytes / 1048576)} MB, more than the checker can hold in a browser tab.`);
    files.set(path, data);
  }
  return { files, skipped };
}
