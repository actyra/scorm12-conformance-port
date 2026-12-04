// Runs probe-bytes.js once per case, each in its own JVM (the static UTF8DataChunk free list
// would otherwise hand a later parse a recycled byte buffer). Prints the results.
// Run: node run-probes.mjs (JJS: a Java 8 jjs, default "jjs" on the PATH)
import { execFileSync } from "node:child_process";
const JJS = process.env.JJS ?? "jjs";
const here = import.meta.dirname.replace(/\\/g, "/");
const JAR = here + "/../../../../legacy/testsuite.jar";
const a = (s) => [...Buffer.from(s, "latin1")];
const u = (s) => [...Buffer.from(s, "utf8")];
const cases = {
  "c3-28": [...a("<a>"), 0xc3, 0x28, ...a("</a>")],
  "lone-80": [...a("<a>"), 0x80, ...a("abc</a>")],
  "trunc3-eof-after-root": [...a("<a/>"), 0xe2, 0x82],
  "trunc3-eof-in-content": [...a("<a>x"), 0xe2, 0x82],
  "bom-latin1-decl": [0xef, 0xbb, 0xbf, ...u('<?xml version="1.0" encoding="ISO-8859-1"?><a>\u00e9</a>')],
  "latin1-decl-e9": [...a('<?xml version="1.0" encoding="ISO-8859-1"?><a>'), 0xe9, ...a("</a>")],
  "supplementary": u('<a b="\u{1F600}">\u{1F600}</a>'),
  "cp1252-decl-80-81": [...a('<?xml version="1.0" encoding="windows-1252"?><a>'), 0x80, 0x81, ...a("</a>")],
  "ascii-decl-e9": [...a('<?xml version="1.0" encoding="US-ASCII"?><a>'), 0xe9, ...a("</a>")],
  "utf8-decl-lowercase": u('<?xml version="1.0" encoding="utf-8"?><a>\u00e9</a>'),
  "decl-utf16": u('<?xml version="1.0" encoding="UTF-16"?><a/>'),
  "decl-unknown": u('<?xml version="1.0" encoding="x-nope"?><a/>'),
  "decl-UTF8": u('<?xml version="1.0" encoding="UTF8"?><a/>'),
  "no-decl-crlf": u("<a>\r\n<b x='1\r\n2'>t\r</b></a>\r\n"),
  "etag-mismatch": u("<a><b></c></a>"),
  "etag-space": u("<a><b></b \r\n ></a>"),
  "cdata-gt": u('<?xml version="1.0" encoding="UTF-8"?>\n<a><![CDATA[a]]>b]]></a>'),
};
let out = "";
for (const [id, bytes] of Object.entries(cases)) {
  const hex = Buffer.from(bytes).toString("hex");
  let r;
  try {
    r = execFileSync(JJS, ["-J-Dfile.encoding=Cp1252", "-cp", JAR, here + "/probe-bytes.js", "--", hex], { encoding: "latin1" });
  } catch (e) {
    r = "PROBE FAILED: " + e.message;
  }
  out += "== " + id + " (" + hex + ")\n" + r.replace(/\r\n/g, "\n");
}
console.log(out);
