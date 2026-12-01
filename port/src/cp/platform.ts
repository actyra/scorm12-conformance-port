/**
 * The three pieces of the Java platform the Content Package test's file checks lean on, ported for the
 * JVM the golden data comes from (Java 8 on Windows, file.encoding=Cp1252):
 *
 *   - urlDecode: java.net.URLDecoder.decode(String), the deprecated one-argument form, which decodes
 *     %xx byte runs with the platform charset (Cp1252 here)
 *   - checkJavaUrl: whether new java.net.URL(spec) succeeds, and its protocol
 *   - PackageFiles.isFile: new java.io.File(path).isFile() on Windows, over the files of a package
 */
import { decodeCp1252 } from "./cp1252.ts";
import { javaDigit, throwJava } from "../java/runtime.ts";
import { looseNameKey, NameFoldNotModeled, winNameKey } from "./win-names.ts";

/** Character.digit(ch, 16) for one UTF-16 unit. */
function hexDigit(ch: string): number {
  const d = javaDigit(ch);
  if (d >= 0) return d;
  const c = ch.charCodeAt(0);
  if (c >= 0x61 && c <= 0x66) return c - 0x61 + 10; // a-f
  if (c >= 0x41 && c <= 0x46) return c - 0x41 + 10; // A-F
  if (c >= 0xff41 && c <= 0xff46) return c - 0xff41 + 10; // fullwidth a-f
  if (c >= 0xff21 && c <= 0xff26) return c - 0xff21 + 10; // fullwidth A-F
  return -1;
}

/** Integer.parseInt(two chars, 16), Java 7+ (a leading + is accepted); null on NumberFormatException. */
function parseHex2(s: string): number | null {
  let i = 0;
  let neg = false;
  if (s[0] === "-" || s[0] === "+") {
    neg = s[0] === "-";
    i = 1;
  }
  if (i >= s.length) return null;
  let v = 0;
  for (; i < s.length; i++) {
    const d = hexDigit(s[i]!);
    if (d < 0) return null;
    v = v * 16 + d;
  }
  return neg ? -v : v;
}

