/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/XMLEntityReader.java and
 * src/org/apache/xerces/readers/AbstractCharReader.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Statement-by-statement, Java names kept. Chars are numbers (UTF-16 code units); char[] is a
 * bounds-checked Uint16Array. A method of a reader that has already handed over to the next one
 * (fStillActive false) gets null from changeReaders(), and dereferencing it is the Java
 * NullPointerException (nn()).
 */
import { CHUNK_MASK, CHUNK_SIZE, CharDataChunk, type CharBuffer, type QName } from "./CharDataChunk.ts";
import { charAt, npe, type CharArray } from "./java.ts";
import { EMPTY_STRING, finishHash, hashChar, type StringPool } from "./StringPool.ts";
import * as XCP from "./XMLCharacterProperties.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharArrayRange, CharDataHandler, EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";
import { XERCES_IMPLEMENTATION_DOMAIN } from "./messages.ts";

export function nn<T>(v: T | null | undefined, what = "null reference"): T {
  if (v === null || v === undefined) npe(what);
  return v;
}

const C = (s: string) => s.charCodeAt(0);

/** XMLEntityReader */
export abstract class XMLEntityReader {
  protected fEntityHandler: ReaderOwner | null;
  protected fErrorReporter: XMLErrorReporter | null;
  protected fSendCharDataAsCharArray: boolean;
  protected fCharDataHandler: CharDataHandler | null;
  protected fInCDSect = false;
  private fStillActive = true;
  protected fCarriageReturnCounter = 1;
  protected fLinefeedCounter = 1;
  protected fCharacterCounter = 1;
  protected fCurrentOffset = 0;

  protected constructor(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean) {
    this.fEntityHandler = entityHandler;
    this.fErrorReporter = errorReporter;
    this.fSendCharDataAsCharArray = sendCharDataAsCharArray;
    this.fCharDataHandler = entityHandler.getCharDataHandler();
  }

  currentOffset(): number {
    return this.fCurrentOffset;
  }

  getLineNumber(): number {
    return this.fLinefeedCounter > 1 ? this.fLinefeedCounter : this.fCarriageReturnCounter;
  }

  getColumnNumber(): number {
    return this.fCharacterCounter;
  }

  setInCDSect(inCDSect: boolean): void {
    this.fInCDSect = inCDSect;
  }

  getInCDSect(): boolean {
    return this.fInCDSect;
  }

  protected changeReaders(): EntityReader | null {
    let nextReader: EntityReader | null = null;
    if (this.fStillActive) {
      nextReader = nn(this.fEntityHandler).changeReaders();
      this.fStillActive = false;
      this.fEntityHandler = null;
      this.fErrorReporter = null;
      this.fCharDataHandler = null;
    }
    return nextReader;
  }
}

class DeferredError {
  errorCode: number;
  args: (string | null)[] | null;
  offset: number;
  constructor(ec: number, a: (string | null)[] | null, o: number) {
    this.errorCode = ec;
    this.args = a;
    this.offset = o;
  }
}

const cdata_string = [C("C"), C("D"), C("A"), C("T"), C("A"), C("[")];

export abstract class AbstractCharReader extends XMLEntityReader implements EntityReader {
  protected fCurrentChunk: CharDataChunk | null = null;
  protected fCurrentIndex = 0;
  protected fMostRecentData: CharArray | null = null;
  protected fMostRecentChar = 0;
  protected fLength = 0;
  private fStringPool: StringPool;
  private fCallClearPreviousChunk = true;
  private fDeferredErrors: DeferredError[] | null = null;

  protected constructor(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, stringPool: StringPool) {
    super(entityHandler, errorReporter, sendCharDataAsCharArray);
    this.fStringPool = stringPool;
    this.fCurrentChunk = CharDataChunk.createChunk(this.fStringPool, null);
  }

  protected abstract fillCurrentChunk(): number;

  protected deferException(errorCode: number, args: (string | null)[] | null, offset: number): void {
    if (this.fDeferredErrors === null) this.fDeferredErrors = [];
    this.fDeferredErrors.push(new DeferredError(errorCode, args, offset));
  }

  protected override changeReaders(): EntityReader | null {
    const nextReader = super.changeReaders();
    nn(this.fCurrentChunk).releaseChunk();
    this.fCurrentChunk = null;
    return nextReader;
  }

  private chunk(): CharDataChunk {
    return nn(this.fCurrentChunk, "AbstractCharReader.fCurrentChunk");
  }

