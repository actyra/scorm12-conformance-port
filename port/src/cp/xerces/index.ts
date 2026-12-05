/**
 * Translated from Apache Xerces-J 1.4.4 (the entry point is not a Xerces file: it reproduces how ADL's
 * ADLDOMParser drives org.apache.xerces.parsers.DOMParser), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * ADLDOMParser, as the Content Package test runs it (re/decompiled/org/adl/parsers/dom/ADLDOMParser.java
 * and CPDOMParser.checkManifest):
 *   - the constructor: a DOMParser with validation off, defer-node-expansion off, continue-after-fatal-
 *     error on, include-ignorable-whitespace off, namespaces on (the XMLParser default); ADLDOMParser is
 *     its own error handler and keeps SAXParseException.getMessage() for warning, error and fatalError
 *   - parseFile: parse(new InputSource(new FileReader(file))), the file's text as a character stream; a
 *     missing file gives an InputSource with no stream and no system id
 *   - when the first parse left the manifest well-formed: setValidationOn (validation, namespaces and
 *     validation/schema features on, setErrorHandler again), then parseDocumentNode: the serializer's
 *     bytes as new InputSource(new ByteArrayInputStream(bytes)), parsed by the SAME parser. Its second
 *     parse therefore goes through XMLParser.resetOrCopy (fNeedReset is true after the first).
 *   - a SAXException or IOException out of parse() is caught by ADL, which logs one line for it
 *
 * XercesHang and XercesNotModeled are not Java exceptions and leave these functions unchanged.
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
  /** getDocument().getDocumentElement(); null when getDocument() is null (ADL would dereference it) */
  root: Element | null;
}

/** A TypeError from reading a property of null/undefined: a Java NullPointerException the translation did not spell out. */
function isNullDeref(e: unknown): e is TypeError {
  return e instanceof TypeError && /of (null|undefined)|is (null|undefined)/.test(e.message);
}

/** One ADLDOMParser: the first (well-formedness) parse and the second (validating) parse share it. */
export class AdlParser {
  private readonly parser = new DOMParser();
  private errors: XercesError[] = [];
  private used = false;

  constructor() {
    this.parser.setFeatureValidation(false);
    this.parser.setDeferNodeExpansion(false);
    this.parser.setFeatureContinueAfterFatalError(true);
    this.parser.setErrorHandler(this.handler());
    this.parser.setIncludeIgnorableWhitespace(false);
  }

  private handler(): { warning(m: string): void; error(m: string): void; fatalError(m: string): void } {
    return {
      warning: (message) => void this.errors.push({ severity: "warning", message }),
      error: (message) => void this.errors.push({ severity: "error", message }),
      fatalError: (message) => void this.errors.push({ severity: "fatal", message }),
    };
  }

  /** ADLDOMParser.parseFile: the manifest's text (FileReader), or null for a path that is not a file */
  parseFile(text: string | null): XercesResult {
    return this.run({ characterStream: text, systemId: null, publicId: null });
  }

  /**
   * setValidationOn, then parseDocumentNode's parse of the serializer's bytes. When this session has not
   * parsed yet (validateLikeAdl without a session), the parser is marked as used first, so the parse goes
   * through resetOrCopy exactly as ADL's second parse does; the first parse's own residue is what
   * resetOrCopy clears, and nothing it leaves behind is read by a validating parse.
   */
  parseDocumentNode(serializedBytes: Uint8Array): XercesResult {
    if (!this.used) this.parser.markNeedReset();
    // setValidationOn: a SAXException here is ADL's "Error in setting parser feature." SYSTEM message,
    // which none of these features raise when no parse is in progress
    this.parser.setFeature("http://xml.org/sax/features/validation", true);
    this.parser.setFeature("http://xml.org/sax/features/namespaces", true);
    this.parser.setFeature("http://apache.org/xml/features/validation/schema", true);
    this.parser.setErrorHandler(this.handler());
    return this.run({ characterStream: null, byteStream: serializedBytes, systemId: null, publicId: null });
  }

  private run(source: Parameters<DOMParser["parse"]>[0]): XercesResult {
    this.used = true;
    this.errors = [];
    const errors = this.errors;
    let threw: XercesResult["threw"] = null;
    let threwCause: string | null = null;
    try {
      this.parser.parse(source);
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
    const doc = this.parser.getDocument();
    return { errors, threw, threwCause, root: doc === null ? null : doc.getDocumentElement() };
  }
}

/** ADLDOMParser.parseFile on a new parser */
export function parseLikeAdl(text: string | null): XercesResult {
  return new AdlParser().parseFile(text);
}

/**
 * ADLDOMParser.setValidationOn + parseDocumentNode: the schema-validating second parse of the serialized
 * pruned manifest. Pass the session that ran the first parse to share its parser, as ADL does.
 */
export function validateLikeAdl(serializedBytes: Uint8Array, session: AdlParser = new AdlParser()): XercesResult {
  return session.parseDocumentNode(serializedBytes);
}
