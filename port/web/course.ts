/**
 * Pure helpers for the in-browser checker: where the manifest is, what each file is served as, and
 * the canonical URL path a course file is stored under. No DOM and no Node imports, so the unit
 * tests run them in Node and the checker page runs the same code.
 *
 * The service worker (sw.ts) repeats canonicalPath() because it is a classic script with no
 * imports; the end-to-end check proves the two agree on real files (spaces, accents, brackets).
 */

/** Content types by extension. No charset on text types: a course's own <meta charset> must win. */
const TYPES: Record<string, string> = {
  html: "text/html", htm: "text/html", xhtml: "application/xhtml+xml",
  js: "text/javascript", mjs: "text/javascript", css: "text/css",
  json: "application/json", xml: "application/xml", xsd: "application/xml", dtd: "application/xml-dtd",
  txt: "text/plain", vtt: "text/vtt", srt: "text/plain",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", avif: "image/avif", ico: "image/x-icon", bmp: "image/bmp",
  mp3: "audio/mpeg", m4a: "audio/mp4", oga: "audio/ogg", ogg: "audio/ogg", wav: "audio/wav", weba: "audio/webm",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", eot: "application/vnd.ms-fontobject",
  pdf: "application/pdf", wasm: "application/wasm", swf: "application/x-shockwave-flash", zip: "application/zip",
};

export function contentType(path: string): string {
  const dot = path.lastIndexOf(".");
  const slash = path.lastIndexOf("/");
  if (dot <= slash) return "application/octet-stream";
  return TYPES[path.slice(dot + 1).toLowerCase()] ?? "application/octet-stream";
}

/**
 * The URL path (below the course folder) a file is stored and looked up under: each segment
 * percent-decoded if it can be, then encoded with encodeURIComponent. A browser may encode the same
 * file name differently in different requests ("a b" as "a%20b", "é" as "%C3%A9", "[" left as is);
 * this form is the same for all of them.
 */
export function canonicalPath(path: string): string {
  return path
    .split("/")
    .map((seg) => {
      let s = seg;
      try { s = decodeURIComponent(seg); } catch { /* not valid percent-encoding: keep as is */ }
      return encodeURIComponent(s);
    })
    .join("/");
}

/**
 * The URL path a file from the zip is stored under. Zip names are raw file names, so each segment is
 * only encoded (a file literally named "100%.html" becomes "100%25.html"); canonicalPath() of any
 * browser request for that file gives the same string.
 */
export function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export interface ManifestLocation {
  /** Folder the package root is in ("" for the top of the zip, else "folder/"). */
  root: string;
  /** Path of imsmanifest.xml within the zip, or null when there is none. */
  path: string | null;
  /** A packaging problem a learner would hit in a real LMS, in plain words. */
  problem: string | null;
}

/** Finds imsmanifest.xml. SCORM requires it at the top level of the zip. */
export function locateManifest(paths: string[]): ManifestLocation {
  if (paths.includes("imsmanifest.xml")) return { root: "", path: "imsmanifest.xml", problem: null };
  const caseOnly = paths.find((p) => p.toLowerCase() === "imsmanifest.xml");
  if (caseOnly) {
    return {
      root: "",
      path: caseOnly,
      problem: `The manifest is named "${caseOnly}". It must be exactly "imsmanifest.xml" (all lower case); many LMSs will not find it.`,
    };
  }
  const nested = paths
    .filter((p) => p.toLowerCase().endsWith("/imsmanifest.xml"))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  if (nested.length > 0) {
    const path = nested[0];
    const root = path.slice(0, path.length - "imsmanifest.xml".length);
    return {
      root,
      path,
      problem:
        `imsmanifest.xml is inside the folder "${root}" instead of at the top level of the zip. An LMS will reject this package. ` +
        `Zip the contents of that folder, not the folder itself. The test below runs the course from that folder anyway.`,
    };
  }
  return { root: "", path: null, problem: "There is no imsmanifest.xml in this zip, so it is not a SCORM package an LMS can import." };
}

/** Splits a manifest href into the file path and the query/fragment an LMS passes along unchanged. */
export function splitHref(href: string): { file: string; suffix: string } {
  const cut = href.search(/[?#]/);
  return cut < 0 ? { file: href, suffix: "" } : { file: href.slice(0, cut), suffix: href.slice(cut) };
}

/** Resolves "a/../b/./c" inside the package; null if it climbs out of the package root. */
export function normalizeInside(path: string): string | null {
  const out: string[] = [];
  for (const seg of path.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (out.length === 0) return null;
      out.pop();
      continue;
    }
    out.push(seg);
  }
  return out.join("/");
}
