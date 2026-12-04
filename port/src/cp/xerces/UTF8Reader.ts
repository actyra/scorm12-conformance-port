/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/UTF8Reader.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The reader Xerces uses for a byte stream in UTF-8 (DefaultReaderFactory.createUTF8Reader with
 * USE_BYTE_READER_FOR_UTF8): it scans the bytes in place, 16K chunk by chunk (UTF8DataChunk), and only
 * decodes when a string is made. Statement by statement, Java names kept. It does not validate UTF-8:
 * continuation bytes are never checked, so a malformed sequence decodes to some character (the jar does
 * the same, see test/cp-xerces-bytes.test.ts). CR is not normalized in the stream; the scanning methods
 * count lines across CR / CR LF and UTF8DataChunk turns CR into LF when a string is made.
 *
 * The Java's constants USE_OUT_OF_LINE_LOAD_NEXT_BYTE = false and USE_TRY_CATCH_FOR_LOAD_NEXT_BYTE = true
 * select one form of the inlined "load next byte", which is exactly loadNextByte(): fCurrentOffset++,
 * fCurrentIndex++, then the byte, or slowLoadNextByte() when the index runs off the array (the
 * ArrayIndexOutOfBoundsException catch, so the test is against the array's length, not CHUNK_SIZE). The
 * inlined copies are written as calls to loadNextByte(), except the two in scanName that do not store
 * fMostRecentByte (loadNextByteNoStore).
 *
 * Translated: every method cp-xerces-coverage.txt lists as run (28), plus scanExpectedName,
 * skipPastNmtoken and skipToChar, which a mismatched end tag in a byte stream reaches (checked against the
 * jar). Never run, so they throw XercesNotModeled when reached: skippedMultiByteCharWithFlag (a name with a
 * non-ASCII character in skipPastName / skipPastNmtoken), scanInvalidChar,
 * scanCharRef, scanEntityValue, getMultiByteSymbolChar, copyMultiByteCharData,
 * copyAsciiCharData, appendCharData and slowAppendCharData (the last four, and the inlined fCharacters
 * stores, are the sendCharDataAsCharArray path, which ADL's DOMParser never takes). The private
 * addSymbol(int, int, int) never ran and has no caller here.
 *
 * scanMatchingName walks the SymbolCache trie (the Java's fast path for names). The stage-2 StringPool has
 * no SymbolCache; see the comment on scanMatchingName for why collecting the same characters and calling
 * StringPool.addSymbol gives the same symbol handle and the same reader state.
 */
import { XMLEntityReader, nn } from "./AbstractCharReader.ts";
import { type CharBuffer, type QName } from "./CharDataChunk.ts";
import { type InputStream } from "./JavaIO.ts";
import { JavaThrowable, XercesNotModeled, charAt, throwJava } from "./java.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";
import { CHUNK_SIZE, UTF8DataChunk, byteAt } from "./UTF8DataChunk.ts";
import * as XCP from "./XMLCharacterProperties.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharArrayRange, EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

const C = (s: string) => s.charCodeAt(0);

/** Java's (byte) value of an unsigned 0..255 byte: comparisons of a byte with a char are signed in Java */
function signedByte(data: Uint8Array | null, i: number): number {
  return (byteAt(data, i) << 24) >> 24;
}

/** s[i] of the Java char[], bounds-checked */
function charOf(s: string, i: number): number {
  if (i < 0 || i >= s.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return s.charCodeAt(i);
}

/** XMLCharacterProperties.fgCharFlags[ch], bounds-checked as the Java array access is */
function charFlag(ch: number): number {
  const flags = XCP.charFlags();
  if (ch < 0 || ch >= flags.length) throwJava("ArrayIndexOutOfBoundsException", String(ch));
  return flags[ch]!;
}

/** fgAsciiAttValueChar: 0 plain, 1 quote, 2 complex (tab, LF, CR, '&'), 3 '<', 4 invalid */
export const fgAsciiAttValueChar: readonly number[] = [
  4, 4, 4, 4, 4, 4, 4, 4, 4, 2, 2, 4, 4, 2, 4, 4,
  4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4,
  0, 0, 1, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

const cdata_string = [C("C"), C("D"), C("A"), C("T"), C("A"), C("[")];

export class UTF8Reader extends XMLEntityReader implements EntityReader {
  private fCharArrayRange: CharArrayRange;
  private fInputStream: InputStream | null = null;
  private fStringPool: StringPool;
  private fCurrentChunk: UTF8DataChunk | null = null;
  private fCurrentIndex = 0;
  private fMostRecentData: Uint8Array | null = null;
  private fMostRecentByte = 0;
  private fLength = 0;
  private fCallClearPreviousChunk = true;
  /** the length of fCharacters (char[CHUNK_SIZE]), the sendCharDataAsCharArray buffer, which is not modeled */
  private fCharDataLength = 0;

  constructor(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, dataStream: InputStream, stringPool: StringPool) {
    super(entityHandler, errorReporter, sendCharDataAsCharArray);
    this.fInputStream = dataStream;
    this.fStringPool = stringPool;
    // fStringPool.createCharArrayRange()
    this.fCharArrayRange = { chars: null, offset: 0, length: 0 };
    this.fCurrentChunk = UTF8DataChunk.createChunk(this.fStringPool, null);
    this.fillCurrentChunk();
  }

  private chunk(): UTF8DataChunk {
    return nn(this.fCurrentChunk, "UTF8Reader.fCurrentChunk");
  }

  addString(offset: number, length: number): number {
    if (length === 0) return 0;
    return this.chunk().addString(offset, length);
  }

  addSymbol(offset: number, length: number): number {
    if (length === 0) return 0;
    return this.chunk().addSymbol(offset, length, 0);
  }

  append(charBuffer: CharBuffer, offset: number, length: number): void {
    this.chunk().append(charBuffer, offset, length);
  }

  private slowLoadNextByte(): number {
    this.fCallClearPreviousChunk = true;
    const next = this.chunk().nextChunk();
    if (next !== null) {
      this.fCurrentChunk = next;
      this.fCurrentIndex = 0;
      this.fMostRecentData = next.toByteArray();
      return (this.fMostRecentByte = byteAt(this.fMostRecentData, this.fCurrentIndex) & 0xff);
    } else {
      this.fCurrentChunk = UTF8DataChunk.createChunk(this.fStringPool, this.fCurrentChunk);
      return this.fillCurrentChunk();
    }
  }

  private loadNextByte(): number {
    this.fCurrentOffset++;
    this.fCurrentIndex++;
    const data = nn(this.fMostRecentData, "UTF8Reader.fMostRecentData");
    // catch (ArrayIndexOutOfBoundsException ex) { return slowLoadNextByte(); }
    if (this.fCurrentIndex >= data.length) return this.slowLoadNextByte();
    this.fMostRecentByte = data[this.fCurrentIndex]! & 0xff;
    return this.fMostRecentByte;
  }

  /** the inlined load in scanName that reads b1/b2 without storing fMostRecentByte (slowLoadNextByte still does) */
  private loadNextByteNoStore(): number {
    this.fCurrentOffset++;
    this.fCurrentIndex++;
    const data = nn(this.fMostRecentData, "UTF8Reader.fMostRecentData");
    if (this.fCurrentIndex >= data.length) return this.slowLoadNextByte();
    return data[this.fCurrentIndex]! & 0xff;
  }

  private atEOF(offset: number): boolean {
    return offset > this.fLength;
  }

  override changeReaders(): EntityReader | null {
    const nextReader = super.changeReaders();
    this.chunk().releaseChunk();
    this.fCurrentChunk = null;
    this.fMostRecentData = null;
    this.fMostRecentByte = 0;
    return nextReader;
  }

  lookingAtChar(ch: number, skipPastChar: boolean): boolean {
    let b0 = this.fMostRecentByte;
    if (b0 !== ch) {
      if (b0 === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).lookingAtChar(ch, skipPastChar);
        }
      }
      if (ch === 0x0a && b0 === 0x0d) {
        if (skipPastChar) {
          this.fCarriageReturnCounter++;
          this.fCharacterCounter = 1;
          b0 = this.loadNextByte();
          if (b0 === 0x0a) {
            this.fLinefeedCounter++;
            this.loadNextByte();
          }
        }
        return true;
      }
      return false;
    }
    if (ch === 0x0d) return false;
    if (skipPastChar) {
      this.fCharacterCounter++;
      this.loadNextByte();
    }
    return true;
  }

  lookingAtValidChar(skipPastChar: boolean): boolean {
    let b0 = this.fMostRecentByte;
    if (b0 < 0x80) {
      // 0xxxxxxx
      if (b0 >= 0x20 || b0 === 0x09) {
        if (skipPastChar) {
          this.fCharacterCounter++;
          this.loadNextByte();
        }
        return true;
      }
      if (b0 === 0x0a) {
        if (skipPastChar) {
          this.fLinefeedCounter++;
          this.fCharacterCounter = 1;
          this.loadNextByte();
        }
        return true;
      }
      if (b0 === 0x0d) {
        if (skipPastChar) {
          this.fCarriageReturnCounter++;
          this.fCharacterCounter = 1;
          b0 = this.loadNextByte();
          if (b0 === 0x0a) {
            this.fLinefeedCounter++;
            this.loadNextByte();
          }
        }
        return true;
      }
      if (b0 === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).lookingAtValidChar(skipPastChar);
        }
      }
      return false;
    }
    const saveChunk = this.chunk();
    const saveIndex = this.fCurrentIndex;
    const saveOffset = this.fCurrentOffset;
    const b1 = this.loadNextByte();
    if ((0xe0 & b0) === 0xc0) {
      // 110yyyyy 10xxxxxx (0x80 to 0x7ff)
      if (skipPastChar) {
        this.fCharacterCounter++;
        this.loadNextByte();
      } else {
        this.fCurrentChunk = saveChunk;
        this.fCurrentIndex = saveIndex;
        this.fCurrentOffset = saveOffset;
        this.fMostRecentData = saveChunk.toByteArray();
        this.fMostRecentByte = b0;
      }
      return true; // [#x20-#xD7FF]
    }
    const b2 = this.loadNextByte();
    if ((0xf0 & b0) === 0xe0) {
      // 1110zzzz 10yyyyyy 10xxxxxx
      let result = false;
      if (!((b0 === 0xed && b1 >= 0xa0) || (b0 === 0xef && b1 === 0xbf && b2 >= 0xbe))) {
        // [#x20-#xD7FF] | [#xE000-#xFFFD]
        if (skipPastChar) {
          this.fCharacterCounter++;
          this.loadNextByte();
          return true;
        }
        result = true;
      }
      this.fCurrentChunk = saveChunk;
      this.fCurrentIndex = saveIndex;
      this.fCurrentOffset = saveOffset;
      this.fMostRecentData = saveChunk.toByteArray();
      this.fMostRecentByte = b0;
      return result;
    }
    const b3 = this.loadNextByte(); // 11110uuu 10uuzzzz 10yyyyyy 10xxxxxx
    let result = false;
    if ((b0 & 0xf8) === 0xf0 && (b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80 && (b3 & 0xc0) === 0x80) {
      if (!(b0 > 0xf4 || (b0 === 0xf4 && b1 >= 0x90))) {
        // [#x10000-#x10FFFF]
        if (skipPastChar) {
          this.fCharacterCounter++;
          this.loadNextByte();
          return true;
        }
        result = true;
      }
      this.fCurrentChunk = saveChunk;
      this.fCurrentIndex = saveIndex;
      this.fCurrentOffset = saveOffset;
      this.fMostRecentData = saveChunk.toByteArray();
      this.fMostRecentByte = b0;
      return result;
    } else {
      this.fCurrentChunk = saveChunk;
      this.fCurrentIndex = saveIndex;
      this.fCurrentOffset = saveOffset;
      this.fMostRecentData = saveChunk.toByteArray();
      this.fMostRecentByte = b0;
      return result;
    }
  }

  lookingAtSpace(skipPastChar: boolean): boolean {
    let ch = this.fMostRecentByte;
    if (ch > 0x20) return false;
    if (ch === 0x20 || ch === 0x09) {
      if (!skipPastChar) return true;
      this.fCharacterCounter++;
    } else if (ch === 0x0a) {
      if (!skipPastChar) return true;
      this.fLinefeedCounter++;
      this.fCharacterCounter = 1;
    } else if (ch === 0x0d) {
      if (!skipPastChar) return true;
      this.fCarriageReturnCounter++;
      this.fCharacterCounter = 1;
      ch = this.loadNextByte();
      if (ch !== 0x0a) return true;
      this.fLinefeedCounter++;
    } else {
      if (ch === 0) {
        // REVISIT - should we be checking this here ?
        if (this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).lookingAtSpace(skipPastChar);
        }
      }
      return false;
    }
    this.loadNextByte();
    return true;
  }

  /** reached by the scanner's recovery after a mismatched end tag (probe "etag-mismatch") */
  skipToChar(ch: number): void {
    // REVISIT - this will skip invalid characters without reporting them.
    let b0 = this.fMostRecentByte;
    while (true) {
      if (b0 === ch) return; // ch will always be an ascii character
      if (b0 === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          nn(this.changeReaders()).skipToChar(ch);
          return;
        }
        this.fCharacterCounter++;
      } else if (b0 === 0x0a) {
        this.fLinefeedCounter++;
        this.fCharacterCounter = 1;
      } else if (b0 === 0x0d) {
        this.fCarriageReturnCounter++;
        this.fCharacterCounter = 1;
        b0 = this.loadNextByte();
        if (b0 !== 0x0a) continue;
        this.fLinefeedCounter++;
      } else if (b0 < 0x80) {
        // 0xxxxxxx
        this.fCharacterCounter++;
      } else {
        this.fCharacterCounter++;
        if ((0xe0 & b0) === 0xc0) {
          // 110yyyyy 10xxxxxx
          this.loadNextByte();
        } else if ((0xf0 & b0) === 0xe0) {
          // 1110zzzz 10yyyyyy 10xxxxxx
          this.loadNextByte();
          this.loadNextByte();
        } else {
          // 11110uuu 10uuzzzz 10yyyyyy 10xxxxxx
          this.loadNextByte();
          this.loadNextByte();
          this.loadNextByte();
        }
      }
      b0 = this.loadNextByte();
    }
  }

  skipPastSpaces(): void {
    let ch = this.fMostRecentByte;
    while (true) {
      if (ch === 0x20 || ch === 0x09) {
        this.fCharacterCounter++;
      } else if (ch === 0x0a) {
        this.fLinefeedCounter++;
        this.fCharacterCounter = 1;
      } else if (ch === 0x0d) {
        this.fCarriageReturnCounter++;
        this.fCharacterCounter = 1;
        ch = this.loadNextByte();
        if (ch !== 0x0a) continue;
        this.fLinefeedCounter++;
      } else {
        if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) nn(this.changeReaders()).skipPastSpaces();
        return;
      }
      ch = this.loadNextByte();
    }
  }

  private skippedMultiByteCharWithFlag(_b0: number, _flag: number): boolean {
    throw new XercesNotModeled("UTF8Reader.skippedMultiByteCharWithFlag (a name with a multi-byte character)");
  }

  skipPastName(fastcheck: number): void {
    let b0 = this.fMostRecentByte;
    if (b0 < 0x80) {
      if (XCP.fgAsciiInitialNameChar[b0] === 0) return;
    } else {
      if (!this.skippedMultiByteCharWithFlag(b0, XCP.E_InitialNameCharFlag)) return;
    }
    while (true) {
      this.fCharacterCounter++;
      b0 = this.loadNextByte();
      if (fastcheck === b0) return;
      if (b0 < 0x80) {
        if (XCP.fgAsciiNameChar[b0] === 0) return;
      } else {
        if (!this.skippedMultiByteCharWithFlag(b0, XCP.E_NameCharFlag)) return;
      }
    }
  }

  /** reached from scanExpectedName (a mismatched end tag); see there */
  skipPastNmtoken(fastcheck: number): void {
    let b0 = this.fMostRecentByte;
    while (true) {
      if (fastcheck === b0) return;
      if (b0 < 0x80) {
        if (XCP.fgAsciiNameChar[b0] === 0) return;
      } else {
        if (!this.skippedMultiByteCharWithFlag(b0, XCP.E_NameCharFlag)) return;
      }
      this.fCharacterCounter++;
      b0 = this.loadNextByte();
    }
  }

  /** skippedString(char[] s): the byte/char comparisons are signed, as in Java */
  skippedString(s: string): boolean {
    const length = s.length;
    let data: Uint8Array | null = this.fMostRecentData;
    let index = this.fCurrentIndex + length;
    let sindex = length;
    // try { while (sindex-- > 0) if (data[--index] != s[sindex]) return false; ... }: the first access is
    // the highest index, so the ArrayIndexOutOfBoundsException comes there or not at all
    if (length > 0 && index - 1 >= nn(data, "UTF8Reader.skippedString: data").length) {
      // catch (ArrayIndexOutOfBoundsException ex)
      let i = 0;
      index = this.fCurrentIndex;
      while (index < CHUNK_SIZE) {
        if (signedByte(data, index++) !== charOf(s, i++)) return false;
      }
      const dataChunk = this.chunk();
      const savedOffset = this.fCurrentOffset;
      const savedIndex = this.fCurrentIndex;
      this.slowLoadNextByte();
      data = this.fMostRecentData;
      index = 0;
      while (i < length) {
        if (signedByte(data, index++) !== charOf(s, i++)) {
          this.fCurrentChunk = dataChunk;
          this.fCurrentIndex = savedIndex;
          this.fCurrentOffset = savedOffset;
          this.fMostRecentData = dataChunk.toByteArray();
          this.fMostRecentByte = byteAt(this.fMostRecentData, savedIndex) & 0xff;
          return false;
        }
      }
      this.fCurrentIndex = index;
    } else {
      while (sindex-- > 0) {
        if (signedByte(data, --index) !== s.charCodeAt(sindex)) return false;
      }
      this.fCurrentIndex += length;
    }
    this.fCharacterCounter += length;
    this.fCurrentOffset += length;
    const d = nn(data, "UTF8Reader.skippedString: data");
    if (this.fCurrentIndex >= d.length) this.slowLoadNextByte();
    else this.fMostRecentByte = d[this.fCurrentIndex]! & 0xff;
    return true;
  }

  scanInvalidChar(): number {
    throw new XercesNotModeled("UTF8Reader.scanInvalidChar");
  }

  scanCharRef(_hex: boolean): number {
    throw new XercesNotModeled("UTF8Reader.scanCharRef");
  }

  scanStringLiteral(): number {
    let single: boolean;
    if (!(single = this.lookingAtChar(C("'"), true)) && !this.lookingAtChar(C('"'), true)) {
      return EH.STRINGLIT_RESULT_QUOTE_REQUIRED;
    }
    const offset = this.fCurrentOffset;
    const qchar = single ? C("'") : C('"');
    while (!this.lookingAtChar(qchar, false)) {
      if (!this.lookingAtValidChar(true)) return EH.STRINGLIT_RESULT_INVALID_CHAR;
    }
    const stringIndex = this.chunk().addString(offset, this.fCurrentOffset - offset);
    this.lookingAtChar(qchar, true); // move past qchar
    return stringIndex;
  }

  scanAttValue(qchar: number, asSymbol: boolean): number {
    const offset = this.fCurrentOffset;
    let b0 = this.fMostRecentByte;
    while (true) {
      if (b0 < 0x80) {
        switch (fgAsciiAttValueChar[b0]) {
          case 1: // quote char
            if (b0 === qchar) {
              const length = this.fCurrentOffset - offset;
              const result = length === 0 ? EMPTY_STRING : asSymbol ? this.chunk().addSymbol(offset, length, 0) : this.chunk().addString(offset, length);
              this.fCharacterCounter++;
              this.loadNextByte();
              return result;
            }
          // falls through
          case 0: // non-special char
            this.fCharacterCounter++;
            b0 = this.loadNextByte();
            continue;
          case 2: // complex
            return EH.ATTVALUE_RESULT_COMPLEX;
          case 3: // less than
            return EH.ATTVALUE_RESULT_LESSTHAN;
          case 4: // invalid
            return EH.ATTVALUE_RESULT_INVALID_CHAR;
        }
      } else {
        if (!this.skipMultiByteCharData(b0)) return EH.ATTVALUE_RESULT_INVALID_CHAR;
        b0 = this.fMostRecentByte;
      }
    }
  }

  scanEntityValue(_qchar: number, _createString: boolean): number {
    throw new XercesNotModeled("UTF8Reader.scanEntityValue");
  }

  /**
   * Not in cp-xerces-coverage.txt (the byte path only read the well-formed serializer output there), but
   * any mismatched end tag in a byte stream reaches it (CONTENT_RESULT_START_OF_ETAG); translated and
   * checked against the jar (probe "etag-mismatch"). The Java's bugs are kept: a multi-byte character
   * after the last expected one breaks out with the reader still inside that character.
   */
  scanExpectedName(fastcheck: number, expectedName: CharArrayRange): boolean {
    const expected = expectedName.chars;
    let offset = expectedName.offset;
    const len = expectedName.length;
    let b0 = this.fMostRecentByte;
    let ch = 0;
    let i = 0;
    while (true) {
      if (b0 < 0x80) {
        ch = b0;
        if (i === len) break;
        if (ch !== charAt(nn(expected, "UTF8Reader.scanExpectedName: expected"), offset)) {
          this.skipPastNmtoken(fastcheck);
          return false;
        }
      } else {
        // REVISIT - optimize this with in-buffer lookahead.
        const saveChunk = this.chunk();
        const saveIndex = this.fCurrentIndex;
        const saveOffset = this.fCurrentOffset;
        const b1 = this.loadNextByteNoStore();
        if ((0xe0 & b0) === 0xc0) {
          // 110yyyyy 10xxxxxx
          ch = ((0x1f & b0) << 6) + (0x3f & b1);
          if (i === len) break;
          if (ch !== charAt(nn(expected, "UTF8Reader.scanExpectedName: expected"), offset)) {
            this.fCurrentChunk = saveChunk;
            this.fCurrentIndex = saveIndex;
            this.fCurrentOffset = saveOffset;
            this.fMostRecentData = saveChunk.toByteArray();
            this.fMostRecentByte = b0;
            this.skipPastNmtoken(fastcheck);
            return false;
          }
        } else {
          const b2 = this.loadNextByteNoStore();
          if ((0xf0 & b0) === 0xe0) {
            // 1110zzzz 10yyyyyy 10xxxxxx
            if ((b0 === 0xed && b1 >= 0xa0) || (b0 === 0xef && b1 === 0xbf && b2 >= 0xbe)) {
              this.fCurrentChunk = saveChunk;
              this.fCurrentIndex = saveIndex;
              this.fCurrentOffset = saveOffset;
              this.fMostRecentData = saveChunk.toByteArray();
              this.fMostRecentByte = b0;
              return false;
            }
            ch = ((0x0f & b0) << 12) + ((0x3f & b1) << 6) + (0x3f & b2);
            if (i === len) break;
            if (ch !== charAt(nn(expected, "UTF8Reader.scanExpectedName: expected"), offset)) {
              this.fCurrentChunk = saveChunk;
              this.fCurrentIndex = saveIndex;
              this.fCurrentOffset = saveOffset;
              this.fMostRecentData = saveChunk.toByteArray();
              this.fMostRecentByte = b0;
              this.skipPastNmtoken(fastcheck);
              return false;
            }
          } else {
            // 11110uuu 10uuzzzz 10yyyyyy 10xxxxxx
            this.fCurrentChunk = saveChunk;
            this.fCurrentIndex = saveIndex;
            this.fCurrentOffset = saveOffset;
            this.fMostRecentData = saveChunk.toByteArray();
            this.fMostRecentByte = b0;
            return false;
          }
        }
      }
      i++;
      offset++;
      this.fCharacterCounter++;
      b0 = this.loadNextByte();
    }
    if (ch === fastcheck) return true;
    if (ch < 0x80) {
      if (XCP.fgAsciiNameChar[ch] === 0) return true;
    } else {
      if ((charFlag(ch) & XCP.E_NameCharFlag) === 0) return true;
    }
    this.skipPastNmtoken(fastcheck);
    return false;
  }

  scanQName(fastcheck: number, qname: QName): void {
    const offset = this.fCurrentOffset;
    let ch = this.fMostRecentByte;
    if (ch < 0x80) {
      if (XCP.fgAsciiInitialNameChar[ch] === 0) {
        qname.clear();
        return;
      }
      if (ch === C(":")) {
        qname.clear();
        return;
      }
    } else {
      ch = this.getMultiByteSymbolChar(ch);
      this.fCurrentIndex--;
      this.fCurrentOffset--;
      if ((charFlag(ch) & XCP.E_InitialNameCharFlag) === 0) {
        qname.clear();
        return;
      }
    }
    let index = this.fCurrentIndex;
    let data: Uint8Array | null = this.fMostRecentData;
    let prefixend = -1;
    while (true) {
      this.fCharacterCounter++;
      this.fCurrentOffset++;
      index++;
      const d = nn(data, "UTF8Reader.scanQName: data");
      if (index >= d.length) {
        // catch (ArrayIndexOutOfBoundsException ex)
        ch = this.slowLoadNextByte();
        index = 0;
        data = this.fMostRecentData;
      } else ch = d[index]! & 0xff;
      if (fastcheck === ch) break;
      if (ch < 0x80) {
        if (XCP.fgAsciiNameChar[ch] === 0) break;
        if (ch === C(":")) {
          if (prefixend !== -1) break;
          prefixend = this.fCurrentOffset;
          const d2 = nn(data, "UTF8Reader.scanQName: data");
          if (index + 1 >= d2.length) {
            // catch (ArrayIndexOutOfBoundsException ex)
            const savedChunk = this.chunk();
            const savedOffset = this.fCurrentOffset;
            ch = this.slowLoadNextByte();
            this.fCurrentChunk = savedChunk;
            this.fCurrentOffset = savedOffset;
            this.fMostRecentData = savedChunk.toByteArray();
          } else ch = d2[index + 1]! & 0xff;
          let lpok = true;
          if (ch < 0x80) {
            if (XCP.fgAsciiInitialNameChar[ch] === 0 || ch === C(":")) lpok = false;
          } else {
            // the raw lead byte is looked up as a char (the Java does not decode it here)
            if ((charFlag(ch) & XCP.E_InitialNameCharFlag) === 0) lpok = false;
          }
          ch = C(":");
          if (!lpok) {
            prefixend = -1;
            break;
          }
        }
      } else {
        this.fCurrentIndex = index;
        this.fMostRecentByte = ch;
        ch = this.getMultiByteSymbolChar(ch);
        this.fCurrentIndex--;
        this.fCurrentOffset--;
        index = this.fCurrentIndex;
        if ((charFlag(ch) & XCP.E_NameCharFlag) === 0) break;
      }
    }
    this.fCurrentIndex = index;
    this.fMostRecentByte = ch;
    const length = this.fCurrentOffset - offset;
    qname.rawname = this.addSymbol(offset, length);
    qname.prefix = prefixend === -1 ? -1 : this.addSymbol(offset, prefixend - offset);
    qname.localpart = prefixend === -1 ? qname.rawname : this.addSymbol(prefixend + 1, this.fCurrentOffset - (prefixend + 1));
    qname.uri = EMPTY_STRING;
  }

  private getMultiByteSymbolChar(_b0: number): number {
    throw new XercesNotModeled("UTF8Reader.getMultiByteSymbolChar (a name continuing with a multi-byte character)");
  }

  scanName(fastcheck: number): number {
    let b0 = this.fMostRecentByte;
    let ch: number;
    if (b0 < 0x80) {
      if (XCP.fgAsciiInitialNameChar[b0] === 0) {
        if (b0 === 0 && this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).scanName(fastcheck);
        }
        return -1;
      }
      ch = b0;
    } else {
      const saveChunk = this.chunk();
      const saveIndex = this.fCurrentIndex;
      const saveOffset = this.fCurrentOffset;
      const b1 = this.loadNextByteNoStore();
      if ((0xe0 & b0) === 0xc0) {
        // 110yyyyy 10xxxxxx
        ch = ((0x1f & b0) << 6) + (0x3f & b1);
        if ((charFlag(ch) & XCP.E_InitialNameCharFlag) === 0) {
          // yyy yyxx xxxx (0x80 to 0x7ff)
          this.fCurrentChunk = saveChunk;
          this.fCurrentIndex = saveIndex;
          this.fCurrentOffset = saveOffset;
          this.fMostRecentData = saveChunk.toByteArray();
          this.fMostRecentByte = b0;
          return -1;
        }
      } else {
        const b2 = this.loadNextByteNoStore();
        if ((0xf0 & b0) === 0xe0) {
          // 1110zzzz 10yyyyyy 10xxxxxx
          if ((b0 === 0xed && b1 >= 0xa0) || (b0 === 0xef && b1 === 0xbf && b2 >= 0xbe)) {
            this.fCurrentChunk = saveChunk;
            this.fCurrentIndex = saveIndex;
            this.fCurrentOffset = saveOffset;
            this.fMostRecentData = saveChunk.toByteArray();
            this.fMostRecentByte = b0;
            return -1;
          }
          ch = ((0x0f & b0) << 12) + ((0x3f & b1) << 6) + (0x3f & b2);
          if ((charFlag(ch) & XCP.E_InitialNameCharFlag) === 0) {
            // zzzz yyyy yyxx xxxx (0x800 to 0xffff)
            this.fCurrentChunk = saveChunk;
            this.fCurrentIndex = saveIndex;
            this.fCurrentOffset = saveOffset;
            this.fMostRecentData = saveChunk.toByteArray();
            this.fMostRecentByte = b0;
            return -1;
          }
        } else {
          // 11110uuu 10uuzzzz 10yyyyyy 10xxxxxx
          this.fCurrentChunk = saveChunk;
          this.fCurrentIndex = saveIndex;
          this.fCurrentOffset = saveOffset;
          this.fMostRecentData = saveChunk.toByteArray();
          this.fMostRecentByte = b0;
          return -1;
        }
      }
    }
    this.fCharacterCounter++;
    b0 = this.loadNextByte();
    return this.scanMatchingName(ch, b0, fastcheck);
  }

  /**
   * scanMatchingName(int ch, int b0, int fastcheck). The Java looks the name up in the StringPool's
   * SymbolCache (a trie over the characters of every symbol) while it reads it, then returns the symbol
   * found there or makes a new one with createNonMatchingSymbol. Reproduced here without the trie, with
   * the same results:
   *   - Bytes consumed. Apart from the lengthOfOne shortcut (the byte after the first character is
   *     fastcheck: nothing more is read), both of the Java's loops (walking existing trie entries, then
   *     adding new ones) read the same way: while b0 is ASCII, not fastcheck and a name char, take it as
   *     the next character (fCharacterCounter++, loadNextByte()); a b0 >= 0x80 goes to
   *     getMultiByteSymbolChar, which never ran and is XercesNotModeled here. The loop below does exactly
   *     that, so fCurrentOffset, fCurrentIndex, fMostRecentByte and the counters end the same.
   *   - The handle. The SymbolCache holds every symbol the pool has (StringPool.addSymbol and
   *     addNewSymbol add each new symbol to it), so the trie walk ends at an existing symbol exactly when
   *     the pool already has one with these characters, and returns its index; otherwise
   *     createNonMatchingSymbol allocates the next string index (free list first, as every allocation
   *     does). StringPool.addSymbol(String) does the same: the existing index, or a new one from the same
   *     allocator. updateCacheLine only reorders trie entries and changes no result.
   */
  private scanMatchingName(ch: number, b0: number, fastcheck: number): number {
    const lengthOfOne = fastcheck === this.fMostRecentByte;
    let name = String.fromCharCode(ch);
    if (!lengthOfOne) {
      while (true) {
        if (b0 >= 0x80) {
          this.getMultiByteSymbolChar(b0);
          break;
        } else if (b0 === fastcheck || XCP.fgAsciiNameChar[b0] === 0) {
          break;
        } else {
          name += String.fromCharCode(b0);
          this.fCharacterCounter++;
          b0 = this.loadNextByte();
        }
      }
    }
    return this.fStringPool.addSymbol(name);
  }

  /** [14] CharData ::= [^<&]* - ([^<&]* ']]>' [^<&]*) */
  private recognizeMarkup(b0: number, element: QName): number {
    switch (b0) {
      case 0:
        return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
      case C("?"):
        this.fCharacterCounter++;
        this.loadNextByte();
        return EH.CONTENT_RESULT_START_OF_PI;
      case C("!"):
        this.fCharacterCounter++;
        b0 = this.loadNextByte();
        if (b0 === 0) {
          this.fCharacterCounter--;
          this.fCurrentOffset--;
          return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
        }
        if (b0 === C("-")) {
          this.fCharacterCounter++;
          b0 = this.loadNextByte();
          if (b0 === 0) {
            this.fCharacterCounter -= 2;
            this.fCurrentOffset -= 2;
            return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
          }
          if (b0 === C("-")) {
            this.fCharacterCounter++;
            b0 = this.loadNextByte();
            return EH.CONTENT_RESULT_START_OF_COMMENT;
          }
          break;
        }
        if (b0 === C("[")) {
          for (let i = 0; i < 6; i++) {
            this.fCharacterCounter++;
            b0 = this.loadNextByte();
            if (b0 === 0) {
              this.fCharacterCounter -= 2 + i;
              this.fCurrentOffset -= 2 + i;
              return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
            }
            if (b0 !== cdata_string[i]) return EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED;
          }
          this.fCharacterCounter++;
          this.loadNextByte();
          return EH.CONTENT_RESULT_START_OF_CDSECT;
        }
        break;
      case C("/"): {
        this.fCharacterCounter++;
        b0 = this.loadNextByte();
        const expectedName = element.rawname;
        // getCharArrayRange: the stage-2 pool hands out a copy of the symbol's chars at offset 0 (the Java
        // points into the SymbolCache's shared array); the comparisons below read only chars 0..len-1
        this.fStringPool.getCharArrayRange(expectedName, this.fCharArrayRange);
        const expected = this.fCharArrayRange.chars;
        let offset = this.fCharArrayRange.offset;
        const len = this.fCharArrayRange.length;
        // with len == 0 the Java's expected[offset] reads the next symbol's first char in the shared array
        if (expected !== null && len === 0) throw new XercesNotModeled("UTF8Reader.recognizeMarkup: an end tag for an empty element name");
        //
        // DEFECT !! - needs UTF8 multibyte support...
        //
        if (b0 === charAt(nn(expected, "UTF8Reader.recognizeMarkup: expected"), offset++)) {
          const savedChunk = this.chunk();
          const savedIndex = this.fCurrentIndex;
          const savedOffset = this.fCurrentOffset;
          for (let i = 1; i < len; i++) {
            b0 = this.loadNextByte();
            //
            // DEFECT !! - needs UTF8 multibyte support...
            //
            if (b0 !== charAt(expected!, offset++)) {
              this.fCurrentChunk = savedChunk;
              this.fCurrentIndex = savedIndex;
              this.fCurrentOffset = savedOffset;
              this.fMostRecentData = savedChunk.toByteArray();
              this.fMostRecentByte = byteAt(this.fMostRecentData, savedIndex) & 0xff;
              return EH.CONTENT_RESULT_START_OF_ETAG;
            }
          }
          this.fCharacterCounter += len; // REVISIT - double check this...
          this.fCharacterCounter++;
          b0 = this.loadNextByte();
          if (b0 === C(">")) {
            this.fCharacterCounter++;
            this.loadNextByte();
            return EH.CONTENT_RESULT_MATCHING_ETAG;
          }
          while (b0 === 0x20 || b0 === 0x09 || b0 === 0x0a || b0 === 0x0d) {
            if (b0 === 0x0a) {
              this.fLinefeedCounter++;
              this.fCharacterCounter = 1;
              b0 = this.loadNextByte();
            } else if (b0 === 0x0d) {
              this.fCarriageReturnCounter++;
              this.fCharacterCounter = 1;
              b0 = this.loadNextByte();
              if (b0 === 0x0a) {
                this.fLinefeedCounter++;
                b0 = this.loadNextByte();
              }
            } else {
              this.fCharacterCounter++;
              b0 = this.loadNextByte();
            }
            if (b0 === C(">")) {
              this.fCharacterCounter++;
              this.loadNextByte();
              return EH.CONTENT_RESULT_MATCHING_ETAG;
            }
          }
          // the counters are not restored (as in the Java)
          this.fCurrentChunk = savedChunk;
          this.fCurrentIndex = savedIndex;
          this.fCurrentOffset = savedOffset;
          this.fMostRecentData = savedChunk.toByteArray();
          this.fMostRecentByte = byteAt(this.fMostRecentData, savedIndex) & 0xff;
        }
        return EH.CONTENT_RESULT_START_OF_ETAG;
      }
      default:
        return EH.CONTENT_RESULT_START_OF_ELEMENT;
    }
    return EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED;
  }

  private recognizeReference(ch: number): number {
    if (ch === 0) return EH.CONTENT_RESULT_REFERENCE_END_OF_INPUT;
    // [67] Reference ::= EntityRef | CharRef
    // [68] EntityRef ::= '&' Name ';'
    // [66] CharRef ::= '&#' [0-9]+ ';' | '&#x' [0-9a-fA-F]+ ';'
    if (ch === C("#")) {
      this.fCharacterCounter++;
      this.loadNextByte();
      return EH.CONTENT_RESULT_START_OF_CHARREF;
    } else {
      return EH.CONTENT_RESULT_START_OF_ENTITYREF;
    }
  }

  /** fMostRecentData[fCurrentIndex + 1], outside any try in the Java */
  private byteAfterCurrent(): number {
    return byteAt(this.fMostRecentData, this.fCurrentIndex + 1);
  }

  scanContent(element: QName): number {
    if (this.fCallClearPreviousChunk && this.chunk().clearPreviousChunk()) this.fCallClearPreviousChunk = false;
    this.fCharDataLength = 0;
    const charDataOffset = this.fCurrentOffset;
    let ch = this.fMostRecentByte;
    if (ch < 0x80) {
      switch (XCP.fgAsciiWSCharData[ch]) {
        case 0:
          if (this.fSendCharDataAsCharArray) this.appendCharData(ch);
          this.fCharacterCounter++;
          ch = this.loadNextByte();
          break;
        case 1: // '<'
          this.fCharacterCounter++;
          ch = this.loadNextByte();
          if (!this.fInCDSect) return this.recognizeMarkup(ch, element);
          if (this.fSendCharDataAsCharArray) this.appendCharData(C("<"));
          break;
        case 2: // '&'
          this.fCharacterCounter++;
          ch = this.loadNextByte();
          if (!this.fInCDSect) return this.recognizeReference(ch);
          if (this.fSendCharDataAsCharArray) this.appendCharData(C("&"));
          break;
        case 3: // ']'
          this.fCharacterCounter++;
          ch = this.loadNextByte();
          if (ch !== C("]")) {
            if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
            break;
          }
          if (this.fCurrentIndex + 1 === CHUNK_SIZE) {
            const saveChunk = this.chunk();
            const saveIndex = this.fCurrentIndex;
            const saveOffset = this.fCurrentOffset;
            if (this.loadNextByte() !== C(">")) {
              this.fCurrentChunk = saveChunk;
              this.fCurrentIndex = saveIndex;
              this.fCurrentOffset = saveOffset;
              this.fMostRecentData = saveChunk.toByteArray();
              this.fMostRecentByte = C("]");
              if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
              break;
            }
          } else {
            if (this.byteAfterCurrent() !== C(">")) {
              if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
              break;
            }
            this.fCurrentIndex++;
            this.fCurrentOffset++;
          }
          this.loadNextByte();
          this.fCharacterCounter += 2;
          return EH.CONTENT_RESULT_END_OF_CDSECT;
        case 4: // invalid char
          if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) {
            this.changeReaders();
            return EH.CONTENT_RESULT_INVALID_CHAR; // REVISIT - not quite...
          }
          return EH.CONTENT_RESULT_INVALID_CHAR;
        case 5:
          do {
            if (ch === 0x0a) {
              this.fLinefeedCounter++;
              this.fCharacterCounter = 1;
            } else if (ch === 0x0d) {
              this.fCarriageReturnCounter++;
              this.fCharacterCounter = 1;
              ch = this.loadNextByte();
              if (ch !== 0x0a) {
                if (this.fSendCharDataAsCharArray) this.appendCharData(0x0a);
                if (ch === 0x20 || ch === 0x09 || ch === 0x0d) continue;
                break;
              }
              this.fLinefeedCounter++;
            } else {
              this.fCharacterCounter++;
            }
            if (this.fSendCharDataAsCharArray) this.appendCharData(ch);
            ch = this.loadNextByte();
          } while (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d);
          if (ch < 0x80) {
            switch (XCP.fgAsciiCharData[ch]) {
              case 0:
                if (this.fSendCharDataAsCharArray) this.appendCharData(ch);
                this.fCharacterCounter++;
                ch = this.loadNextByte();
                break;
              case 1: // '<'
                if (!this.fInCDSect) {
                  if (this.fSendCharDataAsCharArray) {
                    this.charArrayHandler("processWhitespace");
                  } else {
                    const stringIndex = this.addString(charDataOffset, this.fCurrentOffset - charDataOffset);
                    nn(this.fCharDataHandler).processWhitespace(stringIndex);
                  }
                  this.fCharacterCounter++;
                  ch = this.loadNextByte();
                  return this.recognizeMarkup(ch, element);
                }
                if (this.fSendCharDataAsCharArray) this.appendCharData(C("<"));
                this.fCharacterCounter++;
                ch = this.loadNextByte();
                break;
              case 2: // '&'
                if (!this.fInCDSect) {
                  this.whitespace(charDataOffset, this.fCurrentOffset);
                  this.fCharacterCounter++;
                  ch = this.loadNextByte();
                  return this.recognizeReference(ch);
                }
                if (this.fSendCharDataAsCharArray) this.appendCharData(C("&"));
                this.fCharacterCounter++;
                ch = this.loadNextByte();
                break;
              case 3: {
                // ']'
                const endOffset = this.fCurrentOffset;
                ch = this.loadNextByte();
                if (ch !== C("]")) {
                  this.fCharacterCounter++;
                  if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
                  break;
                }
                if (this.fCurrentIndex + 1 === CHUNK_SIZE) {
                  const saveChunk = this.chunk();
                  const saveIndex = this.fCurrentIndex;
                  const saveOffset = this.fCurrentOffset;
                  if (this.loadNextByte() !== C(">")) {
                    this.fCurrentChunk = saveChunk;
                    this.fCurrentIndex = saveIndex;
                    this.fCurrentOffset = saveOffset;
                    this.fMostRecentData = saveChunk.toByteArray();
                    this.fMostRecentByte = C("]");
                    this.fCharacterCounter++;
                    if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
                    break;
                  }
                } else {
                  if (this.byteAfterCurrent() !== C(">")) {
                    this.fCharacterCounter++;
                    if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
                    break;
                  }
                  this.fCurrentIndex++;
                  this.fCurrentOffset++;
                }
                this.loadNextByte();
                this.whitespace(charDataOffset, endOffset);
                this.fCharacterCounter += 3;
                return EH.CONTENT_RESULT_END_OF_CDSECT;
              }
              case 4: // invalid char
                this.whitespace(charDataOffset, this.fCurrentOffset);
                if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) {
                  this.changeReaders();
                  return EH.CONTENT_RESULT_INVALID_CHAR; // REVISIT - not quite...
                }
                return EH.CONTENT_RESULT_INVALID_CHAR;
            }
          } else {
            if (this.fSendCharDataAsCharArray) {
              if (!this.copyMultiByteCharData(ch)) {
                this.whitespace(charDataOffset, this.fCurrentOffset);
                return EH.CONTENT_RESULT_INVALID_CHAR;
              }
            } else if (!this.skipMultiByteCharData(ch)) {
              this.whitespace(charDataOffset, this.fCurrentOffset);
              return EH.CONTENT_RESULT_INVALID_CHAR;
            }
          }
          break;
      }
    } else {
      if (this.fSendCharDataAsCharArray) {
        if (!this.copyMultiByteCharData(ch)) return EH.CONTENT_RESULT_INVALID_CHAR;
      } else {
        if (!this.skipMultiByteCharData(ch)) return EH.CONTENT_RESULT_INVALID_CHAR;
      }
    }
    if (this.fSendCharDataAsCharArray) ch = this.copyAsciiCharData();
    else ch = this.skipAsciiCharData();
    while (true) {
      if (ch < 0x80) {
        switch (XCP.fgAsciiCharData[ch]) {
          case 0:
            if (this.fSendCharDataAsCharArray) this.appendCharData(ch);
            this.fCharacterCounter++;
            ch = this.loadNextByte();
            break;
          case 1: // '<'
            if (!this.fInCDSect) {
              if (this.fSendCharDataAsCharArray) {
                this.charArrayHandler("processCharacters");
              } else {
                const stringIndex = this.addString(charDataOffset, this.fCurrentOffset - charDataOffset);
                nn(this.fCharDataHandler).processCharacters(stringIndex);
              }
              this.fCharacterCounter++;
              ch = this.loadNextByte();
              return this.recognizeMarkup(ch, element);
            }
            if (this.fSendCharDataAsCharArray) this.appendCharData(C("<"));
            this.fCharacterCounter++;
            ch = this.loadNextByte();
            break;
          case 2: // '&'
            if (!this.fInCDSect) {
              this.characters(charDataOffset, this.fCurrentOffset);
              this.fCharacterCounter++;
              ch = this.loadNextByte();
              return this.recognizeReference(ch);
            }
            if (this.fSendCharDataAsCharArray) this.appendCharData(C("&"));
            this.fCharacterCounter++;
            ch = this.loadNextByte();
            break;
          case 3: {
            // ']'
            const endOffset = this.fCurrentOffset;
            ch = this.loadNextByte();
            if (ch !== C("]")) {
              this.fCharacterCounter++;
              if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
              break;
            }
            if (this.fCurrentIndex + 1 === CHUNK_SIZE) {
              const saveChunk = this.chunk();
              const saveIndex = this.fCurrentIndex;
              const saveOffset = this.fCurrentOffset;
              if (this.loadNextByte() !== C(">")) {
                this.fCurrentChunk = saveChunk;
                this.fCurrentIndex = saveIndex;
                this.fCurrentOffset = saveOffset;
                this.fMostRecentData = saveChunk.toByteArray();
                this.fMostRecentByte = C("]");
                this.fCharacterCounter++;
                if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
                break;
              }
            } else {
              if (this.byteAfterCurrent() !== C(">")) {
                this.fCharacterCounter++;
                if (this.fSendCharDataAsCharArray) this.appendCharData(C("]"));
                break;
              }
              this.fCurrentIndex++;
              this.fCurrentOffset++;
            }
            this.loadNextByte();
            this.characters(charDataOffset, endOffset);
            this.fCharacterCounter += 3;
            return EH.CONTENT_RESULT_END_OF_CDSECT;
          }
          case 4: // invalid char
            if (ch === 0x0a) {
              if (this.fSendCharDataAsCharArray) this.appendCharData(ch);
              this.fLinefeedCounter++;
              this.fCharacterCounter = 1;
              ch = this.loadNextByte();
              break;
            }
            if (ch === 0x0d) {
              if (this.fSendCharDataAsCharArray) this.appendCharData(0x0a);
              this.fCarriageReturnCounter++;
              this.fCharacterCounter = 1;
              ch = this.loadNextByte();
              if (ch === 0x0a) {
                this.fLinefeedCounter++;
                ch = this.loadNextByte();
              }
              break;
            }
            this.characters(charDataOffset, this.fCurrentOffset);
            if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) {
              this.changeReaders();
              return EH.CONTENT_RESULT_INVALID_CHAR; // REVISIT - not quite...
            }
            return EH.CONTENT_RESULT_INVALID_CHAR;
        }
      } else {
        if (this.fSendCharDataAsCharArray) {
          if (!this.copyMultiByteCharData(ch)) {
            this.characters(charDataOffset, this.fCurrentOffset);
            return EH.CONTENT_RESULT_INVALID_CHAR;
          }
        } else if (!this.skipMultiByteCharData(ch)) {
          this.characters(charDataOffset, this.fCurrentOffset);
          return EH.CONTENT_RESULT_INVALID_CHAR;
        }
        ch = this.fMostRecentByte;
      }
    }
  }

  private copyMultiByteCharData(_b0: number): boolean {
    throw new XercesNotModeled("UTF8Reader.copyMultiByteCharData (sendCharDataAsCharArray)");
  }

  /** decides by the lead byte only; continuation bytes are not checked */
  private skipMultiByteCharData(b0: number): boolean {
    const saveChunk = this.chunk();
    const saveOffset = this.fCurrentOffset;
    const saveIndex = this.fCurrentIndex;
    const b1 = this.loadNextByte();
    if ((0xe0 & b0) === 0xc0) {
      // 110yyyyy 10xxxxxx (0x80 to 0x7ff)
      this.loadNextByte();
      return true;
    }
    const b2 = this.loadNextByte();
    if ((0xf0 & b0) === 0xe0) {
      // 1110zzzz 10yyyyyy 10xxxxxx
      if ((b0 === 0xed && b1 >= 0xa0) || (b0 === 0xef && b1 === 0xbf && b2 >= 0xbe)) {
        this.fCurrentChunk = saveChunk;
        this.fCurrentIndex = saveIndex;
        this.fCurrentOffset = saveOffset;
        this.fMostRecentData = saveChunk.toByteArray();
        this.fMostRecentByte = b0;
        return false;
      }
      this.loadNextByte();
      return true;
    }
    this.loadNextByte(); // b3: 11110uuu 10uuzzzz 10yyyyyy 10xxxxxx
    if (b0 > 0xf4 || (b0 === 0xf4 && b1 >= 0x90)) {
      this.fCurrentChunk = saveChunk;
      this.fCurrentIndex = saveIndex;
      this.fCurrentOffset = saveOffset;
      this.fMostRecentData = saveChunk.toByteArray();
      this.fMostRecentByte = b0;
      return false;
    }
    this.loadNextByte();
    return true;
  }

  private copyAsciiCharData(): number {
    throw new XercesNotModeled("UTF8Reader.copyAsciiCharData (sendCharDataAsCharArray)");
  }

  private skipAsciiCharData(): number {
    let srcIndex = this.fCurrentIndex;
    let offset = this.fCurrentOffset - srcIndex;
    let data: Uint8Array | null = this.fMostRecentData;
    while (true) {
      let ch: number;
      const d = nn(data, "UTF8Reader.skipAsciiCharData: data");
      if (srcIndex >= d.length) {
        // catch (ArrayIndexOutOfBoundsException ex)
        offset += srcIndex;
        this.slowLoadNextByte();
        srcIndex = 0;
        data = this.fMostRecentData;
        ch = byteAt(data, srcIndex) & 0xff;
      } else ch = d[srcIndex]! & 0xff;
      if (ch >= 0x80) {
        this.fCurrentOffset = offset + srcIndex;
        this.fCurrentIndex = srcIndex;
        this.fMostRecentByte = ch;
        return ch;
      }
      if (XCP.fgAsciiCharData[ch] === 0) {
        this.fCharacterCounter++;
      } else if (ch === 0x0a) {
        this.fLinefeedCounter++;
        this.fCharacterCounter = 1;
      } else if (ch === 0x0d) {
        this.fCarriageReturnCounter++;
        this.fCharacterCounter = 1;
      } else {
        this.fCurrentOffset = offset + srcIndex;
        this.fCurrentIndex = srcIndex;
        this.fMostRecentByte = ch;
        return ch;
      }
      srcIndex++;
    }
  }

  /** appendCharData and the inlined fCharacters stores: the sendCharDataAsCharArray path */
  private appendCharData(_ch: number): void {
    throw new XercesNotModeled("UTF8Reader.appendCharData (sendCharDataAsCharArray)");
  }

  /** fCharDataHandler.processCharacters/processWhitespace(fCharacters, 0, fCharDataLength) */
  private charArrayHandler(what: string): never {
    throw new XercesNotModeled("UTF8Reader: fCharDataHandler." + what + "(char[], ...) (sendCharDataAsCharArray, length " + this.fCharDataLength + ")");
  }

  private characters(offset: number, endOffset: number): void {
    // REVISIT - need more up front bounds checking code of params...
    if (!this.fSendCharDataAsCharArray) {
      const stringIndex = this.addString(offset, endOffset - offset);
      nn(this.fCharDataHandler).processCharacters(stringIndex);
      return;
    }
    this.charArrayHandler("processCharacters");
  }

  private whitespace(offset: number, endOffset: number): void {
    // REVISIT - need more up front bounds checking code of params...
    if (!this.fSendCharDataAsCharArray) {
      const stringIndex = this.addString(offset, endOffset - offset);
      nn(this.fCharDataHandler).processWhitespace(stringIndex);
      return;
    }
    this.charArrayHandler("processWhitespace");
  }

  private fillCurrentChunk(): number {
    const currentChunk = this.chunk();
    let buf = currentChunk.toByteArray();
    if (this.fInputStream === null) {
      if (buf === null) buf = new Uint8Array(1);
      buf[0] = 0;
      this.fMostRecentData = buf;
      this.fCurrentIndex = 0;
      currentChunk.setByteArray(this.fMostRecentData);
      return (this.fMostRecentByte = this.fMostRecentData[0]! & 0xff);
    }
    if (buf === null) buf = new Uint8Array(CHUNK_SIZE);
    let offset = 0;
    let capacity = CHUNK_SIZE;
    let result = 0;
    do {
      try {
        result = this.fInputStream.read(buf, offset, capacity);
      } catch (e) {
        if (!(e instanceof JavaThrowable && e.isA("IOException"))) throw e;
        result = -1;
      }
      if (result === -1) {
        // We have reached the end of the stream.
        this.fInputStream.close();
        this.fInputStream = null;
        // try { buf[offset] = 0; } catch (ArrayIndexOutOfBoundsException ex) {}
        if (offset < buf.length) buf[offset] = 0;
        break;
      }
      if (result > 0) {
        offset += result;
        capacity -= result;
      }
    } while (capacity > 0);
    this.fMostRecentData = buf;
    this.fLength += offset;
    this.fCurrentIndex = 0;
    currentChunk.setByteArray(this.fMostRecentData);
    return (this.fMostRecentByte = this.fMostRecentData[0]! & 0xff);
  }
}
