/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/XMLEntityHandler.java and the
 * error-reporting interface src/org/apache/xerces/framework/XMLErrorReporter.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 */
import type { CharBuffer, QName } from "./CharDataChunk.ts";
import type { CharArray } from "./java.ts";

export const CHARREF_RESULT_SEMICOLON_REQUIRED = -1;
export const CHARREF_RESULT_INVALID_CHAR = -2;
export const CHARREF_RESULT_OUT_OF_RANGE = -3;

export const STRINGLIT_RESULT_QUOTE_REQUIRED = -1;
export const STRINGLIT_RESULT_INVALID_CHAR = -2;

export const ATTVALUE_RESULT_COMPLEX = -1;
export const ATTVALUE_RESULT_LESSTHAN = -2;
export const ATTVALUE_RESULT_INVALID_CHAR = -3;

export const ENTITYVALUE_RESULT_FINISHED = -1;
export const ENTITYVALUE_RESULT_REFERENCE = -2;
export const ENTITYVALUE_RESULT_PEREF = -3;
export const ENTITYVALUE_RESULT_INVALID_CHAR = -4;
export const ENTITYVALUE_RESULT_END_OF_INPUT = -5;

export const CONTENT_RESULT_START_OF_PI = 0;
export const CONTENT_RESULT_START_OF_COMMENT = 1;
export const CONTENT_RESULT_START_OF_CDSECT = 2;
export const CONTENT_RESULT_END_OF_CDSECT = 3;
export const CONTENT_RESULT_START_OF_ETAG = 4;
export const CONTENT_RESULT_MATCHING_ETAG = 5;
export const CONTENT_RESULT_START_OF_ELEMENT = 6;
export const CONTENT_RESULT_START_OF_CHARREF = 7;
export const CONTENT_RESULT_START_OF_ENTITYREF = 8;
export const CONTENT_RESULT_INVALID_CHAR = 9;
export const CONTENT_RESULT_MARKUP_NOT_RECOGNIZED = 10;
export const CONTENT_RESULT_MARKUP_END_OF_INPUT = 11;
export const CONTENT_RESULT_REFERENCE_END_OF_INPUT = 12;

export const ENTITYTYPE_INTERNAL_PE = 0;
export const ENTITYTYPE_EXTERNAL_PE = 1;
export const ENTITYTYPE_INTERNAL = 2;
export const ENTITYTYPE_EXTERNAL = 3;
export const ENTITYTYPE_UNPARSED = 4;
export const ENTITYTYPE_DOCUMENT = 5;
export const ENTITYTYPE_EXTERNAL_SUBSET = 6;

export const ENTITYREF_IN_ATTVALUE = 0;
export const ENTITYREF_IN_DEFAULTATTVALUE = 1;
export const ENTITYREF_IN_CONTENT = 2;
export const ENTITYREF_IN_DTD_AS_MARKUP = 3;
export const ENTITYREF_IN_ENTITYVALUE = 4;
export const ENTITYREF_IN_DTD_WITHIN_MARKUP = 5;
export const ENTITYREF_DOCUMENT = 6;
export const ENTITYREF_EXTERNAL_SUBSET = 7;

/** XMLErrorReporter.ERRORTYPE_* */
export const ERRORTYPE_WARNING = 0;
export const ERRORTYPE_RECOVERABLE_ERROR = 1;
export const ERRORTYPE_FATAL_ERROR = 2;

export interface XMLErrorReporter {
  reportError(domain: string, majorCode: number, minorCode: number, args: readonly (string | null)[] | null, errorType: number): void;
}

/** StringPool.CharArrayRange */
export interface CharArrayRange {
  chars: CharArray | null;
  offset: number;
  length: number;
}

export interface CharDataHandler {
  processCharacters(stringHandle: number): void;
  processWhitespace(stringHandle: number): void;
}

export interface EntityReader {
  currentOffset(): number;
  getLineNumber(): number;
  getColumnNumber(): number;
  setInCDSect(inCDSect: boolean): void;
  getInCDSect(): boolean;
  append(charBuffer: CharBuffer, offset: number, length: number): void;
  addString(offset: number, length: number): number;
  addSymbol(offset: number, length: number): number;
  /** chr is a char code */
  lookingAtChar(chr: number, skipPastChar: boolean): boolean;
  lookingAtValidChar(skipPastChar: boolean): boolean;
  lookingAtSpace(skipPastChar: boolean): boolean;
  skipToChar(chr: number): void;
  skipPastSpaces(): void;
  skipPastName(fastcheck: number): void;
  skipPastNmtoken(fastcheck: number): void;
  skippedString(s: string): boolean;
  scanInvalidChar(): number;
  scanCharRef(hex: boolean): number;
  scanStringLiteral(): number;
  scanAttValue(qchar: number, asSymbol: boolean): number;
  scanEntityValue(qchar: number, createString: boolean): number;
  scanName(fastcheck: number): number;
  scanExpectedName(fastcheck: number, expectedName: CharArrayRange): boolean;
  scanQName(fastcheck: number, qname: QName): void;
  scanContent(element: QName): number;
}

/** The part of XMLEntityHandler (DefaultEntityHandler) that the readers call back into. */
export interface ReaderOwner {
  changeReaders(): EntityReader;
  getCharDataHandler(): CharDataHandler | null;
}
