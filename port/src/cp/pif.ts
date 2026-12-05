/**
 * org.adl.parsers.dom.ContentPackageHandler.extract(), as the Content Package test's "pif" option runs it on
 * Java 8 and Windows: every entry of the zip, in central directory order, written to
 * <tsPath>PackageImport\<name> (with "/" turned into "\"). Here the folder is a virtual one.
 *
 * What is modeled is what the pif probes (oracle/cp-pif-corpus.ts, "px-" cases) showed testsuite.jar doing
 * on a Java 8 JRE, 2026-12-01:
 *   - java.util.zip.ZipFile (native zip_util in Java 8) opens the archive from its end record: searching
 *     back from the end, the first whose comment runs exactly to the end of the file, or whose sizes lead
 *     to a central header and a local header (so padding after the archive is allowed for); one whose
 *     comment runs past the end of the file does not open. Data before the archive (a self-extractor
 *     stub) is allowed for. An archive with no end record, or with an encrypted entry or a compression method
 *     other than STORED and DEFLATED anywhere in its central directory, does not open: nothing is
 *     extracted (the ZipException is caught and printed)
 *   - names are decoded as strict UTF-8 whatever flag bit 11 says, one entry at a time; a name that is not
 *     UTF-8 (a CP437 byte, an overlong form, an encoded surrogate, a cut-off sequence) throws
 *     IllegalArgumentException, which extract() does not catch: the run aborts, with the entries before it
 *     already written
 *   - a name ending in "/" is skipped (no folder is made for it)
 *   - the data starts after the LOCAL header's name and extra field; the central name is the one used
 *   - a STORED entry gives as many bytes as its uncompressed size says, whatever the compressed size and
 *     whatever is there (the CRC is never checked)
 *   - the parent folder is made with mkdirs, then the file written with FileOutputStream, each resolving
 *     the path the Win32 way: names compare as src/cp/win-names.ts says (ASCII and Latin-1 letters
 *     without case; a lookup that turns on any other letter's case refused), "." and ".." resolve as text, trailing dots go
 *     from every segment and trailing spaces from the last. So "d./x.htm" lands in d\, while "d /x.htm"
 *     makes the folder d and then cannot open d \x.htm
 *   - a file that cannot be opened (a name with a character Windows forbids, an empty name, a folder of
 *     that name, a file where a folder is needed) throws FileNotFoundException, which extract() catches:
 *     extraction stops there, the rest of the zip is not extracted
 *   - a later entry of the same name (in any case) overwrites the earlier one's bytes and keeps its name
 *
 * Refused (CpNotPorted) rather than guessed: zip64, multi-disk archives, central or local headers that
 * are damaged or out of bounds, a deflate stream that is damaged or cut off (the original writes part of
 * a file, then stops), a deflated size that differs from the header's, a colon in a name (an NTFS stream),
 * device names, segments of only dots and spaces, a forbidden character or a trailing space in a folder
 * segment other than the file's own folder, an end record not found within 64K of the end, and any entry the original would write outside
 * PackageImport\ (it writes there; a checker must not).
 */
import { CpNotPorted } from "./manifest-test.ts";
import { JavaException } from "../java/runtime.ts";
import { WinNameIndex } from "./win-names.ts";

/** Raw DEFLATE decompression of one entry's stored bytes; throws when the stream is damaged or cut off. */
export type Inflate = (raw: Uint8Array) => Uint8Array;

/** One node of the virtual PackageImport\ folder. */
interface Node {
  /** the name as Windows keeps it: as its creator gave it, after Win32 trimming */
  name: string;
  kind: "dir" | "file";
  /** by name, compared the way Windows compares names (src/cp/win-names.ts) */
  children: WinNameIndex<Node>;
  bytes: Uint8Array;
}

const node = (name: string, kind: Node["kind"], bytes: Uint8Array = new Uint8Array(0)): Node => ({ name, kind, children: new WinNameIndex(), bytes });

/** The PackageImport\ folder the extraction leaves. */
export class ImportFolder {
  private readonly root: Node = node("", "dir");

