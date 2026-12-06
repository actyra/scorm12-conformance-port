/**
 * The classic view's documentation pages: ADL's About pages and Conformance Matrix (legacy/TestSuite), made
 * servable by a fixed list of changes, each named below. The words stay ADL's; web/verify/classic-docs-e2e.ts
 * compares each page's text with the original's as Chrome shows it with ADL's own About.js running.
 *
 * The transform fails closed: any script, image, frame, link or source it was not told about stops the build,
 * so a change to a source page cannot pass through unnoticed.
 *
 *   - scripts: About.js only wrote fixed version strings (displayVersion, displayScormVersion,
 *     displayTestsuiteVersion); each call is replaced by the string it wrote, read from legacy About.js. Script
 *     blocks holding only a comment (the file header, with ADL's license) become HTML comments. The About.js
 *     include is dropped.
 *   - ADL's logo is left out (the port is not ADL's product).
 *   - the Certification.htm frame becomes the certification note's own words, as on the classic front page.
 *   - links: every link is mapped to its page in the classic view; links to pages that no longer exist (an MSDN
 *     article, ADL's own site) keep their words and lose the link.
 *   - About.css is served unchanged as about.css, next to classic.css (the port's notes and version).
 *   - a note at the top says what was changed; the version sits at the bottom right, as on every page.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface DocPage {
  /** the original, under legacy/TestSuite */
  source: string;
  /** the page in site/classic */
  out: string;
}

export const CLASSIC_DOCS: DocPage[] = [
  { source: "About.htm", out: "about.html" },
  { source: "ConformanceMatrix.htm", out: "conformance-matrix.html" },
  { source: "metadata/MetaDataAbout.htm", out: "md-about.html" },
  { source: "contentpackage/ContentPackageAbout.htm", out: "cp-about.html" },
  { source: "scoRTE/SCORTEAbout.htm", out: "sco-about.html" },
  { source: "LMSRTE/LMSRTEAbout.htm", out: "lms-about.html" },
];

const DEAD = null;
/** every link the six pages hold, as written (the originals mixed case and used backslashes: Windows read them) */
const LINKS: Record<string, string | null> = {
  "ConformanceMatrix.htm": "conformance-matrix.html",
  "../ConformanceMatrix.htm": "conformance-matrix.html",
  "..\\ConformanceMatrix.htm": "conformance-matrix.html",
  "lmsrte\\lmsrteabout.htm": "lms-about.html",
  "scorte\\scorteabout.htm": "sco-about.html",
  "metadata\\MetaDataAbout.htm": "md-about.html",
  "contentpackage\\ContentPackageAbout.htm": "cp-about.html",
  "#APIFunctions": "#APIFunctions",
  "http://msdn.microsoft.com/workshop/Author/om/xframe_scripting_security.asp": DEAD,
  "http://www.adlnet.org": DEAD, // the ADL Initiative has been sunset; its site is gone
};

export const CERTIFICATION_NOTE =
  "Certification Note: Successful outcome of this test does not constitute ADL Certification unless an ADL Certified Auditor conducted the test.";

/** the strings ADL's About.js wrote, read from it (isAuditorVersion must be false: this is the Self Test) */
export function aboutJsStrings(legacyTestSuite: string): Record<string, string> {
  const js = readFileSync(join(legacyTestSuite, "css", "About.js"), "latin1");
  const read = (name: string): string => {
    const m = new RegExp(`var ${name} = (?:"([^"]*)"|(true|false));`).exec(js);
    if (m === null) throw new Error(`About.js: no var ${name}`);
    return m[1] ?? m[2]!;
  };
  if (read("isAuditorVersion") !== "false") throw new Error("About.js: isAuditorVersion is not false");
  const version = read("version");
  return {
    displayVersion: version,
    displayScormVersion: read("scormVersion"),
    displayTestsuiteVersion: version + " (Self Test)",
  };
}

