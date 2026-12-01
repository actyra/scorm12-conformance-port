/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLDocumentScanner.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * All five dispatchers (XMLDecl, Prolog, Content, TrailingMisc, EndOfInput), the XMLDecl/TextDecl
 * scanner, start tags with their attributes and values, character and entity references, comments,
 * PIs, CDATA sections and the hand-off to XMLDTDScanner are translated. The Java inner classes are
 * classes here that hold their scanner (`s`), so the scanner's fields are not private.
 *
 * Not Java: parseSome carries a NoProgressGuard. When the input ends while the XMLDecl dispatcher is
 * still skipping white space, endOfInput installs the EndOfInputDispatcher and then the dispatcher's
 * own fall-through replaces it with a PrologDispatcher; the scanner state stays END_OF_INPUT, so
 * PrologDispatcher.dispatch returns true without doing anything and parseSome(true) never ends. That
 * is the oracle's timeout on wf-whitespace-only; the guard turns it into XercesHang.
 */
import { nn } from "./AbstractCharReader.ts";
import { type CharBuffer, ChunkyCharArray, QName } from "./CharDataChunk.ts";
import type { DefaultEntityHandler } from "./DefaultEntityHandler.ts";
import type { GrammarResolver } from "./DTDGrammar.ts";
import { NoProgressGuard, newCharArray, throwJava, toHexString } from "./java.ts";
import { XML_DOMAIN } from "./messages.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";
import { validEncName, validVersionNum } from "./XMLCharacterProperties.ts";
import type { DTDHandler } from "./XMLDocumentHandler.ts";
import { XMLDTDScanner } from "./XMLDTDScanner.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharArrayRange, EntityReader, XMLErrorReporter } from "./XMLEntityHandler.ts";
import * as XM from "./XMLMessagesData.ts";

const cdata_string = "[CDATA[";
const version_string = "version";
const doctype_string = "DOCTYPE";
const standalone_string = "standalone";
const encoding_string = "encoding";

const C_LT = 0x3c, C_GT = 0x3e, C_BANG = 0x21, C_DASH = 0x2d, C_QUEST = 0x3f, C_SLASH = 0x2f;
const C_SEMI = 0x3b, C_AMP = 0x26, C_HASH = 0x23, C_X = 0x78, C_COLON = 0x3a, C_EQ = 0x3d;
const C_APOS = 0x27, C_QUOTE = 0x22, C_SPACE = 0x20, C_CR = 0x0d;

export const RESULT_SUCCESS = 0;
export const RESULT_FAILURE = -1;
export const RESULT_DUPLICATE_ATTR = -2;

const SCANNER_STATE_XML_DECL = 0;
const SCANNER_STATE_START_OF_MARKUP = 1;
const SCANNER_STATE_COMMENT = 2;
const SCANNER_STATE_PI = 3;
const SCANNER_STATE_DOCTYPE = 4;
const SCANNER_STATE_PROLOG = 5;
const SCANNER_STATE_ROOT_ELEMENT = 6;
const SCANNER_STATE_CONTENT = 7;
const SCANNER_STATE_REFERENCE = 8;
const SCANNER_STATE_ATTRIBUTE_LIST = 9;
const SCANNER_STATE_ATTRIBUTE_NAME = 10;
const SCANNER_STATE_ATTRIBUTE_VALUE = 11;
const SCANNER_STATE_TRAILING_MISC = 12;
const SCANNER_STATE_END_OF_INPUT = 13;
const SCANNER_STATE_TERMINATED = 14;

/** XMLDocumentScanner.EventHandler (XMLValidator implements it) */
export interface ScannerEventHandler {
  callStandaloneIsYes(): void;
  callStartDocument(): void;
  callEndDocument(): void;
  callXMLDecl(version: number, encoding: number, standalone: number): void;
  callTextDecl(version: number, encoding: number): void;
  callStartElement(element: QName): void;
  element(element: QName): void;
  attribute(element: QName, attrName: QName, attrValue: number): boolean;
  callEndElement(readerId: number): void;
  callStartCDATA(): void;
  callEndCDATA(): void;
  callCharacters(ch: number): void;
  callProcessingInstruction(piTarget: number, piData: number): void;
  callComment(data: number): void;
}

interface ScannerDispatcher {
  dispatch(keepgoing: boolean): boolean;
  endOfInput(entityName: number, moreToFollow: boolean): void;
}

export class XMLDocumentScanner {
  fCurrentElementCharArrayRange: CharArrayRange | null = null;
  fGrammarResolver: GrammarResolver | null = null;
  fDTDScanner: XMLDTDScanner | null = null;
  fNamespacesEnabled = false;
  fValidationEnabled = false;
  fLoadExternalDTD = true;
  fElementQName = new QName();
  fAttributeQName = new QName();
  fCurrentElementQName = new QName();
  fDispatcher: ScannerDispatcher;
  fEventHandler: ScannerEventHandler | null = null;
  fDTDHandler: DTDHandler | null = null;
  fStringPool: StringPool;
  fErrorReporter: XMLErrorReporter;
  fEntityHandler: DefaultEntityHandler;
  fEntityReader: EntityReader | null = null;
  fLiteralData: CharBuffer;
  fSeenRootElement = false;
  fSeenDoctypeDecl = false;
  fStandalone = false;
  fParseTextDecl = false;
  fScanningDTD = false;
  fScannerState = SCANNER_STATE_XML_DECL;
  fReaderId = -1;
  fAttValueReader = -1;
  fAttValueElementType = -1;
  fAttValueAttrName = -1;
  fAttValueOffset = -1;
  fAttValueMark = -1;
  fScannerMarkupDepth = 0;
  fCurrentElementType = -1;

  constructor(stringPool: StringPool, errorReporter: XMLErrorReporter, entityHandler: DefaultEntityHandler, literalData: CharBuffer) {
    this.fStringPool = stringPool;
    this.fErrorReporter = errorReporter;
    this.fEntityHandler = entityHandler;
    this.fLiteralData = literalData;
    this.fDispatcher = new XMLDeclDispatcher(this);
    // fAttrList = new XMLAttrList(fStringPool): the scanner's own list is never used (the validator keeps its own)
  }

  /** reset(StringPool, CharBuffer): XMLParser.resetOrCopy calls it before a reused parser's next parse */
  reset(stringPool: StringPool, literalData: CharBuffer): void {
    this.fStringPool = stringPool;
    this.fLiteralData = literalData;
    this.fParseTextDecl = false;
    this.fSeenRootElement = false;
    this.fSeenDoctypeDecl = false;
    this.fStandalone = false;
    this.fScanningDTD = false;
    this.fDispatcher = new XMLDeclDispatcher(this);
    this.fScannerState = SCANNER_STATE_XML_DECL;
    this.fScannerMarkupDepth = 0;
    // fAttrList = new XMLAttrList(fStringPool): unused, as in the constructor
  }

  setEventHandler(eventHandler: ScannerEventHandler): void {
    this.fEventHandler = eventHandler;
  }
  setDTDHandler(dtdHandler: DTDHandler | null): void {
    this.fDTDHandler = dtdHandler;
  }
  setGrammarResolver(resolver: GrammarResolver): void {
    this.fGrammarResolver = resolver;
  }
  setNamespacesEnabled(enabled: boolean): void {
    this.fNamespacesEnabled = enabled;
  }
  setValidationEnabled(enabled: boolean): void {
    this.fValidationEnabled = enabled;
    if (this.fDTDScanner !== null) this.fDTDScanner.setValidationEnabled(enabled);
  }
  setLoadExternalDTD(enabled: boolean): void {
    this.fLoadExternalDTD = enabled;
    if (this.fDTDScanner !== null) this.fDTDScanner.setLoadExternalDTD(enabled);
  }

  reader(): EntityReader {
    return nn(this.fEntityReader, "XMLDocumentScanner.fEntityReader");
  }
  events(): ScannerEventHandler {
    return nn(this.fEventHandler, "XMLDocumentScanner.fEventHandler");
  }

