/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/CharDataChunk.java,
 * src/org/apache/xerces/utils/ChunkyCharArray.java and src/org/apache/xerces/utils/QName.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * CharDataChunk keeps its reference counting and what a release does (the chunk forgets its number and
 * its previous chunk). Left out: the static free list that recycles released chunk objects. Every
 * manifest in the corpus is under 16384 chars, one chunk, so recycling never happens on ADL's inputs;
 * a new object per chunk is the same as a recycled one whose fields createChunk resets.
 */
import { type CharArray, arraycopy, charAt, newCharArray, newString, npe, setChar, throwJava } from "./java.ts";
import { EMPTY_STRING, StringPool, type StringProducer } from "./StringPool.ts";
import { ImplementationMessages, INT_PCN } from "./messages.ts";

export const CHUNK_SHIFT = 14;
export const CHUNK_SIZE = 1 << CHUNK_SHIFT;
export const CHUNK_MASK = CHUNK_SIZE - 1;

/** XMLEntityHandler.CharBuffer */
export interface CharBuffer {
  append(ch: number): void;
  appendString(s: string): void;
  appendChars(ch: CharArray, offset: number, length: number): void;
  length(): number;
  addString(offset: number, length: number): number;
  addSymbol(offset: number, length: number): number;
}

export class CharDataChunk implements StringProducer {
  private fStringPool: StringPool | null = null;
  private fRefCount = 0;
  private fChunk = 0;
  private fData: CharArray | null = null;
  private fNextChunk: CharDataChunk | null = null;
  private fPreviousChunk: CharDataChunk | null = null;

  static createChunk(stringPool: StringPool, prev: CharDataChunk | null): CharDataChunk {
    const newChunk = new CharDataChunk();
    newChunk.fStringPool = stringPool;
    newChunk.fRefCount = 1;
    newChunk.fChunk = prev === null ? 0 : prev.fChunk + 1;
    newChunk.fNextChunk = null;
    newChunk.fPreviousChunk = prev;
    if (prev !== null) {
      // the new chunk adopts the caller's reference to prev (see the Java comment)
      prev.setNextChunk(newChunk);
    }
    return newChunk;
  }

  chunkFor(offset: number): CharDataChunk {
    const firstChunk = offset >> CHUNK_SHIFT;
    if (firstChunk === this.fChunk) return this;
    let dataChunk = this.fPreviousChunk ?? npe("CharDataChunk.chunkFor");
    while (firstChunk !== dataChunk.fChunk) dataChunk = dataChunk.fPreviousChunk ?? npe("CharDataChunk.chunkFor");
    return dataChunk;
  }

  toCharArray(): CharArray | null {
    return this.fData;
  }

  setCharArray(data: CharArray | null): void {
    this.fData = data;
  }

  nextChunk(): CharDataChunk | null {
    return this.fNextChunk;
  }

  clearPreviousChunk(): boolean {
    if (this.fPreviousChunk !== null) {
      this.fPreviousChunk.clearNextChunk();
      this.fPreviousChunk.removeRef();
      this.fPreviousChunk = null;
      return true;
    }
    return false;
  }

  releaseChunk(): void {
    this.removeRef();
  }

  addString(offset: number, length: number): number {
    const chunk = offset >> CHUNK_SHIFT;
    if (chunk !== this.fChunk) {
      if (this.fPreviousChunk === null) throwJava("RuntimeException", new ImplementationMessages().createMessage(INT_PCN, null));
      return this.fPreviousChunk.addString(offset, length);
    }
    const lastChunk = (offset + length - 1) >> CHUNK_SHIFT;
    if (chunk === lastChunk) {
      this.addRef();
      return this.pool().addStringFromProducer(this, offset & CHUNK_MASK, length);
    }
    const str = this.toString(offset & CHUNK_MASK, length);
    return this.pool().addString(str);
  }

  addSymbol(offset: number, length: number, hashcode: number): number {
    const chunk = offset >> CHUNK_SHIFT;
    if (chunk !== this.fChunk) {
      if (this.fPreviousChunk === null) throwJava("RuntimeException", new ImplementationMessages().createMessage(INT_PCN, null));
      return this.fPreviousChunk.addSymbol(offset, length, hashcode);
    }
    const lastChunk = (offset + length - 1) >> CHUNK_SHIFT;
    if (chunk === lastChunk) {
      // (hashcode == 0: StringHasher.hashChars; the pool's symbol lookup does not need the value)
      let symbol = this.pool().lookupSymbol(this, offset & CHUNK_MASK, length, hashcode);
      if (symbol === -1) {
        const str = this.toString(offset & CHUNK_MASK, length);
        symbol = this.pool().addNewSymbol(str, hashcode);
      }
      return symbol;
    }
    const str = this.toString(offset & CHUNK_MASK, length);
    return this.pool().addSymbol(str);
  }

  append(charBuffer: CharBuffer, offset: number, length: number): void {
    let dataChunk: CharDataChunk | null = this.chunkFor(offset);
    let index = offset & CHUNK_MASK;
    let nbytes = index + length <= CHUNK_SIZE ? length : CHUNK_SIZE - index;
    while (true) {
      if (dataChunk === null) npe("CharDataChunk.append");
      charBuffer.appendChars(dataChunk.fData ?? npe("CharDataChunk.append"), index, nbytes);
      length -= nbytes;
      if (length === 0) break;
      dataChunk = dataChunk.fNextChunk;
      index = 0;
      nbytes = length <= CHUNK_SIZE ? length : CHUNK_SIZE;
    }
  }

