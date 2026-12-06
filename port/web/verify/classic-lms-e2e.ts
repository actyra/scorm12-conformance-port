/**
 * The classic view's LMS Run-Time Environment page (site/lms.html), opened in Chrome. The test itself runs
 * in the test console the test courses carry (verified by verify:web-lms-console and the LMS tests); this page is
 * where a tester starts. Checked against the original's own files:
 *   - the top frame's titles are LMSRTETopframe.htm's (legacy/TestSuite/LMSRTE)
 *   - the Instructions, and step 1's text on importing Course I, are LMSRTEInstructions.htm's words
 * and against the built site: each course download is the file the site serves at lms/, byte for byte, and the
 * changes list is lms-courses.json; the front page links here; the two links to the modern view open its LMS page; the version;
 * the page runs no script; no request to another site.
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/classic-lms-e2e.ts   (after build-web)
 */
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "../../mcp/verify/cdp.ts";

const here = dirname(fileURLToPath(import.meta.url));
const port = join(here, "..", "..");
const site = join(port, "site");
const legacy = join(port, "..", "legacy", "TestSuite", "LMSRTE");
const PREFIX = "/scorm12-conformance-port/";
if (!existsSync(join(site, "lms.html"))) {
  console.error("site/ not built (or built without lms.html): run scripts/build-web.ts first");
  process.exit(2);
}

const failures: string[] = [];
function check(cond: boolean, msg: string): void {
  if (!cond) failures.push(msg);
  console.log(`  ${cond ? "ok  " : "FAIL"} ${msg}`);
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".gif": "image/gif", ".ico": "image/x-icon", ".zip": "application/zip", ".json": "application/json",
};
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  if (!path.startsWith(PREFIX)) { res.writeHead(404).end(); return; }
  let file = resolve(site, "." + path.slice(PREFIX.length - 1));
  if (file !== site && !file.startsWith(site + sep)) { res.writeHead(403).end(); return; }
  if (path.endsWith("/")) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404).end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const addr = server.address();
const origin = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
const base = origin + PREFIX;

/** the text of an HTML fragment as a reader sees it: tags dropped, entities read, white space collapsed */
function words(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&reg;/g, "®").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}
const original = readFileSync(join(legacy, "LMSRTEInstructions.htm"), "latin1");
const topframe = readFileSync(join(legacy, "LMSRTETopframe.htm"), "latin1");
/** the original's words between two markers, inclusive */
function between(html: string, from: string, to: string): string {
  const a = html.indexOf(from);
  const b = html.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`the original has no "${from}" ... "${to}"`);
  return words(html.slice(a, b + to.length));
}
const WANT = [
  between(original, "Before beginning this test", "instructions."),
  between(original, "Complete the test using", "conclusion of the test."),
  between(original, "Assure that the ADL test courses", "prior to continuing this step."),
  between(original, "Import the ADL SCORM Test Course I using", "Package now."),
];
const TOP = [between(topframe, "Sharable Content Object Reference Model", "(SCORM&reg;)"), between(topframe, "Conformance Test Suite", "LMS Run-Time Environment Test")];

const b = await launchChrome();
try {
  console.log(`Chrome: ${await b.js<string>("navigator.userAgent")}`);

  // the front page's link
  await b.cdp("Page.navigate", { url: base });
  await b.until<boolean>("document.readyState === 'complete'", "the classic front page");
  const link = await b.js<string | null>(`document.querySelector('a[href="lms.html"]')?.textContent.replace(/\\s+/g, " ").trim() ?? null`);
  check(link === "Learning Management System (LMS) Run-Time Environment Conformance Test", `the front page links to the LMS page (${link})`);
  const leftover = await b.js<number>(`[...document.querySelectorAll(".port-note")].filter((n) => n.textContent.includes("classic view to come")).length`);
  check(leftover === 0, "the front page has no test left without its classic view");

  await b.cdp("Page.navigate", { url: base + "lms.html" });
  await b.until<boolean>("document.readyState === 'complete'", "the classic LMS page");
  const text = await b.js<{ top: string; main: string }>(`({
    top: document.querySelector(".topframe .center").innerText.replace(/\\s+/g, " ").trim(),
    main: document.getElementById("instructions").innerText.replace(/\\s+/g, " ").trim() })`);
  check(TOP.every((t) => text.top.includes(t)), `the top frame's titles are LMSRTETopframe.htm's (${JSON.stringify(TOP)})`);
  const missing = WANT.filter((w) => !text.main.includes(w));
  check(missing.length === 0, `the Instructions and step 1's words are LMSRTEInstructions.htm's${missing.length ? `; missing: ${missing.map((m) => m.slice(0, 60)).join(" | ")}` : ""}`);

  // the downloads: the site's own files, byte for byte
  for (const [id, file] of [["course1", "LMSTestCourse01.zip"], ["course2", "LMSTestCourse02.zip"]] as const) {
    const got = await b.js<{ status: number; sha: string; name: string; dl: boolean }>(`(async () => {
      const a = document.getElementById(${JSON.stringify(id)});
      const r = await fetch(a.href);
      const buf = await r.arrayBuffer();
      const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((x) => x.toString(16).padStart(2, "0")).join("");
      return { status: r.status, sha, name: a.textContent, dl: a.hasAttribute("download") };
    })()`);
    const want = createHash("sha256").update(readFileSync(join(site, "lms", file))).digest("hex");
    check(got.status === 200 && got.sha === want && got.name === file && got.dl, `${file}: the link downloads the site's lms/${file} (${got.status}, ${got.sha.slice(0, 12)})`);
  }
  const json = await b.js<{ status: number; ok: boolean }>(`(async () => { const r = await fetch(document.getElementById("courses-json").href); try { JSON.parse(await r.text()); return { status: r.status, ok: true }; } catch { return { status: r.status, ok: false }; } })()`);
  check(json.status === 200 && json.ok, `the list of changes is the site's lms-courses.json (${json.status})`);
  const current = await b.js<number[]>(`Promise.all([...document.querySelectorAll('a[href="modern/lms.html"]')].map(async (a) => { const r = await fetch(a.href); return (await r.text()).includes(">SCORM 1.2 Course Checker</a> · Test an LMS") ? r.status : -r.status; }))`);
  check(current.length === 2 && current.every((s) => s === 200), `the two links to the modern view open its LMS page (${current.join(",")})`);
  const home = await b.js<number>(`(async () => (await fetch(document.querySelector('.topframe a[href="./"]').href)).status)()`);
  check(home === 200, `Test Suite home works (${home})`);

  const version = await b.js<string>(`document.getElementById("version").textContent`);
  const pkg: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;
  check(version === "v" + pkg, `the page shows the version (${version})`);
  const scripts = await b.js<number>(`document.scripts.length`);
  check(scripts === 0, `the page runs no script: the test runs in the console the courses carry (${scripts})`);
  const foreign = b.requests.filter((u) => !u.startsWith(origin) && !u.startsWith("blob:") && !u.startsWith("data:"));
  check(foreign.length === 0, `no request left this site (${foreign.slice(0, 3).join(", ")})`);
} finally {
  await b.close();
  server.close();
}

if (failures.length) {
  console.error(`\nclassic-lms-e2e: ${failures.length} FAILED`);
  process.exit(1);
}
console.log("\nclassic-lms-e2e: all checks passed");
