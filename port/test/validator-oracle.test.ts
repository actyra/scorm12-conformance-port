/**
 * Differential test: every DataModelValidator check, called directly with thousands of values,
 * must return what the ORIGINAL testsuite.jar returned (true, false, or the exception it threw).
 * Golden data: oracle/validator-golden.json, produced by oracle/validator-oracle.js under jjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Element, type ValidatorName, type VocabularyName } from "../src/datamodel/element.ts";
import { VALIDATORS } from "../src/datamodel/validator.ts";
import { JavaException, setJavaProfile } from "../src/java/runtime.ts";
import type { ValidatorCase } from "../oracle/validator-cases.ts";

const root = new URL("../oracle/", import.meta.url);
const cases = JSON.parse(readFileSync(new URL("validator-cases.json", root), "utf8")) as ValidatorCase[];
const golden = JSON.parse(readFileSync(new URL("validator-golden.json", root), "utf8")) as { results: string[] };

export function runValidatorCase(c: ValidatorCase): string {
  const el = new Element("", c.check as ValidatorName, c.vocab as VocabularyName, true, true, true);
  try {
    return VALIDATORS[c.check as ValidatorName](el, c.value) ? "T" : "F";
  } catch (e) {
    if (e instanceof JavaException) return e.javaClass;
    throw e;
  }
}

test("validator golden file covers every case", () => {
  assert.equal(golden.results.length, cases.length);
});

const byCheck = new Map<string, number[]>();
cases.forEach((c, i) => {
  const key = c.check === "checkVocabulary" ? `checkVocabulary(${c.vocab})` : c.check;
  if (!byCheck.has(key)) byCheck.set(key, []);
  byCheck.get(key)!.push(i);
});

for (const [key, idx] of byCheck) {
  test(`validator parity: ${key} (${idx.length} values)`, () => {
    setJavaProfile("8");
    const wrong: string[] = [];
    for (const i of idx) {
      const got = runValidatorCase(cases[i]);
      if (got !== golden.results[i]) wrong.push(`${JSON.stringify(cases[i].value)}: jar=${golden.results[i]} port=${got}`);
    }
    assert.deepEqual(wrong, [], `${wrong.length} mismatches`);
  });
}
