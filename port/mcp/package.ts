/**
 * Opens a course package (folder or .zip) and finds the SCO launch file from imsmanifest.xml.
 *
 * This is NOT the Content Package conformance test (not ported yet). It only locates the
 * launch href the way an LMS would, and reports what it could not find.
 */
import { readFileSync, statSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, sep, dirname, posix } from "node:path";
import { inflateRawSync } from "node:zlib";
import { InputError } from "./engine.ts";

export interface ScoResource {
  identifier: string;
  href: string;
  /** True when the default organization's first item points at this resource. */
  firstItem: boolean;
}

export interface OpenedPackage {
  /** Folder the course is served from. */
  root: string;
  /** Where it came from (the folder itself, or the zip that was extracted). */
  source: string;
  extracted: boolean;
  manifestFound: boolean;
  schemaVersion: string | null;
  scos: ScoResource[];
  /** Launch path relative to root (forward slashes), or null when none could be determined. */
  launch: string | null;
  notes: string[];
}

const MAX_ENTRIES = 20000;
const MAX_TOTAL_BYTES = 1024 * 1024 * 1024;

/** Minimal ZIP reader (stored and deflate entries) with zip-slip protection. */
function extractZip(zipPath: string, dest: string): number {
  const buf = readFileSync(zipPath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new InputError(`${zipPath} is not a zip file (no end-of-central-directory record)`);
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw new InputError("ZIP64 archives are not supported; extract the package to a folder and pass the folder");
  if (count > MAX_ENTRIES) throw new InputError(`zip has ${count} entries (limit ${MAX_ENTRIES})`);
  const destAbs = resolve(dest);
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new InputError("corrupt zip central directory");
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString(flags & 0x800 ? "utf8" : "latin1", p + 46, p + 46 + nlen).replace(/\\/g, "/");
    p += 46 + nlen + xlen + clen;
    if (flags & 0x1) throw new InputError(`zip entry ${name} is encrypted`);
    const target = resolve(destAbs, name);
    if (target !== destAbs && !target.startsWith(destAbs + sep)) throw new InputError(`zip entry ${name} points outside the package (refused)`);
    if (name.endsWith("/")) { mkdirSync(target, { recursive: true }); continue; }
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new InputError(`corrupt local header for ${name}`);
    const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(dataStart, dataStart + csize);
    let data: Buffer;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new InputError(`zip entry ${name} uses compression method ${method}, which is not supported`);
    if (data.length !== usize) throw new InputError(`zip entry ${name} size mismatch`);
    total += data.length;
    if (total > MAX_TOTAL_BYTES) throw new InputError("zip expands beyond 1 GB (refused)");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  return count;
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag)) !== null) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? "";
  return out;
}

function localAttr(a: Record<string, string>, local: string): string | undefined {
  for (const [k, v] of Object.entries(a)) if (k === local || k.endsWith(":" + local)) return v;
  return undefined;
}

function decodeEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_m, e: string) => {
    const l = e.toLowerCase();
    if (l === "amp") return "&";
    if (l === "lt") return "<";
    if (l === "gt") return ">";
    if (l === "quot") return '"';
    if (l === "apos") return "'";
    return String.fromCodePoint(l.startsWith("#x") ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
  });
}

