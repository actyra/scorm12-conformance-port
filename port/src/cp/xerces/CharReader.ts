/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/CharReader.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The java.io.Reader is JavaStringReader: ADL's FileReader over the manifest bytes, already decoded
 * from Cp1252 by the caller. read() hands out up to len chars per call and -1 at the end, as a Reader
 * does; how many chars one call returns only decides where chunk boundaries fall, and every corpus
 * manifest fits in one chunk.
 */
import { AbstractCharReader } from "./AbstractCharReader.ts";
import { CHUNK_SIZE } from "./CharDataChunk.ts";
import { charAt, newCharArray, npe, setChar, type CharArray } from "./java.ts";
import type { StringPool } from "./StringPool.ts";
import type { ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

export class JavaStringReader {
  private s: string;
  private pos = 0;
  constructor(s: string) {
    this.s = s;
  }
  read(cbuf: CharArray, off: number, len: number): number {
    if (len === 0) return 0;
    if (this.pos >= this.s.length) return -1;
    const n = Math.min(len, this.s.length - this.pos);
    for (let i = 0; i < n; i++) setChar(cbuf, off + i, this.s.charCodeAt(this.pos + i));
    this.pos += n;
    return n;
  }
  close(): void {}
}

export class CharReader extends AbstractCharReader {
  private fCharacterStream: JavaStringReader | null = null;
  private fCheckOverflow = false;
  private fOverflow: CharArray | null = null;
  private fOverflowOffset = 0;
  private fOverflowEnd = 0;
  private fOutputOffset = 0;
  private fSkipLinefeed = false;

  constructor(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, reader: JavaStringReader, stringPool: StringPool) {
    super(entityHandler, errorReporter, sendCharDataAsCharArray, stringPool);
    this.fCharacterStream = reader;
    this.fillCurrentChunk();
  }

  protected fillCurrentChunk(): number {
    const currentChunk = this.fCurrentChunk ?? npe("CharReader.fCurrentChunk");
    let recycledData: CharArray | null = currentChunk.toCharArray();
    this.fOutputOffset = 0;
    if (this.fCheckOverflow) {
      this.fMostRecentData = recycledData;
      if (this.fOverflowEnd < CHUNK_SIZE) {
        recycledData = null;
        if (this.fOverflowEnd > 0) {
          if (this.fMostRecentData === null || this.fMostRecentData.length < 1 + this.fOverflowEnd - this.fOverflowOffset)
            this.fMostRecentData = newCharArray(1 + this.fOverflowEnd - this.fOverflowOffset);
          this.copyNormalize(this.fOverflow!, this.fOverflowOffset, this.fMostRecentData, this.fOutputOffset);
        } else {
          if (this.fMostRecentData === null) this.fMostRecentData = newCharArray(1);
        }
        setChar(this.fMostRecentData, this.fOutputOffset, 0);
        this.fOverflow = null;
        this.fLength += this.fOutputOffset;
        this.fCurrentIndex = 0;
        currentChunk.setCharArray(this.fMostRecentData);
        return (this.fMostRecentChar = charAt(this.fMostRecentData, 0));
      }
      if (this.fMostRecentData === null || this.fMostRecentData.length < CHUNK_SIZE) this.fMostRecentData = newCharArray(CHUNK_SIZE);
      else recycledData = null;
      this.copyNormalize(this.fOverflow!, this.fOverflowOffset, this.fMostRecentData, this.fOutputOffset);
      this.fCheckOverflow = false;
    } else {
      if (this.fOverflow === null) {
        this.fOverflow = recycledData;
        if (this.fOverflow === null || this.fOverflow.length < CHUNK_SIZE) this.fOverflow = newCharArray(CHUNK_SIZE);
        else recycledData = null;
      }
      this.fMostRecentData = null;
    }
    while (true) {
      this.fOverflowOffset = 0;
      this.fOverflowEnd = 0;
      let capacity = CHUNK_SIZE;
      let result = 0;
      do {
        result = (this.fCharacterStream ?? npe("CharReader.fCharacterStream")).read(this.fOverflow!, this.fOverflowEnd, capacity);
        if (result === -1) {
          this.fCharacterStream!.close();
          this.fCharacterStream = null;
          if (this.fMostRecentData === null) {
            this.fMostRecentData = recycledData;
            if (this.fMostRecentData === null || this.fMostRecentData.length < 1 + this.fOverflowEnd) this.fMostRecentData = newCharArray(1 + this.fOverflowEnd);
            else recycledData = null;
            this.copyNormalize(this.fOverflow!, this.fOverflowOffset, this.fMostRecentData, this.fOutputOffset);
            this.fOverflow = null;
            setChar(this.fMostRecentData, this.fOutputOffset, 0);
          } else {
            const alldone = this.copyNormalize(this.fOverflow!, this.fOverflowOffset, this.fMostRecentData, this.fOutputOffset);
            if (alldone) {
              if (this.fOutputOffset === CHUNK_SIZE) {
                this.fCheckOverflow = true;
                this.fOverflowOffset = 0;
                this.fOverflowEnd = 0;
              } else {
                this.fOverflow = null;
                setChar(this.fMostRecentData, this.fOutputOffset, 0);
              }
            } else {
              this.fCheckOverflow = true;
            }
          }
          break;
        }
        if (result > 0) {
          this.fOverflowEnd += result;
          capacity -= result;
        }
      } while (capacity > 0);
      if (result === -1) break;
      if (this.fMostRecentData !== null) {
        const alldone = this.copyNormalize(this.fOverflow!, this.fOverflowOffset, this.fMostRecentData, this.fOutputOffset);
        if (this.fOutputOffset === CHUNK_SIZE) {
          if (!alldone) this.fCheckOverflow = true;
          break;
        }
      } else {
        this.fMostRecentData = recycledData;
        if (this.fMostRecentData === null || this.fMostRecentData.length < CHUNK_SIZE) this.fMostRecentData = newCharArray(CHUNK_SIZE);
        else recycledData = null;
        this.copyNormalize(this.fOverflow!, this.fOverflowOffset, this.fMostRecentData, this.fOutputOffset);
        if (this.fOutputOffset === CHUNK_SIZE) break;
      }
    }
    this.fLength += this.fOutputOffset;
    this.fCurrentIndex = 0;
    currentChunk.setCharArray(this.fMostRecentData);
    return (this.fMostRecentChar = charAt(this.fMostRecentData!, 0));
  }

  private copyNormalize(inp: CharArray, inOffset: number, out: CharArray, outOffset: number): boolean {
    const inEnd = this.fOverflowEnd;
    const outEnd = out.length;
    if (inOffset === inEnd) return true;
    let b = charAt(inp, inOffset);
    if (this.fSkipLinefeed) {
      this.fSkipLinefeed = false;
      if (b === 0x0a) {
        if (++inOffset === inEnd) return this.exitNormalize(inOffset, outOffset, true);
        b = charAt(inp, inOffset);
      }
    }
    while (outOffset < outEnd) {
      let inCount = inEnd - inOffset;
      let outCount = outEnd - outOffset;
      if (inCount > outCount) inCount = outCount;
      inOffset++;
      while (true) {
        while (b === 0x0d) {
          setChar(out, outOffset++, 0x0a);
          if (inOffset === inEnd) {
            this.fSkipLinefeed = true;
            return this.exitNormalize(inOffset, outOffset, true);
          }
          b = charAt(inp, inOffset);
          if (b === 0x0a) {
            if (++inOffset === inEnd) return this.exitNormalize(inOffset, outOffset, true);
            b = charAt(inp, inOffset);
          }
          if (outOffset === outEnd) return this.exitNormalize(inOffset, outOffset, false);
          inCount = inEnd - inOffset;
          outCount = outEnd - outOffset;
          if (inCount > outCount) inCount = outCount;
          inOffset++;
        }
        while (true) {
          setChar(out, outOffset++, b);
          if (--inCount === 0) break;
          b = charAt(inp, inOffset++);
          if (b === 0x0d) break;
        }
        if (inCount === 0) break;
      }
      if (inOffset === inEnd) break;
    }
    return this.exitNormalize(inOffset, outOffset, inOffset === inEnd);
  }

  private exitNormalize(inOffset: number, outOffset: number, result: boolean): boolean {
    this.fOverflowOffset = inOffset;
    this.fOutputOffset = outOffset;
    return result;
  }
}
