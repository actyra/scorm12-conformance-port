/**
 * scripts/classic-docs.ts fails closed: each of ADL's six pages transforms as it is, and a page changed in any way
 * the transform was not told about (a script that does more than write a version, a link or image it does not
 * know, a frame, a byte that is not plain text, an Auditor build of About.js) stops the build instead of passing
 * through. Each case edits a copy of the original in a temporary folder.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CLASSIC_DOCS, classicDoc, aboutJsStrings } from "../scripts/classic-docs.ts";

const legacy = new URL("../../legacy/TestSuite/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

test("each of the six pages transforms, with no script, image or frame left", () => {
  for (const doc of CLASSIC_DOCS) {
    const html = classicDoc(doc, legacy, "0.0.0");
    assert.doesNotMatch(html, /<script\b|<img\b|<iframe\b|<object\b/i, doc.source);
    assert.match(html, /<div id="version">v0\.0\.0<\/div>/, doc.source);
  }
});

test("the version strings are About.js's, for the Self Test", () => {
  assert.deepEqual(aboutJsStrings(legacy), { displayVersion: "Version 1.2.7", displayScormVersion: "Version 1.2", displayTestsuiteVersion: "Version 1.2.7 (Self Test)" });
});

/** runs the transform on About.htm with one change made to it (or to About.js) in a copy of the folder */
function withChange(file: "About.htm" | "css/About.js", change: (text: string) => string): () => string {
  return () => {
    const dir = mkdtempSync(join(tmpdir(), "classic-docs-"));
    try {
      cpSync(join(legacy, "About.htm"), join(dir, "About.htm"));
      cpSync(join(legacy, "css", "About.js"), join(dir, "css", "About.js"), { recursive: true });
      const p = join(dir, file);
      const before = readFileSync(p, "latin1");
      const after = change(before);
      assert.notEqual(after, before, "the change must change the file");
      writeFileSync(p, after, "latin1");
      return classicDoc({ source: "About.htm", out: "about.html" }, dir, "0.0.0");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

const CASES: [string, "About.htm" | "css/About.js", (t: string) => string, RegExp][] = [
  ["a script that does more than write a version", "About.htm", (t) => t.replace("displayScormVersion();</script>", "displayScormVersion(); alert(1);</script>"), /does more than write a version/],
  ["a script from another file", "About.htm", (t) => t.replace('src="css/About.js"', 'src="css/Other.js"'), /a script from css\/Other\.js/],
  ["a link the transform does not know", "About.htm", (t) => t.replace('href="ConformanceMatrix.htm"', 'href="Unknown.htm"'), /a link to Unknown\.htm/],
  ["an image other than ADL's logo", "About.htm", (t) => t.replace("<body>", '<body><img src="x.gif" />'), /an image other than ADL's logo/],
  ["a frame other than the certification note's", "About.htm", (t) => t.replace("<body>", '<body><iframe src="x.htm"></iframe>'), /a frame, object, applet or form/],
  ["a byte that is not plain text", "About.htm", (t) => t.replace("<body>", "<body>é"), /is not plain ASCII text/],
  ["a stylesheet other than About.css", "About.htm", (t) => t.replace("</head>", '<link rel="stylesheet" href="x.css" /></head>'), /a stylesheet other than About\.css/],
  ["an Auditor build of About.js", "css/About.js", (t) => t.replace("var isAuditorVersion = false;", "var isAuditorVersion = true;"), /isAuditorVersion is not false/],
];
for (const [name, file, change, why] of CASES) {
  test(`fails closed: ${name}`, () => {
    assert.throws(withChange(file, change), why);
  });
}

test("the unchanged copy transforms (the cases above fail for their change, not the copy)", () => {
  assert.doesNotThrow(withChange("About.htm", (t) => t.replace("<body>", "<body> ")));
});
