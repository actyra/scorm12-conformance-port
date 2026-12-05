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
 * Element declarations: addElementDecl(QName, int, int, boolean), the putElementNameMapping override
 * and ensureElementDeclCapacity are translated (an <!ELEMENT> with EMPTY or ANY content reaches them;
 * the Meta-data corpus runs them). addElementDecl's first statements build the grammar document's
 * <elementDecl> element (name, xmlns:prefix, type = fStringPool.toString(contentSpecType)); like the
 * other grammar-document methods that part is left out, as nothing reads it. getElementDeclIndex(QName,
 * int) is DTDGrammar's override (Grammar's getElementDeclIndex_QI here): super.getElementDeclIndex(
 * element.rawname, -1), i.e. the (int, int) overload; putElementNameMapping stores under that same key
 * (uri EMPTY_STRING, localpart = the raw name). Left out (never run): addElementDecl(QName),
 * setElementDeclDTD, setElementDeclIsExternal, getElementDeclIsExternal, addAttDef and the content-spec
 * methods. fElementDeclMap is allocated with fElementDeclIsExternal, as ensureElementDeclCapacity does,
 * and never read.
 *
 * GrammarResolverImpl now lives in common/GrammarResolverImpl.ts; it is re-exported below under the
 * stage-2 name GrammarResolver.
 */
import { QName } from "./CharDataChunk.ts";
import { Grammar, newChunks, resizeChunks, row, rowOrNull, setRow } from "./common/Grammar.ts";
import { XMLElementDecl } from "./common/XMLElementDecl.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";

export { GrammarResolverImpl as GrammarResolver } from "./common/GrammarResolverImpl.ts";

const CHUNK_SHIFT = 8; // 2^8 = 256
const CHUNK_SIZE = 1 << CHUNK_SHIFT;
const CHUNK_MASK = CHUNK_SIZE - 1;
const INITIAL_CHUNK_COUNT = 1 << (10 - CHUNK_SHIFT); // 2^10 = 1k

export class DTDGrammar extends Grammar {
  private fStringPool: StringPool;
  /** Temporary element declaration. */
  private fElementDecl = new XMLElementDecl();
  /** Element declaration "is external" flags, by chunk. */
  private fElementDeclIsExternal: (Int32Array | null)[] = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  /** Element declaration map (allocated with the flags; never read). */
  private fElementDeclMap: (Int32Array | null)[] = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  /** Temporary qualified name. */
  private fQName = new QName();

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

  /**
   * Add an element declaration (addElementDecl(QName, int, int, boolean)). The <elementDecl> element of
   * the grammar document is not built (see the header).
   */
  addElementDecl(elementDecl: QName, contentSpecType: number, contentSpec: number, isExternal: boolean): number {
    // create element decl
    const elementDeclIndex = this.createElementDecl();

    // set element decl values
    this.fElementDecl.clear();
    this.fElementDecl.name.setQName(elementDecl);
    this.fElementDecl.type = contentSpecType;
    this.fElementDecl.contentSpecIndex = contentSpec;
    this.setElementDecl(elementDeclIndex, this.fElementDecl);

    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    row(this.fElementDeclIsExternal, chunk, "DTDGrammar.fElementDeclIsExternal")[index] = isExternal ? 1 : 0;

    // return index
    return elementDeclIndex;
  }

  /** DTDGrammar's override: the mapping key is the raw name, with no namespace */
  override putElementNameMapping(name: QName, scope: number, elementDeclIndex: number): void {
    this.fQName.uri = EMPTY_STRING;
    this.fQName.localpart = name.rawname;
    super.putElementNameMapping(this.fQName, scope, elementDeclIndex);
  }

  /** Ensures storage for element declaration mappings. */
  #ensureElementDeclCapacity(chunk: number): void {
    if (chunk >= this.fElementDeclMap.length) {
      this.fElementDeclMap = resizeChunks(this.fElementDeclMap, this.fElementDeclMap.length * 2);
      this.fElementDeclIsExternal = resizeChunks(this.fElementDeclIsExternal, this.fElementDeclIsExternal.length * 2);
    } else if (rowOrNull(this.fElementDeclMap, chunk) !== null) {
      return;
    }
    setRow(this.fElementDeclMap, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.fElementDeclIsExternal, chunk, new Int32Array(CHUNK_SIZE));
  }

  /** Java getElementDeclIndex(QName, int): looks the element up by its raw name in scope -1 */
  override getElementDeclIndex_QI(element: QName, _scopeIndex: number): number {
    return super.getElementDeclIndex_II(element.rawname, -1);
  }

  /** Is this grammar a DTD? */
  override isDTD(): boolean {
    return true;
  }
}