  toString(offset: number, length: number): string {
    const data = this.fData ?? npe("CharDataChunk.toString");
    if (offset + length <= CHUNK_SIZE) return newString(data, offset, length);
    let sb = "";
    let nbytes = CHUNK_SIZE - offset;
    sb += newString(data, offset, nbytes);
    length -= nbytes;
    let aChunk = this.fNextChunk;
    do {
      if (aChunk === null) npe("CharDataChunk.toString");
      nbytes = length <= CHUNK_SIZE ? length : CHUNK_SIZE;
      sb += newString(aChunk.fData ?? npe("CharDataChunk.toString"), 0, nbytes);
      length -= nbytes;
      aChunk = aChunk.fNextChunk;
    } while (length > 0);
    return sb;
  }

  releaseString(_offset: number, _length: number): void {
    this.removeRef();
  }

  private pool(): StringPool {
    return this.fStringPool ?? npe("CharDataChunk.fStringPool");
  }

  private addRef(): void {
    this.fRefCount++;
  }

  private removeRef(): void {
    this.fRefCount--;
    if (this.fRefCount === 0) {
      this.fStringPool = null;
      this.fChunk = -1;
      this.fPreviousChunk = null;
      this.fNextChunk = null;
    }
  }

  private clearNextChunk(): void {
    if (this.fNextChunk !== null) this.fNextChunk.removeRef();
    this.fNextChunk = null;
  }

  private setNextChunk(nextChunk: CharDataChunk): void {
    if (this.fNextChunk !== null) throwJava("RuntimeException", "CharDataChunk::setNextChunk");
    nextChunk.addRef();
    this.fNextChunk = nextChunk;
  }
}

const INITIAL_CHUNK_SIZE = 1 << 7;

/** ChunkyCharArray: the parser's literal-data buffer (XMLEntityHandler.CharBuffer). */
export class ChunkyCharArray implements CharBuffer {
  private fStringPool: StringPool;
  private fCurrentChunk: CharDataChunk;
  private fCurrentData: CharArray | null = null;
  private fCurrentIndex = 0;
  private fLength = 0;

  constructor(stringPool: StringPool) {
    this.fStringPool = stringPool;
    this.fCurrentChunk = CharDataChunk.createChunk(stringPool, null);
  }

  length(): number {
    return this.fLength;
  }

  append(ch: number): void {
    if (this.fCurrentData === null) {
      // the NullPointerException catch
      this.fCurrentData = newCharArray(INITIAL_CHUNK_SIZE);
      this.fCurrentChunk.setCharArray(this.fCurrentData);
    } else if (this.fCurrentIndex >= this.fCurrentData.length) {
      // the ArrayIndexOutOfBoundsException catch
      if (this.fCurrentIndex === CHUNK_SIZE) {
        this.fCurrentChunk = CharDataChunk.createChunk(this.fStringPool, this.fCurrentChunk);
        this.fCurrentData = newCharArray(INITIAL_CHUNK_SIZE);
        this.fCurrentIndex = 0;
      } else {
        const newData = newCharArray(this.fCurrentIndex * 2);
        arraycopy(this.fCurrentData, 0, newData, 0, this.fCurrentIndex);
        this.fCurrentData = newData;
      }
      this.fCurrentChunk.setCharArray(this.fCurrentData);
    }
    setChar(this.fCurrentData, this.fCurrentIndex, ch);
    this.fCurrentIndex++;
    this.fLength++;
  }

  appendString(s: string): void {
    for (let i = 0; i < s.length; i++) this.append(s.charCodeAt(i));
  }

  appendChars(ch: CharArray, offset: number, length: number): void {
    while (length-- > 0) this.append(charAt(ch, offset++));
  }

  addString(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
    return this.fCurrentChunk.addString(offset, length);
  }

  addSymbol(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
    return this.fCurrentChunk.addSymbol(offset, length, 0);
  }
}

export class QName {
  prefix = -1;
  localpart = -1;
  rawname = -1;
  uri = EMPTY_STRING;

  constructor(prefix?: number, localpart?: number, rawname?: number, uri?: number) {
    if (prefix === undefined) this.clear();
    else this.setValues(prefix, localpart!, rawname!, uri ?? EMPTY_STRING);
  }

  setQName(qname: QName): void {
    this.prefix = qname.prefix;
    this.localpart = qname.localpart;
    this.rawname = qname.rawname;
    this.uri = qname.uri;
  }

  setValues(prefix: number, localpart: number, rawname: number, uri: number = EMPTY_STRING): void {
    this.prefix = prefix;
    this.localpart = localpart;
    this.rawname = rawname;
    this.uri = uri;
  }

  clear(): void {
    this.prefix = -1;
    this.localpart = -1;
    this.rawname = -1;
    this.uri = EMPTY_STRING;
  }

  static copy(q: QName): QName {
    const n = new QName();
    n.setQName(q);
    return n;
  }
}
