/**
 * src/md/rules/java-num.ts (new java.lang.Long(String) and Java 8's Character.digit(ch, 10)) against the JVM.
 *
 * The expected values are oracle/md-probes/javanum-golden.json, recorded on 2026-12-01 with JRE 1.8.0_491
 * by oracle/md-probes/javanum-probe.js from the inputs in oracle/md-probes/javanum-cases.json (the same
 * file this test reads, so the inputs cannot drift apart). The golden covers signs, leading zeros,
 * whitespace, Unicode digits (including sets newer than Java 8's Unicode 6.2 and a supplementary-plane
 * digit), long overflow at both ends and the empty string, plus Character.digit(c, 10) for all 65536
 * UTF-16 code units.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { javaDigit10J8, parseJavaLong } from "../src/md/rules/java-num.ts";
import { isJava, javaDigit, setJavaProfile } from "../src/java/runtime.ts";

const probes = join(dirname(fileURLToPath(import.meta.url)), "..", "oracle", "md-probes");
const cases = JSON.parse(readFileSync(join(probes, "javanum-cases.json"), "utf8")) as { long: string[] };
type LongResult = { ok: string; cmp0: number } | { ex: string; msg: string };
const golden = JSON.parse(readFileSync(join(probes, "javanum-golden.json"), "utf8")) as {
  java: string;
  long: LongResult[];
  digitRuns: [number, number, number][];
};

/** The port's answer in the probe's shape. */
function portLong(s: string): LongResult {
  try {
    const v = parseJavaLong(s);
    return { ok: v.toString(), cmp0: v < 0n ? -1 : v > 0n ? 1 : 0 };
  } catch (e) {
    if (!isJava(e, "NumberFormatException")) throw e;
    const msg = e.message.startsWith("NumberFormatException: ") ? e.message.slice("NumberFormatException: ".length) : "";
    return { ex: "NumberFormatException", msg };
  }
}

/** Character.digit(c, 10) for every code unit, from the recorded runs. */
function jvmDigits(): Int8Array {
  const d = new Int8Array(0x10000).fill(-1);
  for (const [first, last, v0] of golden.digitRuns) for (let c = first; c <= last; c++) d[c] = v0 + (c - first);
  return d;
}

test("golden was recorded on Java 8, one result per case", () => {
  assert.match(golden.java, /^1\.8\./);
  assert.equal(golden.long.length, cases.long.length);
});

test("new Long(String) matches the JVM case for case (profile 8)", () => {
  setJavaProfile("8");
  try {
    cases.long.forEach((s, i) => {
      assert.deepEqual(portLong(s), golden.long[i], `case ${i} ${JSON.stringify(s)}`);
    });
  } finally {
    setJavaProfile("1.4");
  }
});

test("profile 1.4 rejects a leading '+' (Java 1.4 Long.parseLong has no '+' branch)", () => {
  setJavaProfile("1.4");
  assert.deepEqual(portLong("+5"), { ex: "NumberFormatException", msg: 'For input string: "+5"' });
  assert.deepEqual(portLong("-5"), { ok: "-5", cmp0: -1 });
});

test("null is an NFE with message null", () => {
  assert.throws(() => parseJavaLong(null), (e: unknown) => isJava(e, "NumberFormatException") && e.message === "NumberFormatException: null");
});

test("Character.digit(c, 10) matches the JVM for all 65536 code units", () => {
  const jvm = jvmDigits();
  const wrong: number[] = [];
  for (let c = 0; c <= 0xffff; c++) if (javaDigit10J8(c) !== jvm[c]) wrong.push(c);
  assert.deepEqual(wrong, []);
});

test("the JavaScript engine's \\p{Nd} (runtime.ts javaDigit) disagrees with Java 8, so the table is needed", () => {
  // proves the digit check above can fail: javaDigit follows the engine's newer Unicode tables
  const jvm = jvmDigits();
  const wrong: number[] = [];
  for (let c = 0; c <= 0xffff; c++) if (javaDigit(String.fromCharCode(c)) !== jvm[c]) wrong.push(c);
  assert.ok(wrong.length > 0);
  assert.ok(wrong.includes(0x0de6) && wrong.includes(0xa9f0));
});
