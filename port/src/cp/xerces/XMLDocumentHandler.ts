/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLDocumentHandler.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The char[] overloads of characters/ignorableWhitespace are left out: DOMParser asks for string
 * handles (initHandlers(false, ...)), so the char[] path never runs. DTDHandler.elementDecl is in (an
 * <!ELEMENT> with EMPTY or ANY content reaches it); attlistDecl and notationDecl are left out with the
 * DTD constructs they report (the DTD scanner throws XercesNotModeled before reaching them).
 */
import type { QName } from "./CharDataChunk.ts";
import type { Provider } from "./XMLContentSpec.ts";
import type { XMLAttrList } from "./XMLAttrList.ts";

export interface XMLDocumentHandler {
  startDocument(): void;
  endDocument(): void;
  xmlDecl(version: number, encoding: number, standalone: number): void;
  textDecl(version: number, encoding: number): void;
  startNamespaceDeclScope(prefix: number, uri: number): void;
  endNamespaceDeclScope(prefix: number): void;
  startElement(element: QName, attrList: XMLAttrList, attrListHandle: number): void;
  endElement(element: QName): void;
  startEntityReference(entityName: number, entityType: number, entityContext: number): void;
  endEntityReference(entityName: number, entityType: number, entityContext: number): void;
  processingInstruction(target: number, data: number): void;
  comment(comment: number): void;
  characters(data: number): void;
  ignorableWhitespace(data: number): void;
  startCDATA(): void;
  endCDATA(): void;
}

export interface DTDHandler {
  startDTD(rootElement: QName, publicId: number, systemId: number): void;
  internalSubset(internalSubset: number): void;
  elementDecl(elementDecl: QName, contentSpecType: number, contentSpecIndex: number, contentSpecProvider: Provider): void;
  textDecl(version: number, encoding: number): void;
  endDTD(): void;
  internalPEDecl(entityName: number, entityValue: number): void;
  externalPEDecl(entityName: number, publicId: number, systemId: number): void;
  internalEntityDecl(entityName: number, entityValue: number): void;
  externalEntityDecl(entityName: number, publicId: number, systemId: number): void;
  unparsedEntityDecl(entityName: number, publicId: number, systemId: number, notationName: number): void;
  processingInstruction(targetIndex: number, dataIndex: number): void;
  comment(dataIndex: number): void;
}
