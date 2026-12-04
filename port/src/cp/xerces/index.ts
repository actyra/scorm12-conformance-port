/**
 * Translated from Apache Xerces-J 1.4.4 (the entry point is not a Xerces file: it reproduces how ADL's
 * ADLDOMParser drives org.apache.xerces.parsers.DOMParser), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * ADLDOMParser's parse, as the Content Package test runs it:
 *   - a new DOMParser with validation off, defer-node-expansion off, continue-after-fatal-error on,
 *     include-ignorable-whitespace off, namespaces on (the XMLParser default)
 *   - an error handler that keeps SAXParseException.getMessage() for warning, error and fatalError
 *   - parse(new InputSource(new FileReader(file))): the file's text as a character stream; a missing
 *     file gives an InputSource with no stream and no system id
 *   - a SAXException or IOException out of parse() is caught by ADL, which logs one line for it
 *
 * XercesHang and XercesNotModeled are not Java exceptions and leave parseLikeAdl unchanged.
 */
import type { Element } from "../dom.ts";
import { DOMParser } from "./DOMParser.ts";
import { JavaThrowable, XercesHang, XercesNotModeled } from "./java.ts";
import { SAXExceptionWrapping } from "./XMLParser.ts";

export { XercesHang, XercesNotModeled };

export interface XercesError {
  severity: "warning" | "error" | "fatal";
  message: string;
}

export interface XercesResult {
  errors: XercesError[];
  /** the exception parse() threw, as ADL's catch blocks tell them apart */
  threw: "SAXException" | "IOException" | null;
  /** what the thrown exception wrapped or said (not printed by ADL; for diagnosis) */
  threwCause: string | null;
  /** getDocument().getDocumentElement() */
  root: Element | null;
}

/** A TypeError from reading a property of null/undefined: a Java NullPointerException the translation did not spell out. */
function isNullDeref(e: unknown): e is TypeError {
  return e instanceof TypeError && /of (null|undefined)|is (null|undefined)/.test(e.message);
}

export function parseLikeAdl(text: string | null): XercesResult {
  const errors: XercesError[] = [];
  const parser = new DOMParser();
  parser.setFeatureValidation(false);
  parser.setDeferNodeExpansion(false);
  parser.setFeatureContinueAfterFatalError(true);
  parser.setIncludeIgnorableWhitespace(false);
  parser.setErrorHandler({
    warning: (message) => errors.push({ severity: "warning", message }),
    error: (message) => errors.push({ severity: "error", message }),
    fatalError: (message) => errors.push({ severity: "fatal", message }),
  });
  let threw: XercesResult["threw"] = null;
  let threwCause: string | null = null;
  try {
    parser.parse({ characterStream: text, systemId: null, publicId: null });
  } catch (e) {
    if (e instanceof XercesHang || e instanceof XercesNotModeled) throw e;
    if (e instanceof JavaThrowable && e.isA("SAXException")) {
      threw = "SAXException";
      threwCause = e instanceof SAXExceptionWrapping ? e.wrapped.javaClass + ": " + e.wrapped.javaMessage : e.message;
    } else if (e instanceof JavaThrowable && e.isA("IOException")) {
      threw = "IOException";
      threwCause = e.message;
    } else if (isNullDeref(e)) {
      // A null dereference the translation did not spell out as a Java NullPointerException. The original
      // may well have thrown an NPE here too (XMLParser.parse would wrap it in a SAXException), but that is
      // not established for this input: refuse rather than guess.
      throw new XercesNotModeled(`an untranslated null dereference inside the parser (${e.message})`);
    } else {
      throw e;
    }
  }
  const doc = parser.getDocument();
  return { errors, threw, threwCause, root: doc === null ? null : doc.getDocumentElement() };
}
