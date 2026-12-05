/**
 * org.adl.testsuite.metadata.rules.DatetypeRules, ported exactly.
 *
 * Quirks kept:
 *   - verifyDatetime returns only the character-length verdict (bl3); the date/time format check can
 *     only add WARNING messages, never fail the element
 *   - after a "greater than 200" WARNING or a "No text was found" FAILED the tokenizer and both
 *     SimpleDateFormat parses still run, so an empty <datetime> (whitespace only) is also tested as a
 *     date/time: "" fails both parses and draws the four WARNING lines
 *   - the yyyy-mm-dd parse is tried only when StringTokenizer(s, "-") yields exactly 3 tokens of
 *     lengths 4, 2, 2 (tokenizer: runs of "-" collapse, leading and trailing "-" ignored); the hh:mm:ss
 *     parse is tried whenever the date one was not tried or failed
 *   - both patterns use "mm", which is minutes: "yyyy-mm-dd" has no month field
 *   - SimpleDateFormat is lenient and DateFormat.parse(String) accepts trailing text, so "2003-99-99",
 *     "25:61:61", "12:30:00Z" and "2003-05-01T10:00:00" are all accepted (see javaDateFormatParses)
 *   - bl and bl2 (date / time verdicts) are declared outside the per-text-node loop and never reset; only
 *     one text node ever reaches the loop (n2 == 1), so this is not observable
 *   - the "nodeList == null" branch (Java line 115) is unreachable: getChildNodes() never returns null.
 *     It is kept, behind a nullable local, so the structure matches the original
 *   - verifyDescription passes "" as the element number, so its first message reads
 *     "Testing element  <description> for element <langstring>..." (two spaces)
 */
import { type Element, type XNode } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { StringTokenizer } from "../../java/runtime.ts";
import { childNodes, isTextOrCdata, MetadataUtil } from "../util.ts";

/**
 * Character.digit(c, 10) of Java 8 (Unicode 6.2) for one UTF-16 code unit: the code units of each run
 * are first .. first + 9 with digit values 0 .. 9. Recorded from the JVM in oracle/md-dateformat.json
 * ("digitRuns"); test/md-dateformat.test.ts checks this table against it for every code unit.
 * runtime.ts javaDigit uses JavaScript's \p{Nd} (a newer Unicode), which also accepts U+0DE6..U+0DEF
 * (Sinhala Lith) and U+A9F0..U+A9F9 (Myanmar Tai Laing), both Unicode 7.0, 20 code units in all;
 * Java 8 does not, so this file keeps its own table.
 */
const JAVA8_DIGIT_ZEROS: readonly number[] = [
  0x0030, 0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6,
  0x0d66, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xaa50, 0xabf0, 0xff10,
];

/** Java 8 Character.digit(ch, 10) for a UTF-16 code unit: 0..9, or -1. */
export function java8Digit(unit: number): number {
  for (const z of JAVA8_DIGIT_ZEROS) {
    if (unit >= z && unit <= z + 9) return unit - z;
  }
  return -1;
}

// en_US DecimalFormatSymbols of Java 8 (oracle/md-dateformat.json "numberFormat")
const NAN = "\uFFFD";
const INFINITY = "\u221E";
const MINUS = "-";
const EXPONENT = "E";
const DECIMAL = ".";
const LONG_MIN_REP = "9223372036854775808";

/**
 * DigitList.fitsIntoLong(isPositive, ignoreNegativeZero = true) on the digits an exponent subparse
 * collected: `sig` is the digits after the leading zeros (DecimalFormat.subparse skips leading zeros of
 * the integer part; decimalAt is their count, as no decimal point is ever taken in an exponent).
 */
function exponentFitsIntoLong(sig: string, isPositive: boolean): boolean {
  const decimalAt = sig.length;
  let count = sig.length;
  while (count > 0 && sig[count - 1] === "0") --count;
  if (count === 0) return true; // isPositive || ignoreNegativeZero, and ignoreNegativeZero is true
  if (decimalAt < count || decimalAt > 19) return false;
  if (decimalAt < 19) return true;
  for (let i = 0; i < count; ++i) {
    const c = sig[i]!;
    const max = LONG_MIN_REP[i]!;
    if (c > max) return false;
    if (c < max) return true;
  }
  if (count < decimalAt) return true;
  return !isPositive;
}

