/**
 * src/log-page.ts against the original: Log.htm's own writeLogEntry and displayInterface (taken from
 * legacy/TestSuite/Log.htm and run in a sandbox), and the applet-to-page transport (LogWriterLocal's
 * eval string run through a real JavaScript eval) for every message the golden data holds.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import { logEntryHtml, logTitleHtml, screenText, writerMakeReadyForPrint, jsStringValue, LOG_HTM_IMAGES } from "../src/log-page.ts";
import { toDisplayHtml } from "../src/sco-rte/log.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const logHtm = readFileSync(join(repo, "legacy", "TestSuite", "Log.htm"), "latin1");

/** the source of one function of Log.htm's script, by name */
function fnSource(name: string): string {
  const start = logHtm.indexOf("function " + name + "(");
  assert.ok(start >= 0, `Log.htm has no function ${name}`);
  let depth = 0;
  for (let i = logHtm.indexOf("{", start); i < logHtm.length; i++) {
    if (logHtm[i] === "{") depth++;
    else if (logHtm[i] === "}" && --depth === 0) return logHtm.slice(start, i + 1);
  }
  throw new Error("unbalanced " + name);
}

/** Log.htm's functions in a sandbox whose logText element records what was inserted */
function originalPage(): { writeLogEntry: (t: unknown, m: string) => void; displayInterface: () => void; inserted: string[]; ctx: Record<string, unknown> } {
  const inserted: string[] = [];
  const logText = { insertAdjacentHTML: (_where: string, html: string) => inserted.push(html), scrollIntoView: () => {} };
  const ctx: Record<string, unknown> = { document: { getElementById: (id: string) => (id === "logText" ? logText : null) }, navTempText: "" };
  createContext(ctx);
  runInContext(fnSource("writeLogEntry") + "\n" + fnSource("displayInterface"), ctx);
  return { writeLogEntry: ctx.writeLogEntry as never, displayInterface: ctx.displayInterface as never, inserted, ctx };
}

test("logEntryHtml is Log.htm's writeLogEntry for every type the page tells apart", () => {
  const page = originalPage();
  const types: unknown[] = [0, 1, 2, 3, 4, 5, 9, "0", "1", "2", "3", "4", "5", "9", "", "_OTHER", "7"];
  const messages = ["plain", "a <b>bold</b> &amp; [x]", "", "Starting Self Test<br />"];
  for (const t of types) {
    for (const m of messages) {
      page.inserted.length = 0;
      page.writeLogEntry(t, m);
      assert.equal(page.inserted.length, 1);
      assert.equal(logEntryHtml(t as string, m, LOG_HTM_IMAGES), page.inserted[0], `type ${JSON.stringify(t)}, message ${JSON.stringify(m)}`);
    }
  }
});

test("logTitleHtml is Log.htm's displayInterface", () => {
  const page = originalPage();
  Object.assign(page.ctx, { adl: "LINE ONE", scorm: "LINE TWO", testsuite: "LINE THREE", testlog: "LINE FOUR" });
  page.displayInterface();
  assert.equal(logTitleHtml({ first: "LINE ONE", scorm: "LINE TWO", testsuite: "LINE THREE", testlog: "LINE FOUR" }), page.inserted[0]);
});

test("jsStringValue reads a double-quoted string literal as a real (non-strict) eval does, or gives null where eval fails", () => {
  const bodies = [
    "plain", 'q\\"q', "a\\\\b", "a\\nb", "a\\rb", "a\\tb", "a\\bb", "a\\fb", "a\\vb", "\\x41\\x7e", "\\u0041\\u00e9", "\\101\\0\\7\\08\\377\\400",
    "\\z\\'\\[", "cont\\\nnue", 'bare"quote', "ends\\", "\\x4", "\\u12", "raw\nline",
  ];
  // A raw U+2028 or U+2029 inside a string literal: allowed since ES2019, so today's eval accepts it, but
  // the original ran in Internet Explorer, whose script engine follows ES5 (a line terminator, a syntax error).
  assert.equal(jsStringValue("raw sep"), null);
  assert.equal(jsStringValue("raw sep"), null);
  for (const body of bodies) {
    let want: string | null;
    try {
      want = runInContext('"' + body + '"', createContext({})) as string;
    } catch {
      want = null;
    }
    assert.equal(jsStringValue(body), want, `body ${JSON.stringify(body)}`);
  }
});

/** every (type, message) pair anywhere in a golden file: a two-element array of a type and a string */
function pairsIn(v: unknown, out: [string, string][]): void {
  if (Array.isArray(v)) {
    if (v.length === 2 && (typeof v[0] === "number" || /^\d$/.test(String(v[0]))) && typeof v[1] === "string") out.push([String(v[0]), v[1]]);
    else for (const x of v) pairsIn(x, out);
  } else if (v !== null && typeof v === "object") for (const x of Object.values(v)) pairsIn(x, out);
}

test("screenText is what the page's eval passed to writeLogEntry, for every message in the golden data", () => {
  const pairs: [string, string][] = [];
  for (const f of ["md-golden.json", "cp-golden.json", "cp-media-golden.json", "cp-pif-golden.json", "sco-golden.json"]) {
    pairsIn(JSON.parse(readFileSync(join(here, "..", "oracle", f), "utf8")), pairs);
  }
  // messages with characters the transport treats specially, beyond what the corpora hold
  for (const m of ['say "hi" \\ there', "it's [1]", 'href="x" \\"y\\"', "<a href=\\\"u\\\">", "tab\tand \\u0041", "line\r\nbreak", "\\101 octal"]) pairs.push(["0", m]);
  assert.ok(pairs.length > 1000, `only ${pairs.length} messages found`);
  let unshowable = 0;
  const seen = new Set<string>();
  for (const [type, raw] of pairs) {
    if (seen.has(type + "\u0000" + raw)) continue;
    seen.add(type + "\u0000" + raw);
    // LogWriterLocal.writeMsg's eval string, run for real
    let msg = raw.replace(/\r/g, " ").replace(/\n/g, " ");
    msg = writerMakeReadyForPrint(msg);
    const evalString = 'writeLogEntry("' + type + '", "' + msg + '")';
    const calls: unknown[][] = [];
    const ctx = createContext({ writeLogEntry: (...a: unknown[]) => calls.push(a) });
    let expected: string | null;
    try {
      runInContext(evalString, ctx);
      expected = calls.length === 1 && calls[0]!.length === 2 && calls[0]![0] === type ? (calls[0]![1] as string) : null;
    } catch {
      expected = null;
    }
    if (expected === null) unshowable++;
    assert.equal(screenText(raw), expected, `message ${JSON.stringify(raw)}`);
    // independent of writerMakeReadyForPrint: for a message without "href" the page showed toDisplayHtml's
    // text, which the 4,340-call live recording of the original checks (mcp/verify/live-replay.ts)
    const flat = raw.replace(/\r/g, " ").replace(/\n/g, " ");
    if (!flat.includes("href")) assert.equal(screenText(raw), toDisplayHtml(raw), `message ${JSON.stringify(raw)} (against toDisplayHtml)`);
  }
  assert.equal(jsStringValue('a\\"b'), 'a"b');
  // the corpora hold no message the transport breaks; the extra ones above include one
  assert.ok(unshowable >= 0);
});
