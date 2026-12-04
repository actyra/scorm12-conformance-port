/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/UTF8Recognizer.java, with its inner
 * class XMLDeclReader), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The recognizer that runs first (it is pushed last): a document that starts with the bytes "<?xml" and a
 * space is prescanned for its encoding declaration, byte by byte, by XMLDeclReader; then the stream is
 * rewound and read either by a UTF8Reader (UTF-8, or no encoding declared) or by a CharReader over an
 * InputStreamReader in the declared encoding (MIME2Java's Java name). Anything else returns null and the
 * next recognizer is asked. The Java's quirks are kept: a UTF-8 byte order mark is skipped with
 * data.read(), but byteAt() reads absolute offsets, so after a BOM the "<?xml" test sees 0xEF and fails
 * (the document is read as UTF-8 whatever it declares, with the BOM consumed); byte/char comparisons are
 * signed; XMLDeclReader.scanStringLiteral turns each byte into a char with (char) of the signed byte; any
 * exception other than UnsupportedEncodingException while the reader is made is swallowed and the
 * recognizer answers null.
 *
 * XMLDeclReader: the six methods that ran are translated; the others throw what the Java throws
 * (RuntimeException or IOException "RDR002 cannot happen").
 */
import { XMLEntityReader } from "./AbstractCharReader.ts";
import type { CharBuffer, QName } from "./CharDataChunk.ts";
import type { ChunkyByteArray } from "./ChunkyByteArray.ts";
import type { XMLEntityReaderFactory } from "./DefaultReaderFactory.ts";
import { newInputStreamReader } from "./JavaIO.ts";
import { JavaThrowable, npe, throwJava } from "./java.ts";
import { convert as MIME2Java_convert } from "./MIME2Java.ts";
import type { StringPool } from "./StringPool.ts";
import { XMLDeclRecognizer } from "./XMLDeclRecognizer.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharArrayRange, EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

const C = (s: string) => s.charCodeAt(0);

/** Java's (byte) value of an unsigned 0..255 value */
function signed(b: number): number {
  return (b << 24) >> 24;
}

/** String.equalsIgnoreCase against an ASCII literal */
function equalsIgnoreCase(literal: string, s: string): boolean {
  return s.length === literal.length && s.toUpperCase() === literal.toUpperCase();
}

export class UTF8Recognizer extends XMLDeclRecognizer {
  /** byte[] fUTF8BOM = {(byte)0xEF, (byte)0xBB, (byte)0xBF}; data.read() writes the same three bytes back into it */
  private fUTF8BOM = new Uint8Array([0xef, 0xbb, 0xbf]);

  recognize(
    readerFactory: XMLEntityReaderFactory,
    entityHandler: ReaderOwner,
    errorReporter: XMLErrorReporter,
    sendCharDataAsCharArray: boolean,
    stringPool: StringPool,
    data: ChunkyByteArray,
    xmlDecl: boolean,
    allowJavaEncodingName: boolean,
  ): EntityReader | null {
    let reader: EntityReader | null = null;
    // check to see if there is a UTF8 BOM, if see one, skip past it.
    let seeBOM = false;
    const bom0 = data.byteAt(0);
    if (bom0 === signed(this.fUTF8BOM[0]!)) {
      const bom1 = data.byteAt(1);
      if (bom1 === signed(this.fUTF8BOM[1]!)) {
        const bom2 = data.byteAt(2);
        if (bom2 === signed(this.fUTF8BOM[2]!)) seeBOM = true;
      }
    }
    if (seeBOM) {
      // it will have the same content anyway.
      data.read(this.fUTF8BOM, 0, 3);
    }
    const b0 = data.byteAt(0);
    if (b0 === C("<")) {
      const b1 = data.byteAt(1);
      if (b1 === C("?")) {
        if (data.byteAt(2) === C("x") && data.byteAt(3) === C("m") && data.byteAt(4) === C("l")) {
          const b5 = data.byteAt(5);
          if (b5 === 0x20 || b5 === 0x09 || b5 === 0x0a || b5 === 0x0d) {
            const declReader = new XMLDeclReader(entityHandler, errorReporter, sendCharDataAsCharArray, data, stringPool);
            const encoding = this.prescanXMLDeclOrTextDecl(declReader, xmlDecl);
            if (encoding !== -1) {
              const encname = stringPool.orphanString(encoding) ?? npe("UTF8Recognizer: orphanString(encoding)");
              const enc = encname.toUpperCase();
              if (enc === "ISO-10646-UCS-2") throwJava("UnsupportedEncodingException", encname);
              if (enc === "ISO-10646-UCS-4") throwJava("UnsupportedEncodingException", encname);
              if (enc === "UTF-16") throwJava("UnsupportedEncodingException", encname);
              let javaencname = MIME2Java_convert(enc);
              if (javaencname === null) {
                // Not supported
                if (allowJavaEncodingName) {
                  javaencname = encname;
                } else {
                  throwJava("UnsupportedEncodingException", encname);
                }
              }
              try {
                data.rewind();
                if (equalsIgnoreCase("UTF-8", javaencname) || equalsIgnoreCase("UTF8", javaencname)) {
                  reader = readerFactory.createUTF8Reader(entityHandler, errorReporter, sendCharDataAsCharArray, data, stringPool);
                } else {
                  reader = readerFactory.createCharReader(entityHandler, errorReporter, sendCharDataAsCharArray, newInputStreamReader(data, javaencname), stringPool);
                }
              } catch (e) {
                if (e instanceof JavaThrowable && e.isA("UnsupportedEncodingException")) throwJava("UnsupportedEncodingException", encname);
                // catch (Exception e): Internal Error, swallowed (debug is false); reader stays null
                if (!(e instanceof JavaThrowable && e.isA("Exception"))) throw e;
              }
            } else {
              data.rewind();
              reader = readerFactory.createUTF8Reader(entityHandler, errorReporter, sendCharDataAsCharArray, data, stringPool);
            }
          }
        }
      }
    }
    return reader;
  }
}

/** UTF8Recognizer.XMLDeclReader: reads the XMLDecl straight from the ChunkyByteArray, one byte per char. */
export class XMLDeclReader extends XMLEntityReader implements EntityReader {
  private fStringPool: StringPool | null = null;
  private fData: ChunkyByteArray | null = null;

  constructor(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, data: ChunkyByteArray, stringPool: StringPool) {
    super(entityHandler, errorReporter, sendCharDataAsCharArray);
    this.fStringPool = stringPool;
    this.fData = data;
  }

  private data(): ChunkyByteArray {
    return this.fData ?? npe("XMLDeclReader.fData");
  }

  // These methods are used to parse XMLDecl/TextDecl.

  lookingAtChar(ch: number, skipPastChar: boolean): boolean {
    if (this.data().byteAt(this.fCurrentOffset) !== ch) return false;
    if (skipPastChar) this.fCurrentOffset++;
    return true;
  }

  lookingAtSpace(skipPastChar: boolean): boolean {
    const ch = this.data().byteAt(this.fCurrentOffset) & 0xff;
    if (ch !== 0x20 && ch !== 0x09 && ch !== 0x0a && ch !== 0x0d) return false;
    if (skipPastChar) this.fCurrentOffset++;
    return true;
  }

  skipPastSpaces(): void {
    while (true) {
      const ch = this.data().byteAt(this.fCurrentOffset) & 0xff;
      if (ch !== 0x20 && ch !== 0x09 && ch !== 0x0a && ch !== 0x0d) return;
      this.fCurrentOffset++;
    }
  }

  skippedString(s: string): boolean {
    let offset = this.fCurrentOffset;
    for (let i = 0; i < s.length; i++) {
      if (this.data().byteAt(offset) !== s.charCodeAt(i)) return false;
      offset++;
    }
    this.fCurrentOffset = offset;
    return true;
  }

  scanStringLiteral(): number {
    let single: boolean;
    if (!(single = this.lookingAtChar(C("'"), true)) && !this.lookingAtChar(C('"'), true)) {
      return EH.STRINGLIT_RESULT_QUOTE_REQUIRED;
    }
    const offset = this.fCurrentOffset;
    const qchar = single ? C("'") : C('"');
    while (true) {
      const b = this.data().byteAt(this.fCurrentOffset);
      if (b === qchar) break;
      if (b === -1) return EH.STRINGLIT_RESULT_QUOTE_REQUIRED;
      this.fCurrentOffset++;
    }
    const length = this.fCurrentOffset - offset;
    let str = "";
    for (let i = 0; i < length; i++) {
      // (char)fData.byteAt(...): a negative byte sign-extends to 0xFF80..0xFFFF
      str += String.fromCharCode(this.data().byteAt(offset + i) & 0xffff);
    }
    const stringIndex = (this.fStringPool ?? npe("XMLDeclReader.fStringPool")).addString(str);
    this.fCurrentOffset++; // move past qchar
    return stringIndex;
  }

  // The rest of the methods in XMLReader are not used for parsing XMLDecl/TextDecl.

  append(_charBuffer: CharBuffer, _offset: number, _length: number): void {
    throwJava("RuntimeException", "RDR002 cannot happen");
  }

  addString(_offset: number, _length: number): number {
    throwJava("RuntimeException", "RDR002 cannot happen");
  }

  addSymbol(_offset: number, _length: number): number {
    throwJava("RuntimeException", "RDR002 cannot happen");
  }

  skipToChar(_ch: number): void {
    throwJava("IOException", "RDR002 cannot happen");
  }

  skipPastName(_fastcheck: number): void {
    throwJava("IOException", "RDR002 cannot happen");
  }

  skipPastNmtoken(_fastcheck: number): void {
    throwJava("IOException", "RDR002 cannot happen");
  }

  lookingAtValidChar(_skipPastChar: boolean): boolean {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanInvalidChar(): number {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanCharRef(_hex: boolean): number {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanAttValue(_qchar: number, _asSymbol: boolean): number {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanEntityValue(_qchar: number, _createString: boolean): number {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanExpectedName(_fastcheck: number, _expectedName: CharArrayRange): boolean {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanQName(_fastcheck: number, _qname: QName): void {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanName(_fastcheck: number): number {
    throwJava("IOException", "RDR002 cannot happen");
  }

  scanContent(_element: QName): number {
    throwJava("IOException", "RDR002 cannot happen");
  }
}
