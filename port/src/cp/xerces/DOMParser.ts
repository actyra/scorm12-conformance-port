/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/parsers/DOMParser.java, with the parts
 * of src/org/apache/xerces/dom/{CoreDocumentImpl,ElementNSImpl,AttrNSImpl,ElementImpl,AttributeMap,
 * NamedNodeMapImpl}.java that the full-expansion path calls), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * ADLDOMParser turns defer-node-expansion off, so only the "full node expansion" branches (fDocumentImpl
 * != null) are translated; the DeferredDocumentImpl branches are not reached. Grammar access is off, so
 * the branches that build a schema-like picture of the DTD under the DocumentType are not reached
 * either. The nodes are the classes of src/cp/dom.ts. The document node, the DocumentType and its
 * entity map are kept here: they sit outside the root element, and only two facts about them are
 * observable through the root (the document's first element child, and whether a declared entity
 * already has children when an entity reference ends).
 *
 * Left out: element/attlist/notation declarations (the DTD scanner throws XercesNotModeled before
 * reporting them), the char[] overloads, the SAX feature/property tables and copyInto.
 */
import { CDATA_SECTION_NODE, Comment, ELEMENT_NODE, Element, EntityRef, ProcessingInstruction, TEXT_NODE, Text, type Attr, type XNode } from "../dom.ts";
import type { QName } from "./CharDataChunk.ts";
import { XercesNotModeled, npe, throwJava } from "./java.ts";
import { XMLParser } from "./XMLParser.ts";
import type { XMLAttrList } from "./XMLAttrList.ts";
import type { Provider } from "./XMLContentSpec.ts";
import type { DTDHandler, XMLDocumentHandler } from "./XMLDocumentHandler.ts";
import * as EH from "./XMLEntityHandler.ts";

const XMLNS_URI = "http://www.w3.org/2000/xmlns/";

/** DocumentImpl: the children of the document node */
export class DocumentNode {
  children: XNode[] = [];
  /** DocumentTypeImpl.getEntities(): entity name -> the EntityImpl's child count */
  documentType: { entities: Map<string, { childCount: number }> } | null = null;

  /** getDocumentElement(): the first Element child */
  getDocumentElement(): Element | null {
    for (const c of this.children) {
      if (c.nodeType === ELEMENT_NODE) return c as Element;
    }
    return null;
  }
}

type CurrentNode = Element | EntityRef | DocumentNode;

export class DOMParser extends XMLParser implements XMLDocumentHandler, DTDHandler {
  private fDocumentImpl: DocumentNode | null = null;
  private fCurrentElementNode: CurrentNode | null = null;
  private fInDTD = false;
  private fWithinElement = false;
  private fInCDATA = false;
  private fAmpIndex = -1;
  private fLtIndex = -1;
  private fGtIndex = -1;
  private fAposIndex = -1;
  private fQuotIndex = -1;
  private fSeenRootElement = false;
  private fCurrentEntityName = -1;
  private fDeferNodeExpansion = true;
  private fCreateEntityReferenceNodes = true;
  private fIncludeIgnorableWhitespace = true;
  private readonly fGrammarAccess = false;

  constructor() {
    super();
    this.initHandlers(false, this, this);
    this.init();
    this.setCreateEntityReferenceNodes(true);
    this.setDeferNodeExpansion(true);
    this.setIncludeIgnorableWhitespace(true);
  }

  getDocument(): DocumentNode | null {
    return this.fDocumentImpl;
  }

  /** DOMParser.resetOrCopy(): XMLParser's, then init() */
  protected override resetOrCopy(): void {
    super.resetOrCopy();
    this.init();
  }

  protected init(): void {
    this.fCurrentEntityName = -1;
    this.fDocumentImpl = null;
    this.fCurrentElementNode = null;
    this.fInDTD = false;
    this.fWithinElement = false;
    this.fInCDATA = false;
    this.fAmpIndex = this.fStringPool.addSymbol("amp");
    this.fLtIndex = this.fStringPool.addSymbol("lt");
    this.fGtIndex = this.fStringPool.addSymbol("gt");
    this.fAposIndex = this.fStringPool.addSymbol("apos");
    this.fQuotIndex = this.fStringPool.addSymbol("quot");
    this.fSeenRootElement = false;
    // fAttrList = new XMLAttrList(fStringPool): used only by the grammar-access branches
  }

