/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLDTDScanner.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the DOCTYPE declaration, the internal subset loop (scanDecls), comments, PIs,
 * conditional-section skipping, ExternalID / SystemLiteral / PubidLiteral, entity declarations with
 * their entity values, PE-reference checks, and endOfInput.
 *
 * <!ELEMENT> (scanElementDecl) is translated for EMPTY and ANY content, which the Meta-data corpus
 * reaches; a content model in parentheses and the forward-reference branch throw XercesNotModeled.
 * Throws XercesNotModeled: <!ATTLIST> (scanAttlistDecl), <!NOTATION> (scanNotationDecl) and a TextDecl
 * at the start of an external subset or PE (scanTextDecl). The Content Package corpus has none of
 * these declarations (probe/survey.ts: 0 ELEMENT, 0 ATTLIST, 0 NOTATION).
 *
 * Not Java: scanDecls and scanComplexEntityValue carry a NoProgressGuard (java.ts). On
 * wfr-subset-unterminated-value the original never returns: a thread dump of Xerces 1.4.4 parsing it
 * (port/oracle/xerces-probes/parse/hangstack2.js, 2026-11-30) shows it inside XMLDTDScanner.scanDecls
 * (XMLDTDScanner.java:1397, the while loop) after 4 s, having reported 77 fatal errors, the first
 * being the entity declaration's and the next ones "The markup declarations contained or pointed to
 * by the document type declaration must be well-formed." The translation reaches the same
 * loop with the NullReader current (reader id 0, offset -1) and the state still MARKUP_DECL, which
 * endOfInput does not change, so the loop has no exit; the guard turns it into XercesHang. The guard
 * in scanComplexEntityValue covers the same no-exit shape for input that ends inside an entity value
 * (endOfInput leaves SCANNER_STATE_ENTITY_VALUE when moreToFollow is recomputed as true); no corpus
 * case reaches it.
 */
import type { CharBuffer, QName as QNameT } from "./CharDataChunk.ts";
import { QName } from "./CharDataChunk.ts";
import type { DefaultEntityHandler } from "./DefaultEntityHandler.ts";
import { XMLElementDecl } from "./common/XMLElementDecl.ts";
import { DTDGrammar, type GrammarResolver } from "./DTDGrammar.ts";
import { NoProgressGuard, XercesNotModeled, throwJava, toHexString } from "./java.ts";
import { XML_DOMAIN } from "./messages.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";
import { validPublicId } from "./XMLCharacterProperties.ts";
import type { DTDHandler } from "./XMLDocumentHandler.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { EntityReader, XMLErrorReporter } from "./XMLEntityHandler.ts";
import * as XM from "./XMLMessagesData.ts";
import { nn } from "./AbstractCharReader.ts";

const element_string = "ELEMENT";
const empty_string = "EMPTY";
const any_string = "ANY";
const attlist_string = "ATTLIST";
const include_string = "INCLUDE";
const ignore_string = "IGNORE";
const entity_string = "ENTITY";
const system_string = "SYSTEM";
const public_string = "PUBLIC";
const ndata_string = "NDATA";
const notation_string = "NOTATION";

const C_LT = 0x3c, C_GT = 0x3e, C_BANG = 0x21, C_DASH = 0x2d, C_QUEST = 0x3f, C_LBRKT = 0x5b, C_RBRKT = 0x5d;
const C_PERCENT = 0x25, C_SEMI = 0x3b, C_AMP = 0x26, C_HASH = 0x23, C_X = 0x78, C_COLON = 0x3a;
const C_APOS = 0x27, C_QUOTE = 0x22, C_SPACE = 0x20, C_TAB = 0x09, C_LPAREN = 0x28;

const SCANNER_STATE_INVALID = -1;
const SCANNER_STATE_END_OF_INPUT = 0;
const SCANNER_STATE_DOCTYPEDECL = 50;
const SCANNER_STATE_MARKUP_DECL = 51;
const SCANNER_STATE_TEXTDECL = 53;
const SCANNER_STATE_COMMENT = 54;
const SCANNER_STATE_PI = 55;
const SCANNER_STATE_DEFAULT_ATTRIBUTE_VALUE = 56;
const SCANNER_STATE_CONTENTSPEC = 57;
const SCANNER_STATE_ENTITY_VALUE = 58;
const SCANNER_STATE_SYSTEMLITERAL = 59;
const SCANNER_STATE_PUBIDLITERAL = 60;

export class XMLDTDScanner {
  private fDTDGrammar: DTDGrammar | null = null;
  private fGrammarResolver: GrammarResolver | null = null;
  private fNamespacesEnabled = false;
  private fValidationEnabled = false;
  private fLoadExternalDTD = true;
  private fElementQName = new QName();
  private fElementDeclQName = new QName();
  private fTempElementDecl = new XMLElementDecl();
  private fDTDHandler: DTDHandler | null = null;
  private fStringPool: StringPool;
  private fErrorReporter: XMLErrorReporter;
  private fEntityHandler: DefaultEntityHandler;
  private fEntityReader: EntityReader | null = null;
  private fLiteralData: CharBuffer;
  private fReaderId = -1;
  private fSystemLiteral = -1;
  private fPubidLiteral = -1;
  private fScannerState = SCANNER_STATE_INVALID;
  private fIncludeSectDepth = 0;
  private fDoctypeReader = -1;
  private fExternalSubsetReader = -1;
  private fDefaultAttValueReader = -1;
  private fDefaultAttValueElementType = -1;
  private fDefaultAttValueAttrName = -1;
  private fDefaultAttValueOffset = -1;
  private fDefaultAttValueMark = -1;
  private fEntityValueReader = -1;
  private fEntityValueMark = -1;
  private fScannerMarkupDepth = 0;
  private fScannerParenDepth = 0;

  constructor(stringPool: StringPool, errorReporter: XMLErrorReporter, entityHandler: DefaultEntityHandler, literalData: CharBuffer) {
    this.fStringPool = stringPool;
    this.fErrorReporter = errorReporter;
    this.fEntityHandler = entityHandler;
    this.fLiteralData = literalData;
    this.init();
  }

  setDTDHandler(dtdHandler: DTDHandler | null): void {
    this.fDTDHandler = dtdHandler;
  }
  setGrammarResolver(resolver: GrammarResolver | null): void {
    this.fGrammarResolver = resolver;
  }
  setNamespacesEnabled(enabled: boolean): void {
    this.fNamespacesEnabled = enabled;
  }
  setValidationEnabled(enabled: boolean): void {
    this.fValidationEnabled = enabled;
  }
  setLoadExternalDTD(enabled: boolean): void {
    this.fLoadExternalDTD = enabled;
  }

  getReadingExternalEntity(): boolean {
    return this.fReaderId !== this.fDoctypeReader;
  }
  getReadingContentSpec(): boolean {
    return this.getScannerState() === SCANNER_STATE_CONTENTSPEC;
  }
  markupDepth(): number {
    return this.fScannerMarkupDepth;
  }
  private increaseMarkupDepth(): number {
    return this.fScannerMarkupDepth++;
  }
  private decreaseMarkupDepth(): number {
    return this.fScannerMarkupDepth--;
  }
  parenDepth(): number {
    return this.fScannerParenDepth;
  }

