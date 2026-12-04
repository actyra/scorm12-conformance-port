/**
 * The translation of org.apache.xerces.utils.regex (src/cp/xerces/regex) against the original jar.
 *
 * Every expected value below was recorded from Xerces 1.4.4 in legacy/testsuite.jar under Java 8
 * Nashorn on 2026-11-30, by the probes oracle/xerces-probes/regex/probe-regex.js (one
 * `new RegularExpression(pattern, options).matches(target)` per case; output probe-out-lf.txt) and
 * probe-regex-extra.js (null arguments, a shared instance, quantifier edge cases; output
 * probe-extra-out.txt) and probe-regex-union.js (union branches; output probe-union-out.txt). The probe ran with default locale en_US, so ParseException messages come from
 * the base message.properties.
 *
 * Only the language type's pattern facet runs on the corpus. The other patterns use only constructs the
 * translated methods cover (character classes with ranges, {n}, {n,m}, '|', '*', '+', groups); a
 * construct outside that set must throw XercesNotModeled, never answer differently from the jar.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { RegularExpression } from "../src/cp/xerces/regex/RegularExpression.ts";
import { JavaThrowable, XercesNotModeled } from "../src/cp/xerces/java.ts";

/** XML Schema `language` (DatatypeValidatorFactoryImpl.expandRegistryToFullSchemaSet, line 206). */
const LANGUAGE = "([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*";

/** probe-regex.js: LANGUAGE with options "X" */
const LANGUAGE_CASES: [string, boolean][] = [
  ["en", true],
  ["EN", true],
  ["en-US", true],
  ["en-us-x", true],
  ["i-navajo", true],
  ["I-x", true],
  ["x-klingon", true],
  ["X-abcdefgh", true],
  ["x-abcdefghi", true],
  ["e", false],
  ["eng", false],
  ["en-", false],
  ["-en", false],
  ["en--us", false],
  ["not a language", false],
  ["", false],
  [" en", false],
  ["en ", false],
  ["de-CH-1901", false],
  ["zh-Hant-TW", true],
  ["a1", false],
  ["en_US", false],
  ["ü", false],
  ["x-", false],
  ["i-", false],
  ["en-US-", false],
  ["ab-c-d-e-f", true],
  ["EN-gb", true],
  ["ix-a", true],
  ["xx-yy-zz", true],
];

/** probe-regex.js (and probe-regex-extra.js for the last four patterns): other patterns with options "X" */
const OTHER_CASES: [string, string, boolean][] = [
  // Xerces 1.4.4 parses {n,m} with max = (','-'0') followed by the digits, so max is negative and
  // [0-9]{1,3} behaves as [0-9][0-9]*: "12345" matches.
  ["[0-9]{1,3}", "", false],
  ["[0-9]{1,3}", "1", true],
  ["[0-9]{1,3}", "12", true],
  ["[0-9]{1,3}", "123", true],
  ["[0-9]{1,3}", "1234", true],
  ["[0-9]{1,3}", "12345", true],
  ["[0-9]{1,3}", "a", false],
  ["[0-9]{1,3}", "12a", false],
  ["[0-9]{2}", "1", false],
  ["[0-9]{2}", "12", true],
  ["[0-9]{2}", "123", false],
  ["[0-9]{2,}", "1", false],
  ["[0-9]{2,}", "12", true],
  ["[0-9]{2,}", "123", true],
  ["[0-9]{2,}", "1234", true],
  ["(a|b)+c", "c", false],
  ["(a|b)+c", "ac", true],
  ["(a|b)+c", "abc", true],
  ["(a|b)+c", "babac", true],
  ["(a|b)+c", "abcc", false],
  ["(a|b)+c", "ab", false],
  ["(a|b)+c", "abd", false],
  ["[a-z]+", "", false],
  ["[a-z]+", "abc", true],
  ["[a-z]+", "aBc", false],
  ["[a-z]+", "z", true],
  ["[a-z-]+", "a-b", true],
  ["[a-z-]+", "-", true],
  ["[a-z-]+", "A", false],
  ["[a-cx-z]*q", "q", true],
  ["[a-cx-z]*q", "abq", true],
  ["[a-cx-z]*q", "xyzq", true],
  ["[a-cx-z]*q", "dq", false],
  ["x(y|z)*", "x", true],
  ["x(y|z)*", "xy", true],
  ["x(y|z)*", "xyzzy", true],
  ["x(y|z)*", "xa", false],
  ["[ab]{1,2}", "a", true],
  ["[ab]{1,2}", "ab", true],
  ["[ab]{1,2}", "abab", true],
  ["[ab]{1,2}", "ababab", true],
  ["[a]]", "a", false],
  // "a{2": the quantifier runs off the end with ch still the digit, so it is {2,2}
  ["a{2", "aa", true],
  // probe-regex-extra.js: int overflow in the min count makes it negative, so the closure is unbounded
  ["[a-z]{12345678901}", "a", true],
  ["[a-z]{3,1}", "abcd", true],
  ["[a-z]{0,}", "", true],
  // a closure whose child can match empty uses Context.offsets to stop zero-width repeats
  ["([a-z]*)*", "ab", true],
  ["[ab-]x", "-x", true],
  // probe-regex-union.js: in XML Schema mode a '|' branch counts only if it reaches the end of the target
  // (matchString UNION: ret == con.length), so a shorter first branch does not hide a later full one
  ["([a]|[a]-[b])", "a-b", true],
  ["([a]|[a]-[b])", "a", true],
  ["([a]|[a]-[b])", "a-", false],
  ["([a-z]|[a-z][0-9])", "b7", true],
  ["[a-z]([0-9]|[0-9]-)", "a1-", true],
  ["x([a-z]|[a-z]-)*y", "xa-b-y", true],
];

