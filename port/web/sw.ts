/**
 * Service worker for the in-browser checker. It serves the unpacked course from Cache Storage at
 * <site>/course/<id>/<path>, so the course runs in a same-origin frame (and finds window.parent.API)
 * exactly as it would on an LMS's web server. Nothing is uploaded: the files never leave the browser.
 *
 * Files are kept in Cache Storage, not in this worker's memory, because the browser stops idle
 * workers. Requests outside course/ are not touched. Range requests (seeking in course video and
 * audio) get 206 partial responses. A request for a file the zip does not contain gets a 404 and is
 * reported to the checker page, so missing files show up in the results.
 *
 * Classic script with no imports: canonicalPath() repeats web/course.ts (the e2e check proves they agree).
 */

interface SwClient { postMessage(message: unknown): void; frameType?: string }
interface SwGlobal {
  location: Location;
  addEventListener(type: "install" | "activate", cb: (e: { waitUntil(p: Promise<unknown>): void }) => void): void;
  addEventListener(type: "fetch", cb: (e: { request: Request; respondWith(r: Promise<Response>): void }) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void>; matchAll(o: { includeUncontrolled: boolean; type: "window" }): Promise<SwClient[]> };
}

const swScope = self as unknown as SwGlobal;
const COURSE_PREFIX = new URL("course/", swScope.location.href).pathname;

function swCanonicalPath(path: string): string {
  return path
    .split("/")
    .map((seg) => {
      let s = seg;
      try { s = decodeURIComponent(seg); } catch { /* keep as is */ }
      return encodeURIComponent(s);
    })
    .join("/");
}

function swText(status: number, text: string): Response {
  return new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

async function swReportMissing(id: string, path: string): Promise<void> {
  const clients = await swScope.clients.matchAll({ includeUncontrolled: true, type: "window" });
  for (const c of clients) if (c.frameType === undefined || c.frameType === "top-level") c.postMessage({ type: "scorm12-missing", id, path });
}

async function swServe(request: Request, url: URL): Promise<Response> {
  const rest = url.pathname.slice(COURSE_PREFIX.length);
  const slash = rest.indexOf("/");
  const id = slash < 0 ? rest : rest.slice(0, slash);
  if (!/^[0-9a-f]{32}$/.test(id)) return swText(404, "Not a course file.");
  const filePath = slash < 0 ? "" : rest.slice(slash + 1);
  const cache = await caches.open("scorm12-course-" + id);
  const key = new URL(COURSE_PREFIX + id + "/" + swCanonicalPath(filePath), url.origin).href;
  const hit = await cache.match(key);
  if (!hit) {
    let shown = filePath;
    try { shown = decodeURIComponent(filePath); } catch { /* keep */ }
    void swReportMissing(id, shown);
    return swText(404, `This file is not in the course package: ${shown}`);
  }
  const headers = new Headers(hit.headers);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "no-store");
  if (request.method === "HEAD") return new Response(null, { status: 200, headers });
  const range = request.headers.get("range");
  if (!range) return new Response(hit.body, { status: 200, headers });

  const blob = await hit.blob();
  const size = blob.size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let start: number;
  let end: number;
  if (!m || (m[1] === "" && m[2] === "")) start = end = -1;
  else if (m[1] === "") { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start < 0 || start >= size || end < start) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  }
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}

swScope.addEventListener("install", (e) => e.waitUntil(swScope.skipWaiting()));
swScope.addEventListener("activate", (e) => e.waitUntil(swScope.clients.claim()));
swScope.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== swScope.location.origin || !url.pathname.startsWith(COURSE_PREFIX)) return;
  if (e.request.method !== "GET" && e.request.method !== "HEAD") return;
  e.respondWith(swServe(e.request, url));
});
