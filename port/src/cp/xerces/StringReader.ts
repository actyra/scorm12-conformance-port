/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/StringReader.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The reader for an internal entity's replacement text. End of data is fMostRecentChar == -1 (the
 * character readers use 0). Left out: the static pool of released readers (fgFreeReaders). A released
 * reader has fData and fStringPool set to null exactly as in the Java, and the scanners replace their
 * reader reference on every change (readerChange), so no translated code reads a pooled reader.
 */
import { XMLEntityReader, nn } from "./AbstractCharReader.ts";
import type { CharBuffer, QName } from "./CharDataChunk.ts";
import { throwJava } from "./java.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";
import * as XCP from "./XMLCharacterProperties.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharArrayRange, EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

const C = (s: string) => s.charCodeAt(0);

/** byte[] index with Java's bounds check (ch can be -1 at the end of the data) */
function at(table: readonly number[], ch: number): number {
  const v = table[ch];
  if (v === undefined) throwJava("ArrayIndexOutOfBoundsException", String(ch));
  return v;
}

/** fgCharFlags[ch], bounds-checked */
function flags(ch: number): number {
  return at(XCP.charFlags() as unknown as number[], ch);
}

const fgAsciiEntityValueChar: readonly number[] = [
  4, 4, 4, 4, 4, 4, 4, 4, 4, 0, 0, 4, 4, 0, 4, 4,
  4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4,
  0, 0, 1, 0, 0, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

const cdata_string = [C("C"), C("D"), C("A"), C("T"), C("A"), C("[")];

export class StringReader extends XMLEntityReader implements EntityReader {
  private fStringPool: StringPool | null;
  private fData: string | null;
  private fEndOffset: number;
  private hadTrailingSpace = false;
  private oweTrailingSpace = false;
  private fMostRecentChar: number;

  /** createStringReader */
  constructor(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, lineNumber: number, columnNumber: number,
    stringHandle: number, stringPool: StringPool, addEnclosingSpaces: boolean) {
    super(entityHandler, errorReporter, sendCharDataAsCharArray);
    this.fLinefeedCounter = lineNumber;
    this.fCharacterCounter = columnNumber;
    this.fStringPool = stringPool;
    this.fData = nn(stringPool.toString(stringHandle), "StringReader: toString(stringHandle)");
    this.fCurrentOffset = 0;
    this.fEndOffset = this.fData.length;
    if (addEnclosingSpaces) {
      this.fMostRecentChar = C(" ");
      this.fCurrentOffset--;
      this.oweTrailingSpace = this.hadTrailingSpace = true;
    } else {
      this.fMostRecentChar = this.fEndOffset === 0 ? -1 : this.fData.charCodeAt(0);
    }
  }

  private data(): string {
    return nn(this.fData, "StringReader.fData");
  }

  /** String.charAt with Java's bounds check */
  private charAtData(i: number): number {
    const d = this.data();
    if (i < 0 || i >= d.length) throwJava("StringIndexOutOfBoundsException", String(i));
    return d.charCodeAt(i);
  }

  private substring(b: number, e: number): string {
    const d = this.data();
    if (b < 0 || e > d.length || b > e) throwJava("StringIndexOutOfBoundsException");
    return d.substring(b, e);
  }

  addString(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
    return nn(this.fStringPool).addString(this.substring(offset, offset + length));
  }

  addSymbol(offset: number, length: number): number {
    if (length === 0) return EMPTY_STRING;
    return nn(this.fStringPool).addSymbol(this.substring(offset, offset + length));
  }

  append(charBuffer: CharBuffer, offset: number, length: number): void {
    for (let i = 0; i < length; i++) {
      const d = this.data();
      const o = offset++;
      if (o >= 0 && o < d.length) {
        charBuffer.append(d.charCodeAt(o));
      } else {
        // the StringIndexOutOfBoundsException catch
        if (offset === this.fEndOffset + 1 && this.hadTrailingSpace) charBuffer.append(C(" "));
        else throwJava("StringIndexOutOfBoundsException", String(o));
      }
    }
  }

  private loadNextChar(): number {
    if (++this.fCurrentOffset >= this.fEndOffset) {
      if (this.oweTrailingSpace) {
        this.oweTrailingSpace = false;
        this.fMostRecentChar = C(" ");
      } else {
        this.fMostRecentChar = -1;
      }
    } else {
      this.fMostRecentChar = this.charAtData(this.fCurrentOffset);
    }
    return this.fMostRecentChar;
  }

  protected override changeReaders(): EntityReader | null {
    const nextReader = super.changeReaders();
    this.fStringPool = null;
    this.fData = null;
    return nextReader;
  }

  lookingAtChar(chr: number, skipPastChar: boolean): boolean {
    const ch = this.fMostRecentChar;
    if (ch !== chr) {
      if (ch === -1) return nn(this.changeReaders()).lookingAtChar(chr, skipPastChar);
      return false;
    }
    if (skipPastChar) this.loadNextChar();
    return true;
  }

  lookingAtValidChar(skipPastChar: boolean): boolean {
    let ch = this.fMostRecentChar;
    if (ch < 0xd800) {
      if (ch < 0x20 && ch !== 0x09 && ch !== 0x0a && ch !== 0x0d) {
        if (ch === -1) return nn(this.changeReaders()).lookingAtValidChar(skipPastChar);
        return false;
      }
      if (skipPastChar) this.loadNextChar();
      return true;
    }
    if (ch > 0xfffd) return false;
    if (ch < 0xdc00) {
      if (this.fCurrentOffset + 1 >= this.fEndOffset) return false;
      ch = this.charAtData(this.fCurrentOffset + 1);
      if (ch < 0xdc00 || ch >= 0xe000) {
        return false;
      } else if (!skipPastChar) {
        return true;
      } else {
        this.fCurrentOffset++;
      }
    } else if (ch < 0xe000) {
      return false;
    }
    if (skipPastChar) this.loadNextChar();
    return true;
  }

  lookingAtSpace(skipPastChar: boolean): boolean {
    const ch = this.fMostRecentChar;
    if (ch > 0x20) return false;
    if (ch === 0x20 || ch === 0x0a || ch === 0x0d || ch === 0x09) {
      if (skipPastChar) this.loadNextChar();
      return true;
    }
    if (ch === -1) return nn(this.changeReaders()).lookingAtSpace(skipPastChar);
    return false;
  }

  skipToChar(chr: number): void {
    let ch = this.fMostRecentChar;
    while (true) {
      if (ch === chr) return;
      if (ch === -1) {
        nn(this.changeReaders()).skipToChar(chr);
        return;
      }
      ch = this.loadNextChar();
    }
  }

  skipPastSpaces(): void {
    let ch = this.fMostRecentChar;
    if (ch === -1) {
      nn(this.changeReaders()).skipPastSpaces();
      return;
    }
    while (true) {
      if (ch > 0x20 || (ch !== 0x20 && ch !== 0x0a && ch !== 0x09 && ch !== 0x0d)) {
        this.fMostRecentChar = ch;
        return;
      }
      if (++this.fCurrentOffset >= this.fEndOffset) {
        nn(this.changeReaders()).skipPastSpaces();
        return;
      }
      ch = this.charAtData(this.fCurrentOffset);
    }
  }

  skipPastName(fastcheck: number): void {
    let ch = this.fMostRecentChar;
    if (ch < 0x80) {
      if (ch === -1 || at(XCP.fgAsciiInitialNameChar, ch) === 0) return;
    } else {
      if ((flags(ch) & XCP.E_InitialNameCharFlag) === 0) return;
    }
    while (true) {
      ch = this.loadNextChar();
      if (fastcheck === ch) return;
      if (ch < 0x80) {
        if (ch === -1 || at(XCP.fgAsciiNameChar, ch) === 0) return;
      } else {
        if ((flags(ch) & XCP.E_NameCharFlag) === 0) return;
      }
    }
  }

  skipPastNmtoken(fastcheck: number): void {
    let ch = this.fMostRecentChar;
    while (true) {
      if (fastcheck === ch) return;
      if (ch < 0x80) {
        if (ch === -1 || at(XCP.fgAsciiNameChar, ch) === 0) return;
      } else {
        if ((flags(ch) & XCP.E_NameCharFlag) === 0) return;
      }
      ch = this.loadNextChar();
    }
  }

  skippedString(s: string): boolean {
    const ch = this.fMostRecentChar;
    if (ch !== s.charCodeAt(0)) {
      if (ch === -1) return nn(this.changeReaders()).skippedString(s);
      return false;
    }
    if (this.fCurrentOffset + s.length > this.fEndOffset) return false;
    for (let i = 1; i < s.length; i++) {
      if (this.charAtData(this.fCurrentOffset + i) !== s.charCodeAt(i)) return false;
    }
    this.fCurrentOffset += s.length - 1;
    this.loadNextChar();
    return true;
  }

  scanInvalidChar(): number {
    const ch = this.fMostRecentChar;
    if (ch === -1) return nn(this.changeReaders()).scanInvalidChar();
    this.loadNextChar();
    return ch;
  }

  scanCharRef(hex: boolean): number {
    let ch = this.fMostRecentChar;
    if (ch === -1) return nn(this.changeReaders()).scanCharRef(hex);
    let num = 0;
    if (hex) {
      if (ch > C("f") || at(XCP.fgAsciiXDigitChar, ch) === 0) return EH.CHARREF_RESULT_INVALID_CHAR;
      num = ch - (ch < C("A") ? C("0") : (ch < C("a") ? C("A") : C("a")) - 10);
    } else {
      if (ch < C("0") || ch > C("9")) return EH.CHARREF_RESULT_INVALID_CHAR;
      num = ch - C("0");
    }
    let toobig = false;
    while (true) {
      ch = this.loadNextChar();
      if (ch === -1) return EH.CHARREF_RESULT_SEMICOLON_REQUIRED;
      if (hex) {
        if (ch > C("f") || at(XCP.fgAsciiXDigitChar, ch) === 0) break;
      } else {
        if (ch < C("0") || ch > C("9")) break;
      }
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
    this.loadNextChar();
    if (toobig) return EH.CHARREF_RESULT_OUT_OF_RANGE;
    return num;
  }

  scanStringLiteral(): number {
    let single: boolean;
    if (!(single = this.lookingAtChar(C("'"), true)) && !this.lookingAtChar(C('"'), true)) return EH.STRINGLIT_RESULT_QUOTE_REQUIRED;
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
    let ch = this.fMostRecentChar;
    while (true) {
      if (ch === -1) {
        this.changeReaders(); // do not call next reader, our caller may need to change the parameters
        return EH.ENTITYVALUE_RESULT_END_OF_INPUT;
      }
      if (ch < 0x80) {
        const kind = at(fgAsciiEntityValueChar, ch);
        if (kind === 1 && ch === qchar) {
          if (!createString) return EH.ENTITYVALUE_RESULT_FINISHED;
          const length = this.fCurrentOffset - offset;
          const result = length === 0 ? EMPTY_STRING : this.addString(offset, length);
          this.loadNextChar();
          return result;
        }
        if (kind === 1 || kind === 0) {
          // case 1 (a quote char that is not qchar) falls through to case 0: non-special char
          if (++this.fCurrentOffset >= this.fEndOffset) {
            if (this.oweTrailingSpace) {
              this.oweTrailingSpace = false;
              ch = this.fMostRecentChar = C(" ");
            } else {
              ch = this.fMostRecentChar = -1;
            }
          } else {
            ch = this.fMostRecentChar = this.charAtData(this.fCurrentOffset);
          }
          continue;
        }
        if (kind === 2) return EH.ENTITYVALUE_RESULT_REFERENCE;
        if (kind === 3) return EH.ENTITYVALUE_RESULT_PEREF;
        if (kind === 4) return EH.ENTITYVALUE_RESULT_INVALID_CHAR;
      } else if (ch < 0xd800) {
        ch = this.loadNextChar();
      } else if (ch >= 0xe000 && (ch <= 0xfffd || (ch >= 0x10000 && ch <= 0x10ffff))) {
        ch = this.loadNextChar();
      } else {
        return EH.ENTITYVALUE_RESULT_INVALID_CHAR;
      }
    }
  }

  scanExpectedName(fastcheck: number, expectedName: CharArrayRange): boolean {
    let ch = this.fMostRecentChar;
    if (ch === -1) return nn(this.changeReaders()).scanExpectedName(fastcheck, expectedName);
    const nameOffset = this.fCurrentOffset;
    if ((flags(ch) & XCP.E_InitialNameCharFlag) === 0) return false;
    while (true) {
      ch = this.loadNextChar();
      if (fastcheck === ch) break;
      if (ch === -1) break;
      if ((flags(ch) & XCP.E_NameCharFlag) === 0) break;
    }
    nn(this.fStringPool).addSymbol(this.substring(nameOffset, this.fCurrentOffset));
    return true;
  }

  scanQName(fastcheck: number, qname: QName): void {
    let ch = this.fMostRecentChar;
    if (ch === -1) {
      nn(this.changeReaders()).scanQName(fastcheck, qname);
      return;
    }
    const nameOffset = this.fCurrentOffset;
    if ((flags(ch) & XCP.E_InitialNameCharFlag) === 0) {
      qname.clear();
      return;
    }
    while (true) {
      ch = this.loadNextChar();
      if (fastcheck === ch) break;
      if (ch === -1) break;
      if ((flags(ch) & XCP.E_NameCharFlag) === 0) break;
    }
    const pool = nn(this.fStringPool);
    const d = this.data();
    qname.clear();
    qname.rawname = pool.addSymbol(this.substring(nameOffset, this.fCurrentOffset));
    const index = d.indexOf(":", nameOffset);
    if (index !== -1 && index < this.fCurrentOffset) {
      qname.prefix = pool.addSymbol(this.substring(nameOffset, index));
      const indexOfSpaceChar = d.indexOf(" ", index + 1); // one past : look for blank
      let localPart: string;
      if (indexOfSpaceChar !== -1) {
        localPart = this.substring(index + 1, indexOfSpaceChar);
        qname.localpart = pool.addSymbol(localPart);
      } else {
        localPart = this.substring(index + 1, d.length);
        qname.localpart = pool.addSymbol(localPart);
      }
      qname.localpart = pool.addSymbol(localPart);
    } else {
      qname.localpart = qname.rawname;
    }
  }

  scanName(fastcheck: number): number {
    let ch = this.fMostRecentChar;
    if (ch === -1) return nn(this.changeReaders()).scanName(fastcheck);
    const nameOffset = this.fCurrentOffset;
    if ((flags(ch) & XCP.E_InitialNameCharFlag) === 0) return -1;
    while (true) {
      if (++this.fCurrentOffset >= this.fEndOffset) {
        if (this.oweTrailingSpace) {
          this.oweTrailingSpace = false;
          this.fMostRecentChar = C(" ");
        } else {
          this.fMostRecentChar = -1;
        }
        break;
      }
      ch = this.fMostRecentChar = this.charAtData(this.fCurrentOffset);
      if (fastcheck === ch) break;
      if ((flags(ch) & XCP.E_NameCharFlag) === 0) break;
    }
    return nn(this.fStringPool).addSymbol(this.substring(nameOffset, this.fCurrentOffset));
  }

  private recognizeMarkup(ch: number): number {
    if (ch === -1) return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
    switch (ch) {
      case C("?"):
        this.loadNextChar();
        return EH.CONTENT_RESULT_START_OF_PI;
      case C("!"):
        ch = this.loadNextChar();
        if (ch === -1) {
          this.fCurrentOffset -= 2;
          this.loadNextChar();
          return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
        }
        if (ch === C("-")) {
          ch = this.loadNextChar();
          if (ch === -1) {
            this.fCurrentOffset -= 3;
            this.loadNextChar();
            return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
          }
          if (ch === C("-")) {
            this.loadNextChar();
            return EH.CONTENT_RESULT_START_OF_COMMENT;
          }
          break;
        }
        if (ch === C("[")) {
          for (let i = 0; i < 6; i++) {
            ch = this.loadNextChar();
            if (ch === -1) {
              this.fCurrentOffset -= 3 + i;
              this.loadNextChar();
              return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
            }
            if (ch !== cdata_string[i]) return EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED;
          }
          this.loadNextChar();
          return EH.CONTENT_RESULT_START_OF_CDSECT;
        }
        break;
      case C("/"):
        this.loadNextChar();
        return EH.CONTENT_RESULT_START_OF_ETAG;
      default:
        return EH.CONTENT_RESULT_START_OF_ELEMENT;
    }
    return EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED;
  }

  private recognizeReference(ch: number): number {
    if (ch === -1) return EH.CONTENT_RESULT_MARKUP_END_OF_INPUT;
    if (ch === C("#")) {
      this.loadNextChar();
      return EH.CONTENT_RESULT_START_OF_CHARREF;
    } else {
      return EH.CONTENT_RESULT_START_OF_ENTITYREF;
    }
  }

  private cdEnd(): boolean {
    return this.fCurrentOffset + 1 < this.fEndOffset && this.charAtData(this.fCurrentOffset + 1) === C(">");
  }

  scanContent(element: QName): number {
    let ch = this.fMostRecentChar;
    if (ch === -1) return nn(this.changeReaders()).scanContent(element);
    const offset = this.fCurrentOffset;
    if (ch < 0x80) {
      switch (at(XCP.fgAsciiWSCharData, ch)) {
        case 0:
          ch = this.loadNextChar();
          break;
        case 1:
          ch = this.loadNextChar();
          if (!this.fInCDSect) return this.recognizeMarkup(ch);
          break;
        case 2:
          ch = this.loadNextChar();
          if (!this.fInCDSect) return this.recognizeReference(ch);
          break;
        case 3:
          ch = this.loadNextChar();
          if (ch === C("]") && this.cdEnd()) {
            this.loadNextChar();
            this.loadNextChar();
            return EH.CONTENT_RESULT_END_OF_CDSECT;
          }
          break;
        case 4:
          return EH.CONTENT_RESULT_INVALID_CHAR;
        case 5:
          do {
            ch = this.loadNextChar();
            if (ch === -1) {
              this.callCharDataHandler(offset, this.fEndOffset, true);
              return nn(this.changeReaders()).scanContent(element);
            }
          } while (ch === 0x20 || ch === 0x0a || ch === 0x0d || ch === 0x09);
          if (ch < 0x80) {
            switch (at(XCP.fgAsciiCharData, ch)) {
              case 0:
                ch = this.loadNextChar();
                break;
              case 1:
                ch = this.loadNextChar();
                if (!this.fInCDSect) {
                  this.callCharDataHandler(offset, this.fCurrentOffset - 1, true);
                  return this.recognizeMarkup(ch);
                }
                break;
              case 2:
                ch = this.loadNextChar();
                if (!this.fInCDSect) {
                  this.callCharDataHandler(offset, this.fCurrentOffset - 1, true);
                  return this.recognizeReference(ch);
                }
                break;
              case 3:
                ch = this.loadNextChar();
                if (ch === C("]") && this.cdEnd()) {
                  this.callCharDataHandler(offset, this.fCurrentOffset - 1, true);
                  this.loadNextChar();
                  this.loadNextChar();
                  return EH.CONTENT_RESULT_END_OF_CDSECT;
                }
                break;
              case 4:
                this.callCharDataHandler(offset, this.fCurrentOffset, true);
                return EH.CONTENT_RESULT_INVALID_CHAR;
            }
          } else {
            if (ch === 0xfffe || ch === 0xffff) {
              this.callCharDataHandler(offset, this.fCurrentOffset, true);
              return EH.CONTENT_RESULT_INVALID_CHAR;
            }
            ch = this.loadNextChar();
          }
      }
    } else {
      if (ch === 0xfffe || ch === 0xffff) {
        this.callCharDataHandler(offset, this.fCurrentOffset, false);
        return EH.CONTENT_RESULT_INVALID_CHAR;
      }
      ch = this.loadNextChar();
    }
    while (true) {
      if (ch === -1) {
        this.callCharDataHandler(offset, this.fEndOffset, false);
        return nn(this.changeReaders()).scanContent(element);
      }
      if (ch >= 0x80) break;
      if (at(XCP.fgAsciiCharData, ch) !== 0) break;
      ch = this.loadNextChar();
    }
    while (true) {
      if (ch < 0x80) {
        switch (at(XCP.fgAsciiCharData, ch)) {
          case 0:
            ch = this.loadNextChar();
            break;
          case 1:
            ch = this.loadNextChar();
            if (!this.fInCDSect) {
              this.callCharDataHandler(offset, this.fCurrentOffset - 1, false);
              return this.recognizeMarkup(ch);
            }
            break;
          case 2:
            ch = this.loadNextChar();
            if (!this.fInCDSect) {
              this.callCharDataHandler(offset, this.fCurrentOffset - 1, false);
              return this.recognizeReference(ch);
            }
            break;
          case 3:
            ch = this.loadNextChar();
            if (ch === C("]") && this.cdEnd()) {
              this.callCharDataHandler(offset, this.fCurrentOffset - 1, false);
              this.loadNextChar();
              this.loadNextChar();
              return EH.CONTENT_RESULT_END_OF_CDSECT;
            }
            break;
          case 4:
            this.callCharDataHandler(offset, this.fCurrentOffset, false);
            return EH.CONTENT_RESULT_INVALID_CHAR;
        }
      } else {
        if (ch === 0xfffe || ch === 0xffff) {
          this.callCharDataHandler(offset, this.fCurrentOffset, false);
          return EH.CONTENT_RESULT_INVALID_CHAR;
        }
        ch = this.loadNextChar();
      }
      if (ch === -1) {
        this.callCharDataHandler(offset, this.fCurrentOffset, false);
        return nn(this.changeReaders()).scanContent(element);
      }
    }
  }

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
}
