/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/Grammar.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The chunked element-decl / content-spec / attribute-decl tables shared by DTDGrammar and
 * SchemaGrammar, and the content model factory (createChildModel, buildSyntaxTree).
 *
 * Java -> TS:
 *   - Java's protected methods are public here (TypeScript has no package access, and TraverseSchema
 *     and XMLValidator call them from the Java package).
 *   - The three getElementDeclIndex overloads are getElementDeclIndex_II, _III and _QI. Not Java:
 *     getElementDeclIndex(QName, int) is also kept under its plain name for the stage-2 callers; it
 *     calls this.getElementDeclIndex_QI, so a subclass override (DTDGrammar's) is the one reached.
 *   - Java-private methods that a subclass also declares privately (ensure*Capacity, resize) are JS
 *     private (#) so that, as in Java, they are not overridden. The CHUNK_* constants are module
 *     constants for the same reason.
 *   - int[] chunks are Int32Array, object chunks arrays of T | null. A chunk index outside the outer
 *     array throws ArrayIndexOutOfBoundsException and a missing chunk NullPointerException (row()).
 *   - The grammar Document (org.w3c.dom) is an opaque object: nothing here reads it.
 *
 * Left out (never run on the corpus): clearContentModel, printElements, printAttributes,
 * printAttribute, printSyntaxTree, countLeaves, gatherAllLeaves, contentSpecTree and ChildrenList.
 * Where getContentModel / createChildModel would build a MixedContentModel or an AllContentModel
 * (neither is translated), they throw XercesNotModeled.
 */
import { QName } from "../CharDataChunk.ts";
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";
import { Hash2intTable } from "../Hash2intTable.ts";
import { VAL_CST, VAL_NPCD } from "../ImplementationMessagesData.ts";
import { XercesNotModeled, npe, throwJava } from "../java.ts";
import type { SubstitutionGroupComparator } from "../schema/SubstitutionGroupComparator.ts";
import { EMPTY_STRING } from "../StringPool.ts";
import { XMLContentSpec, type Provider } from "../XMLContentSpec.ts";
import { CMAny } from "./CMAny.ts";
import { CMBinOp } from "./CMBinOp.ts";
import { CMException } from "./CMException.ts";
import { CMLeaf } from "./CMLeaf.ts";
import type { CMNode } from "./CMNode.ts";
import { CMUniOp } from "./CMUniOp.ts";
import { DFAContentModel } from "./DFAContentModel.ts";
import { SimpleContentModel } from "./SimpleContentModel.ts";
import { XMLAttributeDecl } from "./XMLAttributeDecl.ts";
import { XMLElementDecl } from "./XMLElementDecl.ts";
import type { XMLContentModel } from "./XMLContentModel.ts";

const CHUNK_SHIFT = 8; // 2^8 = 256
const CHUNK_SIZE = 1 << CHUNK_SHIFT;
const CHUNK_MASK = CHUNK_SIZE - 1;
const INITIAL_CHUNK_COUNT = 1 << (10 - CHUNK_SHIFT); // 2^10 = 1k

const LIST_FLAG = 0x8000;
const LIST_MASK = ~LIST_FLAG;

/** array[chunk] of a Java T[][]: AIOOBE outside the outer array, NPE for a chunk never allocated */
export function row<T>(array: readonly (T | null)[], chunk: number, what: string): T {
  if (chunk < 0 || chunk >= array.length) throwJava("ArrayIndexOutOfBoundsException", String(chunk));
  return array[chunk] ?? npe(what + "[" + chunk + "]");
}

/** array[chunk] of a Java T[][], null for a chunk never allocated; AIOOBE outside the outer array */
export function rowOrNull<T>(array: readonly (T | null)[], chunk: number): T | null {
  if (chunk < 0 || chunk >= array.length) throwJava("ArrayIndexOutOfBoundsException", String(chunk));
  return array[chunk]!;
}

/** array[chunk] = value of a Java T[][], with the bounds check */
export function setRow<T>(array: (T | null)[], chunk: number, value: T): void {
  if (chunk < 0 || chunk >= array.length) throwJava("ArrayIndexOutOfBoundsException", String(chunk));
  array[chunk] = value;
}

/** new T[n][] */
export function newChunks<T>(n: number): (T | null)[] {
  return new Array<T | null>(n).fill(null);
}

/** resize(T[][], newsize): a longer outer array holding the same chunks */
export function resizeChunks<T>(array: readonly (T | null)[], newsize: number): (T | null)[] {
  const newarray = newChunks<T>(newsize);
  if (array.length > newsize) throwJava("ArrayIndexOutOfBoundsException", "arraycopy");
  for (let i = 0; i < array.length; i++) newarray[i] = array[i]!;
  return newarray;
}

/** new T[n], every entry null */
function nulls<T>(n: number): (T | null)[] {
  return new Array<T | null>(n).fill(null);
}

export class Grammar implements Provider {
  /** Signifies top level scope (-1). */
  static readonly TOP_LEVEL_SCOPE = -1;

  // basic information

  private fGrammarDocument: object | null = null;

  // element decl tables

  private fElementDeclCount = 0;
  #fElementDeclName = newChunks<(QName | null)[]>(INITIAL_CHUNK_COUNT);
  #fElementDeclType = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fElementDeclDatatypeValidator = newChunks<(DatatypeValidator | null)[]>(INITIAL_CHUNK_COUNT);
  #fElementDeclContentSpecIndex = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fElementDeclFirstAttributeDeclIndex = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fElementDeclLastAttributeDeclIndex = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fElementDeclUnique = newChunks<(unknown[] | null)[]>(INITIAL_CHUNK_COUNT);
  #fElementDeclKey = newChunks<(unknown[] | null)[]>(INITIAL_CHUNK_COUNT);
  #fElementDeclKeyRef = newChunks<(unknown[] | null)[]>(INITIAL_CHUNK_COUNT);

  // content spec tables

  private fContentSpecCount = 0;
  #fContentSpecType = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fContentSpecValue = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fContentSpecOtherValue = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fContentSpecValidator = newChunks<(XMLContentModel | null)[]>(INITIAL_CHUNK_COUNT);

  // attribute decl tables

  private fAttributeDeclCount = 0;
  #fAttributeDeclName = newChunks<(QName | null)[]>(INITIAL_CHUNK_COUNT);
  #fAttributeDeclType = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fAttributeDeclEnumeration = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fAttributeDeclDefaultType = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  #fAttributeDeclDatatypeValidator = newChunks<(DatatypeValidator | null)[]>(INITIAL_CHUNK_COUNT);
  #fAttributeDeclDefaultValue = newChunks<(string | null)[]>(INITIAL_CHUNK_COUNT);
  #fAttributeDeclNextAttributeDeclIndex = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);

  // scope mapping tables

  private fElementNameAndScopeToElementDeclIndexMapping = new Hash2intTable();

  // temp vars

  private fQName1: QName = new QName();
  private fQName2: QName = new QName();

  private fLeafCount = 0;

  //
  // Public methods
  //

  getGrammarDocument(): object | null {
    return this.fGrammarDocument;
  }

  getElementDeclIndex_II(localpartIndex: number, scopeIndex: number): number {
    if (localpartIndex > -1 && scopeIndex > -2) {
      return this.fElementNameAndScopeToElementDeclIndexMapping.get(EMPTY_STRING, localpartIndex, scopeIndex);
    }
    return -1;
  }

  getElementDeclIndex_III(uriIndex: number, localpartIndex: number, scopeIndex: number): number {
    if (localpartIndex > -1 && scopeIndex > -2) {
      return this.fElementNameAndScopeToElementDeclIndexMapping.get(uriIndex, localpartIndex, scopeIndex);
    }
    return -1;
  }

  getElementDeclIndex_QI(element: QName, scopeIndex: number): number {
    if (element.localpart > -1 && scopeIndex > -2) {
      return this.fElementNameAndScopeToElementDeclIndexMapping.get(element.uri, element.localpart, scopeIndex);
    }
    return -1;
  }

  /** Not Java: the stage-2 name of getElementDeclIndex(QName, int); dispatches to getElementDeclIndex_QI. */
  getElementDeclIndex(element: QName, scopeIndex: number): number {
    return this.getElementDeclIndex_QI(element, scopeIndex);
  }

  getElementDecl(elementDeclIndex: number, elementDecl: XMLElementDecl): boolean {
    if (elementDeclIndex < 0 || elementDeclIndex >= this.fElementDeclCount) {
      return false;
    }

    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;

    elementDecl.name.setQName(row(this.#fElementDeclName, chunk, "Grammar.fElementDeclName")[index] ?? npe("Grammar.fElementDeclName"));
    const typeRow = row(this.#fElementDeclType, chunk, "Grammar.fElementDeclType");
    if (typeRow[index] === -1) {
      elementDecl.type = -1;
      elementDecl.list = false;
    } else {
      elementDecl.type = typeRow[index]! & LIST_MASK;
      elementDecl.list = (typeRow[index]! & LIST_FLAG) !== 0;
    }
    elementDecl.datatypeValidator = row(this.#fElementDeclDatatypeValidator, chunk, "Grammar.fElementDeclDatatypeValidator")[index]!;
    elementDecl.contentSpecIndex = row(this.#fElementDeclContentSpecIndex, chunk, "Grammar.fElementDeclContentSpecIndex")[index]!;

    // copy identity constraints
    elementDecl.unique.length = 0;
    const u = row(this.#fElementDeclUnique, chunk, "Grammar.fElementDeclUnique")[index]!;
    const ucount = u !== null ? u.length : 0;
    for (let i = 0; i < ucount; i++) {
      elementDecl.unique.push(u![i]);
    }
    elementDecl.key.length = 0;
    const k = row(this.#fElementDeclKey, chunk, "Grammar.fElementDeclKey")[index]!;
    const kcount = k !== null ? k.length : 0;
    for (let i = 0; i < kcount; i++) {
      elementDecl.key.push(k![i]);
    }
    elementDecl.keyRef.length = 0;
    const kr = row(this.#fElementDeclKeyRef, chunk, "Grammar.fElementDeclKeyRef")[index]!;
    const krcount = kr !== null ? kr.length : 0;
    for (let i = 0; i < krcount; i++) {
      elementDecl.keyRef.push(kr![i]);
    }

    return true;
  }

  getFirstAttributeDeclIndex(elementDeclIndex: number): number {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;

    return row(this.#fElementDeclFirstAttributeDeclIndex, chunk, "Grammar.fElementDeclFirstAttributeDeclIndex")[index]!;
  }

  getNextAttributeDeclIndex(attributeDeclIndex: number): number {
    const chunk = attributeDeclIndex >> CHUNK_SHIFT;
    const index = attributeDeclIndex & CHUNK_MASK;

    return row(this.#fAttributeDeclNextAttributeDeclIndex, chunk, "Grammar.fAttributeDeclNextAttributeDeclIndex")[index]!;
  }

  getContentSpec(contentSpecIndex: number, contentSpec: XMLContentSpec): boolean {
    if (contentSpecIndex < 0 || contentSpecIndex >= this.fContentSpecCount) return false;

    const chunk = contentSpecIndex >> CHUNK_SHIFT;
    const index = contentSpecIndex & CHUNK_MASK;

    contentSpec.type = row(this.#fContentSpecType, chunk, "Grammar.fContentSpecType")[index]!;
    contentSpec.value = row(this.#fContentSpecValue, chunk, "Grammar.fContentSpecValue")[index]!;
    contentSpec.otherValue = row(this.#fContentSpecOtherValue, chunk, "Grammar.fContentSpecOtherValue")[index]!;
    return true;
  }

  /** protected */
  existContentModel(contentSpecIndex: number): boolean {
    if (contentSpecIndex < 0 || contentSpecIndex >= this.fContentSpecCount) return false;

    const chunk = contentSpecIndex >> CHUNK_SHIFT;
    const index = contentSpecIndex & CHUNK_MASK;

    return row(this.#fContentSpecValidator, chunk, "Grammar.fContentSpecValidator")[index] !== null;
  }

  /** throws Exception */
  getElementContentModel(elementDeclIndex: number, comparator: SubstitutionGroupComparator | null): XMLContentModel | null {
    if (elementDeclIndex < 0 || elementDeclIndex >= this.fElementDeclCount) return null;

    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;

    const contentType = row(this.#fElementDeclType, chunk, "Grammar.fElementDeclType")[index]!;

    return this.getContentModel(row(this.#fElementDeclContentSpecIndex, chunk, "Grammar.fElementDeclContentSpecIndex")[index]!, contentType, comparator);
  }

  /** throws Exception */
  getContentModel(contentSpecIndex: number, contentType: number, comparator: SubstitutionGroupComparator | null): XMLContentModel | null {
    if (contentSpecIndex < 0 || contentSpecIndex >= this.fContentSpecCount) return null;

    const chunk = contentSpecIndex >> CHUNK_SHIFT;
    const index = contentSpecIndex & CHUNK_MASK;

    let contentModel = row(this.#fContentSpecValidator, chunk, "Grammar.fContentSpecValidator")[index]!;

    // If we have one, just return that. Otherwise, gotta create one
    if (contentModel !== null) return contentModel;

    if (contentType === XMLElementDecl.TYPE_SIMPLE) {
      return null;
    }

    // Get the type of content this element has
    const expendedIndex = this.convertContentSpecTree(contentSpecIndex);

    const contentSpec = new XMLContentSpec();
    this.getContentSpec(expendedIndex, contentSpec);

    // And create the content model according to the spec type

    if (contentType === XMLElementDecl.TYPE_MIXED_SIMPLE) {
      //
      //  just create a mixed content model object. This type of
      //  content model is optimized for simple mixed content validation.
      //
      throw new XercesNotModeled("Grammar.getContentModel: MixedContentModel (TYPE_MIXED_SIMPLE)");
    } else if (contentType === XMLElementDecl.TYPE_MIXED_COMPLEX) {
      //
      // For Schema, we need a more complex model.   Create a child model as
      // per the element-only case, unless there are actually no children in
      // the model.  If that's the case, we can use the Mixed Content Model for
      // DTDs.
      contentModel = this.createChildModel(expendedIndex, true);
    } else if (contentType === XMLElementDecl.TYPE_CHILDREN) {
      //  This method will create an optimal model for the complexity
      //  of the element's defined model. If it's simple, it will create
      //  a SimpleContentModel object. If it's a simple list, it will
      //  create a SimpleListContentModel object. If it's complex, it
      //  will create a DFAContentModel object.
      //
      contentModel = this.createChildModel(expendedIndex, false);
    } else {
      throw new CMException(VAL_CST);
    }

    // Add the new model to the content model for this element

    row(this.#fContentSpecValidator, chunk, "Grammar.fContentSpecValidator")[index] = contentModel;

    //build it  ..... in XMLValidator
    if (contentModel !== null) contentModel.setSubstitutionGroupComparator(comparator);

    return contentModel;
  }

  getAttributeDecl(attributeDeclIndex: number, attributeDecl: XMLAttributeDecl): boolean {
    if (attributeDeclIndex < 0 || attributeDeclIndex >= this.fAttributeDeclCount) {
      return false;
    }
    const chunk = attributeDeclIndex >> CHUNK_SHIFT;
    const index = attributeDeclIndex & CHUNK_MASK;

    attributeDecl.name.setQName(row(this.#fAttributeDeclName, chunk, "Grammar.fAttributeDeclName")[index] ?? npe("Grammar.fAttributeDeclName"));

    const typeRow = row(this.#fAttributeDeclType, chunk, "Grammar.fAttributeDeclType");
    if (typeRow[index] === -1) {
      attributeDecl.type = -1;
      attributeDecl.list = false;
    } else {
      attributeDecl.type = typeRow[index]! & LIST_MASK;
      attributeDecl.list = (typeRow[index]! & LIST_FLAG) !== 0;
    }
    attributeDecl.datatypeValidator = row(this.#fAttributeDeclDatatypeValidator, chunk, "Grammar.fAttributeDeclDatatypeValidator")[index]!;
    attributeDecl.enumeration = row(this.#fAttributeDeclEnumeration, chunk, "Grammar.fAttributeDeclEnumeration")[index]!;
    attributeDecl.defaultType = row(this.#fAttributeDeclDefaultType, chunk, "Grammar.fAttributeDeclDefaultType")[index]!;
    attributeDecl.defaultValue = row(this.#fAttributeDeclDefaultValue, chunk, "Grammar.fAttributeDeclDefaultValue")[index]!;
    return true;
  }

  //
  // Protected methods (public here)
  //

  setGrammarDocument(grammarDocument: object | null): void {
    this.fGrammarDocument = grammarDocument;
  }

  /** SchemaGrammar overrides this and does a conversion */
  convertContentSpecTree(index: number): number {
    return index;
  }

  createElementDecl(): number {
    const chunk = this.fElementDeclCount >> CHUNK_SHIFT;
    const index = this.fElementDeclCount & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    row(this.#fElementDeclName, chunk, "Grammar.fElementDeclName")[index] = new QName();
    row(this.#fElementDeclType, chunk, "Grammar.fElementDeclType")[index] = -1;
    row(this.#fElementDeclDatatypeValidator, chunk, "Grammar.fElementDeclDatatypeValidator")[index] = null;
    row(this.#fElementDeclContentSpecIndex, chunk, "Grammar.fElementDeclContentSpecIndex")[index] = -1;
    row(this.#fElementDeclFirstAttributeDeclIndex, chunk, "Grammar.fElementDeclFirstAttributeDeclIndex")[index] = -1;
    row(this.#fElementDeclLastAttributeDeclIndex, chunk, "Grammar.fElementDeclLastAttributeDeclIndex")[index] = -1;
    return this.fElementDeclCount++;
  }

  setElementDecl(elementDeclIndex: number, elementDecl: XMLElementDecl): void {
    if (elementDeclIndex < 0 || elementDeclIndex >= this.fElementDeclCount) {
      return;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;

    (row(this.#fElementDeclName, chunk, "Grammar.fElementDeclName")[index] ?? npe("Grammar.fElementDeclName")).setQName(elementDecl.name);
    const typeRow = row(this.#fElementDeclType, chunk, "Grammar.fElementDeclType");
    typeRow[index] = elementDecl.type;
    if (elementDecl.list) {
      typeRow[index] = typeRow[index]! | LIST_FLAG;
    }
    row(this.#fElementDeclDatatypeValidator, chunk, "Grammar.fElementDeclDatatypeValidator")[index] = elementDecl.datatypeValidator;
    row(this.#fElementDeclContentSpecIndex, chunk, "Grammar.fElementDeclContentSpecIndex")[index] = elementDecl.contentSpecIndex;

    // copy identity constraints
    const ucount = elementDecl.unique.length;
    if (ucount > 0) {
      const r = row(this.#fElementDeclUnique, chunk, "Grammar.fElementDeclUnique");
      const v = r[index]!;
      if (v === null) {
        r[index] = elementDecl.unique.slice();
      } else {
        v.length = 0;
        for (let i = 0; i < ucount; i++) {
          v.push(elementDecl.unique[i]);
        }
      }
    }
    const kcount = elementDecl.key.length;
    if (kcount > 0) {
      const r = row(this.#fElementDeclKey, chunk, "Grammar.fElementDeclKey");
      const v = r[index]!;
      if (v === null) {
        r[index] = elementDecl.key.slice();
      } else {
        v.length = 0;
        for (let i = 0; i < kcount; i++) {
          v.push(elementDecl.key[i]);
        }
      }
    }
    const krcount = elementDecl.keyRef.length;
    if (krcount > 0) {
      const r = row(this.#fElementDeclKeyRef, chunk, "Grammar.fElementDeclKeyRef");
      const v = r[index]!;
      if (v === null) {
        r[index] = elementDecl.keyRef.slice();
      } else {
        v.length = 0;
        for (let i = 0; i < krcount; i++) {
          v.push(elementDecl.keyRef[i]);
        }
      }
    }

    // add the mapping information to the
    this.putElementNameMapping(elementDecl.name, elementDecl.enclosingScope, elementDeclIndex);
  }

  putElementNameMapping(name: QName, scope: number, elementDeclIndex: number): void {
    this.fElementNameAndScopeToElementDeclIndexMapping.put(name.uri, name.localpart, scope, elementDeclIndex);
  }

  setFirstAttributeDeclIndex(elementDeclIndex: number, newFirstAttrIndex: number): void {
    if (elementDeclIndex < 0 || elementDeclIndex >= this.fElementDeclCount) {
      return;
    }

    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;

    row(this.#fElementDeclFirstAttributeDeclIndex, chunk, "Grammar.fElementDeclFirstAttributeDeclIndex")[index] = newFirstAttrIndex;
    const lastRow = row(this.#fElementDeclLastAttributeDeclIndex, chunk, "Grammar.fElementDeclLastAttributeDeclIndex");
    if (lastRow[index] === -1) lastRow[index] = newFirstAttrIndex;
  }

  createContentSpec(): number {
    const chunk = this.fContentSpecCount >> CHUNK_SHIFT;
    const index = this.fContentSpecCount & CHUNK_MASK;

    this.#ensureContentSpecCapacity(chunk);
    row(this.#fContentSpecType, chunk, "Grammar.fContentSpecType")[index] = -1;
    row(this.#fContentSpecValue, chunk, "Grammar.fContentSpecValue")[index] = -1;
    row(this.#fContentSpecOtherValue, chunk, "Grammar.fContentSpecOtherValue")[index] = -1;
    row(this.#fContentSpecValidator, chunk, "Grammar.fContentSpecValidator")[index] = null;

    return this.fContentSpecCount++;
  }

  setContentSpec(contentSpecIndex: number, contentSpec: XMLContentSpec): void {
    const chunk = contentSpecIndex >> CHUNK_SHIFT;
    const index = contentSpecIndex & CHUNK_MASK;

    row(this.#fContentSpecType, chunk, "Grammar.fContentSpecType")[index] = contentSpec.type;
    row(this.#fContentSpecValue, chunk, "Grammar.fContentSpecValue")[index] = contentSpec.value;
    row(this.#fContentSpecOtherValue, chunk, "Grammar.fContentSpecOtherValue")[index] = contentSpec.otherValue;
  }

  createAttributeDecl(): number {
    const chunk = this.fAttributeDeclCount >> CHUNK_SHIFT;
    const index = this.fAttributeDeclCount & CHUNK_MASK;

    this.#ensureAttributeDeclCapacity(chunk);
    row(this.#fAttributeDeclName, chunk, "Grammar.fAttributeDeclName")[index] = new QName();
    row(this.#fAttributeDeclType, chunk, "Grammar.fAttributeDeclType")[index] = -1;
    row(this.#fAttributeDeclDatatypeValidator, chunk, "Grammar.fAttributeDeclDatatypeValidator")[index] = null;
    row(this.#fAttributeDeclEnumeration, chunk, "Grammar.fAttributeDeclEnumeration")[index] = -1;
    row(this.#fAttributeDeclDefaultType, chunk, "Grammar.fAttributeDeclDefaultType")[index] = XMLAttributeDecl.DEFAULT_TYPE_IMPLIED;
    row(this.#fAttributeDeclDefaultValue, chunk, "Grammar.fAttributeDeclDefaultValue")[index] = null;
    row(this.#fAttributeDeclNextAttributeDeclIndex, chunk, "Grammar.fAttributeDeclNextAttributeDeclIndex")[index] = -1;
    return this.fAttributeDeclCount++;
  }

  setAttributeDecl(elementDeclIndex: number, attributeDeclIndex: number, attributeDecl: XMLAttributeDecl): void {
    let attrChunk = attributeDeclIndex >> CHUNK_SHIFT;
    let attrIndex = attributeDeclIndex & CHUNK_MASK;

    (row(this.#fAttributeDeclName, attrChunk, "Grammar.fAttributeDeclName")[attrIndex] ?? npe("Grammar.fAttributeDeclName")).setQName(attributeDecl.name);

    const typeRow = row(this.#fAttributeDeclType, attrChunk, "Grammar.fAttributeDeclType");
    typeRow[attrIndex] = attributeDecl.type;
    if (attributeDecl.list) {
      typeRow[attrIndex] = typeRow[attrIndex]! | LIST_FLAG;
    }
    row(this.#fAttributeDeclEnumeration, attrChunk, "Grammar.fAttributeDeclEnumeration")[attrIndex] = attributeDecl.enumeration;
    row(this.#fAttributeDeclDefaultType, attrChunk, "Grammar.fAttributeDeclDefaultType")[attrIndex] = attributeDecl.defaultType;
    row(this.#fAttributeDeclDatatypeValidator, attrChunk, "Grammar.fAttributeDeclDatatypeValidator")[attrIndex] = attributeDecl.datatypeValidator;
    row(this.#fAttributeDeclDefaultValue, attrChunk, "Grammar.fAttributeDeclDefaultValue")[attrIndex] = attributeDecl.defaultValue;

    const elemChunk = elementDeclIndex >> CHUNK_SHIFT;
    const elemIndex = elementDeclIndex & CHUNK_MASK;
    let index = row(this.#fElementDeclFirstAttributeDeclIndex, elemChunk, "Grammar.fElementDeclFirstAttributeDeclIndex")[elemIndex]!;
    while (index !== -1) {
      if (index === attributeDeclIndex) {
        break;
      }
      attrChunk = index >> CHUNK_SHIFT;
      attrIndex = index & CHUNK_MASK;
      index = row(this.#fAttributeDeclNextAttributeDeclIndex, attrChunk, "Grammar.fAttributeDeclNextAttributeDeclIndex")[attrIndex]!;
    }
    if (index === -1) {
      const firstRow = row(this.#fElementDeclFirstAttributeDeclIndex, elemChunk, "Grammar.fElementDeclFirstAttributeDeclIndex");
      if (firstRow[elemIndex] === -1) {
        firstRow[elemIndex] = attributeDeclIndex;
      } else {
        index = row(this.#fElementDeclLastAttributeDeclIndex, elemChunk, "Grammar.fElementDeclLastAttributeDeclIndex")[elemIndex]!;
        attrChunk = index >> CHUNK_SHIFT;
        attrIndex = index & CHUNK_MASK;
        row(this.#fAttributeDeclNextAttributeDeclIndex, attrChunk, "Grammar.fAttributeDeclNextAttributeDeclIndex")[attrIndex] = attributeDeclIndex;
      }
      row(this.#fElementDeclLastAttributeDeclIndex, elemChunk, "Grammar.fElementDeclLastAttributeDeclIndex")[elemIndex] = attributeDeclIndex;
    }
  }

  isDTD(): boolean {
    return false;
  }

  //
  // Private methods
  //

  //
  //  When the element has a 'CHILDREN' model, this method is called to
  //  create the content model object. It looks for some special case simple
  //  models and creates SimpleContentModel objects for those. For the rest
  //  it creates the standard DFA style model.
  //
  /** throws CMException */
  private createChildModel(contentSpecIndex: number, isMixed: boolean): XMLContentModel {
    //
    //  Get the content spec node for the element we are working on.
    //  This will tell us what kind of node it is, which tells us what
    //  kind of model we will try to create.
    //
    const contentSpec = new XMLContentSpec();

    this.getContentSpec(contentSpecIndex, contentSpec);

    if (
      (contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY ||
      (contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER ||
      (contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY_NS
    ) {
      // let fall through to build a DFAContentModel
    } else if (isMixed) {
      if ((contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ALL) {
        // All the nodes under an ALL must be additional ALL nodes and
        // ELEMENTs (or ELEMENTs under ZERO_OR_ONE nodes.)
        // We collapse the ELEMENTs into a single vector.
        throw new XercesNotModeled("Grammar.createChildModel: AllContentModel (mixed ALL)");
      } else if ((contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE) {
        const zeroOrOneChildIndex = contentSpec.value;
        this.getContentSpec(zeroOrOneChildIndex, contentSpec);

        // An ALL node can appear under a ZERO_OR_ONE node.
        if ((contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ALL) {
          throw new XercesNotModeled("Grammar.createChildModel: AllContentModel (mixed optional ALL)");
        }
      }
      // otherwise, let fall through to build a DFAContentModel
    } else if (contentSpec.type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
      //
      //  Check that the left value is not -1, since any content model
      //  with PCDATA should be MIXED, so we should not have gotten here.
      //
      if (contentSpec.value === -1 && contentSpec.otherValue === -1) throw new CMException(VAL_NPCD);

      //
      //  It's a single leaf, so it's an 'a' type of content model, i.e.
      //  just one instance of one element. That one is definitely a
      //  simple content model.
      //

      this.fQName1.setValues(-1, contentSpec.value, contentSpec.value, contentSpec.otherValue);
      return new SimpleContentModel(this.fQName1, null, contentSpec.type, this.isDTD());
    } else if (contentSpec.type === XMLContentSpec.CONTENTSPECNODE_CHOICE || contentSpec.type === XMLContentSpec.CONTENTSPECNODE_SEQ) {
      //
      //  Lets see if both of the children are leafs. If so, then
      //  it has to be a simple content model
      //
      const contentSpecLeft = new XMLContentSpec();
      const contentSpecRight = new XMLContentSpec();

      this.getContentSpec(contentSpec.value, contentSpecLeft);
      this.getContentSpec(contentSpec.otherValue, contentSpecRight);

      if (contentSpecLeft.type === XMLContentSpec.CONTENTSPECNODE_LEAF && contentSpecRight.type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
        //
        //  It's a simple choice or sequence, so we can do a simple
        //  content model for it.
        //
        this.fQName1.setValues(-1, contentSpecLeft.value, contentSpecLeft.value, contentSpecLeft.otherValue);
        this.fQName2.setValues(-1, contentSpecRight.value, contentSpecRight.value, contentSpecRight.otherValue);
        return new SimpleContentModel(this.fQName1, this.fQName2, contentSpec.type, this.isDTD());
      }
    } else if (
      contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE ||
      contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
      contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE
    ) {
      //
      //  It's a repetition, so see if its one child is a leaf. If so
      //  it's a repetition of a single element, so we can do a simple
      //  content model for that.
      //
      const contentSpecLeft = new XMLContentSpec();
      this.getContentSpec(contentSpec.value, contentSpecLeft);

      if (contentSpecLeft.type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
        //
        //  It is, so we can create a simple content model here that
        //  will check for this repetition. We pass -1 for the unused
        //  right node.
        //
        this.fQName1.setValues(-1, contentSpecLeft.value, contentSpecLeft.value, contentSpecLeft.otherValue);
        return new SimpleContentModel(this.fQName1, null, contentSpec.type, this.isDTD());
      } else if (contentSpecLeft.type === XMLContentSpec.CONTENTSPECNODE_ALL) {
        // An ALL can be optional.  We must use the special
        // AllContentModel for such an animal.
        throw new XercesNotModeled("Grammar.createChildModel: AllContentModel (repeated ALL)");
      }
    } else if (contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ALL) {
      // All of the nodes under an ALL must be additional ALL nodes and
      // ELEMENTs (or ELEMENTs under ZERO_OR_ONE nodes.)
      throw new XercesNotModeled("Grammar.createChildModel: AllContentModel (ALL)");
    } else {
      throw new CMException(VAL_CST);
    }

    //
    //  It's not a simple content model, so here we have to create a DFA
    //  for this element. So we create a DFAContentModel object. He
    //  encapsulates all of the work to create the DFA.
    //

    //int leafCount = countLeaves(contentSpecIndex);
    this.fLeafCount = 0;
    const cmn = this.buildSyntaxTree(contentSpecIndex, contentSpec);

    // REVISIT: has to be fLeafCount because we convert x+ to x,x*, one more leaf
    return new DFAContentModel(cmn, this.fLeafCount, this.isDTD(), isMixed);
  }

  /** throws CMException */
  private buildSyntaxTree(startNode: number, contentSpec: XMLContentSpec): CMNode {
    // We will build a node at this level for the new tree
    let nodeRet: CMNode | null = null;
    this.getContentSpec(startNode, contentSpec);
    if (
      (contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY ||
      (contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER ||
      (contentSpec.type & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY_NS
    ) {
      nodeRet = new CMAny(contentSpec.type, contentSpec.otherValue, this.fLeafCount++);
    }
    //
    //  If this node is a leaf, then it's an easy one. We just add it
    //  to the tree.
    //
    else if (contentSpec.type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
      //
      //  Create a new leaf node, and pass it the current leaf count,
      //  which is its DFA state position. Bump the leaf count after
      //  storing it. This makes the positions zero based since we
      //  store first and then increment.
      //
      this.fQName1.setValues(-1, contentSpec.value, contentSpec.value, contentSpec.otherValue);
      nodeRet = new CMLeaf(this.fQName1, this.fLeafCount++);
    } else {
      //
      //  It's not a leaf, so we have to recurse its left and maybe right
      //  nodes. Save both values before we recurse and trash the node.
      //
      const leftNode = contentSpec.value;
      const rightNode = contentSpec.otherValue;

      if (contentSpec.type === XMLContentSpec.CONTENTSPECNODE_CHOICE || contentSpec.type === XMLContentSpec.CONTENTSPECNODE_SEQ) {
        //
        //  Recurse on both children, and return a binary op node
        //  with the two created sub nodes as its children. The node
        //  type is the same type as the source.
        //
        nodeRet = new CMBinOp(contentSpec.type, this.buildSyntaxTree(leftNode, contentSpec), this.buildSyntaxTree(rightNode, contentSpec));

        /* MODIFIED (Jan, 2001) */
      } else if (
        contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
        contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE ||
        contentSpec.type === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE
      ) {
        nodeRet = new CMUniOp(contentSpec.type, this.buildSyntaxTree(leftNode, contentSpec));
      } else {
        /* MODIFIED (Jan, 2001) */
        throw new CMException(VAL_CST);
      }
    }
    // And return our new node for this level
    return nodeRet;
  }

  // ensure capacity

  #ensureElementDeclCapacity(chunk: number): void {
    if (chunk >= this.#fElementDeclName.length) {
      this.#fElementDeclName = resizeChunks(this.#fElementDeclName, this.#fElementDeclName.length * 2);
      this.#fElementDeclType = resizeChunks(this.#fElementDeclType, this.#fElementDeclType.length * 2);
      this.#fElementDeclDatatypeValidator = resizeChunks(this.#fElementDeclDatatypeValidator, this.#fElementDeclDatatypeValidator.length * 2);
      this.#fElementDeclContentSpecIndex = resizeChunks(this.#fElementDeclContentSpecIndex, this.#fElementDeclContentSpecIndex.length * 2);
      this.#fElementDeclFirstAttributeDeclIndex = resizeChunks(this.#fElementDeclFirstAttributeDeclIndex, this.#fElementDeclFirstAttributeDeclIndex.length * 2);
      this.#fElementDeclLastAttributeDeclIndex = resizeChunks(this.#fElementDeclLastAttributeDeclIndex, this.#fElementDeclLastAttributeDeclIndex.length * 2);
      this.#fElementDeclUnique = resizeChunks(this.#fElementDeclUnique, this.#fElementDeclUnique.length * 2);
      this.#fElementDeclKey = resizeChunks(this.#fElementDeclKey, this.#fElementDeclKey.length * 2);
      this.#fElementDeclKeyRef = resizeChunks(this.#fElementDeclKeyRef, this.#fElementDeclKeyRef.length * 2);
    } else if (rowOrNull(this.#fElementDeclName, chunk) !== null) {
      return;
    }
    setRow(this.#fElementDeclName, chunk, nulls<QName>(CHUNK_SIZE));
    setRow(this.#fElementDeclType, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fElementDeclDatatypeValidator, chunk, nulls<DatatypeValidator>(CHUNK_SIZE));
    setRow(this.#fElementDeclContentSpecIndex, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fElementDeclFirstAttributeDeclIndex, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fElementDeclLastAttributeDeclIndex, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fElementDeclUnique, chunk, nulls<unknown[]>(CHUNK_SIZE));
    setRow(this.#fElementDeclKey, chunk, nulls<unknown[]>(CHUNK_SIZE));
    setRow(this.#fElementDeclKeyRef, chunk, nulls<unknown[]>(CHUNK_SIZE));
  }

  #ensureContentSpecCapacity(chunk: number): void {
    if (chunk >= this.#fContentSpecType.length) {
      this.#fContentSpecType = resizeChunks(this.#fContentSpecType, this.#fContentSpecType.length * 2);
      this.#fContentSpecValue = resizeChunks(this.#fContentSpecValue, this.#fContentSpecValue.length * 2);
      this.#fContentSpecOtherValue = resizeChunks(this.#fContentSpecOtherValue, this.#fContentSpecOtherValue.length * 2);
      this.#fContentSpecValidator = resizeChunks(this.#fContentSpecValidator, this.#fContentSpecValidator.length * 2);
    } else if (rowOrNull(this.#fContentSpecType, chunk) !== null) {
      return;
    }
    setRow(this.#fContentSpecType, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fContentSpecValue, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fContentSpecOtherValue, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fContentSpecValidator, chunk, nulls<XMLContentModel>(CHUNK_SIZE));
  }

  #ensureAttributeDeclCapacity(chunk: number): void {
    if (chunk >= this.#fAttributeDeclName.length) {
      this.#fAttributeDeclName = resizeChunks(this.#fAttributeDeclName, this.#fAttributeDeclName.length * 2);
      this.#fAttributeDeclType = resizeChunks(this.#fAttributeDeclType, this.#fAttributeDeclType.length * 2);
      this.#fAttributeDeclEnumeration = resizeChunks(this.#fAttributeDeclEnumeration, this.#fAttributeDeclEnumeration.length * 2);
      this.#fAttributeDeclDefaultType = resizeChunks(this.#fAttributeDeclDefaultType, this.#fAttributeDeclDefaultType.length * 2);
      this.#fAttributeDeclDatatypeValidator = resizeChunks(this.#fAttributeDeclDatatypeValidator, this.#fAttributeDeclDatatypeValidator.length * 2);
      this.#fAttributeDeclDefaultValue = resizeChunks(this.#fAttributeDeclDefaultValue, this.#fAttributeDeclDefaultValue.length * 2);
      this.#fAttributeDeclNextAttributeDeclIndex = resizeChunks(this.#fAttributeDeclNextAttributeDeclIndex, this.#fAttributeDeclNextAttributeDeclIndex.length * 2);
    } else if (rowOrNull(this.#fAttributeDeclName, chunk) !== null) {
      return;
    }
    setRow(this.#fAttributeDeclName, chunk, nulls<QName>(CHUNK_SIZE));
    setRow(this.#fAttributeDeclType, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fAttributeDeclEnumeration, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fAttributeDeclDefaultType, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.#fAttributeDeclDatatypeValidator, chunk, nulls<DatatypeValidator>(CHUNK_SIZE));
    setRow(this.#fAttributeDeclDefaultValue, chunk, nulls<string>(CHUNK_SIZE));
    setRow(this.#fAttributeDeclNextAttributeDeclIndex, chunk, new Int32Array(CHUNK_SIZE));
  }
}
