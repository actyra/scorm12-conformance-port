/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLParser.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The constructor wiring, initHandlers, parseSomeSetup, parse(InputSource), reportError and the
 * feature setters ADLDOMParser uses (namespaces, validation, continue-after-fatal-error).
 *
 * Left out: parse(String systemId), parseSome() (incremental parsing), reset()/resetOrCopy() (each
 * ADL parse uses a new parser, so fNeedReset is false on the only parse), locale changes, entity
 * resolvers, the schema and datatype message domains (only reached with schema validation), and the
 * SAX feature/property tables. The DTD event methods XMLParser declares through
 * XMLDocumentHandler.DTDHandler are implemented by DOMParser.
 */
import { ChunkyCharArray } from "./CharDataChunk.ts";
import { DefaultEntityHandler, type InputSource } from "./DefaultEntityHandler.ts";
import { GrammarResolver } from "./DTDGrammar.ts";
import { JavaThrowable, throwJava } from "./java.ts";
import { ImplementationMessages, XERCES_IMPLEMENTATION_DOMAIN, XML_DOMAIN, XMLMessages, XMLNS_DOMAIN } from "./messages.ts";
import * as IM from "./ImplementationMessagesData.ts";
import { StringPool } from "./StringPool.ts";
import { XMLDocumentScanner } from "./XMLDocumentScanner.ts";
import type { DTDHandler, XMLDocumentHandler } from "./XMLDocumentHandler.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { XMLErrorReporter } from "./XMLEntityHandler.ts";
import { XMLValidator } from "./XMLValidator.ts";

/** org.xml.sax.ErrorHandler: each method receives SAXParseException.getMessage() */
export interface ErrorHandler {
  warning(message: string): void;
  error(message: string): void;
  fatalError(message: string): void;
}

const fgXMLMessages = new XMLMessages();
const fgImplementationMessages = new ImplementationMessages();

export abstract class XMLParser implements XMLErrorReporter {
  protected fStringPool: StringPool;
  protected fErrorReporter: XMLErrorReporter;
  protected fEntityHandler: DefaultEntityHandler;
  protected fScanner: XMLDocumentScanner;
  protected fValidator: XMLValidator;
  protected fGrammarResolver: GrammarResolver;
  private fErrorHandler: ErrorHandler | null = null;
  private fContinueAfterFatalError = false;
  private fParseInProgress = false;
  private fNeedReset = false;

  protected constructor() {
    this.fStringPool = new StringPool();
    this.fErrorReporter = this;
    this.fEntityHandler = new DefaultEntityHandler(this.fStringPool, this.fErrorReporter);
    this.fScanner = new XMLDocumentScanner(this.fStringPool, this.fErrorReporter, this.fEntityHandler, new ChunkyCharArray(this.fStringPool));
    this.fValidator = new XMLValidator(this.fStringPool, this.fErrorReporter, this.fEntityHandler, this.fScanner);
    this.fGrammarResolver = new GrammarResolver();
    this.fScanner.setGrammarResolver(this.fGrammarResolver);
    this.fValidator.setGrammarResolver(this.fGrammarResolver);
    try {
      this.setNamespaces(true);
    } catch (e) {
      if (!(e instanceof JavaThrowable && e.isA("Exception"))) throw e;
    }
  }

  protected initHandlers(sendCharDataAsCharArray: boolean, docHandler: XMLDocumentHandler, dtdHandler: DTDHandler): void {
    this.fValidator.initHandlers(sendCharDataAsCharArray, docHandler, dtdHandler);
    this.fScanner.setDTDHandler(dtdHandler);
  }

  parseSomeSetup(source: InputSource): boolean {
    if (this.fNeedReset) throwJava("RuntimeException", "XMLParser.resetOrCopy is not translated (a parser is used once)");
    this.fParseInProgress = true;
    this.fNeedReset = true;
    return this.fEntityHandler.startReadingFromDocument(source);
  }

