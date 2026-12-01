/**
 * Translated from Apache Xerces-J 1.4.4 (not a Xerces file: a test entry point that drives
 * org.apache.xerces.parsers.DOMParser over a byte stream), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * parseBytesLikeAdl: the DOMParser set up exactly as index.ts parseLikeAdl sets it up for ADL's first
 * (well-formedness) parse (validation off, defer-node-expansion off, continue-after-fatal-error on,
 * include-ignorable-whitespace off, namespaces on), but parsing new InputSource(new
 * ByteArrayInputStream(bytes)) instead of a character stream, so the bytes go through
 * DefaultReaderFactory, the recognizers and UTF8Reader. Used by test/cp-xerces-bytes.test.ts to compare
 * the byte path with the character path, and the same setup as the jjs probe that recorded the jar's
 * answers (probe-bytes.js).
 */
import { DOMParser } from "./DOMParser.ts";
import { JavaThrowable, XercesHang, XercesNotModeled } from "./java.ts";
import type { XercesError, XercesResult } from "./index.ts";
import { SAXExceptionWrapping } from "./XMLParser.ts";

export function parseBytesLikeAdl(bytes: Uint8Array): XercesResult {
  const parser = new DOMParser();
  const errors: XercesError[] = [];
  parser.setFeatureValidation(false);
  parser.setDeferNodeExpansion(false);
  parser.setFeatureContinueAfterFatalError(true);
  parser.setErrorHandler({
    warning: (message: string) => void errors.push({ severity: "warning", message }),
    error: (message: string) => void errors.push({ severity: "error", message }),
    fatalError: (message: string) => void errors.push({ severity: "fatal", message }),
  });
  parser.setIncludeIgnorableWhitespace(false);
  let threw: XercesResult["threw"] = null;
  let threwCause: string | null = null;
  try {
    parser.parse({ characterStream: null, byteStream: bytes, systemId: null, publicId: null });
  } catch (e) {
    if (e instanceof XercesHang || e instanceof XercesNotModeled) throw e;
    if (e instanceof JavaThrowable && e.isA("SAXException")) {
      threw = "SAXException";
      threwCause = e instanceof SAXExceptionWrapping ? e.wrapped.javaClass + ": " + e.wrapped.javaMessage : e.message;
    } else if (e instanceof JavaThrowable && e.isA("IOException")) {
      threw = "IOException";
      threwCause = e.message;
    } else {
      throw e;
    }
  }
  const doc = parser.getDocument();
  return { errors, threw, threwCause, root: doc === null ? null : doc.getDocumentElement() };
}
