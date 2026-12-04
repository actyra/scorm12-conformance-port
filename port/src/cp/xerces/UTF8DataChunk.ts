/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/UTF8DataChunk.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * One 16K chunk of the UTF-8 bytes a UTF8Reader reads, and the StringProducer that turns a byte range
 * into a String for the StringPool (decoding UTF-8 without validating it, and turning CR and CR LF into
 * LF as it goes). Translated: every method cp-xerces-coverage.txt lists, with the Java's reference counting
 * and its quirks (clearPreviousChunk answers fChunk == 0 when there is no previous chunk; the 4-byte
 * decode masks the lead byte with 0x0f; a byte range that ends inside a sequence reads on past it).
 * slowChunkFor never ran and throws XercesNotModeled where chunkFor would call it.
 *
 * Left out, deliberately:
 *   - the static free list (fgFreeChunks). removeRef keeps one released chunk, with its byte[] still in
 *     it, and createChunk hands that object out again; UTF8Reader.fillCurrentChunk then reads into the
 *     recycled array. A recycled array differs from a fresh one only past the 0 byte that ends the data,
 *     which a parse reads only when the input ends inside a multi-byte sequence (the bytes it then takes
 *     are whatever an earlier parse in the same JVM left there). Here every chunk is new and its array
 *     zero-filled, which is what the first parse in a fresh JVM sees.
 *   - the static fgTempBuffer (toString's scratch char[]): a local string build gives the same String.
 */
import { CHUNK_MASK, CHUNK_SHIFT, CHUNK_SIZE, type CharBuffer } from "./CharDataChunk.ts";
import { XercesNotModeled, npe, throwJava, type CharArray } from "./java.ts";
import { ImplementationMessages, INT_PCN } from "./messages.ts";
import { EMPTY_STRING, finishHash, hashChar, type StringPool, type StringProducer } from "./StringPool.ts";

export { CHUNK_SHIFT, CHUNK_SIZE, CHUNK_MASK };

/** byte[] read with Java's bounds check, unsigned (every read here is followed by & 0xff) */
export function byteAt(data: Uint8Array | null, i: number): number {
  if (data === null) npe("byte[] is null");
  if (i < 0 || i >= data.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return data[i]!;
}

export class UTF8DataChunk implements StringProducer {
  private fStringPool: StringPool | null = null;
  private fRefCount = 0;
  private fChunk = 0;
  private fData: Uint8Array | null = null;
  private fNextChunk: UTF8DataChunk | null = null;
  private fPreviousChunk: UTF8DataChunk | null = null;

  /** createChunk(StringPool, UTF8DataChunk): always a new chunk (the free list is left out, see the header) */
  static createChunk(stringPool: StringPool, prev: UTF8DataChunk | null): UTF8DataChunk {
    const chunk = new UTF8DataChunk();
    chunk.init(stringPool, prev);
    return chunk;
  }

  toByteArray(): Uint8Array | null {
    return this.fData;
  }

  setByteArray(data: Uint8Array | null): void {
    this.fData = data;
  }

  nextChunk(): UTF8DataChunk | null {
    return this.fNextChunk;
  }

  clearPreviousChunk(): boolean {
    if (this.fPreviousChunk !== null) {
      this.fPreviousChunk.setNextChunk(null);
      this.fPreviousChunk.removeRef();
      this.fPreviousChunk = null;
      return true;
    }
    return this.fChunk === 0;
  }

  releaseChunk(): void {
    this.removeRef();
  }

  releaseString(_offset: number, _length: number): void {
    this.removeRef();
  }

  /**
   * toString(int offset, int length): offset is an index into this chunk, length a byte count. The
   * Java's (char) casts keep the low 16 bits, as & 0xffff does here.
   */
  toString(offset: number, length: number): string {
    const out: number[] = [];
    let dataChunk: UTF8DataChunk = this;
    const endOffset = offset + length;
    let index = offset & CHUNK_MASK;
    let data = this.fData;
    let skiplf = false;
    const next = () => {
      dataChunk = dataChunk.fNextChunk ?? npe("UTF8DataChunk.toString: fNextChunk");
      data = dataChunk.fData;
      index = 0;
    };
    while (offset < endOffset) {
      let b0 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if (b0 < 0x80) {
        if (skiplf) {
          skiplf = false;
          if (b0 === 0x0a) continue;
        }
        if (b0 === 0x0d) {
          b0 = 0x0a;
          skiplf = true;
        }
        out.push(b0);
        continue;
      }
      const b1 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if ((0xe0 & b0) === 0xc0) {
        // 110yyyyy 10xxxxxx
        const ch = ((0x1f & b0) << 6) + (0x3f & b1);
        out.push(ch & 0xffff);
        continue;
      }
      const b2 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if ((0xf0 & b0) === 0xe0) {
        // 1110zzzz 10yyyyyy 10xxxxxx
        const ch = ((0x0f & b0) << 12) + ((0x3f & b1) << 6) + (0x3f & b2);
        out.push(ch & 0xffff);
        continue;
      }
      const b3 = byteAt(data, index++) & 0xff; // 11110uuu 10uuzzzz 10yyyyyy 10xxxxxx
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      const ch = ((0x0f & b0) << 18) + ((0x3f & b1) << 12) + ((0x3f & b2) << 6) + (0x3f & b3);
      if (ch < 0x10000) {
        out.push(ch & 0xffff);
      } else {
        out.push((((ch - 0x00010000) >> 10) + 0xd800) & 0xffff);
        out.push((((ch - 0x00010000) & 0x3ff) + 0xdc00) & 0xffff);
      }
    }
    let s = "";
    for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.slice(i, i + 8192));
    return s;
  }

  /** equalsString(int offset, int length, char[] strChars, int strOffset, int strLength) */
  equalsString(offset: number, length: number, strChars: CharArray, strOffset: number, strLength: number): boolean {
    let dataChunk: UTF8DataChunk = this;
    const endOffset = offset + length;
    let index = offset & CHUNK_MASK;
    let data = this.fData;
    let skiplf = false;
    const next = () => {
      dataChunk = dataChunk.fNextChunk ?? npe("UTF8DataChunk.equalsString: fNextChunk");
      data = dataChunk.fData;
      index = 0;
    };
    const strChar = (i: number): number => {
      if (i < 0 || i >= strChars.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
      return strChars[i]!;
    };
    while (offset < endOffset) {
      if (strLength-- === 0) return false;
      let b0 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if (b0 < 0x80) {
        if (skiplf) {
          skiplf = false;
          if (b0 === 0x0a) continue;
        }
        if (b0 === 0x0d) {
          b0 = 0x0a;
          skiplf = true;
        }
        if (b0 !== strChar(strOffset++)) return false;
        continue;
      }
      const b1 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if ((0xe0 & b0) === 0xc0) {
        const ch = ((0x1f & b0) << 6) + (0x3f & b1);
        if (ch !== strChar(strOffset++)) return false;
        continue;
      }
      const b2 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if ((0xf0 & b0) === 0xe0) {
        const ch = ((0x0f & b0) << 12) + ((0x3f & b1) << 6) + (0x3f & b2);
        if (ch !== strChar(strOffset++)) return false;
        continue;
      }
      const b3 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      const ch = ((0x0f & b0) << 18) + ((0x3f & b1) << 12) + ((0x3f & b2) << 6) + (0x3f & b3);
      if (ch < 0x10000) {
        if (ch !== strChar(strOffset++)) return false;
      } else {
        // int comparisons: the surrogate values are not truncated to char here
        if (((ch - 0x00010000) >> 10) + 0xd800 !== strChar(strOffset++)) return false;
        if (strLength-- === 0) return false;
        if (((ch - 0x00010000) & 0x3ff) + 0xdc00 !== strChar(strOffset++)) return false;
      }
    }
    return strLength === 0;
  }

  addString(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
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
    if (length === 0) return EMPTY_STRING;
    const chunk = offset >> CHUNK_SHIFT;
    if (chunk !== this.fChunk) {
      if (this.fPreviousChunk === null) throwJava("RuntimeException", new ImplementationMessages().createMessage(INT_PCN, null));
      return this.fPreviousChunk.addSymbol(offset, length, hashcode);
    }
    const lastChunk = (offset + length - 1) >> CHUNK_SHIFT;
    const index = offset & CHUNK_MASK;
    if (chunk === lastChunk) {
      if (hashcode === 0) hashcode = this.getHashcode(index, length);
      // StringPool.lookupSymbol compares the producer's chars with each candidate (equalsString in the
      // Java); the stage-2 pool looks the decoded string up instead, which finds the same symbol
      let symbol = this.pool().lookupSymbol(this, index, length, hashcode);
      if (symbol === -1) {
        const str = this.toString(index, length);
        symbol = this.pool().addNewSymbol(str, hashcode);
      }
      return symbol;
    }
    const str = this.toString(index, length);
    return this.pool().addSymbol(str);
  }

  append(charBuffer: CharBuffer, offset: number, length: number): void {
    let dataChunk = this.chunkFor(offset);
    const endOffset = offset + length;
    let index = offset & CHUNK_MASK;
    let data = dataChunk.fData;
    let skiplf = false;
    const next = () => {
      dataChunk = dataChunk.fNextChunk ?? npe("UTF8DataChunk.append: fNextChunk");
      data = dataChunk.fData;
      index = 0;
    };
    while (offset < endOffset) {
      let b0 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if (b0 < 0x80) {
        if (skiplf) {
          skiplf = false;
          if (b0 === 0x0a) continue;
        }
        if (b0 === 0x0d) {
          b0 = 0x0a;
          skiplf = true;
        }
        charBuffer.append(b0);
        continue;
      }
      const b1 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if ((0xe0 & b0) === 0xc0) {
        const ch = ((0x1f & b0) << 6) + (0x3f & b1);
        charBuffer.append(ch & 0xffff);
        continue;
      }
      const b2 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      if ((0xf0 & b0) === 0xe0) {
        const ch = ((0x0f & b0) << 12) + ((0x3f & b1) << 6) + (0x3f & b2);
        charBuffer.append(ch & 0xffff);
        continue;
      }
      const b3 = byteAt(data, index++) & 0xff;
      offset++;
      if (index === CHUNK_SIZE && offset < endOffset) next();
      const ch = ((0x0f & b0) << 18) + ((0x3f & b1) << 12) + ((0x3f & b2) << 6) + (0x3f & b3);
      if (ch < 0x10000) charBuffer.append(ch & 0xffff);
      else {
        charBuffer.append((((ch - 0x00010000) >> 10) + 0xd800) & 0xffff);
        charBuffer.append((((ch - 0x00010000) & 0x3ff) + 0xdc00) & 0xffff);
      }
    }
  }

  /** the StringHasher hash of the decoded chars (no CR normalization, as in the Java) */
  private getHashcode(index: number, length: number): number {
    const endIndex = index + length;
    let hashcode = 0;
    const data = this.fData;
    while (index < endIndex) {
      const b0 = byteAt(data, index++) & 0xff;
      if ((b0 & 0x80) === 0) {
        hashcode = hashChar(hashcode, b0);
        continue;
      }
      const b1 = byteAt(data, index++) & 0xff;
      if ((0xe0 & b0) === 0xc0) {
        const ch = ((0x1f & b0) << 6) + (0x3f & b1);
        hashcode = hashChar(hashcode, ch);
        continue;
      }
      const b2 = byteAt(data, index++) & 0xff;
      if ((0xf0 & b0) === 0xe0) {
        const ch = ((0x0f & b0) << 12) + ((0x3f & b1) << 6) + (0x3f & b2);
        hashcode = hashChar(hashcode, ch);
        continue;
      }
      const b3 = byteAt(data, index++) & 0xff;
      const ch = ((0x0f & b0) << 18) + ((0x3f & b1) << 12) + ((0x3f & b2) << 6) + (0x3f & b3);
      if (ch < 0x10000) hashcode = hashChar(hashcode, ch);
      else {
        hashcode = hashChar(hashcode, ((ch - 0x00010000) >> 10) + 0xd800);
        hashcode = hashChar(hashcode, ((ch - 0x00010000) & 0x3ff) + 0xdc00);
      }
    }
    return finishHash(hashcode);
  }

  private init(stringPool: StringPool, prev: UTF8DataChunk | null): void {
    this.fStringPool = stringPool;
    this.fRefCount = 1;
    this.fChunk = prev === null ? 0 : prev.fChunk + 1;
    this.fNextChunk = null;
    this.fPreviousChunk = prev;
    if (prev !== null) {
      prev.addRef();
      prev.setNextChunk(this);
      prev.removeRef();
    }
  }

  private chunkFor(offset: number): UTF8DataChunk {
    if (offset >> CHUNK_SHIFT === this.fChunk) return this;
    throw new XercesNotModeled("UTF8DataChunk.slowChunkFor (appending a byte range that starts in an earlier chunk)");
  }

  private pool(): StringPool {
    return this.fStringPool ?? npe("UTF8DataChunk.fStringPool");
  }

  private addRef(): void {
    this.fRefCount++;
  }

  /** at 0 the Java also puts the chunk on the free list (left out, see the header); fData is kept */
  private removeRef(): void {
    this.fRefCount--;
    if (this.fRefCount === 0) {
      this.fStringPool = null;
      this.fChunk = -1;
      this.fPreviousChunk = null;
      this.fNextChunk = null;
    }
  }

  private setNextChunk(nextChunk: UTF8DataChunk | null): void {
    if (nextChunk === null) {
      if (this.fNextChunk !== null) this.fNextChunk.removeRef();
    } else if (this.fNextChunk === null) {
      nextChunk.addRef();
    } else throwJava("RuntimeException", "UTF8DataChunk::setNextChunk");
    this.fNextChunk = nextChunk;
  }
}