/** Finds SCO resources and the launch href (default organization's first item wins). */
export function readManifest(xml: string): { schemaVersion: string | null; scos: ScoResource[]; launch: string | null; notes: string[] } {
  const notes: string[] = [];
  const text = xml.replace(/<!--[\s\S]*?-->/g, "");
  const sv = /<(?:[\w-]+:)?schemaversion\s*>([^<]*)</i.exec(text);
  const schemaVersion = sv ? sv[1].trim() : null;

  const orgsTag = /<(?:[\w-]+:)?organizations\b[^>]*>/i.exec(text);
  const defaultOrg = orgsTag ? localAttr(attrs(orgsTag[0]), "default") : undefined;
  let firstRef: string | undefined;
  const orgRe = /<(?:[\w-]+:)?organization\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?organization\s*>/gi;
  let om: RegExpExecArray | null;
  while ((om = orgRe.exec(text)) !== null) {
    const id = localAttr(attrs(om[1]), "identifier");
    if (defaultOrg !== undefined && id !== defaultOrg) continue;
    const itemRe = /<(?:[\w-]+:)?item\b([^>]*)>/gi;
    let im: RegExpExecArray | null;
    while ((im = itemRe.exec(om[2])) !== null) {
      const ref = localAttr(attrs(im[1]), "identifierref");
      if (ref) { firstRef = ref; break; }
    }
    break;
  }

  const resourcesTag = /<(?:[\w-]+:)?resources\b[^>]*>/i.exec(text);
  const resourcesBase = resourcesTag ? localAttr(attrs(resourcesTag[0]), "base") ?? "" : "";
  const scos: ScoResource[] = [];
  const resRe = /<(?:[\w-]+:)?resource\b([^>]*)>/gi;
  let rm: RegExpExecArray | null;
  while ((rm = resRe.exec(text)) !== null) {
    const a = attrs(rm[1]);
    const type = localAttr(a, "scormtype");
    if (!type || type.toLowerCase() !== "sco") continue;
    const identifier = localAttr(a, "identifier") ?? "";
    const href = localAttr(a, "href");
    if (!href) { notes.push(`SCO resource "${identifier}" has no href`); continue; }
    const base = localAttr(a, "base") ?? "";
    scos.push({ identifier, href: decodeEntities(resourcesBase + base + href), firstItem: identifier === firstRef });
  }
  if (scos.length === 0) notes.push('no <resource> with adlcp:scormtype="sco" was found');
  const pick = scos.find((s) => s.firstItem) ?? scos[0];
  if (pick && !pick.firstItem) notes.push("the default organization's first item does not reference a SCO; using the first SCO resource");
  return { schemaVersion, scos, launch: pick ? pick.href : null, notes };
}

/** Opens a package folder or zip. Zips are extracted under workDir. */
export function openPackage(packagePath: string, workDir: string, launchOverride?: string): OpenedPackage {
  const source = resolve(packagePath);
  if (!existsSync(source)) throw new InputError(`package_path does not exist: ${source}`);
  let root = source;
  let extracted = false;
  const notes: string[] = [];
  if (statSync(source).isFile()) {
    if (!/\.zip$/i.test(source)) throw new InputError("package_path must be a folder or a .zip file");
    mkdirSync(workDir, { recursive: true });
    const n = extractZip(source, workDir);
    root = resolve(workDir);
    extracted = true;
    notes.push(`extracted ${n} zip entries to ${root}`);
  }
  const manifestPath = join(root, "imsmanifest.xml");
  const manifestFound = existsSync(manifestPath);
  let schemaVersion: string | null = null;
  let scos: ScoResource[] = [];
  let launch: string | null = null;
  if (manifestFound) {
    const m = readManifest(readFileSync(manifestPath, "utf8"));
    schemaVersion = m.schemaVersion;
    scos = m.scos;
    launch = m.launch;
    notes.push(...m.notes);
    if (schemaVersion !== null && schemaVersion !== "1.2") notes.push(`manifest schemaversion is "${schemaVersion}", not "1.2"`);
  } else {
    notes.push("imsmanifest.xml was not found at the package root (an LMS requires it there)");
  }
  if (launchOverride !== undefined) {
    launch = launchOverride;
    notes.push(`launch file overridden by caller: ${launchOverride}`);
  }
  if (launch !== null) {
    const pathOnly = launch.split(/[?#]/)[0];
    const normalized = posix.normalize(pathOnly.replace(/\\/g, "/"));
    if (normalized.startsWith("../") || posix.isAbsolute(normalized) || /^[a-z]+:/i.test(launch)) {
      throw new InputError(`launch href "${launch}" is not a path inside the package`);
    }
    if (!existsSync(join(root, decodeURIComponent(normalized)))) notes.push(`launch file "${pathOnly}" does not exist in the package`);
  }
  return { root, source, extracted, manifestFound, schemaVersion, scos, launch, notes };
}
