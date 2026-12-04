/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/StringPool.java and
 * src/org/apache/xerces/utils/StringHasher.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Kept from the Java: index allocation (0 is the empty symbol, strings and symbols share one index
 * space, a released string's index goes on a free list and is reused next), lazy strings (a string added
 * from a StringProducer is materialized by the first toString, which releases the producer), and the
 * null-producer NullPointerException when a released string is read.
 *
 * Changed, without effect on behavior: the chunked two-level arrays are flat arrays indexed by the same
 * int (the chunk/index split is only storage), and the symbol hash buckets plus SymbolCache are a Map
 * from symbol text to index. Two symbols are the same symbol exactly when their characters are equal
 * (the Java compares hash first, then every char), which is what the Map key does.
 */
import { XercesNotModeled, i32, newCharArray, npe } from "./java.ts";
import type { CharArrayRange } from "./XMLEntityHandler.ts";

export const NULL_STRING = -1;
export const EMPTY_STRING = 0;

export interface StringProducer {
  toString(offset: number, length: number): string;
  releaseString(offset: number, length: number): void;
}

export function hashString(str: string, strLength: number): number {
  let hashcode = 0;
  for (let i = 0; i < strLength; i++) {
    const top = hashcode >> 24;
    hashcode = i32(hashcode + i32(i32(Math.imul(hashcode, 37)) + top + str.charCodeAt(i)));
  }
  hashcode = hashcode & 0x7fffffff;
  return hashcode === 0 ? 1 : hashcode;
}

export function hashChar(hashcode: number, ch: number): number {
  const top = hashcode >> 24;
  return i32(hashcode + i32(Math.imul(hashcode, 37) + top + ch));
}

export function finishHash(hashcode: number): number {
  hashcode = hashcode & 0x7fffffff;
  return hashcode === 0 ? 1 : hashcode;
}

export class StringPool {
  private fStringCount = 0;
  private fStringFreeList = -1;
  private fString: (string | null)[] = [];
  private fStringProducer: (StringProducer | null)[] = [];
  /** -1 marks a symbol; a released entry holds the next free-list index here */
  private fOffset: number[] = [];
  private fLength: number[] = [];
  private fSymbols = new Map<string, number>();

  constructor() {
    if (this.addSymbol("") !== EMPTY_STRING) throw new Error("UTL002 cannot happen");
  }

  private allocate(): number {
    let stringIndex: number;
    if (this.fStringFreeList !== -1) {
      stringIndex = this.fStringFreeList;
      this.fStringFreeList = this.fOffset[stringIndex]!;
    } else {
      stringIndex = this.fStringCount++;
    }
    return stringIndex;
  }

  addString(str: string): number {
    const stringIndex = this.allocate();
    this.fString[stringIndex] = str;
    this.fStringProducer[stringIndex] = null;
    this.fOffset[stringIndex] = 0;
    this.fLength[stringIndex] = str.length;
    return stringIndex;
  }

  addStringFromProducer(stringProducer: StringProducer, offset: number, length: number): number {
    const stringIndex = this.allocate();
    this.fString[stringIndex] = null;
    this.fStringProducer[stringIndex] = stringProducer;
    this.fOffset[stringIndex] = offset;
    this.fLength[stringIndex] = length;
    return stringIndex;
  }

  addSymbol(str: string): number {
    const found = this.fSymbols.get(str);
    if (found !== undefined) return found;
    return this.addNewSymbol(str, 0);
  }

  /** addSymbol(StringProducer, offset, length, hashcode) */
  addSymbolFromProducer(stringProducer: StringProducer, offset: number, length: number, _hashcode: number): number {
    const str = stringProducer.toString(offset, length);
    const found = this.fSymbols.get(str);
    if (found !== undefined) {
      stringProducer.releaseString(offset, length);
      return found;
    }
    const stringIndex = this.allocate();
    stringProducer.releaseString(offset, length);
    this.setSymbol(stringIndex, str);
    return stringIndex;
  }