  protected setNamespaces(process: boolean): void {
    if (this.fParseInProgress) {
      throwJava("SAXNotSupportedException", "PAR004 Cannot setFeature(http://xml.org/sax/features/namespaces): parse is in progress.\n" +
        "http://xml.org/sax/features/namespaces");
    }
    this.fScanner.setNamespacesEnabled(process);
    this.fValidator.setNamespacesEnabled(process);
  }

  protected getNamespaces(): boolean {
    return this.fValidator.getNamespacesEnabled();
  }

  /** setFeature("http://xml.org/sax/features/validation", flag) */
  protected setValidation(flag: boolean): void {
    if (this.fParseInProgress) throwJava("SAXNotSupportedException", "PAR004 Cannot setFeature(http://xml.org/sax/features/validation): parse is in progress.\nhttp://xml.org/sax/features/validation");
    this.fValidator.setValidationEnabled(flag);
  }

  /** setFeature("http://apache.org/xml/features/continue-after-fatal-error", flag) */
  protected setContinueAfterFatalError(continueAfterFatalError: boolean): void {
    this.fContinueAfterFatalError = continueAfterFatalError;
  }

  setErrorHandler(handler: ErrorHandler | null): void {
    this.fErrorHandler = handler;
  }

  /**
   * parse(InputSource). SAXException and IOException leave as they are; any other Exception becomes a
   * SAXException wrapping it. XercesHang and XercesNotModeled are not Java exceptions and pass through.
   */
  parse(source: InputSource): void {
    if (this.fParseInProgress) {
      throwJava("SAXException", "FWK005 parse may not be called while parsing.");
    }
    try {
      if (this.parseSomeSetup(source)) {
        this.fScanner.parseSome(true);
      }
    } catch (ex) {
      if (ex instanceof JavaThrowable) {
        if (ex.isA("SAXException")) throw ex;
        if (ex.isA("IOException")) throw ex;
        if (ex.isA("Exception")) throw new SAXExceptionWrapping(ex);
      }
      throw ex;
    } finally {
      this.fParseInProgress = false;
    }
  }

  reportError(errorDomain: string, majorCode: number, _minorCode: number, args: readonly (string | null)[] | null, errorType: number): void {
    let message: string;
    if (errorDomain === XML_DOMAIN) {
      message = fgXMLMessages.createMessage(majorCode, args);
    } else if (errorDomain === XMLNS_DOMAIN) {
      message = fgXMLMessages.createMessage(majorCode, args);
    } else if (errorDomain === XERCES_IMPLEMENTATION_DOMAIN) {
      message = fgImplementationMessages.createMessage(majorCode, args);
    } else {
      // SchemaMessageProvider and DatatypeMessageProvider domains: only schema validation reports in them
      throwJava("RuntimeException", "FWK007 Unknown error domain \"" + errorDomain + "\"." + "\n" + errorDomain);
    }
    if (this.fErrorHandler === null) {
      if (errorType === EH.ERRORTYPE_FATAL_ERROR && !this.fContinueAfterFatalError) {
        throwJava("SAXParseException", message);
      }
      return;
    }
    if (errorType === EH.ERRORTYPE_WARNING) {
      this.fErrorHandler.warning(message);
    } else if (errorType === EH.ERRORTYPE_FATAL_ERROR) {
      this.fErrorHandler.fatalError(message);
      if (!this.fContinueAfterFatalError) {
        throwJava("SAXException", fgImplementationMessages.createMessage(IM.FATAL_ERROR, [message]));
      }
    } else {
      this.fErrorHandler.error(message);
    }
  }
}

/** new SAXException(Exception e): getMessage() is the wrapped exception's message */
export class SAXExceptionWrapping extends JavaThrowable {
  readonly wrapped: JavaThrowable;
  constructor(wrapped: JavaThrowable) {
    super("SAXException", wrapped.javaMessage);
    this.wrapped = wrapped;
  }
}
