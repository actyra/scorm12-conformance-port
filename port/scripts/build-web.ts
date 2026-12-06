/**
 * Builds the static in-browser checker into port/site/ (what GitHub Pages serves).
 *
 *   site/index.html        web/index.html with the package version filled in
 *   site/sw.js             the course-serving service worker, at the site root so its scope covers course/
 *   site/web, site/mcp, site/src   the compiled checker and the ported suite (tsc -p tsconfig.web.json)
 *   site/favicon.ico, icon-192.png, icon-512.png, .nojekyll
 *
 * Fails if any emitted module still imports a .ts file or anything from node:, or if the page would
 * load anything from another site. Usage: node --experimental-strip-types --no-warnings scripts/build-web.ts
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

rmSync(site, { recursive: true, force: true });
const tsc = join(port, "node_modules", "typescript", "bin", "tsc");
execFileSync(process.execPath, [existsSync(tsc) ? tsc : join(port, "node_modules", ".bin", "tsc"), "-p", join(port, "tsconfig.web.json")], { stdio: "inherit" });

// The worker is registered as a classic script (the widest browser support), but tsc marks every
// file of an ESM package as a module and appends "export {};", a syntax error in a classic worker.
renameSync(join(site, "web", "sw.js"), join(site, "sw.js"));
const sw = readFileSync(join(site, "sw.js"), "utf8").replace(/\nexport \{\};\s*$/, "\n");
writeFileSync(join(site, "sw.js"), sw);
const html = readFileSync(join(port, "web", "index.html"), "utf8").replaceAll("__VERSION__", version);
writeFileSync(join(site, "index.html"), html);
const lmsHtml = readFileSync(join(port, "web", "lms.html"), "utf8").replaceAll("__VERSION__", version);
writeFileSync(join(site, "lms.html"), lmsHtml);
// ADL's LMS test courses, rebuilt for today's browsers (scripts/build-lms-courses.ts)
const { buildCourses } = await import("./build-lms-courses.ts");
await buildCourses(join(site, "lms"));
// the port's own course with the two checks ADL's test does not make (scripts/build-lms-extra.ts)
const { writeExtraCourse } = await import("./build-lms-extra.ts");
writeExtraCourse(join(site, "lms"));
for (const icon of ["favicon.ico", "icon-192.png", "icon-512.png"]) copyFileSync(join(port, "web", "icons", icon), join(site, icon));
// the classic view: the pages, their stylesheet, and the original's five log icons (legacy/TestSuite/images)
mkdirSync(join(site, "classic", "images"), { recursive: true });
const classicPages: [string, string][] = [];
for (const name of readdirSync(join(port, "web", "classic"))) {
  if (name.endsWith(".html")) {
    const page = readFileSync(join(port, "web", "classic", name), "utf8").replaceAll("__VERSION__", version);
    writeFileSync(join(site, "classic", name), page);
    classicPages.push(["classic/" + name, page]);
  } else if (name.endsWith(".css")) copyFileSync(join(port, "web", "classic", name), join(site, "classic", name));
}
// ADL's About pages and Conformance Matrix (scripts/classic-docs.ts), and their stylesheet, unchanged
copyFileSync(join(port, "..", "legacy", "TestSuite", "css", "About.css"), join(site, "classic", "about.css"));
for (const doc of CLASSIC_DOCS) {
  const page = classicDoc(doc, join(port, "..", "legacy", "TestSuite"), version);
  writeFileSync(join(site, "classic", doc.out), page);
  classicPages.push(["classic/" + doc.out, page]);
}
for (const g of ["smallcheck", "smallinfo", "smallstop", "smallwarning", "smallxuser"]) {
  copyFileSync(join(port, "..", "legacy", "TestSuite", "images", g + ".gif"), join(site, "classic", "images", g + ".gif"));
}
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
for (const [name, page] of [["index.html", html], ["lms.html", lmsHtml], ...classicPages] as const) {
  for (const m of page.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/g)) {
    const u = m[1];
    if (/^https?:\/\//.test(u) && !u.startsWith("https://github.com/actyra/") && !u.startsWith("https://actyra.com")) problems.push(`${name} loads ${u}`);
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
