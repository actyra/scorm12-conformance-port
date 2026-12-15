/**
 * Builds the static in-browser checker into port/site/ (what GitHub Pages serves).
 *
 *   site/index.html, md.html, cp.html, sco.html, lms.html, ...   the classic view (web/classic/), which lays
 *                          the tests out as ADL's Test Suite 1.2.7 did, with ADL's About pages and the log icons
 *   site/modern/index.html, modern/lms.html   the modern view (web/index.html, web/lms.html): the Course
 *                          Checker and the LMS test page, with the package version filled in
 *   site/sw.js             the course-serving service worker, at the site root so its scope covers course/
 *   site/lms/              ADL's LMS test courses and the extra checks course
 *   site/web, site/mcp, site/src   the compiled checker and the ported suite (tsc -p tsconfig.web.json)
 *   site/favicon.ico, icon-192.png, icon-512.png, .nojekyll
 *
 * Fails if any emitted module still imports a .ts file or anything from node:, if a page would load anything
 * from another site, or if a page links to a file of this site that is not there (or to a path outside the
 * site). Usage: node --experimental-strip-types --no-warnings scripts/build-web.ts
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, renameSync, copyFileSync, readdirSync, statSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import { CLASSIC_DOCS, classicDoc } from "./classic-docs.ts";

const port = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(port, "site");
const version: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;
// Actyra's notice is separate from preserved ADL materials.
const disclaimer = readFileSync(join(port, "..", "DISCLAIMER.md"), "utf8");
const escapeNotice = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const disclaimerBody = disclaimer.trim().split(/\r?\n\r?\n/).slice(1).map(p => "<p>" + escapeNotice(p) + "</p>").join("\n");
const disclaimerPage = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Independence, licensing and disclaimer</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem}a{color:inherit}</style></head><body><main><h1>Independence, licensing and disclaimer</h1>${disclaimerBody}<p><a href="NOTICE.txt">Notices and licenses</a> · <a href="./">Test suite home</a></p></main></body></html>`;


rmSync(site, { recursive: true, force: true });
const tsc = join(port, "node_modules", "typescript", "bin", "tsc");
execFileSync(process.execPath, [existsSync(tsc) ? tsc : join(port, "node_modules", ".bin", "tsc"), "-p", join(port, "tsconfig.web.json")], { stdio: "inherit" });

// The worker is registered as a classic script (the widest browser support), but tsc marks every
// file of an ESM package as a module and appends "export {};", a syntax error in a classic worker.
renameSync(join(site, "web", "sw.js"), join(site, "sw.js"));
const sw = readFileSync(join(site, "sw.js"), "utf8").replace(/\nexport \{\};\s*$/, "\n");
writeFileSync(join(site, "sw.js"), sw);
// the modern view, in its own folder (the classic view is the site's front page)
mkdirSync(join(site, "modern"));
const shortNotice = "<p class=\"port-note\" data-actyra-disclaimer><strong>Independent self-test.</strong> Not affiliated with, endorsed by or certified by ADL. Provided as is, without warranties; use at your own risk. Results are not official certification or a compatibility guarantee. <a href=\"disclaimer.html\">Full disclaimer and licensing</a>.</p>";
const modernNotice = shortNotice.replace('href="disclaimer.html"', 'href="../disclaimer.html"');
const html = readFileSync(join(port, "web", "index.html"), "utf8").replaceAll("__VERSION__", version).replace("<main>", "<main>" + modernNotice);
writeFileSync(join(site, "modern", "index.html"), html);
const lmsHtml = readFileSync(join(port, "web", "lms.html"), "utf8").replaceAll("__VERSION__", version).replace("<main>", "<main>" + modernNotice);
writeFileSync(join(site, "modern", "lms.html"), lmsHtml);
// ADL's LMS test courses, rebuilt for today's browsers (scripts/build-lms-courses.ts)
const { buildCourses } = await import("./build-lms-courses.ts");
await buildCourses(join(site, "lms"));
// the port's own course with the two checks ADL's test does not make (scripts/build-lms-extra.ts)
const { writeExtraCourse } = await import("./build-lms-extra.ts");
writeExtraCourse(join(site, "lms"));
for (const icon of ["favicon.ico", "icon-192.png", "icon-512.png"]) copyFileSync(join(port, "web", "icons", icon), join(site, icon));
// the classic view, at the site root: the pages, their stylesheets, and the original's five log icons
// (legacy/TestSuite/images). Nothing it writes may take the place of a file already built.
function writeNew(path: string, data: string | Buffer): void {
  if (existsSync(path)) throw new Error(`build-web: the classic view's ${relative(site, path)} would replace a file already built`);
  writeFileSync(path, data);
}
mkdirSync(join(site, "images"));
const classicPages: [string, string][] = [];
for (const name of readdirSync(join(port, "web", "classic"))) {
  if (name.endsWith(".html")) {
    let page = readFileSync(join(port, "web", "classic", name), "utf8").replaceAll("__VERSION__", version);
    if (name === "index.html") page = page.replace("<p>Select the test", shortNotice + "<p>Select the test");
    else if (["cp.html", "md.html", "sco.html", "lms.html"].includes(name)) page = page.replace('<main class="frame" id="instructions">', '<main class="frame" id="instructions">' + shortNotice);
    if (name !== "sco-wrapper.html" && !page.includes("data-actyra-disclaimer")) throw new Error("Missing disclaimer in " + name);
    writeNew(join(site, name), page);
    classicPages.push([name, page]);
  } else if (name.endsWith(".css")) writeNew(join(site, name), readFileSync(join(port, "web", "classic", name)));
}
// ADL's About pages and Conformance Matrix (scripts/classic-docs.ts), and their stylesheet, unchanged
writeNew(join(site, "about.css"), readFileSync(join(port, "..", "legacy", "TestSuite", "css", "About.css")));
for (const doc of CLASSIC_DOCS) {
  const page = classicDoc(doc, join(port, "..", "legacy", "TestSuite"), version);
  writeNew(join(site, doc.out), page);
  classicPages.push([doc.out, page]);
}
for (const g of ["smallcheck", "smallinfo", "smallstop", "smallwarning", "smallxuser"]) {
  writeNew(join(site, "images", g + ".gif"), readFileSync(join(port, "..", "legacy", "TestSuite", "images", g + ".gif")));
}
writeNew(join(site, "disclaimer.html"), disclaimerPage);
writeNew(join(site, "NOTICE.txt"), readFileSync(join(port, "..", "NOTICE")));
writeNew(join(site, "LICENSE.txt"), readFileSync(join(port, "..", "LICENSE")));
if (!html.includes("data-actyra-disclaimer") || !lmsHtml.includes("data-actyra-disclaimer")) throw new Error("Missing modern disclaimer");
writeFileSync(join(site, ".nojekyll"), "");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const problems: string[] = [];
const files = walk(site);
for (const f of files.filter((x) => x.endsWith(".js"))) {
  const js = readFileSync(f, "utf8");
  for (const m of js.matchAll(/(?:import|export)[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
    const spec = m[1] ?? m[2];
    if (spec.endsWith(".ts")) problems.push(`${relative(site, f)} imports ${spec} (.ts not rewritten to .js)`);
    if (spec.startsWith("node:")) problems.push(`${relative(site, f)} imports ${spec} (Node module in browser code)`);
  }
}
// Every link of a page to this site must reach a file that is there, resolved as a browser does from the page's
// own place under the site's path on GitHub Pages: a "../" too many leaves the site, and a page moved without
// its links fixed points at nothing.
const SITE_PATH = "/scorm12-conformance-port/";
for (const [name, page] of [["modern/index.html", html], ["modern/lms.html", lmsHtml], ["disclaimer.html", disclaimerPage], ...classicPages] as const) {
  for (const m of page.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/gi)) {
    const u = m[1];
    if (/^https?:\/\//.test(u) && !u.startsWith("https://github.com/actyra/") && !u.startsWith("https://actyra.com")) problems.push(`${name} loads ${u}`);
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(u)) continue; // another scheme (https:, mailto:, about:, data:), or an anchor on the page
    const to = new URL(u, "https://pages.invalid" + SITE_PATH + name).pathname;
    if (!to.startsWith(SITE_PATH)) { problems.push(`${name} links to ${u}, which is outside the site (${to})`); continue; }
    const file = join(site, decodeURIComponent(to.slice(SITE_PATH.length)), to.endsWith("/") ? "index.html" : "");
    if (!existsSync(file) || statSync(file).isDirectory()) problems.push(`${name} links to ${u}, which the site does not have (${to})`);
  }
  if (/<(?:script|link|img)[^>]+(?:src|href)="https?:/.test(page)) problems.push(`${name} loads a resource from another site`);
  if (page.includes("__VERSION__")) problems.push(`version placeholder left in ${name}`);
}
if (/^\s*(?:import|export)\b/m.test(sw)) problems.push("sw.js has an import/export statement; it must stay a classic script");
try { new Script(sw, { filename: "sw.js" }); /* compiles only; never runs */ } catch (e) { problems.push(`sw.js does not parse as a classic script: ${e instanceof Error ? e.message : String(e)}`); }

if (problems.length) {
  console.error("build-web: FAILED\n  " + problems.join("\n  "));
  process.exit(1);
}
console.log(`build-web: site/ built, version ${version}, ${files.length} files`);
