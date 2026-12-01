/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/dtd/DTDGrammar.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The slice ADLDOMParser reaches. DTDGrammar extends Grammar (common/Grammar.ts), whose constructor
 * runs first, as in Java. DTDGrammar's event methods build a private "grammar document"
 * (a DocumentImpl with <dtd>, <doctypeDecl>, <entityDecl>, ... elements). That document is handed out
 * only through setGrammarDocument/getGrammarDocument, which DOMParser reads only when the
 * grammar-access feature is on; ADL never turns it on. Nothing else reads it, so those methods are
 * translated as what they return and nothing more.
 *
 * The element-declaration side (addElementDecl, addAttDef, content specs) is not reached: the
 * corpus has no <!ELEMENT>, <!ATTLIST> or <!NOTATION>, and the DTD scanner throws XercesNotModeled
 * on them. getElementDeclIndex(QName, int) is DTDGrammar's override (Grammar's
 * getElementDeclIndex_QI here): super.getElementDeclIndex(element.rawname, -1), i.e. the (int, int)
 * overload. Left out (never run on the corpus): the putElementNameMapping override, setElementDeclDTD,
 * and every other declaration method.
 *
 * GrammarResolverImpl now lives in common/GrammarResolverImpl.ts; it is re-exported below under the
 * stage-2 name GrammarResolver.
 */
import type { QName } from "./CharDataChunk.ts";
import { Grammar } from "./common/Grammar.ts";
import type { StringPool } from "./StringPool.ts";

export { GrammarResolverImpl as GrammarResolver } from "./common/GrammarResolverImpl.ts";

export class DTDGrammar extends Grammar {
  private fStringPool: StringPool;

  constructor(stringPool: StringPool) {
    super();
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

  /** Java getElementDeclIndex(QName, int): looks the element up by its raw name in scope -1 */
  override getElementDeclIndex_QI(element: QName, _scopeIndex: number): number {
    return super.getElementDeclIndex_II(element.rawname, -1);
  }

  /** Is this grammar a DTD? */
  override isDTD(): boolean {
    return true;
  }
}