/** one original page, made servable; throws on anything not listed above */
export function classicDoc(page: DocPage, legacyTestSuite: string, version: string): string {
  const bytes = readFileSync(join(legacyTestSuite, page.source));
  const bad = bytes.findIndex((b) => b > 0x7e || (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d));
  if (bad >= 0) throw new Error(`${page.source}: byte 0x${bytes[bad]!.toString(16)} at ${bad} is not plain ASCII text`);
  const strings = aboutJsStrings(legacyTestSuite);
  const fail = (what: string): never => {
    throw new Error(`${page.source}: ${what}`);
  };
  let html = bytes.toString("latin1");

  // the commented-out fallback for the certification frame (ContentPackageAbout.htm): never shown
  html = html.replace(/<!--\s*<object data="Certification\.htm">[\s\S]*?<\/object>\s*-->/, "");

  // scripts
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_all, attrs: string, body: string) => {
    const src = /\bsrc="([^"]*)"/.exec(attrs)?.[1];
    if (src !== undefined) {
      if ((src === "css/About.js" || src === "../css/About.js") && body.trim() === "") return "";
      return fail(`a script from ${src}`);
    }
    const call = /^(display(?:Version|ScormVersion|TestsuiteVersion))\(\);$/.exec(body.trim());
    if (call !== null) return strings[call[1]!]!;
    // only comments: /* ... */ blocks and // lines, nothing else once they are removed
    if (body.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").trim() === "") {
      if (body.includes("-->") || body.includes("--!>")) return fail("a script comment that would end an HTML comment early");
      return "<!--" + body + "-->";
    }
    return fail(`a script that does more than write a version string: ${body.trim().slice(0, 80)}`);
  });
  if (/<script\b/i.test(html)) fail("a script the transform did not read");

  // ADL's logo
  html = html.replace(/<img alt="ADL Logo" src="(?:\.\.\/)+images\/adl_tm_140x90\.jpg" \/>/, "");
  if (/<img\b/i.test(html)) fail("an image other than ADL's logo");

  // the certification frame
  html = html.replace(/<iframe src="(?:\.\.\/)?Certification\.htm"[^>]*>\s*<\/iframe>/, `<div class="certification"><div>${CERTIFICATION_NOTE}</div></div>`);
  if (/<(?:iframe|frame|object|embed|applet|form)\b/i.test(html)) fail("a frame, object, applet or form the transform did not read");

  // head: the page's character set, the stylesheets, the icon
  html = html.replace(/<meta http-equiv="Content-Type" content="text\/html; charset=windows-1252" \/>\s*/, "");
  html = html.replace(/<link rel="stylesheet" href="(?:\.\.\/)?css\/About\.css" type="text\/css" \/>/, () =>
    '<link rel="stylesheet" href="about.css" type="text/css" />\n      <link rel="stylesheet" href="classic.css" type="text/css" />\n      <link rel="icon" href="../favicon.ico" sizes="any" />');
  if ((html.match(/<link\b/gi) ?? []).length !== 3) fail("a stylesheet other than About.css");
  if (!/<head>/.test(html)) fail("no <head>");
  html = html.replace("<head>", '<head>\n      <meta charset="utf-8" />');

  // links
  html = html.replace(/<a\b([^>]*?)\s+href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi, (_all, before: string, href: string, after: string, text: string) => {
    if (!(href in LINKS)) return fail(`a link to ${href}`);
    const to = LINKS[href];
    if (to === null) return `<span class="was-link" title="ADL's page linked here to ${href}, which no longer exists">${text}</span>`;
    return `<a${before} href="${to}"${after}>${text}</a>`;
  });
  for (const m of html.matchAll(/\b(?:href|src|data)="([^"]*)"/gi)) {
    const ok = ["about.css", "classic.css", "../favicon.ico"].includes(m[1]!) || Object.values(LINKS).includes(m[1]!);
    if (!ok) fail(`a reference to ${m[1]} the transform did not map`);
  }

  // the port's note and the version
  const note =
    '<p class="port-note" id="port-doc-note">ADL\'s page, from the SCORM 1.2 Conformance Test Suite 1.2.7, in its own words. ' +
    "Ported (not ADL's product): ADL's logo is left out; the version lines its script wrote are written in; " +
    "the certification note is shown in place of its frame; links point to the pages of this classic view, and a link to a page that no longer exists is kept as text. " +
    'The original is in this project\'s repository: legacy/TestSuite/' + page.source + ".</p>";
  if (!/<body\b[^>]*>/.test(html) || !/<\/body>/.test(html)) fail("no <body> or </body>");
  html = html.replace(/<body\b([^>]*)>/, (_b, attrs: string) => `<body class="about"${attrs}>\n      ${note}`);
  html = html.replace("</body>", `   <div id="version">v${version}</div>\n   </body>`);
  return html;
}
