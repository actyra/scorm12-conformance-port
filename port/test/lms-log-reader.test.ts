/**
 * The log page port (src/lms/log-reader.ts) against the original:
 *  - the Java classes, through oracle/lms/log-reader-golden.json (LogReaderThread, LogReader);
 *  - the log page's own script: writeLogEntry is taken from legacy/TestSuite/remoteLog.htm and run;
 *  - a real eval, in sloppy mode as the page ran, for what each screen line showed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import {
  readLines, runReader, routeLine, summaryEval, transformMessage, LOG_FILE_HEADER, logFileName, wizardLogDate,
  decodeEval, logPageEntry, type Routed,
} from "../src/lms/log-reader.ts";

const here = dirname(fileURLToPath(import.meta.url));
const golden = JSON.parse(readFileSync(join(here, "..", "oracle", "lms", "log-reader-golden.json"), "utf8")) as {
  groups: { id: string; lines: string[]; evals: string[]; file: string; aliveAfter: boolean }[];
  summary: { calls: [string, string][]; evals: string[] };
  header: string;
};
const remoteLog = readFileSync(join(here, "..", "..", "legacy", "TestSuite", "remoteLog.htm"), "latin1");

test("each group of lines: the original's screen strings, log file and thread end", () => {
  assert.equal(golden.groups.length, 6);
  for (const g of golden.groups) {
    const run = runReader(g.lines);
    const screen = run.read.filter((r): r is Extract<Routed, { kind: "screen" }> => r.kind === "screen").map((r) => r.evalSource);
    const file = run.read.filter((r): r is Extract<Routed, { kind: "file" }> => r.kind === "file").map((r) => r.html).join("");
    assert.deepEqual(screen, g.evals, `${g.id}: screen`);
    assert.equal(file, g.file, `${g.id}: file`);
    assert.equal(run.stop === null, g.aliveAfter, `${g.id}: thread still reading`);
  }
  // where each stop was, and what the original never read
  const empty = runReader(golden.groups.find((g) => g.id === "empty line ends the thread")!.lines);
  assert.deepEqual(empty.stop, { line: 1, reason: "empty line" });
  assert.deepEqual(empty.unread, ["0after", "4after"]);
  const end = runReader(golden.groups.find((g) => g.id === "ENDTHREAD ends it")!.lines);
  assert.deepEqual(end.stop, { line: 1, reason: "ENDTHREAD" });
});

test("lines are split as readLine split them: a break in a text makes two lines, a text ending in CR an empty one", () => {
  assert.deepEqual(readLines(["0a\nb", "1c\r\nd", "2e\rf"]), ["0a", "b", "1c", "d", "2e", "f"]);
  assert.deepEqual(readLines(["0ends in CR\r", "0next"]), ["0ends in CR", "", "0next"]);
  assert.deepEqual(readLines(["0blank\n\nline"]), ["0blank", "", "line"]);
  assert.deepEqual(readLines(["6"]), ["6"]);
  // an LMS diagnostic with a blank line, in an info line: the original stopped reading there
  const run = runReader(["0Diagnostic: first\n\nsecond", "5The LMS is conformant"]);
  assert.deepEqual(run.stop, { line: 1, reason: "empty line" });
  assert.deepEqual(run.unread, ["second", "5The LMS is conformant"]);
});

test("the wizard's direct calls and the log file's header", () => {
  assert.deepEqual(golden.summary.calls.map(([t, s]) => summaryEval(t, s)), golden.summary.evals);
  assert.equal(LOG_FILE_HEADER, golden.header);
  assert.equal(logFileName("200315789"), "200315789_LMSRTE_Log.htm");
  assert.deepEqual(routeLine("9other"), { kind: "file", sentType: "9", text: "other", html: transformMessage("9", "other") });
  assert.equal(routeLine(""), "empty line");
  assert.equal(routeLine("ENDTHREAD"), "ENDTHREAD");
  assert.equal(transformMessage("9", "x"), '     <font style="font-size:15px;" color="black">&nbsp;&nbsp;&nbsp;x</font><br/>');
});

test("the wizard's date: IE's getYear, no padding", () => {
  assert.equal(wizardLogDate(new Date(2003, 0, 5, 7, 8, 9)), "200315789");
  assert.equal(wizardLogDate(new Date(2026, 11, 31, 23, 59, 0)), "2026123123590");
  assert.equal(wizardLogDate(new Date(1999, 9, 10, 0, 0, 0)), "991010000");
});

/** remoteLog.htm's writeLogEntry, cut from the original page and run as IE ran it (isIE4 true) */
function originalLogPageEntry(type: string, msg: string): string {
  const start = remoteLog.indexOf("function writeLogEntry(type, msg)");
  assert.ok(start > 0);
  let depth = 0;
  let end = remoteLog.indexOf("{", start);
  for (let i = end; i < remoteLog.length; i++) {
    if (remoteLog[i] === "{") depth++;
    else if (remoteLog[i] === "}" && --depth === 0) {
      end = i + 1;
      break;
    }
  }
  const added: string[] = [];
  const ctx = vm.createContext({
    isIE4: true,
    logText: { insertAdjacentHTML: (_where: string, html: string) => added.push(html), scrollIntoView: () => {} },
    type, msg,
  });
  vm.runInContext(remoteLog.slice(start, end) + "\nwriteLogEntry(type, msg);", ctx);
  assert.equal(added.length, 1);
  return added[0]!;
}