  reset(stringPool: StringPool, literalData: CharBuffer): void {
    this.fStringPool = stringPool;
    this.fLiteralData = literalData;
    this.fEntityReader = null;
    this.fReaderId = -1;
    this.fSystemLiteral = -1;
    this.fPubidLiteral = -1;
    this.fScannerState = SCANNER_STATE_INVALID;
    this.fIncludeSectDepth = 0;
    this.fDoctypeReader = -1;
    this.fExternalSubsetReader = -1;
    this.fDefaultAttValueReader = -1;
    this.fDefaultAttValueElementType = -1;
    this.fDefaultAttValueAttrName = -1;
    this.fDefaultAttValueOffset = -1;
    this.fDefaultAttValueMark = -1;
    this.fEntityValueReader = -1;
    this.fEntityValueMark = -1;
    this.fScannerMarkupDepth = 0;
    this.fScannerParenDepth = 0;
    this.init();
  }

  private init(): void {
    // fXMLSymbol, fXMLNamespace, fXMLSpace, fDefault, fPreserve: the symbols are added for their
    // string pool indices; only the attribute-declaration code reads the fields.
    this.fStringPool.addSymbol("xml");
    this.fStringPool.addSymbol("http://www.w3.org/XML/1998/namespace");
    this.fStringPool.addSymbol("xml:space");
    this.fStringPool.addSymbol("default");
    this.fStringPool.addSymbol("preserve");
  }

  private reader(): EntityReader {
    return nn(this.fEntityReader, "XMLDTDScanner.fEntityReader");
  }
  private grammar(): DTDGrammar {
    return nn(this.fDTDGrammar, "XMLDTDScanner.fDTDGrammar");
  }

  // ---- error reporting (the overloads, by argument shape) ----

