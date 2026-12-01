/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/XMLValidator.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The slice ADLDOMParser runs: validation off (fValidating false), schema validation off, dynamic
 * validation off, namespaces on, load-dtd-grammar on. On that path the validator binds namespaces,
 * reports the namespace errors (XMLNS_DOMAIN AttributeNotUnique, PrefixDeclared, NamespaceNameEmpty),
 * reports ElementEntityMismatch, keeps the element stacks, and passes every other event through to the
 * document handler.
 *
 * Left out, each behind a guard that is false on this path: every fValidating branch (content models,
 * DTD attribute validation, ID/IDREF, identity constraints, datatype buffering), every schema branch
 * (fGrammarIsSchemaGrammar is never true: only a DTDGrammar is ever put in the resolver), the XPath
 * matcher stack (only schema validation adds matchers, so its count is 0), and the char[] overloads
 * (DOMParser asks for string handles). A DTD grammar holds no element declarations (the DTD scanner
 * throws XercesNotModeled on <!ELEMENT>/<!ATTLIST>), so every element-index lookup is -1 and
 * addDTDDefaultAttributes returns its handle unchanged. setValidationEnabled(true) is not modeled.
 */
import { QName } from "./CharDataChunk.ts";
import type { EventHandler } from "./DefaultEntityHandler.ts";
import type { DefaultEntityHandler } from "./DefaultEntityHandler.ts";
import type { DTDGrammar, GrammarResolver } from "./DTDGrammar.ts";
import { XercesNotModeled, npe, throwJava } from "./java.ts";
import { XML_DOMAIN, XMLNS_DOMAIN } from "./messages.ts";
import { NamespacesScope, type NamespacesHandler } from "./NamespacesScope.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";
import { XMLAttrList } from "./XMLAttrList.ts";
import type { ScannerEventHandler, XMLDocumentScanner } from "./XMLDocumentScanner.ts";
import type { DTDHandler, XMLDocumentHandler } from "./XMLDocumentHandler.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharDataHandler, EntityReader, XMLErrorReporter } from "./XMLEntityHandler.ts";
import * as XM from "./XMLMessagesData.ts";

const URI_XSI = "http://www.w3.org/2001/XMLSchema-instance";
const TOP_LEVEL_SCOPE = -1;
const sizeQNameParts = 8;

export class XMLValidator implements EventHandler, CharDataHandler, ScannerEventHandler, NamespacesHandler {
  private fValidating = false;
  private fInElementContent = false;
  private fStandaloneReader = -1;
  private fValidationEnabled = false;
  private fDynamicValidation = false;
  private fLoadDTDGrammar = true;
  private fNamespacesEnabled = false;
  private fStringPool: StringPool;
  private fErrorReporter: XMLErrorReporter;
  private fEntityHandler: DefaultEntityHandler;
  private fDocumentScanner: XMLDocumentScanner;
  private fGrammarResolver: GrammarResolver | null = null;
  private fCurrentElement = new QName();
  private fScopeStack: number[] = new Array<number>(8).fill(0);
  private fGrammarNameSpaceIndexStack: number[] = new Array<number>(8).fill(0);
  private fElementEntityStack: number[] = new Array<number>(8).fill(0);
  private fElementIndexStack: number[] = new Array<number>(8).fill(0);
  private fContentSpecTypeStack: number[] = new Array<number>(8).fill(0);
  private fValidationFlagStack: number[] = new Array<number>(8).fill(0);
  private fContentModelStateStack: number[] = new Array<number>(8).fill(0);
  private fElementQNamePartsStack: QName[] = [];
  private fElementDepth = -1;
  private fNamespacesScope: NamespacesScope | null = null;
  private fNamespacesPrefix = -1;
  private fRootElement = new QName();
  private fAttrListHandle = -1;
  private fCurrentElementEntity = -1;
  private fCurrentElementIndex = -1;
  private fCurrentContentSpecType = -1;
  private fSeenDoctypeDecl = false;
  private fCurrentScope = TOP_LEVEL_SCOPE;
  private fGrammarNameSpaceIndex = EMPTY_STRING;
  private fGrammar: DTDGrammar | null = null;
  private fGrammarIsDTDGrammar = false;
  private fGrammarIsSchemaGrammar = false;
  private fNeedValidationOff = false;
  private fCalledStartDocument = false;
  private fDocumentHandler: XMLDocumentHandler | null = null;
  private fDTDHandler: DTDHandler | null = null;
  private fSeenRootElement = false;
  private fAttrList: XMLAttrList;
  private fCheckedForSchema = false;
  private fEmptyURI = EMPTY_STRING;
  private fXsiURI = -1;
  private fCDATASymbol = -1;
  private fXMLLang = -1;
  private fSendCharDataAsCharArray = false;