  parseSome(doItAll: boolean): boolean {
    const guard = new NoProgressGuard("XMLDocumentScanner.parseSome");
    do {
      guard.check(this.fDispatcher.constructor.name + "/" + this.fScannerState + "/" + this.fReaderId + "/" + (this.fEntityReader === null ? "null" : this.fEntityReader.currentOffset()));
      if (!this.fDispatcher.dispatch(doItAll)) return false;
    } while (doItAll);
    return true;
  }

  readerChange(nextReader: EntityReader | null, nextReaderId: number): void {
    this.fEntityReader = nextReader;
    this.fReaderId = nextReaderId;
    if (this.fScannerState === SCANNER_STATE_ATTRIBUTE_VALUE) {
      this.fAttValueOffset = this.reader().currentOffset();
      this.fAttValueMark = this.fAttValueOffset;
    }
    if (this.fDTDScanner !== null && this.fScanningDTD) this.fDTDScanner.readerChange(nextReader, nextReaderId);
  }

  endOfInput(entityName: number, moreToFollow: boolean): void {
    if (this.fDTDScanner !== null && this.fScanningDTD) {
      this.fDTDScanner.endOfInput(entityName, moreToFollow);
    }
    this.fDispatcher.endOfInput(entityName, moreToFollow);
  }

  atEndOfInput(): boolean {
    return this.fScannerState === SCANNER_STATE_END_OF_INPUT;
  }

