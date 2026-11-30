/**
 * Port of org.adl.datamodels.DataModelValidator: the SCORM 1.2 CMI data type checks.
 * Each check mirrors the decompiled Java statement by statement, including its quirks
 * (noted inline) - conformance results must match the reference implementation.
 */
import { Element, type ValidatorName, type VocabularyName } from "./element.ts";
import { StringTokenizer, compareJavaDouble, isJava, parseJavaDouble, parseJavaInt, throwJava } from "../java/runtime.ts";

export const VOCABULARY: Record<Exclude<VocabularyName, "NULL">, readonly string[]> = {
  Mode: ["normal", "review", "browse"],
  Status: ["passed", "completed", "failed", "incomplete", "browsed", "not attempted"],
  Exit: ["", "time-out", "suspend", "logout"],
  Credit: ["credit", "no-credit"],
  Entry: ["", "ab-initio", "resume"],
  TimeLimitAction: ["", "exit,message", "exit,no message", "continue,message", "continue,no message"],
  Interaction: ["true-false", "choice", "fill-in", "matching", "performance", "likert", "sequencing", "numeric"],
  Result: ["correct", "wrong", "unanticipated", "neutral"],
};

/** Runs `fn`; a NumberFormatException means "not valid", anything else propagates. */
function nfeIsFalse(fn: () => boolean): boolean {
  try {
    return fn();
  } catch (e) {
    if (isJava(e, "NumberFormatException")) return false;
    throw e;
  }
}

export function checkBlank(_e: Element, s: string): boolean {
  return s.length === 0;
}

export function checkBoolean(_e: Element, s: string): boolean {
  return s === "true" || s === "false";
}

/** CMIFeedback: the reference implementation accepts anything. */
export function checkFeedback(_e: Element, _s: string): boolean {
  return true;
}

export function checkString255(_e: Element, s: string): boolean {
  return s.length <= 255;
}

export function checkString4096(_e: Element, s: string): boolean {
  return s.length <= 4096;
}

/** Blank is valid; otherwise a Java double in [0, 100] by Double.compareTo (so "-0" and "NaN" fail). */
export function checkScoreDecimal(e: Element, s: string): boolean {
  if (checkBlank(e, s)) return true;
  return nfeIsFalse(() => {
    const d = parseJavaDouble(s);
    return compareJavaDouble(d, 0) >= 0 && compareJavaDouble(d, 100) <= 0;
  });
}

/** Blank is valid; otherwise anything Java's Double parser accepts (including "NaN", "Infinity", "1f"). */
export function checkDecimal(e: Element, s: string): boolean {
  if (checkBlank(e, s)) return true;
  return nfeIsFalse(() => {
    parseJavaDouble(s);
    return true;
  });
}

export function checkVocabulary(e: Element, s: string): boolean {
  const vt: string = e.getVocabularyType();
  // Java: Hashtable.get(vt) returns null for ANY unknown name ("NULL" included), then
  // stringArray.length -> NullPointerException. Own-property lookup so "toString" etc. also miss.
  const list = Object.hasOwn(VOCABULARY, vt) ? VOCABULARY[vt as keyof typeof VOCABULARY] : null;
  if (list === null) throwJava("NullPointerException", `vocabulary ${vt}`);
  let ok = list.includes(s);
  if (vt === "Result" && !ok) ok = checkDecimal(e, s);
  return ok;
}

export function checkIdentifier(e: Element, s: string): boolean {
  return s.length <= 255 && s.indexOf(" ") === -1 && !checkBlank(e, s);
}

export function checkInteger(_e: Element, s: string): boolean {
  return nfeIsFalse(() => {
    const n = parseJavaInt(s);
    return n >= 0 && n <= 65536;
  });
}

/** Quirk: upper bound is 32768, not 32767. */
export function checkSInteger(_e: Element, s: string): boolean {
  return nfeIsFalse(() => {
    const n = parseJavaInt(s);
    return n >= -32768 && n <= 32768;
  });
}

/**
 * CMITime HH:MM:SS[.S]. Quirks reproduced: hours 0..24 and minutes 0..60 are accepted, the
 * fractional part is never validated, and a seconds token consisting only of "." throws
 * NoSuchElementException out of the validator.
 */
export function checkTime(_e: Element, s: string): boolean {
  let ok = false;
  const st = new StringTokenizer(s, ":");
  if (st.countTokens() === 3) {
    const hh = st.nextToken();
    const mm = st.nextToken();
    const ss = st.nextToken();
    if (hh.length === 2 && mm.length === 2 && ss.length <= 5) {
      try {
        const h = parseJavaInt(hh);
        const m = parseJavaInt(mm);
        if (h >= 0 && h <= 24 && m >= 0 && m <= 60) {
          ok = true;
          const st2 = new StringTokenizer(ss, ".");
          st2.countTokens();
          const whole = st2.nextToken();
          if (whole.length === 2) {
            parseJavaDouble(whole);
            ok = true;
          } else {
            ok = false;
          }
        }
      } catch (e) {
        if (!isJava(e, "NumberFormatException")) throw e;
        ok = false;
      }
    }
  }
  return ok;
}

/**
 * CMITimespan HHHH:MM:SS[.SS]. Quirks reproduced: blank is valid; the hours/minutes range result
 * is overwritten by the seconds check (so "-1:99:00" passes); a fraction longer than two digits
 * still passes when the whole seconds token fits in five characters.
 */
export function checkTimespan(e: Element, s: string): boolean {
  if (checkBlank(e, s)) return true;
  let ok = false;
  const st = new StringTokenizer(s, ":");
  if (st.countTokens() === 3) {
    const hh = st.nextToken();
    const mm = st.nextToken();
    const ss = st.nextToken();
    if (hh.length >= 2 && hh.length <= 4 && mm.length === 2 && ss.length <= 5) {
      try {
        const h = parseJavaInt(hh);
        const m = parseJavaInt(mm);
        if (h >= 0 && h <= 9999 && m >= 0 && m <= 99) ok = true;
        const st2 = new StringTokenizer(ss, ".");
        const n3 = st2.countTokens();
        const whole = st2.nextToken();
        if (whole.length === 2) {
          parseJavaDouble(whole);
          ok = true;
        } else {
          ok = false;
        }
        if (n3 === 2 && ok) {
          const frac = st2.nextToken();
          if (frac.length <= 2) parseJavaDouble(frac);
          ok = true;
        }
      } catch (e) {
        if (!isJava(e, "NumberFormatException")) throw e;
        ok = false;
      }
    }
  }
  return ok;
}

export const VALIDATORS: Record<ValidatorName, (e: Element, s: string) => boolean> = {
  checkBlank,
  checkBoolean,
  checkFeedback,
  checkString255,
  checkString4096,
  checkScoreDecimal,
  checkDecimal,
  checkVocabulary,
  checkIdentifier,
  checkInteger,
  checkSInteger,
  checkTime,
  checkTimespan,
};