  private reportRecoverableXMLError_I(majorCode: number, minorCode: number, stringIndex1: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [this.fStringPool.toString(stringIndex1)], EH.ERRORTYPE_RECOVERABLE_ERROR);
  }
  private reportFatalXMLError(majorCode: number, minorCode: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, null, EH.ERRORTYPE_FATAL_ERROR);
  }
  private reportFatalXMLError_I(majorCode: number, minorCode: number, stringIndex1: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [this.fStringPool.toString(stringIndex1)], EH.ERRORTYPE_FATAL_ERROR);
  }
  private reportFatalXMLError_S(majorCode: number, minorCode: number, string1: string | null): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [string1], EH.ERRORTYPE_FATAL_ERROR);
  }
  private reportFatalXMLError_II(majorCode: number, minorCode: number, stringIndex1: number, stringIndex2: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, [this.fStringPool.toString(stringIndex1), this.fStringPool.toString(stringIndex2)], EH.ERRORTYPE_FATAL_ERROR);
  }
  private abortMarkup(majorCode: number, minorCode: number): void {
    this.reportFatalXMLError(majorCode, minorCode);
    this.skipPastEndOfCurrentMarkup();
  }
  private abortMarkup_I(majorCode: number, minorCode: number, stringIndex1: number): void {
    this.reportFatalXMLError_I(majorCode, minorCode, stringIndex1);
    this.skipPastEndOfCurrentMarkup();
  }
  private skipPastEndOfCurrentMarkup(): void {
    this.reader().skipToChar(C_GT);
    if (this.reader().lookingAtChar(C_GT, true)) this.decreaseMarkupDepth();
  }

  /** fScannerState == SCANNER_STATE_END_OF_INPUT, read through a call so a state changed by a callee is seen */
  private atEndOfInput(): boolean {
    return this.fScannerState === SCANNER_STATE_END_OF_INPUT;
  }

  private setScannerState(scannerState: number): number {
    const prevState = this.fScannerState;
    this.fScannerState = scannerState;
    return prevState;
  }
  private getScannerState(): number {
    return this.fScannerState;
  }
  private restoreScannerState(scannerState: number): void {
    if (this.fScannerState !== SCANNER_STATE_END_OF_INPUT) this.fScannerState = scannerState;
  }

  readerChange(nextReader: EntityReader | null, nextReaderId: number): void {
    this.fEntityReader = nextReader;
    this.fReaderId = nextReaderId;
    if (this.fScannerState === SCANNER_STATE_DEFAULT_ATTRIBUTE_VALUE) {
      this.fDefaultAttValueOffset = this.reader().currentOffset();
      this.fDefaultAttValueMark = this.fDefaultAttValueOffset;
    } else if (this.fScannerState === SCANNER_STATE_ENTITY_VALUE) {
      this.fEntityValueMark = this.reader().currentOffset();
    }
  }

  endOfInput(entityNameIndex: number, moreToFollow: boolean): void {
    if (this.fValidationEnabled) {
      const readerDepth = this.fEntityHandler.getReaderDepth();
      if (this.getReadingContentSpec()) {
        const parenDepth = this.parenDepth();
        if (readerDepth !== parenDepth) {
          this.reportRecoverableXMLError_I(XM.MSG_IMPROPER_GROUP_NESTING, XM.VC_PROPER_GROUP_PE_NESTING, entityNameIndex);
        }
      } else {
        const markupDepth = this.markupDepth();
        if (readerDepth !== markupDepth) {
          this.reportRecoverableXMLError_I(XM.MSG_IMPROPER_DECLARATION_NESTING, XM.VC_PROPER_DECLARATION_PE_NESTING, entityNameIndex);
        }
      }
    }
    moreToFollow = this.fReaderId !== this.fExternalSubsetReader;
    switch (this.fScannerState) {
      case SCANNER_STATE_INVALID:
        throwJava("RuntimeException", "FWK004 XMLDTDScanner.endOfInput: cannot happen: 2" + "\n2");
      case SCANNER_STATE_END_OF_INPUT:
        break;
      case SCANNER_STATE_MARKUP_DECL:
        if (!moreToFollow && this.fIncludeSectDepth > 0) {
          this.reportFatalXMLError(XM.MSG_INCLUDESECT_UNTERMINATED, XM.P62_UNTERMINATED);
        }
        break;
      case SCANNER_STATE_DOCTYPEDECL:
        throwJava("RuntimeException", "FWK004 XMLDTDScanner.endOfInput: cannot happen: 2.5" + "\n2.5");
      case SCANNER_STATE_TEXTDECL:
        break;
      case SCANNER_STATE_SYSTEMLITERAL:
        if (!moreToFollow) {
          this.reportFatalXMLError(XM.MSG_SYSTEMID_UNTERMINATED, XM.P11_UNTERMINATED);
        }
        break;
      case SCANNER_STATE_PUBIDLITERAL:
        if (!moreToFollow) {
          this.reportFatalXMLError(XM.MSG_PUBLICID_UNTERMINATED, XM.P12_UNTERMINATED);
        }
        break;
      case SCANNER_STATE_COMMENT:
        if (!moreToFollow && !this.getReadingExternalEntity()) {
          this.reportFatalXMLError(XM.MSG_COMMENT_UNTERMINATED, XM.P15_UNTERMINATED);
        }
        // else: the COMMENT_NOT_IN_ONE_ENTITY report is commented out in the Java ("HACK" for OASIS invalid--001)
        break;
      case SCANNER_STATE_PI:
        if (!moreToFollow) {
          this.reportFatalXMLError(XM.MSG_PI_UNTERMINATED, XM.P16_UNTERMINATED);
        } else {
          this.reportFatalXMLError(XM.MSG_PI_NOT_IN_ONE_ENTITY, XM.P78_NOT_WELLFORMED);
        }
        break;
      case SCANNER_STATE_DEFAULT_ATTRIBUTE_VALUE:
        if (!moreToFollow) {
          this.reportFatalXMLError_II(XM.MSG_ATTRIBUTE_VALUE_UNTERMINATED, XM.P10_UNTERMINATED, this.fDefaultAttValueElementType, this.fDefaultAttValueAttrName);
        } else if (this.fReaderId === this.fDefaultAttValueReader) {
          // just reset the current reader
        } else {
          this.reader().append(this.fLiteralData, this.fDefaultAttValueMark, this.fDefaultAttValueOffset - this.fDefaultAttValueMark);
        }
        break;
      case SCANNER_STATE_CONTENTSPEC:
        break;
      case SCANNER_STATE_ENTITY_VALUE:
        if (this.fReaderId === this.fEntityValueReader) {
          // just reset the current reader
        } else {
          this.reader().append(this.fLiteralData, this.fEntityValueMark, this.reader().currentOffset() - this.fEntityValueMark);
        }
        break;
      default:
        throwJava("RuntimeException", "FWK004 XMLDTDScanner.endOfInput: cannot happen: 3" + "\n3");
    }
    if (!moreToFollow) {
      this.setScannerState(SCANNER_STATE_END_OF_INPUT);
    }
  }

  private scanCharRef(): number {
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

  private scanComment(): void {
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
            this.decreaseMarkupDepth();
            const comment = this.reader().addString(commentOffset, endOffset - commentOffset);
            this.grammar().callComment(comment);
            if (this.fDTDHandler !== null) {
              this.fDTDHandler.comment(comment);
            }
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

  private scanPI(piTarget: number): void {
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
    let piDataLength = 0;
    if (!this.reader().lookingAtSpace(true)) {
      if (!this.reader().lookingAtChar(C_QUEST, true) || !this.reader().lookingAtChar(C_GT, true)) {
        if (!this.atEndOfInput()) {
          this.abortMarkup(XM.MSG_SPACE_REQUIRED_IN_PI, XM.P16_WHITESPACE_REQUIRED);
          this.restoreScannerState(prevState);
        }
        return;
      }
      this.decreaseMarkupDepth();
      this.restoreScannerState(prevState);
    } else {
      this.reader().skipPastSpaces();
      piDataOffset = this.reader().currentOffset();
      while (this.fScannerState === SCANNER_STATE_PI) {
        while (this.reader().lookingAtChar(C_QUEST, false)) {
          const offset = this.reader().currentOffset();
          this.reader().lookingAtChar(C_QUEST, true);
          if (this.reader().lookingAtChar(C_GT, true)) {
            piDataLength = offset - piDataOffset;
            this.decreaseMarkupDepth();
            this.restoreScannerState(prevState);
            break;
          }
        }
        if (this.fScannerState !== SCANNER_STATE_PI) break;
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
    const piData = piDataLength === 0 ? EMPTY_STRING : this.reader().addString(piDataOffset, piDataLength);
    this.grammar().callProcessingInstruction(piTarget, piData);
    if (this.fDTDHandler !== null) {
      this.fDTDHandler.processingInstruction(piTarget, piData);
    }
  }

  scanDoctypeDecl(): boolean {
    this.fDTDGrammar = new DTDGrammar(this.fStringPool);
    this.fDTDGrammar.callStartDTD();
    this.increaseMarkupDepth();
    this.fEntityReader = this.fEntityHandler.getEntityReader();
    this.fReaderId = this.fEntityHandler.getReaderId();
    this.fDoctypeReader = this.fReaderId;
    this.setScannerState(SCANNER_STATE_DOCTYPEDECL);
    if (!this.reader().lookingAtSpace(true)) {
      this.abortMarkup(XM.MSG_SPACE_REQUIRED_BEFORE_ROOT_ELEMENT_TYPE_IN_DOCTYPEDECL, XM.P28_SPACE_REQUIRED);
      return false;
    }
    this.reader().skipPastSpaces();
    this.scanElementType(this.reader(), C_SPACE, this.fElementQName);
    if (this.fElementQName.rawname === -1) {
      this.abortMarkup(XM.MSG_ROOT_ELEMENT_TYPE_REQUIRED, XM.P28_ROOT_ELEMENT_TYPE_REQUIRED);
      return false;
    }
    let lbrkt: boolean;
    let scanExternalSubset = false;
    let publicId = -1;
    let systemId = -1;
    if (this.reader().lookingAtSpace(true)) {
      this.reader().skipPastSpaces();
      if (!(lbrkt = this.reader().lookingAtChar(C_LBRKT, true)) && !this.reader().lookingAtChar(C_GT, false)) {
        if (!this.scanExternalID(false)) {
          this.skipPastEndOfCurrentMarkup();
          return false;
        }
        if (this.fValidationEnabled || this.fLoadExternalDTD) {
          scanExternalSubset = true;
        }
        publicId = this.fPubidLiteral;
        systemId = this.fSystemLiteral;
        this.reader().skipPastSpaces();
        lbrkt = this.reader().lookingAtChar(C_LBRKT, true);
      }
    } else {
      lbrkt = this.reader().lookingAtChar(C_LBRKT, true);
    }
    this.fDTDGrammar.doctypeDecl(this.fElementQName, publicId, systemId);
    if (this.fDTDHandler !== null) {
      this.fDTDHandler.startDTD(this.fElementQName, publicId, systemId);
    }
    if (lbrkt) {
      this.scanDecls(false);
      this.reader().skipPastSpaces();
    }
    if (!this.reader().lookingAtChar(C_GT, true)) {
      if (!this.atEndOfInput()) {
        this.abortMarkup_I(XM.MSG_DOCTYPEDECL_UNTERMINATED, XM.P28_UNTERMINATED, this.fElementQName.rawname);
      }
      return false;
    }
    this.decreaseMarkupDepth();
    if (scanExternalSubset) {
      this.fEntityHandler.startReadingFromExternalSubset(this.fStringPool.toString(publicId), this.fStringPool.toString(systemId), this.markupDepth());
      this.fDTDGrammar.startReadingFromExternalSubset(publicId, systemId);
    } else {
      this.fDTDGrammar.callEndDTD();
      if (this.fDTDHandler !== null) {
        this.fDTDHandler.endDTD();
      }
    }
    nn(this.fGrammarResolver, "XMLDTDScanner.fGrammarResolver").putGrammar("", this.fDTDGrammar);
    return true;
  }

  private scanExternalID(scanPublicID: boolean): boolean {
    this.fSystemLiteral = -1;
    this.fPubidLiteral = -1;
    this.reader().currentOffset();
    if (this.reader().skippedString(system_string)) {
      if (!this.reader().lookingAtSpace(true)) {
        this.reportFatalXMLError(XM.MSG_SPACE_REQUIRED_BEFORE_SYSTEMLITERAL_IN_EXTERNALID, XM.P75_SPACE_REQUIRED);
        return false;
      }
      this.reader().skipPastSpaces();
      if (this.getReadingExternalEntity() === true) {
        this.checkForPEReference(false);
      }
      return this.scanSystemLiteral();
    }
    if (this.reader().skippedString(public_string)) {
      if (!this.reader().lookingAtSpace(true)) {
        this.reportFatalXMLError(XM.MSG_SPACE_REQUIRED_BEFORE_PUBIDLITERAL_IN_EXTERNALID, XM.P75_SPACE_REQUIRED);
        return false;
      }
      this.reader().skipPastSpaces();
      if (!this.scanPubidLiteral()) return false;
      if (scanPublicID) {
        if (!this.reader().lookingAtSpace(true)) return true;
        this.reader().skipPastSpaces();
        if (this.reader().lookingAtChar(C_GT, false)) return true;
      } else {
        if (!this.reader().lookingAtSpace(true)) {
          this.reportFatalXMLError(XM.MSG_SPACE_REQUIRED_AFTER_PUBIDLITERAL_IN_EXTERNALID, XM.P75_SPACE_REQUIRED);
          return false;
        }
        this.reader().skipPastSpaces();
      }
      return this.scanSystemLiteral();
    }
    this.reportFatalXMLError(XM.MSG_EXTERNALID_REQUIRED, XM.P75_INVALID);
    return false;
  }

  private scanSystemLiteral(): boolean {
    let single: boolean;
    if (!(single = this.reader().lookingAtChar(C_APOS, true)) && !this.reader().lookingAtChar(C_QUOTE, true)) {
      this.reportFatalXMLError(XM.MSG_QUOTE_REQUIRED_IN_SYSTEMID, XM.P11_QUOTE_REQUIRED);
      return false;
    }
    const prevState = this.setScannerState(SCANNER_STATE_SYSTEMLITERAL);
    const offset = this.reader().currentOffset();
    const qchar = single ? C_APOS : C_QUOTE;
    let dataok = true;
    let fragment = false;
    while (!this.reader().lookingAtChar(qchar, false)) {
      if (this.reader().lookingAtChar(C_HASH, true)) {
        fragment = true;
      } else if (!this.reader().lookingAtValidChar(true)) {
        dataok = false;
        const invChar = this.reader().scanInvalidChar();
        if (this.atEndOfInput()) return false;
        if (invChar >= 0) {
          this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_SYSTEMID, XM.P11_INVALID_CHARACTER, toHexString(invChar));
        }
      }
    }
    if (dataok) {
      this.fSystemLiteral = this.reader().addString(offset, this.reader().currentOffset() - offset);
      if (fragment) {
        const args = [this.fStringPool.toString(this.fSystemLiteral)];
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_URI_FRAGMENT_IN_SYSTEMID, XM.P11_URI_FRAGMENT, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
      }
    }
    this.reader().lookingAtChar(qchar, true);
    this.restoreScannerState(prevState);
    return dataok;
  }

  private scanPubidLiteral(): boolean {
    let single: boolean;
    if (!(single = this.reader().lookingAtChar(C_APOS, true)) && !this.reader().lookingAtChar(C_QUOTE, true)) {
      this.reportFatalXMLError(XM.MSG_QUOTE_REQUIRED_IN_PUBLICID, XM.P12_QUOTE_REQUIRED);
      return false;
    }
    const qchar = single ? C_APOS : C_QUOTE;
    const prevState = this.setScannerState(SCANNER_STATE_PUBIDLITERAL);
    let dataok = true;
    while (true) {
      if (this.reader().lookingAtChar(C_TAB, true)) {
        dataok = false;
        this.reportFatalXMLError_S(XM.MSG_PUBIDCHAR_ILLEGAL, XM.P12_INVALID_CHARACTER, "9");
      }
      if (!this.reader().lookingAtSpace(true)) break;
    }
    let offset = this.reader().currentOffset();
    const dataOffset = this.fLiteralData.length();
    let toCopy = offset;
    while (true) {
      if (this.reader().lookingAtChar(qchar, true)) {
        if (dataok && offset - toCopy > 0) this.reader().append(this.fLiteralData, toCopy, offset - toCopy);
        break;
      }
      if (this.reader().lookingAtChar(C_TAB, true)) {
        dataok = false;
        this.reportFatalXMLError_S(XM.MSG_PUBIDCHAR_ILLEGAL, XM.P12_INVALID_CHARACTER, "9");
        continue;
      }
      if (this.reader().lookingAtSpace(true)) {
        if (dataok && offset - toCopy > 0) this.reader().append(this.fLiteralData, toCopy, offset - toCopy);
        while (true) {
          if (this.reader().lookingAtChar(C_TAB, true)) {
            dataok = false;
            this.reportFatalXMLError_S(XM.MSG_PUBIDCHAR_ILLEGAL, XM.P12_INVALID_CHARACTER, "9");
            break;
          } else if (!this.reader().lookingAtSpace(true)) {
            break;
          }
        }
        if (this.reader().lookingAtChar(qchar, true)) break;
        if (dataok) {
          this.fLiteralData.append(C_SPACE);
          offset = this.reader().currentOffset();
          toCopy = offset;
        }
        continue;
      }
      if (!this.reader().lookingAtValidChar(true)) {
        const invChar = this.reader().scanInvalidChar();
        if (this.atEndOfInput()) return false;
        dataok = false;
        if (invChar >= 0) {
          this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_PUBLICID, XM.P12_INVALID_CHARACTER, toHexString(invChar));
        }
      }
      if (dataok) offset = this.reader().currentOffset();
    }
    if (dataok) {
      const dataLength = this.fLiteralData.length() - dataOffset;
      this.fPubidLiteral = this.fLiteralData.addString(dataOffset, dataLength);
      const publicId = nn(this.fStringPool.toString(this.fPubidLiteral), "scanPubidLiteral: publicId");
      const invCharIndex = validPublicId(publicId);
      if (invCharIndex >= 0) {
        this.reportFatalXMLError_S(XM.MSG_PUBIDCHAR_ILLEGAL, XM.P12_INVALID_CHARACTER, toHexString(publicId.charCodeAt(invCharIndex)));
        return false;
      }
    }
    this.restoreScannerState(prevState);
    return dataok;
  }

  scanDecls(extSubset: boolean): void {
    const subsetOffset = this.reader().currentOffset();
    if (extSubset) this.fExternalSubsetReader = this.fReaderId;
    this.fIncludeSectDepth = 0;
    let parseTextDecl = extSubset;
    const prevState = this.setScannerState(SCANNER_STATE_MARKUP_DECL);
    const guard = new NoProgressGuard("XMLDTDScanner.scanDecls");
    while (this.fScannerState === SCANNER_STATE_MARKUP_DECL) {
      guard.check(this.fReaderId + "/" + this.reader().currentOffset() + "/" + this.fScannerState + "/" + this.fIncludeSectDepth);
      let newParseTextDecl = false;
      if (this.reader().lookingAtChar(C_RBRKT, false) && !this.getReadingExternalEntity()) {
        const subsetLength = this.reader().currentOffset() - subsetOffset;
        const internalSubset = this.reader().addString(subsetOffset, subsetLength);
        this.grammar().internalSubset(internalSubset);
        if (this.fDTDHandler !== null) {
          this.fDTDHandler.internalSubset(internalSubset);
        }
        this.reader().lookingAtChar(C_RBRKT, true);
        this.restoreScannerState(prevState);
        return;
      }
      if (this.reader().lookingAtChar(C_LT, true)) {
        this.markupDepth();
        this.increaseMarkupDepth();
        if (this.reader().lookingAtChar(C_BANG, true)) {
          if (this.reader().lookingAtChar(C_DASH, true)) {
            if (this.reader().lookingAtChar(C_DASH, true)) {
              this.scanComment();
            } else {
              this.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
            }
          } else if (this.reader().lookingAtChar(C_LBRKT, true) && this.getReadingExternalEntity()) {
            this.checkForPEReference(false);
            if (this.reader().skippedString(include_string)) {
              this.checkForPEReference(false);
              if (!this.reader().lookingAtChar(C_LBRKT, true)) {
                this.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
              } else {
                this.fIncludeSectDepth++;
              }
            } else if (this.reader().skippedString(ignore_string)) {
              this.checkForPEReference(false);
              if (!this.reader().lookingAtChar(C_LBRKT, true)) {
                this.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
              } else {
                this.scanIgnoreSectContents();
              }
            } else {
              this.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
            }
          } else if (this.reader().skippedString(element_string)) {
            this.scanElementDecl();
          } else if (this.reader().skippedString(attlist_string)) {
            throw new XercesNotModeled("XMLDTDScanner.scanAttlistDecl (<!ATTLIST>)");
          } else if (this.reader().skippedString(entity_string)) {
            this.scanEntityDecl();
          } else if (this.reader().skippedString(notation_string)) {
            throw new XercesNotModeled("XMLDTDScanner.scanNotationDecl (<!NOTATION>)");
          } else {
            this.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
          }
        } else if (this.reader().lookingAtChar(C_QUEST, true)) {
          const piTarget = this.reader().scanName(C_SPACE);
          if (piTarget === -1) {
            this.abortMarkup(XM.MSG_PITARGET_REQUIRED, XM.P16_REQUIRED);
          } else if ("xml" === this.fStringPool.toString(piTarget)) {
            if (this.reader().lookingAtSpace(true)) {
              if (parseTextDecl) {
                throw new XercesNotModeled("XMLDTDScanner.scanTextDecl (TextDecl in an external subset or PE)");
              } else {
                this.abortMarkup(XM.MSG_TEXTDECL_MUST_BE_FIRST, XM.P30_TEXTDECL_MUST_BE_FIRST);
              }
            } else {
              this.abortMarkup(XM.MSG_RESERVED_PITARGET, XM.P17_RESERVED_PITARGET);
            }
          } else {
            this.scanPI(piTarget);
          }
        } else {
          this.abortMarkup(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
        }
      } else if (this.reader().lookingAtSpace(true)) {
        this.reader().skipPastSpaces();
      } else if (this.reader().lookingAtChar(C_PERCENT, true)) {
        const nameOffset = this.reader().currentOffset();
        this.reader().skipPastName(C_SEMI);
        const nameLength = this.reader().currentOffset() - nameOffset;
        if (nameLength === 0) {
          this.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_PEREFERENCE, XM.P69_NAME_REQUIRED);
        } else if (!this.reader().lookingAtChar(C_SEMI, true)) {
          this.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_PEREFERENCE, XM.P69_SEMICOLON_REQUIRED, this.reader().addString(nameOffset, nameLength));
        } else {
          const peNameIndex = this.reader().addSymbol(nameOffset, nameLength);
          newParseTextDecl = this.fEntityHandler.startReadingFromEntity(peNameIndex, this.markupDepth(), EH.ENTITYREF_IN_DTD_AS_MARKUP);
        }
      } else if (this.fIncludeSectDepth > 0 && this.reader().lookingAtChar(C_RBRKT, true)) {
        if (!this.reader().lookingAtChar(C_RBRKT, true) || !this.reader().lookingAtChar(C_GT, true)) {
          this.abortMarkup(XM.MSG_INCLUDESECT_UNTERMINATED, XM.P62_UNTERMINATED);
        } else {
          this.decreaseMarkupDepth();
        }
        this.fIncludeSectDepth--;
      } else {
        if (!this.reader().lookingAtValidChar(false)) {
          const invChar = this.reader().scanInvalidChar();
          if (this.atEndOfInput()) break;
          if (invChar >= 0) {
            if (!extSubset) {
              this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_INTERNAL_SUBSET, XM.P28_INVALID_CHARACTER, toHexString(invChar));
            } else {
              this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_EXTERNAL_SUBSET, XM.P30_INVALID_CHARACTER, toHexString(invChar));
            }
          }
        } else {
          this.reportFatalXMLError(XM.MSG_MARKUP_NOT_RECOGNIZED_IN_DTD, XM.P29_NOT_RECOGNIZED);
          this.reader().lookingAtValidChar(true);
        }
      }
      parseTextDecl = newParseTextDecl;
    }
    if (extSubset) {
      this.fEntityHandler.stopReadingFromExternalSubset();
      this.grammar().stopReadingFromExternalSubset();
      this.grammar().callEndDTD();
      if (this.fDTDHandler !== null) {
        this.fDTDHandler.endDTD();
      }
      nn(this.fGrammarResolver, "XMLDTDScanner.fGrammarResolver").putGrammar("", this.grammar());
    }
  }

  private scanIgnoreSectContents(): void {
    const initialDepth = ++this.fIncludeSectDepth;
    while (true) {
      if (this.reader().lookingAtChar(C_LT, true)) {
        if (this.reader().lookingAtChar(C_BANG, true) && this.reader().lookingAtChar(C_LBRKT, true)) this.fIncludeSectDepth++;
      } else if (this.reader().lookingAtChar(C_RBRKT, true)) {
        if (this.reader().lookingAtChar(C_RBRKT, true)) {
          while (this.reader().lookingAtChar(C_RBRKT, true)) {
            // empty
          }
          if (this.reader().lookingAtChar(C_GT, true)) {
            if (this.fIncludeSectDepth-- === initialDepth) {
              this.decreaseMarkupDepth();
              return;
            }
          }
        }
      } else if (!this.reader().lookingAtValidChar(true)) {
        const invChar = this.reader().scanInvalidChar();
        if (this.atEndOfInput()) return;
        if (invChar >= 0) {
          this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_IGNORESECT, XM.P65_INVALID_CHARACTER, toHexString(invChar));
        }
      }
    }
  }

  /**
   * [45] elementdecl ::= '<!ELEMENT' S Name S contentspec S? '>'
   *
   * EMPTY and ANY content are translated; a content model in parentheses (scanMixed / scanChildren,
   * never run) throws XercesNotModeled, as does the forward-reference branch (an element first seen
   * by an <!ATTLIST>, which itself is not modeled). checkForElementTypeWithPEReference is
   * scanElementType here, the same code the DOCTYPE uses.
   */
  private scanElementDecl(): void {
    if (!this.checkForPEReference(true)) {
      this.abortMarkup(XM.MSG_SPACE_REQUIRED_BEFORE_ELEMENT_TYPE_IN_ELEMENTDECL, XM.P45_SPACE_REQUIRED);
      return;
    }
    this.scanElementType(this.reader(), C_SPACE, this.fElementQName);
    if (this.fElementQName.rawname === -1) {
      this.abortMarkup(XM.MSG_ELEMENT_TYPE_REQUIRED_IN_ELEMENTDECL, XM.P45_ELEMENT_TYPE_REQUIRED);
      return;
    }
    if (this.fDTDHandler !== null) {
      this.fElementDeclQName.setQName(this.fElementQName);
    }
    if (!this.checkForPEReference(true)) {
      this.abortMarkup_I(XM.MSG_SPACE_REQUIRED_BEFORE_CONTENTSPEC_IN_ELEMENTDECL, XM.P45_SPACE_REQUIRED, this.fElementQName.rawname);
      return;
    }
    let contentSpecType = -1;
    const contentSpec = -1;
    if (this.reader().skippedString(empty_string)) {
      contentSpecType = XMLElementDecl.TYPE_EMPTY;
    } else if (this.reader().skippedString(any_string)) {
      contentSpecType = XMLElementDecl.TYPE_ANY;
    } else if (!this.reader().lookingAtChar(C_LPAREN, true)) {
      this.abortMarkup_I(XM.MSG_CONTENTSPEC_REQUIRED_IN_ELEMENTDECL, XM.P45_CONTENTSPEC_REQUIRED, this.fElementQName.rawname);
      return;
    } else {
      throw new XercesNotModeled("XMLDTDScanner.scanElementDecl: a content model in parentheses (scanMixed / scanChildren)");
    }
    this.checkForPEReference(false);
    if (!this.reader().lookingAtChar(C_GT, true)) {
      this.abortMarkup_I(XM.MSG_ELEMENTDECL_UNTERMINATED, XM.P45_UNTERMINATED, this.fElementQName.rawname);
      return;
    }
    this.decreaseMarkupDepth();
    let elementIndex = this.grammar().getElementDeclIndex_QI(this.fElementQName, -1);
    const elementDeclIsExternal = this.getReadingExternalEntity();
    if (elementIndex === -1) {
      elementIndex = this.grammar().addElementDecl(this.fElementQName, contentSpecType, contentSpec, elementDeclIsExternal);
    } else {
      //now check if we already add this element Decl by foward reference
      this.grammar().getElementDecl(elementIndex, this.fTempElementDecl);
      if (this.fTempElementDecl.type === -1) {
        throw new XercesNotModeled("XMLDTDScanner.scanElementDecl: an element declared after a forward reference (setElementDeclDTD)");
      } else {
        //REVISIT, valiate VC duplicate element type.
        // Java: if (fValidationEnabled) reportRecoverableXMLError(MSG_ELEMENT_ALREADY_DECLARED, ...). No parse
        // reaches it: ADL's first parses run with validation off, and the validating parses read the serializer's
        // output, which has no DOCTYPE. Refused rather than left unchecked.
        if (this.fValidationEnabled) {
          throw new XercesNotModeled("XMLDTDScanner.scanElementDecl: a duplicate <!ELEMENT> with validation on");
        }
      }
    }
    if (this.fDTDHandler !== null) {
      this.grammar().getElementDecl(elementIndex, this.fTempElementDecl);
      this.fDTDHandler.elementDecl(this.fElementDeclQName, contentSpecType, contentSpec, this.grammar());
    }
  }

  private scanEntityDecl(): void {
    let isPEDecl = false;
    let sawPERef = false;
    if (this.reader().lookingAtSpace(true)) {
      this.reader().skipPastSpaces();
      if (!this.reader().lookingAtChar(C_PERCENT, true)) {
        isPEDecl = false;
      } else if (this.reader().lookingAtSpace(true)) {
        this.checkForPEReference(false);
        isPEDecl = true;
      } else if (!this.getReadingExternalEntity()) {
        this.reportFatalXMLError(XM.MSG_SPACE_REQUIRED_BEFORE_ENTITY_NAME_IN_PEDECL, XM.P72_SPACE);
        isPEDecl = true;
      } else if (this.reader().lookingAtChar(C_PERCENT, false)) {
        this.checkForPEReference(false);
        isPEDecl = true;
      } else {
        sawPERef = true;
      }
    } else if (!this.getReadingExternalEntity() || !this.reader().lookingAtChar(C_PERCENT, true)) {
      this.reportFatalXMLError(XM.MSG_SPACE_REQUIRED_BEFORE_ENTITY_NAME_IN_ENTITYDECL, XM.P70_SPACE);
      isPEDecl = false;
    } else if (this.reader().lookingAtSpace(false)) {
      this.reportFatalXMLError(XM.MSG_SPACE_REQUIRED_BEFORE_PERCENT_IN_PEDECL, XM.P72_SPACE);
      isPEDecl = false;
    } else {
      sawPERef = true;
    }
    if (sawPERef) {
      while (true) {
        const nameOffset = this.reader().currentOffset();
        this.reader().skipPastName(C_SEMI);
        const nameLength = this.reader().currentOffset() - nameOffset;
        if (nameLength === 0) {
          this.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_PEREFERENCE, XM.P69_NAME_REQUIRED);
        } else if (!this.reader().lookingAtChar(C_SEMI, true)) {
          this.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_PEREFERENCE, XM.P69_SEMICOLON_REQUIRED, this.reader().addString(nameOffset, nameLength));
        } else {
          const peNameIndex = this.reader().addSymbol(nameOffset, nameLength);
          const readerDepth = this.fScannerState === SCANNER_STATE_CONTENTSPEC ? this.parenDepth() : this.markupDepth();
          this.fEntityHandler.startReadingFromEntity(peNameIndex, readerDepth, EH.ENTITYREF_IN_DTD_WITHIN_MARKUP);
        }
        this.reader().skipPastSpaces();
        if (!this.reader().lookingAtChar(C_PERCENT, true)) break;
        if (!isPEDecl) {
          if (this.reader().lookingAtSpace(true)) {
            this.checkForPEReference(false);
            isPEDecl = true;
            break;
          }
          isPEDecl = this.reader().lookingAtChar(C_PERCENT, true);
        }
      }
    }
    const entityName = this.checkForNameWithPEReference(this.reader(), C_SPACE);
    if (entityName === -1) {
      this.abortMarkup(XM.MSG_ENTITY_NAME_REQUIRED_IN_ENTITYDECL, XM.P70_REQUIRED_NAME);
      return;
    }
    if (!this.grammar().startEntityDecl(isPEDecl, entityName)) {
      this.skipPastEndOfCurrentMarkup();
      return;
    }
    if (!this.checkForPEReference(true)) {
      this.abortMarkup_I(XM.MSG_SPACE_REQUIRED_AFTER_ENTITY_NAME_IN_ENTITYDECL, XM.P70_REQUIRED_SPACE, entityName);
      this.grammar().endEntityDecl();
      return;
    }
    if (isPEDecl) {
      let single: boolean;
      if ((single = this.reader().lookingAtChar(C_APOS, true)) || this.reader().lookingAtChar(C_QUOTE, true)) {
        const value = this.scanEntityValue(single);
        if (value === -1) {
          this.skipPastEndOfCurrentMarkup();
          this.grammar().endEntityDecl();
          return;
        }
        this.checkForPEReference(false);
        if (!this.reader().lookingAtChar(C_GT, true)) {
          this.abortMarkup_I(XM.MSG_ENTITYDECL_UNTERMINATED, XM.P72_UNTERMINATED, entityName);
          this.grammar().endEntityDecl();
          return;
        }
        this.decreaseMarkupDepth();
        this.grammar().endEntityDecl();
        this.grammar().addInternalPEDecl(entityName, value);
        if (this.fDTDHandler !== null) {
          this.fDTDHandler.internalPEDecl(entityName, value);
        }
        this.fEntityHandler.addInternalPEDecl(entityName, value, this.getReadingExternalEntity());
      } else {
        if (!this.scanExternalID(false)) {
          this.skipPastEndOfCurrentMarkup();
          this.grammar().endEntityDecl();
          return;
        }
        this.checkForPEReference(false);
        if (!this.reader().lookingAtChar(C_GT, true)) {
          this.abortMarkup_I(XM.MSG_ENTITYDECL_UNTERMINATED, XM.P72_UNTERMINATED, entityName);
          this.grammar().endEntityDecl();
          return;
        }
        this.decreaseMarkupDepth();
        this.grammar().endEntityDecl();
        this.grammar().addExternalPEDecl(entityName, this.fPubidLiteral, this.fSystemLiteral);
        if (this.fDTDHandler !== null) {
          this.fDTDHandler.externalPEDecl(entityName, this.fPubidLiteral, this.fSystemLiteral);
        }
        this.fEntityHandler.addExternalPEDecl(entityName, this.fPubidLiteral, this.fSystemLiteral, this.getReadingExternalEntity());
      }
    } else {
      let single: boolean;
      if ((single = this.reader().lookingAtChar(C_APOS, true)) || this.reader().lookingAtChar(C_QUOTE, true)) {
        const value = this.scanEntityValue(single);
        if (value === -1) {
          this.skipPastEndOfCurrentMarkup();
          this.grammar().endEntityDecl();
          return;
        }
        this.checkForPEReference(false);
        if (!this.reader().lookingAtChar(C_GT, true)) {
          this.abortMarkup_I(XM.MSG_ENTITYDECL_UNTERMINATED, XM.P71_UNTERMINATED, entityName);
          this.grammar().endEntityDecl();
          return;
        }
        this.decreaseMarkupDepth();
        this.grammar().endEntityDecl();
        this.grammar().addInternalEntityDecl(entityName, value);
        if (this.fDTDHandler !== null) {
          this.fDTDHandler.internalEntityDecl(entityName, value);
        }
        this.fEntityHandler.addInternalEntityDecl(entityName, value, this.getReadingExternalEntity());
      } else {
        if (!this.scanExternalID(false)) {
          this.skipPastEndOfCurrentMarkup();
          this.grammar().endEntityDecl();
          return;
        }
        let unparsed = false;
        if (this.reader().lookingAtSpace(true)) {
          this.reader().skipPastSpaces();
          unparsed = this.reader().skippedString(ndata_string);
        }
        if (!unparsed) {
          this.checkForPEReference(false);
          if (!this.reader().lookingAtChar(C_GT, true)) {
            this.abortMarkup_I(XM.MSG_ENTITYDECL_UNTERMINATED, XM.P72_UNTERMINATED, entityName);
            this.grammar().endEntityDecl();
            return;
          }
          this.decreaseMarkupDepth();
          this.grammar().endEntityDecl();
          this.grammar().addExternalEntityDecl(entityName, this.fPubidLiteral, this.fSystemLiteral);
          if (this.fDTDHandler !== null) {
            this.fDTDHandler.externalEntityDecl(entityName, this.fPubidLiteral, this.fSystemLiteral);
          }
          this.fEntityHandler.addExternalEntityDecl(entityName, this.fPubidLiteral, this.fSystemLiteral, this.getReadingExternalEntity());
        } else {
          if (!this.reader().lookingAtSpace(true)) {
            this.abortMarkup_I(XM.MSG_SPACE_REQUIRED_BEFORE_NOTATION_NAME_IN_UNPARSED_ENTITYDECL, XM.P76_SPACE_REQUIRED, entityName);
            this.grammar().endEntityDecl();
            return;
          }
          this.reader().skipPastSpaces();
          const ndataOffset = this.reader().currentOffset();
          this.reader().skipPastName(C_GT);
          const ndataLength = this.reader().currentOffset() - ndataOffset;
          if (ndataLength === 0) {
            this.abortMarkup_I(XM.MSG_NOTATION_NAME_REQUIRED_FOR_UNPARSED_ENTITYDECL, XM.P76_REQUIRED, entityName);
            this.grammar().endEntityDecl();
            return;
          }
          const notationName = this.reader().addSymbol(ndataOffset, ndataLength);
          this.checkForPEReference(false);
          if (!this.reader().lookingAtChar(C_GT, true)) {
            this.abortMarkup_I(XM.MSG_ENTITYDECL_UNTERMINATED, XM.P72_UNTERMINATED, entityName);
            this.grammar().endEntityDecl();
            return;
          }
          this.decreaseMarkupDepth();
          this.grammar().endEntityDecl();
          this.grammar().addUnparsedEntityDecl(entityName, this.fPubidLiteral, this.fSystemLiteral, notationName);
          if (this.fDTDHandler !== null) {
            this.fDTDHandler.unparsedEntityDecl(entityName, this.fPubidLiteral, this.fSystemLiteral, notationName);
          }
          this.fEntityHandler.addUnparsedEntityDecl(entityName, this.fPubidLiteral, this.fSystemLiteral, notationName, this.getReadingExternalEntity());
        }
      }
    }
  }

  private scanEntityValue(single: boolean): number {
    const qchar = single ? C_APOS : C_QUOTE;
    this.fEntityValueMark = this.reader().currentOffset();
    let entityValue = this.reader().scanEntityValue(qchar, true);
    if (entityValue < 0) entityValue = this.scanComplexEntityValue(qchar, entityValue);
    return entityValue;
  }

  private scanComplexEntityValue(qchar: number, result: number): number {
    const previousState = this.setScannerState(SCANNER_STATE_ENTITY_VALUE);
    this.fEntityValueReader = this.fReaderId;
    const dataOffset = this.fLiteralData.length();
    const guard = new NoProgressGuard("XMLDTDScanner.scanComplexEntityValue");
    while (true) {
      guard.check(this.fReaderId + "/" + this.reader().currentOffset() + "/" + this.fScannerState + "/" + result);
      switch (result) {
        case EH.ENTITYVALUE_RESULT_FINISHED: {
          const offset = this.reader().currentOffset();
          this.reader().lookingAtChar(qchar, true);
          this.restoreScannerState(previousState);
          let dataLength = this.fLiteralData.length() - dataOffset;
          if (dataLength === 0) {
            return this.reader().addString(this.fEntityValueMark, offset - this.fEntityValueMark);
          }
          if (offset - this.fEntityValueMark > 0) {
            this.reader().append(this.fLiteralData, this.fEntityValueMark, offset - this.fEntityValueMark);
            dataLength = this.fLiteralData.length() - dataOffset;
          }
          return this.fLiteralData.addString(dataOffset, dataLength);
        }
        case EH.ENTITYVALUE_RESULT_REFERENCE: {
          const offset = this.reader().currentOffset();
          if (offset - this.fEntityValueMark > 0) this.reader().append(this.fLiteralData, this.fEntityValueMark, offset - this.fEntityValueMark);
          this.reader().lookingAtChar(C_AMP, true);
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
            this.fEntityValueMark = this.reader().currentOffset();
          } else {
            const nameOffset = this.reader().currentOffset();
            this.reader().skipPastName(C_SEMI);
            const nameLength = this.reader().currentOffset() - nameOffset;
            if (nameLength === 0) {
              this.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_REFERENCE, XM.P68_NAME_REQUIRED);
              this.fEntityValueMark = this.reader().currentOffset();
            } else if (!this.reader().lookingAtChar(C_SEMI, true)) {
              this.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_REFERENCE, XM.P68_SEMICOLON_REQUIRED, this.reader().addString(nameOffset, nameLength));
              this.fEntityValueMark = this.reader().currentOffset();
            } else {
              // 4.4.7 Bypassed: a general entity reference in an EntityValue is left as is.
              this.fEntityValueMark = offset;
            }
          }
          break;
        }
        case EH.ENTITYVALUE_RESULT_PEREF: {
          const offset = this.reader().currentOffset();
          if (offset - this.fEntityValueMark > 0) this.reader().append(this.fLiteralData, this.fEntityValueMark, offset - this.fEntityValueMark);
          this.reader().lookingAtChar(C_PERCENT, true);
          const nameOffset = this.reader().currentOffset();
          this.reader().skipPastName(C_SEMI);
          const nameLength = this.reader().currentOffset() - nameOffset;
          if (nameLength === 0) {
            this.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_PEREFERENCE, XM.P69_NAME_REQUIRED);
          } else if (!this.reader().lookingAtChar(C_SEMI, true)) {
            this.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_PEREFERENCE, XM.P69_SEMICOLON_REQUIRED, this.reader().addString(nameOffset, nameLength));
          } else if (!this.getReadingExternalEntity()) {
            this.reportFatalXMLError_I(XM.MSG_PEREFERENCE_WITHIN_MARKUP, XM.WFC_PES_IN_INTERNAL_SUBSET, this.reader().addString(nameOffset, nameLength));
          } else {
            const peNameIndex = this.reader().addSymbol(nameOffset, nameLength);
            this.fEntityHandler.startReadingFromEntity(peNameIndex, this.markupDepth(), EH.ENTITYREF_IN_ENTITYVALUE);
          }
          this.fEntityValueMark = this.reader().currentOffset();
          break;
        }
        case EH.ENTITYVALUE_RESULT_INVALID_CHAR: {
          const offset = this.reader().currentOffset();
          if (offset - this.fEntityValueMark > 0) this.reader().append(this.fLiteralData, this.fEntityValueMark, offset - this.fEntityValueMark);
          const invChar = this.reader().scanInvalidChar();
          if (this.atEndOfInput()) return -1;
          if (invChar >= 0) {
            this.reportFatalXMLError_S(XM.MSG_INVALID_CHAR_IN_ENTITYVALUE, XM.P9_INVALID_CHARACTER, toHexString(invChar));
          }
          this.fEntityValueMark = this.reader().currentOffset();
          break;
        }
        case EH.ENTITYVALUE_RESULT_END_OF_INPUT:
          // all the work is done by the previous reader, just invoke the next one now.
          break;
        default:
          break;
      }
      result = this.reader().scanEntityValue(this.fReaderId === this.fEntityValueReader ? qchar : -1, false);
    }
  }

  private checkForPEReference(spaceRequired: boolean): boolean {
    let sawSpace = true;
    if (spaceRequired) sawSpace = this.reader().lookingAtSpace(true);
    this.reader().skipPastSpaces();
    if (!this.getReadingExternalEntity()) return sawSpace;
    if (!this.reader().lookingAtChar(C_PERCENT, true)) return sawSpace;
    while (true) {
      const nameOffset = this.reader().currentOffset();
      this.reader().skipPastName(C_SEMI);
      const nameLength = this.reader().currentOffset() - nameOffset;
      if (nameLength === 0) {
        this.reportFatalXMLError(XM.MSG_NAME_REQUIRED_IN_PEREFERENCE, XM.P69_NAME_REQUIRED);
      } else if (!this.reader().lookingAtChar(C_SEMI, true)) {
        this.reportFatalXMLError_I(XM.MSG_SEMICOLON_REQUIRED_IN_PEREFERENCE, XM.P69_SEMICOLON_REQUIRED, this.reader().addString(nameOffset, nameLength));
      } else {
        const peNameIndex = this.reader().addSymbol(nameOffset, nameLength);
        const readerDepth = this.fScannerState === SCANNER_STATE_CONTENTSPEC ? this.parenDepth() : this.markupDepth();
        this.fEntityHandler.startReadingFromEntity(peNameIndex, readerDepth, EH.ENTITYREF_IN_DTD_WITHIN_MARKUP);
      }
      this.reader().skipPastSpaces();
      if (!this.reader().lookingAtChar(C_PERCENT, true)) return true;
    }
  }

  private scanElementType(entityReader: EntityReader, fastchar: number, element: QNameT): void {
    if (!this.fNamespacesEnabled) {
      element.clear();
      element.localpart = entityReader.scanName(fastchar);
      element.rawname = element.localpart;
      return;
    }
    entityReader.scanQName(fastchar, element);
    if (entityReader.lookingAtChar(C_COLON, false)) {
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_TWO_COLONS_IN_QNAME, XM.P5_INVALID_CHARACTER, null, EH.ERRORTYPE_FATAL_ERROR);
      entityReader.skipPastNmtoken(C_SPACE);
    }
  }

  private checkForNameWithPEReference(entityReader: EntityReader, fastcheck: number): number {
    return entityReader.scanName(fastcheck);
  }
}