test("the log page's entries: the port gives what remoteLog.htm's own writeLogEntry added", () => {
  const types = ["0", "1", "2", "3", "4", "5", "6", "7", "9", "_OTHER", "", " 1", "07", "1e0", "0x2", "x", "-0", "3 "];
  const msgs = ["", "text", "<strong>Non-conformant</strong>", "&quot;q&quot;"];
  let n = 0;
  for (const t of types)
    for (const m of msgs) {
      assert.equal(logPageEntry(t, m), originalLogPageEntry(t, m), JSON.stringify([t, m]));
      n++;
    }
  assert.equal(n, types.length * msgs.length);
});

/** what eval of a screen line showed: the arguments of the one writeLogEntry call it made, or "threw" */
function evalScreenLine(src: string): { type: string; text: string } | "threw" | "other" {
  const calls: unknown[][] = [];
  const ctx = vm.createContext({ writeLogEntry: (...a: unknown[]) => calls.push(a) });
  try {
    vm.runInContext(src, ctx);
  } catch {
    return "threw";
  }
  const c = calls[0];
  if (calls.length !== 1 || c!.length !== 2 || typeof c![0] !== "string" || typeof c![1] !== "string") return "other";
  return { type: c![0] as string, text: c![1] as string };
}

test("what each screen line showed: decodeEval agrees with a real eval, and is null wherever eval threw", () => {
  const texts = [
    "", "plain", "The LMS is <strong>Non-conformant</strong>", "&quot;no-credit&quot;",
    '<a href=\\"C:/LMSRTE/tempdir/LMSLogs/x.htm\\" target=\\"_blank\\">Click here</a><br>', // outputLogFileRef
    "back\\slash", "\\n", "\\t\\b\\f\\v\\r", "\\x41\\x7e", "\\u0041\\u00e9", "\\u{1F600}", "\\101\\0\\7\\08\\377\\400",
    "\\8\\9", "\\q\\'", "cont\\\ninued", "trailing\\", "\\x4", "\\u12", "\\u{110000}", "\\u{}",
    'has "quotes"', 'It\'s', 'a", "b', '"); writeLogEntry("1', "x\u2028y",
  ];
  // malformed escapes (eval throws) and texts with a raw double quote: the only texts that do not decode
  const notDecoded = new Set(["trailing\\", "\\x4", "\\u12", "\\u{110000}", "\\u{}", 'has "quotes"', 'a", "b', '"); writeLogEntry("1']);
  let agreed = 0;
  for (const t of texts)
    for (const type of ["0", "4", "_OTHER"]) {
      const src = summaryEval(type, t);
      const mine = decodeEval(src);
      const real = evalScreenLine(src);
      assert.equal(mine === null, notDecoded.has(t), JSON.stringify(src));
      if (real === "threw") assert.equal(mine, null, `${JSON.stringify(src)}: eval threw`);
      if (mine !== null) {
        assert.deepEqual(mine, real, JSON.stringify(src));
        agreed++;
      }
      // the remaining case, decodeEval null where eval ran: a text that closes the literal and runs as code
      if (mine === null && real !== "threw") assert.ok(t.includes('"'), `${JSON.stringify(src)}: only a raw quote may do this`);
    }
  assert.equal(agreed, (texts.length - notDecoded.size) * 3);
  for (const e of golden.summary.evals) {
    const real = evalScreenLine(e);
    assert.deepEqual(decodeEval(e), real === "threw" ? null : real, e);
  }
});