  /** every file, by its path inside the folder ("/" separators, as Windows names it) */
  files(): Map<string, Uint8Array> {
    const out = new Map<string, Uint8Array>();
    const walk = (n: Node, prefix: string): void => {
      for (const c of n.children.values()) {
        if (c.kind === "file") out.set(prefix + c.name, c.bytes);
        else walk(c, prefix + c.name + "/");
      }
    };
    walk(this.root, "");
    return out;
  }

  /** every folder and file as [path (a folder ends in "/"), bytes (null for a folder)], sorted by path */
  listing(): [string, Uint8Array | null][] {
    const out: [string, Uint8Array | null][] = [];
    const walk = (n: Node, prefix: string): void => {
      for (const c of n.children.values()) {
        if (c.kind === "file") out.push([prefix + c.name, c.bytes]);
        else {
          out.push([prefix + c.name + "/", null]);
          walk(c, prefix + c.name + "/");
        }
      }
    };
    walk(this.root, "");
    return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  }

  /** the node at resolved segments, or null */
  find(segs: readonly string[]): Node | null {
    let n: Node = this.root;
    for (const s of segs) {
      if (n.kind !== "dir") return null;
      const c = n.children.get(s);
      if (c === undefined) return null;
      n = c;
    }
    return n;
  }

  /** File.mkdirs on resolved segments: makes what is missing; false (nothing more made) at a file */
  mkdirs(segs: readonly string[]): boolean {
    let n: Node = this.root;
    for (const s of segs) {
      const c = n.children.get(s);
      if (c === undefined) {
        const d = node(s, "dir");
        n.children.set(s, d);
        n = d;
      } else if (c.kind === "dir") n = c;
      else return false;
    }
    return true;
  }

  /** new FileOutputStream(path) and write: false (FileNotFoundException) when it cannot be opened */
  write(segs: readonly string[], bytes: Uint8Array): boolean {
    if (segs.length === 0) return false; // the folder itself
    const dir = this.find(segs.slice(0, -1));
    if (dir === null || dir.kind !== "dir") return false;
    const last = segs[segs.length - 1]!;
    const existing = dir.children.get(last);
    if (existing !== undefined) {
      if (existing.kind === "dir") return false;
      existing.bytes = bytes;
      return true;
    }
    dir.children.set(last, node(last, "file", bytes));
    return true;
  }
}

const INVALID = /[<>"|?*\u0000-\u001f]/;
const DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9]|conin\$|conout\$)$/i;

/**
 * A path relative to PackageImport\ (its "\"-separated segments as java.io.File keeps them), resolved the
 * Win32 way: null when a segment cannot exist (a forbidden character, or a folder segment ending in a
 * space); refuses what is not modeled.
 */
function resolve(raw: readonly string[], what: string): { segs: string[]; impossible: boolean } {
  const segs: string[] = [];
  let impossible = false;
  for (let i = 0; i < raw.length; i++) {
    const seg = raw[i]!;
    const last = i === raw.length - 1;
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (segs.length === 0) throw new CpNotPorted(`a zip entry the original writes outside PackageImport\\ (${what})`);
      segs.pop();
      continue;
    }
    if (/^[. ]+$/.test(seg)) throw new CpNotPorted(`a zip entry name with the segment "${seg}" (${what})`);
    if (seg.includes(":")) throw new CpNotPorted(`a zip entry name with a colon, an NTFS stream (${what})`);
    let s = last ? seg.replace(/[. ]+$/, "") : seg.replace(/\.+$/, "");
    if (DEVICE.test(s.split(".")[0]!.replace(/ +$/, ""))) throw new CpNotPorted(`a zip entry name with a device name (${what})`);
    if (INVALID.test(s) || (!last && s.endsWith(" "))) {
      impossible = true;
      s = s.replace(/ +$/, "");
    }
    segs.push(s);
  }
  return { segs, impossible };
}

interface CenEntry {
  nameBytes: Uint8Array;
  method: number;
  csize: number;
  usize: number;
  /** where the local header is, with the archive's start allowed for */
  loc: number;
}