  lookupSymbol(stringProducer: StringProducer, offset: number, length: number, _hashcode: number): number {
    const found = this.fSymbols.get(stringProducer.toString(offset, length));
    return found === undefined ? -1 : found;
  }

  addNewSymbol(str: string, _hashcode: number): number {
    const stringIndex = this.allocate();
    this.setSymbol(stringIndex, str);
    return stringIndex;
  }

  private setSymbol(stringIndex: number, str: string): void {
    this.fString[stringIndex] = str;
    this.fStringProducer[stringIndex] = null;
    this.fOffset[stringIndex] = -1;
    this.fLength[stringIndex] = str.length;
    this.fSymbols.set(str, stringIndex);
  }

  /** addSymbol(int stringIndex) */
  addSymbolForString(stringIndex: number): number {
    if (stringIndex < 0 || stringIndex >= this.fStringCount) return -1;
    if (this.fOffset[stringIndex] === -1) return stringIndex;
    let s = this.fString[stringIndex] ?? null;
    if (s === null) {
      const p = this.fStringProducer[stringIndex] ?? npe("StringPool.addSymbol(int): released string");
      s = p.toString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
      p.releaseString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
      this.fString[stringIndex] = s;
      this.fStringProducer[stringIndex] = null;
    }
    return this.addSymbol(s);
  }

  /**
   * getCharArrayRange: a symbol's chars. The Java points into the shared symbol cache; a copy of the
   * symbol's chars is the same sequence. A non-symbol index would read the cache at offset -1, which is
   * not modeled (element types handed in here are always symbols).
   */
  getCharArrayRange(symbolIndex: number, r: CharArrayRange): void {
    if (symbolIndex < 0 || symbolIndex >= this.fStringCount) {
      r.chars = null;
      r.offset = -1;
      r.length = -1;
      return;
    }
    if (this.fOffset[symbolIndex] !== -1) throw new XercesNotModeled("StringPool.getCharArrayRange of a non-symbol string");
    const str = this.fString[symbolIndex]!;
    const chars = newCharArray(str.length);
    for (let i = 0; i < str.length; i++) chars[i] = str.charCodeAt(i);
    r.chars = chars;
    r.offset = 0;
    r.length = this.fLength[symbolIndex]!;
  }

  equalNames(stringIndex1: number, stringIndex2: number): boolean {
    return stringIndex1 === stringIndex2;
  }

  private releaseStringInternal(stringIndex: number): void {
    this.fString[stringIndex] = null;
    this.fStringProducer[stringIndex] = null;
    this.fLength[stringIndex] = 0;
    this.fOffset[stringIndex] = this.fStringFreeList;
    this.fStringFreeList = stringIndex;
  }

  releaseString(stringIndex: number): void {
    if (stringIndex < 0 || stringIndex >= this.fStringCount) return;
    if (this.fOffset[stringIndex] !== -1) {
      const p = this.fStringProducer[stringIndex];
      if (p !== null && p !== undefined) p.releaseString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
      this.releaseStringInternal(stringIndex);
    }
  }

  toString(stringIndex: number): string | null {
    if (stringIndex < 0 || stringIndex >= this.fStringCount) return null;
    let s = this.fString[stringIndex];
    if (s !== null && s !== undefined) return s;
    const p = this.fStringProducer[stringIndex] ?? npe("StringPool.toString: released string " + stringIndex);
    s = p.toString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
    p.releaseString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
    this.fString[stringIndex] = s;
    this.fStringProducer[stringIndex] = null;
    return s;
  }

  orphanString(stringIndex: number): string | null {
    if (stringIndex < 0 || stringIndex >= this.fStringCount) return null;
    let s = this.fString[stringIndex];
    if (s === null || s === undefined) {
      const p = this.fStringProducer[stringIndex] ?? npe("StringPool.orphanString: released string " + stringIndex);
      s = p.toString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
      p.releaseString(this.fOffset[stringIndex]!, this.fLength[stringIndex]!);
      this.releaseStringInternal(stringIndex);
    } else if (this.fOffset[stringIndex] !== -1) {
      this.releaseStringInternal(stringIndex);
    }
    return s;
  }
}
