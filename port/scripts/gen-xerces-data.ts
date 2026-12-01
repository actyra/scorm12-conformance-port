// Deterministic generator: reads the Xerces-J 1.4.4 Java sources and writes the TS data tables used by
// port/src/cp/xerces (the message bundles, the character tables, SchemaSymbols, MIME2Java, and the four
// XSDs from port/cp/xsd as bytes). The source is Apache's release
// Xerces-J-src.1.4.4.zip (https://archive.apache.org/dist/xml/xerces-j/, SHA256
// a5701c465f8728e92d2911a54041445ebb7212f2d21683228577e76bce19dc1d), unpacked anywhere.
// Re-run from port/: node --experimental-strip-types --no-warnings scripts/gen-xerces-data.ts <unpacked>/xerces-1_4_4/src/org/apache/xerces/
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const arg = process.argv[2];
if (arg === undefined) throw new Error("usage: gen-xerces-data.ts <path to org/apache/xerces/ in the unpacked source>");
const SRC = arg.split("\\").join("/").replace(/\/?$/, "/");
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "cp", "xerces") + "/";

const header = (paths: string[]) =>
  "/**\n" +
  paths.map((p) => ` * Translated from Apache Xerces-J 1.4.4 (${p}), Apache Software License 1.1.\n`).join("") +
  " * Copyright (c) 1999-2001 The Apache Software Foundation.\n *\n" +
  " * GENERATED from the Java source by port/scripts/gen-xerces-data.ts; the values are the Java literals verbatim.\n */\n";

/** Remove // and block comments, leaving string and char literals intact. */
function stripComments(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (s[j] !== c) j += s[j] === "\\" ? 2 : 1;
      out += s.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && s[i + 1] === "/") {
      while (i < s.length && s[i] !== "\n") i++;
    } else if (c === "/" && s[i + 1] === "*") {
      const j = s.indexOf("*/", i + 2);
      out += " ";
      i = j + 2;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function javaUnescape(lit: string): string {
  // lit includes the quotes
  const body = lit.slice(1, -1);
  let out = "";
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c !== "\\") { out += c; continue; }
    const n = body[++i]!;
    if (n === "n") out += "\n";
    else if (n === "t") out += "\t";
    else if (n === "r") out += "\r";
    else if (n === "b") out += "\b";
    else if (n === "f") out += "\f";
    else if (n === '"' || n === "'" || n === "\\") out += n;
    else if (n === "u") { while (body[i + 1] === "u") i++; out += String.fromCharCode(parseInt(body.slice(i + 1, i + 5), 16)); i += 4; }
    else if (/[0-7]/.test(n)) { let k = i; while (k < i + 3 && /[0-7]/.test(body[k]!)) k++; out += String.fromCharCode(parseInt(body.slice(i, k), 8)); i = k - 1; }
    else throw new Error("escape \\" + n);
  }
  return out;
}

/** The {...} initializer body following `name[] = {` or `name = {`. */
function arrayBody(src: string, name: string): string {
  const re = new RegExp("\\b" + name + "\\s*(\\[\\s*\\])*\\s*=\\s*(new\\s+\\w+\\s*\\[\\s*\\]\\s*)?\\{");
  const m = re.exec(src);
  if (!m) throw new Error("no array " + name);
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  while (depth > 0) {
    const c = src[i]!;
    if (c === '"') { i++; while (src[i] !== '"') i += src[i] === "\\" ? 2 : 1; }
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    i++;
  }
  return src.slice(start, i - 1);
}

function numbers(body: string): number[] {
  return body.split(",").map((t) => t.trim()).filter((t) => t !== "").map((t) => {
    const v = t.startsWith("0x") || t.startsWith("0X") ? parseInt(t, 16) : parseInt(t, 10);
    if (Number.isNaN(v) || !/^(0[xX][0-9a-fA-F]+|\d+)$/.test(t)) throw new Error("bad number " + t);
    return v;
  });
}

/** String literals, with + concatenation, in order; each element of a String[] initializer. */
function stringList(body: string): string[] {
  const out: string[] = [];
  const re = /"(?:[^"\\]|\\.)*"(?:\s*\+\s*"(?:[^"\\]|\\.)*")*/g;
  for (const m of body.matchAll(re)) {
    out.push(m[0].match(/"(?:[^"\\]|\\.)*"/g)!.map(javaUnescape).join(""));
  }
  return out;
}

/** {"key", "value"} pairs of a ListResourceBundle contents array. */
function pairs(body: string): [string, string][] {
  const out: [string, string][] = [];
  const re = /\{\s*("(?:[^"\\]|\\.)*"(?:\s*\+\s*"(?:[^"\\]|\\.)*")*)\s*,\s*("(?:[^"\\]|\\.)*"(?:\s*\+\s*"(?:[^"\\]|\\.)*")*)\s*\}/g;
  for (const m of body.matchAll(re)) {
    const cat = (x: string) => x.match(/"(?:[^"\\]|\\.)*"/g)!.map(javaUnescape).join("");
    out.push([cat(m[1]!), cat(m[2]!)]);
  }
  return out;
}