/** The central directory, as Java 8's ZipFile reads it; null when ZipFile cannot open the archive. */
function readCentral(zip: Uint8Array): CenEntry[] | null {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const sigAt = (p: number, sig: number): boolean => p >= 0 && p + 4 <= zip.length && v.getUint32(p, true) === sig;
  // zip_util.c findEND: from the end backwards, the first end record whose comment runs exactly to the
  // end of the file, or (verifyEND) whose sizes lead to a central header and, before it, a local header.
  // Its comment is then read, and an archive whose comment runs past the end of the file does not open.
  // Probed: padding after the end record, a comment length too short or too long, a stray end record with
  // and without padding after it, padding with data before the archive.
  let end = -1;
  for (let p = zip.length - 22; p >= 0 && p >= zip.length - 22 - 0xffff; p--) {
    if (!sigAt(p, 0x06054b50)) continue;
    const clen = v.getUint16(p + 20, true);
    const cenPos = p - v.getUint32(p + 12, true);
    const verified = sigAt(cenPos, 0x02014b50) && sigAt(cenPos - v.getUint32(p + 16, true), 0x04034b50);
    if (p + 22 + clen === zip.length || verified) {
      if (p + 22 + clen > zip.length) return null;
      end = p;
      break;
    }
  }
  if (end < 0) {
    // findEND reads in blocks and may look a little further back than a 64K comment reaches
    if (zip.length > 22 + 0xffff) throw new CpNotPorted("a zip whose end record is not within 64K of its end");
    return null;
  }
  const disk = v.getUint16(end + 4, true);
  const cenDisk = v.getUint16(end + 6, true);
  const onDisk = v.getUint16(end + 8, true);
  const total = v.getUint16(end + 10, true);
  const cenLen = v.getUint32(end + 12, true);
  const cenOff = v.getUint32(end + 16, true);
  if (total === 0xffff || cenLen === 0xffffffff || cenOff === 0xffffffff) throw new CpNotPorted("a zip64 archive");
  if (disk !== 0 || cenDisk !== 0 || onDisk !== total) throw new CpNotPorted("a multi-disk zip archive");
  const cenPos = end - cenLen;
  const locBase = cenPos - cenOff;
  if (cenPos < 0 || locBase < 0) throw new CpNotPorted("a zip whose end record points outside the file");
  const out: CenEntry[] = [];
  let unopenable = false;
  let p = cenPos;
  for (let i = 0; i < total; i++) {
    if (p + 46 > end || v.getUint32(p, true) !== 0x02014b50) throw new CpNotPorted("a damaged zip central directory");
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    const nl = v.getUint16(p + 28, true);
    const xl = v.getUint16(p + 30, true);
    const cl = v.getUint16(p + 32, true);
    if (p + 46 + nl + xl + cl > end) throw new CpNotPorted("a damaged zip central directory");
    // probed: an encrypted entry, or a method other than STORED and DEFLATED, and the archive does not open
    if (flags & 1 || (method !== 0 && method !== 8)) unopenable = true;
    out.push({ nameBytes: zip.subarray(p + 46, p + 46 + nl), method, csize: v.getUint32(p + 20, true), usize: v.getUint32(p + 24, true), loc: locBase + v.getUint32(p + 42, true) });
    p += 46 + nl + xl + cl;
  }
  if (p !== end) throw new CpNotPorted("a zip central directory whose size does not match its entries");
  return unopenable ? null : out;
}

const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Where an entry's stored bytes start (after its local header), or null when the local header is damaged. */
function dataStart(zip: Uint8Array, e: CenEntry): number | null {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  if (e.loc + 30 > zip.length || v.getUint32(e.loc, true) !== 0x04034b50) return null;
  return e.loc + 30 + v.getUint16(e.loc + 26, true) + v.getUint16(e.loc + 28, true);
}

/**
 * The stored bytes of every deflated entry, sliced exactly as entryBytes hands them to `inflate`. For a
 * caller that has to inflate beforehand: a browser's DecompressionStream is asynchronous, and Inflate is
 * not. Empty when ZipFile cannot open the archive or its central directory is refused (extraction then
 * stops before any inflate); an entry entryBytes refuses before inflating is left out.
 */