  private data(): CharArray {
    return nn(this.fMostRecentData, "AbstractCharReader.fMostRecentData");
  }

  append(charBuffer: CharBuffer, offset: number, length: number): void {
    this.chunk().append(charBuffer, offset, length);
  }

  addString(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
    return this.chunk().addString(offset, length);
  }

  addSymbol(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
    return this.chunk().addSymbol(offset, length, 0);
  }

  lookingAtChar(chr: number, skipPastChar: boolean): boolean {
    const ch = this.fMostRecentChar;
    if (ch !== chr) {
      if (ch === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).lookingAtChar(chr, skipPastChar);
        }
      }
      return false;
    }
    if (skipPastChar) {
      this.fCharacterCounter++;
      this.fCurrentOffset++;
      if (++this.fCurrentIndex === CHUNK_SIZE) this.slowLoadNextChar();
      else this.fMostRecentChar = charAt(this.data(), this.fCurrentIndex);
    }
    return true;
  }

  lookingAtValidChar(skipPastChar: boolean): boolean {
    let ch = this.fMostRecentChar;
    if (ch < 0xd800) {
      if (ch >= 0x20 || ch === 0x09) {
        if (skipPastChar) {
          this.fCharacterCounter++;
          this.loadNextChar();
        }
        return true;
      }
      if (ch === 0x0a) {
        if (skipPastChar) {
          this.fLinefeedCounter++;
          this.fCharacterCounter = 1;
          this.loadNextChar();
        }
        return true;
      }
      if (ch === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).lookingAtValidChar(skipPastChar);
        }
      }
      return false;
    }
    if (ch > 0xfffd) return false;
    if (ch < 0xdc00) {
      const savedChunk = this.chunk();
      const savedIndex = this.fCurrentIndex;
      const savedOffset = this.fCurrentOffset;
      ch = this.loadNextChar();
      const valid = ch >= 0xdc00 && ch < 0xe000;
      if (!valid || !skipPastChar) {
        this.fCurrentChunk = savedChunk;
        this.fCurrentIndex = savedIndex;
        this.fCurrentOffset = savedOffset;
        this.fMostRecentData = savedChunk.toCharArray();
        this.fMostRecentChar = charAt(this.data(), savedIndex);
        return valid;
      }
    } else if (ch < 0xe000) {
      return false;
    }
    if (skipPastChar) {
      this.fCharacterCounter++;
      this.loadNextChar();
    }
    return true;
  }

  lookingAtSpace(skipPastChar: boolean): boolean {
    const ch = this.fMostRecentChar;
    if (ch > 0x20) return false;
    if (ch === 0x20 || ch === 0x09) {
      if (!skipPastChar) return true;
      this.fCharacterCounter++;
    } else if (ch === 0x0a) {
      if (!skipPastChar) return true;
      this.fLinefeedCounter++;
      this.fCharacterCounter = 1;
    } else {
      if (ch === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          return nn(this.changeReaders()).lookingAtSpace(skipPastChar);
        }
      }
      return false;
    }
    this.fCurrentOffset++;
    if (++this.fCurrentIndex === CHUNK_SIZE) this.slowLoadNextChar();
    else this.fMostRecentChar = charAt(this.data(), this.fCurrentIndex);
    return true;
  }

  skipToChar(chr: number): void {
    let ch = this.fMostRecentChar;
    while (true) {
      if (ch === chr) return;
      if (ch === 0) {
        if (this.atEOF(this.fCurrentOffset + 1)) {
          nn(this.changeReaders()).skipToChar(chr);
          return;
        }
        this.fCharacterCounter++;
      } else if (ch === 0x0a) {
        this.fLinefeedCounter++;
        this.fCharacterCounter = 1;
      } else if (ch >= 0xd800 && ch < 0xdc00) {
        this.fCharacterCounter++;
        ch = this.loadNextChar();
        if (ch < 0xdc00 || ch >= 0xe000) continue;
      } else this.fCharacterCounter++;
      ch = this.loadNextChar();
    }
  }

  skipPastSpaces(): void {
    let ch = this.fMostRecentChar;
    while (true) {
      if (ch === 0x20 || ch === 0x09) {
        this.fCharacterCounter++;
      } else if (ch === 0x0a) {
        this.fLinefeedCounter++;
        this.fCharacterCounter = 1;
      } else {
        if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) nn(this.changeReaders()).skipPastSpaces();
        return;
      }
      ch = this.loadNextChar();
    }
  }

  skipPastName(fastcheck: number): void {
    let ch = this.fMostRecentChar;
    if (ch < 0x80) {
      if (XCP.fgAsciiInitialNameChar[ch] === 0) return;
    } else {
      if ((XCP.charFlags()[ch]! & XCP.E_InitialNameCharFlag) === 0) return;
    }
    while (true) {
      this.fCharacterCounter++;
      ch = this.loadNextChar();
      if (fastcheck === ch) return;
      if (ch < 0x80) {
        if (XCP.fgAsciiNameChar[ch] === 0) return;
      } else {
        if ((XCP.charFlags()[ch]! & XCP.E_NameCharFlag) === 0) return;
      }
    }
  }

  skipPastNmtoken(fastcheck: number): void {
    let ch = this.fMostRecentChar;
    while (true) {
      if (fastcheck === ch) return;
      if (ch < 0x80) {
        if (XCP.fgAsciiNameChar[ch] === 0) return;
      } else {
        if ((XCP.charFlags()[ch]! & XCP.E_NameCharFlag) === 0) return;
      }
      this.fCharacterCounter++;
      ch = this.loadNextChar();
    }
  }

  skippedString(str: string): boolean {
    const length = str.length;
    let data = this.data();
    let index = this.fCurrentIndex;
    if (index + length <= CHUNK_SIZE) {
      for (let i = 0; i < length; i++) {
        if (charAt(data, index++) !== str.charCodeAt(i)) return false;
      }
      this.fCharacterCounter += length;
      this.fCurrentOffset += length;
      this.fCurrentIndex = index;
      if (index === CHUNK_SIZE) this.slowLoadNextChar();
      else this.fMostRecentChar = charAt(data, index);
      return true;
    }
    const dataChunk = this.chunk();
    const offset = this.fCurrentOffset;
    const savedIndex = index;
    let i = 0;
    while (index < CHUNK_SIZE) {
      if (charAt(data, index++) !== str.charCodeAt(i++)) return false;
    }
    this.slowLoadNextChar();
    data = this.data();
    index = 0;
    while (i < length) {
      if (charAt(data, index++) !== str.charCodeAt(i++)) {
        this.fCurrentChunk = dataChunk;
        this.fCurrentIndex = savedIndex;
        this.fCurrentOffset = offset;
        this.fMostRecentData = dataChunk.toCharArray();
        this.fMostRecentChar = charAt(this.data(), savedIndex);
        return false;
      }
    }
    this.fCharacterCounter += length;
    this.fCurrentOffset += length;
    this.fCurrentIndex = index;
    if (index === CHUNK_SIZE) this.slowLoadNextChar();
    else this.fMostRecentChar = charAt(data, index);
    return true;
  }

  scanInvalidChar(): number {
    let ch = this.fMostRecentChar;
    if (ch === 0x0a) {
      this.fLinefeedCounter++;
      this.fCharacterCounter = 1;
      this.loadNextChar();
    } else if (ch === 0) {
      if (this.atEOF(this.fCurrentOffset + 1)) {
        return nn(this.changeReaders()).scanInvalidChar();
      }
      if (this.fDeferredErrors !== null) {
        for (let i = 0; i < this.fDeferredErrors.length; i++) {
          const de = this.fDeferredErrors[i]!;
          if (de.offset === this.fCurrentIndex) {
            nn(this.fErrorReporter).reportError(nn(this.fErrorReporter).getLocator(), XERCES_IMPLEMENTATION_DOMAIN, de.errorCode, 0, de.args, EH.ERRORTYPE_FATAL_ERROR);
            this.fDeferredErrors.splice(i, 1);
            this.fCharacterCounter++;
            this.loadNextChar();
            return -1;
          }
        }
      }
      this.fCharacterCounter++;
      this.loadNextChar();
    } else {
      this.fCharacterCounter++;
      if (ch >= 0xd800 && ch < 0xdc00) {
        const ch2 = this.loadNextChar();
        if (ch2 >= 0xdc00 && ch2 < 0xe000) {
          ch = ((ch - 0xd800) << 10) + (ch2 - 0xdc00) + 0x10000;
          this.loadNextChar();
        }
      } else this.loadNextChar();
    }
    return ch;
  }

  scanCharRef(hex: boolean): number {
    let ch = this.fMostRecentChar;
    if (ch === 0) {
      if (this.atEOF(this.fCurrentOffset + 1)) {
        return nn(this.changeReaders()).scanCharRef(hex);
      }
      return EH.CHARREF_RESULT_INVALID_CHAR;
    }
    let num = 0;
    if (hex) {
      if (ch > C("f") || XCP.fgAsciiXDigitChar[ch] === 0) return EH.CHARREF_RESULT_INVALID_CHAR;
      num = ch - (ch < C("A") ? C("0") : (ch < C("a") ? C("A") : C("a")) - 10);
    } else {
      if (ch < C("0") || ch > C("9")) return EH.CHARREF_RESULT_INVALID_CHAR;
      num = ch - C("0");
    }
    this.fCharacterCounter++;
    this.loadNextChar();
    let toobig = false;
    while (true) {
      ch = this.fMostRecentChar;
      if (ch === 0) break;
      if (hex) {
        if (ch > C("f") || XCP.fgAsciiXDigitChar[ch] === 0) break;
      } else {
        if (ch < C("0") || ch > C("9")) break;
      }
      this.fCharacterCounter++;
      this.loadNextChar();
      if (hex) {
        const dig = ch - (ch < C("A") ? C("0") : (ch < C("a") ? C("A") : C("a")) - 10);
        num = (num << 4) + dig;
      } else {
        const dig = ch - C("0");
        num = num * 10 + dig;
      }
      if (num > 0x10ffff) {
        toobig = true;
        num = 0;
      }
    }
    if (ch !== C(";")) return EH.CHARREF_RESULT_SEMICOLON_REQUIRED;
    this.fCharacterCounter++;
    this.loadNextChar();
    if (toobig) return EH.CHARREF_RESULT_OUT_OF_RANGE;
    return num;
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
    const stringIndex = this.addString(offset, this.fCurrentOffset - offset);
    this.lookingAtChar(qchar, true);
    return stringIndex;
  }

  scanAttValue(qchar: number, asSymbol: boolean): number {
    const offset = this.fCurrentOffset;
    while (true) {
      if (this.lookingAtChar(qchar, false)) break;
      if (this.lookingAtChar(C(" "), true)) continue;
      if (this.lookingAtSpace(false)) return EH.ATTVALUE_RESULT_COMPLEX;
      if (this.lookingAtChar(C("&"), false)) return EH.ATTVALUE_RESULT_COMPLEX;
      if (this.lookingAtChar(C("<"), false)) return EH.ATTVALUE_RESULT_LESSTHAN;
      if (!this.lookingAtValidChar(true)) return EH.ATTVALUE_RESULT_INVALID_CHAR;
    }
    const result = asSymbol ? this.addSymbol(offset, this.fCurrentOffset - offset) : this.addString(offset, this.fCurrentOffset - offset);
    this.lookingAtChar(qchar, true);
    return result;
  }

  scanEntityValue(qchar: number, createString: boolean): number {
    const offset = this.fCurrentOffset;
    while (true) {
      if (this.atEOF(this.fCurrentOffset + 1)) {
        this.changeReaders();
        return EH.ENTITYVALUE_RESULT_END_OF_INPUT;
      }
      if (qchar !== -1 && this.lookingAtChar(qchar & 0xffff, false)) {
        if (!createString) return EH.ENTITYVALUE_RESULT_FINISHED;
        break;
      }
      if (this.lookingAtChar(C("&"), false)) return EH.ENTITYVALUE_RESULT_REFERENCE;
      if (this.lookingAtChar(C("%"), false)) return EH.ENTITYVALUE_RESULT_PEREF;
      if (!this.lookingAtValidChar(true)) return EH.ENTITYVALUE_RESULT_INVALID_CHAR;
    }
    const result = this.addString(offset, this.fCurrentOffset - offset);
    this.lookingAtChar(qchar & 0xffff, true);
    return result;
  }

  scanName(fastcheck: number): number {
    let ch = this.fMostRecentChar;
    if (ch < 0x80) {
      if (XCP.fgAsciiInitialNameChar[ch] === 0) return -1;
    } else {
      if ((XCP.charFlags()[ch]! & XCP.E_InitialNameCharFlag) === 0) return -1;
    }
    const offset = this.fCurrentOffset;
    let index = this.fCurrentIndex;
    let data = this.data();
    if (++index === CHUNK_SIZE) {
      this.slowLoadNextChar();
      index = 0;
      data = this.data();
    }
    this.fCharacterCounter++;
    this.fCurrentOffset++;
    let hashcode = 0;
    while (true) {
      hashcode = hashChar(hashcode, ch);
      ch = charAt(data, index);
      if (fastcheck === ch) break;
      if (ch < 0x80) {
        if (XCP.fgAsciiNameChar[ch] === 0) break;
      } else {
        if ((XCP.charFlags()[ch]! & XCP.E_NameCharFlag) === 0) break;
      }
      if (++index === CHUNK_SIZE) {
        this.slowLoadNextChar();
        index = 0;
        data = this.data();
      }
      this.fCharacterCounter++;
      this.fCurrentOffset++;
    }
    this.fCurrentIndex = index;
    this.fMostRecentChar = ch;
    hashcode = finishHash(hashcode);
    const length = this.fCurrentOffset - offset;
    return this.chunk().addSymbol(offset, length, hashcode);
  }

  scanExpectedName(fastcheck: number, expectedName: CharArrayRange): boolean {
    const expected = expectedName.chars;
    let offset = expectedName.offset;
    const len = expectedName.length;
    let ch = this.fMostRecentChar;
    for (let i = 0; i < len; i++) {
      if (ch !== charAt(nn(expected, "scanExpectedName: expected"), offset++)) {
        this.skipPastNmtoken(fastcheck);
        return false;
      }
      this.fCharacterCounter++;
      this.fCurrentOffset++;
      if (++this.fCurrentIndex === CHUNK_SIZE) ch = this.slowLoadNextChar();
      else ch = this.fMostRecentChar = charAt(this.data(), this.fCurrentIndex);
    }
    if (ch === fastcheck) return true;
    if (ch < 0x80) {
      if (XCP.fgAsciiNameChar[ch] === 0) return true;
    } else {
      if ((XCP.charFlags()[ch]! & XCP.E_NameCharFlag) === 0) return true;
    }
    this.skipPastNmtoken(fastcheck);
    return false;
  }

  scanQName(fastcheck: number, qname: QName): void {
    let ch = this.fMostRecentChar;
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
      if ((XCP.charFlags()[ch]! & XCP.E_InitialNameCharFlag) === 0) {
        qname.clear();
        return;
      }
    }
    const offset = this.fCurrentOffset;
    let index = this.fCurrentIndex;
    let data = this.data();
    if (++index === CHUNK_SIZE) {
      this.slowLoadNextChar();
      index = 0;
      data = this.data();
    }
    this.fCharacterCounter++;
    this.fCurrentOffset++;
    let hashcode = 0;
    let prefixend = -1;
    while (true) {
      hashcode = hashChar(hashcode, ch);
      ch = charAt(data, index);
      if (fastcheck === ch) break;
      if (ch < 0x80) {
        if (XCP.fgAsciiNameChar[ch] === 0) break;
        if (ch === C(":")) {
          if (prefixend !== -1) break;
          prefixend = this.fCurrentOffset;
          if (index + 1 === CHUNK_SIZE) {
            const savedChunk = this.chunk();
            const savedOffset = this.fCurrentOffset;
            ch = this.slowLoadNextChar();
            this.fCurrentChunk = savedChunk;
            this.fCurrentOffset = savedOffset;
            this.fMostRecentData = savedChunk.toCharArray();
          } else ch = charAt(data, index + 1);
          let lpok = true;
          if (ch < 0x80) {
            if (XCP.fgAsciiInitialNameChar[ch] === 0 || ch === C(":")) lpok = false;
          } else {
            if ((XCP.charFlags()[ch]! & XCP.E_InitialNameCharFlag) === 0) lpok = false;
          }
          ch = C(":");
          if (!lpok) {
            prefixend = -1;
            break;
          }
        }
      } else {
        if ((XCP.charFlags()[ch]! & XCP.E_NameCharFlag) === 0) break;
      }
      if (++index === CHUNK_SIZE) {
        this.slowLoadNextChar();
        index = 0;
        data = this.data();
      }
      this.fCharacterCounter++;
      this.fCurrentOffset++;
    }
    this.fCurrentIndex = index;
    this.fMostRecentChar = ch;
    hashcode = finishHash(hashcode);
    const length = this.fCurrentOffset - offset;
    qname.rawname = this.chunk().addSymbol(offset, length, hashcode);
    qname.prefix = prefixend === -1 ? -1 : this.addSymbol(offset, prefixend - offset);
    qname.localpart = prefixend === -1 ? qname.rawname : this.addSymbol(prefixend + 1, this.fCurrentOffset - (prefixend + 1));
    qname.uri = EMPTY_STRING;
  }

  scanContent(_element: QName): number {
    if (this.fCallClearPreviousChunk && this.chunk().clearPreviousChunk()) this.fCallClearPreviousChunk = false;
    const charDataOffset = this.fCurrentOffset;
    let ch = this.fMostRecentChar;
    if (ch < 0x80) {
      switch (XCP.fgAsciiWSCharData[ch]) {
        case 0:
          this.fCharacterCounter++;
          ch = this.loadNextChar();
          break;
        case 1: // '<'
          this.fCharacterCounter++;
          ch = this.loadNextChar();
          if (!this.fInCDSect) return this.recognizeMarkup(ch);
          break;
        case 2: // '&'
          this.fCharacterCounter++;
          ch = this.loadNextChar();
          if (!this.fInCDSect) return this.recognizeReference(ch);
          break;
        case 3: {
          // ']'
          this.fCharacterCounter++;
          ch = this.loadNextChar();
          if (ch !== C("]")) break;
          if (this.fCurrentIndex + 1 === CHUNK_SIZE) {
            const dataChunk = this.chunk();
            const index = this.fCurrentIndex;
            const offset = this.fCurrentOffset;
            if (this.loadNextChar() !== C(">")) {
              this.fCurrentChunk = dataChunk;
              this.fCurrentIndex = index;
              this.fCurrentOffset = offset;
              this.fMostRecentData = dataChunk.toCharArray();
              this.fMostRecentChar = C("]");
              break;
            }
          } else {
            if (charAt(this.data(), this.fCurrentIndex + 1) !== C(">")) break;
            this.fCurrentIndex++;
            this.fCurrentOffset++;
          }
          this.loadNextChar();
          this.fCharacterCounter += 2;
          return EH.CONTENT_RESULT_END_OF_CDSECT;
        }
        case 4: // invalid char
          if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) {
            this.changeReaders();
            return EH.CONTENT_RESULT_INVALID_CHAR;
          }
          return EH.CONTENT_RESULT_INVALID_CHAR;
        case 5:
          do {
            if (ch === 0x0a) {
              this.fLinefeedCounter++;
              this.fCharacterCounter = 1;
            } else this.fCharacterCounter++;
            ch = this.loadNextChar();
          } while (ch === 0x20 || ch === 0x09 || ch === 0x0a);
          if (ch < 0x80) {
            switch (XCP.fgAsciiCharData[ch]) {
              case 0:
                this.fCharacterCounter++;
                ch = this.loadNextChar();
                break;
              case 1: // '<'
                if (!this.fInCDSect) {
                  this.callCharDataHandler(charDataOffset, this.fCurrentOffset, true);
                  this.fCharacterCounter++;
                  ch = this.loadNextChar();
                  return this.recognizeMarkup(ch);
                }
                this.fCharacterCounter++;
                ch = this.loadNextChar();
                break;
              case 2: // '&'
                if (!this.fInCDSect) {
                  this.callCharDataHandler(charDataOffset, this.fCurrentOffset, true);
                  this.fCharacterCounter++;
                  ch = this.loadNextChar();
                  return this.recognizeReference(ch);
                }
                this.fCharacterCounter++;
                ch = this.loadNextChar();
                break;
              case 3: {
                // ']'
                const endOffset = this.fCurrentOffset;
                ch = this.loadNextChar();
                if (ch !== C("]")) {
                  this.fCharacterCounter++;
                  break;
                }
                if (this.fCurrentIndex + 1 === CHUNK_SIZE) {
                  const dataChunk = this.chunk();
                  const index = this.fCurrentIndex;
                  const offset = this.fCurrentOffset;
                  if (this.loadNextChar() !== C(">")) {
                    this.fCurrentChunk = dataChunk;
                    this.fCurrentIndex = index;
                    this.fCurrentOffset = offset;
                    this.fMostRecentData = dataChunk.toCharArray();
                    this.fMostRecentChar = C("]");
                    this.fCharacterCounter++;
                    break;
                  }
                } else {
                  if (charAt(this.data(), this.fCurrentIndex + 1) !== C(">")) {
                    this.fCharacterCounter++;
                    break;
                  }
                  this.fCurrentIndex++;
                  this.fCurrentOffset++;
                }
                this.loadNextChar();
                this.callCharDataHandler(charDataOffset, endOffset, true);
                this.fCharacterCounter += 3;
                return EH.CONTENT_RESULT_END_OF_CDSECT;
              }
              case 4: // invalid char
                this.callCharDataHandler(charDataOffset, this.fCurrentOffset, true);
                if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) {
                  this.changeReaders();
                  return EH.CONTENT_RESULT_INVALID_CHAR;
                }
                return EH.CONTENT_RESULT_INVALID_CHAR;
            }
          } else if (!this.skipMultiByteCharData(ch)) {
            this.callCharDataHandler(charDataOffset, this.fCurrentOffset, true);
            return EH.CONTENT_RESULT_INVALID_CHAR;
          }
          break;
      }
    } else if (!this.skipMultiByteCharData(ch)) {
      return EH.CONTENT_RESULT_INVALID_CHAR;
    }
    ch = this.skipAsciiCharData();
    while (true) {
      if (ch < 0x80) {
        switch (XCP.fgAsciiCharData[ch]) {
          case 0:
            this.fCharacterCounter++;
            ch = this.loadNextChar();
            break;
          case 1: // '<'
            if (!this.fInCDSect) {
              this.callCharDataHandler(charDataOffset, this.fCurrentOffset, false);
              this.fCharacterCounter++;
              ch = this.loadNextChar();
              return this.recognizeMarkup(ch);
            }
            this.fCharacterCounter++;
            ch = this.loadNextChar();
            break;
          case 2: // '&'
            if (!this.fInCDSect) {
              this.callCharDataHandler(charDataOffset, this.fCurrentOffset, false);
              this.fCharacterCounter++;
              ch = this.loadNextChar();
              return this.recognizeReference(ch);
            }
            this.fCharacterCounter++;
            ch = this.loadNextChar();
            break;
          case 3: {
            // ']'
            const endOffset = this.fCurrentOffset;
            ch = this.loadNextChar();
            if (ch !== C("]")) {
              this.fCharacterCounter++;
              break;
            }
            if (this.fCurrentIndex + 1 === CHUNK_SIZE) {
              const dataChunk = this.chunk();
              const index = this.fCurrentIndex;
              const offset = this.fCurrentOffset;
              if (this.loadNextChar() !== C(">")) {
                this.fCurrentChunk = dataChunk;
                this.fCurrentIndex = index;
                this.fCurrentOffset = offset;
                this.fMostRecentData = dataChunk.toCharArray();
                this.fMostRecentChar = C("]");
                this.fCharacterCounter++;
                break;
              }
            } else {
              if (charAt(this.data(), this.fCurrentIndex + 1) !== C(">")) {
                this.fCharacterCounter++;
                break;
              }
              this.fCurrentIndex++;
              this.fCurrentOffset++;
            }
            this.loadNextChar();
            this.callCharDataHandler(charDataOffset, endOffset, false);
            this.fCharacterCounter += 3;
            return EH.CONTENT_RESULT_END_OF_CDSECT;
          }
          case 4: // invalid char
            if (ch === 0x0a) {
              this.fLinefeedCounter++;
              this.fCharacterCounter = 1;
              ch = this.loadNextChar();
              break;
            }
            this.callCharDataHandler(charDataOffset, this.fCurrentOffset, false);
            if (ch === 0 && this.atEOF(this.fCurrentOffset + 1)) {
              this.changeReaders();
              return EH.CONTENT_RESULT_INVALID_CHAR;
            }
            return EH.CONTENT_RESULT_INVALID_CHAR;
        }
      } else {
        if (!this.skipMultiByteCharData(ch)) {
          this.callCharDataHandler(charDataOffset, this.fCurrentOffset, false);
          return EH.CONTENT_RESULT_INVALID_CHAR;
        }
        ch = this.fMostRecentChar;
      }
    }
  }

  private recognizeMarkup(ch: number): number {
    switch (ch) {
      case 0:
        return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
      case C("?"):
        this.fCharacterCounter++;
        this.loadNextChar();
        return EH.CONTENT_RESULT_START_OF_PI;
      case C("!"):
        this.fCharacterCounter++;
        ch = this.loadNextChar();
        if (ch === 0) {
          this.fCharacterCounter--;
          this.fCurrentOffset--;
          return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
        }
        if (ch === C("-")) {
          this.fCharacterCounter++;
          ch = this.loadNextChar();
          if (ch === 0) {
            this.fCharacterCounter -= 2;
            this.fCurrentOffset -= 2;
            return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
          }
          if (ch === C("-")) {
            this.fCharacterCounter++;
            this.loadNextChar();
            return EH.CONTENT_RESULT_START_OF_COMMENT;
          }
          break;
        }
        if (ch === C("[")) {
          for (let i = 0; i < 6; i++) {
            this.fCharacterCounter++;
            ch = this.loadNextChar();
            if (ch === 0) {
              this.fCharacterCounter -= 2 + i;
              this.fCurrentOffset -= 2 + i;
              return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
            }
            if (ch !== cdata_string[i]) return EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED;
          }
          this.fCharacterCounter++;
          this.loadNextChar();
          return EH.CONTENT_RESULT_START_OF_CDSECT;
        }
        break;
      case C("/"):
        this.fCharacterCounter++;
        this.loadNextChar();
        return EH.CONTENT_RESULT_START_OF_ETAG;
      default:
        return EH.CONTENT_RESULT_START_OF_ELEMENT;
    }
    return EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED;
  }

  private recognizeReference(ch: number): number {
    if (ch === 0) return EH.CONTENT_RESULT_REFERENCE_END_OF_INPUT;
    if (ch === C("#")) {
      this.fCharacterCounter++;
      this.loadNextChar();
      return EH.CONTENT_RESULT_START_OF_CHARREF;
    } else {
      return EH.CONTENT_RESULT_START_OF_ENTITYREF;
    }
  }

  private skipMultiByteCharData(ch: number): boolean {
    if (ch < 0xd800) {
      this.loadNextChar();
      return true;
    }
    if (ch > 0xfffd) return false;
    if (ch >= 0xdc00 && ch < 0xe000) return false;
    if (ch >= 0xd800 && ch < 0xdc00) {
      const savedChunk = this.chunk();
      const savedIndex = this.fCurrentIndex;
      const savedOffset = this.fCurrentOffset;
      ch = this.loadNextChar();
      if (ch < 0xdc00 || ch >= 0xe000) {
        this.fCurrentChunk = savedChunk;
        this.fCurrentIndex = savedIndex;
        this.fCurrentOffset = savedOffset;
        this.fMostRecentData = savedChunk.toCharArray();
        this.fMostRecentChar = charAt(this.data(), savedIndex);
        return false;
      }
    }
    this.loadNextChar();
    return true;
  }

  private skipAsciiCharData(): number {
    let index = this.fCurrentIndex;
    let offset = this.fCurrentOffset - index;
    while (true) {
      const data = this.data();
      while (index < CHUNK_SIZE) {
        const ch = charAt(data, index);
        if (ch >= 0x80) {
          this.fCurrentOffset = offset + index;
          this.fCurrentIndex = index;
          this.fMostRecentChar = ch;
          return ch;
        }
        if (XCP.fgAsciiCharData[ch] === 0) {
          this.fCharacterCounter++;
        } else if (ch === 0x0a) {
          this.fLinefeedCounter++;
          this.fCharacterCounter = 1;
        } else {
          this.fCurrentOffset = offset + index;
          this.fCurrentIndex = index;
          this.fMostRecentChar = ch;
          return ch;
        }
        index++;
      }
      offset += index;
      this.slowLoadNextChar();
      index = 0;
    }
  }

  /** sendCharDataAsCharArray is false on ADL's path (DOMParser calls initHandlers(false, ...)). */
  private callCharDataHandler(offset: number, endOffset: number, isWhitespace: boolean): void {
    const length = endOffset - offset;
    if (!this.fSendCharDataAsCharArray) {
      const stringIndex = this.addString(offset, length);
      if (isWhitespace) nn(this.fCharDataHandler).processWhitespace(stringIndex);
      else nn(this.fCharDataHandler).processCharacters(stringIndex);
      return;
    }
    throw new Error("unreachable: sendCharDataAsCharArray");
  }

  protected slowLoadNextChar(): number {
    this.fCallClearPreviousChunk = true;
    const next = this.chunk().nextChunk();
    if (next !== null) {
      this.fCurrentChunk = next;
      this.fCurrentIndex = 0;
      this.fMostRecentData = next.toCharArray();
      return (this.fMostRecentChar = charAt(this.data(), this.fCurrentIndex));
    } else {
      this.fCurrentChunk = CharDataChunk.createChunk(this.fStringPool, this.fCurrentChunk);
      return this.fillCurrentChunk();
    }
  }

  protected loadNextChar(): number {
    this.fCurrentOffset++;
    if (++this.fCurrentIndex === CHUNK_SIZE) return this.slowLoadNextChar();
    return (this.fMostRecentChar = charAt(this.data(), this.fCurrentIndex));
  }

  protected atEOF(offset: number): boolean {
    return offset > this.fLength;
  }
}

export { CHUNK_MASK };