/**
 * All `NAME = <int>` constants inside `public static final int` declaration lists. A value of
 * `counter++` / `counter` (DatatypeMessageProvider) is the running value of `private static int counter = 0`.
 */
function intConstants(src: string): [string, number][] {
  const out: [string, number][] = [];
  const re = /public\s+static\s+final\s+int\s+([^;]+);/g;
  let counter = 0;
  for (const m of src.matchAll(re)) {
    for (const part of m[1]!.split(",")) {
      const mm = /^\s*(\w+)\s*=\s*(\d+)\s*$/.exec(part);
      if (mm) {
        out.push([mm[1]!, Number(mm[2])]);
        continue;
      }
      const mc = /^\s*(\w+)\s*=\s*counter(\+\+)?\s*$/.exec(part);
      if (!mc) throw new Error("bad const " + part);
      out.push([mc[1]!, mc[2] === "++" ? counter++ : counter]);
    }
  }
  return out;
}

const js = (v: string) => JSON.stringify(v);

// ---- XMLCharacterProperties
{
  const path = "utils/XMLCharacterProperties.java";
  const src = stripComments(readFileSync(SRC + path, "utf8"));
  const names = ["fgAsciiXDigitChar", "fgAsciiAlphaChar", "fgAsciiEncNameChar", "fgAsciiPubidChar", "fgAsciiInitialNameChar",
    "fgAsciiNameChar", "fgAsciiInitialNCNameChar", "fgAsciiNCNameChar", "fgAsciiCharData", "fgAsciiWSCharData",
    "fgCharDataRanges", "fgInitialNameCharRanges", "fgNameCharRanges"];
  let ts = header(["src/org/apache/xerces/" + path + ": the table literals"]);
  for (const n of names) {
    const v = numbers(arrayBody(src, n));
    if (n.startsWith("fgAscii") && v.length !== 128) throw new Error(n + " length " + v.length);
    ts += `export const ${n}: readonly number[] = [${v.join(",")}];\n`;
  }
  writeFileSync(OUT + "XMLCharacterPropertiesTables.ts", ts);
  console.log("charprops ok");
}

// ---- message providers (utils/*Messages.java: codes and keys; msg/*Messages.java: the bundle)
function messages(utilsPath: string, msgPath: string, contentsName: string, outName: string) {
  const u = stripComments(readFileSync(SRC + utilsPath, "utf8"));
  const m = stripComments(readFileSync(SRC + msgPath, "utf8"));
  const consts = intConstants(u);
  const keys = stringList(arrayBody(u, "fgMessageKeys"));
  const bundle = pairs(arrayBody(m, contentsName));
  const seen = new Map<string, string>();
  const dups: string[] = [];
  for (const [k, v] of bundle) { if (seen.has(k)) dups.push(k); seen.set(k, v); }
  const missing = keys.filter((k) => !seen.has(k));
  let ts = header(["src/org/apache/xerces/" + utilsPath + ": the code constants and fgMessageKeys",
    "src/org/apache/xerces/" + msgPath + ": the " + contentsName + " bundle"]);
  ts += "\n// codes\n";
  for (const [n, v] of consts) ts += `export const ${n} = ${v};\n`;
  ts += `\nexport const fgMessageKeys: readonly string[] = [\n${keys.map((k) => "  " + js(k)).join(",\n")},\n];\n`;
  ts += `\n/** ListResourceBundle contents in source order (a later duplicate key wins, as in the bundle's HashMap). */\n`;
  ts += `export const CONTENTS: readonly (readonly [string, string])[] = [\n${bundle.map(([k, v]) => `  [${js(k)}, ${js(v)}]`).join(",\n")},\n];\n`;
  writeFileSync(OUT + outName, ts);
  console.log(outName, "consts", consts.length, "keys", keys.length, "bundle", bundle.length, "dups", dups, "keys missing from bundle", missing);
}
messages("utils/XMLMessages.java", "msg/XMLMessages.java", "CONTENTS", "XMLMessagesData.ts");
messages("utils/ImplementationMessages.java", "msg/ImplementationMessages.java", "CONTENTS", "ImplementationMessagesData.ts");
messages("validators/schema/SchemaMessageProvider.java", "msg/SchemaMessages.java", "CONTENTS", "SchemaMessagesData.ts");