  setDeferNodeExpansion(deferNodeExpansion: boolean): void {
    this.fDeferNodeExpansion = deferNodeExpansion;
  }
  setCreateEntityReferenceNodes(create: boolean): void {
    this.fCreateEntityReferenceNodes = create;
  }
  setIncludeIgnorableWhitespace(include: boolean): void {
    this.fIncludeIgnorableWhitespace = include;
  }
  setFeatureValidation(flag: boolean): void {
    this.setValidation(flag);
  }
  setFeatureContinueAfterFatalError(flag: boolean): void {
    this.setContinueAfterFatalError(flag);
  }

  /**
   * DOMParser.setFeature -> XMLParser.setFeature, for the feature identifiers the original sets
   * (ADLDOMParser, XMLValidator.parseSchemaLocation's schema parser, TraverseSchema's import parsers).
   * Any other identifier is not modeled.
   */
  setFeature(featureId: string, state: boolean): void {
    switch (featureId) {
      case "http://apache.org/xml/features/dom/defer-node-expansion":
        if (this.fParseInProgress_()) throwJava("SAXNotSupportedException", "PAR004 Cannot setFeature(" + featureId + "): parse is in progress.\n" + featureId);
        this.setDeferNodeExpansion(state);
        return;
      case "http://apache.org/xml/features/dom/include-ignorable-whitespace":
        this.setIncludeIgnorableWhitespace(state);
        return;
      case "http://xml.org/sax/features/validation":
        this.setValidation(state);
        return;
      case "http://xml.org/sax/features/namespaces":
        this.setNamespaces(state);
        return;
      case "http://apache.org/xml/features/continue-after-fatal-error":
        this.setContinueAfterFatalError(state);
        return;
      case "http://apache.org/xml/features/validation/schema":
        this.setValidationSchema(state);
        return;
    }
    throw new XercesNotModeled("DOMParser.setFeature(" + featureId + ")");
  }

  private current(): CurrentNode {
    return this.fCurrentElementNode ?? npe("DOMParser.fCurrentElementNode");
  }

  /** Node.appendChild on the current node */
  private appendToCurrent(n: XNode): void {
    const cur = this.current();
    if (cur instanceof DocumentNode) {
      n.parent = null;
      cur.children.push(n);
    } else {
      cur.appendChild(n);
    }
  }

  /** Node.getParentNode */
  private parentOf(n: CurrentNode): CurrentNode | null {
    if (n instanceof DocumentNode) return null;
    if (n.parent !== null) return n.parent;
    const doc = this.fDocumentImpl;
    if (doc !== null && doc.children.includes(n)) return doc;
    return null;
  }

  private str(index: number): string | null {
    return this.fStringPool.toString(index);
  }

  // ---- XMLDocumentHandler ----

  startDocument(): void {
    if (this.fDeferNodeExpansion) {
      throw new XercesNotModeled("DOMParser deferred node expansion (DeferredDocumentImpl)");
    }
    // isDocumentImpl: the document class is the default org.apache.xerces.dom.DocumentImpl
    this.fDocumentImpl = new DocumentNode();
    // fDocumentImpl.setErrorChecking(false)
    this.fCurrentElementNode = this.fDocumentImpl;
  }

  endDocument(): void {
    // setErrorChecking(true) and DocumentType.setReadOnly: not observable through the root
  }

  xmlDecl(versionIndex: number, encodingIndex: number, standaloneIndex: number): void {
    // standalone = toString(standaloneIndex).equals("yes"); setVersion/setEncoding/setStandalone
    const standalone = standaloneIndex !== -1 ? (this.str(standaloneIndex) ?? npe("DOMParser.xmlDecl standalone")) === "yes" : false;
    void standalone;
    this.str(versionIndex);
    this.str(encodingIndex);
  }

  textDecl(_versionIndex: number, _encodingIndex: number): void {
    if (this.fDocumentImpl !== null) {
      const dt = this.fDocumentImpl.documentType ?? npe("DOMParser.textDecl: fDocumentType");
      // entities.getNamedItem(fCurrentElementNode.getNodeName()): setVersion/setEncoding on the entity
      void dt;
    }
  }

  startNamespaceDeclScope(_prefix: number, _uri: number): void {}
  endNamespaceDeclScope(_prefix: number): void {}

