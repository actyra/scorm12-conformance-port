/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/DefaultReaderFactory.java, the
 * interface src/org/apache/xerces/readers/XMLEntityReaderFactory.java, and the static method
 * XMLDeclRecognizer.registerDefaultRecognizers from src/org/apache/xerces/readers/XMLDeclRecognizer.java),
 * Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Chooses the reader for an InputSource: a character stream gets a CharReader; a byte stream with an
 * encoding gets a CharReader over an InputStreamReader; otherwise the bytes (the byte stream, or
 * new URL(systemId).openStream(), JavaURL.openURLStream) go into a ChunkyByteArray and the recognizers
 * are asked, last pushed first (UTF8Recognizer, UCSRecognizer, EBCDICRecognizer); when none answers, a
 * UTF8Reader reads them. With the Java's constants USE_CHAR_READER_FOR_UTF8 = false and
 * USE_BYTE_READER_FOR_UTF8 = true, createUTF8Reader always makes a UTF8Reader.
 *
 * Translated: the constructor, setSendCharDataAsCharArray, createReader, createCharReader,
 * createUTF8Reader and createStringReader (the six methods cp-xerces-coverage.txt lists). Left out:
 * addRecognizer, setAllowJavaEncodingName and getAllowJavaEncodingName, which never ran;
 * fAllowJavaEncodingName therefore keeps its initial false. createStringReader calls the StringReader
 * constructor, which stands for StringReader.createStringReader (StringReader.ts leaves out its free list).
 */
import { CharReader, JavaStringReader } from "./CharReader.ts";
import { ChunkyByteArray } from "./ChunkyByteArray.ts";
import type { InputSource } from "./DefaultEntityHandler.ts";
import { EBCDICRecognizer } from "./EBCDICRecognizer.ts";
import { ByteArrayInputStream, newInputStreamReader, type InputStream } from "./JavaIO.ts";
import { openURLStream } from "./JavaURL.ts";
import { throwJava } from "./java.ts";
import type { StringPool } from "./StringPool.ts";
import { StringReader } from "./StringReader.ts";
import { UCSRecognizer } from "./UCSRecognizer.ts";
import { UTF8Reader } from "./UTF8Reader.ts";
import { UTF8Recognizer } from "./UTF8Recognizer.ts";
import type { XMLDeclRecognizer } from "./XMLDeclRecognizer.ts";
import type { EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

/** XMLEntityReaderFactory: the calls the recognizers make back into the factory */
export interface XMLEntityReaderFactory {
  createCharReader(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, reader: JavaStringReader, stringPool: StringPool): EntityReader;
  createUTF8Reader(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, data: InputStream, stringPool: StringPool): EntityReader;
}

/** XMLDeclRecognizer.registerDefaultRecognizers(Stack recognizerStack) */
export function XMLDeclRecognizer_registerDefaultRecognizers(recognizerStack: XMLDeclRecognizer[]): void {
  recognizerStack.push(new EBCDICRecognizer());
  recognizerStack.push(new UCSRecognizer());
  recognizerStack.push(new UTF8Recognizer());
}

export class DefaultReaderFactory implements XMLEntityReaderFactory {
  private fSendCharDataAsCharArray = false;
  private fAllowJavaEncodingName = false;
  private fRecognizers: XMLDeclRecognizer[] | null = null;

  constructor() {}

  setSendCharDataAsCharArray(flag: boolean): void {
    this.fSendCharDataAsCharArray = flag;
  }

  /**
   * createReader(XMLEntityHandler, XMLErrorReporter, InputSource, String systemId, boolean xmlDecl,
   * StringPool). Throws what the Java throws: MalformedURLException / FileNotFoundException /
   * ConnectException from opening the system identifier, UnsupportedEncodingException from a
   * recognizer.
   */
  createReader(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, source: InputSource, systemId: string | null, xmlDecl: boolean, stringPool: StringPool): EntityReader {
    // create reader from source's character stream
    if (source.characterStream !== null) {
      return this.createCharReader(entityHandler, errorReporter, this.fSendCharDataAsCharArray, new JavaStringReader(source.characterStream), stringPool);
    }
    const byteStream = source.byteStream ?? null;
    const encoding = source.encoding ?? null;
    // create reader from source's byte stream
    if (encoding !== null && byteStream !== null) {
      const reader = newInputStreamReader(new ByteArrayInputStream(byteStream), encoding);
      return this.createCharReader(entityHandler, errorReporter, this.fSendCharDataAsCharArray, reader, stringPool);
    }
    // create new input stream
    let is: InputStream | null = byteStream === null ? null : new ByteArrayInputStream(byteStream);
    if (is === null) {
      // create url and open the stream: new URL(null) is a MalformedURLException (the NullPointerException
      // inside URL's parse comes out as one, with a null message)
      if (systemId === null) throwJava("MalformedURLException", null);
      is = new ByteArrayInputStream(openURLStream(systemId));
    }
    // create array and find recognizer
    const data = new ChunkyByteArray(is);
    if (this.fRecognizers === null) {
      this.fRecognizers = [];
      XMLDeclRecognizer_registerDefaultRecognizers(this.fRecognizers);
    }
    for (let i = this.fRecognizers.length - 1; i >= 0; i--) {
      const recognizer = this.fRecognizers[i]!;
      const reader = recognizer.recognize(this, entityHandler, errorReporter, this.fSendCharDataAsCharArray, stringPool, data, xmlDecl, this.fAllowJavaEncodingName);
      if (reader !== null) return reader;
    }
    return this.createUTF8Reader(entityHandler, errorReporter, this.fSendCharDataAsCharArray, data, stringPool);
  }

  createCharReader(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, reader: JavaStringReader, stringPool: StringPool): EntityReader {
    return new CharReader(entityHandler, errorReporter, sendCharDataAsCharArray, reader, stringPool);
  }

  createUTF8Reader(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, data: InputStream, stringPool: StringPool): EntityReader {
    // USE_CHAR_READER_FOR_UTF8 is false and USE_BYTE_READER_FOR_UTF8 is true
    return new UTF8Reader(entityHandler, errorReporter, sendCharDataAsCharArray, data, stringPool);
  }

  createStringReader(entityHandler: ReaderOwner, errorReporter: XMLErrorReporter, sendCharDataAsCharArray: boolean, lineNumber: number, columnNumber: number,
    stringHandle: number, stringPool: StringPool, addEnclosingSpaces: boolean): EntityReader {
    return new StringReader(entityHandler, errorReporter, sendCharDataAsCharArray, lineNumber, columnNumber, stringHandle, stringPool, addEnclosingSpaces);
  }
}