  scanAttValue(element: QName, attribute: QName, asSymbol: boolean): number {
    let single: boolean;
    if (!(single = this.reader().lookingAtChar(C_APOS, true)) && !this.reader().lookingAtChar(C_QUOTE, true)) {
      this.reportFatalXMLError_II(XM.MSG_QUOTE_REQUIRED_IN_ATTVALUE, XM.P10_QUOTE_REQUIRED, element.rawname, attribute.rawname);
      return -1;
    }
    const qchar = single ? C_APOS : C_QUOTE;
    this.fAttValueMark = this.reader().currentOffset();
    const attValue = this.reader().scanAttValue(qchar, asSymbol);
    if (attValue >= 0) return attValue;
    const previousState = this.setScannerState(SCANNER_STATE_ATTRIBUTE_VALUE);
    this.fAttValueReader = this.fReaderId;
    this.fAttValueElementType = element.rawname;
    this.fAttValueAttrName = attribute.rawname;
    this.fAttValueOffset = this.reader().currentOffset();
    const dataOffset = this.fLiteralData.length();
    if (this.fAttValueOffset - this.fAttValueMark > 0) this.reader().append(this.fLiteralData, this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
    this.fAttValueMark = this.fAttValueOffset;
    let setMark = false;
    let skippedCR: boolean;
    while (true) {
      if (this.reader().lookingAtChar(qchar, true)) {
        if (this.fReaderId === this.fAttValueReader) break;
      } else if (this.reader().lookingAtChar(C_SPACE, true)) {
        // no action required
      } else if ((skippedCR = this.reader().lookingAtChar(C_CR, true)) || this.reader().lookingAtSpace(true)) {
        if (this.fAttValueOffset - this.fAttValueMark > 0) this.reader().append(this.fLiteralData, this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
        setMark = true;
        this.fLiteralData.append(C_SPACE);
        if (skippedCR) {
          // the lookingAtChar(0x0A, true) that would skip the LF of a CR LF is commented out in the Java
          // ("HACK" for OASIS valid-sa-110)
        }
      } else if (this.reader().lookingAtChar(C_AMP, true)) {
        if (this.fAttValueOffset - this.fAttValueMark > 0) this.reader().append(this.fLiteralData, this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
        setMark = true;
        if (this.reader().lookingAtChar(C_HASH, true)) {
          const ch = this.scanCharRef();
          if (ch !== -1) {
            if (ch < 0x10000) {
              this.fLiteralData.append(ch);
            } else {
              this.fLiteralData.append(((ch - 0x00010000) >> 10) + 0xd800);
              this.fLiteralData.append(((ch - 0x00010000) & 0x3ff) + 0xdc00);
            }
          }
        } else {
          const nameOffset = this.reader().currentOffset();
          this.reader().skipPastName(C_SEMI);
          const nameLength = this.reader().currentOffset() - nameOffset;
          if (nameLength === 0) {
            this.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_REFERENCE, XM.P68_NAME_REQUIRED);
          } else if (!this.reader().lookingAtChar(C_SEMI, true)) {
            this.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_REFERENCE, XM.P68_SEMICOLON_REQUIRED, this.reader().addString(nameOffset, nameLength));
          } else {
            const entityName = this.reader().addSymbol(nameOffset, nameLength);
            this.fEntityHandler.startReadingFromEntity(entityName, this.fScannerMarkupDepth, EH.ENTITYREF_IN_ATTVALUE);
          }
        }
      } else if (this.reader().lookingAtChar(C_LT, true)) {
        if (this.fAttValueOffset - this.fAttValueMark > 0) this.reader().append(this.fLiteralData, this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
        setMark = true;
        this.reportFatalXMLError_II(XM.MSG_LESSTHAN_IN_ATTVALUE, XM.WFC_NO_LESSTHAN_IN_ATTVALUE, element.rawname, attribute.rawname);
      } else if (!this.reader().lookingAtValidChar(true)) {
        if (this.fAttValueOffset - this.fAttValueMark > 0) this.reader().append(this.fLiteralData, this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
        setMark = true;
        const invChar = this.reader().scanInvalidChar();
        if (this.atEndOfInput()) return -1;
        if (invChar >= 0) {
          this.reportFatalXMLError_SSS(XM.MSG_INVALID_CHAR_IN_ATTVALUE, XM.P10_INVALID_CHARACTER,
            this.fStringPool.toString(element.rawname), this.fStringPool.toString(attribute.rawname), toHexString(invChar));
        }
      }
      this.fAttValueOffset = this.reader().currentOffset();
      if (setMark) {
        this.fAttValueMark = this.fAttValueOffset;
        setMark = false;
      }
    }
    this.restoreScannerState(previousState);
    let dataLength = this.fLiteralData.length() - dataOffset;
    if (dataLength === 0) {
      return this.reader().addString(this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
    }
    if (this.fAttValueOffset - this.fAttValueMark > 0) {
      this.reader().append(this.fLiteralData, this.fAttValueMark, this.fAttValueOffset - this.fAttValueMark);
      dataLength = this.fLiteralData.length() - dataOffset;
    }
    return this.fLiteralData.addString(dataOffset, dataLength);
  }

  // ---- error reporting (the overloads, by argument shape) ----

  reportFatalXMLError(majorCode: number, minorCode: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, null, EH.ERRORTYPE_FATAL_ERROR);
  }
  reportFatalXMLError_I(majorCode: number, minorCode: number, stringIndex1: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [this.fStringPool.toString(stringIndex1)], EH.ERRORTYPE_FATAL_ERROR);
  }
  reportFatalXMLError_S(majorCode: number, minorCode: number, string1: string | null): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [string1], EH.ERRORTYPE_FATAL_ERROR);
  }
  reportFatalXMLError_II(majorCode: number, minorCode: number, stringIndex1: number, stringIndex2: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [this.fStringPool.toString(stringIndex1), this.fStringPool.toString(stringIndex2)], EH.ERRORTYPE_FATAL_ERROR);
  }
  reportFatalXMLError_SSS(majorCode: number, minorCode: number, string1: string | null, string2: string | null, string3: string | null): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [string1, string2, string3], EH.ERRORTYPE_FATAL_ERROR);
  }
  abortMarkup(majorCode: number, minorCode: number): void {
    this.reportFatalXMLError(majorCode, minorCode);
    this.skipPastEndOfCurrentMarkup();
  }
  abortMarkup_I(majorCode: number, minorCode: number, stringIndex1: number): void {
    this.reportFatalXMLError_I(majorCode, minorCode, stringIndex1);
    this.skipPastEndOfCurrentMarkup();
  }
  abortMarkup_S(majorCode: number, minorCode: number, string1: string | null): void {
    this.reportFatalXMLError_S(majorCode, minorCode, string1);
    this.skipPastEndOfCurrentMarkup();
  }
  abortMarkup_II(majorCode: number, minorCode: number, stringIndex1: number, stringIndex2: number): void {
    this.reportFatalXMLError_II(majorCode, minorCode, stringIndex1, stringIndex2);
    this.skipPastEndOfCurrentMarkup();
  }
  skipPastEndOfCurrentMarkup(): void {
    this.reader().skipToChar(C_GT);
    if (this.reader().lookingAtChar(C_GT, true)) this.fScannerMarkupDepth--;
  }

  setScannerState(state: number): number {
    const oldState = this.fScannerState;
    this.fScannerState = state;
    return oldState;
  }
  restoreScannerState(state: number): void {
    if (!this.atEndOfInput()) this.fScannerState = state;
  }

  getCurrentElementType(): number {
    return this.fCurrentElementType;
  }

  scanXMLDeclOrTextDecl(scanningTextDecl: boolean): void {
    let version = -1;
    let encoding = -1;
    let standalone = -1;
    const XMLDECL_START = 0;
    const XMLDECL_VERSION = 1;
    const XMLDECL_ENCODING = 2;
    const XMLDECL_STANDALONE = 3;
    const XMLDECL_FINISHED = 4;
    let state = XMLDECL_START;
    do {
      this.reader().skipPastSpaces();
      const offset = this.reader().currentOffset();
      if (scanningTextDecl) {
        if (state === XMLDECL_START && this.reader().skippedString(version_string)) {
          state = XMLDECL_VERSION;
        } else if (this.reader().skippedString(encoding_string)) {
          state = XMLDECL_ENCODING;
        } else {
          this.abortMarkup(XM.MSG_ENCODINGDECL_REQUIRED, XM.P77_ENCODINGDECL_REQUIRED);
          return;
        }
      } else {
        if (state === XMLDECL_START) {
          if (!this.reader().skippedString(version_string)) {
            this.abortMarkup(XM.MSG_VERSIONINFO_REQUIRED, XM.P23_VERSIONINFO_REQUIRED);
            return;
          }
          state = XMLDECL_VERSION;
        } else {
          if (state === XMLDECL_VERSION) {
            if (this.reader().skippedString(encoding_string)) state = XMLDECL_ENCODING;
            else state = XMLDECL_STANDALONE;
          } else {
            state = XMLDECL_STANDALONE;
          }
          if (state === XMLDECL_STANDALONE && !this.reader().skippedString(standalone_string)) break;
        }
      }
      const length = this.reader().currentOffset() - offset;
      this.reader().skipPastSpaces();
      if (!this.reader().lookingAtChar(C_EQ, true)) {
        const majorCode = scanningTextDecl ? XM.MSG_EQ_REQUIRED_IN_TEXTDECL : XM.MSG_EQ_REQUIRED_IN_XMLDECL;
        const minorCode = state === XMLDECL_VERSION ? XM.P24_EQ_REQUIRED : state === XMLDECL_ENCODING ? XM.P80_EQ_REQUIRED : XM.P32_EQ_REQUIRED;
        this.abortMarkup_I(majorCode, minorCode, this.reader().addString(offset, length));
        return;
      }
      this.reader().skipPastSpaces();
      const result = this.reader().scanStringLiteral();
      switch (result) {
        case EH.STRINGLIT_RESULT_QUOTE_REQUIRED: {
          const majorCode = scanningTextDecl ? XM.MSG_QUOTE_REQUIRED_IN_TEXTDECL : XM.MSG_QUOTE_REQUIRED_IN_XMLDECL;
          const minorCode = state === XMLDECL_VERSION ? XM.P24_QUOTE_REQUIRED : state === XMLDECL_ENCODING ? XM.P80_QUOTE_REQUIRED : XM.P32_QUOTE_REQUIRED;
          this.abortMarkup_I(majorCode, minorCode, this.reader().addString(offset, length));
          return;
        }
        case EH.STRINGLIT_RESULT_INVALID_CHAR: {
          const invChar = this.reader().scanInvalidChar();
          if (!this.atEndOfInput()) {
            if (invChar >= 0) {
              const majorCode = scanningTextDecl ? XM.MSG_INVALID_CHAR_IN_TEXTDECL : XM.MSG_INVALID_CHAR_IN_XMLDECL;
              const minorCode = state === XMLDECL_VERSION ? XM.P26_INVALID_CHARACTER : state === XMLDECL_ENCODING ? XM.P81_INVALID_CHARACTER : XM.P32_INVALID_CHARACTER;
              this.reportFatalXMLError_S(majorCode, minorCode, toHexString(invChar));
            }
            this.skipPastEndOfCurrentMarkup();
          }
          return;
        }
        default:
          break;
      }
      switch (state) {
        case XMLDECL_VERSION: {
          version = result;
          const versionString = nn(this.fStringPool.toString(version), "versionString");
          if ("1.0" !== versionString) {
            if (!validVersionNum(versionString)) {
              this.abortMarkup_S(XM.MSG_VERSIONINFO_INVALID, XM.P26_INVALID_VALUE, versionString);
              return;
            }
            this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_VERSION_NOT_SUPPORTED, XM.P26_NOT_SUPPORTED, [versionString], EH.ERRORTYPE_RECOVERABLE_ERROR);
          }
          if (!this.reader().lookingAtSpace(true)) {
            if (scanningTextDecl) {
              this.abortMarkup(XM.MSG_SPACE_REQUIRED_IN_TEXTDECL, XM.P80_WHITESPACE_REQUIRED);
              return;
            }
            state = XMLDECL_FINISHED;
          }
          break;
        }
        case XMLDECL_ENCODING: {
          encoding = result;
          const encodingString = nn(this.fStringPool.toString(encoding), "encodingString");
          if (!validEncName(encodingString)) {
            this.abortMarkup_S(XM.MSG_ENCODINGDECL_INVALID, XM.P81_INVALID_VALUE, encodingString);
            return;
          }
          if (!this.reader().lookingAtSpace(true)) {
            state = XMLDECL_FINISHED;
          } else if (scanningTextDecl) {
            this.reader().skipPastSpaces();
            state = XMLDECL_FINISHED;
          }
          break;
        }
        case XMLDECL_STANDALONE: {
          standalone = result;
          const standaloneString = this.fStringPool.toString(standalone);
          const yes = "yes" === standaloneString;
          if (!yes && "no" !== standaloneString) {
            this.abortMarkup_S(XM.MSG_SDDECL_INVALID, XM.P32_INVALID_VALUE, standaloneString);
            return;
          }
          this.fStandalone = yes;
          this.reader().skipPastSpaces();
          state = XMLDECL_FINISHED;
          break;
        }
      }
    } while (state !== XMLDECL_FINISHED);
    if (!this.reader().lookingAtChar(C_QUEST, true) || !this.reader().lookingAtChar(C_GT, true)) {
      let majorCode: number, minorCode: number;
      if (scanningTextDecl) {
        majorCode = XM.MSG_TEXTDECL_UNTERMINATED;
        minorCode = XM.P77_UNTERMINATED;
      } else {
        majorCode = XM.MSG_XMLDECL_UNTERMINATED;
        minorCode = XM.P23_UNTERMINATED;
      }
      this.abortMarkup(majorCode, minorCode);
      return;
    }
    this.fScannerMarkupDepth--;
    if (scanningTextDecl) {
      this.events().callTextDecl(version, encoding);
    } else {
      this.events().callXMLDecl(version, encoding, standalone);
      if (this.fStandalone) {
        this.events().callStandaloneIsYes();
      }
    }
  }

  scanElement(element: QName): boolean {
    let greater = false;
    let slash = false;
    if ((greater = this.reader().lookingAtChar(C_GT, true))) {
      // no attributes
    } else if (this.reader().lookingAtSpace(true)) {
      const previousState = this.setScannerState(SCANNER_STATE_ATTRIBUTE_LIST);
      while (true) {
        this.reader().skipPastSpaces();
        if ((greater = this.reader().lookingAtChar(C_GT, true)) || (slash = this.reader().lookingAtChar(C_SLASH, true))) break;
        this.setScannerState(SCANNER_STATE_ATTRIBUTE_NAME);
        this.scanAttributeName(this.reader(), element, this.fAttributeQName);
        if (this.fAttributeQName.rawname === -1) {
          break;
        }
        this.reader().skipPastSpaces();
        if (!this.reader().lookingAtChar(C_EQ, true)) {
          if (!this.atEndOfInput()) {
            this.abortMarkup_II(XM.MSG_EQ_REQUIRED_IN_ATTRIBUTE, XM.P41_EQ_REQUIRED, element.rawname, this.fAttributeQName.rawname);
            this.restoreScannerState(previousState);
          }
          return false;
        }
        this.reader().skipPastSpaces();
        const result = this.scanAttValue(element, this.fAttributeQName, false);
        if (result === RESULT_FAILURE) {
          if (!this.atEndOfInput()) {
            this.skipPastEndOfCurrentMarkup();
            this.restoreScannerState(previousState);
          }
          return false;
        } else if (result === RESULT_DUPLICATE_ATTR) {
          this.reportFatalXMLError_II(XM.MSG_ATTRIBUTE_NOT_UNIQUE, XM.WFC_UNIQUE_ATT_SPEC, element.rawname, this.fAttributeQName.rawname);
        }
        if (this.events().attribute(element, this.fAttributeQName, result)) {
          this.reportFatalXMLError_II(XM.MSG_ATTRIBUTE_NOT_UNIQUE, XM.WFC_UNIQUE_ATT_SPEC, element.rawname, this.fAttributeQName.rawname);
        }
        this.restoreScannerState(SCANNER_STATE_ATTRIBUTE_LIST);
        if (!this.reader().lookingAtSpace(true)) {
          if (!(greater = this.reader().lookingAtChar(C_GT, true))) slash = this.reader().lookingAtChar(C_SLASH, true);
          break;
        }
      }
      this.restoreScannerState(previousState);
    } else {
      slash = this.reader().lookingAtChar(C_SLASH, true);
    }
    if (!greater && (!slash || !this.reader().lookingAtChar(C_GT, true))) {
      if (!this.atEndOfInput()) {
        this.abortMarkup_I(XM.MSG_ELEMENT_UNTERMINATED, XM.P40_UNTERMINATED, element.rawname);
      }
      return false;
    }
    this.events().callStartElement(element);
    this.fScannerMarkupDepth--;
    if (slash) {
      this.events().callEndElement(this.fReaderId);
      return false;
    } else {
      return true;
    }
  }

  scanCharRef(): number {
    const valueOffset = this.reader().currentOffset();
    const hex = this.reader().lookingAtChar(C_X, true);
    let num = this.reader().scanCharRef(hex);
    if (num < 0) {
      switch (num) {
        case EH.CHARREF_RESULT_SEMICOLON_REQUIRED:
          this.reportFatalXMLError(XM.MSG_SEMICOLON_REQUIRED_IN_CHARREF, XM.P66_SEMICOLON_REQUIRED);
          return -1;
        case EH.CHARREF_RESULT_INVALID_CHAR: {
          const majorCode = hex ? XM.MSG_HEXDIGIT_REQUIRED_IN_CHARREF : XM.MSG_DIGIT_REQUIRED_IN_CHARREF;
          const minorCode = hex ? XM.P66_HEXDIGIT_REQUIRED : XM.P66_DIGIT_REQUIRED;
          this.reportFatalXMLError(majorCode, minorCode);
          return -1;
        }
        case EH.CHARREF_RESULT_OUT_OF_RANGE:
          num = 0x110000;
          break;
      }
    }
    if (num < 0x20) {
      if (num === 0x09 || num === 0x0a || num === 0x0d) {
        return num;
      }
    } else if (num <= 0xd7ff || (num >= 0xe000 && (num <= 0xfffd || (num >= 0x10000 && num <= 0x10ffff)))) {
      return num;
    }
    const valueLength = this.reader().currentOffset() - valueOffset;
    this.reportFatalXMLError_I(XM.MSG_INVALID_CHARREF, XM.WFC_LEGAL_CHARACTER, this.reader().addString(valueOffset, valueLength));
    return -1;
  }

  scanComment(): void {
    const commentOffset = this.reader().currentOffset();
    let sawDashDash = false;
    const previousState = this.setScannerState(SCANNER_STATE_COMMENT);
    while (this.fScannerState === SCANNER_STATE_COMMENT) {
      if (this.reader().lookingAtChar(C_DASH, false)) {
        let nextEndOffset = this.reader().currentOffset();
        let endOffset = 0;
        this.reader().lookingAtChar(C_DASH, true);
        let offset = this.reader().currentOffset();
        let count = 1;
        while (this.reader().lookingAtChar(C_DASH, true)) {
          count++;
          endOffset = nextEndOffset;
          nextEndOffset = offset;
          offset = this.reader().currentOffset();
        }
        if (count > 1) {
          if (this.reader().lookingAtChar(C_GT, true)) {
            if (!sawDashDash && count > 2) {
              this.reportFatalXMLError(XM.MSG_DASH_DASH_IN_COMMENT, XM.P15_DASH_DASH);
              sawDashDash = true;
            }
            this.fScannerMarkupDepth--;
            this.events().callComment(this.reader().addString(commentOffset, endOffset - commentOffset));
            this.restoreScannerState(previousState);
            return;
          } else if (!sawDashDash) {
            this.reportFatalXMLError(XM.MSG_DASH_DASH_IN_COMMENT, XM.P15_DASH_DASH);
            sawDashDash = true;
          }
        }
      } else {
        if (!this.reader().lookingAtValidChar(true)) {
          const invChar = this.reader().scanInvalidChar();
          if (!this.atEndOfInput()) {
            if (invChar >= 0) {
              this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_COMMENT, XM.P15_INVALID_CHARACTER, toHexString(invChar));
            }
          }
        }
      }
    }
    this.restoreScannerState(previousState);
  }

  scanPI(piTarget: number): void {
    const piTargetString = nn(this.fStringPool.toString(piTarget), "scanPI: piTargetString");
    if (piTargetString.length === 3 &&
        (piTargetString.charAt(0) === "X" || piTargetString.charAt(0) === "x") &&
        (piTargetString.charAt(1) === "M" || piTargetString.charAt(1) === "m") &&
        (piTargetString.charAt(2) === "L" || piTargetString.charAt(2) === "l")) {
      this.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
      return;
    }
    const prevState = this.setScannerState(SCANNER_STATE_PI);
    let piDataOffset = -1;
    let piDataLength = -1;
    if (!this.reader().lookingAtSpace(true)) {
      if (!this.reader().lookingAtChar(C_QUEST, true) || !this.reader().lookingAtChar(C_GT, true)) {
        if (!this.atEndOfInput()) {
          this.abortMarkup(XM.MSG_SPACE_REQUIRED_IN_PI, XM.P16_WHITESPACE_REQUIRED);
          this.restoreScannerState(prevState);
        }
        return;
      }
      piDataLength = 0;
    } else {
      this.reader().skipPastSpaces();
      piDataOffset = this.reader().currentOffset();
      while (this.fScannerState === SCANNER_STATE_PI) {
        while (this.reader().lookingAtChar(C_QUEST, false)) {
          const offset = this.reader().currentOffset();
          this.reader().lookingAtChar(C_QUEST, true);
          if (this.reader().lookingAtChar(C_GT, true)) {
            piDataLength = offset - piDataOffset;
            break;
          }
        }
        if (piDataLength >= 0) break;
        if (!this.reader().lookingAtValidChar(true)) {
          const invChar = this.reader().scanInvalidChar();
          if (!this.atEndOfInput()) {
            if (invChar >= 0) {
              this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_PI, XM.P16_INVALID_CHARACTER, toHexString(invChar));
            }
            this.skipPastEndOfCurrentMarkup();
            this.restoreScannerState(prevState);
          }
          return;
        }
      }
    }
    this.fScannerMarkupDepth--;
    this.restoreScannerState(prevState);
    const piData = piDataLength === 0 ? EMPTY_STRING : this.reader().addString(piDataOffset, piDataLength);
    this.events().callProcessingInstruction(piTarget, piData);
  }

  private scanElementType(entityReader: EntityReader, fastchar: number, element: QName): void {
    if (!this.fNamespacesEnabled) {
      element.clear();
      element.localpart = entityReader.scanName(fastchar);
      element.rawname = element.localpart;
    } else {
      entityReader.scanQName(fastchar, element);
      if (entityReader.lookingAtChar(C_COLON, false)) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_TWO_COLONS_IN_QNAME, XM.P5_INVALID_CHARACTER, null, EH.ERRORTYPE_FATAL_ERROR);
        entityReader.skipPastNmtoken(C_SPACE);
      }
    }
    this.events().element(element);
  }

  scanElementTypeFor(element: QName): void {
    this.scanElementType(this.reader(), C_GT, element);
  }

  scanExpectedElementType(entityReader: EntityReader, fastchar: number, elementType: number): boolean {
    if (this.fCurrentElementCharArrayRange === null) {
      // StringPool.createCharArrayRange()
      this.fCurrentElementCharArrayRange = { chars: newCharArray(0), offset: 0, length: 0 };
    }
    this.fStringPool.getCharArrayRange(elementType, this.fCurrentElementCharArrayRange);
    return entityReader.scanExpectedName(fastchar, this.fCurrentElementCharArrayRange);
  }

  private scanAttributeName(entityReader: EntityReader, _element: QName, attribute: QName): void {
    if (!this.fNamespacesEnabled) {
      attribute.clear();
      attribute.localpart = entityReader.scanName(C_EQ);
      attribute.rawname = attribute.localpart;
    } else {
      entityReader.scanQName(C_EQ, attribute);
      if (entityReader.lookingAtChar(C_COLON, false)) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_TWO_COLONS_IN_QNAME, XM.P5_INVALID_CHARACTER, null, EH.ERRORTYPE_FATAL_ERROR);
        entityReader.skipPastNmtoken(C_SPACE);
      }
    }
  }

  scanDoctypeDecl(_standalone: boolean): void {
    this.fScanningDTD = true;
    this.fSeenDoctypeDecl = true;
    if (this.fDTDScanner === null) {
      this.fDTDScanner = new XMLDTDScanner(this.fStringPool, this.fErrorReporter, this.fEntityHandler, new ChunkyCharArray(this.fStringPool));
      this.fDTDScanner.setValidationEnabled(this.fValidationEnabled);
      this.fDTDScanner.setNamespacesEnabled(this.fNamespacesEnabled);
      this.fDTDScanner.setLoadExternalDTD(this.fLoadExternalDTD);
    } else {
      this.fDTDScanner.reset(this.fStringPool, new ChunkyCharArray(this.fStringPool));
    }
    this.fDTDScanner.setDTDHandler(this.fDTDHandler);
    this.fDTDScanner.setGrammarResolver(this.fGrammarResolver);
    if (this.fDTDScanner.scanDoctypeDecl()) {
      if (this.fDTDScanner.getReadingExternalEntity()) {
        this.fDTDScanner.scanDecls(true);
      }
    }
    if (this.fValidationEnabled) {
      throwJava("RuntimeException", "checkRequiredNotations: validation is off in ADLDOMParser");
    }
    this.fScanningDTD = false;
  }
}

