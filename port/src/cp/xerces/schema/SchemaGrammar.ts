/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/SchemaGrammar.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The Grammar of one schema target namespace: the schema-only element-decl tables (defined scope,
 * complex type info, default value, substitution group, block/final/misc flags), the min/maxOccurs
 * tables for deferred expansion, the registries TraverseSchema hands over, and the methods
 * TraverseSchema builds the grammar with (addElementDecl, addAttDef, addContentSpecNode,
 * expandContentModel, ...).
 *
 * Java -> TS: protected and package-private members are public (TraverseSchema and XMLValidator use
 * them); the private ensure*Capacity methods are JS private (#) so that Grammar's own private
 * methods of the same names stay separate, as in Java; the chunk tables follow Grammar.ts (row(),
 * Int32Array chunks). The topLevel*Decls Hashtables are package-private in Java, public here.
 *
 * Translated beyond the corpus coverage, because a translated method calls it and it is a plain
 * table read: getElementDeclBlockSet (SubstitutionGroupComparator.isEquivalentTo).
 * Left out (never run on the corpus): getTargetNamespaceURI, getElementDefaultTYpe,
 * getElementDeclFinalSet, the substitution-group Vector getters, getContentSpecMinOccurs,
 * getContentSpecMaxOccurs, setContentSpecOrgUri, getContentSpecOrgUri, setDeferContentSpecExpansion,
 * setCheckUniqueParticleAttribution, getCheckUniqueParticleAttribution, setAttributeDecl (a pure super
 * call: Grammar's runs instead, the same thing), addElementDeclOneSubstitutionGroupQName,
 * cloneElementDecl and the inner classes OneSubGroup and SubGroupBlockQName. With the setters left out,
 * deferContentSpecExpansion and checkUniqueParticleAttribution stay false: convertContentSpecTree past
 * its first return, and getContentModel's Unique Particle Attribution branch (which calls the
 * untranslated XMLContentModel.checkUniqueParticleAttribution), throw XercesNotModeled.
 */
import type { QName } from "../CharDataChunk.ts";
import type { Element } from "../../dom.ts";
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";
import type { DatatypeValidatorFactoryImpl } from "../datatype/DatatypeValidatorFactoryImpl.ts";
import { JavaHashtable, XercesNotModeled } from "../java.ts";
import type { NamespacesScope } from "../NamespacesScope.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { Grammar, newChunks, resizeChunks, row, setRow } from "../common/Grammar.ts";
import { XMLAttributeDecl } from "../common/XMLAttributeDecl.ts";
import type { XMLContentModel } from "../common/XMLContentModel.ts";
import { XMLElementDecl } from "../common/XMLElementDecl.ts";
import type { ComplexTypeInfo } from "./ComplexTypeInfo.ts";
import * as SchemaSymbols from "./SchemaSymbols.ts";
import type { SubstitutionGroupComparator } from "./SubstitutionGroupComparator.ts";

const CHUNK_SHIFT = 8; // 2^8 = 256
const CHUNK_SIZE = 1 << CHUNK_SHIFT;
const CHUNK_MASK = CHUNK_SIZE - 1;
const INITIAL_CHUNK_COUNT = 1 << (10 - CHUNK_SHIFT); // 2^10 = 1k

export class SchemaGrammar extends Grammar {
  //Temp objects for decls structs.
  private fTempContentSpecNode: XMLContentSpec = new XMLContentSpec();
  private fTempElementDecl: XMLElementDecl = new XMLElementDecl();
  private fTempAttributeDecl: XMLAttributeDecl = new XMLAttributeDecl();

  // element decl tables that used only by Schemas
  // these arrays are indexed by elementdeclindex.

  private fScopeDefinedByElement = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  private fFromAnotherSchemaURI = newChunks<(string | null)[]>(INITIAL_CHUNK_COUNT);
  private fComplexTypeInfo = newChunks<(ComplexTypeInfo | null)[]>(INITIAL_CHUNK_COUNT);
  private fElementDeclDefaultType = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  private fElementDeclDefaultValue = newChunks<(string | null)[]>(INITIAL_CHUNK_COUNT);
  private fElementDeclSubGroupAffFullName = newChunks<(string | null)[]>(INITIAL_CHUNK_COUNT);
  private fElementDeclSubGroupQNames = newChunks<(unknown[] | null)[]>(INITIAL_CHUNK_COUNT);
  private fElementDeclAllSubGroupQNamesBlock = newChunks<(unknown[] | null)[]>(INITIAL_CHUNK_COUNT);
  private fElementDeclAllSubGroupQNames = newChunks<(unknown[] | null)[]>(INITIAL_CHUNK_COUNT);
  private fElementDeclBlockSet = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  private fElementDeclFinalSet = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  private fElementDeclMiscFlags = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);

  // additional content spec tables
  // used if deferContentSpecExansion is enabled
  private fContentSpecMinOccurs = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);
  private fContentSpecMaxOccurs = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);

  //ComplexType and SimpleTypeRegistries
  private fComplexTypeRegistry: JavaHashtable<string, ComplexTypeInfo> | null = null;
  private fAttributeDeclRegistry: JavaHashtable<string, XMLAttributeDecl> | null = null;
  private fDatatypeRegistry: DatatypeValidatorFactoryImpl | null = null;

  topLevelGroupDecls = new JavaHashtable<string, Element>();
  topLevelNotationDecls = new JavaHashtable<string, Element>();
  topLevelAttrDecls = new JavaHashtable<string, Element>();
  topLevelAttrGrpDecls = new JavaHashtable<string, Element>();
  topLevelElemDecls = new JavaHashtable<string, Element>();
  topLevelTypeDecls = new JavaHashtable<string, Element>();

  private fNamespacesScope: NamespacesScope | null = null;
  private fTargetNamespaceURI: string | null = "";

  // Set if we defer min/max expansion for content trees.   This is required if we
  // are doing particle derivation checking for schema.
  private deferContentSpecExpansion = false;

  // Set if we check Unique Particle Attribution
  // This one onle takes effect when deferContentSpecExpansion is set
  private checkUniqueParticleAttribution = false;
  private checkingUPA = false;
  // store the original uri
  private fContentSpecOrgUri = newChunks<Int32Array>(INITIAL_CHUNK_COUNT);

  //
  // Public methods
  //

  getNamespacesScope(): NamespacesScope | null {
    return this.fNamespacesScope;
  }

  getDeferContentSpecExpansion(): boolean {
    return this.deferContentSpecExpansion;
  }

  getAttributeDeclRegistry(): JavaHashtable<string, XMLAttributeDecl> | null {
    return this.fAttributeDeclRegistry;
  }

  getComplexTypeRegistry(): JavaHashtable<string, ComplexTypeInfo> | null {
    return this.fComplexTypeRegistry;
  }

  getDatatypeRegistry(): DatatypeValidatorFactoryImpl | null {
    return this.fDatatypeRegistry;
  }

  getElementDefinedScope(elementDeclIndex: number): number {
    if (elementDeclIndex < -1) {
      return -1;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fScopeDefinedByElement, chunk, "SchemaGrammar.fScopeDefinedByElement")[index]!;
  }

  getElementDeclBlockSet(elementDeclIndex: number): number {
    if (elementDeclIndex < -1) {
      return -1;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fElementDeclBlockSet, chunk, "SchemaGrammar.fElementDeclBlockSet")[index]!;
  }

  getElementDeclMiscFlags(elementDeclIndex: number): number {
    if (elementDeclIndex < -1) {
      return -1;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fElementDeclMiscFlags, chunk, "SchemaGrammar.fElementDeclMiscFlags")[index]!;
  }

  getElementFromAnotherSchemaURI(elementDeclIndex: number): string | null {
    if (elementDeclIndex < 0) {
      return null;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fFromAnotherSchemaURI, chunk, "SchemaGrammar.fFromAnotherSchemaURI")[index]!;
  }

  getElementDefaultValue(elementDeclIndex: number): string | null {
    if (elementDeclIndex < 0) {
      return null;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fElementDeclDefaultValue, chunk, "SchemaGrammar.fElementDeclDefaultValue")[index]!;
  }

  getElementDeclSubstitutionGroupAffFullName(elementDeclIndex: number): string | null {
    if (elementDeclIndex < 0) {
      return null;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fElementDeclSubGroupAffFullName, chunk, "SchemaGrammar.fElementDeclSubGroupAffFullName")[index]!;
  }

  getElementComplexTypeInfo(elementDeclIndex: number): ComplexTypeInfo | null {
    if (elementDeclIndex < -1) {
      return null;
    }
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    return row(this.fComplexTypeInfo, chunk, "SchemaGrammar.fComplexTypeInfo")[index]!;
  }

  // Protected methods
  //

  override convertContentSpecTree(contentSpecIndex: number): number {
    // We may want to consider trying to combine this with buildSyntaxTree at some
    // point (if possible)

    if (!this.deferContentSpecExpansion || contentSpecIndex < 0) {
      return contentSpecIndex;
    }

    // never run on the corpus (setDeferContentSpecExpansion is not translated, so this is unreachable)
    throw new XercesNotModeled("SchemaGrammar.convertContentSpecTree: deferred min/max expansion");
  }

  // Unique Particle Attribution
  // overrides same method from Grammar, to do UPA checking
  /** throws Exception */
  override getContentModel(contentSpecIndex: number, contentType: number, comparator: SubstitutionGroupComparator | null): XMLContentModel | null {
    // if the content model is already there, no UPA checking is necessary
    if (this.existContentModel(contentSpecIndex)) return super.getContentModel(contentSpecIndex, contentType, comparator);

    // if it's not there, we create a new one, do UPA checking,
    // then throw it away. because UPA checking might result in NFA,
    // but we need DFA for further checking
    if (this.checkUniqueParticleAttribution) {
      this.checkingUPA = true;
      const contentModel = super.getContentModel(contentSpecIndex, contentType, comparator);
      this.checkingUPA = false;

      if (contentModel !== null) {
        // contentModel.checkUniqueParticleAttribution(this); clearContentModel(contentSpecIndex);
        throw new XercesNotModeled("SchemaGrammar.getContentModel: XMLContentModel.checkUniqueParticleAttribution");
      }
    }

    return super.getContentModel(contentSpecIndex, contentType, comparator);
  }

  setAttributeDeclRegistry(attrReg: JavaHashtable<string, XMLAttributeDecl> | null): void {
    this.fAttributeDeclRegistry = attrReg;
  }

  setComplexTypeRegistry(cTypeReg: JavaHashtable<string, ComplexTypeInfo> | null): void {
    this.fComplexTypeRegistry = cTypeReg;
  }

  setDatatypeRegistry(dTypeReg: DatatypeValidatorFactoryImpl | null): void {
    this.fDatatypeRegistry = dTypeReg;
  }

  setNamespacesScope(nsScope: NamespacesScope | null): void {
    this.fNamespacesScope = nsScope;
  }

  setTargetNamespaceURI(targetNSUri: string | null): void {
    this.fTargetNamespaceURI = targetNSUri;
  }

  override createElementDecl(): number {
    return super.createElementDecl();
  }

  override setElementDecl(elementDeclIndex: number, elementDecl: XMLElementDecl): void {
    super.setElementDecl(elementDeclIndex, elementDecl);
  }

  override createContentSpec(): number {
    return super.createContentSpec();
  }

  override setContentSpec(contentSpecIndex: number, contentSpec: XMLContentSpec): void {
    super.setContentSpec(contentSpecIndex, contentSpec);
  }

  override createAttributeDecl(): number {
    return super.createAttributeDecl();
  }

  setElementDefinedScope(elementDeclIndex: number, scopeDefined: number): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fScopeDefinedByElement, chunk, "SchemaGrammar.fScopeDefinedByElement")[index] = scopeDefined;
    }
  }

  setElementFromAnotherSchemaURI(elementDeclIndex: number, anotherSchemaURI: string | null): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fFromAnotherSchemaURI, chunk, "SchemaGrammar.fFromAnotherSchemaURI")[index] = anotherSchemaURI;
    }
  }

  setElementComplexTypeInfo(elementDeclIndex: number, typeInfo: ComplexTypeInfo | null): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fComplexTypeInfo, chunk, "SchemaGrammar.fComplexTypeInfo")[index] = typeInfo;
    }
  }

  setElementDefault(elementDeclIndex: number, defaultValue: string | null): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fElementDeclDefaultValue, chunk, "SchemaGrammar.fElementDeclDefaultValue")[index] = defaultValue;
    }
  }

  setElementDeclBlockSet(elementDeclIndex: number, blockSet: number): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fElementDeclBlockSet, chunk, "SchemaGrammar.fElementDeclBlockSet")[index] = blockSet;
    }
  }

  setElementDeclFinalSet(elementDeclIndex: number, finalSet: number): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fElementDeclFinalSet, chunk, "SchemaGrammar.fElementDeclFinalSet")[index] = finalSet;
    }
  }

  setElementDeclMiscFlags(elementDeclIndex: number, miscFlags: number): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fElementDeclMiscFlags, chunk, "SchemaGrammar.fElementDeclMiscFlags")[index] = miscFlags;
    }
  }

  setElementDeclSubstitutionGroupAffFullName(elementDeclIndex: number, substitutionGroupFullName: string | null): void {
    const chunk = elementDeclIndex >> CHUNK_SHIFT;
    const index = elementDeclIndex & CHUNK_MASK;
    this.#ensureElementDeclCapacity(chunk);
    if (elementDeclIndex > -1) {
      row(this.fElementDeclSubGroupAffFullName, chunk, "SchemaGrammar.fElementDeclSubGroupAffFullName")[index] = substitutionGroupFullName;
    }
  }

  setContentSpecMinOccurs(contentSpecIndex: number, minOccurs: number): void {
    if (contentSpecIndex > -1) {
      const chunk = contentSpecIndex >> CHUNK_SHIFT;
      const index = contentSpecIndex & CHUNK_MASK;
      this.#ensureContentSpecCapacity(chunk);
      row(this.fContentSpecMinOccurs, chunk, "SchemaGrammar.fContentSpecMinOccurs")[index] = minOccurs;
    }
  }

  setContentSpecMaxOccurs(contentSpecIndex: number, maxOccurs: number): void {
    if (contentSpecIndex > -1) {
      const chunk = contentSpecIndex >> CHUNK_SHIFT;
      const index = contentSpecIndex & CHUNK_MASK;
      this.#ensureContentSpecCapacity(chunk);
      row(this.fContentSpecMaxOccurs, chunk, "SchemaGrammar.fContentSpecMaxOccurs")[index] = maxOccurs;
    }
  }

  //add methods for TraverseSchema
  /**
   *@return elementDecl Index,
   */
  addElementDecl(
    eltQName: QName,
    enclosingScope: number,
    scopeDefined: number,
    contentSpecType: number,
    contentSpecIndex: number,
    attrListHead: number,
    dv: DatatypeValidator | null,
  ): number {
    let elementDeclIndex = this.getElementDeclIndex_QI(eltQName, enclosingScope);
    if (elementDeclIndex === -1) {
      if (enclosingScope < -1 || scopeDefined < -1) {
        //TO DO: report error here;
      }
      this.fTempElementDecl.name.setQName(eltQName);
      this.fTempElementDecl.enclosingScope = enclosingScope;
      this.fTempElementDecl.type = contentSpecType;
      this.fTempElementDecl.contentSpecIndex = contentSpecIndex;
      this.fTempElementDecl.datatypeValidator = dv;
      //fTempElementDecl.firstAttributeDeclIndex = attrListHead;
      elementDeclIndex = this.createElementDecl();
      this.setElementDecl(elementDeclIndex, this.fTempElementDecl);
      this.setFirstAttributeDeclIndex(elementDeclIndex, attrListHead);
      //note, this is the scope defined by the element, not its enclosing scope
      this.setElementDefinedScope(elementDeclIndex, scopeDefined);
    }

    return elementDeclIndex;
  }

  /**
   *@return the new attribute List Head
   */
  addAttDef(
    templateElementIndex: number,
    attQName: QName,
    attType: number,
    enumeration: number,
    attDefaultType: number,
    attDefaultValue: string | null,
    dv: DatatypeValidator | null,
    isList: boolean,
  ): void {
    const attrDeclIndex = this.createAttributeDecl();
    this.fTempAttributeDecl.name.setQName(attQName);
    this.fTempAttributeDecl.datatypeValidator = dv;
    this.fTempAttributeDecl.type = attType;
    this.fTempAttributeDecl.defaultType = attDefaultType;
    this.fTempAttributeDecl.defaultValue = attDefaultValue;
    this.fTempAttributeDecl.list = isList;
    this.fTempAttributeDecl.enumeration = enumeration;

    super.setAttributeDecl(templateElementIndex, attrDeclIndex, this.fTempAttributeDecl);
  }

  getAttributeDeclIndex(elementIndex: number, attribute: QName): number {
    if (elementIndex === -1) {
      return -1;
    }
    const attDefIndex = this.getFirstAttributeDeclIndex(elementIndex);
    return this.findAttributeDecl(attDefIndex, attribute);
  } // getAttributeDeclIndex (int,QName)

  findAttributeDecl(attListHead: number, attribute: QName): number {
    let attDefIndex = attListHead;
    while (attDefIndex !== -1) {
      this.getAttributeDecl(attDefIndex, this.fTempAttributeDecl);
      if (this.fTempAttributeDecl.name.localpart === attribute.localpart && this.fTempAttributeDecl.name.uri === attribute.uri) {
        return attDefIndex;
      }
      attDefIndex = this.getNextAttributeDeclIndex(attDefIndex);
    }
    return -1;
  }

  /**
    set the attribute decl index
   */
  override setFirstAttributeDeclIndex(eltNdx: number, attListHead: number): void {
    super.setFirstAttributeDeclIndex(eltNdx, attListHead);
  }

  /**
   *@return the new contentSpec Index
   */
  addContentSpecNode(contentSpecType: number, value: number, otherValue: number, _mustBeUnique: boolean): number {
    this.fTempContentSpecNode.type = contentSpecType;
    this.fTempContentSpecNode.value = value;
    this.fTempContentSpecNode.otherValue = otherValue;

    const contentSpecIndex = this.createContentSpec();
    this.setContentSpec(contentSpecIndex, this.fTempContentSpecNode);
    this.setContentSpecMinOccurs(contentSpecIndex, 1);
    this.setContentSpecMaxOccurs(contentSpecIndex, 1);
    return contentSpecIndex;
  }

  expandContentModel(index: number, minOccurs: number, maxOccurs: number): number {
    const leafIndex = index;

    if (minOccurs === 1 && maxOccurs === 1) {
      // nothing to expand
    } else if (minOccurs === 0 && maxOccurs === 1) {
      //zero or one
      index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE, index, -1, false);
    } else if (minOccurs === 0 && maxOccurs === SchemaSymbols.OCCURRENCE_UNBOUNDED) {
      //zero or more
      index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE, index, -1, false);
    } else if (minOccurs === 1 && maxOccurs === SchemaSymbols.OCCURRENCE_UNBOUNDED) {
      //one or more
      index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE, index, -1, false);
    } else if (maxOccurs === SchemaSymbols.OCCURRENCE_UNBOUNDED) {
      if (minOccurs < 2) {
        //REVISIT
      }

      // => a,a,..,a+
      index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE, index, -1, false);

      for (let i = 0; i < minOccurs - 1; i++) {
        index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_SEQ, leafIndex, index, false);
      }
    } else {
      // {n,m} => a,a,a,...(a),(a),...

      if (minOccurs === 0) {
        const optional = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE, leafIndex, -1, false);
        index = optional;
        for (let i = 0; i < maxOccurs - minOccurs - 1; i++) {
          index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_SEQ, index, optional, false);
        }
      } else {
        for (let i = 0; i < minOccurs - 1; i++) {
          index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_SEQ, index, leafIndex, false);
        }

        const optional = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE, leafIndex, -1, false);
        for (let i = 0; i < maxOccurs - minOccurs; i++) {
          index = this.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_SEQ, index, optional, false);
        }
      }
    }

    return index;
  }

  //
  // Private methods
  //

  // ensure capacity

  /**
   * Java: try { return fContentSpecMinOccurs[chunk][0] == 0; } catching the
   * ArrayIndexOutOfBoundsException (resize, then allocate) and the NullPointerException (allocate).
   * An existing chunk is never reallocated.
   */
  #ensureContentSpecCapacity(chunk: number): boolean {
    if (chunk >= 0 && chunk < this.fContentSpecMinOccurs.length) {
      const r = this.fContentSpecMinOccurs[chunk]!;
      if (r !== null) return r[0] === 0;
      // NullPointerException: ignore
    } else {
      // ArrayIndexOutOfBoundsException
      this.fContentSpecMinOccurs = resizeChunks(this.fContentSpecMinOccurs, this.fContentSpecMinOccurs.length * 2);
      this.fContentSpecMaxOccurs = resizeChunks(this.fContentSpecMaxOccurs, this.fContentSpecMaxOccurs.length * 2);
      this.fContentSpecOrgUri = resizeChunks(this.fContentSpecOrgUri, this.fContentSpecOrgUri.length * 2);
    }
    setRow(this.fContentSpecMinOccurs, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.fContentSpecMaxOccurs, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.fContentSpecOrgUri, chunk, new Int32Array(CHUNK_SIZE));
    return true;
  }

  /**
   * Java: try { return fScopeDefinedByElement[chunk][0] == -2; } catching the
   * ArrayIndexOutOfBoundsException (resize, then allocate) and the NullPointerException (allocate).
   * A negative chunk (element decl index -1) resizes and then throws ArrayIndexOutOfBoundsException
   * on the first allocation, as the Java does.
   */
  #ensureElementDeclCapacity(chunk: number): boolean {
    if (chunk >= 0 && chunk < this.fScopeDefinedByElement.length) {
      const r = this.fScopeDefinedByElement[chunk]!;
      if (r !== null) return r[0] === -2;
      // NullPointerException: ignore
    } else {
      // ArrayIndexOutOfBoundsException
      this.fScopeDefinedByElement = resizeChunks(this.fScopeDefinedByElement, this.fScopeDefinedByElement.length * 2);
      this.fFromAnotherSchemaURI = resizeChunks(this.fFromAnotherSchemaURI, this.fFromAnotherSchemaURI.length * 2);
      this.fComplexTypeInfo = resizeChunks(this.fComplexTypeInfo, this.fComplexTypeInfo.length * 2);
      this.fElementDeclDefaultType = resizeChunks(this.fElementDeclDefaultType, this.fElementDeclDefaultType.length * 2);
      this.fElementDeclDefaultValue = resizeChunks(this.fElementDeclDefaultValue, this.fElementDeclDefaultValue.length * 2);
      this.fElementDeclBlockSet = resizeChunks(this.fElementDeclBlockSet, this.fElementDeclBlockSet.length * 2);
      this.fElementDeclFinalSet = resizeChunks(this.fElementDeclFinalSet, this.fElementDeclFinalSet.length * 2);
      this.fElementDeclMiscFlags = resizeChunks(this.fElementDeclMiscFlags, this.fElementDeclMiscFlags.length * 2);
      this.fElementDeclSubGroupAffFullName = resizeChunks(this.fElementDeclSubGroupAffFullName, this.fElementDeclSubGroupAffFullName.length * 2);
      this.fElementDeclSubGroupQNames = resizeChunks(this.fElementDeclSubGroupQNames, this.fElementDeclSubGroupQNames.length * 2);
      this.fElementDeclAllSubGroupQNames = resizeChunks(this.fElementDeclAllSubGroupQNames, this.fElementDeclAllSubGroupQNames.length * 2);
      this.fElementDeclAllSubGroupQNamesBlock = resizeChunks(this.fElementDeclAllSubGroupQNamesBlock, this.fElementDeclAllSubGroupQNamesBlock.length * 2);
    }
    setRow(this.fScopeDefinedByElement, chunk, new Int32Array(CHUNK_SIZE));
    const scopes = this.fScopeDefinedByElement[chunk]!;
    for (let i = 0; i < CHUNK_SIZE; i++) {
      scopes[i] = -2; //-1, 0 are all valid scope value.
    }
    setRow(this.fFromAnotherSchemaURI, chunk, nulls<string>(CHUNK_SIZE));
    setRow(this.fComplexTypeInfo, chunk, nulls<ComplexTypeInfo>(CHUNK_SIZE));
    setRow(this.fElementDeclDefaultType, chunk, new Int32Array(CHUNK_SIZE));
    setRow(this.fElementDeclDefaultValue, chunk, nulls<string>(CHUNK_SIZE));
    setRow(this.fElementDeclSubGroupAffFullName, chunk, nulls<string>(CHUNK_SIZE));
    setRow(this.fElementDeclSubGroupQNames, chunk, nulls<unknown[]>(CHUNK_SIZE));
    setRow(this.fElementDeclAllSubGroupQNames, chunk, nulls<unknown[]>(CHUNK_SIZE));
    setRow(this.fElementDeclAllSubGroupQNamesBlock, chunk, nulls<unknown[]>(CHUNK_SIZE));
    setRow(this.fElementDeclBlockSet, chunk, new Int32Array(CHUNK_SIZE)); // initialized to 0
    setRow(this.fElementDeclFinalSet, chunk, new Int32Array(CHUNK_SIZE)); // initialized to 0
    setRow(this.fElementDeclMiscFlags, chunk, new Int32Array(CHUNK_SIZE)); // initialized to 0
    return true;
  }
}

/** new T[n], every entry null */
function nulls<T>(n: number): (T | null)[] {
  return new Array<T | null>(n).fill(null);
}