// ---- the four controlling XSDs (port/cp/xsd, checked against its SHA256SUMS): the bytes the original's
// working directory held, for the translated parser to read through file: URLs
{
  const { createHash } = await import("node:crypto");
  const xsdDir = join(dirname(fileURLToPath(import.meta.url)), "..", "cp", "xsd") + "/";
  const sums = readFileSync(xsdDir + "SHA256SUMS", "utf8").trim().split(/\r?\n/).map((l) => l.split(/\s+/) as [string, string]);
  let ts = "/**\n * The four XSDs the original's installer put in its working directory (port/cp/xsd), as bytes.\n" +
    " * GENERATED by port/scripts/gen-xerces-data.ts from port/cp/xsd; each file's SHA-256 is checked against SHA256SUMS.\n */\n" +
    "export const DESKTOP_XSD_BASE64: Readonly<Record<string, string>> = {\n";
  for (const [sum, name] of sums) {
    const bytes = readFileSync(xsdDir + name);
    if (createHash("sha256").update(bytes).digest("hex") !== sum) throw new Error("SHA-256 mismatch for " + name);
    ts += `  ${js(name)}: ${js(bytes.toString("base64"))},\n`;
  }
  ts += "};\n";
  writeFileSync(OUT + "DesktopXsdData.ts", ts);
  console.log("xsd", sums.length);
}

// ---- validators/schema/SchemaSymbols.java: every `public static final String|short|int NAME = literal;`
{
  const path = "validators/schema/SchemaSymbols.java";
  const src = readFileSync(SRC + path, "utf8");
  let ts = header(["src/org/apache/xerces/" + path + ": every constant, in source order"]);
  let n = 0;
  for (const l of src.split(/\r?\n/)) {
    const m = /^\s*public\s+static\s+final\s+(String|short|int)\s+(\w+)\s*=\s*(.*?)\s*;\s*(\/\/.*)?$/.exec(l);
    if (!m) continue;
    const lit = m[3]!;
    if (m[1] === "String" ? !/^"(?:[^"\\]|\\.)*"$/.test(lit) : !/^-?(0x[0-9a-fA-F]+|\d+)$/.test(lit)) throw new Error("bad literal " + l);
    ts += `export const ${m[2]} = ${m[1] === "String" ? js(javaUnescape(lit)) : lit};\n`;
    n++;
  }
  if (n !== (src.match(/static\s+final/g) ?? []).length) throw new Error("SchemaSymbols: not every constant matched");
  writeFileSync(OUT + "schema/SchemaSymbols.ts", ts);
  console.log("SchemaSymbols", n);
}
messages("validators/datatype/DatatypeMessageProvider.java", "msg/DatatypeMessages.java", "CONTENTS", "DatatypeMessagesData.ts");

// ---- readers/MIME2Java.java: the two <clinit> tables, every put in source order (Hashtable.put of an
// existing key replaces the value, as Map.set does), plus convert()
{
  const path = "readers/MIME2Java.java";
  const java = readFileSync(SRC + path, "latin1");
  const body = java.slice(java.indexOf("static {"), java.indexOf("private MIME2Java()"));
  const re = /^\s*(s_enchash|s_revhash)\.put\(\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\);/gm;
  const enc: [string, string][] = [];
  const rev: [string, string][] = [];
  for (const m of body.matchAll(re)) (m[1] === "s_enchash" ? enc : rev).push([m[2]!, m[3]!]);
  // every put line in the block must have matched
  const putLines = body.split("\n").filter((l) => /\.put\(/.test(l) && !/^\s*\/\//.test(l)).length;
  if (putLines !== enc.length + rev.length) throw new Error(`MIME2Java: matched ${enc.length + rev.length} of ${putLines} put lines`);
  const fmt = (pairs: [string, string][]) => pairs.map(([k, v]) => `  [${js(k)}, ${js(v)}],`).join("\n");
  const ts =
    "/**\n" +
    ` * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/${path}), Apache Software License 1.1.\n` +
    " * Copyright (c) 1999-2001 The Apache Software Foundation.\n *\n" +
    " * The static initializer's two tables, every put in source order (a repeated key keeps the last value,\n" +
    " * as Hashtable.put does), and convert(). The tables are only looked up, never enumerated, so a Map stands\n" +
    " * for the Hashtable. reverse() never ran (cp-xerces-coverage.txt) and is left out; s_revhash is kept\n" +
    " * because <clinit> builds it. Includes the Java's own quirks (the mixed-case \"MS_Kanji\" key, which\n" +
    " * convert's toUpperCase can never produce).\n *\n" +
    ` * GENERATED from the Java source by port/scripts/gen-xerces-data.ts: ${enc.length} s_enchash puts and ${rev.length} s_revhash puts.\n` +
    " */\n\n" +
    `const s_enchash = new Map<string, string>([\n${fmt(enc)}\n]);\n\n` +
    "/** built by <clinit>; only reverse(), which is not translated, reads it */\n" +
    `export const s_revhash = new Map<string, string>([\n${fmt(rev)}\n]);\n\n` +
    "/** convert(String): the Java encoding name for an IANA name, or null. A null argument is a NullPointerException in Java. */\n" +
    "export function convert(mimeCharsetName: string): string | null {\n" +
    "  return s_enchash.get(mimeCharsetName.toUpperCase()) ?? null;\n" +
    "}\n";
  writeFileSync(OUT + "MIME2Java.ts", ts);
  console.log("MIME2Java", enc.length, rev.length);
}
