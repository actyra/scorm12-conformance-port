/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/dtd/DTDGrammar.java and
 * src/org/apache/xerces/validators/common/GrammarResolverImpl.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The slice ADLDOMParser reaches. DTDGrammar's event methods build a private "grammar document"
 * (a DocumentImpl with <dtd>, <doctypeDecl>, <entityDecl>, ... elements). That document is handed out
 * only through setGrammarDocument/getGrammarDocument, which DOMParser reads only when the
 * grammar-access feature is on; ADL never turns it on. Nothing else reads it, so those methods are
 * translated as what they return and nothing more.
 *
 * The element-declaration side (addElementDecl, addAttDef, content specs) is not reached: the
 * corpus has no <!ELEMENT>, <!ATTLIST> or <!NOTATION>, and the DTD scanner throws XercesNotModeled
 * on them. With no element declarations, every element-decl lookup answers -1 (not found), which
 * is what Grammar.getElementDeclIndex returns for an empty grammar.
 */
import type { QName } from "./CharDataChunk.ts";
import type { StringPool } from "./StringPool.ts";

export class DTDGrammar {
  private fStringPool: StringPool;

  constructor(stringPool: StringPool) {
    this.fStringPool = stringPool;
  }

  reset(stringPool: StringPool): void {
    this.fStringPool = stringPool;
  }

  getStringPool(): StringPool {
    return this.fStringPool;
  }

  callStartDTD(): void {}
  callEndDTD(): void {}
  doctypeDecl(_rootElement: QName, _publicId: number, _systemId: number): void {}
  startReadingFromExternalSubset(_publicId: number, _systemId: number): void {}
  stopReadingFromExternalSubset(): void {}

  /** returns true: DTDGrammar.startEntityDecl always does */
  startEntityDecl(_isPE: boolean, _entityName: number): boolean {
    return true;
  }
  endEntityDecl(): void {}
  addInternalPEDecl(_name: number, _value: number): number {
    return -1;
  }
  addExternalPEDecl(_name: number, _publicId: number, _systemId: number): number {
    return -1;
  }
  addInternalEntityDecl(_name: number, _value: number): number {
    return -1;
  }
  addExternalEntityDecl(_name: number, _publicId: number, _systemId: number): number {
    return -1;
  }
  addUnparsedEntityDecl(_name: number, _publicId: number, _systemId: number, _notationName: number): number {
    return -1;
  }
  callComment(_data: number): void {}
  callProcessingInstruction(_piTarget: number, _piData: number): void {}
  internalSubset(_internalSubset: number): void {}

  /** Grammar.getElementDeclIndex(QName, scope): no element declarations, so -1 */
  getElementDeclIndex(_element: QName, _scopeIndex: number): number {
    return -1;
  }
}

/** GrammarResolverImpl: a namespace-keyed table of grammars. */
export class GrammarResolver {
  private fGrammarRegistry = new Map<string, DTDGrammar>();

  getGrammar(nameSpaceKey: string): DTDGrammar | null {
    return this.fGrammarRegistry.get(nameSpaceKey) ?? null;
  }

  putGrammar(nameSpaceKey: string, grammar: DTDGrammar): void {
    this.fGrammarRegistry.set(nameSpaceKey, grammar);
  }

  clearGrammarResolver(): void {
    this.fGrammarRegistry.clear();
  }
}