  startElement(elementQName: QName, xmlAttrList: XMLAttrList, attrListIndex: number): void {
    const nsEnabled = this.getNamespaces();
    const elementName = this.str(elementQName.rawname) ?? npe("DOMParser.startElement: element name");
    if (!this.fSeenRootElement) {
      this.fSeenRootElement = true;
      // the grammar-access copy needs fGrammarAccess
    }
    let e: Element;
    if (nsEnabled) {
      let namespaceURI: string | null = this.str(elementQName.uri) ?? npe("DOMParser.startElement: element namespace URI");
      if (namespaceURI.length === 0) {
        namespaceURI = null;
      }
      e = createElementNS(namespaceURI, elementName);
    } else {
      throw new XercesNotModeled("DOMParser.startElement with namespaces off");
    }
    let attrHandle = xmlAttrList.getFirstAttr(attrListIndex);
    while (attrHandle !== -1) {
      const attName = xmlAttrList.getAttrName(attrHandle);
      const attrName = this.str(attName) ?? npe("DOMParser.startElement: attribute name");
      const attrValue = this.str(xmlAttrList.getAttValue(attrHandle)) ?? npe("DOMParser.startElement: attribute value");
      const nsURIIndex = xmlAttrList.getAttrURI(attrHandle);
      let namespaceURI: string | null = this.str(nsURIIndex);
      const prefixIndex = xmlAttrList.getAttrPrefix(attrHandle);
      const prefix = this.str(prefixIndex);
      if ((namespaceURI ?? npe("DOMParser.startElement: attribute namespace URI")).length === 0) {
        namespaceURI = null;
      }
      if (namespaceURI === null) {
        if (prefix !== null) {
          if (prefix === "xmlns") {
            namespaceURI = XMLNS_URI;
          }
        } else if (attrName === "xmlns") {
          namespaceURI = XMLNS_URI;
        }
      }
      setAttributeNS(e, namespaceURI, attrName, attrValue);
      if (!xmlAttrList.isSpecified(attrHandle)) {
        // ((AttrImpl)e.getAttributeNode(attrName)).setSpecified(false): a schema default
        const at = findNamePoint(e.attributes, attrName, 0);
        if (at < 0) npe("DOMParser.startElement: getAttributeNode(" + attrName + ")");
        e.attributes[at]!.specified = false;
      }
      attrHandle = xmlAttrList.getNextAttr(attrHandle);
    }
    this.appendToCurrent(e);
    this.fCurrentElementNode = e;
    this.fWithinElement = true;
    let index = xmlAttrList.getFirstAttr(attrListIndex);
    while (index !== -1) {
      if (xmlAttrList.getAttType(index) === this.fStringPool.addSymbol("ID")) {
        // fDocumentImpl.putIdentifier(name, e): DocumentImpl's identifier table only serves
        // getElementById, which nothing downstream calls; the value lookup is kept for its NPE
        this.str(xmlAttrList.getAttValue(index)) ?? npe("DocumentImpl.putIdentifier: Hashtable.put(null)");
      }
      index = xmlAttrList.getNextAttr(index);
    }
    xmlAttrList.releaseAttrList(attrListIndex);
  }

  endElement(_elementQName: QName): void {
    this.fCurrentElementNode = this.parentOf(this.current());
    this.fWithinElement = false;
  }

  characters(dataIndex: number): void {
    let text: Text;
    if (this.fInCDATA) {
      text = new Text(this.fStringPool.orphanString(dataIndex) ?? npe("DOMParser.characters"), CDATA_SECTION_NODE);
    } else {
      const cur = this.current();
      if (this.fWithinElement && !(cur instanceof DocumentNode) && cur.nodeType === ELEMENT_NODE) {
        const lastChild = cur.children.length === 0 ? null : cur.children[cur.children.length - 1]!;
        if (lastChild !== null && lastChild.nodeType === TEXT_NODE) {
          (lastChild as Text).value += this.fStringPool.orphanString(dataIndex) ?? "null";
          return;
        }
      }
      text = new Text(this.fStringPool.orphanString(dataIndex) ?? npe("DOMParser.characters"));
    }
    this.appendToCurrent(text);
  }

