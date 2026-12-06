/**
 * The classic view's documentation pages (site/about.html, conformance-matrix.html and the four tests'
 * <test>-about.html), made by scripts/classic-docs.ts from ADL's pages in legacy/TestSuite.
 *
 * The oracle is ADL's page itself: Chrome opens each original from legacy/ with ADL's own About.js running (so the
 * version lines are what that script wrote), and the ported page's text, as a reader sees it (innerText), must
 * equal the original's once the port's note, the certification note that stands for the original's frame, and the
 * version are taken out. The certification note's words must be Certification.htm's. Also: every link on the six
 * pages works (pages load, anchors exist); the dead links kept as text; no script, image or frame; the version;
 * the front page links to About and the Conformance Matrix with the original's words, and each test page's "About
 * this test" opens that test's page; no request to another site.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/classic-docs-e2e.ts   (after build-web)
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "../../mcp/verify/cdp.ts";
import { CLASSIC_DOCS } from "../../scripts/classic-docs.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const site = join(port, "site");
const legacy = join(port, "..", "legacy", "TestSuite");
const PREFIX = "/scorm12-conformance-port/";
const LEGACY = "/legacy/";
if (!CLASSIC_DOCS.every((d) => existsSync(join(site, d.out)))) {
  console.error("site/ not built (or built without the classic documentation pages): run scripts/build-web.ts first");
  process.exit(2);
}

const failures: string[] = [];
function check(cond: boolean, msg: string): void {
  if (!cond) failures.push(msg);
  console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`);
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=windows-1252", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".gif": "image/gif", ".ico": "image/x-icon",
};
/** site/ under PREFIX, and the originals (legacy/TestSuite) under /legacy/, read-only */
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  const [root, at] = path.startsWith(PREFIX) ? [site, PREFIX] : path.startsWith(LEGACY) ? [legacy, LEGACY] : [null, ""];
  if (root === null) { res.writeHead(404).end(); return; }
  let file = resolve(root, "." + path.slice(at.length - 1));
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  if (path.endsWith("/")) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const addr = server.address();
const origin = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
const base = origin + PREFIX;
const pkg: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;
const DEAD_LINKS: Record<string, number> = { "about.html": 1, "conformance-matrix.html": 0, "md-about.html": 0, "cp-about.html": 0, "sco-about.html": 1, "lms-about.html": 2 };

const b = await launchChrome();
async function open(url: string): Promise<void> {
  await b.cdp("Page.navigate", { url });
  await b.until<boolean>("document.readyState === 'complete'", url);
}
const norm = `(s) => s.replace(/\\u00a0/g, " ").replace(/\\s+/g, " ").trim()`;

