/**
 * Translated from Apache Xerces-J 1.4.4 (no single source file: the java.net.URL.openStream() that
 * src/org/apache/xerces/readers/DefaultReaderFactory.java calls for a system identifier, as a Java 8 JRE
 * on Windows answers it in the original's environment), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The environment is the one the oracle pins (oracle/cp-oracle-run.ts) and the original's installer set
 * up: the JVM's working directory (user.dir) is a folder holding exactly the four controlling XSDs, and
 * HTTP goes through a proxy that refuses connections. Modeled here:
 *
 *   - new URL(spec): the protocol check of src/cp/platform.ts (checkJavaUrl), throwing
 *     MalformedURLException with the JDK's message
 *   - file: URLs (sun.net.www.protocol.file.Handler on Windows): the path is %-decoded (ParseUtil.decode,
 *     UTF-8), slashes become backslashes, a leading slash before a drive letter goes
 *     (WinNTFileSystem.normalizePrefix), and the file is looked up with Windows rules (PackageFiles:
 *     case-insensitive, dot segments resolved). The only files are the four XSDs in USER_DIR; anything
 *     else throws FileNotFoundException "<path> (The system cannot find the file specified)"
 *   - a file: URL naming the working directory itself: FileURLConnection.getInputStream hands back a
 *     directory listing, File.list() sorted with Collator.getInstance() (en_US), each name followed by
 *     a newline, encoded in the default charset. The order of the four names was read off the JRE
 *     (oracle/xerces-probes/readers/probe-dirlist.js); they are ASCII, so the Cp1252 bytes are the characters.
 *   - http: URLs: HttpURLConnection goes to the proxy (http.proxyHost=127.0.0.1, http.proxyPort=9), which
 *     refuses: java.net.ConnectException "Connection refused: connect"
 *
 * Not modeled (XercesNotModeled): a file: URL naming a host, the root of drive C: (its listing is the
 * machine's), https/ftp (the oracle does not proxy them, so the original would
 * reach the network) and the other protocols.
 */
import { checkJavaUrl, PackageFiles } from "../platform.ts";
import { DESKTOP_XSD_BASE64 } from "./DesktopXsdData.ts";
import { XercesNotModeled, throwJava } from "./java.ts";

/** System.getProperty("user.dir"): the virtual working directory holding the four XSDs */
export const USER_DIR = "C:\\Desktop";

const DESKTOP = new PackageFiles(Object.keys(DESKTOP_XSD_BASE64), USER_DIR);

/** FileURLConnection's listing of USER_DIR: the four names in java.text.Collator (en_US) order, one per line. */
export const USER_DIR_LISTING = "adlcp_rootv1p2.xsd\nims_xml.xsd\nimscp_rootv1p1p2.xsd\nimsmd_rootv1p2p1.xsd\n";

function base64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const cache = new Map<string, Uint8Array>();

/** The bytes of one of the four XSDs, by its name in USER_DIR (any case). */
function desktopFile(nameLower: string): Uint8Array {
  let b = cache.get(nameLower);
  if (b === undefined) {
    const key = Object.keys(DESKTOP_XSD_BASE64).find((k) => k.toLowerCase() === nameLower);
    if (key === undefined) throw new Error("no XSD " + nameLower);
    b = base64Bytes(DESKTOP_XSD_BASE64[key]!);
    cache.set(nameLower, b);
  }
  return b;
}

/** sun.net.www.ParseUtil.decode: %xx runs decoded as UTF-8 (a malformed escape is not modeled). */
function parseUtilDecode(s: string): string {
  if (s.indexOf("%") < 0) return s;
  try {
    return decodeURIComponent(s.replace(/[^%]+/g, (run) => encodeURIComponent(run)));
  } catch {
    throw new XercesNotModeled("sun.net.www.ParseUtil.decode of a malformed %-escape: " + JSON.stringify(s));
  }
}

/**
 * new URL(spec).openStream(): the stream's bytes. Throws JavaThrowable MalformedURLException,
 * FileNotFoundException or ConnectException as the JRE does in the original's environment.
 */
export function openURLStream(spec: string): Uint8Array {
  const u = checkJavaUrl(spec);
  if (!u.ok) throwJava("MalformedURLException", u.message);
  if (u.protocol === "http") throwJava("ConnectException", "Connection refused: connect");
  if (u.protocol !== "file") throw new XercesNotModeled("opening a " + u.protocol + ": URL (" + spec + ")");
  // URL parse: after "file:", an optional //authority, then the path up to '?' or '#'
  let rest = spec.trim();
  if (rest.slice(0, 4).toLowerCase() === "url:") rest = rest.slice(4);
  rest = rest.slice(rest.indexOf(":") + 1);
  const hashAt = rest.indexOf("#");
  if (hashAt >= 0) rest = rest.slice(0, hashAt);
  const queryAt = rest.indexOf("?");
  if (queryAt >= 0) rest = rest.slice(0, queryAt);
  if (rest.startsWith("//")) {
    const slash = rest.indexOf("/", 2);
    const host = slash < 0 ? rest.slice(2) : rest.slice(2, slash);
    if (host !== "" && host.toLowerCase() !== "localhost" && host !== "~") throw new XercesNotModeled("a file: URL with a host (" + spec + ")");
    rest = slash < 0 ? "" : rest.slice(slash);
  }
  // Handler.openConnection (Windows): decode, '/' -> '\', '|' -> ':'; new File(...)
  let file = parseUtilDecode(rest).replace(/\//g, "\\").replace(/\|/g, ":");
  // WinNTFileSystem.normalizePrefix: leading slashes before a drive specifier are dropped
  const m = /^[\\]*([A-Za-z]:.*)$/.exec(file);
  if (m) file = m[1]!;
  const normalized = file.replace(/\\{2,}/g, "\\");
  if (DESKTOP.isFile(normalized)) {
    const name = normalized.slice(normalized.lastIndexOf("\\") + 1).toLowerCase().replace(/[. ]+$/, "");
    return desktopFile(name);
  }
  const dirCheck = normalized.replace(/[\\]+$/, "").toLowerCase();
  if (dirCheck === USER_DIR.toLowerCase()) return new TextEncoder().encode(USER_DIR_LISTING);
  if (dirCheck === "c:") throw new XercesNotModeled("a file: URL naming a folder (" + spec + ")");
  throwJava("FileNotFoundException", file + " (The system cannot find the file specified)");
}
