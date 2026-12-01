/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/ChunkyByteArray.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The byte buffer the encoding recognizers look into before a reader is chosen: the first 16K of the
 * stream is read up front, byteAt() gives (signed) bytes by absolute offset, and the read methods hand the
 * buffered bytes on, then the rest of the underlying stream. Translated: the constructor, read(byte[], int,
 * int), rewind, byteAt (with its NullPointerException / ArrayIndexOutOfBoundsException recovery), close and
 * fill. Left out: read() and atEOF(int), which never ran (cp-xerces-coverage.txt) and have no caller here.
 * The Java bugs are kept: read(byte[], ...) only ever copies from the first chunk, and fill() at end of
 * stream marks the end with a 0xFF byte.
 */
import { type InputStream } from "./JavaIO.ts";
import { npe, throwJava } from "./java.ts";

const CHUNK_SHIFT = 14;
const CHUNK_SIZE = 1 << CHUNK_SHIFT;
const CHUNK_MASK = CHUNK_SIZE - 1;
const INITIAL_CHUNK_COUNT = 1 << (20 - CHUNK_SHIFT);

/** Java's (byte) cast of an unsigned 0..255 value */
function signed(b: number): number {
  return (b << 24) >> 24;
}

export class ChunkyByteArray implements InputStream {
  private fInputStream: InputStream | null = null;
  /** byte[][]: a null entry is a chunk not read yet */
  private fData: (Uint8Array | null)[] = new Array<Uint8Array | null>(INITIAL_CHUNK_COUNT).fill(null);
  private fLength = 0;
  private fOffset = 0;

  constructor(is: InputStream) {
    this.fInputStream = is;
    this.fill();
  }

  /** read(byte buffer[], int offset, int length); a null buffer skips (the Java's own null check) */
  read(buffer: Uint8Array | null, offset: number, length: number): number {
    const bytesLeft = this.fLength - this.fOffset;
    if (bytesLeft === 0) return this.fInputStream === null ? -1 : this.fInputStream.read(buffer, offset, length);
    if (length <= 0) return 0;
    const chunk = this.fData[0] ?? npe("ChunkyByteArray.read: fData[0]");
    if (length >= bytesLeft) {
      length = bytesLeft;
      if (this.fLength < CHUNK_SIZE) this.fInputStream = null;
    }
    if (buffer === null) {
      this.fOffset += length;
      return length;
    }
    const stop = offset + length;
    do {
      if (offset < 0 || offset >= buffer.length) throwJava("ArrayIndexOutOfBoundsException", String(offset));
      if (this.fOffset >= chunk.length) throwJava("ArrayIndexOutOfBoundsException", String(this.fOffset));
      buffer[offset++] = chunk[this.fOffset++]!;
    } while (offset < stop);
    return length;
  }

  rewind(): void {
    this.fOffset = 0;
  }

  /** byteAt(int offset): the byte, signed as Java's byte is */
  byteAt(offset: number): number {
    const chunk = offset >> CHUNK_SHIFT;
    const index = offset & CHUNK_MASK;
    if (chunk < 0 || chunk >= this.fData.length) {
      // catch (ArrayIndexOutOfBoundsException e): current chunk array is not big enough; resize
      // (a negative offset would fail the same way; arraycopy then keeps every chunk)
      const newdata = new Array<Uint8Array | null>(this.fData.length * 2).fill(null);
      for (let i = 0; i < this.fData.length; i++) newdata[i] = this.fData[i]!;
      this.fData = newdata;
    } else {
      const data = this.fData[chunk];
      // catch (NullPointerException ex): ignore -- let fill create new chunk
      if (data !== null && data !== undefined) return signed(data[index]!);
    }
    if (index === 0) {
      this.fill();
      const data = this.fData[chunk];
      if (data === null || data === undefined) {
        if (chunk < 0 || chunk >= this.fData.length) throwJava("ArrayIndexOutOfBoundsException", String(chunk));
        npe("ChunkyByteArray.byteAt: fData[chunk] after fill");
      }
      return signed(data[index]!);
    }
    return 0;
  }

  close(): void {
    if (this.fInputStream !== null) {
      this.fInputStream.close();
      this.fInputStream = null;
    }
  }

  /** Fill in the next chunk with additional data. */
  private fill(): void {
    const bufnum = this.fLength >> CHUNK_SHIFT;
    const data = new Uint8Array(CHUNK_SIZE);
    if (bufnum >= this.fData.length) throwJava("ArrayIndexOutOfBoundsException", String(bufnum));
    this.fData[bufnum] = data;
    let offset = 0;
    let capacity = CHUNK_SIZE;
    let result = 0;
    do {
      const is = this.fInputStream ?? npe("ChunkyByteArray.fill: fInputStream");
      result = is.read(data, offset, capacity);
      if (result === -1) {
        // data[offset] = (byte)0xff; offset < CHUNK_SIZE here, since the loop stops when capacity reaches 0
        data[offset] = 0xff;
        is.close();
        this.fInputStream = null;
        break;
      }
      if (result > 0) {
        this.fLength += result;
        offset += result;
        capacity -= result;
      }
    } while (capacity > 0);
  }
}