  ignorableWhitespace(dataIndex: number): void {
    if (!this.fIncludeIgnorableWhitespace) {
      this.fStringPool.orphanString(dataIndex);
      return;
    }
    // full node expansion (DOMParser.java 1286-1311); fDocumentImpl is the DocumentImpl, so the new node
    // is marked ignorable. Text appended to an existing last text child does not change that child's flag.
    let text: Text;
    if (this.fInCDATA) {
      text = new Text(this.fStringPool.orphanString(dataIndex) ?? npe("DOMParser.ignorableWhitespace"), CDATA_SECTION_NODE);
    } else {
      const cur = this.current();
      if (this.fWithinElement && !(cur instanceof DocumentNode) && cur.nodeType === ELEMENT_NODE) {
        const lastChild = cur.children.length === 0 ? null : cur.children[cur.children.length - 1]!;
        if (lastChild !== null && lastChild.nodeType === TEXT_NODE) {
          (lastChild as Text).value += this.fStringPool.orphanString(dataIndex) ?? "null";
          return;
        }
      }
      text = new Text(this.fStringPool.orphanString(dataIndex) ?? npe("DOMParser.ignorableWhitespace"));
    }
    text.ignorable = true;
    this.appendToCurrent(text);
  }

  processingInstruction(targetIndex: number, dataIndex: number): void {
    const target = this.fStringPool.orphanString(targetIndex) ?? npe("DOMParser.processingInstruction target");
    const data = this.fStringPool.orphanString(dataIndex) ?? npe("DOMParser.processingInstruction data");
    this.appendToCurrent(new ProcessingInstruction(target, data));
  }

  comment(dataIndex: number): void {
    if (this.fInDTD && !this.fGrammarAccess) {
      this.fStringPool.orphanString(dataIndex);
    } else {
      this.appendToCurrent(new Comment(this.fStringPool.orphanString(dataIndex) ?? npe("DOMParser.comment")));
    }
  }

  startCDATA(): void {
    this.fInCDATA = true;
  }

  endCDATA(): void {
    this.fInCDATA = false;
  }

  startEntityReference(entityName: number, _entityType: number, entityContext: number): void {
    this.fCurrentEntityName = entityName;
    if (!this.fCreateEntityReferenceNodes) {
      return;
    }
    if (entityName === this.fAmpIndex || entityName === this.fGtIndex || entityName === this.fLtIndex ||
        entityName === this.fAposIndex || entityName === this.fQuotIndex) {
      return;
    }
    if (entityContext !== EH.ENTITYREF_IN_CONTENT) {
      return;
    }
    const er = new EntityRef(this.str(entityName) ?? npe("DOMParser.startEntityReference name"));
    this.appendToCurrent(er);
    this.fCurrentElementNode = er;
  }

  endEntityReference(entityName: number, _entityType: number, entityContext: number): void {
    if (!this.fCreateEntityReferenceNodes) {
      return;
    }
    if (entityName === this.fAmpIndex || entityName === this.fGtIndex || entityName === this.fLtIndex ||
        entityName === this.fAposIndex || entityName === this.fQuotIndex) {
      return;
    }
    if (entityContext !== EH.ENTITYREF_IN_CONTENT) {
      return;
    }
    const erNode = this.current();
    this.fCurrentElementNode = this.parentOf(erNode);
    if (this.fDocumentImpl !== null) {
      const entities = (this.fDocumentImpl.documentType ?? npe("DOMParser.endEntityReference: fDocumentType")).entities;
      const name = this.str(entityName) ?? npe("DOMParser.endEntityReference name");
      const entityNode = entities.get(name);
      if (entityNode === undefined || entityNode.childCount > 0) {
        return;
      }
      // the children of the reference are cloned into the Entity node
      entityNode.childCount = erNode instanceof DocumentNode ? erNode.children.length : erNode.children.length;
    }
  }

  // ---- XMLDocumentHandler.DTDHandler ----

  startDTD(rootElement: QName, publicId: number, systemId: number): void {
    this.fInDTD = true;
    if (this.fDocumentImpl !== null) {
      this.str(rootElement.rawname);
      this.str(publicId);
      this.str(systemId);
      this.fDocumentImpl.documentType = { entities: new Map() };
      // fDocumentImpl.appendChild(fDocumentType): a DocumentType is not an element, so the root is unchanged
    }
  }

  internalSubset(internalSubset: number): void {
    if (this.fDocumentImpl !== null && this.fDocumentImpl.documentType !== null) {
      this.str(internalSubset);
    }
  }

  endDTD(): void {
    this.fInDTD = false;
  }