/**
 * DecimalFormat.subparse(text, pos, "", "-", digits, isExponent = true, status) followed by the caller's
 * fitsIntoLong check: the end index of an accepted exponent, or -1 when the caller breaks out without
 * taking it (no digit, or a value that does not fit in a long).
 */
function parseExponent(s: string, start: number): number {
  let p = start;
  // positive prefix "" always matches; the negative prefix "-" is longer, so it wins when present
  const negative = s.startsWith(MINUS, p);
  if (negative) p += MINUS.length;
  let sawDigit = false;
  let sig = "";
  for (; p < s.length; ++p) {
    let d = s.charCodeAt(p) - 0x30;
    if (d < 0 || d > 9) d = java8Digit(s.charCodeAt(p));
    if (d === 0) {
      sawDigit = true;
      if (sig.length !== 0) sig += "0";
    } else if (d > 0 && d <= 9) {
      sawDigit = true;
      sig += String(d);
    } else {
      break; // isExponent: the decimal, grouping and exponent branches are all closed
    }
  }
  if (!sawDigit) return -1;
  return exponentFitsIntoLong(sig, !negative) ? p : -1;
}

/**
 * DecimalFormat.parse(text, pos) of the formatter's integer-only, no-grouping en_US number format
 * (pattern "###0"): the index after the number, or -1 when parse returns null. The value is not needed:
 * the lenient calendar takes any int, and number.intValue() never throws.
 */
function parseNumber(s: string, start: number): number {
  if (s.startsWith(NAN, start)) return start + NAN.length; // checked before any prefix
  let p = start;
  if (s.startsWith(MINUS, p)) p += MINUS.length; // "-" (negative prefix) beats "" (positive prefix)
  if (s.startsWith(INFINITY, p)) return p + INFINITY.length;
  let sawDigit = false;
  for (; p < s.length; ++p) {
    const ch = s.charCodeAt(p);
    let d = ch - 0x30;
    if (d < 0 || d > 9) d = java8Digit(ch);
    if (d >= 0 && d <= 9) {
      sawDigit = true;
      continue;
    }
    if (s[p] === DECIMAL) break; // parseIntegerOnly
    // grouping is off, so the grouping separator falls through to the exponent test like any char
    if (s.startsWith(EXPONENT, p)) {
      const end = parseExponent(s, p + EXPONENT.length);
      if (end >= 0) p = end;
      break; // taken or not, the loop ends at the exponent
    }
    break;
  }
  if (!sawDigit) return -1;
  return p; // both suffixes are "", so whichever prefix matched, its suffix matches
}

/**
 * SimpleDateFormat.subParse for a numeric field (y, h, m, s, d are all parsed the same way here: no
 * field is followed by another field, so obeyCount is false, and hasFollowingMinusSign is false for the
 * en_US pattern "###0"): skip ' ' and '\t' only, fail at the end of the text, then parse a number.
 */
function subParse(s: string, start: number): number {
  let p = start;
  for (;;) {
    if (p >= s.length) return -1;
    const c = s.charCodeAt(p);
    if (c !== 0x20 && c !== 0x09) break;
    ++p;
  }
  return parseNumber(s, p);
}

/**
 * Whether new SimpleDateFormat(pattern).parse(s) returns without a ParseException, for the two
 * patterns DatetypeRules uses ("yyyy-mm-dd" and "hh:mm:ss": three numeric fields, two one-character
 * literals). Lenient, en_US, UTC: DateFormat.parse(String) throws only when the pattern did not match a
 * prefix of s; any text after the last field is ignored, and no field value is out of range.
 * Checked against the JVM by test/md-dateformat.test.ts (oracle/md-dateformat.json).
 */
export function javaDateFormatParses(pattern: "yyyy-mm-dd" | "hh:mm:ss", s: string): boolean {
  const sep = pattern === "yyyy-mm-dd" ? "-" : ":";
  let p = 0;
  for (let field = 0; field < 3; field++) {
    p = subParse(s, p);
    if (p < 0) return false;
    if (field < 2) {
      if (p >= s.length || s[p] !== sep) return false;
      ++p;
    }
  }
  return true;
}