/** the pushes onto the element-type stack that the Content dispatcher repeats after each start tag */
function pushElementType(d: ContentDispatcher, s: XMLDocumentScanner): void {
  if (d.fElementDepth === d.fElementTypeStack.length) {
    d.fElementTypeStack = d.fElementTypeStack.concat(new Array<number>(d.fElementDepth).fill(0));
  }
  s.fCurrentElementType = s.fElementQName.rawname;
  d.fElementTypeStack[d.fElementDepth] = s.fElementQName.rawname;
  d.fElementDepth++;
}

class XMLDeclDispatcher implements ScannerDispatcher {
  private s: XMLDocumentScanner;
  constructor(s: XMLDocumentScanner) {
    this.s = s;
  }
  dispatch(_keepgoing: boolean): boolean {
    const s = this.s;
    s.events().callStartDocument();
    if (s.reader().lookingAtChar(C_LT, true)) {
      s.fScannerMarkupDepth++;
      s.setScannerState(SCANNER_STATE_START_OF_MARKUP);
      if (s.reader().lookingAtChar(C_QUEST, true)) {
        const piTarget = s.reader().scanName(C_SPACE);
        if (piTarget === -1) {
          s.abortMarkup(XM.MSG_PITARGET_REQUIRED, XM.P16_PITARGET_REQUIRED);
        } else if ("xml" === s.fStringPool.toString(piTarget)) {
          if (s.reader().lookingAtSpace(true)) {
            s.scanXMLDeclOrTextDecl(false);
          } else {
            s.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
          }
        } else {
          s.scanPI(piTarget);
        }
        s.fDispatcher = new PrologDispatcher(s);
        s.restoreScannerState(SCANNER_STATE_PROLOG);
        return true;
      }
      if (s.reader().lookingAtChar(C_BANG, true)) {
        if (s.reader().lookingAtChar(C_DASH, true)) {
          if (s.reader().lookingAtChar(C_DASH, true)) {
            s.scanComment();
          } else {
            s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
          }
        } else {
          if (s.reader().skippedString(doctype_string)) {
            s.setScannerState(SCANNER_STATE_DOCTYPE);
            s.fSeenDoctypeDecl = true;
            s.scanDoctypeDecl(s.fStandalone);
            s.fScannerMarkupDepth--;
            s.fDispatcher = new PrologDispatcher(s);
            s.restoreScannerState(SCANNER_STATE_PROLOG);
            return true;
          } else {
            s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
          }
        }
      } else {
        s.fDispatcher = new ContentDispatcher(s);
        s.restoreScannerState(SCANNER_STATE_ROOT_ELEMENT);
        return true;
      }
    } else {
      if (s.reader().lookingAtSpace(true)) {
        s.reader().skipPastSpaces();
      } else if (!s.reader().lookingAtValidChar(false)) {
        const invChar = s.reader().scanInvalidChar();
        if (!s.atEndOfInput()) {
          if (invChar >= 0) {
            const arg = toHexString(invChar);
            s.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_PROLOG, XM.P22_INVALID_CHARACTER, arg);
          }
        } else {
          s.fDispatcher = new EndOfInputDispatcher(s);
          s.setScannerState(SCANNER_STATE_END_OF_INPUT);
          return true;
        }
      } else {
        s.reportFatalXMLError(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
        s.reader().lookingAtValidChar(true);
      }
    }
    s.fDispatcher = new PrologDispatcher(s);
    s.restoreScannerState(SCANNER_STATE_PROLOG);
    return true;
  }
  endOfInput(_entityName: number, moreToFollow: boolean): void {
    const s = this.s;
    switch (s.fScannerState) {
      case SCANNER_STATE_XML_DECL:
      case SCANNER_STATE_START_OF_MARKUP:
      case SCANNER_STATE_DOCTYPE:
        break;
      case SCANNER_STATE_COMMENT:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_COMMENT_UNTERMINATED, XM.P15_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_COMMENT_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      case SCANNER_STATE_PI:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_PI_UNTERMINATED, XM.P16_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_PI_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      default:
        throwJava("RuntimeException", "FWK001 1] ScannerState=" + s.fScannerState + "\n" + "1\t" + s.fScannerState);
    }
    if (!moreToFollow) {
      s.reportFatalXMLError(XM.MSG_ROOT_ELEMENT_REQUIRED, XM.P1_ELEMENT_REQUIRED);
      s.fDispatcher = new EndOfInputDispatcher(s);
      s.setScannerState(SCANNER_STATE_END_OF_INPUT);
    }
  }
}

