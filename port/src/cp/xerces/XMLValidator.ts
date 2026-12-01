/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/XMLValidator.java, with
 * its inner classes Resolver, ErrorHandler, XPathMatcherStack, ValueStoreCache and the three anonymous
 * StateMessageDatatype classes), Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software
 * Foundation.
 *
 * The methods the original ran (oracle/cp-xerces-coverage.txt), for both of ADL's parses: the first with
 * validation off (namespace binding, ElementEntityMismatch, the element stacks), the second on the same
 * parser with validation, namespaces and schema validation on (schema loading through xsi:schemaLocation,
 * content models, attribute and element datatypes, ID/IDREF, defaults).
 *
 * Left out, each behind a guard that throws XercesNotModeled where it could be reached:
 *   - DTD validation: a DTD grammar is put in the resolver only by a DOCTYPE, and no document the
 *     original validated reached a DTD element declaration (DTDGrammar.getRootElementQName,
 *     validateDTDattribute and DTD default attributes are not in the coverage)
 *   - identity constraints (unique/key/keyref): none of the four XSDs declares one, so the matcher stack
 *     stays empty; XPathMatcherStack and ValueStoreCache keep only the bookkeeping that runs
 *   - schema full checking (UPA), external schema properties, dynamic validation, char[] callbacks
 *     (DOMParser asks for string handles), union datatypes in xsi:type checks
 * Every reportError passes the locator the Java passes: fErrorReporter.getLocator() (the live entity
 * handler), or at the three attribute-not-declared reports the fAttrNameLocator snapshot getLocatorImpl
 * refills just before them.
 */
import { QName } from "./CharDataChunk.ts";
import type { DefaultEntityHandler, EntityResolver, EventHandler, InputSource } from "./DefaultEntityHandler.ts";
import { DTDGrammar } from "./DTDGrammar.ts";
import { DOMParser } from "./DOMParser.ts";
import { JavaHashtable, JavaThrowable, XercesNotModeled, npe, stringTokens, throwJava } from "./java.ts";
import { SCHEMA_DOMAIN, XERCES_IMPLEMENTATION_DOMAIN, XML_DOMAIN, XMLNS_DOMAIN } from "./messages.ts";
import * as IM from "./ImplementationMessagesData.ts";
import { NamespacesScope, type NamespacesHandler } from "./NamespacesScope.ts";
import { EMPTY_STRING, NULL_STRING, type StringPool } from "./StringPool.ts";
import { XMLAttrList } from "./XMLAttrList.ts";
import type { ScannerEventHandler, XMLDocumentScanner } from "./XMLDocumentScanner.ts";
import type { DTDHandler, XMLDocumentHandler } from "./XMLDocumentHandler.ts";
import * as EH from "./XMLEntityHandler.ts";
import { LocatorImpl, type CharDataHandler, type EntityReader, type XMLErrorReporter } from "./XMLEntityHandler.ts";
import * as XM from "./XMLMessagesData.ts";
import * as SM from "./SchemaMessagesData.ts";
import { IntStack } from "./IntStack.ts";
import { XMLContentSpec } from "./XMLContentSpec.ts";
import type { Grammar } from "./common/Grammar.ts";
import type { GrammarResolverImpl } from "./common/GrammarResolverImpl.ts";
import { XMLElementDecl } from "./common/XMLElementDecl.ts";
import { XMLAttributeDecl } from "./common/XMLAttributeDecl.ts";
import type { XMLContentModel } from "./common/XMLContentModel.ts";
import { DFAContentModel } from "./common/DFAContentModel.ts";
import type { ContentLeafNameTypeVector } from "./common/ContentLeafNameTypeVector.ts";
import { CMException } from "./common/CMException.ts";
import { SchemaGrammar } from "./schema/SchemaGrammar.ts";
import { SubstitutionGroupComparator } from "./schema/SubstitutionGroupComparator.ts";
import type { ComplexTypeInfo } from "./schema/ComplexTypeInfo.ts";
import { TraverseSchema } from "./schema/TraverseSchema.ts";
import { GeneralAttrCheck } from "./schema/GeneralAttrCheck.ts";
import * as SchemaSymbols from "./schema/SchemaSymbols.ts";
import * as DV from "./datatype/DatatypeValidator.ts";
import type { DatatypeValidator, StateMessageDatatype } from "./datatype/DatatypeValidator.ts";
import type { DatatypeValidatorFactoryImpl } from "./datatype/DatatypeValidatorFactoryImpl.ts";
import { IDDatatypeValidator } from "./datatype/IDDatatypeValidator.ts";
import { IDREFDatatypeValidator } from "./datatype/IDREFDatatypeValidator.ts";
import { ENTITYDatatypeValidator } from "./datatype/ENTITYDatatypeValidator.ts";
import { NOTATIONDatatypeValidator } from "./datatype/NOTATIONDatatypeValidator.ts";
import { AnySimpleType } from "./datatype/AnySimpleType.ts";
import { InvalidDatatypeValueException } from "./datatype/InvalidDatatypeValueException.ts";

const TOP_LEVEL_SCOPE = -1;
const sizeQNameParts = 8;

/** catch (InvalidDatatypeValueException ex) */
function isIDVE(e: unknown): e is InvalidDatatypeValueException {
  return e instanceof JavaThrowable && e.isA("InvalidDatatypeValueException");
}

/** XMLValidator.Resolver: the schema parsers' EntityResolver */
class Resolver implements EntityResolver {
  /** getClass().getName(): TraverseSchema.openImportedSchema skips this resolver by its class name */
  readonly javaClassName = "org.apache.xerces.validators.common.XMLValidator$Resolver";
  private static readonly SYSTEM = [
    "http://www.w3.org/2001/XMLSchema.dtd",
    "http://www.w3.org/XMLSchema/datatypes.dtd",
    "http://www.w3.org/XMLSchema/versionInfo.ent",
  ];
  private fEntityHandler: DefaultEntityHandler;

  constructor(handler: DefaultEntityHandler) {
    this.fEntityHandler = handler;
  }

  resolveEntity(publicId: string | null, systemId: string | null): InputSource | null {
    for (let i = 0; i < Resolver.SYSTEM.length; i++) {
      if ((systemId ?? npe("Resolver.resolveEntity systemId")) === Resolver.SYSTEM[i]) {
        // getClass().getResourceAsStream(PATH[i]): the DTDs bundled in the jar
        throw new XercesNotModeled("XMLValidator.Resolver: the bundled XML Schema DTDs (" + systemId + ")");
      }
    }
    const resolver = this.fEntityHandler.getEntityResolver();
    if (resolver !== null) {
      const source = resolver.resolveEntity(publicId, systemId);
      if (source !== null) {
        return source;
      }
    }
    // new InputSource(String systemId)
    return { characterStream: null, systemId: this.fEntityHandler.expandSystemId(systemId), publicId: null };
  }
}

/** XMLValidator.ErrorHandler: prints to System.err only, so nothing observable */
const SCHEMA_PARSER_ERROR_HANDLER = {
  warning(_message: string): void {},
  error(_message: string): void {},
  fatalError(_message: string): void {},
};

/** XMLValidator.XPathMatcherStack: no matcher is ever added (no identity constraints) */
class XPathMatcherStack {
  protected fMatchersCount = 0;
  protected fContextStack = new IntStack();

  clear(): void {
    this.fMatchersCount = 0;
    this.fContextStack.clear();
  }
  size(): number {
    return this.fContextStack.size();
  }
  getMatcherCount(): number {
    return this.fMatchersCount;
  }
  pushContext(): void {
    this.fContextStack.push(this.fMatchersCount);
  }
  popContext(): void {
    this.fMatchersCount = this.fContextStack.pop();
  }
}

/** XMLValidator.ValueStoreCache: with no identity constraints the maps stay empty */
class ValueStoreCache {
  private fGlobalMapStack: number[] = [];
  private fValueStoresCount = 0;

  startDocument(): void {
    this.fValueStoresCount = 0;
    this.fGlobalMapStack.length = 0;
  }
  startElement(): void {
    // fGlobalMapStack.push(fGlobalIDConstraintMap.clone()); fGlobalIDConstraintMap.clear(): an empty map
    this.fGlobalMapStack.push(0);
  }
  endElement(): void {
    if (this.fGlobalMapStack.length === 0) return;
    this.fGlobalMapStack.pop();
    // the popped map is empty: nothing to merge
  }
  initValueStoresFor(eDecl: XMLElementDecl): void {
    if (eDecl.unique.length !== 0 || eDecl.key.length !== 0 || eDecl.keyRef.length !== 0) {
      throw new XercesNotModeled("XMLValidator.ValueStoreCache.initValueStoresFor with identity constraints");
    }
  }
  endDocument(): void {
    // no value stores
    void this.fValueStoresCount;
  }
}

export class XMLValidator implements EventHandler, CharDataHandler, ScannerEventHandler, NamespacesHandler {
  private fIdDefs = new JavaHashtable<string, unknown>();
  private fIdREFDefs = new JavaHashtable<string, unknown>();

  /** XMLValidator$1 */
  private fValidateIDRef: StateMessageDatatype = (() => {
    let fIdDefs: unknown = null;
    return {
      getDatatypeObject: (): unknown => fIdDefs,
      getDatatypeState: (): number => IDREFDatatypeValidator.IDREF_VALIDATE,
      setDatatypeObject: (data: unknown): void => {
        fIdDefs = data;
      },
    };
  })();
  /** XMLValidator$2 */
  private fCheckIDRef: StateMessageDatatype = (() => {
    let fLists: unknown = null;
    return {
      getDatatypeObject: (): unknown => fLists,
      getDatatypeState: (): number => IDREFDatatypeValidator.IDREF_CHECKID,
      setDatatypeObject: (data: unknown): void => {
        fLists = data;
      },
    };
  })();
  /** XMLValidator$3 */
  private fValidateEntity: StateMessageDatatype = (() => {
    let fData: unknown = null;
    return {
      getDatatypeObject: (): unknown => fData,
      getDatatypeState: (): number => ENTITYDatatypeValidator.ENTITY_VALIDATE,
      setDatatypeObject: (data: unknown): void => {
        fData = data;
      },
    };
  })();

