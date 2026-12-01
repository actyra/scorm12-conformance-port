/**
 * Translated from the Java platform (JDK 8 java.math.BigDecimal and java.lang.Integer.parseInt), the
 * subset org.apache.xerces.validators.datatype (Xerces-J 1.4.4, Apache Software License 1.1) relies on.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * BigDecimal: an unscaled BigInt plus an int scale. Translated: the String constructor's grammar
 * (BigDecimal(char[],int,int) and parseExp), compareTo, scale, signum, movePointRight and toString
 * (layoutChars(true)). Left out: arithmetic, equals/hashCode, MathContext, every other constructor.
 * The NumberFormatException messages are not reproduced: every Xerces catch site replaces them.
 *
 * Character.isDigit / Character.digit(c, 10): Java accepts any Unicode Nd digit. javaDigit10 gives the
 * value of a BMP Nd char from its run of ten (Unicode encodes each decimal digit set as one contiguous
 * 0..9 run, and no two BMP runs touch). The JS engine's Unicode tables are newer than Java 8's (6.2), so a
 * digit set added after Unicode 6.2 is a digit here and not in the jar; that difference is not modeled.
 */
import { throwJava } from "../java.ts";

const ND = /^\p{Nd}$/u;

/** Character.digit(ch, 10): the digit value, or -1. */
export function javaDigit10(ch: number): number {
  if (ch >= 0x30 && ch <= 0x39) return ch - 0x30;
  if (ch < 0x80 || ch >= 0xd800 && ch <= 0xdfff) return -1;
  if (!ND.test(String.fromCharCode(ch))) return -1;
  let v = 0;
  while (v < 9 && ND.test(String.fromCharCode(ch - v - 1))) v++;
  return v;
}

/** Character.isDigit(ch) */
function isDigit(ch: number): boolean {
  return javaDigit10(ch) >= 0;
}

function nfe(s: string): never {
  throwJava("NumberFormatException", "For input string: \"" + s + "\"");
}

/** java.lang.Integer.parseInt(s) (radix 10) */
export function javaParseInt(s: string | null): number {
  if (s === null) throwJava("NumberFormatException", "null");
  let result = 0;
  let negative = false;
  let i = 0;
  const len = s.length;
  let limit = -2147483647;
  if (len > 0) {
    const firstChar = s.charCodeAt(0);
    if (firstChar < 0x30) {
      if (firstChar === 0x2d) {
        negative = true;
        limit = -2147483648;
      } else if (firstChar !== 0x2b) nfe(s);
      if (len === 1) nfe(s);
      i++;
    }
    const multmin = Math.trunc(limit / 10);
    while (i < len) {
      const digit = javaDigit10(s.charCodeAt(i++));
      if (digit < 0) nfe(s);
      if (result < multmin) nfe(s);
      result *= 10;
      if (result < limit + digit) nfe(s);
      result -= digit;
    }
  } else {
    nfe(s);
  }
  return negative ? result : -result;
}

/** java.math.BigDecimal, the subset described above. */
export class JavaBigDecimal {
  private readonly intVal: bigint;
  private readonly scaleValue: number;

  private constructor(intVal: bigint, scale: number) {
    this.intVal = intVal;
    this.scaleValue = scale;
  }

  /** new BigDecimal(String val) */
  static create_S(val: string | null): JavaBigDecimal {
    if (val === null) throwJava("NullPointerException");
    const len0 = val.length;
    // BigDecimal(char[] in, int offset, int len): in[offset] on an empty string is the
    // ArrayIndexOutOfBoundsException the constructor turns into NumberFormatException
    if (len0 === 0) nfe(val);
    let offset = 0;
    let len = len0;
    let isneg = false;
    if (val.charCodeAt(offset) === 0x2d) {
      isneg = true;
      offset++;
      len--;
    } else if (val.charCodeAt(offset) === 0x2b) {
      offset++;
      len--;
    }
    let dot = false;
    let exp = 0;
    let prec = 0;
    let scl = 0;
    let digits = "";
    for (; len > 0; offset++, len--) {
      const c = val.charCodeAt(offset);
      if (c >= 0x30 && c <= 0x39) {
        digits += String.fromCharCode(c);
        prec++;
        if (dot) ++scl;
        continue;
      }
      if (c === 0x2e) {
        if (dot) nfe(val);
        dot = true;
        continue;
      }
      if (isDigit(c)) {
        digits += String(javaDigit10(c));
        prec++;
        if (dot) ++scl;
        continue;
      }
      if (c === 0x65 || c === 0x45) {
        exp = JavaBigDecimal.parseExp(val, offset, len);
        // if ((int) exp != exp) throw NumberFormatException
        if ((exp | 0) !== exp) nfe(val);
        break;
      }
      nfe(val);
    }
    if (prec === 0) nfe(val);
    if (exp !== 0) {
      // adjustScale
      const adjustedScale = scl - exp;
      if (adjustedScale > 2147483647 || adjustedScale < -2147483648) throwJava("NumberFormatException", "Scale out of range.");
      scl = adjustedScale;
    }
    let intVal = BigInt(digits);
    if (isneg) intVal = -intVal;
    return new JavaBigDecimal(intVal, scl);
  }