class PrologDispatcher implements ScannerDispatcher {
  private s: XMLDocumentScanner;
  constructor(s: XMLDocumentScanner) {
    this.s = s;
  }
  dispatch(keepgoing: boolean): boolean {
    const s = this.s;
    do {
      if (s.reader().lookingAtChar(C_LT, true)) {
        s.fScannerMarkupDepth++;
        s.setScannerState(SCANNER_STATE_START_OF_MARKUP);
        if (s.reader().lookingAtChar(C_QUEST, true)) {
          const piTarget = s.reader().scanName(C_SPACE);
          if (piTarget === -1) {
            s.abortMarkup(XM.MSG_PITARGET_REQUIRED, XM.P16_PITARGET_REQUIRED);
          } else if ("xml" === s.fStringPool.toString(piTarget)) {
            if (s.reader().lookingAtSpace(true)) {
              s.abortMarkup(XM.MSG_XMLDECL_MUST_BE_FIRST, XM.P22_XMLDECL_MUST_BE_FIRST);
            } else {
              s.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
            }
          } else {
            s.scanPI(piTarget);
          }
        } else if (s.reader().lookingAtChar(C_BANG, true)) {
          if (s.reader().lookingAtChar(C_DASH, true)) {
            if (s.reader().lookingAtChar(C_DASH, true)) {
              s.scanComment();
            } else {
              s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
            }
          } else {
            if (!s.fSeenDoctypeDecl && s.reader().skippedString(doctype_string)) {
              s.setScannerState(SCANNER_STATE_DOCTYPE);
              s.fSeenDoctypeDecl = true;
              s.scanDoctypeDecl(s.fStandalone);
              s.fScannerMarkupDepth--;
            } else {
              s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
            }
          }
        } else {
          s.fDispatcher = new ContentDispatcher(s);
          s.restoreScannerState(SCANNER_STATE_ROOT_ELEMENT);
          return true;
        }
        s.restoreScannerState(SCANNER_STATE_PROLOG);
      } else if (s.reader().lookingAtSpace(true)) {
        s.reader().skipPastSpaces();
      } else if (!s.reader().lookingAtValidChar(false)) {
        const invChar = s.reader().scanInvalidChar();
        if (!s.atEndOfInput()) {
          if (invChar >= 0) {
            const arg = toHexString(invChar);
            s.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_PROLOG, XM.P22_INVALID_CHARACTER, arg);
          }
        }
      } else {
        s.reportFatalXMLError(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
        s.reader().lookingAtValidChar(true);
      }
    } while (!s.atEndOfInput() && keepgoing);
    return true;
  }
  endOfInput(_entityName: number, moreToFollow: boolean): void {
    const s = this.s;
    switch (s.fScannerState) {
      case SCANNER_STATE_PROLOG:
      case SCANNER_STATE_START_OF_MARKUP:
      case SCANNER_STATE_DOCTYPE:
        break;
      case SCANNER_STATE_COMMENT:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_COMMENT_UNTERMINATED, XM.P15_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_COMMENT_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      case SCANNER_STATE_PI:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_PI_UNTERMINATED, XM.P16_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_PI_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      default:
        throwJava("RuntimeException", "FWK001 2] ScannerState=" + s.fScannerState + "\n" + "2\t" + s.fScannerState);
    }
    if (!moreToFollow) {
      s.reportFatalXMLError(XM.MSG_ROOT_ELEMENT_REQUIRED, XM.P1_ELEMENT_REQUIRED);
      s.fDispatcher = new EndOfInputDispatcher(s);
      s.setScannerState(SCANNER_STATE_END_OF_INPUT);
    }
  }
}