  constructor(stringPool: StringPool, errorReporter: XMLErrorReporter, entityHandler: DefaultEntityHandler, documentScanner: XMLDocumentScanner) {
    this.fStringPool = stringPool;
    this.fErrorReporter = errorReporter;
    this.fEntityHandler = entityHandler;
    this.fDocumentScanner = documentScanner;
    this.fEmptyURI = this.fStringPool.addSymbol("");
    this.fXsiURI = this.fStringPool.addSymbol(URI_XSI);
    this.fAttrList = new XMLAttrList(this.fStringPool);
    entityHandler.setEventHandler(this);
    entityHandler.setCharDataHandler(this);
    this.fDocumentScanner.setEventHandler(this);
    for (let i = 0; i < sizeQNameParts; i++) {
      this.fElementQNamePartsStack[i] = new QName();
    }
    this.init();
  }

  setGrammarResolver(grammarResolver: GrammarResolver): void {
    this.fGrammarResolver = grammarResolver;
  }

  initHandlers(sendCharDataAsCharArray: boolean, docHandler: XMLDocumentHandler, dtdHandler: DTDHandler): void {
    this.fSendCharDataAsCharArray = sendCharDataAsCharArray;
    this.fEntityHandler.setSendCharDataAsCharArray(this.fSendCharDataAsCharArray);
    this.fDocumentHandler = docHandler;
    this.fDTDHandler = dtdHandler;
  }

