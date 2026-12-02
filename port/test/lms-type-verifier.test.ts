/**
 * The port of TypeVerifier (src/lms/type-verifier.ts) against the original in testsuite.jar:
 *  - its reflection tables against what Java reflection reports on the original classes
 *    (oracle/lms/reflection-golden.json: `npm run oracle:lms-reflection`);
 *  - verifyType on every case of oracle/lms/type-verifier-cases.json against the original's result, the
 *    exception it threw, and the lines it printed (oracle/lms/type-verifier-golden.json: `npm run oracle:lms-type`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLASSES, SCODataVerifier, TypeVerifier, equalsIgnoreCase } from "../src/lms/type-verifier.ts";
import { JavaException, setJavaProfile } from "../src/java/runtime.ts";

// the golden records were made on Java 8 (its Integer.parseInt takes a leading "+"), as every other golden test
setJavaProfile("8");

const here = new URL("../oracle/lms/", import.meta.url);
const reflection = JSON.parse(readFileSync(new URL("reflection-golden.json", here), "utf8")) as {
  classes: Record<string, { fields: Record<string, { type: string; array: boolean }>; methods: Record<string, { returns: string; gives?: string }> }>;
};
const cases = JSON.parse(readFileSync(new URL("type-verifier-cases.json", here), "utf8")) as { names: string[]; values: string[] };
const golden = JSON.parse(readFileSync(new URL("type-verifier-golden.json", here), "utf8")) as { results: string[]; printed: string[] };

test("reflection tables: every class's public fields and get... methods are the original's", () => {
  let classes = 0;
  for (const [ctor, info] of CLASSES) {
    const g = reflection.classes[info.name];
    assert.ok(g, `${info.name} is in the reflection record`);
    // get... methods with no arguments, and the field each returns
    const want = Object.fromEntries(Object.entries(g.methods).filter(([n]) => n.startsWith("get")).map(([n, m]) => [n, m.gives === undefined || m.gives.startsWith("(") ? "(other)" : m.gives]));
    assert.deepEqual(Object.fromEntries(Object.entries(info.getters).sort()), Object.fromEntries(Object.entries(want).sort()), `${info.name}: get... methods`);
    // public fields: names, and no array among them (the array branch of determineCategory is never taken)
    const instance = new (ctor as new () => { getField(n: string): unknown })();
    for (const f of Object.keys(g.fields)) assert.doesNotThrow(() => instance.getField(f), `${info.name}.${f} is a field in the port`);
    assert.ok(Object.values(g.fields).every((f) => !f.array), `${info.name}: no array field`);
    assert.throws(() => instance.getField("nonexistent"), (e: unknown) => e instanceof JavaException && e.javaClass === "NoSuchFieldException");
    classes++;
  }
  assert.equal(classes, Object.keys(reflection.classes).length - 2, "every class but Element and CMITime (not categories) has a table");
  assert.ok(new SCODataVerifier());
});

test("verifyType: result, uncaught exception and printed lines equal the original's on every case", () => {
  const tv = new TypeVerifier();
  let i = 0;
  const differ: string[] = [];
  const tally: Record<string, number> = {};
  for (const name of cases.names) {
    for (const value of cases.values) {
      const before = tv.printed.length;
      let r: string;
      try {
        r = tv.verifyType(name, value);
      } catch (e) {
        if (!(e instanceof JavaException)) throw e;
        r = "!" + e.javaClass;
      }
      const printed = tv.printed.slice(before);
      const [wantResult, idx] = golden.results[i]!.split(" ");
      const wantPrinted = idx === undefined ? [] : golden.printed[Number(idx)]!.split("\r\n").filter((l, k, a) => !(k === a.length - 1 && l === ""));
      tally[r] = (tally[r] ?? 0) + 1;
      if (r !== wantResult || JSON.stringify(printed) !== JSON.stringify(wantPrinted)) {
        if (differ.length < 8) differ.push(`${JSON.stringify(name)} = ${JSON.stringify(value.slice(0, 20))}: port ${r} ${JSON.stringify(printed)}, original ${wantResult} ${JSON.stringify(wantPrinted)}`);
        else differ.push("");
      }
      i++;
    }
  }
  assert.equal(i, golden.results.length);
  assert.equal(differ.length, 0, `${differ.length} of ${i} differ:\n${differ.filter((d) => d).join("\n")}`);
  // the corpus reaches every kind of outcome the original has
  assert.deepEqual(tally, { true: 4119, false: 10263, "!ClassCastException": 752, "!NoSuchElementException": 282, "!ArrayIndexOutOfBoundsException": 188 });
});

test("equalsIgnoreCase is Java's, char by char", () => {
  assert.ok(equalsIgnoreCase("getClass", "GETCLASS"));
  assert.ok(equalsIgnoreCase("Objectives", "objectives"));
  assert.ok(!equalsIgnoreCase("status", "statu"));
  // U+0130 (I with dot above) lower-cases to two chars in JavaScript; Java compares it char by char
  assert.ok(!equalsIgnoreCase("İ", "i̇"));
  assert.ok(equalsIgnoreCase("K", "k"), "Kelvin sign: its lower case is k");
});
