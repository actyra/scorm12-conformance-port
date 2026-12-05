/**
 * new java.lang.Long(String), translated from JDK 8 (Long(String) calls Long.parseLong(s, 10)). The only
 * number the eight rule classes parse is TechnicalRules.verifySize's `new Long(string2)`, and
 * src/java/runtime.ts has no long parser (parseJavaInt stops at the int range), so it lives here.
 *
 * JDK 8 Long.parseLong(s, 10):
 *   - null -> NumberFormatException("null"); "" -> NumberFormatException.forInputString("")
 *   - a first char below '0' must be '-' or '+' (anything else is an NFE), and must not be the whole string
 *   - every other char goes through Character.digit(ch, 10); a negative answer is an NFE
 *   - the value accumulates negatively against Long.MIN_VALUE (or -Long.MAX_VALUE), so overflow is an NFE
 *   - every NFE message is forInputString(s): For input string: "s"
 * The value is returned as a bigint (a long does not fit a JavaScript number).
 *
 * Java 1.4's Long.parseLong has no '+' branch ('+' fails Character.digit), so under the runtime's "1.4"
 * profile a leading '+' is an NFE, as parseJavaInt does it. The digit table below is Java 8's
 * (recorded from the JVM by oracle/md-probes/javanum-probe.js); Java 1.4's older Unicode tables are not
 * modeled.
 *
 * Character.digit(ch, 10) here is the JVM's own answer, not the JavaScript engine's \p{Nd}: Java 8 follows
 * Unicode 6.2, so the Sinhala Lith digits (U+0DE6..U+0DEF) and Myanmar Tai Laing digits (U+A9F0..U+A9F9),
 * added in Unicode 7.0, are not digits to the original and an NFE here. Each run below is a block of ten
 * UTF-16 code units holding the digits 0..9 in order. A supplementary-plane digit is two surrogate code
 * units, each answering -1, so it is an NFE, as in Java.
 */
import { getJavaProfile, throwJava } from "../../java/runtime.ts";

/** First code unit of each run of ten that Character.digit(ch, 10) maps to 0..9 on Java 8 (javanum-golden.json digitRuns). */
const DIGIT_ZEROS: readonly number[] = [
  48, 1632, 1776, 1984, 2406, 2534, 2662, 2790, 2918, 3046, 3174, 3302, 3430, 3664, 3792, 3872, 4160, 4240,
  6112, 6160, 6470, 6608, 6784, 6800, 6992, 7088, 7232, 7248, 42528, 43216, 43264, 43472, 43600, 44016, 65296,
];

/** Character.digit(ch, 10) on Java 8, for one UTF-16 code unit: the digit value, or -1. */
export function javaDigit10J8(unit: number): number {
  for (const zero of DIGIT_ZEROS) {
    if (unit >= zero && unit <= zero + 9) return unit - zero;
  }
  return -1;
}

const LONG_MIN = -9223372036854775808n;
const LONG_MAX = 9223372036854775807n;

function forInputString(s: string): never {
  throwJava("NumberFormatException", 'For input string: "' + s + '"');
}

/** new Long(s) / Long.parseLong(s, 10), as a bigint. */
export function parseJavaLong(s: string | null): bigint {
  if (s === null) throwJava("NumberFormatException", "null");
  let result = 0n;
  let negative = false;
  let i = 0;
  const len = s.length;
  let limit = -LONG_MAX;
  if (len === 0) forInputString(s);
  const firstChar = s.charCodeAt(0);
  if (firstChar < 0x30) {
    // a possible leading "+" or "-"
    if (firstChar === 0x2d) {
      negative = true;
      limit = LONG_MIN;
    } else if (firstChar !== 0x2b || getJavaProfile() !== "8") {
      forInputString(s);
    }
    if (len === 1) forInputString(s); // a lone "+" or "-"
    i++;
  }
  // multmin = limit / radix, Java long division truncating toward zero (as bigint division does)
  const multmin = limit / 10n;
  while (i < len) {
    // accumulating negatively avoids surprises near MAX_VALUE
    const digit = javaDigit10J8(s.charCodeAt(i++));
    if (digit < 0) forInputString(s);
    if (result < multmin) forInputString(s);
    result *= 10n;
    if (result < limit + BigInt(digit)) forInputString(s);
    result -= BigInt(digit);
  }
  return negative ? result : -result;
}