  setValidationEnabled(flag: boolean): void {
    this.fValidationEnabled = flag;
    if (this.fValidationEnabled) throw new XercesNotModeled("XMLValidator.setValidationEnabled(true)");
    if (this.fDynamicValidation) {
      this.fDynamicValidation = false;
    }
    this.fValidating = this.fValidationEnabled;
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

  // ---- DefaultEntityHandler.EventHandler ----

  startEntityReference(entityName: number, entityType: number, entityContext: number): void {
    this.docHandler().startEntityReference(entityName, entityType, entityContext);
  }
  endEntityReference(entityName: number, entityType: number, entityContext: number): void {
    this.docHandler().endEntityReference(entityName, entityType, entityContext);
  }
  sendEndOfInputNotifications(entityName: number, moreToFollow: boolean): void {
    this.fDocumentScanner.endOfInput(entityName, moreToFollow);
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

  // ---- XMLEntityHandler.CharDataHandler ----

  processCharacters(data: number): void {
    // fValidating is false; fMatcherStack.getMatcherCount() is 0
    this.docHandler().characters(data);
  }

  processWhitespace(data: number): void {
    if (this.fInElementContent) {
      // fInElementContent is only set from a TYPE_CHILDREN content spec, which needs an element declaration
      this.docHandler().ignorableWhitespace(data);
    } else {
      // fCurrentContentSpecType == TYPE_EMPTY needs an element declaration; no matchers; not validating
      this.docHandler().characters(data);
    }
  }

  // ---- XMLDocumentScanner.EventHandler ----

  callStartDocument(): void {
    if (!this.fCalledStartDocument) {
      this.docHandler().startDocument();
      this.fCalledStartDocument = true;
    }
  }

  callEndDocument(): void {
    if (this.fCalledStartDocument) {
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

  callStartElement(element: QName): void {
    if (!this.fSeenRootElement) {
      this.rootElementSpecified(element);
      // fStringPool.resetShuffleCount(): bookkeeping for the pool's internal shuffling, not observable
    }
    if (this.fGrammar !== null && this.fGrammarIsDTDGrammar) {
      this.fAttrListHandle = this.addDTDDefaultAttributes(element, this.fAttrList, this.fAttrListHandle);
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
      const dupAttrs = this.fAttrList.endAttrList();
      if (dupAttrs !== null) {
        const args: (string | null)[] = [this.fStringPool.toString(element.rawname), null];
        for (let i = 0; i < dupAttrs.length; i++) {
          args[1] = this.fStringPool.toString(dupAttrs[i]!);
          this.fErrorReporter.reportError(XMLNS_DOMAIN, XM.MSG_ATTRIBUTE_NOT_UNIQUE, XM.WFC_UNIQUE_ATT_SPEC, [...args], EH.ERRORTYPE_RECOVERABLE_ERROR);
        }
      }
    }
    // the identity-constraint block needs fValidating && fGrammarIsSchemaGrammar
    this.docHandler().startElement(element, this.fAttrList, this.fAttrListHandle);
    this.fElementDepth++;
    this.fAttrListHandle = -1;
    // the element-children bookkeeping needs fValidating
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
    // fValidating && fGrammarIsSchemaGrammar is false: no pushContentLeafStack
    this.fContentModelStateStack[this.fElementDepth] = -2;
    this.fValidationFlagStack[this.fElementDepth] = this.fValidating ? 0 : -1;
    this.fScopeStack[this.fElementDepth] = this.fCurrentScope;
    this.fGrammarNameSpaceIndexStack[this.fElementDepth] = this.fGrammarNameSpaceIndex;
  }

  /** the Java doubles every stack when the depth reaches the QName stack's length */
  private ensureStackCapacity(newElementDepth: number): void {
    if (newElementDepth === this.fElementQNamePartsStack.length) {
      const grow = (a: number[]): number[] => {
        const b = a.slice(0, newElementDepth);
        while (b.length < newElementDepth * 2) b.push(0);
        return b;
      };
      this.fScopeStack = grow(this.fScopeStack);
      this.fGrammarNameSpaceIndexStack = grow(this.fGrammarNameSpaceIndexStack);
      const q = this.fElementQNamePartsStack.slice(0, newElementDepth);
      for (let i = newElementDepth; i < newElementDepth * 2; i++) q.push(new QName());
      this.fElementQNamePartsStack = q;
      this.fElementEntityStack = grow(this.fElementEntityStack);
      this.fElementIndexStack = grow(this.fElementIndexStack);
      this.fContentSpecTypeStack = grow(this.fContentSpecTypeStack);
      this.fValidationFlagStack = grow(this.fValidationFlagStack);
      this.fContentModelStateStack = grow(this.fContentModelStateStack);
    }
  }

  callEndElement(readerId: number): void {
    const elementType = this.fCurrentElement.rawname;
    if (this.fCurrentElementEntity !== readerId) {
      this.fErrorReporter.reportError(XML_DOMAIN, XM.MSG_ELEMENT_ENTITY_MISMATCH, XM.P78_NOT_WELLFORMED,
        [this.fStringPool.toString(elementType)], EH.ERRORTYPE_FATAL_ERROR);
    }
    this.fElementDepth--;
    // the content check and identity constraints need fValidating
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
      // the final IDREF round needs fValidating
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
      // the grammar switch needs fValidating && fGrammarIsSchemaGrammar
    }
    this.fInElementContent = this.fCurrentContentSpecType === 4; // XMLElementDecl.TYPE_CHILDREN
  }

  callStartCDATA(): void {
    this.docHandler().startCDATA();
  }

  callEndCDATA(): void {
    this.docHandler().endCDATA();
  }

  callCharacters(ch: number): void {
    let text: string;
    if (ch < 0x10000) {
      text = String.fromCharCode(ch & 0xffff);
    } else {
      text = String.fromCharCode((((ch - 0x00010000) >> 10) + 0xd800) & 0xffff, (((ch - 0x00010000) & 0x3ff) + 0xdc00) & 0xffff);
    }
    if (this.fSendCharDataAsCharArray) {
      throw new XercesNotModeled("XMLDocumentHandler.characters(char[]) (sendCharDataAsCharArray)");
    } else {
      const index = this.fStringPool.addString(text);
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

  private init(): void {
    this.fEmptyURI = this.fStringPool.addSymbol("");
    this.fXsiURI = this.fStringPool.addSymbol(URI_XSI);
    this.fStringPool.addSymbol("EMPTY");
    this.fStringPool.addSymbol("ANY");
    this.fStringPool.addSymbol("MIXED");
    this.fStringPool.addSymbol("CHILDREN");
    this.fCDATASymbol = this.fStringPool.addSymbol("CDATA");
    this.fStringPool.addSymbol("ID");
    this.fStringPool.addSymbol("IDREF");
    this.fStringPool.addSymbol("IDREFS");
    this.fStringPool.addSymbol("ENTITY");
    this.fStringPool.addSymbol("ENTITIES");
    this.fStringPool.addSymbol("NMTOKEN");
    this.fStringPool.addSymbol("NMTOKENS");
    this.fStringPool.addSymbol("NOTATION");
    this.fStringPool.addSymbol("ENUMERATION");
    this.fStringPool.addSymbol("#REQUIRED");
    this.fStringPool.addSymbol("#FIXED");
    this.fStringPool.addSymbol("<<datatype>>");
    this.fStringPool.addSymbol("<<CMNODE_EPSILON>>");
    this.fXMLLang = this.fStringPool.addSymbol("xml:lang");
  }

  /** addDTDDefaultAttributes: the element is never declared, so the handle comes back unchanged */
  private addDTDDefaultAttributes(element: QName, _attrList: XMLAttrList, attrIndex: number): number {
    const elementIndex = (this.fGrammar ?? npe("XMLValidator.fGrammar")).getElementDeclIndex(element, -1);
    if (elementIndex === -1) {
      return attrIndex;
    }
    throw new XercesNotModeled("XMLValidator.addDTDDefaultAttributes for a declared element");
  }

  private rootElementSpecified(_rootElement: QName): void {
    if (this.fLoadDTDGrammar) {
      if (this.fGrammar === null) {
        this.fGrammar = (this.fGrammarResolver ?? npe("XMLValidator.fGrammarResolver")).getGrammar("");
        if (this.fGrammar !== null) {
          // only DTDGrammar instances are ever put in the resolver
          this.fGrammarIsDTDGrammar = true;
          this.fGrammarIsSchemaGrammar = false;
          this.fGrammarNameSpaceIndex = this.fEmptyURI;
        }
      }
    }
    // the root element type check needs fValidating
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
              this.fErrorReporter.reportError(XMLNS_DOMAIN, XM.MSG_NAMESPACE_NAME_EMPTY, XM.NC_NAMESPACE_NAME_EMPTY,
                [this.fStringPool.toString(nsPrefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
            }
            scope.setNamespaceForPrefix(nsPrefix, uri);
            // the xsi prefix bookkeeping needs fValidating && fSchemaValidation
          }
        }
        index = attrList.getNextAttr(index);
      }
      // the schemaLocation handling needs fValidating && fSchemaValidation
    }
    const prefix = element.prefix !== -1 ? element.prefix : 0;
    const uri = scope.getNamespaceForPrefix(prefix);
    if (element.prefix !== -1 || uri !== EMPTY_STRING) {
      element.uri = uri;
      if (element.uri === EMPTY_STRING) {
        this.fErrorReporter.reportError(XMLNS_DOMAIN, XM.MSG_PREFIX_DECLARED, XM.NC_PREFIX_DECLARED,
          [this.fStringPool.toString(element.prefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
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
                this.fErrorReporter.reportError(XMLNS_DOMAIN, XM.MSG_PREFIX_DECLARED, XM.NC_PREFIX_DECLARED,
                  [this.fStringPool.toString(attPrefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
              }
              attrList.setAttrURI(index, attrUri);
            }
          }
        }
        index = attrList.getNextAttr(index);
      }
    }
  }

  private validateElementAndAttributes(element: QName, attrList: XMLAttrList): void {
    if ((this.fGrammarIsSchemaGrammar && this.fElementDepth >= 0 && this.fValidationFlagStack[this.fElementDepth] !== 0) ||
        (this.fGrammar === null && !this.fValidating && !this.fNamespacesEnabled)) {
      // namespaces are on and no schema grammar exists: this early return is not taken
      throw new XercesNotModeled("XMLValidator.validateElementAndAttributes early return (namespaces off)");
    }
    let elementIndex = -1;
    let contentSpecType = -1;
    const skipThisOne = false;
    if (skipThisOne) {
      this.fNeedValidationOff = true;
    } else {
      // the grammar switch on element.uri needs fValidating
      if (this.fGrammar !== null) {
        elementIndex = this.fGrammar.getElementDeclIndex(element, this.fCurrentScope);
        if (elementIndex === -1) {
          elementIndex = this.fGrammar.getElementDeclIndex(element, TOP_LEVEL_SCOPE);
        }
        if (elementIndex === -1) {
          // the base-type walk needs fGrammarIsSchemaGrammar
          if (element.uri === EMPTY_STRING && elementIndex === -1 && this.fNamespacesScope !== null) {
            // fGrammar.getElementDeclIndex(element.localpart, TOP_LEVEL_SCOPE): no declarations, -1
            elementIndex = -1;
            element.uri = EMPTY_STRING;
          }
          // elementIndex == -1 && !laxThisOne: only a DEBUG println
        }
      }
      // getContentSpecType(-1) is -1; elementIndex never changes after this point on this path
      contentSpecType = elementIndex > -1 ? throwNotModeledContentSpec() : -1;
      // the schema xsi:type / abstract / nillable checks need fGrammarIsSchemaGrammar
      // contentSpecType == -1 && fValidating: not validating
      // addDefaultAttributes needs fGrammarIsSchemaGrammar
      if (this.fAttrListHandle !== -1) {
        const dupAttrs = this.fAttrList.endAttrList();
        if (dupAttrs !== null) {
          const args: (string | null)[] = [this.fStringPool.toString(element.rawname), null];
          for (let i = 0; i < dupAttrs.length; i++) {
            args[1] = this.fStringPool.toString(dupAttrs[i]!);
            this.fErrorReporter.reportError(XMLNS_DOMAIN, XM.MSG_ATTRIBUTE_NOT_UNIQUE, XM.WFC_UNIQUE_ATT_SPEC, [...args], EH.ERRORTYPE_RECOVERABLE_ERROR);
          }
        }
      }
      if (this.fAttrListHandle !== -1 && !this.fNeedValidationOff) {
        let index = this.fAttrList.getFirstAttr(this.fAttrListHandle);
        while (index !== -1) {
          const attrNameIndex = attrList.getAttrName(index);
          const _xmlns = this.fStringPool.addSymbol("xmlns");
          if (attrNameIndex !== _xmlns && attrList.getAttrPrefix(index) !== _xmlns) {
            if (this.fGrammar !== null) {
              // getAttDefByElementIndex(-1, ...) is -1; an undeclared attribute is only reported when validating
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
                this.fErrorReporter.reportError(XMLNS_DOMAIN, XM.MSG_PREFIX_DECLARED, XM.NC_PREFIX_DECLARED,
                  [this.fStringPool.toString(attPrefix)], EH.ERRORTYPE_RECOVERABLE_ERROR);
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
    // fBufferDatatype needs fValidating
    this.fInElementContent = contentSpecType === 4; // XMLElementDecl.TYPE_CHILDREN
  }
}

function throwNotModeledContentSpec(): never {
  throw new XercesNotModeled("XMLValidator.getContentSpecType for a declared element");
}
