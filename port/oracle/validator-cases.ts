/**
 * Deterministic generator of DataModelValidator cases, replayed against BOTH the original
 * org.adl.datamodels.DataModelValidator (oracle/validator-oracle.js under jjs) and the TS port
 * (test/validator-oracle.test.ts). Every check method is called directly, so branches that no
 * API-level scenario reaches are still compared.
 *
 * Usage: node --experimental-strip-types oracle/validator-cases.ts > oracle/validator-cases.json
 */
import { VOCABULARY } from "../src/datamodel/validator.ts";

export interface ValidatorCase {
  check: string;
  vocab: string;
  value: string;
}

const CHECKS = [
  "checkBlank",
  "checkBoolean",
  "checkFeedback",
  "checkString255",
  "checkString4096",
  "checkScoreDecimal",
  "checkDecimal",
  "checkIdentifier",
  "checkInteger",
  "checkSInteger",
  "checkTime",
  "checkTimespan",
] as const;

/** Values aimed at Java parsing corners (Integer/Double/StringTokenizer) and length limits. */
function baseValues(): string[] {
  const v = new Set<string>([
    "", " ", "\t", "a", "abc", "true", "false", "TRUE", "0", "1", "-1", "+1", "00", "007", "-0", "+0",
    "100", "101", "-100", "-101", "99.99", "100.0", "100.00001", "-0.0", "0.0", ".5", "-.5", "+.5", "5.", ".", "-", "+",
    "1e2", "1E2", "1e+2", "1e-2", "1e", "e1", "1e2.5", "NaN", "+NaN", "-NaN", "Infinity", "-Infinity", "+Infinity", "infinity",
    "5f", "5F", "5d", "5D", "5.5f", "1e2d", "0x10", "0x10p0", "0x1.8p1", "0X1P3", "0x1p", "1_000", "1,5", "1 5",
    " 7", "7 ", " 7 ", "\t7", "7\n", " 7", "١٢", "１２", "१", "1\u0000",
    "2147483647", "2147483648", "-2147483648", "-2147483649", "99999999999", "32767", "32768", "-32768", "-32769",
    "obj1", "obj 1", "obj_1", "obj-1", "a,b", "a.b", "a:b", "<x>", "é", "😀",
    "x".repeat(254), "x".repeat(255), "x".repeat(256), "x".repeat(4095), "x".repeat(4096), "x".repeat(4097),
    "12:30:45", "12:30", "1:2:3", "::", ":::", "12::45", ":30:45", "12:30:", "00:00:00.0",
  ]);
  for (const words of Object.values(VOCABULARY)) {
    for (const w of words) {
      v.add(w);
      v.add(w.toUpperCase());
      v.add(" " + w);
      v.add(w + " ");
    }
  }
  return [...v];
}

/** hh:mm:ss shapes for checkTime / checkTimespan. */
function timeValues(): string[] {
  const hh = ["0", "00", "000", "0000", "00000", "24", "25", "99", "9999", "-1", "+1", "1a", " 1"];
  const mm = ["00", "59", "60", "61", "99", "0", "+1", "-1", "a0"];
  // "." and ".." leave the seconds tokenizer with no tokens: nextToken() throws NoSuchElementException.
  const ss = ["00", "00.0", "00.00", "00.000", "59.99", "0", "60", "61", ".5", "00.", "5.", "00.a", "a0", "+1.5", "1.5.5", "00.00.0", "0x1", ".", ".."];
  const out: string[] = [];
  for (const h of hh) for (const m of mm) for (const s of ss) out.push(`${h}:${m}:${s}`);
  return out;
}

export function buildValidatorCases(): ValidatorCase[] {
  const base = baseValues();
  const times = timeValues();
  const cases: ValidatorCase[] = [];
  for (const check of CHECKS) {
    const values = check === "checkTime" || check === "checkTimespan" ? [...base, ...times] : base;
    for (const value of values) cases.push({ check, vocab: "NULL", value });
  }
  for (const vocab of Object.keys(VOCABULARY)) {
    for (const value of base) cases.push({ check: "checkVocabulary", vocab, value });
  }
  // A vocabulary check on an element with no (or an unknown) vocabulary list.
  for (const vocab of ["NULL", "Bogus"]) {
    for (const value of ["", "passed", "0.5"]) cases.push({ check: "checkVocabulary", vocab, value });
  }
  return cases;
}

if (process.argv[1]?.endsWith("validator-cases.ts")) {
  process.stdout.write(JSON.stringify(buildValidatorCases()));
}