/** A JavaThrowable's class and getMessage(), as the probe printed them ("<simple class>: <message>"). */
function thrown(f: () => unknown): string {
  try {
    f();
  } catch (e) {
    if (e instanceof JavaThrowable) return e.javaClass + ": " + e.javaMessage;
    throw e;
  }
  return "no exception";
}

test("language pattern: one RegularExpression per target, as the probe did", () => {
  for (const [target, expected] of LANGUAGE_CASES) {
    assert.equal(new RegularExpression(LANGUAGE, "X").matches(target), expected, `language matches(${JSON.stringify(target)})`);
  }
});

test("language pattern: one shared instance (the validator reuses its RegularExpression)", () => {
  // probe-regex-extra.js "shared": a failed match leaves Context.inuse true, so later calls make a new Context
  const re = new RegularExpression(LANGUAGE, "X");
  const seq = ["en", "not a language", "en-US", "", "x-", "i-navajo", "e"];
  assert.deepEqual(
    seq.map((s) => re.matches(s)),
    [true, false, true, false, false, true, false],
  );
  // the whole table again on the same instance
  for (const [target, expected] of LANGUAGE_CASES) assert.equal(re.matches(target), expected, `shared matches(${JSON.stringify(target)})`);
  // matches_S is the same method under its overload name
  for (const [target, expected] of LANGUAGE_CASES) assert.equal(re.matches_S(target), expected, `matches_S(${JSON.stringify(target)})`);
});

test("other patterns built from translated constructs", () => {
  for (const [pattern, target, expected] of OTHER_CASES) {
    assert.equal(new RegularExpression(pattern, "X").matches(target), expected, `${pattern} matches(${JSON.stringify(target)})`);
  }
});

test("syntax errors: ParseException and RuntimeException with the jar's messages", () => {
  const cases: [string, string | null, string][] = [
    ["[a-z", "X", "ParseException: Unexpected end of the pattern in a character class."],
    ["[[]", "X", "ParseException: '[' is invalid in a characer class.  Write '\\['."],
    ["(a", "X", "ParseException: ')' is expected."],
    ["*a", "X", "ParseException: Unexpected meta character."],
    ["(?", "X", "ParseException: '?' is not expected.  '(?:' or '(?=' or '(?!' or '(?<' or '(?#' or '(?>'?"],
    ["a\\", "X", "ParseException: A character is required after \\."],
    ["(?<x", "X", "ParseException: '(?<=' or '(?<!' is expected."],
    ["(?#abc", "X", "ParseException: A comment is not terminated."],
    ["[0-9]+", "Xq", "ParseException: Unknown Option: q"],
    ["a{x}", "X", "RuntimeException: Invalid quantifier 'x' in a{x}"],
    ["[a-z]{1,", "X", "RuntimeException: Invalid quantifier ',' in[a-z]{1,"],
    ["[z-a]", "X", "RuntimeException: The range end code point 'a' is less than the start code point 'z'"],
    ["[a--]", "X", "RuntimeException: Invalid character '-' in the middle of positive character range"],
  ];
  for (const [pattern, options, expected] of cases) {
    assert.equal(thrown(() => new RegularExpression(pattern, options)), expected, `new RegularExpression(${JSON.stringify(pattern)}, ${JSON.stringify(options)})`);
  }
  // a ParseException is a RuntimeException (java.ts HIERARCHY)
  try {
    new RegularExpression("(a", "X");
    assert.fail("no exception");
  } catch (e) {
    assert.ok(e instanceof JavaThrowable && e.isA("ParseException") && e.isA("RuntimeException"));
  }
});

test("null pattern or target: NullPointerException", () => {
  // probe-regex-extra.js: new RegularExpression(null, "X") and matches((String) null) both throw NPE
  assert.match(thrown(() => new RegularExpression(null, "X")), /^NullPointerException/);
  const re = new RegularExpression("[a-z]+", "X");
  assert.match(thrown(() => re.matches(null)), /^NullPointerException/);
});

test("constructs outside the translated methods throw XercesNotModeled, never a different answer", () => {
  // Each line: pattern, options, target, what the jar gave (probe-regex.js / probe-regex-extra.js).
  const cases: [string, string | null, string, string][] = [
    ["[a-z]{2}(-[a-z]{2})?", "X", "ab-cd", "true"], // '?' (ParserForXMLSchema.processQuestion)
    ["[^abc]*", "X", "xyz", "true"], // [^...] (RangeToken.subtractRanges)
    ["ab", "X", "ab", "true"], // adjacent literals merge into a StringToken
    ["a", "X", "a", "true"], // one-character pattern: BMPattern fixed-string search
    ["a.c", "X", "abc", "true"], // '.' (Op.createDot)
    ["\\d+", "X", "12", "true"], // \d (getTokenForShorthand)
    ["", "X", "", "true"], // empty pattern (Token.createEmpty)
    ["(?#c)a", "X", "a", "true"], // comment group (Token.createEmpty)
    ["(?:a)", "X", "a", "ParseException: This expression is not supported in the current option setting."],
    ["[a-z]", "Xi", "A", "true"], // option i (RangeToken.getCaseInsensitiveToken)
    ["[0-9]+", null, "1", "true"], // not XML Schema mode (RegexParser.parseCharacterClass)
  ];
  for (const [pattern, options, target, jar] of cases) {
    assert.throws(
      () => new RegularExpression(pattern, options).matches(target),
      (e: unknown) => e instanceof XercesNotModeled,
      `${JSON.stringify(pattern)} ${JSON.stringify(options)} on ${JSON.stringify(target)} (jar: ${jar}) must throw XercesNotModeled`,
    );
  }
});
