/**
 * Coverage of oracle/md-golden.json against the message texts of the original Meta-data test.
 *
 * Reads the decompiled sources of org.adl.testsuite.metadata (MetaDataDriver, MetaDataDOMParser,
 * MetadataUtil and rules/*), finds every message call, and turns its text argument into a pattern:
 *   setMessage(type, where, TEXT)    the text reaches _MD_Log.htm through MetaDataDriver.reportMessages,
 *                                    which applies makeReadyForPrint, so literal parts are escaped the same way
 *   logMessage(type, TEXT, writer)   written to _MD_Log.htm as is
 *   writeMsg(type, TEXT)             sent to the on-screen log (golden "applet"), as is
 * A text is a "+" chain of Java string literals and expressions; each expression becomes a wildcard.
 * Calls whose text has no literal part (the setMessage declarations, the pass-through in reportMessages)
 * are not messages and are skipped. Identical patterns from several call sites count as one message.
 *
 * For each message the report gives the first golden case (in corpus order) whose log holds it, and
 * lists the messages no case reaches. It also checks the golden run itself: every record has a log or
 * a TIMEOUT, no case threw anything else out of the harness, exactly two cases are TIMEOUT, and all
 * four test types are present.
 *
 * Usage: node --experimental-strip-types --no-warnings oracle/md-coverage.ts <decompiled metadata dir> [golden.json] [--all]
 *   --all   print every message, not only the unreached ones
 * Exit code 1 when a golden check fails; unreached messages alone do not fail the run.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { MdGolden } from "./md-oracle-run.ts";

type Kind = "setMessage" | "logMessage" | "writeMsg";
/** Which argument holds the text. */
const TEXT_ARG: Record<Kind, number> = { setMessage: 2, logMessage: 1, writeMsg: 1 };

export interface Template {
  kind: Kind;
  /** the text argument as written in the source */
  source: string;
  /** literal parts and wildcards, in order */
  parts: (string | null)[];
  sites: string[];
}

/** MetaDataDriver.makeReadyForPrint, in its order. */
export function makeReadyForPrint(s: string): string {
  return s
    .split("&").join("&amp;")
    .split('"').join("&quot;")
    .split("<").join("&lt;")
    .split(">").join("&gt;")
    .split("[").join("&#91;")
    .split("]").join("&#93;")
    .split("'").join("&#39;")
    .split("\\").join("\\\\");
}

function javaFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir).sort()) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...javaFiles(p));
    else if (e.endsWith(".java")) out.push(p);
  }
  return out;
}

/** Reads a Java string literal starting at `at` (a double quote); returns its value and the index after it. */
function readString(src: string, at: number): [string, number] {
  let v = "";
  let i = at + 1;
  while (src[i] !== '"') {
    if (i >= src.length) throw new Error("unterminated string literal");
    if (src[i] === "\\") {
      const c = src[i + 1]!;
      const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", '"': '"', "'": "'", "\\": "\\" };
      if (c === "u") { v += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 6; continue; }
      if (!(c in map)) throw new Error(`unknown escape \\${c}`);
      v += map[c]; i += 2; continue;
    }
    v += src[i]; i++;
  }
  return [v, i + 1];
}

/** Splits the argument list that starts after "(" at `at`; returns the raw argument texts. */
function readArgs(src: string, at: number): string[] {
  const args: string[] = [];
  let depth = 0, start = at, i = at;
  for (;;) {
    const c = src[i];
    if (c === undefined) throw new Error("unterminated call");
    if (c === '"') { i = readString(src, i)[1]; continue; }
    if (c === "'") { i = src.indexOf("'", src[i + 1] === "\\" ? i + 3 : i + 2) + 1; continue; }
    if (c === "(") depth++;
    else if (c === ")") { if (depth === 0) { args.push(src.slice(start, i).trim()); return args; } depth--; }
    else if (c === "," && depth === 0) { args.push(src.slice(start, i).trim()); start = i + 1; }
    i++;
  }
}

/** A "+" chain: string literals stay literal, anything else becomes a wildcard (null). */
function parseChain(expr: string): (string | null)[] {
  const parts: (string | null)[] = [];
  let depth = 0, i = 0, start = 0;
  const flush = (end: number) => {
    const t = expr.slice(start, end).trim();
    if (t.length === 0) return;
    if (t[0] === '"') {
      const [v, after] = readString(t, 0);
      if (after === t.length) { parts.push(v); return; }
    }
    if (parts[parts.length - 1] !== null) parts.push(null);
  };
  while (i < expr.length) {
    const c = expr[i]!;
    if (c === '"') { i = readString(expr, i)[1]; continue; }
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "+" && depth === 0) { flush(i); start = i + 1; }
    i++;
  }
  flush(expr.length);
  return parts;
}

