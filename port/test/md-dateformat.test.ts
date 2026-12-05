/**
 * javaDateFormatParses (src/md/rules/DatetypeRules.ts) against the JVM.
 *
 * oracle/md-dateformat.json was recorded from Java 8 (jre1.8.0_491, Nashorn) by
 * oracle/md-probes/dateformat.js on the strings of oracle/md-probes/dateformat-cases.json (made by
 * oracle/md-probes/make-dateformat-cases.mjs); the file holds the date it was recorded and the command.
 * For each string it holds the outcome of new SimpleDateFormat("yyyy-mm-dd").parse(s) and of
 * new SimpleDateFormat("hh:mm:ss").parse(s), as DatetypeRules.verifyDatetime calls them. Every outcome is
 * "ok" or "ParseException"; a test below fails if a re-recording ever brings another exception, which
 * the predicate does not model.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { java8Digit, javaDateFormatParses } from "../src/md/rules/DatetypeRules.ts";

interface Oracle {
  recorded: string;
  command: string;
  locale: string;
  timeZone: string;
  dateLocalizedPattern: string;
  timeLocalizedPattern: string;
  lenient: boolean;
  digitRuns: [number, number, number][];
  cases: { s: string; date: string; time: string }[];
}

const oracle = JSON.parse(readFileSync(new URL("../oracle/md-dateformat.json", import.meta.url), "utf8")) as Oracle;

const show = (s: string): string => JSON.stringify(s).replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

test("the recording is the en_US, UTC, lenient JVM the port assumes", () => {
  assert.equal(oracle.locale, "en_US");
  assert.equal(oracle.timeZone, "UTC");
  assert.equal(oracle.lenient, true);
  // DatetypeRules writes these two patterns into its WARNING messages as toLocalizedPattern()
  assert.equal(oracle.dateLocalizedPattern, "yyyy-mm-dd");
  assert.equal(oracle.timeLocalizedPattern, "hh:mm:ss");
});

test("every recorded outcome is ok or ParseException", () => {
  for (const c of oracle.cases) {
    assert.ok(c.date === "ok" || c.date === "ParseException", `date ${show(c.s)}: ${c.date}`);
    assert.ok(c.time === "ok" || c.time === "ParseException", `time ${show(c.s)}: ${c.time}`);
  }
});

test("java8Digit matches Character.digit(c, 10) of the JVM for every UTF-16 code unit", () => {
  const expected = new Int8Array(0x10000).fill(-1);
  for (const [first, last, d0] of oracle.digitRuns) {
    for (let c = first; c <= last; c++) expected[c] = d0 + (c - first);
  }
  const wrong: string[] = [];
  for (let c = 0; c <= 0xffff; c++) {
    if (java8Digit(c) !== expected[c]) wrong.push(`U+${c.toString(16).padStart(4, "0")}: ${java8Digit(c)} != ${expected[c]}`);
  }
  assert.deepEqual(wrong, []);
});

test(`javaDateFormatParses matches SimpleDateFormat on all ${oracle.cases.length} recorded strings`, () => {
  const wrong: string[] = [];
  for (const c of oracle.cases) {
    const date = javaDateFormatParses("yyyy-mm-dd", c.s) ? "ok" : "ParseException";
    const time = javaDateFormatParses("hh:mm:ss", c.s) ? "ok" : "ParseException";
    if (date !== c.date) wrong.push(`yyyy-mm-dd ${show(c.s)}: port ${date}, jvm ${c.date}`);
    if (time !== c.time) wrong.push(`hh:mm:ss ${show(c.s)}: port ${time}, jvm ${c.time}`);
  }
  assert.deepEqual(wrong, []);
});

test("the recording discriminates: both outcomes occur for both patterns", () => {
  for (const k of ["date", "time"] as const) {
    assert.ok(oracle.cases.some((c) => c[k] === "ok"), `${k}: no ok`);
    assert.ok(oracle.cases.some((c) => c[k] === "ParseException"), `${k}: no ParseException`);
  }
});