  /** Java: if (fGrammarAccess) { ...build the grammar-access element... }; ADL leaves grammar access off */
  elementDecl(_elementDecl: QName, _contentSpecType: number, _contentSpecIndex: number, _contentSpecProvider: Provider): void {
    // grammar access off: nothing
  }

  internalPEDecl(_entityName: number, _entityValue: number): void {
    // grammar access off: nothing
  }

  externalPEDecl(_entityName: number, _publicId: number, _systemId: number): void {
    // grammar access off: nothing
  }

  internalEntityDecl(entityNameIndex: number, _entityValueIndex: number): void {
    if (this.fDocumentImpl !== null) {
      const dt = this.fDocumentImpl.documentType;
      if (dt === null) return;
      const entityName = this.str(entityNameIndex) ?? npe("DOMParser.internalEntityDecl name");
      dt.entities.set(entityName, { childCount: 0 });
    }
  }

  externalEntityDecl(entityNameIndex: number, _publicId: number, _systemId: number): void {
    if (this.fDocumentImpl !== null) {
      const entityName = this.str(entityNameIndex) ?? npe("DOMParser.externalEntityDecl name");
      const dt = this.fDocumentImpl.documentType ?? npe("DOMParser.externalEntityDecl: fDocumentType");
      dt.entities.set(entityName, { childCount: 0 });
    }
  }

  unparsedEntityDecl(entityNameIndex: number, _publicId: number, _systemId: number, _notationName: number): void {
    if (this.fDocumentImpl !== null) {
      const entityName = this.str(entityNameIndex) ?? npe("DOMParser.unparsedEntityDecl name");
      const dt = this.fDocumentImpl.documentType ?? npe("DOMParser.unparsedEntityDecl: fDocumentType");
      dt.entities.set(entityName, { childCount: 0 });
    }
  }
}

/** CoreDocumentImpl.createElementNS with errorChecking off: new ElementNSImpl */
function createElementNS(namespaceURI: string | null, qualifiedName: string): Element {
  const index = qualifiedName.indexOf(":");
  const localName = index < 0 ? qualifiedName : qualifiedName.substring(index + 1);
  return new Element(qualifiedName, localName, namespaceURI);
}

/**
 * ElementImpl.setAttributeNS(namespaceURI, qualifiedName, value). DOMParser passes the qualified
 * name where the DOM method expects a local name, so the lookup by (namespace, local name) only finds
 * an existing attribute whose local name equals the whole qualified name.
 */
function setAttributeNS(e: Element, namespaceURI: string | null, localName: string, value: string): void {
  const existing = findNamePointNS(e.attributes, namespaceURI, localName);
  if (existing >= 0) {
    e.attributes[existing]!.value = value;
    return;
  }
  // createAttributeNS(namespaceURI, localName): new AttrNSImpl, which splits the qualified name
  const index = localName.indexOf(":");
  const newAttr: Attr = {
    name: localName,
    localName: index < 0 ? localName : localName.substring(index + 1),
    namespaceURI,
    value,
    specified: true,
  };
  // AttributeMap.setNamedItemNS
  let i = findNamePointNS(e.attributes, newAttr.namespaceURI, newAttr.localName);
  if (i >= 0) {
    e.attributes[i] = newAttr;
  } else {
    i = findNamePoint(e.attributes, newAttr.name, 0);
    if (i >= 0) {
      e.attributes.splice(i, 0, newAttr);
    } else {
      i = -1 - i;
      e.attributes.splice(i, 0, newAttr);
    }
  }
}

/** NamedNodeMapImpl.findNamePoint(String namespaceURI, String name) */
function findNamePointNS(nodes: Attr[], namespaceURI: string | null, name: string): number {
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]!;
    const aNamespaceURI = a.namespaceURI;
    const aLocalName = a.localName;
    if (namespaceURI === null) {
      if (aNamespaceURI === null && name === aLocalName) return i;
    } else {
      if (namespaceURI === aNamespaceURI && name === aLocalName) return i;
    }
  }
  return -1;
}

/** NamedNodeMapImpl.findNamePoint(String name, int start): binary search by node name (String.compareTo) */
function findNamePoint(nodes: Attr[], name: string, start: number): number {
  let i = 0;
  let first = start;
  let last = nodes.length - 1;
  while (first <= last) {
    i = (first + last) >> 1;
    const n = nodes[i]!.name;
    if (name === n) return i;
    else if (name < n) last = i - 1;
    else first = i + 1;
  }
  if (first > i) i = first;
  return -1 - i;
}
