/**
 * The classic pages' course server: the files a SCO window opens, put in Cache Storage where sw.js (at the
 * site's root, beside the classic pages) serves them at course/<id>/. The original opened each
 * SCO from the tester's disk; a browser page can only open what it serves itself.
 */
import { contentType, encodePath } from "../course.ts";

/** the site root (this module is web/classic/course-server.js): the worker and the course/ folder it serves live there */
const SITE_ROOT = new URL("../../", import.meta.url);
export class CourseServer {
  private ready: Promise<unknown> | null = null;
  /** why the files cannot be served, or are not yet */
  problem = "The package's files are not being served yet.";
  /** where the files are served, once they are */
  base: URL | null = null;

  constructor() {
    if (window.isSecureContext && "serviceWorker" in navigator && typeof caches !== "undefined") {
      this.ready = navigator.serviceWorker.register(new URL("sw.js", SITE_ROOT).href).then(() => navigator.serviceWorker.ready);
      this.ready.catch(() => { this.ready = null; });
    } else {
      this.problem = "This browser cannot serve the package's files to the SCO window: it needs a secure (https) page with service workers turned on.";
    }
  }

  /** serves these files (path inside the package -> bytes), in place of any course served before */
  async serve(tree: ReadonlyMap<string, Uint8Array>): Promise<void> {
    this.base = null;
    if (this.ready === null) return;
    try {
      await this.ready;
      for (const key of await caches.keys()) if (key.startsWith("scorm12-course-")) await caches.delete(key);
      const id = randomId();
      const cache = await caches.open("scorm12-course-" + id);
      const base = new URL(`course/${id}/`, SITE_ROOT);
      const entries = [...tree];
      for (let i = 0; i < entries.length; i += 64) {
        await Promise.all(
          entries.slice(i, i + 64).map(([p, data]) =>
            cache.put(new URL(encodePath(p), base).href, new Response(data as BodyInit, { headers: { "content-type": contentType(p) } })),
          ),
        );
      }
      this.base = base;
    } catch (e) {
      this.problem = "This browser could not store the package's files for the SCO window (" + (e instanceof Error ? e.message : String(e)) + ").";
    }
  }
}

function randomId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
