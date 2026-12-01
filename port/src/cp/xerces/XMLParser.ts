/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLParser.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The constructor wiring, initHandlers, parseSomeSetup, parse(InputSource), getLocator, reportError and
 * the feature setters ADLDOMParser uses (namespaces, validation, continue-after-fatal-error).
 *
 * Left out: parse(String systemId), parseSome() (incremental parsing), reset() (ADL reuses its parser,
 * which goes through resetOrCopy instead), locale changes, the entity
 * resolver property tables, and the
 * SAX feature/property tables. The DTD event methods XMLParser declares through
 * XMLDocumentHandler.DTDHandler are implemented by DOMParser.
 */
import { ChunkyCharArray } from "./CharDataChunk.ts";
import { DefaultEntityHandler, type EntityResolver, type InputSource } from "./DefaultEntityHandler.ts";
import { GrammarResolver } from "./DTDGrammar.ts";
import { JavaThrowable, throwJava } from "./java.ts";
import { DATATYPE_DOMAIN, DatatypeMessageProvider, ImplementationMessages, SCHEMA_DOMAIN, SchemaMessageProvider, XERCES_IMPLEMENTATION_DOMAIN, XML_DOMAIN, XMLMessages, XMLNS_DOMAIN } from "./messages.ts";
import * as IM from "./ImplementationMessagesData.ts";
import { StringPool } from "./StringPool.ts";
import { XMLDocumentScanner } from "./XMLDocumentScanner.ts";
import type { DTDHandler, XMLDocumentHandler } from "./XMLDocumentHandler.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { Locator, XMLErrorReporter } from "./XMLEntityHandler.ts";
import { XMLValidator } from "./XMLValidator.ts";

/**
 * org.xml.sax.ErrorHandler: each method receives the SAXParseException as its getMessage(),
 * getLineNumber() and getColumnNumber(). An implementation that reads only the message may declare only
 * the first parameter.
 */
export interface ErrorHandler {
  warning(message: string, lineNumber: number, columnNumber: number): void;
  error(message: string, lineNumber: number, columnNumber: number): void;
  fatalError(message: string, lineNumber: number, columnNumber: number): void;
}

const fgXMLMessages = new XMLMessages();
const fgImplementationMessages = new ImplementationMessages();
const fgSchemaMessages = new SchemaMessageProvider();
const fgDatatypeMessages = new DatatypeMessageProvider();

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
    if (this.fNeedReset) this.resetOrCopy();
    this.fParseInProgress = true;
    this.fNeedReset = true;
    return this.fEntityHandler.startReadingFromDocument(source);
  }

  /**
   * resetOrCopy(): a reused parser gets a new StringPool, and its entity handler, scanner and validator
   * are reset onto it; the grammar resolver is emptied (which also resets its datatype registry).
   */
  protected resetOrCopy(): void {
    this.fStringPool = new StringPool();
    this.fEntityHandler.reset(this.fStringPool);
    this.fScanner.reset(this.fStringPool, new ChunkyCharArray(this.fStringPool));
    this.fValidator.resetOrCopy(this.fStringPool);
    this.fNeedReset = false;
    this.fGrammarResolver.clearGrammarResolver();
    this.fScanner.setGrammarResolver(this.fGrammarResolver);
    this.fValidator.setGrammarResolver(this.fGrammarResolver);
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
    try {
      this.fScanner.setValidationEnabled(flag);
      this.fValidator.setValidationEnabled(flag);
    } catch (ex) {
      if (ex instanceof JavaThrowable && ex.isA("Exception")) throwJava("SAXNotSupportedException", ex.javaMessage);
      throw ex;
    }
  }

  /** setFeature("http://apache.org/xml/features/validation/schema", flag) */
  protected setValidationSchema(schema: boolean): void {
    if (this.fParseInProgress) {
      throwJava("SAXNotSupportedException", "http://apache.org/xml/features/validation/schema: parse is in progress");
    }
    this.fValidator.setSchemaValidationEnabled(schema);
  }

  /** setFeature("http://apache.org/xml/features/continue-after-fatal-error", flag) */
  protected setContinueAfterFatalError(continueAfterFatalError: boolean): void {
    this.fContinueAfterFatalError = continueAfterFatalError;
  }

  /**
   * Not in the Java: the state a finished parse leaves (fNeedReset = true), for validateLikeAdl when it is
   * called without the session that ran ADL's first parse.
   */
  markNeedReset(): void {
    this.fNeedReset = true;
  }

  /** for subclasses' setFeature: XMLParser.fParseInProgress */
  protected fParseInProgress_(): boolean {
    return this.fParseInProgress;
  }

  setEntityResolver(resolver: EntityResolver | null): void {
    this.fEntityHandler.setEntityResolver(resolver);
  }

  getEntityResolver(): EntityResolver | null {
    return this.fEntityHandler.getEntityResolver();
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

  /** getLocator() (XMLParser.java 349): the entity handler, whose position is the current reader's */
  getLocator(): Locator {
    return this.fEntityHandler;
  }

  /**
   * reportError(Locator, String, int, int, Object[], int) (XMLParser.java 1206). new SAXParseException(message,
   * locator) copies locator.getLineNumber() and getColumnNumber() when it is constructed, -1 and -1 for a
   * null locator (JDK 8 org.xml.sax.SAXParseException); nothing between the call and the construction
   * moves a reader, so reading them on entry is the same.
   */
  reportError(locator: Locator | null, errorDomain: string, majorCode: number, _minorCode: number, args: readonly (string | null)[] | null, errorType: number): void {
    const lineNumber = locator === null ? -1 : locator.getLineNumber();
    const columnNumber = locator === null ? -1 : locator.getColumnNumber();
    let message: string;
    if (errorDomain === XML_DOMAIN) {
      message = fgXMLMessages.createMessage(majorCode, args);
    } else if (errorDomain === XMLNS_DOMAIN) {
      message = fgXMLMessages.createMessage(majorCode, args);
    } else if (errorDomain === XERCES_IMPLEMENTATION_DOMAIN) {
      message = fgImplementationMessages.createMessage(majorCode, args);
    } else if (errorDomain === SCHEMA_DOMAIN) {
      message = fgSchemaMessages.createMessage(majorCode, args);
    } else if (errorDomain === DATATYPE_DOMAIN) {
      message = fgDatatypeMessages.createMessage(majorCode, args);
    } else {
      throwJava("RuntimeException", "FWK007 Unknown error domain \"" + errorDomain + "\"." + "\n" + errorDomain);
    }
    if (this.fErrorHandler === null) {
      if (errorType === EH.ERRORTYPE_FATAL_ERROR && !this.fContinueAfterFatalError) {
        // throw spe: only its class and message are read by anything above (the position is not)
        throwJava("SAXParseException", message);
      }
      return;
    }
    if (errorType === EH.ERRORTYPE_WARNING) {
      this.fErrorHandler.warning(message, lineNumber, columnNumber);
    } else if (errorType === EH.ERRORTYPE_FATAL_ERROR) {
      this.fErrorHandler.fatalError(message, lineNumber, columnNumber);
      if (!this.fContinueAfterFatalError) {
        throwJava("SAXException", fgImplementationMessages.createMessage(IM.FATAL_ERROR, [message]));
      }
    } else {
      this.fErrorHandler.error(message, lineNumber, columnNumber);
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