/** java.net.URLDecoder.decode(String) with the Cp1252 default charset; throws IllegalArgumentException like Java. */
export function urlDecode(s: string): string {
  let out = "";
  const n = s.length;
  let i = 0;
  while (i < n) {
    let c = s[i]!;
    if (c === "+") {
      out += " ";
      i++;
    } else if (c === "%") {
      const bytes: number[] = [];
      while (i + 2 < n && c === "%") {
        const sub = s.slice(i + 1, i + 3);
        const v = parseHex2(sub);
        if (v === null) throwJava("IllegalArgumentException", `URLDecoder: Illegal hex characters in escape (%) pattern - For input string: "${sub}"`);
        if (v < 0) throwJava("IllegalArgumentException", "URLDecoder: Illegal hex characters in escape (%) pattern - negative value");
        bytes.push(v & 0xff);
        i += 3;
        if (i < n) c = s[i]!;
      }
      if (i < n && c === "%") throwJava("IllegalArgumentException", "URLDecoder: Incomplete trailing escape (%) pattern");
      out += decodeCp1252(Uint8Array.from(bytes));
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** The protocol handlers a Java 8 JRE ships (sun.net.www.protocol.*). */
const HANDLERS = new Set(["http", "https", "ftp", "file", "jar", "mailto", "netdoc"]);

/** URL.isValidProtocol */
function isValidProtocol(p: string): boolean {
  if (p.length < 1) return false;
  if (!/^\p{L}$/u.test(p[0]!)) return false;
  for (let i = 1; i < p.length; i++) {
    const c = p[i]!;
    if (!/^[\p{L}\p{Nd}]$/u.test(c) && c !== "." && c !== "+" && c !== "-") return false;
  }
  return true;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** sun.net.util.IPAddressUtil.isIPv6LiteralAddress, close enough for a bracketed host. */
function isIPv6Literal(s: string): boolean {
  const pct = s.indexOf("%");
  const addr = pct >= 0 ? s.slice(0, pct) : s;
  if (pct >= 0 && pct === s.length - 1) return false;
  const halves = addr.split("::");
  if (halves.length > 2) return false;
  let count = 0;
  for (let h = 0; h < halves.length; h++) {
    if (halves[h] === "") continue;
    const groups = halves[h]!.split(":");
    for (let g = 0; g < groups.length; g++) {
      const grp = groups[g]!;
      const lastOfAll = h === halves.length - 1 && g === groups.length - 1;
      if (lastOfAll && grp.includes(".")) {
        if (!IPV4.test(grp)) return false;
        count += 2;
      } else if (/^[0-9a-fA-F]{1,4}$/.test(grp)) count += 1;
      else return false;
    }
  }
  return halves.length === 2 ? count <= 7 : count === 8;
}

/** URLStreamHandler.parseURL's checks that can throw: the authority's IPv6 literal and the port. */
function checkAuthority(spec: string, start: number, limit: number): string | null {
  const s = spec.slice(start, limit);
  if (!s.startsWith("//")) return null;
  let end = 2;
  while (end < s.length && s[end] !== "/" && s[end] !== "?" && s[end] !== "#") end++;
  const authority = s.slice(2, end);
  const at = authority.lastIndexOf("@");
  const host = at >= 0 ? authority.slice(at + 1) : authority;
  let portText: string | null = null;
  if (host.startsWith("[")) {
    const close = host.indexOf("]");
    if (close <= 2) return `Invalid authority field: ${authority}`;
    if (!isIPv6Literal(host.slice(1, close))) return `Invalid host: ${host}`;
    if (host.length > close + 1) {
      if (host[close + 1] !== ":") return `Invalid authority field: ${authority}`;
      if (host.length > close + 2) portText = host.slice(close + 2);
    }
  } else {
    const colon = host.indexOf(":");
    if (colon >= 0 && host.length > colon + 1) portText = host.slice(colon + 1);
  }
  if (portText !== null) {
    if (!/^[+-]?\d+$/.test(portText) || Number(portText) > 2147483647) return `For input string: "${portText}"`;
    if (Number(portText) < -1) return `Invalid port number :${portText}`;
  }
  return null;
}

/** new java.net.URL(spec): the lower-cased protocol, or the MalformedURLException message. */
export function checkJavaUrl(spec: string): { ok: true; protocol: string } | { ok: false; message: string } {
  let limit = spec.length;
  while (limit > 0 && spec.charCodeAt(limit - 1) <= 0x20) limit--;
  let start = 0;
  while (start < limit && spec.charCodeAt(start) <= 0x20) start++;
  if (spec.slice(start, start + 4).toLowerCase() === "url:") start += 4;
  let protocol: string | null = null;
  if (!(start < spec.length && spec[start] === "#")) {
    for (let i = start; i < limit && spec[i] !== "/"; i++) {
      if (spec[i] === ":") {
        const p = spec.slice(start, i).toLowerCase();
        if (isValidProtocol(p)) {
          protocol = p;
          start = i + 1;
        }
        break;
      }
    }
  }
  if (protocol === null) return { ok: false, message: `no protocol: ${spec}` };
  if (!HANDLERS.has(protocol)) return { ok: false, message: `unknown protocol: ${protocol}` };
  if (protocol === "jar") {
    // sun.net.www.protocol.jar.Handler: an absolute jar spec needs "!/" and a valid inner URL
    const bang = spec.lastIndexOf("!/", limit - 1);
    if (bang < 0) return { ok: false, message: "no !/ in spec" };
    const inner = checkJavaUrl(spec.slice(start, bang));
    if (!inner.ok) return { ok: false, message: `invalid url: ${spec.slice(start, limit)} (java.net.MalformedURLException: ${inner.message})` };
    return { ok: true, protocol };
  }
  if (protocol === "mailto") return { ok: true, protocol };
  const err = checkAuthority(spec, start, limit);
  if (err !== null) return { ok: false, message: err };
  return { ok: true, protocol };
}

export const INVALID_NAME_CHARS = /[<>:"|?*\u0000-\u001f]/;

/**
 * A package's files as java.io.File sees them on Windows: names compare the way NTFS compares them
 * (src/cp/win-names.ts: ASCII and Latin-1 letters without case, and a lookup that would turn on any other
 * letter's case refused), "." and ".." segments resolve, trailing dots and spaces on the last segment are
 * ignored, a directory is not a file, and a name with a character Windows forbids is never found.
 *
 * The package root is the folder `root` (a drive path such as "C:\\pkg"); paths are given relative to it
 * with "/" separators, as in a zip.
 */
export class PackageFiles {
  private readonly files = new Set<string>();
  /** looseNameKey of each file's path -> the keys of the files with it */
  private readonly loose = new Map<string, Set<string>>();
  private readonly root: string[];

  readonly rootDir: string;

  /** a path inside the package ("/" separators) as the key resolve() returns for it */
  static keyOf(path: string): string {
    return winNameKey(path);
  }

  constructor(paths: Iterable<string>, rootDir = "C:\\pkg") {
    this.rootDir = rootDir;
    this.root = rootDir.split("\\").map(winNameKey);
    for (const p of paths) {
      const key = PackageFiles.keyOf(p);
      this.files.add(key);
      const lk = looseNameKey(p);
      let s = this.loose.get(lk);
      if (s === undefined) this.loose.set(lk, (s = new Set()));
      s.add(key);
    }
  }

  /** new File(path).isFile() for an absolute Windows path (either slash). */
  isFile(path: string): boolean {
    return this.resolve(path) !== null;
  }

  /**
   * The package file an absolute Windows path names, as its path inside the package (PackageFiles.keyOf,
   * "/" separators), or null when new File(path).isFile() is false. Throws NameFoldNotModeled when the
   * path misses every file under the probed comparison but meets one under the loose one.
   */
  resolve(path: string): string | null {
    if (path.includes("\u0000")) return null;
    // java.io.WinNTFileSystem.normalize: one backslash per separator, none at the end
    let p = path.replace(/\//g, "\\").replace(/\\{2,}/g, "\\");
    if (p.length > 3 && p.endsWith("\\")) p = p.slice(0, -1);
    const m = /^([A-Za-z]):\\(.*)$/.exec(p);
    if (!m) return null;
    // Win32 full-path resolution
    const segs: string[] = [winNameKey(m[1]!) + ":"];
    const parts = m[2] === "" ? [] : m[2]!.split("\\");
    for (let i = 0; i < parts.length; i++) {
      let seg = parts[i]!;
      if (seg === "" || seg === ".") continue;
      if (seg === "..") {
        if (segs.length > 1) segs.pop();
        continue;
      }
      // trailing dots go from every segment, trailing spaces only from the last (observed on Java 8 / Windows)
      seg = i === parts.length - 1 ? seg.replace(/[. ]+$/, "") : seg.replace(/\.+$/, "");
      if (seg === "") continue;
      if (INVALID_NAME_CHARS.test(seg)) return null;
      segs.push(seg);
    }
    if (segs.length <= this.root.length) return null;
    for (let i = 0; i < this.root.length; i++) if (winNameKey(segs[i]!) !== this.root[i]) return null;
    const rel = segs.slice(this.root.length).join("/");
    const key = PackageFiles.keyOf(rel);
    if (this.files.has(key)) return key;
    if ((this.loose.get(looseNameKey(rel))?.size ?? 0) > 0) {
      throw new NameFoldNotModeled(`"${rel}" differs from a package file only in case beyond ASCII and Latin-1`);
    }
    return null;
  }
}
