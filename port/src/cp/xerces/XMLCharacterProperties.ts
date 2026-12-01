/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/XMLCharacterProperties.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The table literals are in XMLCharacterPropertiesTables.ts, generated from the Java source.
 */
import {
  fgAsciiXDigitChar, fgAsciiAlphaChar, fgAsciiEncNameChar, fgAsciiPubidChar, fgAsciiInitialNameChar, fgAsciiNameChar,
  fgAsciiInitialNCNameChar, fgAsciiNCNameChar, fgAsciiCharData, fgAsciiWSCharData,
  fgCharDataRanges, fgInitialNameCharRanges, fgNameCharRanges,
} from "./XMLCharacterPropertiesTables.ts";
import { throwJava } from "./java.ts";

export {
  fgAsciiXDigitChar, fgAsciiAlphaChar, fgAsciiEncNameChar, fgAsciiPubidChar, fgAsciiInitialNameChar, fgAsciiNameChar,
  fgAsciiInitialNCNameChar, fgAsciiNCNameChar, fgAsciiCharData, fgAsciiWSCharData,
};

/** byte table index with Java's bounds check (every caller has already tested ch <= 'z' or ch < 0x80). */
function at(table: readonly number[], ch: number): number {
  const v = table[ch];
  if (v === undefined) throwJava("ArrayIndexOutOfBoundsException", String(ch));
  return v;
}

export function validVersionNum(version: string): boolean {
  const len = version.length;
  if (len === 0) return false;
  for (let i = 0; i < len; i++) {
    const ch = version.charCodeAt(i);
    if (ch > 0x7a || at(fgAsciiNameChar, ch) === 0) return false;
  }
  return true;
}

export function validEncName(encoding: string): boolean {
  const len = encoding.length;
  if (len === 0) return false;
  let ch = encoding.charCodeAt(0);
  if (ch > 0x7a || at(fgAsciiAlphaChar, ch) === 0) return false;
  for (let i = 1; i < len; i++) {
    ch = encoding.charCodeAt(i);
    if (ch > 0x7a || at(fgAsciiEncNameChar, ch) === 0) return false;
  }
  return true;
}

export function validPublicId(publicId: string): number {
  const len = publicId.length;
  if (len === 0) return -1;
  for (let i = 0; i < len; i++) {
    const ch = publicId.charCodeAt(i);
    if (ch > 0x7a || at(fgAsciiPubidChar, ch) === 0) return i;
  }
  return -1;
}

export function validName(name: string): boolean {
  const len = name.length;
  if (len === 0) return false;
  let ch = name.charCodeAt(0);
  if (ch > 0x7a) {
    if ((charFlags()[ch]! & E_InitialNameCharFlag) === 0) return false;
  } else if (at(fgAsciiInitialNameChar, ch) === 0) return false;
  for (let i = 1; i < len; i++) {
    ch = name.charCodeAt(i);
    if (ch > 0x7a) {
      if ((charFlags()[ch]! & E_NameCharFlag) === 0) return false;
    } else if (at(fgAsciiNameChar, ch) === 0) return false;
  }
  return true;
}

export function validNCName(name: string): boolean {
  const len = name.length;
  if (len === 0) return false;
  let ch = name.charCodeAt(0);
  if (ch > 0x7a) {
    if ((charFlags()[ch]! & E_InitialNameCharFlag) === 0) return false;
  } else if (at(fgAsciiInitialNCNameChar, ch) === 0) return false;
  for (let i = 1; i < len; i++) {
    ch = name.charCodeAt(i);
    if (ch > 0x7a) {
      if ((charFlags()[ch]! & E_NameCharFlag) === 0) return false;
    } else if (at(fgAsciiNCNameChar, ch) === 0) return false;
  }
  return true;
}

export function validNmtoken(nmtoken: string): boolean {
  const len = nmtoken.length;
  if (len === 0) return false;
  for (let i = 0; i < len; i++) {
    const ch = nmtoken.charCodeAt(i);
    if (ch > 0x7a) {
      if ((charFlags()[ch]! & E_NameCharFlag) === 0) return false;
    } else if (at(fgAsciiNameChar, ch) === 0) {
      return false;
    }
  }
  return true;
}

export const E_CharDataFlag = 1 << 0;
export const E_InitialNameCharFlag = 1 << 1;
export const E_NameCharFlag = 1 << 2;

let fgCharFlags: Uint8Array | null = null;

/**
 * XMLCharacterProperties.initCharFlags() followed by a read of fgCharFlags. Java code calls
 * initCharFlags() before its first fgCharFlags use (the readers through fCalledCharPropInit); the
 * validName family reads fgCharFlags assuming someone already did. Initializing lazily here gives the
 * same table either way; a Java NullPointerException from reading it uninitialized is not reachable on
 * ADL's path, because the readers initialize it before any name with a char above 0x7F is validated.
 */
export function charFlags(): Uint8Array {
  initCharFlags();
  return fgCharFlags!;
}

export function initCharFlags(): void {
  if (fgCharFlags === null) {
    fgCharFlags = new Uint8Array(0x10000);
    setFlagForRange(fgCharDataRanges, E_CharDataFlag);
    setFlagForRange(fgInitialNameCharRanges, E_InitialNameCharFlag | E_NameCharFlag);
    setFlagForRange(fgNameCharRanges, E_NameCharFlag);
  }
}

function setFlagForRange(ranges: readonly number[], flag: number): void {
  let i: number;
  let ch: number;
  for (i = 0; (ch = ranges[i]!) !== 0; i += 2) {
    const endch = ranges[i + 1]!;
    while (ch <= endch) fgCharFlags![ch++] |= flag;
  }
  for (i++; (ch = ranges[i]!) !== 0; i++) fgCharFlags![ch] |= flag;
}