  /** BigDecimal.parseExp: `offset` is at the 'e'/'E', `len` counts the chars left from it. */
  private static parseExp(s: string, offset: number, len: number): number {
    const at = (i: number): number => {
      // in[offset] past the end: ArrayIndexOutOfBoundsException, turned into NumberFormatException
      if (i >= s.length) nfe(s);
      return s.charCodeAt(i);
    };
    let exp = 0;
    offset++;
    let c = at(offset);
    len--;
    const negexp = c === 0x2d;
    if (negexp || c === 0x2b) {
      offset++;
      c = at(offset);
      len--;
    }
    if (len <= 0) nfe(s);
    while (len > 10 && (c === 0x30 || javaDigit10(c) === 0)) {
      offset++;
      c = at(offset);
      len--;
    }
    if (len > 10) nfe(s);
    for (;; len--) {
      let v: number;
      if (c >= 0x30 && c <= 0x39) {
        v = c - 0x30;
      } else {
        v = javaDigit10(c);
        if (v < 0) nfe(s);
      }
      exp = exp * 10 + v;
      if (len === 1) break;
      offset++;
      c = at(offset);
    }
    if (negexp) exp = -exp;
    return exp;
  }

  scale(): number {
    return this.scaleValue;
  }

  signum(): number {
    return this.intVal > 0n ? 1 : this.intVal < 0n ? -1 : 0;
  }

  compareTo(val: JavaBigDecimal): number {
    let a = this.intVal;
    let b = val.intVal;
    if (this.scaleValue < val.scaleValue) a *= 10n ** BigInt(val.scaleValue - this.scaleValue);
    else if (this.scaleValue > val.scaleValue) b *= 10n ** BigInt(this.scaleValue - val.scaleValue);
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /**
   * movePointRight(n): scale - n, raised to 0 when negative (setScale(0) multiplies the unscaled value).
   * checkScale's ArithmeticException for a scale outside int is left out: the only caller passes
   * n = scale(), so the new scale is always 0.
   */
  movePointRight(n: number): JavaBigDecimal {
    const newScale = this.scaleValue - n;
    if (newScale < 0) return new JavaBigDecimal(this.intVal * 10n ** BigInt(-newScale), 0);
    return new JavaBigDecimal(this.intVal, newScale);
  }

  /** toString(): layoutChars(true) */
  toString(): string {
    const scale = this.scaleValue;
    if (scale === 0) return this.intVal.toString();
    const neg = this.intVal < 0n;
    const coeff = (neg ? -this.intVal : this.intVal).toString();
    let buf = neg ? "-" : "";
    const adjusted = -scale + (coeff.length - 1);
    if (scale >= 0 && adjusted >= -6) {
      const pad = scale - coeff.length;
      if (pad >= 0) {
        buf += "0.";
        for (let i = 0; i < pad; i++) buf += "0";
        buf += coeff;
      } else {
        buf += coeff.substring(0, -pad) + "." + coeff.substring(-pad);
      }
    } else {
      buf += coeff[0];
      if (coeff.length > 1) buf += "." + coeff.substring(1);
      if (adjusted !== 0) {
        buf += "E";
        if (adjusted > 0) buf += "+";
        buf += String(adjusted);
      }
    }
    return buf;
  }
}
