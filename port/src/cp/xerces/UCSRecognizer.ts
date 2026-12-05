/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/UCSRecognizer.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Recognizes UCS-2 / UCS-4 (UTF-16 / UTF-32) byte streams by their first bytes. recognize() never ran on
 * the corpus (cp-xerces-coverage.txt lists only the constructor) but it is asked for every byte stream
 * that UTF8Recognizer passes over (no "<?xml " at offset 0, or a UTF-8 BOM), so its byte tests are
 * translated in full. When they match, the Java builds a UCSReader, which is not translated:
 * XercesNotModeled there. Comparisons are on signed bytes, as in the Java.
 */
import type { ChunkyByteArray } from "./ChunkyByteArray.ts";
import type { XMLEntityReaderFactory } from "./DefaultReaderFactory.ts";
import { XercesNotModeled } from "./java.ts";
import type { StringPool } from "./StringPool.ts";
import { XMLDeclRecognizer } from "./XMLDeclRecognizer.ts";
import type { EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

const C = (s: string) => s.charCodeAt(0);

function newUCSReader(encoding: string): never {
  throw new XercesNotModeled("UCSRecognizer: new UCSReader(..., UCSReader." + encoding + ", ...) (a UCS-2/UCS-4 byte stream)");
}

export class UCSRecognizer extends XMLDeclRecognizer {
  recognize(
    _readerFactory: XMLEntityReaderFactory,
    _entityHandler: ReaderOwner,
    _errorReporter: XMLErrorReporter,
    _sendCharDataAsCharArray: boolean,
    _stringPool: StringPool,
    data: ChunkyByteArray,
    _xmlDecl: boolean,
    _allowJavaEncodingName: boolean,
  ): EntityReader | null {
    const reader: EntityReader | null = null;
    const b0 = data.byteAt(0);
    if (b0 === 0) {
      const b1 = data.byteAt(1);
      if (b1 === 0) {
        if (data.byteAt(2) === 0 && data.byteAt(3) === C("<")) newUCSReader("E_UCS4B");
      } else if (b1 === C("<")) {
        if (data.byteAt(2) === 0 && data.byteAt(3) === C("?")) newUCSReader("E_UCS2B_NOBOM");
      }
    } else if (b0 === C("<")) {
      const b1 = data.byteAt(1);
      if (b1 === 0) {
        const b2 = data.byteAt(2);
        if (data.byteAt(3) === 0) {
          if (b2 === 0) newUCSReader("E_UCS4L");
          else if (b2 === C("?")) newUCSReader("E_UCS2L_NOBOM");
        }
      }
    } else if (b0 === -2) {
      // (byte)0xfe
      if (data.byteAt(1) === -1) newUCSReader("E_UCS2B");
    } else if (b0 === -1) {
      // (byte)0xff
      if (data.byteAt(1) === -2) newUCSReader("E_UCS2L");
    }
    return reader;
  }
}