export function deflatedSlices(zip: Uint8Array): Uint8Array[] {
  let entries: CenEntry[] | null;
  try {
    entries = readCentral(zip);
  } catch (e) {
    if (e instanceof CpNotPorted) return [];
    throw e;
  }
  const out: Uint8Array[] = [];
  for (const e of entries ?? []) {
    if (e.method === 0) continue;
    const start = dataStart(zip, e);
    if (start !== null && start + e.csize <= zip.length) out.push(zip.subarray(start, start + e.csize));
  }
  return out;
}

/** One entry's bytes as ZipFile.getInputStream gives them. */
function entryBytes(zip: Uint8Array, e: CenEntry, inflate: Inflate, name: string): Uint8Array {
  const start = dataStart(zip, e);
  if (start === null) throw new CpNotPorted(`a damaged zip local header (${name})`);
  if (e.method === 0) {
    if (start + e.usize > zip.length) throw new CpNotPorted(`a STORED zip entry that runs past the end of the file (${name})`);
    return zip.slice(start, start + e.usize);
  }
  if (start + e.csize > zip.length) throw new CpNotPorted(`a deflated zip entry that runs past the end of the file (${name})`);
  let out: Uint8Array;
  try {
    out = inflate(zip.subarray(start, start + e.csize));
  } catch (err) {
    // an inflate that knows it cannot answer as Java would (a browser's) says why itself
    if (err instanceof CpNotPorted) throw new CpNotPorted(`${err.message} (${name})`);
    throw new CpNotPorted(`a damaged or cut-off deflate stream (${name}): the original writes part of the file and stops`);
  }
  if (out.length !== e.usize) throw new CpNotPorted(`a deflated zip entry whose size differs from its header (${name})`);
  return out;
}

/** What extract() did. */
export interface Extraction {
  folder: ImportFolder;
  /** whether ZipFile opened the archive */
  opened: boolean;
  /** the caught exception that ended extraction early, or null */
  stoppedBy: string | null;
}

/**
 * ContentPackageHandler.extract() into `folder`. Throws JavaException IllegalArgumentException (which the
 * original does not catch) for a name that is not UTF-8, after writing the entries before it.
 */
export function extractLikeContentPackageHandler(zip: Uint8Array, inflate: Inflate, folder = new ImportFolder()): Extraction {
  const entries = readCentral(zip);
  if (entries === null) return { folder, opened: false, stoppedBy: "java.util.zip.ZipException" };
  for (const e of entries) {
    let name: string;
    try {
      name = UTF8.decode(e.nameBytes);
    } catch {
      throw new JavaException("java.lang.IllegalArgumentException", "MALFORMED");
    }
    if (name.endsWith("/")) continue;
    // java.io.File: "/" becomes "\", repeated separators collapse, a trailing one goes
    const raw = name.replace(/\//g, "\\").replace(/\\{2,}/g, "\\").replace(/\\$/, "").split("\\");
    // the parent folder: File.getParent() of PackageImport\<name>, made with mkdirs; its own last segment
    // is the last one of that path, so a trailing space goes from it
    const parentRaw = raw.slice(0, -1);
    const parent = resolve(parentRaw, name);
    const target = resolve(raw, name);
    if (parent.impossible) throw new CpNotPorted(`a zip entry with a forbidden character in a folder name (${name})`);
    // a trailing space on a folder segment is modeled only on the file's own folder ("d /x.htm")
    for (let i = 0; i < raw.length - 2; i++) {
      if (/ $/.test(raw[i]!.replace(/\.+$/, ""))) throw new CpNotPorted(`a zip entry with a trailing space in a folder name (${name})`);
    }
    if (folder.find(parent.segs)?.kind !== "dir") folder.mkdirs(parent.segs);
    const bytes = entryBytes(zip, e, inflate, name);
    if (target.impossible || !folder.write(target.segs, bytes)) return { folder, opened: true, stoppedBy: "java.io.FileNotFoundException" };
  }
  return { folder, opened: true, stoppedBy: null };
}