try {
  console.log(`Chrome: ${await b.js<string>("navigator.userAgent")}`);

  await open(origin + LEGACY + "Certification.htm");
  const certification = await b.js<string>(`(${norm})(document.body ? document.body.innerText : document.documentElement.innerText)`);
  check(certification.startsWith("Certification Note:"), `Certification.htm's note read (${certification.slice(0, 40)})`);

  for (const doc of CLASSIC_DOCS) {
    await open(origin + LEGACY + doc.source);
    const want = await b.js<string>(`(${norm})(document.body.innerText)`);
    // where each of the original's links led, read as Windows read it (backslashes, any case), as a page of the port
    const origLinks = await b.js<string[]>(`[...document.querySelectorAll("a[href]")].map((a) => {
      const h = a.getAttribute("href");
      if (h.startsWith("#")) return h;
      const u = new URL(h.replace(/\\\\/g, "/"), location.href);
      if (u.origin !== location.origin) return "(no longer exists)";
      return "legacy:" + decodeURIComponent(u.pathname.slice(${JSON.stringify(LEGACY)}.length)).toLowerCase();
    })`);
    const wantLinks = origLinks.map((l) => (l.startsWith("legacy:") ? CLASSIC_DOCS.find((d) => d.source.toLowerCase() === l.slice(7))?.out ?? `(no ported page for ${l})` : l));
    const versionLines = await b.js<number>(`(document.body.innerText.match(/Version 1\\.2/g) ?? []).length`);
    await open(base + doc.out);
    const got = await b.js<{ text: string; note: boolean; cert: string[]; version: string; scripts: number; imgs: number; frames: number; dead: number }>(`(() => {
      const cert = [...document.querySelectorAll(".certification")].map((c) => (${norm})(c.innerText));
      const note = !!document.getElementById("port-doc-note");
      const version = document.getElementById("version")?.textContent ?? "";
      const dead = document.querySelectorAll("span.was-link").length;
      for (const n of document.querySelectorAll("#port-doc-note, .certification, #version")) n.remove();
      return { text: (${norm})(document.body.innerText), note, cert, version, dead, scripts: document.scripts.length,
        imgs: document.images.length, frames: document.querySelectorAll("iframe, frame, object, embed").length };
    })()`);
    const at = [...want].findIndex((c, i) => got.text[i] !== c);
    check(want.length > 200 && got.text === want,
      `${doc.out}: its text is ${doc.source}'s as Chrome shows it with ADL's script running (${want.length} characters, ${versionLines} version lines)` +
      (got.text === want ? "" : `; first difference at ${at}: original "${want.slice(Math.max(0, at - 30), at + 30)}" / port "${got.text.slice(Math.max(0, at - 30), at + 30)}"`));
    const hadFrame = /Certification\.htm/.test(readFileSync(join(legacy, doc.source), "latin1").replace(/<!--[\s\S]*?-->/g, ""));
    check(got.cert.length === (hadFrame ? 1 : 0) && got.cert.every((c) => c === certification), `${doc.out}: the certification note stands for the original's frame, in Certification.htm's words (${got.cert.length})`);
    check(got.note && got.version === "v" + pkg, `${doc.out}: the port's note and the version (${got.version})`);
    check(got.scripts === 0 && got.imgs === 0 && got.frames === 0, `${doc.out}: no script, image or frame (${got.scripts}, ${got.imgs}, ${got.frames})`);
    check(got.dead === DEAD_LINKS[doc.out], `${doc.out}: ${DEAD_LINKS[doc.out]} links to pages that no longer exist kept as text (${got.dead})`);

    // every link on the page: a page of this site that loads, or an anchor on the page
    await open(base + doc.out);
    const portLinks = await b.js<string[]>(`[...document.querySelectorAll("#port-doc-note ~ * a[href], #port-doc-note ~ * span.was-link, body > a[href], body > span.was-link")]
      .map((n) => (n.tagName === "SPAN" ? "(no longer exists)" : n.getAttribute("href")))`);
    check(JSON.stringify(portLinks) === JSON.stringify(wantLinks), `${doc.out}: each link leads where the original's led (${JSON.stringify(wantLinks)})${JSON.stringify(portLinks) === JSON.stringify(wantLinks) ? "" : `; port ${JSON.stringify(portLinks)}`}`);
    const links = await b.js<{ href: string; ok: boolean }[]>(`Promise.all([...document.querySelectorAll("a[href]")].map(async (a) => {
      const h = a.getAttribute("href");
      if (h.startsWith("#")) return { href: h, ok: !!(document.getElementById(h.slice(1)) || document.getElementsByName(h.slice(1)).length) };
      if (new URL(a.href).origin !== location.origin) return { href: h, ok: false };
      return { href: h, ok: (await fetch(a.href)).status === 200 };
    }))`);
    const broken = links.filter((l) => !l.ok);
    check(broken.length === 0, `${doc.out}: its ${links.length} links work${broken.length ? `; broken: ${broken.map((l) => l.href).join(", ")}` : ""}`);
  }

  // the front page and the test pages
  await open(base);
  const front = await b.js<Record<string, string | null>>(`({
    about: document.querySelector('a[href="about.html"]')?.textContent.replace(/\\s+/g, " ").trim() ?? null,
    matrix: document.querySelector('a[href="conformance-matrix.html"]')?.textContent.replace(/\\s+/g, " ").trim() ?? null })`);
  check(front.about === "About the ADL SCORM Conformance Test Suite" && front.matrix === "View the ADL SCORM Conformance Matrix",
    `the front page links to About and the Conformance Matrix with main.htm's words (${JSON.stringify(front)})`);
  for (const t of ["md", "cp", "sco", "lms"]) {
    await b.cdp("Page.navigate", { url: base + `${t}.html` });
    await b.until<boolean>("document.readyState === 'complete'", `${t}.html`);
    const about = await b.js<{ href: string | null; target: string | null; status: number }>(`(async () => {
      const a = [...document.querySelectorAll(".topframe a")].find((x) => x.textContent.includes("About this test"));
      return { href: a?.getAttribute("href") ?? null, target: a?.getAttribute("target") ?? null, status: a && new URL(a.href).origin === location.origin ? (await fetch(a.href)).status : 0 };
    })()`);
    check(about.href === `${t}-about.html` && about.target === "_blank" && about.status === 200, `${t}.html: "About this test" opens ${t}-about.html in a new window (${JSON.stringify(about)})`);
    // "Modern view": the same test in the modern view (the Course Checker, or its LMS page for the LMS test)
    const want = t === "lms" ? "modern/lms.html" : "modern/";
    await b.js(`[...document.querySelectorAll(".topframe a")].find((x) => x.textContent.trim() === "Modern view")?.click()`);
    await b.until<boolean>(`location.pathname.endsWith(${JSON.stringify(PREFIX + want)}) && document.readyState === "complete"`, `${t}.html's "Modern view" link`);
    const modern = await b.js<{ title: string; version: string }>(`({ title: document.title, version: document.getElementById("version")?.textContent ?? "" })`);
    check(/Course Checker|LMS/.test(modern.title) && modern.version.includes(pkg), `${t}.html: "Modern view" opens ${want} (${JSON.stringify(modern)})`);
  }
  // the modern view's way back: its pages link to the classic front page
  for (const page of ["modern/", "modern/lms.html"]) {
    await open(base + page);
    await b.js(`[...document.querySelectorAll("a")].find((x) => /classic view/i.test(x.textContent))?.click()`);
    await b.until<boolean>(`location.pathname === ${JSON.stringify(PREFIX)} && document.readyState === "complete"`, `${page}'s link to the classic view`);
    const title = await b.js<string>("document.title");
    check(title === "SCORM 1.2 Conformance Test Suite (classic view)", `${page} links back to the classic front page (${title})`);
  }
  const foreign = b.requests.filter((u) => !u.startsWith(origin) && !u.startsWith("blob:") && !u.startsWith("data:"));
  check(foreign.length === 0, `no request left this site (${foreign.slice(0, 3).join(", ")})`);
} finally {
  await b.close();
  server.close();
}

if (failures.length) {
  console.error(`\nclassic-docs-e2e: ${failures.length} FAILED`);
  process.exit(1);
}
console.log("\nclassic-docs-e2e: all checks passed");
