/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/EBCDICRecognizer.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Recognizes an EBCDIC document by "<?xm" in code page 037 (4C 6F A7 94). recognize() never ran on the
 * corpus (cp-xerces-coverage.txt lists only the constructor) but it is asked for every byte stream that
 * UTF8Recognizer and UCSRecognizer pass over, so it is translated in full. On a match the Java opens an
 * InputStreamReader in CP037, which JavaIO.newInputStreamReader does not decode (XercesNotModeled).
 */
import type { ChunkyByteArray } from "./ChunkyByteArray.ts";
import type { XMLEntityReaderFactory } from "./DefaultReaderFactory.ts";
import { newInputStreamReader } from "./JavaIO.ts";
import { JavaThrowable, npe, throwJava } from "./java.ts";
import { convert as MIME2Java_convert } from "./MIME2Java.ts";
import type { StringPool } from "./StringPool.ts";
import { XMLDeclRecognizer } from "./XMLDeclRecognizer.ts";
import type { EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

export class EBCDICRecognizer extends XMLDeclRecognizer {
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
    const b0 = data.byteAt(0);
    const b1 = data.byteAt(1);
    const b2 = data.byteAt(2);
    const b3 = data.byteAt(3);
    // b2 != (byte)0xa7 || b3 != (byte)0x94
    if (b0 !== 0x4c || b1 !== 0x6f || b2 !== -89 || b3 !== -108) return reader;
    const declReader = readerFactory.createCharReader(entityHandler, errorReporter, sendCharDataAsCharArray, newInputStreamReader(data, "CP037"), stringPool);
    const encoding = this.prescanXMLDeclOrTextDecl(declReader, xmlDecl);
    if (encoding === -1) {
      data.rewind();
      // REVISIT - The document is not well-formed.  There is no encoding, yet the file is
      //   clearly not UTF8.
      throwJava("UnsupportedEncodingException", null);
    }
    const enc = (stringPool.orphanString(encoding) ?? npe("EBCDICRecognizer: orphanString(encoding)")).toUpperCase();
    if (enc === "ISO-10646-UCS-2") throwJava("UnsupportedEncodingException", enc);
    if (enc === "ISO-10646-UCS-4") throwJava("UnsupportedEncodingException", enc);
    if (enc === "UTF-16") throwJava("UnsupportedEncodingException", enc);
    let javaencname = MIME2Java_convert(enc);
    if (javaencname === null) {
      if (allowJavaEncodingName) {
        javaencname = enc;
      } else {
        throwJava("UnsupportedEncodingException", enc);
      }
    }
    try {
      data.rewind();
      reader = readerFactory.createCharReader(entityHandler, errorReporter, sendCharDataAsCharArray, newInputStreamReader(data, javaencname), stringPool);
    } catch (e) {
      if (e instanceof JavaThrowable && e.isA("UnsupportedEncodingException")) throw e;
      // catch (Exception e): Internal Error, swallowed (debug is false)
      if (!(e instanceof JavaThrowable && e.isA("Exception"))) throw e;
    }
    return reader;
  }
}