  private fStringPool: StringPool;
  private fValidating = false;
  private fInElementContent = false;
  private fStandaloneReader = -1;
  private fValidationEnabled = false;
  private fDynamicValidation = false;
  private fSchemaValidation = true;
  private fSchemaValidationFullChecking = false;
  private fValidationEnabledByDynamic = false;
  private fDynamicDisabledByValidation = false;
  private fLoadDTDGrammar = true;
  private fNormalizeContents = false;
  private fLocationUriPairs = new JavaHashtable<string, string>(10);
  private fExternalSchemas: string | null = null;
  private fExternalNoNamespaceSchema: string | null = null;
  private fSchemaGrammarParser: DOMParser | null = null;
  private fErrorReporter: XMLErrorReporter;
  private fEntityHandler: DefaultEntityHandler;
  private fCurrentElement = new QName();
  private fContentLeafStack: (ContentLeafNameTypeVector | null)[] = new Array<ContentLeafNameTypeVector | null>(8).fill(null);
  private fContentModelStack: (XMLContentModel | null)[] = new Array<XMLContentModel | null>(8).fill(null);
  private fContentModelStateStack: number[] = new Array<number>(8).fill(0);
  private fContentModelEleCount: number[] = new Array<number>(8).fill(0);
  private fValidationFlagStack: number[] = new Array<number>(8).fill(0);
  private fScopeStack: number[] = new Array<number>(8).fill(0);
  private fGrammarNameSpaceIndexStack: number[] = new Array<number>(8).fill(0);
  private fElementEntityStack: number[] = new Array<number>(8).fill(0);
  private fElementIndexStack: number[] = new Array<number>(8).fill(0);
  private fContentSpecTypeStack: number[] = new Array<number>(8).fill(0);
  private fElementQNamePartsStack: (QName | null)[] = new Array<QName | null>(sizeQNameParts).fill(null);
  private fElementChildren: (QName | null)[] = new Array<QName | null>(32).fill(null);
  private fElementChildrenLength = 0;
  private fElementChildrenOffsetStack: number[] = new Array<number>(32).fill(0);
  private fElementDepth = -1;
  private fNamespacesEnabled = false;
  private fNamespacesScope: NamespacesScope | null = null;
  private fNamespacesPrefix = -1;
  private fRootElement = new QName();
  private fAttrListHandle = -1;
  private fCurrentElementEntity = -1;
  private fCurrentElementIndex = -1;
  private fCurrentContentSpecType = -1;
  private fSeenDoctypeDecl = false;
  private fCurrentScope = TOP_LEVEL_SCOPE;
  private fCurrentSchemaURI = EMPTY_STRING;
  private fEmptyURI = EMPTY_STRING;
  private fXsiPrefix = -1;
  private fXsiURI = -2;
  private fXsiTypeAttValue = -1;
  private fXsiTypeValidator: DatatypeValidator | null = null;
  private fNil = false;
  private fGrammar: Grammar | null = null;
  private fGrammarNameSpaceIndex = EMPTY_STRING;
  private fGrammarResolver: GrammarResolverImpl | null = null;
  private fDocumentScanner: XMLDocumentScanner;
  private fCalledStartDocument = false;
  private fDocumentHandler: XMLDocumentHandler | null = null;
  private fDTDHandler: DTDHandler | null = null;
  private fSeenRootElement = false;
  private fAttrList: XMLAttrList;
  private fXMLLang = -1;
  /** LocatorImpl fAttrNameLocator (Java line 327): never reset, so a reused parser refills the same one */
  private fAttrNameLocator: LocatorImpl | null = null;
  private fCheckedForSchema = false;
  private fSendCharDataAsCharArray = false;
  private fBufferDatatype = false;
  /** StringBuffer fDatatypeBuffer */
  private fDatatypeBuffer = "";
  private fTempQName = new QName();
  private fTempAttDecl = new XMLAttributeDecl();
  private fTempElementDecl = new XMLElementDecl();
  private fGrammarIsDTDGrammar = false;
  private fGrammarIsSchemaGrammar = false;
  private fNeedValidationOff = false;
  private fCurrentDV: DatatypeValidator | null = null;
  private fFirstChunk = true;
  private fTrailing = false;
  private fWhiteSpace = DV.COLLAPSE;
  /** StringBuffer fNormalizedStr / fUnnormalizedStr */
  private fNormalizedStr = "";
  private fUnnormalizedStr = "";
  private fCDATASymbol = -1;
  private fIDSymbol = -1;
  private fIDREFSymbol = -1;
  private fIDREFSSymbol = -1;
  private fENTITYSymbol = -1;
  private fENTITIESSymbol = -1;
  private fNMTOKENSymbol = -1;
  private fNMTOKENSSymbol = -1;
  private fNOTATIONSymbol = -1;
  private fDataTypeReg: DatatypeValidatorFactoryImpl | null = null;
  private fValIDRef: DatatypeValidator | null = null;
  protected fMatcherStack = new XPathMatcherStack();
  protected fValueStoreCache = new ValueStoreCache();
  protected fSGComparator: SubstitutionGroupComparator | null = null;

  constructor(stringPool: StringPool, errorReporter: XMLErrorReporter, entityHandler: DefaultEntityHandler, documentScanner: XMLDocumentScanner) {
    this.fStringPool = stringPool;
    this.fErrorReporter = errorReporter;
    this.fEntityHandler = entityHandler;
    this.fDocumentScanner = documentScanner;
    this.fValidateEntity.setDatatypeObject([entityHandler, stringPool]);
    this.fValidateIDRef.setDatatypeObject(this.fIdREFDefs);
    this.fCheckIDRef.setDatatypeObject([this.fIdDefs, this.fIdREFDefs]);
    this.fEmptyURI = this.fStringPool.addSymbol("");
    this.fXsiURI = this.fStringPool.addSymbol(SchemaSymbols.URI_XSI);
    this.fAttrList = new XMLAttrList(this.fStringPool);
    entityHandler.setEventHandler(this);
    entityHandler.setCharDataHandler(this);
    this.fDocumentScanner.setEventHandler(this);
    for (let i = 0; i < sizeQNameParts; i++) {
      this.fElementQNamePartsStack[i] = new QName();
    }
    this.init();
  }

  setGrammarResolver(grammarResolver: GrammarResolverImpl): void {
    this.fGrammarResolver = grammarResolver;
  }

  initHandlers(sendCharDataAsCharArray: boolean, docHandler: XMLDocumentHandler, dtdHandler: DTDHandler): void {
    this.fSendCharDataAsCharArray = sendCharDataAsCharArray;
    this.fEntityHandler.setSendCharDataAsCharArray(this.fSendCharDataAsCharArray);
    this.fDocumentHandler = docHandler;
    this.fDTDHandler = dtdHandler;
  }

  resetOrCopy(stringPool: StringPool): void {
    this.fAttrList = new XMLAttrList(stringPool);
    this.resetCommon(stringPool);
  }

  setValidationEnabled(flag: boolean): void {
    this.fValidationEnabled = flag;
    this.fValidationEnabledByDynamic = false;
    if (this.fValidationEnabled) {
      if (this.fDynamicDisabledByValidation) {
        this.fDynamicValidation = true;
        this.fDynamicDisabledByValidation = false;
      }
    } else if (this.fDynamicValidation) {
      this.fDynamicValidation = false;
      this.fDynamicDisabledByValidation = true;
    }
    this.fValidating = this.fValidationEnabled;
    if (this.fValidating) {
      this.initDataTypeValidators();
    }
  }

  setSchemaValidationEnabled(flag: boolean): void {
    this.fSchemaValidation = flag;
  }

  getSchemaFullCheckingEnabled(): boolean {
    return this.fSchemaValidationFullChecking;
  }

  setNamespacesEnabled(flag: boolean): void {
    this.fNamespacesEnabled = flag;
  }
  getNamespacesEnabled(): boolean {
    return this.fNamespacesEnabled;
  }

  private docHandler(): XMLDocumentHandler {
    return this.fDocumentHandler ?? npe("XMLValidator.fDocumentHandler");
  }
  private scope(): NamespacesScope {
    return this.fNamespacesScope ?? npe("XMLValidator.fNamespacesScope");
  }
  private grammar(): Grammar {
    return this.fGrammar ?? npe("XMLValidator.fGrammar");
  }
  private resolver(): GrammarResolverImpl {
    return this.fGrammarResolver ?? npe("XMLValidator.fGrammarResolver");
  }
  private schemaGrammar(): SchemaGrammar {
    const g = this.grammar();
    if (!(g instanceof SchemaGrammar)) throwJava("ClassCastException", "org.apache.xerces.validators.dtd.DTDGrammar cannot be cast to org.apache.xerces.validators.schema.SchemaGrammar");
    return g;
  }
  private str(index: number): string | null {
    return this.fStringPool.toString(index);
  }
  /**
   * getLocatorImpl(LocatorImpl) (Java line 1983): a snapshot of where the parser is now, in a new
   * LocatorImpl or refilled into the given one (public and system ids are copied too in the Java; nothing
   * here reads them).
   */
  private getLocatorImpl(fillin: LocatorImpl | null): LocatorImpl {
    const here = this.fErrorReporter.getLocator();
    if (fillin === null) return new LocatorImpl(here);
    fillin.setLineNumber(here.getLineNumber());
    fillin.setColumnNumber(here.getColumnNumber());
    return fillin;
  }
  /** String.valueOf(s) in a concatenation: null prints as "null" */
  private cat(index: number): string {
    return String(this.fStringPool.toString(index));
  }

  // ---- DefaultEntityHandler.EventHandler ----

  startEntityReference(entityName: number, entityType: number, entityContext: number): void {
    this.docHandler().startEntityReference(entityName, entityType, entityContext);
  }
  endEntityReference(entityName: number, entityType: number, entityContext: number): void {
    this.docHandler().endEntityReference(entityName, entityType, entityContext);
  }
  sendEndOfInputNotifications(entityName: number, moreToFollow: boolean): void {
    this.fDocumentScanner.endOfInput(entityName, moreToFollow);
    // fScanningDTD is never set (the DTD importer belongs to grammar access)
  }
  sendReaderChangeNotifications(reader: EntityReader | null, readerId: number): void {
    this.fDocumentScanner.readerChange(reader, readerId);
  }
  externalEntityStandaloneCheck(): boolean {
    return this.fStandaloneReader !== -1 && this.fValidating;
  }
  getValidating(): boolean {
    return this.fValidating;
  }

  private normalizeValue(unNormalizedValue: string): string {
    this.fUnnormalizedStr = unNormalizedValue;
    this.normalizeWhitespace(this.fUnnormalizedStr, this.fWhiteSpace === DV.COLLAPSE);
    return this.fNormalizedStr;
  }

  /** normalizeWhitespace(StringBuffer, boolean): the result goes to fNormalizedStr */
  private normalizeWhitespace(chars: string, collapse: boolean): number {
    const length = this.fUnnormalizedStr.length;
    let out = "";
    let skipSpace = collapse;
    let sawNonWS = false;
    let leading = 0;
    let trailing = 0;
    for (let i = 0; i < length; i++) {
      const c = chars.charCodeAt(i);
      if (c === 0x20 || c === 0x0d || c === 0x0a || c === 0x09) {
        if (!skipSpace) {
          out += " ";
          skipSpace = collapse;
        }
        if (!sawNonWS) {
          leading = 1;
        }
      } else {
        out += chars[i]!;
        skipSpace = false;
        sawNonWS = true;
      }
    }
    if (skipSpace) {
      const c = out.length;
      if (c !== 0) {
        out = out.substring(0, c - 1);
        trailing = 2;
      } else if (leading !== 0 && !sawNonWS) {
        trailing = 2;
      }
    }
    this.fNormalizedStr = out;
    return collapse ? leading + trailing : 0;
  }

  // ---- XMLEntityHandler.CharDataHandler ----

  processCharacters(data: number): void {
    if (this.fValidating) {
      if (this.fInElementContent || this.fCurrentContentSpecType === XMLElementDecl.TYPE_EMPTY) {
        this.charDataInContent();
      }
      if (this.fBufferDatatype) {
        this.grammar().getElementDecl(this.fCurrentElementIndex, this.fTempElementDecl);
        this.fCurrentDV = this.fTempElementDecl.datatypeValidator;
        if (this.fXsiTypeValidator !== null) {
          this.fCurrentDV = this.fXsiTypeValidator;
          this.fXsiTypeValidator = null;
        }
        if (this.fCurrentDV !== null) {
          this.fWhiteSpace = this.fCurrentDV.getWSFacet();
        }
        if (!this.fNormalizeContents || this.fWhiteSpace === DV.PRESERVE) {
          this.fDatatypeBuffer += String(this.str(data));
        } else {
          throw new XercesNotModeled("XMLValidator.processCharacters with content normalization on");
        }
      }
    }
    // fMatcherStack.getMatcherCount() is 0
    this.docHandler().characters(data);
  }

  processWhitespace(data: number): void {
    if (this.fInElementContent) {
      if (this.fStandaloneReader !== -1 && this.fValidating && this.getElementDeclIsExternal(this.fCurrentElementIndex)) {
        this.reportRecoverableXMLError_II(XM.MSG_WHITE_SPACE_IN_ELEMENT_CONTENT_WHEN_STANDALONE, XM.VC_STANDALONE_DOCUMENT_DECLARATION);
      }
      this.docHandler().ignorableWhitespace(data);
    } else {
      if (this.fCurrentContentSpecType === XMLElementDecl.TYPE_EMPTY) {
        this.charDataInContent();
      }
      // no matchers
      if (this.fGrammar !== null && this.fValidating) {
        this.fGrammar.getElementDecl(this.fCurrentElementIndex, this.fTempElementDecl);
        this.fCurrentDV = this.fTempElementDecl.datatypeValidator;
        if (this.fXsiTypeValidator !== null) {
          this.fCurrentDV = this.fXsiTypeValidator;
          this.fXsiTypeValidator = null;
        }
        if (this.fCurrentDV !== null) {
          this.fWhiteSpace = this.fCurrentDV.getWSFacet();
        }
        if (this.fWhiteSpace === DV.PRESERVE) {
          this.fDatatypeBuffer += String(this.str(data));
        }
      }
      this.docHandler().characters(data);
    }
  }