export class DatetypeRules extends MetadataUtil {
  private datetypeNode: Element;

  constructor(node: Element) {
    super();
    this.datetypeNode = node;
  }

  verifyDatetime(): boolean {
    let bl = true;
    let bl2 = true;
    const n = 200;
    let bl3 = true;
    let string = "";
    let n2 = 0;
    const nodeList: XNode[] | null = childNodes(this.datetypeNode);
    if (nodeList !== null) {
      for (const node of nodeList) {
        if (!isTextOrCdata(node)) continue;
        ++n2;
      }
      if (n2 <= 0) {
        bl3 = false;
        this.setMessage(MessageType.FAILED, "DatetypeRules::verifyDatetime()", "No data was found in element <datetime> and fails the minimum character length test");
      } else if (n2 === 1) {
        for (const node of nodeList) {
          if (!isTextOrCdata(node)) continue;
          this.setMessage(MessageType.INFO, "DatetypeRules::verifyDatetime()", "Testing element <datetime>..");
          string = this.getTaggedData(this.datetypeNode);
          if (string.length > n) {
            this.setMessage(MessageType.WARNING, "DatetypeRules::verifyDatetime()", "The text contained in element <datetime> is greater than " + n);
          } else if (string.length < 1) {
            bl3 = false;
            this.setMessage(MessageType.FAILED, "DatetypeRules::verifyDatetime()", "No text was found in element <datetime> and fails the minimum character length test");
          } else {
            this.setMessage(MessageType.PASSED, "DatetypeRules::verifyDatetime()", "Character length for element <datetime> has been verified");
          }
          let bl4 = false;
          const stringTokenizer = new StringTokenizer(string, "-");
          const n4 = stringTokenizer.countTokens();
          if (n4 === 3) {
            const object2 = stringTokenizer.nextToken();
            const object = stringTokenizer.nextToken();
            const string3 = stringTokenizer.nextToken();
            if (object2.length === 4 && object.length === 2 && string3.length === 2) {
              bl4 = true;
            }
          }
          // object2 = new SimpleDateFormat("yyyy-mm-dd"); object = new SimpleDateFormat("hh:mm:ss")
          if (bl4) {
            if (!javaDateFormatParses("yyyy-mm-dd", string)) {
              bl = false; // catch (ParseException)
            }
          } else {
            bl = false;
          }
          if (!bl) {
            if (!javaDateFormatParses("hh:mm:ss", string)) {
              bl2 = false; // catch (ParseException)
            }
          }
          if (bl || bl2) {
            this.setMessage(MessageType.PASSED, "DatetypeRules::verifyDatetime()", "DateType for element <datetime> has been verified");
            continue;
          }
          this.setMessage(MessageType.WARNING, "DatetypeRules::verifyDatetime()", "DateType for element <datetime> may not contain a valid date or time format");
          this.setMessage(MessageType.WARNING, "DatetypeRules::verifyDatetime()", "Date/time used: " + string);
          // toLocalizedPattern() under en_US is the pattern itself (oracle/md-dateformat.json)
          this.setMessage(MessageType.WARNING, "DatetypeRules::verifyDatetime()", "Date format used for testing: International Standard Date notation (" + "yyyy-mm-dd" + ")");
          this.setMessage(MessageType.WARNING, "DatetypeRules::verifyDatetime()", "Time format used for testing: International Standard Notation for the Time of Day (" + "hh:mm:ss" + ")");
        }
      } else {
        bl3 = false;
        this.setMessage(MessageType.FAILED, "DatetypeRules::verifyDatetime()", "Too many text strings were found in <datetime> and fails the test");
      }
    } else {
      bl3 = false;
      this.setMessage(MessageType.FAILED, "DatetypeRules::verifyDatetime()", "No data was found in element <datetime> and fails the minimum character length test");
    }
    return bl3;
  }

  verifyDescription(): boolean {
    let bl = true;
    bl = this.verifyLangstring(this.datetypeNode, "<description>", "", 1000);
    return bl;
  }
}