class ContentDispatcher implements ScannerDispatcher {
  private s: XMLDocumentScanner;
  fContentReader = -1;
  fElementDepth = 0;
  fElementTypeStack: number[] = new Array<number>(8).fill(0);

  constructor(s: XMLDocumentScanner) {
    this.s = s;
  }

  /** the end-tag bookkeeping; true when the root element just ended */
  private popAfterEndTag(): boolean {
    const s = this.s;
    if (this.fElementDepth-- === 0) {
      throwJava("RuntimeException", "FWK002 popElementType: fElementDepth-- == 0.");
    }
    if (this.fElementDepth === 0) {
      s.fCurrentElementType = -1;
      return true;
    }
    s.fCurrentElementType = this.fElementTypeStack[this.fElementDepth - 1]!;
    return false;
  }

  dispatch(keepgoing: boolean): boolean {
    const s = this.s;
    do {
      switch (s.fScannerState) {
        case SCANNER_STATE_ROOT_ELEMENT: {
          s.scanElementTypeFor(s.fElementQName);
          if (s.fElementQName.rawname !== -1) {
            this.fContentReader = s.fReaderId;
            s.fSeenRootElement = true;
            if (s.reader().lookingAtChar(C_GT, true)) {
              s.events().callStartElement(s.fElementQName);
              s.fScannerMarkupDepth--;
              pushElementType(this, s);
              s.restoreScannerState(SCANNER_STATE_CONTENT);
            } else if (s.scanElement(s.fElementQName)) {
              pushElementType(this, s);
              s.restoreScannerState(SCANNER_STATE_CONTENT);
            } else {
              s.fDispatcher = new TrailingMiscDispatcher(s);
              s.restoreScannerState(SCANNER_STATE_TRAILING_MISC);
              return true;
            }
          } else {
            s.reportFatalXMLError(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_PROLOG, XM.P22_NOT_RECOGNIZED);
            s.fDispatcher = new PrologDispatcher(s);
            s.restoreScannerState(SCANNER_STATE_PROLOG);
            return true;
          }
          break;
        }
        case SCANNER_STATE_START_OF_MARKUP:
          if (s.reader().lookingAtChar(C_QUEST, true)) {
            const piTarget = s.reader().scanName(C_SPACE);
            if (piTarget === -1) {
              s.abortMarkup(XM.MSG_PITARGET_REQUIRED, XM.P16_PITARGET_REQUIRED);
            } else if ("xml" === s.fStringPool.toString(piTarget)) {
              if (s.reader().lookingAtSpace(true)) {
                if (s.fParseTextDecl) {
                  s.scanXMLDeclOrTextDecl(true);
                  s.fParseTextDecl = false;
                } else {
                  s.abortMarkup(XM.MSG_TEXTDECL_MUST_BE_FIRST, XM.P30_TEXTDECL_MUST_BE_FIRST);
                }
              } else {
                s.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
              }
            } else {
              s.scanPI(piTarget);
            }
            s.restoreScannerState(SCANNER_STATE_CONTENT);
          } else if (s.reader().lookingAtChar(C_BANG, true)) {
            if (s.reader().lookingAtChar(C_DASH, true)) {
              if (s.reader().lookingAtChar(C_DASH, true)) {
                s.scanComment();
              } else {
                s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_CONTENT, XM.P43_NOT_RECOGNIZED);
              }
            } else {
              if (s.reader().skippedString(cdata_string)) {
                s.reader().setInCDSect(true);
                s.events().callStartCDATA();
              } else {
                s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_CONTENT, XM.P43_NOT_RECOGNIZED);
              }
            }
          } else {
            if (s.reader().lookingAtChar(C_SLASH, true)) {
              if (!s.scanExpectedElementType(s.reader(), C_GT, s.fCurrentElementType)) {
                s.abortMarkup_I(XM.MSG_ETAG_REQUIRED, XM.P39_UNTERMINATED, s.fCurrentElementType);
              } else {
                if (!s.reader().lookingAtChar(C_GT, true)) {
                  s.reader().skipPastSpaces();
                  if (!s.reader().lookingAtChar(C_GT, true)) {
                    s.reportFatalXMLError_I(XM.MSG_ETAG_UNTERMINATED, XM.P42_UNTERMINATED, s.fCurrentElementType);
                  }
                }
                s.fScannerMarkupDepth--;
                s.events().callEndElement(s.fReaderId);
                if (this.popAfterEndTag()) {
                  s.fDispatcher = new TrailingMiscDispatcher(s);
                  s.restoreScannerState(SCANNER_STATE_TRAILING_MISC);
                  return true;
                }
              }
            } else {
              s.scanElementTypeFor(s.fElementQName);
              if (s.fElementQName.rawname !== -1) {
                if (s.reader().lookingAtChar(C_GT, true)) {
                  s.events().callStartElement(s.fElementQName);
                  s.fScannerMarkupDepth--;
                  pushElementType(this, s);
                } else {
                  if (s.scanElement(s.fElementQName)) {
                    pushElementType(this, s);
                  }
                }
              } else {
                s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_CONTENT, XM.P43_NOT_RECOGNIZED);
              }
            }
          }
          s.restoreScannerState(SCANNER_STATE_CONTENT);
          break;
        case SCANNER_STATE_CONTENT:
          if (s.fParseTextDecl && s.reader().lookingAtChar(C_LT, true)) {
            s.fScannerMarkupDepth++;
            s.setScannerState(SCANNER_STATE_START_OF_MARKUP);
            continue;
          }
          s.fCurrentElementQName.setValues(-1, -1, s.fCurrentElementType);
          switch (s.reader().scanContent(s.fCurrentElementQName)) {
            case EH.CONTENT_RESULT_START_OF_PI: {
              s.fScannerMarkupDepth++;
              const piTarget = s.reader().scanName(C_SPACE);
              if (piTarget === -1) {
                s.abortMarkup(XM.MSG_PITARGET_REQUIRED, XM.P16_PITARGET_REQUIRED);
              } else if ("xml" === s.fStringPool.toString(piTarget)) {
                if (s.reader().lookingAtSpace(true)) {
                  if (s.fReaderId === this.fContentReader) {
                    s.abortMarkup(XM.MSG_XMLDECL_MUST_BE_FIRST, XM.P22_XMLDECL_MUST_BE_FIRST);
                  } else {
                    s.abortMarkup(XM.MSG_TEXTDECL_MUST_BE_FIRST, XM.P30_TEXTDECL_MUST_BE_FIRST);
                  }
                } else {
                  s.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
                }
              } else {
                s.scanPI(piTarget);
              }
              break;
            }
            case EH.CONTENT_RESULT_START_OF_COMMENT:
              s.fScannerMarkupDepth++;
              s.fParseTextDecl = false;
              s.scanComment();
              break;
            case EH.CONTENT_RESULT_START_OF_CDSECT:
              s.fScannerMarkupDepth++;
              s.fParseTextDecl = false;
              s.reader().setInCDSect(true);
              s.events().callStartCDATA();
              break;
            case EH.CONTENT_RESULT_START_OF_ETAG:
              s.fScannerMarkupDepth++;
              s.fParseTextDecl = false;
              if (!s.scanExpectedElementType(s.reader(), C_GT, s.fCurrentElementType)) {
                s.abortMarkup_I(XM.MSG_ETAG_REQUIRED, XM.P39_UNTERMINATED, s.fCurrentElementType);
              } else {
                if (!s.reader().lookingAtChar(C_GT, true)) {
                  s.reader().skipPastSpaces();
                  if (!s.reader().lookingAtChar(C_GT, true)) {
                    s.reportFatalXMLError_I(XM.MSG_ETAG_UNTERMINATED, XM.P42_UNTERMINATED, s.fCurrentElementType);
                  }
                }
                s.fScannerMarkupDepth--;
                s.events().callEndElement(s.fReaderId);
                if (this.popAfterEndTag()) {
                  s.fDispatcher = new TrailingMiscDispatcher(s);
                  s.restoreScannerState(SCANNER_STATE_TRAILING_MISC);
                  return true;
                }
              }
              s.restoreScannerState(SCANNER_STATE_CONTENT);
              break;
            case EH.CONTENT_RESULT_START_OF_ELEMENT: {
              s.fScannerMarkupDepth++;
              s.fParseTextDecl = false;
              s.scanElementTypeFor(s.fElementQName);
              if (s.fElementQName.rawname !== -1) {
                if (s.reader().lookingAtChar(C_GT, true)) {
                  s.events().callStartElement(s.fElementQName);
                  s.fScannerMarkupDepth--;
                  pushElementType(this, s);
                } else {
                  if (s.scanElement(s.fElementQName)) {
                    pushElementType(this, s);
                  }
                }
              } else {
                s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_CONTENT, XM.P43_NOT_RECOGNIZED);
              }
              if (!s.atEndOfInput()) s.fScannerState = SCANNER_STATE_CONTENT;
              break;
            }
            case EH.CONTENT_RESULT_MATCHING_ETAG: {
              s.fParseTextDecl = false;
              s.events().callEndElement(s.fReaderId);
              if (this.fElementDepth-- === 0) {
                throwJava("RuntimeException", "FWK002 popElementType: fElementDepth-- == 0.");
              }
              if (this.fElementDepth === 0) {
                s.fCurrentElementType = -1;
                if (!s.atEndOfInput()) {
                  s.fDispatcher = new TrailingMiscDispatcher(s);
                  s.fScannerState = SCANNER_STATE_TRAILING_MISC;
                }
                return true;
              } else {
                s.fCurrentElementType = this.fElementTypeStack[this.fElementDepth - 1]!;
              }
              if (!s.atEndOfInput()) s.fScannerState = SCANNER_STATE_CONTENT;
              break;
            }
            case EH.CONTENT_RESULT_START_OF_CHARREF: {
              s.fParseTextDecl = false;
              s.setScannerState(SCANNER_STATE_REFERENCE);
              const num = s.scanCharRef();
              if (num !== -1) s.events().callCharacters(num);
              s.restoreScannerState(SCANNER_STATE_CONTENT);
              break;
            }
            case EH.CONTENT_RESULT_REFERENCE_END_OF_INPUT:
            // fall through
            case EH.CONTENT_RESULT_START_OF_ENTITYREF: {
              s.fParseTextDecl = false;
              s.setScannerState(SCANNER_STATE_REFERENCE);
              const nameOffset = s.reader().currentOffset();
              s.reader().skipPastName(C_SEMI);
              const nameLength = s.reader().currentOffset() - nameOffset;
              if (nameLength === 0) {
                s.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_REFERENCE, XM.P68_NAME_REQUIRED);
                s.restoreScannerState(SCANNER_STATE_CONTENT);
              } else if (!s.reader().lookingAtChar(C_SEMI, true)) {
                s.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_REFERENCE, XM.P68_SEMICOLON_REQUIRED, s.reader().addString(nameOffset, nameLength));
                s.restoreScannerState(SCANNER_STATE_CONTENT);
              } else {
                s.restoreScannerState(SCANNER_STATE_CONTENT);
                const entityName = s.reader().addSymbol(nameOffset, nameLength);
                s.fParseTextDecl = s.fEntityHandler.startReadingFromEntity(entityName, this.fElementDepth, EH.ENTITYREF_IN_CONTENT);
              }
              break;
            }
            case EH.CONTENT_RESULT_END_OF_CDSECT:
              s.fParseTextDecl = false;
              if (s.reader().getInCDSect()) {
                s.reader().setInCDSect(false);
                s.events().callEndCDATA();
                s.fScannerMarkupDepth--;
              } else {
                s.reportFatalXMLError(XM.MSG_CDEND_IN_CONTENT, XM.P14_INVALID);
              }
              s.restoreScannerState(SCANNER_STATE_CONTENT);
              break;
            case EH.CONTENT_RESULT_INVALID_CHAR:
              s.fParseTextDecl = false;
              if (!s.atEndOfInput()) {
                if (!s.reader().lookingAtValidChar(false)) {
                  const invChar = s.reader().scanInvalidChar();
                  if (!s.atEndOfInput()) {
                    if (invChar >= 0) {
                      if (s.reader().getInCDSect()) {
                        s.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_CDSECT, XM.P20_INVALID_CHARACTER, toHexString(invChar));
                      } else {
                        s.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_CONTENT, XM.P43_INVALID_CHARACTER, toHexString(invChar));
                      }
                    }
                  }
                }
                s.restoreScannerState(SCANNER_STATE_CONTENT);
              }
              break;
            case EH.CONTENT_RESULT_MARKUP_NOT_RECOGNIZED:
              s.fParseTextDecl = false;
              s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_CONTENT, XM.P43_NOT_RECOGNIZED);
              break;
            case EH.CONTENT_RESULT_MARKUP_END_OF_INPUT:
              s.fScannerMarkupDepth++;
              s.fParseTextDecl = false;
              s.fScannerState = SCANNER_STATE_START_OF_MARKUP;
              break;
            default:
              throwJava("RuntimeException", "FWK001 3] ScannerState=" + s.fScannerState + "\n" + "3\t" + s.fScannerState);
          }
          break;
        default:
          throwJava("RuntimeException", "FWK001 4] ScannerState=" + s.fScannerState + "\n" + "4\t" + s.fScannerState);
      }
    } while (!s.atEndOfInput() && keepgoing);
    return true;
  }

  endOfInput(_entityName: number, moreToFollow: boolean): void {
    const s = this.s;
    switch (s.fScannerState) {
      case SCANNER_STATE_ROOT_ELEMENT:
      case SCANNER_STATE_START_OF_MARKUP:
        break;
      case SCANNER_STATE_CONTENT:
        if (s.reader().getInCDSect()) {
          s.reportFatalXMLError(XM.MSG_CDSECT_UNTERMINATED, XM.P18_UNTERMINATED);
        }
        break;
      case SCANNER_STATE_ATTRIBUTE_LIST:
        // both branches are "REVISIT" comments in the Java: nothing is reported
        break;
      case SCANNER_STATE_ATTRIBUTE_NAME:
        // both branches are "REVISIT" comments in the Java: nothing is reported
        break;
      case SCANNER_STATE_ATTRIBUTE_VALUE:
        if (!moreToFollow) {
          s.reportFatalXMLError_II(XM.MSG_ATTRIBUTE_VALUE_UNTERMINATED, XM.P10_UNTERMINATED, s.fAttValueElementType, s.fAttValueAttrName);
        } else if (s.fReaderId === s.fAttValueReader) {
          // just reset the current reader
        } else {
          s.reader().append(s.fLiteralData, s.fAttValueMark, s.fAttValueOffset - s.fAttValueMark);
        }
        break;
      case SCANNER_STATE_COMMENT:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_COMMENT_UNTERMINATED, XM.P15_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_COMMENT_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      case SCANNER_STATE_PI:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_PI_UNTERMINATED, XM.P16_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_PI_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      case SCANNER_STATE_REFERENCE:
        if (!moreToFollow) s.reportFatalXMLError(XM.MSG_REFERENCE_UNTERMINATED, XM.P67_UNTERMINATED);
        else s.reportFatalXMLError(XM.MSG_REFERENCE_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        break;
      default:
        throwJava("RuntimeException", "FWK001 5] ScannerState=" + s.fScannerState + "\n" + "5\t" + s.fScannerState);
    }
    if (!moreToFollow) {
      if (this.fElementDepth > 0) {
        s.reportFatalXMLError_I(XM.MSG_ETAG_REQUIRED, XM.P39_UNTERMINATED, s.fCurrentElementType);
      } else {
        // reportFatalXMLError(int, int, String) with a null String: args = { null }
        s.reportFatalXMLError_S(XM.MSG_ROOT_ELEMENT_REQUIRED, XM.P1_ELEMENT_REQUIRED, null);
      }
      s.fDispatcher = new EndOfInputDispatcher(s);
      s.setScannerState(SCANNER_STATE_END_OF_INPUT);
    }
  }
}