export function extractTemplates(dir: string): Template[] {
  const byKey = new Map<string, Template>();
  for (const file of javaFiles(dir)) {
    const src = readFileSync(file, "utf8");
    const re = /\b(setMessage|logMessage|writeMsg)\s*\(/g;
    for (let m = re.exec(src); m; m = re.exec(src)) {
      const kind = m[1] as Kind;
      const line = src.slice(0, m.index).split("\n").length;
      const args = readArgs(src, m.index + m[0].length);
      const text = args[TEXT_ARG[kind]];
      if (text === undefined) continue;
      const parts = parseChain(text);
      const literal = parts.filter((p): p is string => p !== null).join("");
      if (literal.trim().length === 0) continue; // declarations, pass-throughs, blank spacer lines
      const key = `${kind}\u0000${JSON.stringify(parts)}`;
      const site = `${relative(dir, file).replace(/\\/g, "/")}:${line}`;
      const t = byKey.get(key);
      if (t) t.sites.push(site);
      else byKey.set(key, { kind, source: text, parts, sites: [site] });
    }
  }
  return [...byKey.values()];
}

const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The pattern a template's message has in the golden record. */
export function templateRegex(t: Template): RegExp {
  const body = t.parts.map((p) => (p === null ? "[^\\n]*?" : reEsc(t.kind === "setMessage" ? makeReadyForPrint(p) : p))).join("");
  if (t.kind === "writeMsg") return new RegExp(`^${body}$`);
  // every _MD_Log.htm line is "<prefix>&nbsp;&nbsp;&nbsp;TEXT</font><br>"
  return new RegExp(`&nbsp;&nbsp;&nbsp;${body}</font><br>$`, "m");
}

export function hits(t: Template, g: MdGolden, re = templateRegex(t)): boolean {
  if (t.kind === "writeMsg") return g.applet.some(([, msg]) => re.test(msg));
  return g.mdLog !== null && re.test(g.mdLog);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => a !== "--all");
  const all = process.argv.includes("--all");
  const dir = args[0];
  if (!dir) { console.error("usage: md-coverage.ts <decompiled metadata dir> [golden.json] [--all]"); process.exit(2); }
  const goldenPath = args[1] ?? join(dirname(fileURLToPath(import.meta.url)), "md-golden.json");
  const golden = JSON.parse(readFileSync(goldenPath, "utf8")) as MdGolden[];
  const templates = extractTemplates(dir);

  // ---- checks on the golden run
  const problems: string[] = [];
  const timeouts = golden.filter((g) => g.thr === "TIMEOUT").map((g) => g.id);
  const thrown = golden.filter((g) => g.thr !== null && g.thr !== "TIMEOUT");
  for (const g of thrown) problems.push(`${g.id}: harness caught ${g.thr}`);
  if (timeouts.length !== 2) problems.push(`expected exactly 2 TIMEOUT cases, found ${timeouts.length}: ${timeouts.join(", ")}`);
  const types = new Map<string, number>();
  for (const g of golden) {
    const tag = g.id.slice(g.id.lastIndexOf("@") + 1);
    types.set(tag, (types.get(tag) ?? 0) + 1);
  }
  for (const t of ["asset", "sco", "ca", "pkg"]) if (!types.has(t)) problems.push(`no case of type ${t}`);
  const families = new Map<string, number>();
  for (const g of golden) {
    const fam = g.id.split(/[-@]/)[0]!;
    families.set(fam, (families.get(fam) ?? 0) + 1);
  }

  // ---- message coverage
  let reached = 0;
  const rows: string[] = [];
  const unreached: string[] = [];
  for (const t of templates) {
    const re = templateRegex(t);
    const first = golden.find((g) => hits(t, g, re));
    const n = first ? golden.filter((g) => hits(t, g, re)).length : 0;
    const text = t.parts.map((p) => (p === null ? "{*}" : p)).join("");
    if (first) reached++;
    else unreached.push(`${t.sites.join(", ")}\t${t.kind}\t${text}`);
    if (all) rows.push(`${first ? first.id : "UNREACHED"}\t${n}\t${t.sites[0]}${t.sites.length > 1 ? ` (+${t.sites.length - 1})` : ""}\t${t.kind}\t${text}`);
  }
  console.log(`golden: ${goldenPath}, ${golden.length} cases`);
  console.log(`types: ${[...types].map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`families: ${[...families].map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`TIMEOUT: ${timeouts.join(", ")}`);
  console.log(`messages: ${templates.length} distinct, ${reached} reached, ${templates.length - reached} unreached`);
  if (all) {
    console.log("\nfirst case\tcases\tsite\tkind\ttext");
    for (const r of rows) console.log(r);
  }
  if (unreached.length) {
    console.log("\nunreached (sites, kind, text):");
    for (const u of unreached) console.log(u);
  }
  if (problems.length) {
    console.log("\nproblems:");
    for (const p of problems) console.log(p);
    process.exit(1);
  }
}