  // ---- XMLDocumentScanner.EventHandler ----

  callStartDocument(): void {
    if (!this.fCalledStartDocument) {
      this.docHandler().startDocument();
      this.fCalledStartDocument = true;
      if (this.fValidating) {
        this.fValueStoreCache.startDocument();
      }
    }
  }

  callEndDocument(): void {
    if (this.fCalledStartDocument) {
      if (this.fValidating) {
        this.fValueStoreCache.endDocument();
      }
      this.docHandler().endDocument();
    }
  }

  callXMLDecl(version: number, encoding: number, standalone: number): void {
    this.docHandler().xmlDecl(version, encoding, standalone);
  }

  callStandaloneIsYes(): void {
    this.fStandaloneReader = this.fEntityHandler.getReaderId();
  }

  callTextDecl(version: number, encoding: number): void {
    this.docHandler().textDecl(version, encoding);
  }

  element(_element: QName): void {
    this.fAttrListHandle = -1;
  }

  attribute(_element: QName, attrName: QName, attrValue: number): boolean {
    if (this.fAttrListHandle === -1) {
      this.fAttrListHandle = this.fAttrList.startAttrList();
    }
    return this.fAttrList.addAttr(attrName, attrValue, this.fCDATASymbol, true, true) === -1;
  }

  private reportDuplicateAttributes(element: QName): void {
    const dupAttrs = this.fAttrList.endAttrList();
    if (dupAttrs !== null) {
      const args: (string | null)[] = [this.str(element.rawname), null];
      for (let i = 0; i < dupAttrs.length; i++) {
        args[1] = this.str(dupAttrs[i]!);
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XMLNS_DOMAIN, XM.MSG_ATTRIBUTE_NOT_UNIQUE, XM.WFC_UNIQUE_ATT_SPEC, [...args], EH.ERRORTYPE_RECOVERABLE_ERROR);
      }
    }
  }

  callStartElement(element: QName): void {
    if (!this.fSeenRootElement) {
      this.rootElementSpecified(element);
      // fStringPool.resetShuffleCount(): bookkeeping for the pool's internal shuffling, not observable
    }
    if (this.fGrammar !== null && this.fGrammarIsDTDGrammar) {
      this.fAttrListHandle = this.addDTDDefaultAttributes(element, this.fAttrList, this.fAttrListHandle, this.fValidating, this.fStandaloneReader !== -1);
    }
    this.fCheckedForSchema = true;
    if (this.fNamespacesEnabled) {
      this.bindNamespacesToElementAndAttributes(element, this.fAttrList);
    }
    if (this.fDynamicValidation && this.fGrammar === null) {
      this.fValidating = false;
    }
    if (!this.fSeenRootElement) {
      this.fSeenRootElement = true;
    }
    this.validateElementAndAttributes(element, this.fAttrList);
    if (this.fAttrListHandle !== -1) {
      this.reportDuplicateAttributes(element);
    }
    if (this.fValidating && this.fGrammar !== null && this.fGrammarIsSchemaGrammar) {
      this.fValueStoreCache.startElement();
      this.fMatcherStack.pushContext();
      const eindex = this.fGrammar.getElementDeclIndex_QI(element, -1);
      if (eindex !== -1) {
        this.fGrammar.getElementDecl(eindex, this.fTempElementDecl);
        this.fValueStoreCache.initValueStoresFor(this.fTempElementDecl);
        // unique/key/keyRef are empty (initValueStoresFor refuses otherwise): no selectors to activate
      }
      // fMatcherStack.getMatcherCount() is 0
    }
    this.docHandler().startElement(element, this.fAttrList, this.fAttrListHandle);
    this.fElementDepth++;
    this.fAttrListHandle = -1;
    if (this.fValidating) {
      if (this.fElementChildrenOffsetStack.length <= this.fElementDepth) {
        const newarray = new Array<number>(this.fElementChildrenOffsetStack.length * 2).fill(0);
        for (let i = 0; i < this.fElementChildrenOffsetStack.length; i++) newarray[i] = this.fElementChildrenOffsetStack[i]!;
        this.fElementChildrenOffsetStack = newarray;
      }
      this.fElementChildrenOffsetStack[this.fElementDepth] = this.fElementChildrenLength;
      if (this.fElementChildren.length <= this.fElementChildrenLength) {
        const newarray = new Array<QName | null>(this.fElementChildrenLength * 2).fill(null);
        for (let i = 0; i < this.fElementChildren.length; i++) newarray[i] = this.fElementChildren[i]!;
        this.fElementChildren = newarray;
      }
      let qname = this.fElementChildren[this.fElementChildrenLength] ?? null;
      if (qname === null) {
        for (let i = this.fElementChildrenLength; i < this.fElementChildren.length; i++) {
          this.fElementChildren[i] = new QName();
        }
        qname = this.fElementChildren[this.fElementChildrenLength]!;
      }
      qname.setQName(element);
      this.fElementChildrenLength++;
    }
    this.ensureStackCapacity(this.fElementDepth);
    this.fCurrentElement.setQName(element);
    this.fCurrentElementEntity = this.fEntityHandler.getReaderId();
    this.fElementQNamePartsStack[this.fElementDepth]!.setQName(this.fCurrentElement);
    this.fElementEntityStack[this.fElementDepth] = this.fCurrentElementEntity;
    this.fElementIndexStack[this.fElementDepth] = this.fCurrentElementIndex;
    this.fContentSpecTypeStack[this.fElementDepth] = this.fCurrentContentSpecType;
    if (this.fNeedValidationOff) {
      this.fValidating = false;
      this.fNeedValidationOff = false;
    }
    if (this.fValidating && this.fGrammarIsSchemaGrammar) {
      this.pushContentLeafStack();
    } else {
      this.fContentModelStateStack[this.fElementDepth] = -2;
    }
    this.fValidationFlagStack[this.fElementDepth] = this.fValidating ? 0 : -1;
    this.fScopeStack[this.fElementDepth] = this.fCurrentScope;
    this.fGrammarNameSpaceIndexStack[this.fElementDepth] = this.fGrammarNameSpaceIndex;
  }

  private pushContentLeafStack(): void {
    const contentType = this.getContentSpecType(this.fCurrentElementIndex);
    if (contentType === XMLElementDecl.TYPE_CHILDREN || contentType === XMLElementDecl.TYPE_MIXED_COMPLEX) {
      const cm = this.getElementContentModel(this.fCurrentElementIndex);
      const cv = (cm ?? npe("XMLValidator.pushContentLeafStack: content model")).getContentLeafNameTypeVector();
      if (cm !== null) {
        this.fContentLeafStack[this.fElementDepth] = cv;
        this.fContentModelStack[this.fElementDepth] = cm;
        if (cm instanceof DFAContentModel && cv !== null) this.fContentModelStateStack[this.fElementDepth] = 0;
        else this.fContentModelStateStack[this.fElementDepth] = -2;
        this.fContentModelEleCount[this.fElementDepth] = 0;
      }
    } else {
      this.fContentModelStateStack[this.fElementDepth] = -2;
    }
  }

  /** the Java doubles every stack when the depth reaches the QName stack's length */
  private ensureStackCapacity(newElementDepth: number): void {
    if (newElementDepth === this.fElementQNamePartsStack.length) {
      const grow = <T>(a: T[], fill: T): T[] => {
        const b = new Array<T>(newElementDepth * 2).fill(fill);
        for (let i = 0; i < newElementDepth; i++) b[i] = a[i]!;
        return b;
      };
      this.fScopeStack = grow(this.fScopeStack, 0);
      this.fGrammarNameSpaceIndexStack = grow(this.fGrammarNameSpaceIndexStack, 0);
      this.fElementQNamePartsStack = grow<QName | null>(this.fElementQNamePartsStack, null);
      if (this.fElementQNamePartsStack[newElementDepth] === null) {
        for (let i = newElementDepth; i < this.fElementQNamePartsStack.length; i++) {
          this.fElementQNamePartsStack[i] = new QName();
        }
      }
      this.fElementEntityStack = grow(this.fElementEntityStack, 0);
      this.fElementIndexStack = grow(this.fElementIndexStack, 0);
      this.fContentSpecTypeStack = grow(this.fContentSpecTypeStack, 0);
      this.fValidationFlagStack = grow(this.fValidationFlagStack, 0);
      this.fContentLeafStack = grow<ContentLeafNameTypeVector | null>(this.fContentLeafStack, null);
      this.fContentModelStack = grow<XMLContentModel | null>(this.fContentModelStack, null);
      this.fContentModelStateStack = grow(this.fContentModelStateStack, 0);
      this.fContentModelEleCount = grow(this.fContentModelEleCount, 0);
    }
  }

  callEndElement(readerId: number): void {
    const elementType = this.fCurrentElement.rawname;
    if (this.fCurrentElementEntity !== readerId) {
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_ELEMENT_ENTITY_MISMATCH, XM.P78_NOT_WELLFORMED,
        [this.str(elementType)], EH.ERRORTYPE_FATAL_ERROR);
    }
    this.fElementDepth--;
    if (this.fValidating) {
      const elementIndex = this.fCurrentElementIndex;
      if (elementIndex !== -1 && this.fCurrentContentSpecType !== -1) {
        const children = this.fElementChildren;
        const childrenOffset = this.fElementChildrenOffsetStack[this.fElementDepth + 1]! + 1;
        const childrenLength = this.fElementChildrenLength - childrenOffset;
        const result = this.checkContent(elementIndex, children, childrenOffset, childrenLength);
        this.fCurrentDV = null;
        if (result !== -1) {
          const majorCode = result !== childrenLength ? XM.MSG_CONTENT_INVALID : XM.MSG_CONTENT_INCOMPLETE;
          this.grammar().getElementDecl(elementIndex, this.fTempElementDecl);
          if (this.fTempElementDecl.type === XMLElementDecl.TYPE_EMPTY) {
            this.reportRecoverableXMLError_IISS(majorCode, 0, this.str(elementType), "EMPTY");
          } else {
            this.reportRecoverableXMLError_IISS(majorCode, 0, this.str(elementType),
              XMLContentSpec.toString_OOI(this.grammar(), this.fStringPool, this.fTempElementDecl.contentSpecIndex));
          }
        }
      }
      this.fElementChildrenLength = this.fElementChildrenOffsetStack[this.fElementDepth + 1]! + 1;
      if (this.fGrammarIsSchemaGrammar) {
        // no matchers: the endElement loops run zero times
        if (this.fMatcherStack.size() > 0) {
          this.fMatcherStack.popContext();
        }
        this.fValueStoreCache.endElement();
      }
    }
    this.docHandler().endElement(this.fCurrentElement);
    if (this.fNamespacesEnabled) {
      this.scope().decreaseDepth();
    }
    if (this.fElementDepth < -1) {
      throwJava("RuntimeException", "FWK008 Element stack underflow");
    }
    if (this.fElementDepth < 0) {
      this.fCurrentElement.clear();
      this.fCurrentElementEntity = -1;
      this.fCurrentElementIndex = -1;
      this.fCurrentContentSpecType = -1;
      this.fInElementContent = false;
      if (this.fValidating) {
        try {
          (this.fValIDRef ?? npe("XMLValidator.fValIDRef")).validate(null, this.fCheckIDRef);
          this.fIdDefs.clear();
          this.fIdREFDefs.clear();
        } catch (ex) {
          if (!isIDVE(ex)) throw ex;
          this.reportRecoverableXMLError_IIS(ex.getMajorCode(), ex.getMinorCode(), ex.javaMessage);
        }
      }
      return;
    }
    this.fCurrentElement.prefix = -1;
    const parts = this.fElementQNamePartsStack[this.fElementDepth]!;
    if (this.fNamespacesEnabled) {
      this.fCurrentElement.localpart = parts.localpart;
    } else {
      this.fCurrentElement.localpart = parts.rawname;
    }
    this.fCurrentElement.rawname = parts.rawname;
    this.fCurrentElement.uri = parts.uri;
    this.fCurrentElement.prefix = parts.prefix;
    this.fCurrentElementEntity = this.fElementEntityStack[this.fElementDepth]!;
    this.fCurrentElementIndex = this.fElementIndexStack[this.fElementDepth]!;
    this.fCurrentContentSpecType = this.fContentSpecTypeStack[this.fElementDepth]!;
    this.fValidating = this.fValidationFlagStack[this.fElementDepth] === 0;
    this.fCurrentScope = this.fScopeStack[this.fElementDepth]!;
    if (this.fGrammarNameSpaceIndex !== this.fGrammarNameSpaceIndexStack[this.fElementDepth]) {
      this.fGrammarNameSpaceIndex = this.fGrammarNameSpaceIndexStack[this.fElementDepth]!;
      if (this.fValidating && this.fGrammarIsSchemaGrammar) {
        if (this.fGrammarNameSpaceIndex < EMPTY_STRING) {
          this.fGrammar = null;
          this.fGrammarIsSchemaGrammar = false;
          this.fGrammarIsDTDGrammar = false;
        } else if (!this.switchGrammar(this.fGrammarNameSpaceIndex)) {
          this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
            "Grammar with uri: " + this.cat(this.fGrammarNameSpaceIndex) +
            " , can not be found; possible mismatch between instance document's namespace and that of schema");
        }
      }
    }
    if (this.fValidating) {
      this.fBufferDatatype = false;
    }
    this.fInElementContent = this.fCurrentContentSpecType === XMLElementDecl.TYPE_CHILDREN;
  }

  callStartCDATA(): void {
    if (this.fValidating && this.fInElementContent) {
      this.charDataInContent();
    }
    this.docHandler().startCDATA();
  }

  callEndCDATA(): void {
    this.docHandler().endCDATA();
  }

  callCharacters(ch: number): void {
    let count: number;
    let text: string;
    if (ch < 0x10000) {
      count = 1;
      text = String.fromCharCode(ch & 0xffff);
    } else {
      count = 2;
      text = String.fromCharCode((((ch - 0x00010000) >> 10) + 0xd800) & 0xffff, (((ch - 0x00010000) & 0x3ff) + 0xdc00) & 0xffff);
    }
    if (this.fValidating && (this.fInElementContent || this.fCurrentContentSpecType === XMLElementDecl.TYPE_EMPTY)) {
      this.charDataInContent();
    }
    if (this.fValidating) {
      if (this.fBufferDatatype) {
        // fDatatypeBuffer.append(fCharRefData, 0, 1): only the first char unit, even for a surrogate pair
        this.fDatatypeBuffer += text[0]!;
      }
    }
    if (this.fSendCharDataAsCharArray) {
      throw new XercesNotModeled("XMLDocumentHandler.characters(char[]) (sendCharDataAsCharArray)");
    } else {
      const index = this.fStringPool.addString(text.substring(0, count));
      this.docHandler().characters(index);
    }
  }

  callProcessingInstruction(target: number, data: number): void {
    this.docHandler().processingInstruction(target, data);
  }

  callComment(comment: number): void {
    this.docHandler().comment(comment);
  }

  // ---- NamespacesScope.NamespacesHandler ----

  startNamespaceDeclScope(prefix: number, uri: number): void {
    this.docHandler().startNamespaceDeclScope(prefix, uri);
  }

  endNamespaceDeclScope(prefix: number): void {
    this.docHandler().endNamespaceDeclScope(prefix);
  }

  setRootElementType(rootElement: QName): void {
    this.fRootElement.setQName(rootElement);
  }

  private getElementDeclIsExternal(_elementIndex: number): boolean {
    // the Java returns false before reaching its DTD branch
    return false;
  }

  getContentSpecType(elementIndex: number): number {
    let contentSpecType = -1;
    if (elementIndex > -1) {
      if (this.grammar().getElementDecl(elementIndex, this.fTempElementDecl)) {
        contentSpecType = this.fTempElementDecl.type;
      }
    }
    return contentSpecType;
  }

  protected reportRecoverableXMLError_II(majorCode: number, minorCode: number): void {
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, null, EH.ERRORTYPE_RECOVERABLE_ERROR);
  }

  protected reportRecoverableXMLError_III(majorCode: number, minorCode: number, stringIndex1: number): void {
    const args = [this.str(stringIndex1)];
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
  }

  protected reportRecoverableXMLError_IIS(majorCode: number, minorCode: number, string1: string | null): void {
    const args = [string1];
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
  }

  protected reportRecoverableXMLError_IISS(majorCode: number, minorCode: number, string1: string | null, string2: string | null): void {
    const args = [string1, string2];
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
  }

  private poolReset(): void {
    if (this.fValidating) {
      this.fIdDefs.clear();
      this.fIdREFDefs.clear();
    }
  }

  private resetCommon(stringPool: StringPool): void {
    this.fStringPool = stringPool;
    this.fValidateEntity.setDatatypeObject([this.fEntityHandler, stringPool]);
    this.fValidating = this.fValidationEnabled;
    this.fValidationEnabledByDynamic = false;
    this.fDynamicDisabledByValidation = false;
    this.fNormalizeContents = false;
    this.poolReset();
    this.fCalledStartDocument = false;
    this.fStandaloneReader = -1;
    this.fElementChildrenLength = 0;
    this.fElementDepth = -1;
    this.fSeenRootElement = false;
    this.fSeenDoctypeDecl = false;
    this.fNamespacesScope = null;
    this.fNamespacesPrefix = -1;
    this.fRootElement.clear();
    this.fAttrListHandle = -1;
    this.fCheckedForSchema = false;
    this.fCurrentScope = TOP_LEVEL_SCOPE;
    this.fCurrentSchemaURI = EMPTY_STRING;
    this.fEmptyURI = EMPTY_STRING;
    this.fXsiPrefix = -1;
    this.fXsiTypeValidator = null;
    this.fNil = false;
    this.fGrammar = null;
    this.fGrammarNameSpaceIndex = EMPTY_STRING;
    this.fSGComparator = null;
    this.fGrammarIsDTDGrammar = false;
    this.fGrammarIsSchemaGrammar = false;
    this.fCurrentDV = null;
    this.fFirstChunk = true;
    this.fTrailing = false;
    this.fWhiteSpace = DV.COLLAPSE;
    this.fMatcherStack.clear();
    // UPACheckedGrammarURIs.clear(): only schema full checking fills it
    this.init();
  }

  private init(): void {
    this.fEmptyURI = this.fStringPool.addSymbol("");
    this.fXsiURI = this.fStringPool.addSymbol(SchemaSymbols.URI_XSI);
    this.fStringPool.addSymbol("EMPTY");
    this.fStringPool.addSymbol("ANY");
    this.fStringPool.addSymbol("MIXED");
    this.fStringPool.addSymbol("CHILDREN");
    this.fCDATASymbol = this.fStringPool.addSymbol("CDATA");
    this.fIDSymbol = this.fStringPool.addSymbol("ID");
    this.fIDREFSymbol = this.fStringPool.addSymbol("IDREF");
    this.fIDREFSSymbol = this.fStringPool.addSymbol("IDREFS");
    this.fENTITYSymbol = this.fStringPool.addSymbol("ENTITY");
    this.fENTITIESSymbol = this.fStringPool.addSymbol("ENTITIES");
    this.fNMTOKENSymbol = this.fStringPool.addSymbol("NMTOKEN");
    this.fNMTOKENSSymbol = this.fStringPool.addSymbol("NMTOKENS");
    this.fNOTATIONSymbol = this.fStringPool.addSymbol("NOTATION");
    this.fStringPool.addSymbol("ENUMERATION");
    this.fStringPool.addSymbol("#REQUIRED");
    this.fStringPool.addSymbol("#FIXED");
    this.fStringPool.addSymbol("<<datatype>>");
    this.fStringPool.addSymbol("<<CMNODE_EPSILON>>");
    this.fXMLLang = this.fStringPool.addSymbol("xml:lang");
  }

  private initDataTypeValidators(): void {
    if (this.fGrammarResolver !== null) {
      this.fDataTypeReg = this.fGrammarResolver.getDatatypeRegistry() as DatatypeValidatorFactoryImpl;
      this.fDataTypeReg.initializeDTDRegistry();
    }
    if (this.fDataTypeReg !== null) {
      // fValID, fValIDRefs, fValENTITY, fValENTITIES, fValNMTOKEN(S), fValNOTATION are read only by the DTD
      // attribute validation, which is not translated; the lookups have no side effects
      this.fValIDRef = this.fDataTypeReg.getDatatypeValidator("IDREF");
    }
  }

  private addDefaultAttributes(elementIndex: number, attrList: XMLAttrList, attrIndex: number, validationEnabled: boolean, standalone: boolean): number {
    const grammar = this.grammar();
    grammar.getElementDecl(elementIndex, this.fTempElementDecl);
    const elementNameIndex = this.fTempElementDecl.name.localpart;
    let attlistIndex = grammar.getFirstAttributeDeclIndex(elementIndex);
    const firstCheck = attrIndex;
    let lastCheck = -1;
    while (attlistIndex !== -1) {
      grammar.getAttributeDecl(attlistIndex, this.fTempAttDecl);
      const attPrefix = this.fTempAttDecl.name.prefix;
      const attName = this.fTempAttDecl.name.localpart;
      const attType = this.attributeTypeName(this.fTempAttDecl);
      const attDefType = this.fTempAttDecl.defaultType;
      let attValue = -1;
      if (this.fTempAttDecl.defaultValue !== null) {
        attValue = this.fStringPool.addSymbol(this.fTempAttDecl.defaultValue);
      }
      let specified = false;
      const required = (attDefType & XMLAttributeDecl.DEFAULT_TYPE_REQUIRED) > 0;
      const prohibited = (attDefType & XMLAttributeDecl.DEFAULT_TYPE_PROHIBITED) > 0;
      if (firstCheck !== -1) {
        const cdata = attType === this.fCDATASymbol;
        if (!cdata || required || prohibited || attValue !== -1) {
          let i = attrList.getFirstAttr(firstCheck);
          while (i !== -1 && (lastCheck === -1 || i <= lastCheck)) {
            if ((this.fGrammarIsDTDGrammar && attrList.getAttrName(i) === this.fTempAttDecl.name.rawname) ||
                (this.fStringPool.equalNames(attrList.getAttrLocalpart(i), attName) &&
                 this.fStringPool.equalNames(attrList.getAttrURI(i), this.fTempAttDecl.name.uri))) {
              if (prohibited && validationEnabled) {
                const args = [this.str(elementNameIndex), this.str(attName)];
                this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), SCHEMA_DOMAIN, SM.ProhibitedAttributePresent, SM.MSG_NONE, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
              }
              specified = true;
              break;
            }
            i = attrList.getNextAttr(i);
          }
        }
      }
      if (!specified) {
        if (required) {
          if (validationEnabled) {
            const args = [this.str(elementNameIndex), this.str(attName)];
            this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_REQUIRED_ATTRIBUTE_NOT_SPECIFIED, XM.VC_REQUIRED_ATTRIBUTE, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
          }
        } else if (attValue !== -1) {
          if (validationEnabled && standalone) {
            if (this.fGrammarIsDTDGrammar) {
              throw new XercesNotModeled("XMLValidator.addDefaultAttributes: DTDGrammar.getAttributeDeclIsExternal");
            }
          }
          if (validationEnabled) {
            this.validateUsingDV(this.fTempAttDecl.datatypeValidator, this.str(attValue), true);
          }
          if (attrIndex === -1) {
            attrIndex = attrList.startAttrList();
          }
          this.fTempQName.setValues(attPrefix, attName, attName, this.fTempAttDecl.name.uri);
          const newAttr = attrList.addAttr(this.fTempQName, attValue, attType, false, false);
          if (lastCheck === -1) {
            lastCheck = newAttr;
          }
        }
      }
      attlistIndex = grammar.getNextAttributeDeclIndex(attlistIndex);
    }
    return attrIndex;
  }

  private addDTDDefaultAttributes(element: QName, _attrList: XMLAttrList, attrIndex: number, _validationEnabled: boolean, _standalone: boolean): number {
    const elementIndex = this.grammar().getElementDeclIndex_QI(element, -1);
    if (elementIndex === -1) {
      return attrIndex;
    }

    this.grammar().getElementDecl(elementIndex, this.fTempElementDecl);

    const attlistIndex = this.grammar().getFirstAttributeDeclIndex(elementIndex);
    // Java: int elementNameIndex = fTempElementDecl.name.rawname; int firstCheck = attrIndex; int lastCheck = -1;
    // read only inside the loop below
    while (attlistIndex !== -1) {
      // an attribute declaration needs <!ATTLIST>, which the DTD scanner does not model
      throw new XercesNotModeled("XMLValidator.addDTDDefaultAttributes: an element with declared attributes");
    }
    return attrIndex;
  }

  private getElementContentModel(elementIndex: number): XMLContentModel | null {
    let contentModel: XMLContentModel | null = null;
    if (elementIndex > -1) {
      if (this.grammar().getElementDecl(elementIndex, this.fTempElementDecl)) {
        if (this.fSGComparator === null) {
          this.fSGComparator = new SubstitutionGroupComparator(this.resolver(), this.fStringPool, this.fErrorReporter);
        }
        contentModel = this.grammar().getElementContentModel(elementIndex, this.fSGComparator);
      }
    }
    return contentModel;
  }

  private getAttDefByElementIndex(elementIndex: number, attribute: QName): number {
    if (this.fGrammar !== null && elementIndex > -1) {
      let attDefIndex = this.fGrammar.getFirstAttributeDeclIndex(elementIndex);
      while (attDefIndex !== -1) {
        this.fGrammar.getAttributeDecl(attDefIndex, this.fTempAttDecl);
        if (this.fGrammarIsDTDGrammar) {
          if (this.fTempAttDecl.name.rawname === attribute.rawname) return attDefIndex;
        } else if (this.fTempAttDecl.name.localpart === attribute.localpart && this.fTempAttDecl.name.uri === attribute.uri) {
          return attDefIndex;
        }
        if (this.fGrammarIsSchemaGrammar) {
          if (this.fTempAttDecl.type === XMLAttributeDecl.TYPE_ANY_ANY) {
            return attDefIndex;
          } else if (this.fTempAttDecl.type === XMLAttributeDecl.TYPE_ANY_OTHER) {
            if (attribute.uri !== this.fTempAttDecl.name.uri) {
              return attDefIndex;
            }
          } else if (this.fTempAttDecl.type === XMLAttributeDecl.TYPE_ANY_LIST) {
            throw new XercesNotModeled("XMLValidator.getAttDefByElementIndex: StringPool.stringInList (an anyAttribute namespace list)");
          }
        }
        attDefIndex = this.fGrammar.getNextAttributeDeclIndex(attDefIndex);
      }
    }
    return -1;
  }

  private rootElementSpecified(_rootElement: QName): void {
    if (this.fLoadDTDGrammar) {
      if (this.fGrammar === null) {
        this.fGrammar = this.resolver().getGrammar("");
        if (this.fGrammar !== null) {
          if (this.fGrammar instanceof DTDGrammar) {
            this.fGrammarIsDTDGrammar = true;
            this.fGrammarIsSchemaGrammar = false;
          } else if (this.fGrammar instanceof SchemaGrammar) {
            this.fGrammarIsSchemaGrammar = true;
            this.fGrammarIsDTDGrammar = false;
          }
          this.fGrammarNameSpaceIndex = this.fEmptyURI;
        }
      }
    }
    if (this.fValidating) {
      if (this.fGrammarIsDTDGrammar) {
        throw new XercesNotModeled("XMLValidator.rootElementSpecified: DTDGrammar.getRootElementQName (validating against a DTD)");
      }
    }
    if (this.fNamespacesEnabled) {
      if (this.fNamespacesScope === null) {
        this.fNamespacesScope = new NamespacesScope(this);
        this.fNamespacesPrefix = this.fStringPool.addSymbol("xmlns");
        this.fNamespacesScope.setNamespaceForPrefix(this.fNamespacesPrefix, -1);
        const xmlSymbol = this.fStringPool.addSymbol("xml");
        const xmlNamespace = this.fStringPool.addSymbol("http://www.w3.org/XML/1998/namespace");
        this.fNamespacesScope.setNamespaceForPrefix(xmlSymbol, xmlNamespace);
      }
    }
  }

  private switchGrammar(newGrammarNameSpaceIndex: number): boolean {
    let tempGrammar = this.resolver().getGrammar(this.str(newGrammarNameSpaceIndex) ?? npe("Hashtable.get(null)"));
    if (tempGrammar === null) {
      tempGrammar = this.resolver().getGrammar("");
    }
    if (tempGrammar === null) {
      return false;
    } else {
      this.fGrammar = tempGrammar;
      if (this.fGrammar instanceof DTDGrammar) {
        this.fGrammarIsDTDGrammar = true;
        this.fGrammarIsSchemaGrammar = false;
      } else if (this.fGrammar instanceof SchemaGrammar) {
        this.fGrammarIsSchemaGrammar = true;
        this.fGrammarIsDTDGrammar = false;
      }
      return true;
    }
  }

  private bindNamespacesToElementAndAttributes(element: QName, attrList: XMLAttrList): void {
    const scope = this.scope();
    scope.increaseDepth();
    if (this.fAttrListHandle !== -1 || !this.fSeenRootElement) {
      let index = attrList.getFirstAttr(this.fAttrListHandle);
      while (index !== -1) {
        const attName = attrList.getAttrName(index);
        const attPrefix = attrList.getAttrPrefix(index);
        if (this.fStringPool.equalNames(attName, this.fXMLLang)) {
          // xml:lang: nothing
        } else if (this.fStringPool.equalNames(attName, this.fNamespacesPrefix)) {
          const uri = this.fStringPool.addSymbolForString(attrList.getAttValue(index));
          scope.setNamespaceForPrefix(EMPTY_STRING, uri);
        } else {
          if (attPrefix === this.fNamespacesPrefix) {
            const nsPrefix = attrList.getAttrLocalpart(index);
            const uri = this.fStringPool.addSymbolForString(attrList.getAttValue(index));
            if (uri === EMPTY_STRING) {
              this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XMLNS_DOMAIN, XM.MSG_NAMESPACE_NAME_EMPTY, XM.NC_NAMESPACE_NAME_EMPTY,
                [this.str(nsPrefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
            }
            scope.setNamespaceForPrefix(nsPrefix, uri);
            if (this.fValidating && this.fSchemaValidation) {
              const attrValue = this.str(attrList.getAttValue(index)) ?? npe("XMLValidator: xmlns attribute value");
              if (attrValue === SchemaSymbols.URI_XSI) {
                this.fXsiPrefix = nsPrefix;
              }
            }
          }
        }
        index = attrList.getNextAttr(index);
      }
      if (this.fValidating && this.fSchemaValidation) {
        this.fLocationUriPairs.clear();
        if (!this.fSeenRootElement) {
          if (this.fExternalSchemas !== null && this.fExternalSchemas.length !== 0) {
            this.parseSchemaLocation(this.fExternalSchemas);
          }
          if (this.fExternalNoNamespaceSchema !== null && this.fExternalNoNamespaceSchema.length !== 0) {
            throw new XercesNotModeled("XMLValidator: the external-noNamespaceSchemaLocation property");
          }
          this.parseSchemas();
          this.fLocationUriPairs.clear();
        }
        this.fXsiTypeAttValue = -1;
        this.fNil = false;
        index = attrList.getFirstAttr(this.fAttrListHandle);
        while (index !== -1) {
          const attName = attrList.getAttrName(index);
          const attPrefix = attrList.getAttrPrefix(index);
          if (this.fStringPool.equalNames(attName, this.fNamespacesPrefix)) {
            // xmlns: nothing
          } else {
            if (this.fXsiPrefix !== -1 && attPrefix === this.fXsiPrefix) {
              const localpart = attrList.getAttrLocalpart(index);
              if (localpart === this.fStringPool.addSymbol(SchemaSymbols.XSI_SCHEMALOCACTION)) {
                this.parseSchemaLocation(this.str(attrList.getAttValue(index)) ?? npe("XMLValidator: schemaLocation value"));
              } else if (localpart === this.fStringPool.addSymbol(SchemaSymbols.XSI_NONAMESPACESCHEMALOCACTION)) {
                this.fLocationUriPairs.put(this.str(attrList.getAttValue(index)) ?? npe("XMLValidator: noNamespaceSchemaLocation value"), "");
                if (this.fNamespacesScope !== null) {
                  this.fNamespacesScope.setNamespaceForPrefix(this.fStringPool.addSymbol(""), this.fStringPool.addSymbol(""));
                }
              } else if (localpart === this.fStringPool.addSymbol(SchemaSymbols.XSI_TYPE)) {
                this.fXsiTypeAttValue = attrList.getAttValue(index);
              } else if (localpart === this.fStringPool.addSymbol(SchemaSymbols.ATT_NIL)) {
                this.fNil = (this.str(attrList.getAttValue(index)) ?? npe("XMLValidator: xsi:nil value")) === "true";
              }
            }
          }
          index = attrList.getNextAttr(index);
        }
        this.parseSchemas();
      }
    }
    const prefix = element.prefix !== -1 ? element.prefix : 0;
    const uri = scope.getNamespaceForPrefix(prefix);
    if (element.prefix !== -1 || uri !== EMPTY_STRING) {
      element.uri = uri;
      if (element.uri === EMPTY_STRING) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XMLNS_DOMAIN, XM.MSG_PREFIX_DECLARED, XM.NC_PREFIX_DECLARED,
          [this.str(element.prefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
      }
    }
    if (this.fAttrListHandle !== -1) {
      let index = attrList.getFirstAttr(this.fAttrListHandle);
      while (index !== -1) {
        const attName = attrList.getAttrName(index);
        if (!this.fStringPool.equalNames(attName, this.fNamespacesPrefix)) {
          const attPrefix = attrList.getAttrPrefix(index);
          if (attPrefix !== this.fNamespacesPrefix) {
            if (attPrefix !== -1) {
              const attrUri = scope.getNamespaceForPrefix(attPrefix);
              if (attrUri === -1) {
                this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XMLNS_DOMAIN, XM.MSG_PREFIX_DECLARED, XM.NC_PREFIX_DECLARED,
                  [this.str(attPrefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
              }
              attrList.setAttrURI(index, attrUri);
            }
          }
        }
        index = attrList.getNextAttr(index);
      }
    }
  }

  private parseSchemas(): void {
    const locations = this.fLocationUriPairs.keys();
    for (const location of locations) {
      const uri = this.fLocationUriPairs.get(location);
      this.resolveSchemaGrammar(location, uri);
    }
  }

  private parseSchemaLocation(schemaLocationStr: string): void {
    const tokens = stringTokens(schemaLocationStr, " \n\t\r");
    const tokenTotal = tokens.length;
    if (tokenTotal % 2 !== 0) {
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), SCHEMA_DOMAIN, SM.SchemaLocation, SM.MSG_NONE, [schemaLocationStr], EH.ERRORTYPE_RECOVERABLE_ERROR);
    } else {
      for (let t = 0; t < tokens.length; t += 2) {
        const uri = tokens[t]!;
        const location = tokens[t + 1]!;
        this.fLocationUriPairs.put(location, uri);
      }
    }
  }

  private resolveSchemaGrammar(loc: string, uri: string | null): void {
    let grammar: Grammar | null = null;
    if (uri !== null) {
      if (this.fGrammarIsDTDGrammar && uri.length === 0) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_DTD_SCHEMA_ERROR, XM.MSG_DTD_SCHEMA_ERROR, null, EH.ERRORTYPE_WARNING);
      } else {
        grammar = this.resolver().getGrammar(uri);
      }
    }
    if (grammar === null) {
      if (this.fSchemaGrammarParser === null) {
        this.fSchemaGrammarParser = new DOMParser();
        this.fSchemaGrammarParser.setEntityResolver(new Resolver(this.fEntityHandler));
        this.fSchemaGrammarParser.setErrorHandler(SCHEMA_PARSER_ERROR_HANDLER);
        // SAXNotRecognizedException / SAXNotSupportedException are only printed
        this.fSchemaGrammarParser.setFeature("http://xml.org/sax/features/validation", false);
        this.fSchemaGrammarParser.setFeature("http://xml.org/sax/features/namespaces", true);
        this.fSchemaGrammarParser.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
      }
      const parser = this.fSchemaGrammarParser;
      let source: InputSource | null = null;
      const currentER = parser.getEntityResolver();
      if (currentER !== null) {
        source = currentER.resolveEntity("", loc);
      }
      if (source === null) {
        loc = this.fEntityHandler.expandSystemId(loc) ?? npe("XMLValidator.resolveSchemaGrammar: expanded location");
        source = { characterStream: null, systemId: loc, publicId: null };
      }
      try {
        parser.parse(source);
      } catch (e) {
        if (e instanceof JavaThrowable && e.isA("IOException")) {
          // e.printStackTrace()
        } else if (e instanceof JavaThrowable && e.isA("SAXException")) {
          this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR, e.javaMessage);
        } else {
          throw e;
        }
      }
      const document = parser.getDocument();
      let root = null;
      if (document !== null) {
        root = document.getDocumentElement();
      }
      if (root === null) {
        this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR, "Can't get back Schema document's root element :" + loc);
      } else {
        if (uri !== null && uri !== elementGetAttribute(root, SchemaSymbols.ATT_TARGETNAMESPACE)) {
          this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR, "Schema in " + loc + " has a different target namespace " +
            "from the one specified in the instance document :" + uri);
        }
        const schemaGrammar = new SchemaGrammar();
        schemaGrammar.setGrammarDocument(document);
        this.fGrammarIsSchemaGrammar = true;
        this.fGrammarIsDTDGrammar = false;
        const generalAttrCheck = new GeneralAttrCheck(this.fErrorReporter, this.fDataTypeReg ?? npe("XMLValidator.fDataTypeReg"));
        new TraverseSchema(root, this.fStringPool, schemaGrammar, this.resolver(), this.fErrorReporter, source.systemId, currentER,
          this.getSchemaFullCheckingEnabled(), generalAttrCheck, this.fExternalSchemas, this.fExternalNoNamespaceSchema);
        generalAttrCheck.checkNonSchemaAttributes(this.resolver());
        const targetNS = elementGetAttribute(root, "targetNamespace");
        this.fGrammarNameSpaceIndex = this.fStringPool.addSymbol(targetNS);
        this.resolver().putGrammar(targetNS, schemaGrammar);
        this.fGrammar = schemaGrammar;
        if (this.fSchemaValidationFullChecking) {
          throw new XercesNotModeled("XMLValidator.resolveSchemaGrammar: schema full checking (UPA)");
        }
      }
    }
  }

  private attributeTypeName(attrDecl: XMLAttributeDecl): number {
    switch (attrDecl.type) {
      case XMLAttributeDecl.TYPE_ENTITY:
        return attrDecl.list ? this.fENTITIESSymbol : this.fENTITYSymbol;
      case XMLAttributeDecl.TYPE_ENUMERATION:
        throw new XercesNotModeled("XMLValidator.attributeTypeName: StringPool.stringListAsString (an enumerated attribute type)");
      case XMLAttributeDecl.TYPE_ID:
        return this.fIDSymbol;
      case XMLAttributeDecl.TYPE_IDREF:
        return attrDecl.list ? this.fIDREFSSymbol : this.fIDREFSymbol;
      case XMLAttributeDecl.TYPE_NMTOKEN:
        return attrDecl.list ? this.fNMTOKENSSymbol : this.fNMTOKENSymbol;
      case XMLAttributeDecl.TYPE_NOTATION:
        return this.fNOTATIONSymbol;
    }
    return this.fCDATASymbol;
  }

  private validateElementAndAttributes(element: QName, attrList: XMLAttrList): void {
    if ((this.fGrammarIsSchemaGrammar && this.fElementDepth >= 0 && this.fValidationFlagStack[this.fElementDepth] !== 0) ||
        (this.fGrammar === null && !this.fValidating && !this.fNamespacesEnabled)) {
      this.fCurrentElementIndex = -1;
      this.fCurrentContentSpecType = -1;
      this.fInElementContent = false;
      if (this.fAttrListHandle !== -1) {
        this.reportDuplicateAttributes(element);
      }
      return;
    }
    let elementIndex = -1;
    let contentSpecType = -1;
    let skipThisOne = false;
    let laxThisOne = false;
    if (this.fGrammarIsSchemaGrammar && this.fElementDepth > -1 && this.fContentLeafStack[this.fElementDepth] != null) {
      const cv = this.fContentLeafStack[this.fElementDepth]!;
      if (this.fContentModelStateStack[this.fElementDepth]! >= 0) {
        const pos = (this.fContentModelStack[this.fElementDepth] as DFAContentModel).oneTransition(element, this.fContentModelStateStack, this.fElementDepth);
        if (pos >= 0) {
          this.fContentModelEleCount[this.fElementDepth]!++;
          switch ((cv.leafTypes ?? npe("ContentLeafNameTypeVector.leafTypes"))[pos]) {
            case XMLContentSpec.CONTENTSPECNODE_ANY_SKIP:
            case XMLContentSpec.CONTENTSPECNODE_ANY_NS_SKIP:
            case XMLContentSpec.CONTENTSPECNODE_ANY_OTHER_SKIP:
              skipThisOne = true;
              break;
            case XMLContentSpec.CONTENTSPECNODE_ANY_LAX:
            case XMLContentSpec.CONTENTSPECNODE_ANY_NS_LAX:
            case XMLContentSpec.CONTENTSPECNODE_ANY_OTHER_LAX:
              laxThisOne = true;
              break;
          }
        }
      }
      const fElemMap = cv.leafNames;
      for (let i = 0; i < cv.leafCount; i++) {
        const type = (cv.leafTypes ?? npe("ContentLeafNameTypeVector.leafTypes"))[i];
        if (type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
          if (qAt(fElemMap, i).uri === element.uri && qAt(fElemMap, i).localpart === element.localpart) break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY) {
          break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_NS) {
          if (element.uri === qAt(fElemMap, i).uri) break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER) {
          if (qAt(fElemMap, i).uri !== element.uri) break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_SKIP) {
          skipThisOne = true;
          break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_NS_SKIP) {
          if (element.uri === qAt(fElemMap, i).uri) {
            skipThisOne = true;
            break;
          }
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER_SKIP) {
          if (qAt(fElemMap, i).uri !== element.uri) {
            skipThisOne = true;
            break;
          }
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_LAX) {
          laxThisOne = true;
          break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_NS_LAX) {
          if (element.uri === qAt(fElemMap, i).uri) {
            laxThisOne = true;
            break;
          }
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER_LAX) {
          if (qAt(fElemMap, i).uri !== element.uri) {
            laxThisOne = true;
            break;
          }
        }
      }
    }

    if (skipThisOne) {
      this.fNeedValidationOff = true;
    } else {
      let baseTypeInfo: ComplexTypeInfo | null = null;
      if (this.fGrammarIsSchemaGrammar && this.fCurrentElementIndex !== -1) {
        baseTypeInfo = this.schemaGrammar().getElementComplexTypeInfo(this.fCurrentElementIndex);
      }
      if (this.fNamespacesEnabled && this.fValidating && element.uri !== this.fGrammarNameSpaceIndex && element.uri !== EMPTY_STRING) {
        this.fGrammarNameSpaceIndex = element.uri;
        const success = this.switchGrammar(this.fGrammarNameSpaceIndex);
        if (!success && !laxThisOne) {
          this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
            "Grammar with uri: " + this.cat(this.fGrammarNameSpaceIndex) +
            " , can not be found; schema namespace may be wrong:  Xerces supports schemas from the \"http://www.w3.org/2001/XMLSchema\" namespace" +
            " or the instance document's namespace may not match the targetNamespace of the schema");
        }
      }
      if (this.fGrammar !== null) {
        elementIndex = this.fGrammar.getElementDeclIndex_QI(element, this.fCurrentScope);
        if (elementIndex === -1) {
          elementIndex = this.fGrammar.getElementDeclIndex_QI(element, TOP_LEVEL_SCOPE);
        }
        if (elementIndex === -1) {
          if (this.fGrammarIsSchemaGrammar && this.fCurrentElementIndex !== -1) {
            let aGrammarNSIndex = this.fGrammarNameSpaceIndex;
            while (baseTypeInfo !== null) {
              const baseTName = baseTypeInfo.typeName ?? npe("ComplexTypeInfo.typeName");
              if (!baseTName.startsWith("#")) {
                const comma = baseTName.indexOf(",");
                if (comma < 0) throwJava("StringIndexOutOfBoundsException", "String index out of range: -1");
                aGrammarNSIndex = this.fStringPool.addSymbol(javaTrimLocal(baseTName.substring(0, comma)));
                if (aGrammarNSIndex !== this.fGrammarNameSpaceIndex) {
                  if (!this.switchGrammar(aGrammarNSIndex)) {
                    break;
                  }
                  this.fGrammarNameSpaceIndex = aGrammarNSIndex;
                }
              }
              elementIndex = this.grammar().getElementDeclIndex_QI(element, baseTypeInfo.scopeDefined);
              if (elementIndex > -1) {
                break;
              }
              baseTypeInfo = baseTypeInfo.baseComplexTypeInfo;
            }
            if (elementIndex === -1 && element.uri === EMPTY_STRING) {
              const success = this.switchGrammar(element.uri);
              if (success) {
                this.fGrammarNameSpaceIndex = element.uri;
                elementIndex = this.grammar().getElementDeclIndex_II(element.localpart, TOP_LEVEL_SCOPE);
              }
            }
          }
          if (element.uri === EMPTY_STRING && elementIndex === -1 && this.fNamespacesScope !== null) {
            elementIndex = this.grammar().getElementDeclIndex_II(element.localpart, TOP_LEVEL_SCOPE);
            element.uri = EMPTY_STRING;
          }
          if (elementIndex === -1) {
            if (laxThisOne) {
              this.fNeedValidationOff = true;
            }
          }
        }
      }

      const oldElementIndex = elementIndex;
      contentSpecType = this.getContentSpecType(elementIndex);
      let elementNameLocalPart = NULL_STRING;
      let elementDatatypeValidator: DatatypeValidator | null = null;
      if (elementIndex !== -1) {
        this.grammar().getElementDecl(elementIndex, this.fTempElementDecl);
        elementNameLocalPart = this.fTempElementDecl.name.localpart;
        elementDatatypeValidator = this.fTempElementDecl.datatypeValidator;
      }

      if (this.fGrammarIsSchemaGrammar) {
        if (this.fXsiTypeAttValue > -1) {
          elementIndex = this.xsiTypeCheck(elementIndex, elementNameLocalPart, elementDatatypeValidator);
          this.fXsiTypeAttValue = -1;
        } else if (elementIndex !== -1) {
          const typeInfo = this.schemaGrammar().getElementComplexTypeInfo(elementIndex);
          if (typeInfo !== null && typeInfo.isAbstractType()) {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "Element " + this.cat(element.rawname) + " is declared with a type that is abstract.  Use xsi:type to specify a non-abstract type");
          }
        }
        if (elementIndex !== -1) {
          const sg = this.schemaGrammar();
          const miscFlags = sg.getElementDeclMiscFlags(elementIndex);
          if ((miscFlags & SchemaSymbols.ABSTRACT) !== 0) {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "A member of abstract element " + this.cat(element.rawname) + "'s substitution group must be specified");
          }
          if (this.fNil && (miscFlags & SchemaSymbols.NILLABLE) === 0) {
            this.fNil = false;
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "xsi:nil must not be specified for the element " + this.cat(element.rawname) + " with {nillable} equals 'false'");
          }
          this.fCurrentScope = sg.getElementDefinedScope(elementIndex);
          const anotherSchemaURI = sg.getElementFromAnotherSchemaURI(elementIndex);
          if (anotherSchemaURI !== null) {
            if (contentSpecType !== -1) {
              const typeInfo = sg.getElementComplexTypeInfo(elementIndex);
              if (typeInfo !== null) {
                elementIndex = typeInfo.templateElementIndex;
              }
              this.fGrammarNameSpaceIndex = this.fCurrentSchemaURI = this.fStringPool.addSymbol(anotherSchemaURI);
              const success = this.switchGrammar(this.fCurrentSchemaURI);
              if (!success && !this.fNeedValidationOff) {
                this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
                  "Grammar with uri: " + this.cat(this.fCurrentSchemaURI) + " , can not be found");
              }
            }
          }
        }
      }
      if (elementIndex !== oldElementIndex) contentSpecType = this.getContentSpecType(elementIndex);

      if (contentSpecType === -1 && this.fValidating && !this.fNeedValidationOff) {
        this.reportRecoverableXMLError_III(XM.MSG_ELEMENT_NOT_DECLARED, XM.VC_ELEMENT_VALID, element.rawname);
      }
      if (this.fGrammar !== null && this.fGrammarIsSchemaGrammar && elementIndex !== -1) {
        this.fAttrListHandle = this.addDefaultAttributes(elementIndex, attrList, this.fAttrListHandle, this.fValidating, this.fStandaloneReader !== -1);
      }
      if (this.fAttrListHandle !== -1) {
        this.reportDuplicateAttributes(element);
      }

      if (this.fAttrListHandle !== -1 && !this.fNeedValidationOff) {
        let index = this.fAttrList.getFirstAttr(this.fAttrListHandle);
        while (index !== -1) {
          const attrNameIndex = attrList.getAttrName(index);
          const _xmlns = this.fStringPool.addSymbol("xmlns");
          if (attrNameIndex !== _xmlns && attrList.getAttrPrefix(index) !== _xmlns) {
            if (this.fGrammar !== null) {
              this.fTempQName.setValues(attrList.getAttrPrefix(index), attrList.getAttrLocalpart(index), attrList.getAttrName(index), attrList.getAttrURI(index));
              const attDefIndex = this.getAttDefByElementIndex(elementIndex, this.fTempQName);
              if (this.fTempQName.uri !== this.fXsiURI) {
                if (attDefIndex === -1) {
                  if (this.fValidating) {
                    const args = [this.str(element.rawname), this.str(attrList.getAttrName(index))];
                    // Java 3695-3697: the attribute-name locator, refilled just before the report
                    this.fAttrNameLocator = this.getLocatorImpl(this.fAttrNameLocator);
                    this.fErrorReporter.reportError(this.fAttrNameLocator, XML_DOMAIN, XM.MSG_ATTRIBUTE_NOT_DECLARED, XM.VC_ATTRIBUTE_VALUE_TYPE, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
                  }
                } else {
                  this.validateDeclaredAttribute(element, attrList, index, attDefIndex);
                }
              }
            }
          }
          index = this.fAttrList.getNextAttr(index);
        }
      }
    }
    if (this.fAttrListHandle !== -1) {
      let index = attrList.getFirstAttr(this.fAttrListHandle);
      while (index !== -1) {
        const attName = attrList.getAttrName(index);
        if (!this.fStringPool.equalNames(attName, this.fNamespacesPrefix)) {
          const attPrefix = attrList.getAttrPrefix(index);
          if (attPrefix !== this.fNamespacesPrefix) {
            if (attPrefix !== -1) {
              const uri = this.scope().getNamespaceForPrefix(attPrefix);
              if (uri === EMPTY_STRING) {
                this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XMLNS_DOMAIN, XM.MSG_PREFIX_DECLARED, XM.NC_PREFIX_DECLARED,
                  [this.str(attPrefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
              }
              attrList.setAttrURI(index, uri);
            }
          }
        }
        index = attrList.getNextAttr(index);
      }
    }
    this.fCurrentElementIndex = elementIndex;
    this.fCurrentContentSpecType = contentSpecType;
    if (this.fValidating && contentSpecType === XMLElementDecl.TYPE_SIMPLE) {
      this.fBufferDatatype = true;
      this.fDatatypeBuffer = "";
    }
    this.fInElementContent = contentSpecType === XMLElementDecl.TYPE_CHILDREN;
  }

  /** the body of validateElementAndAttributes' "attDefIndex != -1" branch */
  private validateDeclaredAttribute(element: QName, attrList: XMLAttrList, index: number, attDefIndex: number): void {
    const grammar = this.grammar();
    grammar.getAttributeDecl(attDefIndex, this.fTempAttDecl);
    const attributeType = this.attributeTypeName(this.fTempAttDecl);
    attrList.setAttType(index, attributeType);
    if (this.fGrammarIsDTDGrammar) {
      throw new XercesNotModeled("XMLValidator.validateDTDattribute");
    }
    if (this.fValidating) {
      if (this.fGrammarIsDTDGrammar) {
        // nothing
      } else if (this.fGrammarIsSchemaGrammar &&
                 (this.fTempAttDecl.type === XMLAttributeDecl.TYPE_ANY_ANY ||
                  this.fTempAttDecl.type === XMLAttributeDecl.TYPE_ANY_LIST ||
                  this.fTempAttDecl.type === XMLAttributeDecl.TYPE_ANY_OTHER)) {
        if ((this.fTempAttDecl.defaultType & XMLAttributeDecl.PROCESSCONTENTS_SKIP) > 0) {
          // skip
        } else if ((this.fTempAttDecl.defaultType & XMLAttributeDecl.PROCESSCONTENTS_STRICT) > 0 ||
                   (this.fTempAttDecl.defaultType & XMLAttributeDecl.PROCESSCONTENTS_LAX) > 0) {
          let reportError = false;
          const processContentStrict = (this.fTempAttDecl.defaultType & XMLAttributeDecl.PROCESSCONTENTS_STRICT) > 0;
          const aGrammar = this.resolver().getGrammar(this.str(this.fTempQName.uri) ?? npe("Hashtable.get(null)"));
          if (aGrammar === null || !(aGrammar instanceof SchemaGrammar)) {
            if (processContentStrict) reportError = true;
          } else {
            const attRegistry = aGrammar.getAttributeDeclRegistry();
            if (attRegistry === null) {
              if (processContentStrict) reportError = true;
            } else {
              const attDecl = attRegistry.get(this.str(this.fTempQName.localpart) ?? npe("Hashtable.get(null)")) as XMLAttributeDecl | null;
              if (attDecl === null) {
                if (processContentStrict) reportError = true;
              } else {
                const attDV = attDecl.datatypeValidator;
                if (attDV === null) {
                  if (processContentStrict) reportError = true;
                } else {
                  try {
                    let value = this.str(attrList.getAttValue(index)) ?? npe("XMLValidator: attribute value");
                    this.fWhiteSpace = attDV.getWSFacet();
                    if (this.fWhiteSpace !== DV.PRESERVE) {
                      value = this.normalizeValue(value);
                    }
                    this.validateUsingDV(attDV, value, false);
                    if (this.fNormalizeContents) {
                      attrList.setAttValue(index, this.fStringPool.addString(value));
                    }
                  } catch (idve) {
                    if (!isIDVE(idve)) throw idve;
                    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), SCHEMA_DOMAIN, SM.DatatypeError, SM.MSG_NONE, [idve.javaMessage], EH.ERRORTYPE_RECOVERABLE_ERROR);
                  }
                }
              }
            }
          }
          if (reportError) {
            const args = [this.str(element.rawname), "ANY---" + this.cat(attrList.getAttrName(index))];
            // Java 3800-3802
            this.fAttrNameLocator = this.getLocatorImpl(this.fAttrNameLocator);
            this.fErrorReporter.reportError(this.fAttrNameLocator, XML_DOMAIN, XM.MSG_ATTRIBUTE_NOT_DECLARED, XM.VC_ATTRIBUTE_VALUE_TYPE, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
          }
        }
      } else if (this.fTempAttDecl.datatypeValidator === null) {
        const args = [this.str(element.rawname), this.str(attrList.getAttrName(index))];
        // Java 3818-3820 (its System.out.println of "[Error] Datatypevalidator ..." is not modeled)
        this.fAttrNameLocator = this.getLocatorImpl(this.fAttrNameLocator);
        this.fErrorReporter.reportError(this.fAttrNameLocator, XML_DOMAIN, XM.MSG_ATTRIBUTE_NOT_DECLARED, XM.VC_ATTRIBUTE_VALUE_TYPE, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
      } else {
        try {
          let value = this.str(attrList.getAttValue(index)) ?? npe("XMLValidator: attribute value");
          const tempDV = this.fTempAttDecl.datatypeValidator;
          this.fWhiteSpace = tempDV.getWSFacet();
          if (this.fWhiteSpace !== DV.PRESERVE) {
            value = this.normalizeValue(value);
          }
          if ((this.fTempAttDecl.defaultType & XMLAttributeDecl.DEFAULT_TYPE_FIXED) > 0 &&
              tempDV.compare(value, this.fTempAttDecl.defaultValue) !== 0) {
            const args = [this.str(element.rawname), this.str(attrList.getAttrName(index)), value, this.fTempAttDecl.defaultValue];
            this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_FIXED_ATTVALUE_INVALID, XM.VC_FIXED_ATTRIBUTE_DEFAULT, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
          }
          this.validateUsingDV(tempDV, value, false);
          if (this.fNormalizeContents) {
            attrList.setAttValue(index, this.fStringPool.addString(value));
          }
        } catch (idve) {
          if (!isIDVE(idve)) throw idve;
          this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), SCHEMA_DOMAIN, SM.DatatypeError, SM.MSG_NONE, [idve.javaMessage], EH.ERRORTYPE_RECOVERABLE_ERROR);
        }
      }
    }
  }

  /** validateElementAndAttributes' xsi:type block (fGrammarIsSchemaGrammar && fXsiTypeAttValue > -1) */
  private xsiTypeCheck(elementIndex: number, elementNameLocalPart: number, elementDatatypeValidator: DatatypeValidator | null): number {
    const xsiType = this.str(this.fXsiTypeAttValue) ?? npe("XMLValidator: xsi:type value");
    const colonP = xsiType.indexOf(":");
    let prefix = "";
    let localpart = xsiType;
    if (colonP > -1) {
      prefix = xsiType.substring(0, colonP);
      localpart = xsiType.substring(colonP + 1);
    }
    let uri = "";
    let uriIndex = EMPTY_STRING;
    if (this.fNamespacesScope !== null) {
      uriIndex = this.fNamespacesScope.getNamespaceForPrefix(this.fStringPool.addSymbol(prefix));
      if (uriIndex > 0) {
        uri = this.str(uriIndex) ?? npe("XMLValidator: xsi:type namespace");
        if (uriIndex !== this.fGrammarNameSpaceIndex) {
          this.fGrammarNameSpaceIndex = this.fCurrentSchemaURI = uriIndex;
          const success = this.switchGrammar(this.fCurrentSchemaURI);
          if (!success && !this.fNeedValidationOff) {
            if (uri !== SchemaSymbols.URI_SCHEMAFORSCHEMA) {
              this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
                "Grammar with uri: " + this.cat(this.fCurrentSchemaURI) + " , can not be found");
            }
          }
        }
      }
    }
    const sg = this.schemaGrammar();
    const complexRegistry = sg.getComplexTypeRegistry();
    const dataTypeReg = sg.getDatatypeRegistry();
    if (complexRegistry === null || dataTypeReg === null) {
      throw new XercesNotModeled("XMLValidator xsi:type: a grammar without registries (the message prints the locator)");
    }
    const typeInfo = complexRegistry.get(uri + "," + localpart) as ComplexTypeInfo | null;
    if (typeInfo === null) {
      if (uri === SchemaSymbols.URI_SCHEMAFORSCHEMA) {
        this.fXsiTypeValidator = dataTypeReg.getDatatypeValidator(localpart);
      } else {
        this.fXsiTypeValidator = dataTypeReg.getDatatypeValidator(uri + "," + localpart);
      }
      if (this.fXsiTypeValidator === null) {
        this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
          "unresolved type : " + uri + "," + localpart + " found  in xsi:type handling");
      } else if (elementIndex !== -1) {
        const ancestorValidator = elementDatatypeValidator;
        let tempVal: DatatypeValidator | null = this.fXsiTypeValidator;
        for (; tempVal !== null; tempVal = tempVal.getBaseValidator()) {
          if (tempVal === ancestorValidator) break;
        }
        if (tempVal === null) {
          if (isUnionDV(ancestorValidator)) {
            throw new XercesNotModeled("XMLValidator xsi:type against a union datatype");
          } else if ((ancestorValidator === null && sg.getElementComplexTypeInfo(elementIndex) === null) || ancestorValidator instanceof AnySimpleType) {
            // ok
          } else {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "Type : " + uri + "," + localpart + " does not derive from the type of element " + this.cat(elementNameLocalPart));
          }
        } else {
          if (tempVal !== null && this.fXsiTypeValidator !== null && this.grammar().getFirstAttributeDeclIndex(elementIndex) !== -1) {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "Type : " + uri + "," + localpart + " does not derive from the type of element " + this.cat(elementNameLocalPart));
          }
          if ((sg.getElementDeclBlockSet(elementIndex) & SchemaSymbols.RESTRICTION) !== 0) {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "Element " + this.cat(elementNameLocalPart) + "does not permit substitution by a type such as " + uri + "," + localpart);
          }
        }
      }
    } else {
      if (typeInfo.isAbstractType()) {
        this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
          "Abstract type " + xsiType + " should not be used in xsi:type");
      }
      if (elementIndex !== -1) {
        let tempType: ComplexTypeInfo | null = typeInfo;
        const destType = sg.getElementComplexTypeInfo(elementIndex);
        for (; tempType !== null && destType !== null; tempType = tempType.baseComplexTypeInfo) {
          if ((tempType.typeName ?? npe("ComplexTypeInfo.typeName")) === destType.typeName) break;
        }
        if (tempType === null) {
          this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
            "Type : " + uri + "," + localpart + " does not derive from the type " + String((destType ?? npe("destType")).typeName));
        } else if (destType === null && elementDatatypeValidator !== null) {
          throw new XercesNotModeled("XMLValidator xsi:type naming a complex type for a simple-typed element");
        } else if (typeInfo !== destType) {
          const derivationMethod = typeInfo.derivedBy;
          if ((sg.getElementDeclBlockSet(elementIndex) & derivationMethod) !== 0) {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "Element " + this.cat(elementNameLocalPart) +
              " does not permit xsi:type substitution in the manner required by type " + uri + "," + localpart);
          } else if (typeInfo.baseComplexTypeInfo !== null && (typeInfo.baseComplexTypeInfo.blockSet & derivationMethod) !== 0) {
            this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
              "Type " + String(typeInfo.baseComplexTypeInfo.typeName) + " does not permit other types, such as " +
              uri + "," + localpart + " to be substituted for itself using xsi:type");
          }
        }
      }
      elementIndex = typeInfo.templateElementIndex;
    }
    return elementIndex;
  }

  private charDataInContent(): void {
    if (this.fElementChildren.length <= this.fElementChildrenLength) {
      const newarray = new Array<QName | null>(this.fElementChildren.length * 2).fill(null);
      for (let i = 0; i < this.fElementChildren.length; i++) newarray[i] = this.fElementChildren[i]!;
      this.fElementChildren = newarray;
    }
    let qname = this.fElementChildren[this.fElementChildrenLength] ?? null;
    if (qname === null) {
      for (let i = this.fElementChildrenLength; i < this.fElementChildren.length; i++) {
        this.fElementChildren[i] = new QName();
      }
      qname = this.fElementChildren[this.fElementChildrenLength]!;
    }
    qname.clear();
    this.fElementChildrenLength++;
  }

  private checkContent(elementIndex: number, children: (QName | null)[], childOffset: number, childCount: number): number {
    const elementType = this.fCurrentElement.rawname;
    const contentType = this.fCurrentContentSpecType;
    if (contentType === XMLElementDecl.TYPE_EMPTY) {
      if (childCount !== 0) {
        return 0;
      }
    } else if (contentType === XMLElementDecl.TYPE_ANY) {
      // anything goes
    } else if (contentType === XMLElementDecl.TYPE_MIXED_SIMPLE || contentType === XMLElementDecl.TYPE_MIXED_COMPLEX || contentType === XMLElementDecl.TYPE_CHILDREN) {
      if (childCount === 0 && this.fNil) {
        this.fNil = false;
        return -1;
      }
      try {
        const cmElem = this.getElementContentModel(elementIndex);
        const curState = this.fContentModelStateStack[this.fElementDepth + 1]!;
        if (curState !== -2) {
          if (curState === -1 || !(cmElem as DFAContentModel).isFinalState(curState)) {
            return this.fContentModelEleCount[this.fElementDepth + 1]!;
          } else {
            return -1;
          }
        }
        const cm = cmElem ?? npe("XMLValidator.checkContent: content model");
        let result = cm.validateContent(children as QName[], childOffset, childCount);
        if (result !== -1 && this.fGrammarIsSchemaGrammar) {
          result = cm.validateContentSpecial(children as QName[], childOffset, childCount);
        }
        return result;
      } catch (excToCatch) {
        if (!(excToCatch instanceof CMException)) throw excToCatch;
        const majorCode = excToCatch.getErrorCode();
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XERCES_IMPLEMENTATION_DOMAIN, majorCode, 0, null, EH.ERRORTYPE_FATAL_ERROR);
      }
    } else if (contentType === -1) {
      this.reportRecoverableXMLError_III(XM.MSG_ELEMENT_NOT_DECLARED, XM.VC_ELEMENT_VALID, elementType);
    } else if (contentType === XMLElementDecl.TYPE_SIMPLE) {
      if (childCount > 0) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), SCHEMA_DOMAIN, SM.DatatypeError, SM.MSG_NONE,
          ["In element '" + this.cat(elementType) + "' : " + "Can not have element children within a simple type content"], EH.ERRORTYPE_RECOVERABLE_ERROR);
      } else {
        try {
          if (this.fCurrentDV === null) {
            this.grammar().getElementDecl(elementIndex, this.fTempElementDecl);
            this.fCurrentDV = this.fTempElementDecl.datatypeValidator;
          }
          if (this.fXsiTypeValidator !== null) {
            this.fCurrentDV = this.fXsiTypeValidator;
            this.fXsiTypeValidator = null;
          }
          if (this.fCurrentDV === null) {
            // only a DEBUG println
          } else {
            let value = this.fDatatypeBuffer;
            if (!this.fNormalizeContents && this.fWhiteSpace !== DV.PRESERVE) {
              this.fUnnormalizedStr = value;
              this.normalizeWhitespace(this.fUnnormalizedStr, this.fWhiteSpace === DV.COLLAPSE);
              value = this.fNormalizedStr;
            }
            const sg = this.schemaGrammar();
            const currentElementDefault = sg.getElementDefaultValue(this.fCurrentElementIndex);
            const hasFixed = sg.getElementDeclMiscFlags(this.fCurrentElementIndex) & SchemaSymbols.FIXED;
            if (this.fNil) {
              if (value.length !== 0) {
                this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
                  "An element <" + this.cat(elementType) + "> with attribute xsi:nil=\"true\" must be empty");
              }
              if (hasFixed !== 0) {
                this.reportRecoverableXMLError_IIS(XM.MSG_GENERIC_SCHEMA_ERROR, XM.SCHEMA_GENERIC_ERROR,
                  "An element <" + this.cat(elementType) + "> with attribute xsi:nil=\"true\" must not have fixed value constraint");
              }
              this.fNil = false;
              return -1;
            }
            if (currentElementDefault === null || currentElementDefault.length === 0) {
              this.validateUsingDV(this.fCurrentDV, value, false);
            } else {
              // the default/fixed branches call fDocumentHandler.characters(char[], int, int)
              throw new XercesNotModeled("XMLValidator.checkContent: an element with a default or fixed value");
            }
          }
        } catch (idve) {
          if (!isIDVE(idve)) throw idve;
          this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), SCHEMA_DOMAIN, SM.DatatypeError, SM.MSG_NONE,
            ["In element '" + this.cat(elementType) + "' : " + String(idve.javaMessage)], EH.ERRORTYPE_RECOVERABLE_ERROR);
        }
        this.fCurrentDV = null;
        this.fFirstChunk = true;
        this.fTrailing = false;
      }
    } else {
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XERCES_IMPLEMENTATION_DOMAIN, IM.VAL_CST, 0, null, EH.ERRORTYPE_FATAL_ERROR);
    }
    return -1;
  }

  validateUsingDV(dv: DatatypeValidator | null, content: string | null, onlyVal3Types: boolean): void {
    if (dv instanceof IDDatatypeValidator) {
      dv.validate(content, this.fIdDefs);
    } else if (dv instanceof IDREFDatatypeValidator) {
      dv.validate(content, this.fValidateIDRef);
    } else if (dv instanceof ENTITYDatatypeValidator) {
      dv.validate(content, this.fValidateEntity);
    } else if (!onlyVal3Types) {
      if (dv instanceof NOTATIONDatatypeValidator && content !== null) {
        throw new XercesNotModeled("XMLValidator.bindNotationURI (a NOTATION-typed value)");
      }
      (dv ?? npe("XMLValidator.validateUsingDV: datatype validator")).validate(content, null);
    }
  }
}

/** ElementImpl.getAttribute(name): the value, or "" when absent */
function elementGetAttribute(e: { attributes: { name: string; value: string }[] }, name: string): string {
  for (const a of e.attributes) if (a.name === name) return a.value;
  return "";
}

/** String.trim() */
function javaTrimLocal(s: string): string {
  let b = 0;
  let e = s.length;
  while (b < e && s.charCodeAt(b) <= 0x20) b++;
  while (e > b && s.charCodeAt(e - 1) <= 0x20) e--;
  return s.substring(b, e);
}

/** instanceof UnionDatatypeValidator: the class is not translated; recognise it by its Java name */
function isUnionDV(dv: DatatypeValidator | null): boolean {
  return dv !== null && dv.constructor.name === "UnionDatatypeValidator";
}

/** fElemMap[i] of a QName[]: a null array or element is a NullPointerException on the field read */
function qAt(map: (QName | null)[] | null, i: number): QName {
  return (map ?? npe("ContentLeafNameTypeVector.leafNames"))[i] ?? npe("ContentLeafNameTypeVector.leafNames[" + i + "]");
}