class TrailingMiscDispatcher implements ScannerDispatcher {
  private s: XMLDocumentScanner;
  constructor(s: XMLDocumentScanner) {
    this.s = s;
  }
  dispatch(keepgoing: boolean): boolean {
    const s = this.s;
    do {
      if (s.reader().lookingAtChar(C_LT, true)) {
        s.fScannerMarkupDepth++;
        s.setScannerState(SCANNER_STATE_START_OF_MARKUP);
        if (s.reader().lookingAtChar(C_QUEST, true)) {
          const piTarget = s.reader().scanName(C_SPACE);
          if (piTarget === -1) {
            s.abortMarkup(XM.MSG_PITARGET_REQUIRED, XM.P16_PITARGET_REQUIRED);
          } else if ("xml" === s.fStringPool.toString(piTarget)) {
            if (s.reader().lookingAtSpace(true)) {
              s.abortMarkup(XM.MSG_XMLDECL_MUST_BE_FIRST, XM.P22_XMLDECL_MUST_BE_FIRST);
            } else {
              s.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
            }
          } else {
            s.scanPI(piTarget);
          }
        } else if (s.reader().lookingAtChar(C_BANG, true)) {
          if (s.reader().lookingAtChar(C_DASH, true) && s.reader().lookingAtChar(C_DASH, true)) {
            s.scanComment();
          } else {
            s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_MISC, XM.P27_NOT_RECOGNIZED);
          }
        } else {
          s.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_MISC, XM.P27_NOT_RECOGNIZED);
        }
        s.restoreScannerState(SCANNER_STATE_TRAILING_MISC);
      } else if (s.reader().lookingAtSpace(true)) {
        s.reader().skipPastSpaces();
      } else if (!s.reader().lookingAtValidChar(false)) {
        const invChar = s.reader().scanInvalidChar();
        if (!s.atEndOfInput()) {
          if (invChar >= 0) {
            const arg = toHexString(invChar);
            s.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_MISC, XM.P27_INVALID_CHARACTER, arg);
          }
        }
      } else {
        s.reportFatalXMLError(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_MISC, XM.P27_NOT_RECOGNIZED);
        s.reader().lookingAtValidChar(true);
      }
    } while (!s.atEndOfInput() && keepgoing);
    return true;
  }
  endOfInput(_entityName: number, moreToFollow: boolean): void {
    const s = this.s;
    if (moreToFollow) throwJava("RuntimeException", "FWK003 TrailingMiscDispatcher.endOfInput moreToFollow");
    switch (s.fScannerState) {
      case SCANNER_STATE_TRAILING_MISC:
      case SCANNER_STATE_START_OF_MARKUP:
        break;
      case SCANNER_STATE_COMMENT:
        s.reportFatalXMLError(XM.MSG_COMMENT_UNTERMINATED, XM.P15_UNTERMINATED);
        break;
      case SCANNER_STATE_PI:
        s.reportFatalXMLError(XM.MSG_PI_UNTERMINATED, XM.P16_UNTERMINATED);
        break;
      default:
        throwJava("RuntimeException", "FWK001 6] ScannerState=" + s.fScannerState + "\n" + "6\t" + s.fScannerState);
    }
    s.fDispatcher = new EndOfInputDispatcher(s);
    s.setScannerState(SCANNER_STATE_END_OF_INPUT);
  }
}

class EndOfInputDispatcher implements ScannerDispatcher {
  private s: XMLDocumentScanner;
  constructor(s: XMLDocumentScanner) {
    this.s = s;
  }
  dispatch(_keepgoing: boolean): boolean {
    const s = this.s;
    if (s.fScannerState !== SCANNER_STATE_TERMINATED) s.events().callEndDocument();
    s.setScannerState(SCANNER_STATE_TERMINATED);
    return false;
  }
  endOfInput(_entityName: number, _moreToFollow: boolean): void {
    const s = this.s;
    throwJava("RuntimeException", "FWK001 7] ScannerState=" + s.fScannerState + "\n" + "7\t" + s.fScannerState);
  }
}
