/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/TraverseSchema.java),
 * Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated in full, statement by statement (the 45 methods the corpus runs, plus the error reporters
 * reportGenericSchemaError and reportSchemaError they call): the static initializer (IDENTITY_CONSTRAINTS,
 * the context flags), the 11-argument constructor with the field initializers, resolvePrefixToURI,
 * doTraverseSchema, extractTopLevel3Components, expandSystemId, fixURI, traverseImport,
 * openImportedSchema, getTargetNamespaceString, traverseAnnotationDecl, checkContent, findDTValidator,
 * checkEnumerationRequiredNotation, resetSimpleTypeNameStack, traverseSimpleTypeDecl, traverseAny,
 * getDatatypeValidator, traverseAnyAttribute, both traverseComplexTypeDecl overloads,
 * traverseSimpleContentDecl, parseBase, baseFromAnotherSchema, processBaseTypeInfo,
 * processComplexContent, processAttributes, isAttrOrAttrGroup, checkRecursingComplexType, both
 * handleOccurrences overloads, traverseAttributeDecl, the 7-argument addAttributeDeclFromAnotherSchema,
 * traverseAttributeGroupDecl, findAttributeSimpleType, traverseElementDecl, getTopLevelComponentByName,
 * isTopLevel, traverseGroupDecl, findAndCreateElements, traverseSequence, hasAllContent, generalCheck,
 * parseBlockSet, parseFinalSet. Inner classes: GroupInfo, ElementInfo, ErrorHandler (with the anonymous
 * subclass openImportedSchema installs) and IgnoreWhitespaceParser (created lazily: DOMParser's module
 * imports, through XMLParser and XMLValidator, this one, so the subclass cannot be declared while this
 * module loads). The Java bugs are kept: top-level <attribute>s are filed in topLevelAttrGrpDecls, the
 * no-op duplicate loop in traverseAny, the inverted ternary in addAttributeDeclFromAnotherSchema, the
 * unbalanced fSchemaURLStack, the alias of fTempAttributeDecl as baseAttWildcard in processAttributes.
 * ComplexTypeInfo is its own module (schema/ComplexTypeInfo.ts).
 *
 * Left out (never run on the corpus; each throws XercesNotModeled where it would run): the other
 * constructors, genAnonTypeName, traverseInclude, traverseRedefine and the redefine machinery
 * (SchemaInfo's methods), traverseNotationDecl, traverseNotationFromAnotherSchema, traverseChoice,
 * traverseAll, traverseComplexContentDecl, handleComplexTypeError, the type/element lookups in other
 * namespaces (getTypeInfoFromNS, getTypeValidatorFromNS, getElementDeclTypeInfoFromNS,
 * getElementDeclTypeValidatorFromNS), checkSubstitutionGroupOK, particleEmptiable, importContentSpec,
 * checkSimpleTypeDerivationOK, AWildCardIntersection, checkAttributesDerivationOKRestriction,
 * checkDuplicateElementTypes, traverseAttributeGroupDeclFromAnotherSchema,
 * traverseGroupDeclFromAnotherSchema, the 3-argument addAttributeDeclFromAnotherSchema, getPrefix,
 * getLocalPart, getLocalPartIndex, reportCosListOfAtomic, isListDatatype, the identity-constraint
 * traversals, checkConsistentElements, checkParticleDerivationOK, TraverseSchema.Resolver, and the
 * error reporters' System.out branch (no error reporter). Also XercesNotModeled where another module
 * lacks what the Java calls: ComplexTypeInfo.setIsAbstractType, NamespacesScope.clone,
 * StringPool.startStringList, SchemaGrammar.setDeferContentSpecExpansion /
 * setCheckUniqueParticleAttribution (full checking), SchemaGrammar.cloneElementDecl and
 * addElementDeclOneSubstitutionGroupQName.
 *
 * Representation. Hashtables whose order can show (the two registries the grammar keeps, fFacetData,
 * the facet tables handed to the datatype factory, fExternalSchemas) are JavaHashtable with the Java
 * capacities; Vector and Stack are arrays (Stack.search(x) != -1 is lastIndexOf(x) !== -1).
 * fIdentityConstraints is keyed by Integer; it is a Map, and enumerating a non-empty one throws
 * XercesNotModeled (Integer hashing order is not modeled; nothing reaches it).
 *
 * expandSystemId uses java.net.URL, not org.apache.xerces.utils.URI: new URL(spec) is the protocol
 * check of src/cp/platform.ts (checkJavaUrl); new URL(base, spec) is modeled for a "file:/" base and a
 * plain relative or absolute path (no "." / ".." segments, query, fragment or authority), else it
 * throws XercesNotModeled. user.dir is JavaURL.USER_DIR.
 *
 * openImportedSchema skips the entity resolver when its class is XMLValidator$Resolver; the class
 * name is read from a javaClassName property (XML_VALIDATOR_RESOLVER_CLASS), which XMLValidator.ts's
 * Resolver carries.
 */
import type { Element, XNode } from "../../dom.ts";
import { ELEMENT_NODE } from "../../dom.ts";
import { checkJavaUrl } from "../../platform.ts";
import type { ComplexTypeInfo as ComplexTypeInfoT } from "./ComplexTypeInfo.ts";
import { ComplexTypeInfo } from "./ComplexTypeInfo.ts";
import { DOMParser } from "../DOMParser.ts";
import type { EntityResolver, InputSource } from "../DefaultEntityHandler.ts";
import type { ErrorHandler as SAXErrorHandler } from "../XMLParser.ts";
import { USER_DIR } from "../JavaURL.ts";
import { JavaHashtable, JavaThrowable, XercesNotModeled, javaTrim, npe, stringTokens, throwJava } from "../java.ts";
import { SCHEMA_DOMAIN } from "../messages.ts";
import * as SchemaMessageProvider from "../SchemaMessagesData.ts";
import * as EH from "../XMLEntityHandler.ts";
import type { XMLErrorReporter } from "../XMLEntityHandler.ts";
import type { StringPool } from "../StringPool.ts";
import { EMPTY_STRING } from "../StringPool.ts";
import { NamespacesScope } from "../NamespacesScope.ts";
import type { NamespacesHandler } from "../NamespacesScope.ts";
import { QName } from "../CharDataChunk.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { XMLAttributeDecl } from "../common/XMLAttributeDecl.ts";
import { XMLElementDecl } from "../common/XMLElementDecl.ts";
import type { Grammar } from "../common/Grammar.ts";
import type { GrammarResolverImpl } from "../common/GrammarResolverImpl.ts";
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";
import * as DV from "../datatype/DatatypeValidator.ts";
import type { DatatypeValidatorFactoryImpl } from "../datatype/DatatypeValidatorFactoryImpl.ts";
import { IDDatatypeValidator } from "../datatype/IDDatatypeValidator.ts";
import { ListDatatypeValidator } from "../datatype/ListDatatypeValidator.ts";
import { NOTATIONDatatypeValidator } from "../datatype/NOTATIONDatatypeValidator.ts";
import { StringDatatypeValidator } from "../datatype/StringDatatypeValidator.ts";
import { javaParseInt } from "../datatype/JavaBigDecimal.ts";
import { GeneralAttrCheck, ELE_CONTEXT_GLOBAL, ELE_CONTEXT_LOCAL } from "./GeneralAttrCheck.ts";
import type { AttrValue } from "./GeneralAttrCheck.ts";
import { SchemaGrammar } from "./SchemaGrammar.ts";
import * as SchemaSymbols from "./SchemaSymbols.ts";
import { getFirstChildElementNS_OO, getFirstChildElement_O, getNextSiblingElement_O } from "./XUtil.ts";
import { attrGetValue, castElement, getAttribute, getAttributeNode, getAttributesItem, getLocalName, getNamespaceURI, getNodeName, getNodeType, getParentNode } from "./DomUtil.ts";

/** getClass().getName() of XMLValidator's schema-parser EntityResolver (see the header) */
export const XML_VALIDATOR_RESOLVER_CLASS = "org.apache.xerces.validators.common.XMLValidator$Resolver";

function javaClassName(o: object): string | undefined {
  return (o as { javaClassName?: string }).javaClassName;
}

const TOP_LEVEL_SCOPE = -1;

/** Identity constraint keywords. */
const IDENTITY_CONSTRAINTS: readonly (readonly string[])[] = [
  [SchemaSymbols.URI_SCHEMAFORSCHEMA, SchemaSymbols.ELT_UNIQUE],
  [SchemaSymbols.URI_SCHEMAFORSCHEMA, SchemaSymbols.ELT_KEY],
  [SchemaSymbols.URI_SCHEMAFORSCHEMA, SchemaSymbols.ELT_KEYREF],
];

// Flags for handleOccurrences to indicate any special
// restrictions on minOccurs and maxOccurs relating to "all".
//    NOT_ALL_CONTEXT    - not processing an <all>
//    PROCESSING_ALL_EL  - processing an <element> in an <all>
//    GROUP_REF_WITH_ALL - processing <group> reference that contained <all>
//    CHILD_OF_GROUP     - processing a child of a model group definition
//    PROCESSING_ALL_GP  - processing an <all> group itself
const NOT_ALL_CONTEXT = 0;
const PROCESSING_ALL_EL = 1;
const GROUP_REF_WITH_ALL = 2;
const CHILD_OF_GROUP = 4;
const PROCESSING_ALL_GP = 8;

// DEBUG_NEW_GROUP is true in 1.4.4; the other debug flags are false and their prints are left out
const DEBUG_NEW_GROUP = true;

/** java.util.StringTokenizer's default delimiters */
const DEFAULT_DELIMS = " \t\n\r\f";

/**
 * TraverseSchema.fixURI: the platform separator ('\\' on Windows, where the original ran) becomes '/',
 * and a drive-letter path gets a leading '/'.
 */
function fixURI(str: string): string {
  // handle platform dependent strings
  str = str.split("\\").join("/");

  // Windows fix
  if (str.length >= 2) {
    const ch1 = str.charAt(1);
    if (ch1 === ":") {
      const ch0 = str.charAt(0).toUpperCase();
      if (ch0 >= "A" && ch0 <= "Z") {
        str = "/" + str;
      }
    }
  }

  // done
  return str;
}

/**
 * new java.net.URL(URL context, String spec).toString() for the cases modeled (see the header): a
 * "file:/" context with no authority, query or fragment, and a spec that is a plain path.
 */
function newURLWithContext(context: string, spec: string): string {
  if (!/^file:\/(?!\/)[^?#]*$/.test(context)) {
    throw new XercesNotModeled("TraverseSchema.expandSystemId: new URL(" + JSON.stringify(context) + ", spec) with that context");
  }
  if (spec.startsWith("//") || /[?#]/.test(spec) || spec.split("/").some((seg) => seg === "." || seg === "..")) {
    throw new XercesNotModeled("TraverseSchema.expandSystemId: new URL(context, " + JSON.stringify(spec) + ")");
  }
  if (spec.startsWith("/")) return "file:" + spec;
  return context.slice(0, context.lastIndexOf("/") + 1) + spec;
}

/** catch (X e) for a JavaThrowable of class X (or a subclass) */
function isJava(e: unknown, cls: string): e is JavaThrowable {
  return e instanceof JavaThrowable && e.isA(cls);
}

/** (SchemaGrammar) grammar: a ClassCastException for any other Grammar */
function castSchemaGrammar(grammar: Grammar | null): SchemaGrammar | null {
  if (grammar === null) return null;
  if (!(grammar instanceof SchemaGrammar)) {
    throwJava("ClassCastException", "org.apache.xerces.validators.common.DTDGrammar cannot be cast to org.apache.xerces.validators.schema.SchemaGrammar");
  }
  return grammar;
}

/** Element.getParentNode().getLocalName(): NodeImpl.getLocalName() answers null for a non-element */
function parentLocalName(e: Element): string {
  const parent = getParentNode(e) ?? npe("TraverseSchema: getParentNode() of an element with no parent");
  if (parent.nodeType !== ELEMENT_NODE) npe("TraverseSchema: getLocalName() of a non-element parent");
  return getLocalName(parent as Element);
}

/** TraverseSchema.GroupInfo */
class GroupInfo {
  contentSpecIndex = -1;
  scope = -1;
}

/** TraverseSchema.ElementInfo */
class ElementInfo {
  elementIndex: number;
  typeName: string;
  constructor(i: number, name: string) {
    this.elementIndex = i;
    this.typeName = name;
  }
}

/**
 * TraverseSchema.SchemaInfo: built only by traverseInclude/traverseRedefine (not translated), so
 * fSchemaInfoListRoot stays null and none of these methods runs.
 */
class SchemaInfo {
  getNext(): SchemaInfo | null {
    throw new XercesNotModeled("TraverseSchema.SchemaInfo.getNext");
  }
  restore(): void {
    throw new XercesNotModeled("TraverseSchema.SchemaInfo.restore");
  }
}

/**
 * TraverseSchema.ErrorHandler (static inner class, implements org.xml.sax.ErrorHandler). Its prints go to
 * System.err, which nothing observes.
 */
class ErrorHandler implements SAXErrorHandler {
  /** Warning. */
  warning(_message: string): void {
    // System.err.println("[Warning] " + getLocationString(ex) + ": " + ex.getMessage())
  }
  /** Error. */
  error(_message: string): void {
    // System.err.println("[Error] " + getLocationString(ex) + ": " + ex.getMessage())
  }
  /** Fatal error. */
  fatalError(message: string): void {
    // System.err.println("[Fatal Error] " + getLocationString(ex) + ": " + ex.getMessage())
    throwJava("SAXParseException", message);
  }
}

/** The anonymous ErrorHandler subclass openImportedSchema gives its parser: error() overridden. */
class ImportErrorHandler extends ErrorHandler {
  override error(message: string): void {
    if (javaTrim(message.toLowerCase()).endsWith("not found.")) {
      // System.err.println("[Warning] " + str + ": " + message)
    } else {
      // do standard thing
      // System.err.println("[Error] " + str + ":" + message)
      throwJava("SAXParseException", message);
    }
  }
}

/** TraverseSchema.IgnoreWhitespaceParser, a DOMParser that drops ignorable whitespace. */
let IgnoreWhitespaceParserClass: (new () => DOMParser) | null = null;
function newIgnoreWhitespaceParser(): DOMParser {
  if (IgnoreWhitespaceParserClass === null) {
    IgnoreWhitespaceParserClass = class IgnoreWhitespaceParser extends DOMParser {
      override ignorableWhitespace(_dataIdx: number): void {}
    };
  }
  return new IgnoreWhitespaceParserClass();
}

export class TraverseSchema implements NamespacesHandler {
  private fUnparsedExternalSchemas: string | null = null;
  private fExternalSchemas: JavaHashtable<string, string> | null = null;
  private fExternalNoNamespaceSchema: string | null = null;

  private fFullConstraintChecking = false;

  //CONSTANTS
  private fErrorReporter: XMLErrorReporter | null = null;
  private fStringPool: StringPool = null as unknown as StringPool;

  private fGrammarResolver: GrammarResolverImpl | null = null;
  private fSchemaGrammar: SchemaGrammar = null as unknown as SchemaGrammar;

  private fSchemaRootElement: Element | null = null;
  // this is always set to refer to the root of the linked list containing the root info of schemas under redefinition.
  private fSchemaInfoListRoot: SchemaInfo | null = null;
  private fRedefineSucceeded = false;

  private fDatatypeRegistry: DatatypeValidatorFactoryImpl = null as unknown as DatatypeValidatorFactoryImpl;

  private fComplexTypeRegistry = new JavaHashtable<string, ComplexTypeInfoT>();
  private fAttributeDeclRegistry = new JavaHashtable<string, XMLAttributeDecl>();

  // stores the names of groups that we've traversed so we can avoid multiple traversals
  private fGroupNameRegistry = new JavaHashtable<string, GroupInfo>();
  // this Hashtable keeps track of whether a given simpleType is final
  private fSimpleTypeFinalRegistry = new JavaHashtable<string, number>();
  private fNotationRegistry = new JavaHashtable<string, string>();

  private fImportLocations: string[] = [];

  private fFacetData = new JavaHashtable<string, unknown>(10);
  private fSimpleTypeNameStack: string[] = [];
  private fListName = "";

  private fScopeCount = 0;
  private fCurrentScope = TOP_LEVEL_SCOPE;
  private fSimpleTypeAnonCount = 0;
  private fCurrentTypeNameStack: string[] = [];
  private fBaseTypeNameStack: string[] = [];
  private fCurrentGroupNameStack: string[] = [];
  private fElementRecurseComplex: ElementInfo[] = [];
  // Vector of (QName, Integer scope) pairs
  private fTopLevelElementsRefdFromGroup: (QName | number)[] = [];
  private fCurrentAttrGroupNameStack: string[] = [];
  private fSubstitutionGroupRecursionRegistry: string[] = [];

  private fElementDefaultQualified = false;
  private fAttributeDefaultQualified = false;
  private fBlockDefault = 0;
  private fFinalDefault = 0;

  private fTargetNSURI = 0;
  private fTargetNSURIString = "";
  private fNamespacesScope: NamespacesScope = null as unknown as NamespacesScope;
  private fCurrentSchemaURL: string | null = "";
  private fSchemaURLStack: (string | null)[] = [];

  private fTempAttributeDecl = new XMLAttributeDecl();
  private fTempElementDecl = new XMLElementDecl();
  private tempContentSpec1 = new XMLContentSpec();

  private fEntityResolver: EntityResolver | null = null;

  // Hashtable of Integer element index -> Vector of identity-constraint Elements (see the header)
  private fIdentityConstraints = new Map<number, Element[]>();
  private fIdentityConstraintNames = new JavaHashtable<string, unknown>();

  // General Attribute Checking
  private fGeneralAttrCheck: GeneralAttrCheck = null as unknown as GeneralAttrCheck;
  private fXsiURI = 0;

  // NamespacesScope.NamespacesHandler
  startNamespaceDeclScope(_prefix: number, _uri: number): void {}
  endNamespaceDeclScope(_prefix: number): void {}

  private resolvePrefixToURI(prefix: string): string {
    const uriStr = this.fStringPool.toString(this.fNamespacesScope.getNamespaceForPrefix(this.fStringPool.addSymbol(prefix)))
      ?? npe("TraverseSchema.resolvePrefixToURI: StringPool.toString");
    if (uriStr.length === 0 && prefix.length > 0) {
      // REVISIT: Localize
      this.reportGenericSchemaError("prefix : [" + prefix + "] cannot be resolved to a URI");
      return "";
    }

    return uriStr;
  }

  constructor(
    root: Element | null,
    stringPool: StringPool,
    schemaGrammar: SchemaGrammar,
    grammarResolver: GrammarResolverImpl,
    errorReporter: XMLErrorReporter | null,
    schemaURL: string | null,
    entityResolver: EntityResolver | null,
    fullChecking: boolean,
    generalAttrCheck: GeneralAttrCheck,
    externalSchemaLocations: string | null,
    noNamespaceSchemaLocation: string | null,
  ) {
    this.fErrorReporter = errorReporter;
    this.fCurrentSchemaURL = schemaURL;
    this.fFullConstraintChecking = fullChecking;
    this.fEntityResolver = entityResolver;
    this.fGeneralAttrCheck = generalAttrCheck;
    this.fUnparsedExternalSchemas = externalSchemaLocations;
    if (externalSchemaLocations !== null) {
      // new StringTokenizer(externalSchemaLocations, " \n\t\r", false)
      const tokens = stringTokens(externalSchemaLocations, " \n\t\r");
      const tokenTotal = tokens.length;
      if (tokenTotal % 2 === 0) {
        this.fExternalSchemas = new JavaHashtable<string, string>();
        let uri: string | null = null;
        let location: string | null = null;
        for (let t = 0; t < tokens.length; t += 2) {
          uri = tokens[t]!;
          location = tokens[t + 1]!;
          this.fExternalSchemas.put(location, uri);
        }
      }
    }
    this.fExternalNoNamespaceSchema = noNamespaceSchemaLocation;
    this.doTraverseSchema(root, stringPool, schemaGrammar, grammarResolver);
  }

  doTraverseSchema(root: Element | null, stringPool: StringPool, schemaGrammar: SchemaGrammar, grammarResolver: GrammarResolverImpl): void {
    this.fSchemaRootElement = root;
    this.fStringPool = stringPool;
    this.fSchemaGrammar = schemaGrammar;
    this.fNamespacesScope = new NamespacesScope(this);
    this.fNamespacesScope.setNamespaceForPrefix(this.fStringPool.addSymbol("xml"), this.fStringPool.addSymbol("http://www.w3.org/XML/1998/namespace"));
    if (this.fFullConstraintChecking) {
      // fSchemaGrammar.setDeferContentSpecExpansion(); fSchemaGrammar.setCheckUniqueParticleAttribution();
      throw new XercesNotModeled("TraverseSchema.doTraverseSchema: full constraint checking (SchemaGrammar.setDeferContentSpecExpansion)");
    }

    this.fGrammarResolver = grammarResolver;
    this.fDatatypeRegistry = this.fGrammarResolver.getDatatypeRegistry();

    //Expand to registry type to contain all primitive datatype
    this.fDatatypeRegistry.expandRegistryToFullSchemaSet();

    // Save the location of xsi namespace
    this.fXsiURI = this.fStringPool.addSymbol(SchemaSymbols.URI_XSI);

    if (root === null) {
      // REVISIT: Anything to do?
      return;
    }

    // General Attribute Checking
    const scope = ELE_CONTEXT_GLOBAL;
    this.generalCheck(root, scope);

    //Retrieve the targetNamespace URI information
    this.fTargetNSURIString = this.getTargetNamespaceString(root);
    this.fTargetNSURI = this.fStringPool.addSymbol(this.fTargetNSURIString);

    if (this.fGrammarResolver === null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("Internal error: don't have a GrammarResolver for TraverseSchema");
    } else {
      // for complex type registry, attribute decl registry and
      // namespace mapping, needs to check whether the passed in
      // Grammar was a newly instantiated one.
      if (this.fSchemaGrammar.getComplexTypeRegistry() === null) {
        this.fSchemaGrammar.setComplexTypeRegistry(this.fComplexTypeRegistry);
      } else {
        this.fComplexTypeRegistry = this.fSchemaGrammar.getComplexTypeRegistry()!;
      }

      if (this.fSchemaGrammar.getAttributeDeclRegistry() === null) {
        this.fSchemaGrammar.setAttributeDeclRegistry(this.fAttributeDeclRegistry);
      } else {
        this.fAttributeDeclRegistry = this.fSchemaGrammar.getAttributeDeclRegistry()!;
      }

      if (this.fSchemaGrammar.getNamespacesScope() === null) {
        this.fSchemaGrammar.setNamespacesScope(this.fNamespacesScope);
      } else {
        this.fNamespacesScope = this.fSchemaGrammar.getNamespacesScope()!;
      }

      this.fSchemaGrammar.setDatatypeRegistry(this.fDatatypeRegistry);
      this.fSchemaGrammar.setTargetNamespaceURI(this.fTargetNSURIString);
      this.fGrammarResolver.putGrammar(this.fTargetNSURIString, this.fSchemaGrammar);
    }

    // Retrived the Namespace mapping from the schema element.
    let i = 0;
    let sattr = null;
    let seenXMLNS = false;
    while ((sattr = getAttributesItem(root, i++)) !== null) {
      const attName = sattr.name;
      if (attName.startsWith("xmlns:")) {
        const attValue = attrGetValue(sattr);
        const prefix = attName.substring(attName.indexOf(":") + 1);
        this.fNamespacesScope.setNamespaceForPrefix(this.fStringPool.addSymbol(prefix), this.fStringPool.addSymbol(attValue));
      }
      if (attName === "xmlns") {
        const attValue = attrGetValue(sattr);
        this.fNamespacesScope.setNamespaceForPrefix(EMPTY_STRING, this.fStringPool.addSymbol(attValue));
        seenXMLNS = true;
      }
    }
    if (!seenXMLNS && this.fTargetNSURIString.length === 0) {
      this.fNamespacesScope.setNamespaceForPrefix(EMPTY_STRING, EMPTY_STRING);
    }

    this.fElementDefaultQualified = getAttribute(root, SchemaSymbols.ATT_ELEMENTFORMDEFAULT) === SchemaSymbols.ATTVAL_QUALIFIED;
    this.fAttributeDefaultQualified = getAttribute(root, SchemaSymbols.ATT_ATTRIBUTEFORMDEFAULT) === SchemaSymbols.ATTVAL_QUALIFIED;
    const blockAttr = getAttributeNode(root, SchemaSymbols.ATT_BLOCKDEFAULT);
    if (blockAttr === null) {
      this.fBlockDefault = 0;
    } else {
      this.fBlockDefault = this.parseBlockSet(attrGetValue(blockAttr));
    }
    const finalAttr = getAttributeNode(root, SchemaSymbols.ATT_FINALDEFAULT);
    if (finalAttr === null) {
      this.fFinalDefault = 0;
    } else {
      this.fFinalDefault = this.parseFinalSet(attrGetValue(finalAttr));
    }

    //REVISIT, really sticky when noTargetNamesapce, for now, we assume everyting is in the same name space);
    if (this.fTargetNSURI === EMPTY_STRING) {
      //fElementDefaultQualified = true;
      //fAttributeDefaultQualified = true;
    }

    //extract all top-level attribute, attributeGroup, and group Decls and put them in the 3 hasn table in the SchemaGrammar.
    this.extractTopLevel3Components(root);

    // process <redefine>, <include> and <import> info items.
    let child = getFirstChildElement_O(root);
    for (; child !== null; child = getNextSiblingElement_O(child)) {
      const name = getLocalName(child);
      if (name === SchemaSymbols.ELT_ANNOTATION) {
        this.traverseAnnotationDecl(child);
      } else if (name === SchemaSymbols.ELT_INCLUDE) {
        this.fNamespacesScope.increaseDepth();
        this.traverseInclude(child);
        this.fNamespacesScope.decreaseDepth();
      } else if (name === SchemaSymbols.ELT_IMPORT) {
        this.traverseImport(child);
      } else if (name === SchemaSymbols.ELT_REDEFINE) {
        this.fRedefineSucceeded = true; // presume worked until proven failed.
        this.traverseRedefine(child);
      } else {
        break;
      }
    }

    // child refers to the first info item which is not <annotation> or
    // one of the schema inclusion/importation declarations.
    for (; child !== null; child = getNextSiblingElement_O(child)) {
      const name = getLocalName(child);
      if (name === SchemaSymbols.ELT_ANNOTATION) {
        this.traverseAnnotationDecl(child);
      } else if (name === SchemaSymbols.ELT_SIMPLETYPE) {
        this.traverseSimpleTypeDecl(child);
      } else if (name === SchemaSymbols.ELT_COMPLEXTYPE) {
        this.traverseComplexTypeDecl_O(child);
      } else if (name === SchemaSymbols.ELT_ELEMENT) {
        this.traverseElementDecl(child);
      } else if (name === SchemaSymbols.ELT_ATTRIBUTEGROUP) {
        this.traverseAttributeGroupDecl(child, null, null);
      } else if (name === SchemaSymbols.ELT_ATTRIBUTE) {
        this.traverseAttributeDecl(child, null, false);
      } else if (name === SchemaSymbols.ELT_GROUP) {
        this.traverseGroupDecl(child);
      } else if (name === SchemaSymbols.ELT_NOTATION) {
        this.traverseNotationDecl(child); //TO DO
      } else {
        // REVISIT: Localize
        this.reportGenericSchemaError("error in content of <schema> element information item");
      }
    } // for each child node

    // handle identity constraints
    // we must traverse <key>s and <unique>s before we tackel<keyref>s,
    // since all have global scope and may be declared anywhere in the schema.
    // The two passes over fIdentityConstraints.keys() (an Integer-keyed Hashtable) call
    // traverseIdentityNameConstraintsFor / traverseIdentityRefConstraintsFor for each element index.
    if (this.fIdentityConstraints.size > 0) {
      throw new XercesNotModeled("TraverseSchema.doTraverseSchema: identity constraints (traverseIdentityNameConstraintsFor)");
    }

    // At this point, we can do any remaining checking for cos-element-consistent
    // that involves substitution group elements
    if (this.fFullConstraintChecking) {
      // checkConsistentElements over fTopLevelElementsRefdFromGroup, checkParticleDerivationOK over
      // the complex type registry (unreachable: full checking threw above)
      throw new XercesNotModeled("TraverseSchema.doTraverseSchema: full constraint checking");
    }
  } // traverseSchema(Element)

  private extractTopLevel3Components(root: Element): void {
    for (let child = getFirstChildElement_O(root); child !== null; child = getNextSiblingElement_O(child)) {
      const name = getLocalName(child);
      const compName = getAttribute(child, SchemaSymbols.ATT_NAME);
      if (name === SchemaSymbols.ELT_ELEMENT) {
        // Check if the element has already been declared
        if (this.fSchemaGrammar.topLevelElemDecls.get(compName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for an element " + compName);
        } else {
          this.fSchemaGrammar.topLevelElemDecls.put(compName, child);
        }
      } else if (name === SchemaSymbols.ELT_SIMPLETYPE || name === SchemaSymbols.ELT_COMPLEXTYPE) {
        // Check for dublicate declaration
        if (this.fSchemaGrammar.topLevelTypeDecls.get(compName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for a type " + compName);
        } else {
          this.fSchemaGrammar.topLevelTypeDecls.put(compName, child);
        }
      } else if (name === SchemaSymbols.ELT_ATTRIBUTEGROUP) {
        // Check for dublicate declaration
        if (this.fSchemaGrammar.topLevelAttrGrpDecls.get(compName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for an attribute group " + compName);
        } else {
          this.fSchemaGrammar.topLevelAttrGrpDecls.put(compName, child);
        }
      } else if (name === SchemaSymbols.ELT_ATTRIBUTE) {
        // Check for dublicate declaration (the Java files attributes in topLevelAttrGrpDecls; kept)
        if (this.fSchemaGrammar.topLevelAttrGrpDecls.get(compName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for an attribute " + compName);
        } else {
          this.fSchemaGrammar.topLevelAttrGrpDecls.put(compName, child);
        }
      } else if (name === SchemaSymbols.ELT_GROUP) {
        // Check if the group has already been declared
        if (this.fSchemaGrammar.topLevelGroupDecls.get(compName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for a group " + compName);
        } else {
          this.fSchemaGrammar.topLevelGroupDecls.put(compName, child);
        }
      } else if (name === SchemaSymbols.ELT_NOTATION) {
        // Check for dublicate declaration
        if (this.fSchemaGrammar.topLevelNotationDecls.get(compName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for a notation " + compName);
        } else {
          this.fSchemaGrammar.topLevelNotationDecls.put(compName, child);
        }
      }
    } // for each child node
  }

  /**
   * Expands a system id and returns the system id as a URL, if
   * it can be expanded. A return value of null means that the
   * identifier is already expanded. An exception thrown
   * indicates a failure to expand the id.
   */
  private expandSystemId(systemId: string | null, currentSystemId: string | null): string | null {
    let id = systemId;

    // check for bad parameters id
    if (id === null || id.length === 0) {
      return systemId;
    }

    // if id already expanded, return
    // new URL(id): a MalformedURLException continues on
    if (checkJavaUrl(id).ok) {
      return systemId;
    }

    // normalize id
    id = fixURI(id);

    // normalize base
    let url: string | null = null;
    try {
      let base: string;
      if (currentSystemId === null) {
        // System.getProperty("user.dir")
        let dir = fixURI(USER_DIR);
        if (!dir.endsWith("/")) {
          dir = dir + "/";
        }
        // new URL("file", "", dir)
        base = "file:" + dir;
      } else {
        // new URL(currentSystemId)
        const u = checkJavaUrl(currentSystemId);
        if (!u.ok) throwJava("MalformedURLException", u.message);
        base = currentSystemId;
      }

      // expand id
      url = newURLWithContext(base, id);
    } catch (e) {
      // let it go through
      if (!isJava(e, "Exception")) throw e;
    }

    if (url === null) {
      return systemId;
    }
    return url;
  }

  private traverseImport(importDecl: Element): void {
    // General Attribute Checking
    const scope = ELE_CONTEXT_GLOBAL;
    this.generalCheck(importDecl, scope);
    this.checkContent(importDecl, getFirstChildElement_O(importDecl), true);

    const namespaceString = getAttribute(importDecl, SchemaSymbols.ATT_NAMESPACE);
    let importedGrammar = castSchemaGrammar(this.resolver().getGrammar(namespaceString));

    if (importedGrammar === null || javaTrim(namespaceString) === this.fTargetNSURIString) {
      importedGrammar = new SchemaGrammar();
    } else {
      return;
    }

    let root: Element | null = null;
    if (namespaceString.length === 0) {
      if (this.fTargetNSURI === EMPTY_STRING) {
        // REVISIT:  localize
        this.reportGenericSchemaError("src-import.1.2:  if the namespace attribute on an <import> element is not present, the <import>ing schema must have a targetNamespace");
        // look in external-noNamespaceSchemaLocation property!
        if (this.fExternalNoNamespaceSchema !== null) {
          root = this.openImportedSchema(this.fExternalNoNamespaceSchema);
        }
      }
    } else {
      if (this.fTargetNSURIString === javaTrim(namespaceString)) {
        // REVISIT:  localize
        this.reportGenericSchemaError("src-import.1.1:  the namespace attribute of an <import> element must not be the same as the targetNamespace of the <import>ing schema");
        // look in external-schemaLocation property!
        if (this.fExternalSchemas !== null) {
          for (const namespace of this.fExternalSchemas.keys()) {
            if (javaTrim(namespace) === javaTrim(namespaceString)) {
              root = this.openImportedSchema(this.fExternalSchemas.get(namespace));
              break;
            }
          }
        }
      }
    }
    let location: string | null = "";
    if (root === null) { // try our own schemaLocation
      const locationAttr = getAttributeNode(importDecl, SchemaSymbols.ATT_SCHEMALOCATION);
      if (locationAttr !== null) {
        location = attrGetValue(locationAttr);
        root = this.openImportedSchema(location);
      }
    }
    if (root !== null) {
      const targetNSURI = this.getTargetNamespaceString(root);
      if (targetNSURI !== namespaceString) {
        // REVISIT: Localize
        this.reportGenericSchemaError("imported schema '" + location + "' has a different targetNameSpace '"
          + targetNSURI + "' from what is declared '" + namespaceString + "'.");
      } else {
        location = this.fCurrentSchemaURL;
        const impSchema = new TraverseSchema(root, this.fStringPool, importedGrammar, this.resolver(), this.fErrorReporter, location,
          this.fEntityResolver, this.fFullConstraintChecking, this.fGeneralAttrCheck, this.fUnparsedExternalSchemas, this.fExternalNoNamespaceSchema);
        if (this.fSchemaURLStack.length === 0) throwJava("EmptyStackException");
        this.fCurrentSchemaURL = this.fSchemaURLStack.pop()!;
        // copy impSchema's identity constraints into ours (an Integer-keyed Hashtable; see the header)
        if (impSchema.fIdentityConstraints.size > 0) {
          throw new XercesNotModeled("TraverseSchema.traverseImport: identity constraints of an imported schema");
        }
        for (const icsNameKey of impSchema.fIdentityConstraintNames.keys()) {
          this.fIdentityConstraintNames.put(icsNameKey, impSchema.fIdentityConstraintNames.get(icsNameKey));
        }
      }
    }
  }

  private openImportedSchema(location: string | null): Element | null {
    // expand it before passing it to the parser
    let source: InputSource | null = null;
    // If fEntityResolver is not null and is not the default, only then use it - Gopal Sharma, Sun Microsystems Inc.
    if (this.fEntityResolver !== null && javaClassName(this.fEntityResolver) !== XML_VALIDATOR_RESOLVER_CLASS) {
      source = this.fEntityResolver.resolveEntity("", location);
    }
    if (source === null) {
      location = this.expandSystemId(location, this.fCurrentSchemaURL);
      source = { characterStream: null, systemId: location, publicId: null };
    }
    // create a string for uniqueness of this imported schema in fImportLocations
    // algorithm:  string is pubId+sysId or if both null then filename
    let pubId = "";
    let sysId = "";
    if (source.publicId !== null) {
      pubId = source.publicId;
    }
    if (source.systemId !== null) {
      sysId = source.systemId;
    }
    if (pubId.length !== 0 || sysId.length !== 0) {
      location = pubId + sysId;
    }
    if (this.fImportLocations.includes(location as string)) {
      return null;
    }

    // check to make sure we're not importing ourselves...
    if ((source.systemId ?? npe("TraverseSchema.openImportedSchema: source.getSystemId()")) === this.fCurrentSchemaURL) {
      // REVISIT:  localize
      return null;
    }

    const parser = newIgnoreWhitespaceParser();
    if (this.fEntityResolver !== null) {
      parser.setEntityResolver(this.fEntityResolver);
    } else {
      // new Resolver(): TraverseSchema.Resolver
      throw new XercesNotModeled("TraverseSchema.Resolver (openImportedSchema with no entity resolver)");
    }
    parser.setErrorHandler(new ImportErrorHandler());

    try {
      parser.setFeature("http://xml.org/sax/features/validation", false);
      parser.setFeature("http://xml.org/sax/features/namespaces", true);
      parser.setFeature("http://apache.org/xml/features/dom/defer-node-expansion", false);
      parser.setFeature("http://apache.org/xml/features/continue-after-fatal-error", true);
    } catch (e) {
      // e.printStackTrace() for SAXNotRecognizedException and SAXNotSupportedException
      if (!isJava(e, "SAXNotRecognizedException") && !isJava(e, "SAXNotSupportedException")) throw e;
    }

    try {
      parser.parse(source);
    } catch (e) {
      if (isJava(e, "IOException")) {
        // e.printStackTrace();
      } else if (isJava(e, "SAXException")) {
        // e.printStackTrace();
      } else {
        throw e;
      }
    }

    const document = parser.getDocument(); //Our Grammar
    let root: Element | null = null;
    if (document !== null) {
      root = document.getDocumentElement();
    }
    if (root !== null) {
      this.fImportLocations.push(location as string);
    }
    this.fSchemaURLStack.push(this.fCurrentSchemaURL);
    this.fCurrentSchemaURL = location;
    return root;
  } // openImportedSchema

  // utility method for finding the targetNamespace (and flagging errors if they occur)
  private getTargetNamespaceString(root: Element): string {
    let targetNSURI = "";
    const targetNSAttr = getAttributeNode(root, SchemaSymbols.ATT_TARGETNAMESPACE);
    if (targetNSAttr !== null) {
      targetNSURI = attrGetValue(targetNSAttr);
      if (targetNSURI.length === 0) {
        // REVISIT:  localize
        this.reportGenericSchemaError("sch-prop-correct.1:  \"\" is not a legal value for the targetNamespace attribute; the attribute must either be absent or contain a nonempty value");
      }
    }
    return targetNSURI;
  } // end getTargetNamespaceString(Element)

  /**
   * <annotation>(<appinfo> | <documentation>)*</annotation>
   */
  private traverseAnnotationDecl(annotationDecl: Element): void {
    // General Attribute Checking
    const scope = ELE_CONTEXT_LOCAL;
    this.generalCheck(annotationDecl, scope);

    for (let child = getFirstChildElement_O(annotationDecl); child !== null; child = getNextSiblingElement_O(child)) {
      const name = getLocalName(child);
      if (!(name === SchemaSymbols.ELT_APPINFO || name === SchemaSymbols.ELT_DOCUMENTATION)) {
        // REVISIT: Localize
        this.reportGenericSchemaError("an <annotation> can only contain <appinfo> and <documentation> elements");
      }

      // General Attribute Checking
      this.generalCheck(child, scope);
    }
  }

  //
  // Evaluates content of Annotation if present.
  //
  // @param: elm - top element
  // @param: content - content must be annotation? or some other simple content
  // @param: isEmpty: -- true if the content allowed is (annotation?) only
  //                     false if must have some element (with possible preceding <annotation?>)
  //
  private checkContent(elm: Element, content: Element | null, isEmpty: boolean): Element | null {
    //isEmpty = true-> means content can be null!
    if (content === null) {
      if (!isEmpty) {
        this.reportSchemaError(SchemaMessageProvider.ContentError, [getAttribute(elm, SchemaSymbols.ATT_NAME)]);
      }
      return null;
    }
    if (getLocalName(content) === SchemaSymbols.ELT_ANNOTATION) {
      this.traverseAnnotationDecl(content);
      content = getNextSiblingElement_O(content);
      if (content === null) { //must be followed by <simpleType?>
        if (!isEmpty) {
          this.reportSchemaError(SchemaMessageProvider.ContentError, [getAttribute(elm, SchemaSymbols.ATT_NAME)]);
        }
        return null;
      }
      if (getLocalName(content) === SchemaSymbols.ELT_ANNOTATION) {
        this.reportSchemaError(SchemaMessageProvider.AnnotationError, [getAttribute(elm, SchemaSymbols.ATT_NAME)]);
        return null;
      }
      //return null if expected only annotation?, else returns updated content
    }
    return content;
  }

  //@param: elm - top element
  //@param: baseTypeStr - type (base/itemType/memberTypes)
  //@param: baseRefContext:  whether the caller is using this type as a base for restriction, union or list
  //return DatatypeValidator available for the baseTypeStr, null if not found or disallowed.
  // also throws an error if the base type won't allow itself to be used in this context.
  private findDTValidator(elm: Element, baseTypeStr: string, baseRefContext: number): DatatypeValidator | null {
    this.fStringPool.addSymbol(baseTypeStr);
    let prefix = "";
    let baseValidator: DatatypeValidator | null = null;
    let localpart = baseTypeStr;
    const colonptr = baseTypeStr.indexOf(":");
    if (colonptr > 0) {
      prefix = baseTypeStr.substring(0, colonptr);
      localpart = baseTypeStr.substring(colonptr + 1);
    }
    const uri = this.resolvePrefixToURI(prefix);
    if (uri === SchemaSymbols.URI_SCHEMAFORSCHEMA && localpart === "anySimpleType" && baseRefContext === SchemaSymbols.RESTRICTION) {
      this.reportSchemaError(SchemaMessageProvider.UnknownBaseDatatype,
        [getAttribute(elm, SchemaSymbols.ATT_BASE), getAttribute(elm, SchemaSymbols.ATT_NAME)]);
      return null;
    }
    baseValidator = this.getDatatypeValidator(uri, localpart);
    if (baseValidator === null) {
      const baseTypeNode = this.getTopLevelComponentByName(SchemaSymbols.ELT_SIMPLETYPE, localpart);
      if (baseTypeNode !== null) {
        this.traverseSimpleTypeDecl(baseTypeNode);
        baseValidator = this.getDatatypeValidator(uri, localpart);
      }
    }
    let finalValue: number | null;
    if (baseValidator === null) {
      this.reportSchemaError(SchemaMessageProvider.UnknownBaseDatatype,
        [getAttribute(elm, SchemaSymbols.ATT_BASE), getAttribute(elm, SchemaSymbols.ATT_NAME)]);
    } else {
      finalValue = this.fSimpleTypeFinalRegistry.get(uri + "," + localpart);
      if (finalValue !== null && (finalValue & baseRefContext) !== 0) {
        //REVISIT:  localize
        this.reportGenericSchemaError("the base type " + baseTypeStr + " does not allow itself to be used as the base for a restriction and/or as a type in a list and/or union");
        return baseValidator;
      }
    }
    return baseValidator;
  }

  private checkEnumerationRequiredNotation(name: string, type: string): void {
    let localpart = type;
    const colonptr = type.indexOf(":");
    if (colonptr > 0) {
      localpart = type.substring(colonptr + 1);
    }
    if (localpart === "NOTATION") {
      this.reportGenericSchemaError("[enumeration-required-notation] It is an error for NOTATION to be used " +
        "directly in a schema in element/attribute '" + name + "'");
    }
  }

  // @used in traverseSimpleType
  // on return we need to pop the last simpleType name from
  // the name stack
  private resetSimpleTypeNameStack(returnValue: number): number {
    if (this.fSimpleTypeNameStack.length !== 0) {
      this.fSimpleTypeNameStack.pop();
    }
    return returnValue;
  }

  /** fGrammarResolver, which doTraverseSchema set before any traversal */
  private resolver(): GrammarResolverImpl {
    return this.fGrammarResolver ?? npe("TraverseSchema.fGrammarResolver");
  }

  /**
   * Traverse SimpleType declaration:
   * <simpleType
   *         id = ID
   *         name = NCName>
   *         Content: (annotation? , ((list | restriction | union)))
   *       </simpleType>
   * traverse <list>|<restriction>|<union>
   *
   * @return the symbol index of the type name, or -1
   */
  private traverseSimpleTypeDecl(simpleTypeDecl: Element): number {
    // General Attribute Checking
    let scope = this.isTopLevel(simpleTypeDecl) ? ELE_CONTEXT_GLOBAL : ELE_CONTEXT_LOCAL;
    this.generalCheck(simpleTypeDecl, scope);

    let nameProperty = getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME);
    let qualifiedName = nameProperty;

    //---------------------------------------------------
    // set qualified name
    //---------------------------------------------------
    if (nameProperty.length === 0) { // anonymous simpleType
      qualifiedName = this.fTargetNSURIString + "," + "#S#" + (this.fSimpleTypeAnonCount++);
      this.fStringPool.addSymbol(qualifiedName);
    } else {
      // this behaviour has been changed so that we neither
      // process unqualified names as if they came from the schemaforschema namespace nor
      // fail to pick up unqualified names from schemas with no
      // targetnamespace.  - NG
      qualifiedName = this.fTargetNSURIString + "," + qualifiedName;
      this.fStringPool.addSymbol(nameProperty);
    }

    //----------------------------------------------------------------------
    //check if we have already traversed the same simpleType decl
    //----------------------------------------------------------------------
    if (this.fDatatypeRegistry.getDatatypeValidator(qualifiedName) !== null) {
      return this.resetSimpleTypeNameStack(this.fStringPool.addSymbol(qualifiedName));
    } else {
      if (this.fSimpleTypeNameStack.lastIndexOf(qualifiedName) !== -1) {
        // cos-no-circular-unions && no circular definitions
        this.reportGenericSchemaError("cos-no-circular-unions: no circular definitions are allowed for an element '" + nameProperty + "'");
        return this.resetSimpleTypeNameStack(-1);
      }
    }

    //----------------------------------------------------------
    // update _final_ registry
    //----------------------------------------------------------
    const finalAttr = getAttributeNode(simpleTypeDecl, SchemaSymbols.ATT_FINAL);
    let finalProperty = 0;
    if (finalAttr !== null) {
      finalProperty = this.parseFinalSet(attrGetValue(finalAttr));
    } else {
      finalProperty = this.parseFinalSet(null);
    }
    // if we have a nonzero final , store it in the hash...
    if (finalProperty !== 0) {
      this.fSimpleTypeFinalRegistry.put(qualifiedName, finalProperty);
    }

    // -------------------------------
    // remember name being traversed to
    // avoid circular definitions in union
    // -------------------------------
    this.fSimpleTypeNameStack.push(qualifiedName);

    //----------------------------------------------------------------------
    //annotation?,(list|restriction|union)
    //----------------------------------------------------------------------
    let content = getFirstChildElement_O(simpleTypeDecl);
    content = this.checkContent(simpleTypeDecl, content, false);
    if (content === null) {
      return this.resetSimpleTypeNameStack(-1);
    }

    // General Attribute Checking
    scope = ELE_CONTEXT_LOCAL;
    this.generalCheck(content, scope);

    //----------------------------------------------------------------------
    //use content.getLocalName for the cases there "xsd:" is a prefix, ei. "xsd:list"
    //----------------------------------------------------------------------
    const varietyProperty = getLocalName(content);
    let baseTypeQNameProperty: string | null = null;
    let dTValidators: DatatypeValidator[] | null = null;
    let size = 0;
    let unionMembers: string[] | null = null;
    let unionNext = 0;
    let list = false;
    let union = false;
    let restriction = false;
    let numOfTypes = 0; //list/restriction = 1, union = "+"

    if (varietyProperty === SchemaSymbols.ELT_LIST) { //traverse List
      baseTypeQNameProperty = getAttribute(content, SchemaSymbols.ATT_ITEMTYPE);
      list = true;
      if (this.fListName.length !== 0) { // parent is <list> datatype
        this.reportCosListOfAtomic();
        return this.resetSimpleTypeNameStack(-1);
      } else {
        this.fListName = qualifiedName;
      }
    } else if (varietyProperty === SchemaSymbols.ELT_RESTRICTION) { //traverse Restriction
      baseTypeQNameProperty = getAttribute(content, SchemaSymbols.ATT_BASE);
      restriction = true;
    } else if (varietyProperty === SchemaSymbols.ELT_UNION) { //traverse union
      union = true;
      baseTypeQNameProperty = getAttribute(content, SchemaSymbols.ATT_MEMBERTYPES);
      if (baseTypeQNameProperty.length !== 0) {
        unionMembers = stringTokens(baseTypeQNameProperty, DEFAULT_DELIMS);
        size = unionMembers.length;
      } else {
        size = 1; //at least one must be seen as <simpleType> decl
      }
      dTValidators = [];
    } else {
      this.reportSchemaError(SchemaMessageProvider.FeatureUnsupported, [varietyProperty]);
      return -1;
    }
    if (getNextSiblingElement_O(content) !== null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("error in content of simpleType");
    }

    let typeNameIndex: number;
    let baseValidator: DatatypeValidator | null = null;

    if (baseTypeQNameProperty.length === 0) {
      //---------------------------
      //must 'see' <simpleType>
      //---------------------------

      //content = {annotation?,simpleType?...}
      content = getFirstChildElement_O(content);

      //check content (annotation?, ...)
      content = this.checkContent(simpleTypeDecl, content, false);
      if (content === null) {
        return this.resetSimpleTypeNameStack(-1);
      }
      if (getLocalName(content) === SchemaSymbols.ELT_SIMPLETYPE) {
        typeNameIndex = this.traverseSimpleTypeDecl(content);
        if (typeNameIndex !== -1) {
          baseValidator = this.fDatatypeRegistry.getDatatypeValidator(this.fStringPool.toString(typeNameIndex));
          if (baseValidator !== null && union) {
            dTValidators!.push(baseValidator);
          }
        }
        if (typeNameIndex === -1 || baseValidator === null) {
          this.reportSchemaError(SchemaMessageProvider.UnknownBaseDatatype,
            [getAttribute(content, SchemaSymbols.ATT_BASE), getAttribute(content, SchemaSymbols.ATT_NAME)]);
          return this.resetSimpleTypeNameStack(-1);
        }
      } else {
        this.reportSchemaError(SchemaMessageProvider.ListUnionRestrictionError, [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
        return this.resetSimpleTypeNameStack(-1);
      }
    } //end - must see simpleType?
    else {
      //-----------------------------
      //base was provided - get proper validator.
      //-----------------------------
      numOfTypes = 1;
      if (union) {
        numOfTypes = size;
      }
      //--------------------------------------------------------------------
      // this loop is also where we need to find out whether the type being used as
      // a base (or itemType or whatever) allows such things.
      //--------------------------------------------------------------------
      let baseRefContext = restriction ? SchemaSymbols.RESTRICTION : 0;
      baseRefContext = baseRefContext | (union ? SchemaSymbols.UNION : 0);
      baseRefContext = baseRefContext | (list ? SchemaSymbols.LIST : 0);
      for (let i = 0; i < numOfTypes; i++) { //find all validators
        if (union) {
          baseTypeQNameProperty = unionMembers![unionNext++]!;
        }
        baseValidator = this.findDTValidator(simpleTypeDecl, baseTypeQNameProperty, baseRefContext);
        if (baseValidator === null) {
          return this.resetSimpleTypeNameStack(-1);
        }
        // ------------------------------
        // (variety is list)cos-list-of-atomic
        // ------------------------------
        if (this.fListName.length !== 0) {
          if (baseValidator instanceof ListDatatypeValidator) {
            this.reportCosListOfAtomic();
            return this.resetSimpleTypeNameStack(-1);
          }
          //-----------------------------------------------------
          // if baseValidator is of type (union) need to look
          // at Union validators to make sure that List is not one of them
          //-----------------------------------------------------
          if (this.isListDatatype(baseValidator)) {
            this.reportCosListOfAtomic();
            return this.resetSimpleTypeNameStack(-1);
          }
        }
        if (union) {
          dTValidators!.push(baseValidator); //add validator to structure
        }
      }
    } //end - base is available

    // ------------------------------------------
    // move to next child
    // <base==empty)->[simpleType]->[facets]  OR
    // <base!=empty)->[facets]
    // ------------------------------------------
    if (baseTypeQNameProperty.length === 0) {
      content = getNextSiblingElement_O(content);
    } else {
      content = getFirstChildElement_O(content);
    }

    // ------------------------------------------
    //get more types for union if any
    // ------------------------------------------
    if (union) {
      if (baseTypeQNameProperty.length !== 0) {
        content = this.checkContent(simpleTypeDecl, content, true);
      }
      while (content !== null) {
        typeNameIndex = this.traverseSimpleTypeDecl(content);
        if (typeNameIndex !== -1) {
          baseValidator = this.fDatatypeRegistry.getDatatypeValidator(this.fStringPool.toString(typeNameIndex));
          if (baseValidator !== null) {
            if (this.fListName.length !== 0 && baseValidator instanceof ListDatatypeValidator) {
              this.reportCosListOfAtomic();
              return this.resetSimpleTypeNameStack(-1);
            }
            dTValidators!.push(baseValidator);
          }
        }
        if (baseValidator === null || typeNameIndex === -1) {
          this.reportSchemaError(SchemaMessageProvider.UnknownBaseDatatype,
            [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_BASE), getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
          return -1;
        }
        content = getNextSiblingElement_O(content);
      }
    } // end - traverse Union

    if (this.fListName.length !== 0) {
      // reset fListName, meaning that we are done with
      // traversing <list> and its itemType resolves to atomic value
      if (this.fListName === qualifiedName) {
        this.fListName = "";
      }
    }

    let numFacets = 0;
    this.fFacetData.clear();
    if (restriction && content !== null) {
      let flags = 0; // flag facets that have fixed="true" (a Java short)
      let numEnumerationLiterals = 0;
      const enumData: string[] = [];
      content = this.checkContent(simpleTypeDecl, content, true);
      let pattern: string | null = null;
      let facet: string;
      while (content !== null) {
        if (getNodeType(content) === ELEMENT_NODE) {
          // General Attribute Checking
          this.generalCheck(content, scope);
          numFacets++;
          facet = getLocalName(content);
          if (facet === SchemaSymbols.ELT_ENUMERATION) {
            numEnumerationLiterals++;
            let enumVal = getAttribute(content, SchemaSymbols.ATT_VALUE);
            let localName: string | null;
            if (baseValidator instanceof NOTATIONDatatypeValidator) {
              let prefix = "";
              let localpart = enumVal;
              const colonptr = enumVal.indexOf(":");
              if (colonptr > 0) {
                prefix = enumVal.substring(0, colonptr);
                localpart = enumVal.substring(colonptr + 1);
              }
              const uriStr = prefix.length !== 0 ? this.resolvePrefixToURI(prefix) : this.fTargetNSURIString;
              nameProperty = uriStr + ":" + localpart;
              localName = this.fNotationRegistry.get(nameProperty);
              if (localName === null) {
                localName = this.traverseNotationFromAnotherSchema(localpart, uriStr);
                if (localName === null) {
                  this.reportGenericSchemaError("Notation '" + localpart + "' not found in the grammar " + uriStr);
                }
              }
              enumVal = nameProperty;
            }
            enumData.push(enumVal);
            this.checkContent(simpleTypeDecl, getFirstChildElement_O(content), true);
          } else if (facet === SchemaSymbols.ELT_ANNOTATION || facet === SchemaSymbols.ELT_SIMPLETYPE) {
            this.reportSchemaError(SchemaMessageProvider.ListUnionRestrictionError, [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
          } else if (facet === SchemaSymbols.ELT_PATTERN) {
            if (pattern === null) {
              pattern = getAttribute(content, SchemaSymbols.ATT_VALUE);
            } else {
              // ---------------------------------------------
              //datatypes: 5.2.4 pattern: src-multiple-pattern
              // ---------------------------------------------
              pattern += "|";
              pattern += getAttribute(content, SchemaSymbols.ATT_VALUE);
              this.checkContent(simpleTypeDecl, getFirstChildElement_O(content), true);
            }
          } else {
            if (this.fFacetData.containsKey(facet)) {
              this.reportSchemaError(SchemaMessageProvider.DatatypeError, ["The facet '" + facet + "' is defined more than once."]);
            }
            this.fFacetData.put(facet, getAttribute(content, SchemaSymbols.ATT_VALUE));

            if (getAttribute(content, SchemaSymbols.ATT_FIXED) === SchemaSymbols.ATTVAL_TRUE ||
              getAttribute(content, SchemaSymbols.ATT_FIXED) === SchemaSymbols.ATTVAL_TRUE_1) {
              // --------------------------------------------
              // set fixed facet flags
              // length - must remain const through derivation
              // thus we don't care if it fixed
              // --------------------------------------------
              if (facet === SchemaSymbols.ELT_MINLENGTH) {
                flags |= DV.FACET_MINLENGTH;
              } else if (facet === SchemaSymbols.ELT_MAXLENGTH) {
                flags |= DV.FACET_MAXLENGTH;
              } else if (facet === SchemaSymbols.ELT_MAXEXCLUSIVE) {
                flags |= DV.FACET_MAXEXCLUSIVE;
              } else if (facet === SchemaSymbols.ELT_MAXINCLUSIVE) {
                flags |= DV.FACET_MAXINCLUSIVE;
              } else if (facet === SchemaSymbols.ELT_MINEXCLUSIVE) {
                flags |= DV.FACET_MINEXCLUSIVE;
              } else if (facet === SchemaSymbols.ELT_MININCLUSIVE) {
                flags |= DV.FACET_MININCLUSIVE;
              } else if (facet === SchemaSymbols.ELT_TOTALDIGITS) {
                flags |= DV.FACET_TOTALDIGITS;
              } else if (facet === SchemaSymbols.ELT_FRACTIONDIGITS) {
                flags |= DV.FACET_FRACTIONDIGITS;
              } else if (facet === SchemaSymbols.ELT_WHITESPACE && baseValidator instanceof StringDatatypeValidator) {
                flags |= DV.FACET_WHITESPACE;
              }
            }
            this.checkContent(simpleTypeDecl, getFirstChildElement_O(content), true);
          }
        }
        content = getNextSiblingElement_O(content);
      }
      if (numEnumerationLiterals > 0) {
        this.fFacetData.put(SchemaSymbols.ELT_ENUMERATION, enumData);
      }
      if (pattern !== null) {
        this.fFacetData.put(SchemaSymbols.ELT_PATTERN, pattern);
      }
      if (flags !== 0) {
        this.fFacetData.put(DV.FACET_FIXED, flags);
      }
    } else if (list && content !== null) {
      // report error - must not have any children!
      if (baseTypeQNameProperty.length !== 0) {
        content = this.checkContent(simpleTypeDecl, content, true);
        if (content !== null) {
          this.reportSchemaError(SchemaMessageProvider.ListUnionRestrictionError, [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
        }
      } else {
        this.reportSchemaError(SchemaMessageProvider.ListUnionRestrictionError, [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
        //REVISIT: should we return?
      }
    } else if (union && content !== null) {
      //report error - must not have any children!
      if (baseTypeQNameProperty.length !== 0) {
        content = this.checkContent(simpleTypeDecl, content, true);
        if (content !== null) {
          this.reportSchemaError(SchemaMessageProvider.ListUnionRestrictionError, [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
        }
      } else {
        this.reportSchemaError(SchemaMessageProvider.ListUnionRestrictionError, [getAttribute(simpleTypeDecl, SchemaSymbols.ATT_NAME)]);
        //REVISIT: should we return?
      }
    }

    // ----------------------------------------------------------------------
    // create & register validator for "generated" type if it doesn't exist
    // ----------------------------------------------------------------------
    try {
      const newValidator = this.fDatatypeRegistry.getDatatypeValidator(qualifiedName);
      if (newValidator === null) { // not previously registered
        if (list) {
          this.fDatatypeRegistry.createDatatypeValidator_SOOZ(qualifiedName, baseValidator, this.fFacetData, true);
        } else if (restriction) {
          this.fDatatypeRegistry.createDatatypeValidator_SOOZ(qualifiedName, baseValidator, this.fFacetData, false);
        } else { //union
          this.fDatatypeRegistry.createDatatypeValidator_SO(qualifiedName, dTValidators);
        }
      }
    } catch (e) {
      if (!isJava(e, "Exception")) throw e;
      this.reportSchemaError(SchemaMessageProvider.DatatypeError, [e.javaMessage]);
    }
    void numFacets;
    return this.resetSimpleTypeNameStack(this.fStringPool.addSymbol(qualifiedName));
  }

  /*
   * <any
   *   id = ID
   *   maxOccurs = string
   *   minOccurs = nonNegativeInteger
   *   namespace = (##any | ##other) | List of (anyURI | (##targetNamespace | ##local))
   *   processContents = lax | skip | strict>
   *   Content: (annotation?)
   * </any>
   */
  private traverseAny(child: Element): number {
    // General Attribute Checking
    const scope = ELE_CONTEXT_LOCAL;
    this.generalCheck(child, scope);

    const annotation = this.checkContent(child, getFirstChildElement_O(child), true);
    if (annotation !== null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("<any> elements can contain at most one <annotation> element in their children");
    }

    let anyIndex = -1;
    const namespace = javaTrim(getAttribute(child, SchemaSymbols.ATT_NAMESPACE));
    const processContents = javaTrim(getAttribute(child, "processContents"));

    let processContentsAny = XMLContentSpec.CONTENTSPECNODE_ANY;
    let processContentsAnyOther = XMLContentSpec.CONTENTSPECNODE_ANY_OTHER;
    let processContentsAnyLocal = XMLContentSpec.CONTENTSPECNODE_ANY_NS;

    if (processContents.length > 0 && processContents !== "strict") {
      if (processContents === "lax") {
        processContentsAny = XMLContentSpec.CONTENTSPECNODE_ANY_LAX;
        processContentsAnyOther = XMLContentSpec.CONTENTSPECNODE_ANY_OTHER_LAX;
        processContentsAnyLocal = XMLContentSpec.CONTENTSPECNODE_ANY_NS_LAX;
      } else if (processContents === "skip") {
        processContentsAny = XMLContentSpec.CONTENTSPECNODE_ANY_SKIP;
        processContentsAnyOther = XMLContentSpec.CONTENTSPECNODE_ANY_OTHER_SKIP;
        processContentsAnyLocal = XMLContentSpec.CONTENTSPECNODE_ANY_NS_SKIP;
      }
    }

    if (namespace.length === 0 || namespace === "##any") {
      anyIndex = this.fSchemaGrammar.addContentSpecNode(processContentsAny, -1, EMPTY_STRING, false);
    } else if (namespace === "##other") {
      const uri = this.fTargetNSURIString;
      const uriIndex = this.fStringPool.addSymbol(uri);
      anyIndex = this.fSchemaGrammar.addContentSpecNode(processContentsAnyOther, -1, uriIndex, false);
    } else if (namespace.length > 0) {
      let uriIndex: number, leafIndex: number, choiceIndex: number;

      const tokenizer = stringTokens(namespace, DEFAULT_DELIMS);
      let next = 0;
      let token = tokenizer[next++]!;
      if (token === SchemaSymbols.ATTVAL_TWOPOUNDLOCAL) {
        uriIndex = EMPTY_STRING;
      } else {
        if (token === "##targetNamespace") {
          token = this.fTargetNSURIString;
        }
        uriIndex = this.fStringPool.addSymbol(token);
      }
      choiceIndex = this.fSchemaGrammar.addContentSpecNode(processContentsAnyLocal, -1, uriIndex, false);

      // store a list of seen uri, so that if there are duplicate
      // namespaces, we only add one of them to the content model
      let uriList = new Array<number>(8).fill(0);
      uriList[0] = uriIndex;
      let uriCount = 1;

      while (next < tokenizer.length) {
        token = tokenizer[next++]!;
        if (token === SchemaSymbols.ATTVAL_TWOPOUNDLOCAL) {
          uriIndex = EMPTY_STRING;
        } else {
          if (token === "##targetNamespace") {
            token = this.fTargetNSURIString;
          }
          uriIndex = this.fStringPool.addSymbol(token);
        }
        // check whether we have seen this namespace, if so, skip
        // (the Java loop's "continue" continues the for loop itself, so nothing is skipped; kept)
        for (let i = 0; i < uriCount; i++) {
          if (uriList[i] === uriIndex) {
            continue;
          }
        }
        // add this namespace to the list
        if (uriList.length === uriCount) {
          const newList = new Array<number>(uriCount * 2).fill(0);
          for (let k = 0; k < uriCount; k++) newList[k] = uriList[k]!;
          uriList = newList;
        }
        uriList[uriCount++] = uriIndex;

        leafIndex = this.fSchemaGrammar.addContentSpecNode(processContentsAnyLocal, -1, uriIndex, false);
        choiceIndex = this.fSchemaGrammar.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_CHOICE, choiceIndex, leafIndex, false);
      }
      anyIndex = choiceIndex;
    } else {
      // REVISIT: Localize
      this.reportGenericSchemaError("Empty namespace attribute for any element");
    }

    return anyIndex;
  }

  getDatatypeValidator(uri: string, localpart: string): DatatypeValidator | null {
    let dv: DatatypeValidator | null = null;

    if (uri === SchemaSymbols.URI_SCHEMAFORSCHEMA) {
      dv = this.fDatatypeRegistry.getDatatypeValidator(localpart);
    } else {
      dv = this.fDatatypeRegistry.getDatatypeValidator(uri + "," + localpart);
    }

    return dv;
  }

  /*
   * <anyAttribute
   *   id = ID
   *   namespace = ##any | ##other | ##local | list of {uri, ##targetNamespace}>
   *   Content: (annotation?)
   * </anyAttribute>
   */
  private traverseAnyAttribute(anyAttributeDecl: Element): XMLAttributeDecl {
    // General Attribute Checking
    const scope = ELE_CONTEXT_LOCAL;
    this.generalCheck(anyAttributeDecl, scope);

    const annotation = this.checkContent(anyAttributeDecl, getFirstChildElement_O(anyAttributeDecl), true);
    if (annotation !== null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("<anyAttribute> elements can contain at most one <annotation> element in their children");
    }
    const anyAttDecl = new XMLAttributeDecl();
    const processContents = javaTrim(getAttribute(anyAttributeDecl, SchemaSymbols.ATT_PROCESSCONTENTS));
    const namespace = javaTrim(getAttribute(anyAttributeDecl, SchemaSymbols.ATT_NAMESPACE));
    // simplify!  NG
    const curTargetUri = this.fTargetNSURIString;

    if (namespace.length === 0 || namespace === SchemaSymbols.ATTVAL_TWOPOUNDANY) {
      anyAttDecl.type = XMLAttributeDecl.TYPE_ANY_ANY;
    } else if (namespace === SchemaSymbols.ATTVAL_TWOPOUNDOTHER) {
      anyAttDecl.type = XMLAttributeDecl.TYPE_ANY_OTHER;
      anyAttDecl.name.uri = this.fStringPool.addSymbol(curTargetUri);
    } else if (namespace.length > 0) {
      anyAttDecl.type = XMLAttributeDecl.TYPE_ANY_LIST;
      // new StringTokenizer(namespace); fStringPool.startStringList() ...
      throw new XercesNotModeled("TraverseSchema.traverseAnyAttribute: a namespace list (StringPool.startStringList)");
    } else {
      // REVISIT: Localize
      this.reportGenericSchemaError("Empty namespace attribute for anyattribute declaration");
    }

    // default processContents is "strict";
    if (processContents === SchemaSymbols.ATTVAL_SKIP) {
      anyAttDecl.defaultType |= XMLAttributeDecl.PROCESSCONTENTS_SKIP;
    } else if (processContents === SchemaSymbols.ATTVAL_LAX) {
      anyAttDecl.defaultType |= XMLAttributeDecl.PROCESSCONTENTS_LAX;
    } else {
      anyAttDecl.defaultType |= XMLAttributeDecl.PROCESSCONTENTS_STRICT;
    }

    return anyAttDecl;
  }

  /**
   * Traverse ComplexType Declaration - Rec Implementation.
   *
   * @return the symbol index of the qualified type name
   */
  private traverseComplexTypeDecl_O(complexTypeDecl: Element): number {
    return this.traverseComplexTypeDecl_OZ(complexTypeDecl, false);
  }

  /**
   * Traverse ComplexType Declaration - Rec Implementation.
   *
   * <complexType
   *   abstract = boolean
   *   block = #all or (possibly empty) subset of {extension, restriction}
   *   final = #all or (possibly empty) subset of {extension, restriction}
   *   id = ID
   *   mixed = boolean : false
   *   name = NCName>
   *   Content: (annotation? , (simpleContent | complexContent |
   *            ( (group | all | choice | sequence)? ,
   *            ( (attribute | attributeGroup)* , anyAttribute?))))
   * </complexType>
   */
  private traverseComplexTypeDecl_OZ(complexTypeDecl: Element, forwardRef: boolean): number {
    // General Attribute Checking
    const scope = this.isTopLevel(complexTypeDecl) ? ELE_CONTEXT_GLOBAL : ELE_CONTEXT_LOCAL;
    this.generalCheck(complexTypeDecl, scope);

    // ------------------------------------------------------------------
    // Get the attributes of the type
    // ------------------------------------------------------------------
    const isAbstract = getAttribute(complexTypeDecl, SchemaSymbols.ATT_ABSTRACT);
    let blockSet: string | null = null;
    const blockAttr = getAttributeNode(complexTypeDecl, SchemaSymbols.ATT_BLOCK);
    if (blockAttr !== null) {
      blockSet = attrGetValue(blockAttr);
    }
    let finalSet: string | null = null;
    const finalAttr = getAttributeNode(complexTypeDecl, SchemaSymbols.ATT_FINAL);
    if (finalAttr !== null) {
      finalSet = attrGetValue(finalAttr);
    }
    getAttribute(complexTypeDecl, SchemaSymbols.ATTVAL_ID); // typeId (unused)
    let typeName = getAttribute(complexTypeDecl, SchemaSymbols.ATT_NAME);
    const mixed = getAttribute(complexTypeDecl, SchemaSymbols.ATT_MIXED);
    const isMixed = mixed === SchemaSymbols.ATTVAL_TRUE || mixed === SchemaSymbols.ATTVAL_TRUE_1;

    let savedGroupNameStack: string[] | null = null;

    // ------------------------------------------------------------------
    // Generate a type name, if one wasn't specified
    // ------------------------------------------------------------------
    if (typeName.length === 0) { // gensym a unique name
      typeName = this.genAnonTypeName(complexTypeDecl);
    }

    let typeNameIndex = this.fStringPool.addSymbol(typeName);

    // ------------------------------------------------------------------
    // Check if the type has already been registered
    // ------------------------------------------------------------------
    if (this.isTopLevel(complexTypeDecl)) {
      const fullName = this.fTargetNSURIString + "," + typeName;
      const temp = this.fComplexTypeRegistry.get(fullName);
      if (temp !== null) {
        // check for duplicate declarations
        if (!forwardRef) {
          if (temp.declSeen()) {
            this.reportGenericSchemaError("sch-props-correct: Duplicate declaration for complexType " + typeName);
          } else {
            temp.setDeclSeen();
          }
        }
        return this.fStringPool.addSymbol(fullName);
      } else {
        // check if the type is the name of a simple type
        if (this.getDatatypeValidator(this.fTargetNSURIString, typeName) !== null) {
          this.reportGenericSchemaError("sch-props-correct: Duplicate type declaration - type is " + typeName);
        }
      }
    }

    this.fCurrentTypeNameStack.push(typeName);

    const scopeDefined = this.fScopeCount++;
    const previousScope = this.fCurrentScope;
    this.fCurrentScope = scopeDefined;

    // Squirrel away the groupNameStack.
    // If we are in the middle of processing a group, and we hit the group again
    // because of a complexType for an element, it's not an error.
    if (this.fCurrentGroupNameStack.length !== 0) {
      savedGroupNameStack = this.fCurrentGroupNameStack;
      this.fCurrentGroupNameStack = [];
    }

    let child: Element | null = null;
    const typeInfo = new ComplexTypeInfo();
    typeInfo.scopeDefined = scopeDefined;

    try {
      // ------------------------------------------------------------------
      // First, handle any ANNOTATION declaration and get next child
      // ------------------------------------------------------------------
      child = this.checkContent(complexTypeDecl, getFirstChildElement_O(complexTypeDecl), true);

      // ------------------------------------------------------------------
      // Process the content of the complex type declaration
      // ------------------------------------------------------------------
      if (child === null) {
        //
        // EMPTY complexType with complexContent
        //
        this.processComplexContent(typeNameIndex, child, typeInfo, null, isMixed);
      } else {
        const childName = getLocalName(child);
        if (childName === SchemaSymbols.ELT_SIMPLECONTENT) {
          //
          // SIMPLE CONTENT element
          //
          this.traverseSimpleContentDecl(typeNameIndex, child, typeInfo);
          if (getNextSiblingElement_O(child) !== null) {
            throwJava("ComplexTypeRecoverableError", "Invalid child following the simpleContent child in the complexType");
          }
        } else if (childName === SchemaSymbols.ELT_COMPLEXCONTENT) {
          //
          // COMPLEX CONTENT element
          //
          this.traverseComplexContentDecl(typeNameIndex, child, typeInfo, isMixed);
          if (getNextSiblingElement_O(child) !== null) {
            throwJava("ComplexTypeRecoverableError", "Invalid child following the complexContent child in the complexType");
          }
        } else {
          //
          // We must have ....
          // GROUP, ALL, SEQUENCE or CHOICE, followed by optional attributes
          // Note that it's possible that only attributes are specified.
          //
          this.processComplexContent(typeNameIndex, child, typeInfo, null, isMixed);
        }
      }

      typeInfo.blockSet = this.parseBlockSet(blockSet);
      // make sure block's value was absent, #all or in {extension, restriction}
      if (blockSet !== null && blockSet.length !== 0 &&
        (blockSet !== SchemaSymbols.ATTVAL_POUNDALL &&
          ((typeInfo.blockSet & SchemaSymbols.RESTRICTION) === 0 &&
            (typeInfo.blockSet & SchemaSymbols.EXTENSION) === 0))) {
        throwJava("ComplexTypeRecoverableError", "The values of the 'block' attribute of a complexType must be either #all or a list of 'restriction' and 'extension'; " + blockSet + " was found");
      }

      typeInfo.finalSet = this.parseFinalSet(finalSet);
      // make sure final's value was absent, #all or in {extension, restriction}
      if (finalSet !== null && finalSet.length !== 0 &&
        (finalSet !== SchemaSymbols.ATTVAL_POUNDALL &&
          ((typeInfo.finalSet & SchemaSymbols.RESTRICTION) === 0 &&
            (typeInfo.finalSet & SchemaSymbols.EXTENSION) === 0))) {
        throwJava("ComplexTypeRecoverableError", "The values of the 'final' attribute of a complexType must be either #all or a list of 'restriction' and 'extension'; " + finalSet + " was found");
      }
    } catch (e) {
      if (!isJava(e, "ComplexTypeRecoverableError")) throw e;
      const message = e.javaMessage;
      this.handleComplexTypeError(message, typeNameIndex, typeInfo);
    }

    // ------------------------------------------------------------------
    // Finish the setup of the typeInfo and register the type
    // ------------------------------------------------------------------
    if (isAbstract === SchemaSymbols.ATTVAL_TRUE || isAbstract === SchemaSymbols.ATTVAL_TRUE_1) {
      // typeInfo.setIsAbstractType()
      throw new XercesNotModeled("TraverseSchema.traverseComplexTypeDecl: ComplexTypeInfo.setIsAbstractType (abstract complexType)");
    }
    if (!forwardRef) {
      typeInfo.setDeclSeen();
    }
    typeName = this.fTargetNSURIString + "," + typeName;
    typeInfo.typeName = typeName;

    this.fComplexTypeRegistry.put(typeName, typeInfo);

    // ------------------------------------------------------------------
    // Before exiting, restore the scope, mainly for nested anonymous types
    // ------------------------------------------------------------------
    this.fCurrentScope = previousScope;
    if (savedGroupNameStack !== null) {
      this.fCurrentGroupNameStack = savedGroupNameStack;
    }
    if (this.fCurrentTypeNameStack.length === 0) throwJava("EmptyStackException");
    this.fCurrentTypeNameStack.pop();
    this.checkRecursingComplexType();

    //set template element's typeInfo
    this.fSchemaGrammar.setElementComplexTypeInfo(typeInfo.templateElementIndex, typeInfo);

    typeNameIndex = this.fStringPool.addSymbol(typeName);
    return typeNameIndex;
  } // end traverseComplexTypeDecl

  /**
   * Traverse Simple Content Declaration
   *
   *   <simpleContent
   *     id = ID
   *     {any attributes with non-schema namespace...}>
   *
   *     Content: (annotation? , (restriction | extension))
   *   </simpleContent>
   */
  private traverseSimpleContentDecl(typeNameIndex: number, simpleContentDecl: Element, typeInfo: ComplexTypeInfoT): void {
    // General Attribute Checking
    let scope = ELE_CONTEXT_LOCAL;
    this.generalCheck(simpleContentDecl, scope);

    const typeName = this.fStringPool.toString(typeNameIndex);

    // -----------------------------------------------------------------------
    // Get attributes.
    // -----------------------------------------------------------------------
    getAttribute(simpleContentDecl, SchemaSymbols.ATTVAL_ID); // simpleContentTypeId (unused)

    // -----------------------------------------------------------------------
    // Set the content type to be simple, and initialize content spec handle
    // -----------------------------------------------------------------------
    typeInfo.contentType = XMLElementDecl.TYPE_SIMPLE;
    typeInfo.contentSpecHandle = -1;

    const simpleContent = this.checkContent(simpleContentDecl, getFirstChildElement_O(simpleContentDecl), false);

    // If there are no children, return
    if (simpleContent === null) {
      throwJava("ComplexTypeRecoverableError");
    }

    // General Attribute Checking
    this.generalCheck(simpleContent, scope);

    // -----------------------------------------------------------------------
    // The content should be either "restriction" or "extension"
    // -----------------------------------------------------------------------
    const simpleContentName = getLocalName(simpleContent);
    if (simpleContentName === SchemaSymbols.ELT_RESTRICTION) {
      typeInfo.derivedBy = SchemaSymbols.RESTRICTION;
    } else if (simpleContentName === SchemaSymbols.ELT_EXTENSION) {
      typeInfo.derivedBy = SchemaSymbols.EXTENSION;
    } else {
      throwJava("ComplexTypeRecoverableError", "The content of the simpleContent element is invalid.  The " +
        "content must be RESTRICTION or EXTENSION");
    }

    // -----------------------------------------------------------------------
    // Get the attributes of the restriction/extension element
    // -----------------------------------------------------------------------
    const base = getAttribute(simpleContent, SchemaSymbols.ATT_BASE);
    getAttribute(simpleContent, SchemaSymbols.ATTVAL_ID); // typeId (unused)

    // -----------------------------------------------------------------------
    // Skip over any annotations in the restriction or extension elements
    // -----------------------------------------------------------------------
    let content = this.checkContent(simpleContent, getFirstChildElement_O(simpleContent), true);

    // -----------------------------------------------------------------------
    // Handle the base type name
    // -----------------------------------------------------------------------
    if (base.length === 0) {
      throwJava("ComplexTypeRecoverableError", "The BASE attribute must be specified for the " +
        "RESTRICTION or EXTENSION element");
    }

    const baseQName = this.parseBase(base);

    // check if we're extending a simpleType which has a "final" setting which precludes this
    const finalValue = this.fSimpleTypeFinalRegistry.get(this.fStringPool.toString(baseQName.uri) + "," + this.fStringPool.toString(baseQName.localpart));
    if (finalValue !== null && finalValue === typeInfo.derivedBy) {
      throwJava("ComplexTypeRecoverableError", "The simpleType " + base + " that " + typeName + " uses has a value of \"final\" which does not permit extension");
    }

    // -----------------------------------------------------------------------
    // Check that the base's final set does not include EXTENSION
    // -----------------------------------------------------------------------
    const baseTypeURI = this.fStringPool.toString(baseQName.uri);
    const baseLocalName = this.fStringPool.toString(baseQName.localpart);

    if (baseTypeURI === SchemaSymbols.URI_SCHEMAFORSCHEMA && baseLocalName === "anyType") {
      throwJava("ComplexTypeRecoverableError", "The type '" + base + "' specified as the " +
        "base in the simpleContent element must be a complex type with simple content");
    }

    this.processBaseTypeInfo(baseQName, typeInfo);

    // check that the base isn't a complex type with complex content
    if (typeInfo.baseComplexTypeInfo !== null) {
      if (typeInfo.baseComplexTypeInfo.contentType !== XMLElementDecl.TYPE_SIMPLE) {
        throwJava("ComplexTypeRecoverableError", "The type '" + base + "' specified as the " +
          "base in the simpleContent element must not have complexContent");
      }
    }

    // -----------------------------------------------------------------------
    // Process the content of the derivation
    // -----------------------------------------------------------------------
    let attrNode: Element | null = null;
    //
    // RESTRICTION
    //
    if (typeInfo.derivedBy === SchemaSymbols.RESTRICTION) {
      //
      //Schema Spec : Complex Type Definition Properties Correct : 2
      //
      if (typeInfo.baseDataTypeValidator !== null) {
        throwJava("ComplexTypeRecoverableError", "ct-props-correct.2: The type '" + base + "' is a simple type.  It cannot be used in a " +
          "derivation by RESTRICTION for a complexType");
      } else {
        typeInfo.baseDataTypeValidator = (typeInfo.baseComplexTypeInfo ?? npe("traverseSimpleContentDecl: baseComplexTypeInfo")).datatypeValidator;
      }

      //
      // Check that the base's final set does not include RESTRICTION
      //
      if ((typeInfo.baseComplexTypeInfo!.finalSet & SchemaSymbols.RESTRICTION) !== 0) {
        throwJava("ComplexTypeRecoverableError", "Derivation by restriction is forbidden by either the base type " + base + " or the schema");
      }

      // -----------------------------------------------------------------------
      // There may be a simple type definition in the restriction element
      // The data type validator will be based on it, if specified
      // -----------------------------------------------------------------------
      if (content !== null && getLocalName(content) === SchemaSymbols.ELT_SIMPLETYPE) {
        const simpleTypeNameIndex = this.traverseSimpleTypeDecl(content);
        if (simpleTypeNameIndex !== -1) {
          const dv = this.fDatatypeRegistry.getDatatypeValidator(this.fStringPool.toString(simpleTypeNameIndex));

          //check that this datatype validator is validly derived from the base
          //according to derivation-ok-restriction 5.1.1
          if (!this.checkSimpleTypeDerivationOK(dv, typeInfo.baseDataTypeValidator)) {
            throwJava("ComplexTypeRecoverableError", "derivation-ok-restriction.5.1.1:  The content type is not a valid restriction of the content type of the base");
          }
          typeInfo.baseDataTypeValidator = dv;
          content = getNextSiblingElement_O(content);
        } else {
          throwJava("ComplexTypeRecoverableError");
        }
      }

      //
      // Build up facet information
      //
      let numEnumerationLiterals = 0;
      let numFacets = 0;
      const facetData = new JavaHashtable<string, unknown>();
      const enumData: string[] = [];
      let child: Element | null;

      // General Attribute Checking
      scope = ELE_CONTEXT_LOCAL;

      //REVISIT: there is a better way to do this,
      for (child = content;
        child !== null && (getLocalName(child) === SchemaSymbols.ELT_MINEXCLUSIVE ||
          getLocalName(child) === SchemaSymbols.ELT_MININCLUSIVE ||
          getLocalName(child) === SchemaSymbols.ELT_MAXEXCLUSIVE ||
          getLocalName(child) === SchemaSymbols.ELT_MAXINCLUSIVE ||
          getLocalName(child) === SchemaSymbols.ELT_TOTALDIGITS ||
          getLocalName(child) === SchemaSymbols.ELT_FRACTIONDIGITS ||
          getLocalName(child) === SchemaSymbols.ELT_LENGTH ||
          getLocalName(child) === SchemaSymbols.ELT_MINLENGTH ||
          getLocalName(child) === SchemaSymbols.ELT_MAXLENGTH ||
          getLocalName(child) === SchemaSymbols.ELT_ENUMERATION ||
          getLocalName(child) === SchemaSymbols.ELT_PATTERN ||
          getLocalName(child) === SchemaSymbols.ELT_WHITESPACE ||
          getLocalName(child) === SchemaSymbols.ELT_ANNOTATION);
        child = getNextSiblingElement_O(child)) {
        if (getNodeType(child) === ELEMENT_NODE) {
          const facetElt = child;
          // General Attribute Checking
          this.generalCheck(facetElt, scope);
          numFacets++;
          if (getLocalName(facetElt) === SchemaSymbols.ELT_ENUMERATION) {
            numEnumerationLiterals++;
            enumData.push(getAttribute(facetElt, SchemaSymbols.ATT_VALUE));
            //Enumerations can have annotations ? ( 0 | 1 )
            const enumContent = getFirstChildElement_O(facetElt);
            if (enumContent !== null && getLocalName(enumContent) === SchemaSymbols.ELT_ANNOTATION) {
              this.traverseAnnotationDecl(child);
            }
            // TO DO: if Jeff check in new changes to TraverseSimpleType, copy them over
          } else {
            facetData.put(getLocalName(facetElt), getAttribute(facetElt, SchemaSymbols.ATT_VALUE));
          }
        }
      } // end of for loop thru facets

      if (numEnumerationLiterals > 0) {
        facetData.put(SchemaSymbols.ELT_ENUMERATION, enumData);
      }

      //
      // If there were facets, create a new data type validator, otherwise
      // the data type validator is from the base
      //
      if (numFacets > 0) {
        try {
          typeInfo.datatypeValidator = this.fDatatypeRegistry.createDatatypeValidator_SOOZ(typeName, typeInfo.baseDataTypeValidator, facetData, false);
        } catch (e) {
          if (!isJava(e, "Exception")) throw e;
          throwJava("ComplexTypeRecoverableError", e.javaMessage);
        }
      } else {
        typeInfo.datatypeValidator = typeInfo.baseDataTypeValidator;
      }

      if (child !== null) {
        //
        // Check that we have attributes
        //
        if (!this.isAttrOrAttrGroup(child)) {
          throwJava("ComplexTypeRecoverableError", "Invalid child in the RESTRICTION element of simpleContent");
        } else {
          attrNode = child;
        }
      }
    } // end RESTRICTION

    //
    // EXTENSION
    //
    else {
      if (typeInfo.baseComplexTypeInfo !== null) {
        typeInfo.baseDataTypeValidator = typeInfo.baseComplexTypeInfo.datatypeValidator;
        //
        // Check that the base's final set does not include EXTENSION
        //
        if ((typeInfo.baseComplexTypeInfo.finalSet & SchemaSymbols.EXTENSION) !== 0) {
          throwJava("ComplexTypeRecoverableError", "Derivation by extension is forbidden by either the base type " + base + " or the schema");
        }
      }

      typeInfo.datatypeValidator = typeInfo.baseDataTypeValidator;

      //
      // Look for attributes
      //
      if (content !== null) {
        //
        // Check that we have attributes
        //
        if (!this.isAttrOrAttrGroup(content)) {
          throwJava("ComplexTypeRecoverableError", "Only annotations and attributes are allowed in the " +
            "content of an EXTENSION element for a complexType with simpleContent");
        } else {
          attrNode = content;
        }
      }
    }

    // -----------------------------------------------------------------------
    // add a template element to the grammar element decl pool for the type
    // -----------------------------------------------------------------------
    const templateElementNameIndex = this.fStringPool.addSymbol("$" + typeName);

    typeInfo.templateElementIndex = this.fSchemaGrammar.addElementDecl(
      new QName(-1, templateElementNameIndex, typeNameIndex, this.fTargetNSURI),
      this.fTargetNSURI === EMPTY_STRING ? EMPTY_STRING : this.fCurrentScope, typeInfo.scopeDefined,
      typeInfo.contentType,
      typeInfo.contentSpecHandle, -1, typeInfo.datatypeValidator);
    typeInfo.attlistHead = this.fSchemaGrammar.getFirstAttributeDeclIndex(typeInfo.templateElementIndex);

    // -----------------------------------------------------------------------
    // Process attributes
    // -----------------------------------------------------------------------
    this.processAttributes(attrNode, baseQName, typeInfo);

    if (getNextSiblingElement_O(simpleContent) !== null) {
      throwJava("ComplexTypeRecoverableError", "Invalid child following the RESTRICTION or EXTENSION element in the " +
        "complex type definition");
    }
  } // end traverseSimpleContentDecl

  private parseBase(base: string): QName {
    let prefix = "";
    let localpart = base;
    const colonptr = base.indexOf(":");
    if (colonptr > 0) {
      prefix = base.substring(0, colonptr);
      localpart = base.substring(colonptr + 1);
    }

    const nameIndex = this.fStringPool.addSymbol(base);
    const prefixIndex = this.fStringPool.addSymbol(prefix);
    const localpartIndex = this.fStringPool.addSymbol(localpart);
    const URIindex = this.fStringPool.addSymbol(this.resolvePrefixToURI(prefix));
    return new QName(prefixIndex, localpartIndex, nameIndex, URIindex);
  }

  private baseFromAnotherSchema(baseName: QName): boolean {
    const typeURI = this.fStringPool.toString(baseName.uri) ?? npe("TraverseSchema.baseFromAnotherSchema: typeURI");
    if (typeURI !== this.fTargetNSURIString && typeURI !== SchemaSymbols.URI_SCHEMAFORSCHEMA && typeURI.length !== 0) {
      //REVISIT, !!!! a hack: for schema that has no target namespace, e.g. personal-schema.xml
      return true;
    } else {
      return false;
    }
  }

  private processBaseTypeInfo(baseName: QName, typeInfo: ComplexTypeInfoT): void {
    let baseComplexTypeInfo: ComplexTypeInfoT | null = null;
    let baseDTValidator: DatatypeValidator | null = null;
    const typeURI = this.fStringPool.toString(baseName.uri) ?? npe("TraverseSchema.processBaseTypeInfo: typeURI");
    const localpart = this.fStringPool.toString(baseName.localpart) ?? npe("TraverseSchema.processBaseTypeInfo: localpart");
    const base = this.fStringPool.toString(baseName.rawname);

    // check if the base type is from another schema
    if (this.baseFromAnotherSchema(baseName)) {
      baseComplexTypeInfo = this.getTypeInfoFromNS(typeURI, localpart);
      if (baseComplexTypeInfo === null) {
        baseDTValidator = this.getTypeValidatorFromNS(typeURI, localpart);
      }
    }
    // type must be from same schema
    else {
      const fullBaseName = typeURI + "," + localpart;

      // assume the base is a complexType and try to locate the base type first
      baseComplexTypeInfo = this.fComplexTypeRegistry.get(fullBaseName);

      // if not found, 2 possibilities:
      //           1: ComplexType in question has not been compiled yet;
      //           2: base is SimpleTYpe;
      if (baseComplexTypeInfo === null) {
        baseDTValidator = this.getDatatypeValidator(typeURI, localpart);

        if (baseDTValidator === null) {
          let baseTypeSymbol: number;
          let baseTypeNode = this.getTopLevelComponentByName(SchemaSymbols.ELT_COMPLEXTYPE, localpart);
          if (baseTypeNode !== null) {
            // Before traversing the base, make sure we're not already
            // doing so..
            // ct-props-correct 3
            if (this.fBaseTypeNameStack.lastIndexOf(fullBaseName) !== -1) {
              throwJava("ComplexTypeRecoverableError", "ct-props-correct.3:  Recursive type definition");
            }
            this.fBaseTypeNameStack.push(fullBaseName);
            baseTypeSymbol = this.traverseComplexTypeDecl_OZ(baseTypeNode, true);
            if (this.fBaseTypeNameStack.length === 0) throwJava("EmptyStackException");
            this.fBaseTypeNameStack.pop();
            baseComplexTypeInfo = this.fComplexTypeRegistry.get(this.fStringPool.toString(baseTypeSymbol) as string);
            //REVISIT: should it be fullBaseName;
          } else {
            baseTypeNode = this.getTopLevelComponentByName(SchemaSymbols.ELT_SIMPLETYPE, localpart);
            if (baseTypeNode !== null) {
              baseTypeSymbol = this.traverseSimpleTypeDecl(baseTypeNode);
              baseDTValidator = this.getDatatypeValidator(typeURI, localpart);
              //REVISIT: should it be fullBaseName;
            }
          }
        }
      }
    } // end else (type must be from same schema)

    // If we still haven't found the base, it's an error
    if (baseComplexTypeInfo === null && baseDTValidator === null) {
      throwJava("ComplexTypeRecoverableError", "src-ct.2: Cannot find type definition for '" + base + "'");
    }

    typeInfo.baseComplexTypeInfo = baseComplexTypeInfo;
    typeInfo.baseDataTypeValidator = baseDTValidator;
  } // end processBaseTypeInfo

  /**
   * Process "complexContent": the content model (group, sequence, choice or all), the derivation from
   * the base type if any, the content type, the template element and the attributes.
   */
  private processComplexContent(typeNameIndex: number, complexContentChild: Element | null, typeInfo: ComplexTypeInfoT, baseName: QName | null, isMixed: boolean): void {
    let attrNode: Element | null = null;
    let index = -2;
    const typeName = this.fStringPool.toString(typeNameIndex);

    if (complexContentChild !== null) {
      // -------------------------------------------------------------
      // GROUP, ALL, SEQUENCE or CHOICE, followed by attributes, if specified.
      // Note that it's possible that only attributes are specified.
      // -------------------------------------------------------------
      const childName = getLocalName(complexContentChild);

      if (childName === SchemaSymbols.ELT_GROUP) {
        const grpInfo = this.traverseGroupDecl(complexContentChild);
        const groupIndex = grpInfo !== null ? grpInfo.contentSpecIndex : -2;
        index = this.handleOccurrences_IOI(groupIndex, complexContentChild,
          this.hasAllContent(groupIndex) ? GROUP_REF_WITH_ALL : NOT_ALL_CONTEXT);
        attrNode = getNextSiblingElement_O(complexContentChild);
      } else if (childName === SchemaSymbols.ELT_SEQUENCE) {
        index = this.handleOccurrences_IO(this.traverseSequence(complexContentChild), complexContentChild);
        attrNode = getNextSiblingElement_O(complexContentChild);
      } else if (childName === SchemaSymbols.ELT_CHOICE) {
        index = this.handleOccurrences_IO(this.traverseChoice(complexContentChild), complexContentChild);
        attrNode = getNextSiblingElement_O(complexContentChild);
      } else if (childName === SchemaSymbols.ELT_ALL) {
        index = this.handleOccurrences_IOI(this.traverseAll(complexContentChild), complexContentChild, PROCESSING_ALL_GP);
        attrNode = getNextSiblingElement_O(complexContentChild);
      } else if (this.isAttrOrAttrGroup(complexContentChild)) {
        // reset the contentType
        typeInfo.contentType = XMLElementDecl.TYPE_ANY;
        attrNode = complexContentChild;
      } else {
        throwJava("ComplexTypeRecoverableError", "Invalid child '" + childName + "' in the complex type");
      }
    }

    typeInfo.contentSpecHandle = index;

    // -----------------------------------------------------------------------
    // Merge in information from base, if it exists
    // -----------------------------------------------------------------------
    if (typeInfo.baseComplexTypeInfo !== null) {
      let baseContentSpecHandle = typeInfo.baseComplexTypeInfo.contentSpecHandle;

      //-------------------------------------------------------------
      // RESTRICTION
      //-------------------------------------------------------------
      if (typeInfo.derivedBy === SchemaSymbols.RESTRICTION) {
        // check to see if the baseType permits derivation by restriction
        if ((typeInfo.baseComplexTypeInfo.finalSet & SchemaSymbols.RESTRICTION) !== 0) {
          throwJava("ComplexTypeRecoverableError", "Derivation by restriction is forbidden by either the base type " + this.fStringPool.toString((baseName ?? npe("processComplexContent: baseName")).localpart) + " or the schema");
        }

        // if the content is EMPTY, check that the base is correct
        // according to derivation-ok-restriction 5.2
        if (typeInfo.contentSpecHandle === -2) {
          if (!(typeInfo.baseComplexTypeInfo.contentType === XMLElementDecl.TYPE_EMPTY ||
            this.particleEmptiable(baseContentSpecHandle))) {
            throwJava("ComplexTypeRecoverableError", "derivation-ok-restrictoin.5.2 Content type of complexType is EMPTY but base is not EMPTY or does not have a particle which is emptiable");
          }
        }

        // The hairy derivation by restriction particle constraints
        // derivation-ok-restriction 5.3
        // Moved to after we've done everything - see checkParticleDerivationOK
      }
      //-------------------------------------------------------------
      // EXTENSION
      //-------------------------------------------------------------
      else {
        // check to see if the baseType permits derivation by extension
        if ((typeInfo.baseComplexTypeInfo.finalSet & SchemaSymbols.EXTENSION) !== 0) {
          throwJava("ComplexTypeRecoverableError", "cos-ct-extends.1.1: Derivation by extension is forbidden by either the base type " + this.fStringPool.toString((baseName ?? npe("processComplexContent: baseName")).localpart) + " or the schema");
        }

        // check if the content type of the base type is the same as derived type
        if (typeInfo.baseComplexTypeInfo.contentType !== XMLElementDecl.TYPE_EMPTY) {
          if ((typeInfo.baseComplexTypeInfo.contentType === XMLElementDecl.TYPE_CHILDREN && isMixed) ||
            (typeInfo.baseComplexTypeInfo.contentType === XMLElementDecl.TYPE_MIXED_COMPLEX && !isMixed)) {
            throwJava("ComplexTypeRecoverableError", "cos-ct-extends.1.4.2.2.2.1: The content type of the base type " +
              this.fStringPool.toString((baseName ?? npe("processComplexContent: baseName")).localpart) + " and derived type " +
              typeName + " must both be mixed or element-only");
          }
        }

        // Compose the final content model by concatenating the base and the
        // current in sequence
        if (this.baseFromAnotherSchema(baseName ?? npe("processComplexContent: baseName"))) {
          const baseSchemaURI = this.fStringPool.toString(baseName!.uri) as string;
          const aGrammar = castSchemaGrammar(this.resolver().getGrammar(baseSchemaURI));
          baseContentSpecHandle = this.importContentSpec(aGrammar, baseContentSpecHandle);
        }
        if (typeInfo.contentSpecHandle === -2) {
          typeInfo.contentSpecHandle = baseContentSpecHandle;
        } else if (baseContentSpecHandle > -1) {
          if (typeInfo.contentSpecHandle > -1 &&
            (this.hasAllContent(typeInfo.contentSpecHandle) || this.hasAllContent(baseContentSpecHandle))) {
            throwJava("ComplexTypeRecoverableError", "cos-all-limited.1.2:  An \"all\" model group that is part of a complex type definition must constitute the entire {content type} of the definition.");
          }

          typeInfo.contentSpecHandle = this.fSchemaGrammar.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_SEQ,
            baseContentSpecHandle, typeInfo.contentSpecHandle, false);
        }
      }
    } else {
      typeInfo.derivedBy = SchemaSymbols.RESTRICTION;
    }

    // -------------------------------------------------------------
    // Set the content type
    // -------------------------------------------------------------
    if (isMixed) {
      // if there are no children, detect an error
      // See the definition of content type in Structures 3.4.1
      // This is commented out for now, until I get a clarification from schema
      if (typeInfo.contentSpecHandle === -2) {
        const emptyIndex = this.fSchemaGrammar.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_LEAF, -1, EMPTY_STRING, false);
        if (this.fSchemaGrammar.getDeferContentSpecExpansion()) {
          this.fSchemaGrammar.setContentSpecMinOccurs(emptyIndex, 0);
          this.fSchemaGrammar.setContentSpecMaxOccurs(emptyIndex, 1);
          typeInfo.contentSpecHandle = emptyIndex;
        } else {
          typeInfo.contentSpecHandle = this.fSchemaGrammar.expandContentModel(emptyIndex, 0, 1);
        }
        typeInfo.contentType = XMLElementDecl.TYPE_MIXED_SIMPLE;
      } else {
        typeInfo.contentType = XMLElementDecl.TYPE_MIXED_COMPLEX;
      }
    } else if (typeInfo.contentSpecHandle === -2) {
      typeInfo.contentType = XMLElementDecl.TYPE_EMPTY;
    } else {
      typeInfo.contentType = XMLElementDecl.TYPE_CHILDREN;
    }

    // -------------------------------------------------------------
    // add a template element to the grammar element decl pool.
    // -------------------------------------------------------------
    const templateElementNameIndex = this.fStringPool.addSymbol("$" + typeName);

    typeInfo.templateElementIndex = this.fSchemaGrammar.addElementDecl(
      new QName(-1, templateElementNameIndex, typeNameIndex, this.fTargetNSURI),
      this.fTargetNSURI === EMPTY_STRING ? EMPTY_STRING : this.fCurrentScope, typeInfo.scopeDefined,
      typeInfo.contentType,
      typeInfo.contentSpecHandle, -1, typeInfo.datatypeValidator);

    typeInfo.attlistHead = this.fSchemaGrammar.getFirstAttributeDeclIndex(typeInfo.templateElementIndex);

    // -------------------------------------------------------------
    // Now, check attributes and handle
    // -------------------------------------------------------------
    if (attrNode !== null) {
      if (!this.isAttrOrAttrGroup(attrNode)) {
        throwJava("ComplexTypeRecoverableError", "Invalid child " + getLocalName(attrNode) + " in the complexType or complexContent");
      } else {
        this.processAttributes(attrNode, baseName, typeInfo);
      }
    } else if (typeInfo.baseComplexTypeInfo !== null) {
      this.processAttributes(null, baseName, typeInfo);
    }
  } // end processComplexContent

  /**
   * Process attributes of a complex type: the declared attributes and attribute groups, the
   * attribute wildcard, and the attributes merged in from the base type.
   */
  private processAttributes(attrNode: Element | null, baseName: QName | null, typeInfo: ComplexTypeInfoT): void {
    let attWildcard: XMLAttributeDecl | null = null;
    const anyAttDecls: XMLAttributeDecl[] = [];

    let child: Element | null;
    for (child = attrNode; child !== null; child = getNextSiblingElement_O(child)) {
      const childName = getLocalName(child);

      if (childName === SchemaSymbols.ELT_ATTRIBUTE) {
        this.traverseAttributeDecl(child, typeInfo, false);
      } else if (childName === SchemaSymbols.ELT_ATTRIBUTEGROUP) {
        this.traverseAttributeGroupDecl(child, typeInfo, anyAttDecls);
      } else if (childName === SchemaSymbols.ELT_ANYATTRIBUTE) {
        attWildcard = this.traverseAnyAttribute(child);
      } else {
        throwJava("ComplexTypeRecoverableError", "Invalid child among the children of the complexType definition");
      }
    }

    if (attWildcard !== null) {
      let fromGroup: XMLAttributeDecl | null = null;
      const count = anyAttDecls.length;
      if (count > 0) {
        fromGroup = anyAttDecls[0]!;
        for (let i = 1; i < count; i++) {
          fromGroup = this.AWildCardIntersection(fromGroup, anyAttDecls[i]!);
        }
      }
      if (fromGroup !== null) {
        const saveProcessContents = attWildcard.defaultType;
        attWildcard = this.AWildCardIntersection(attWildcard, fromGroup);
        attWildcard.defaultType = saveProcessContents;
      }
    } else {
      //REVISIT: unclear in the Scheme Structures 4.3.3 what to do in this case
      if (anyAttDecls.length > 0) {
        attWildcard = anyAttDecls[0]!;
      }
    }

    //
    // merge in base type's attribute decls
    //
    let baseAttWildcard: XMLAttributeDecl | null = null;
    const baseTypeInfo = typeInfo.baseComplexTypeInfo;

    let aGrammar: SchemaGrammar | null = null;
    if (baseTypeInfo !== null && baseTypeInfo.attlistHead > -1) {
      let attDefIndex = baseTypeInfo.attlistHead;
      aGrammar = this.fSchemaGrammar;
      const baseTypeSchemaURI = this.baseFromAnotherSchema(baseName ?? npe("processAttributes: baseName")) ? this.fStringPool.toString(baseName!.uri) : null;
      if (baseTypeSchemaURI !== null) {
        aGrammar = castSchemaGrammar(this.resolver().getGrammar(baseTypeSchemaURI));
      }
      if (aGrammar === null) {
        //reportGenericSchemaError("In complexType "+typeName+", can NOT find the grammar "+
        //                         "with targetNamespace" + baseTypeSchemaURI+
        //                         "for the base type");
      } else {
        while (attDefIndex > -1) {
          this.fTempAttributeDecl.clear();
          aGrammar.getAttributeDecl(attDefIndex, this.fTempAttributeDecl);
          if (this.fTempAttributeDecl.type === XMLAttributeDecl.TYPE_ANY_ANY ||
            this.fTempAttributeDecl.type === XMLAttributeDecl.TYPE_ANY_LIST ||
            this.fTempAttributeDecl.type === XMLAttributeDecl.TYPE_ANY_OTHER) {
            if (attWildcard === null) {
              // an alias of the shared fTempAttributeDecl, as in Java
              baseAttWildcard = this.fTempAttributeDecl;
            }
            attDefIndex = aGrammar.getNextAttributeDeclIndex(attDefIndex);
            continue;
          }
          // if found a duplicate, if it is derived by restriction,
          // then skip the one from the base type

          const temp = this.fSchemaGrammar.getAttributeDeclIndex(typeInfo.templateElementIndex, this.fTempAttributeDecl.name);
          if (temp > -1) {
            if (typeInfo.derivedBy === SchemaSymbols.EXTENSION) {
              throwJava("ComplexTypeRecoverableError", "Attribute " + this.fStringPool.toString(this.fTempAttributeDecl.name.localpart) + " that appeared in the base should not appear in a derivation by extension");
            } else {
              // (fSchemaGrammar, not aGrammar, as in Java)
              attDefIndex = this.fSchemaGrammar.getNextAttributeDeclIndex(attDefIndex);
              continue;
            }
          }

          this.fSchemaGrammar.addAttDef(typeInfo.templateElementIndex,
            this.fTempAttributeDecl.name, this.fTempAttributeDecl.type,
            this.fTempAttributeDecl.enumeration, this.fTempAttributeDecl.defaultType,
            this.fTempAttributeDecl.defaultValue,
            this.fTempAttributeDecl.datatypeValidator,
            this.fTempAttributeDecl.list);
          attDefIndex = aGrammar.getNextAttributeDeclIndex(attDefIndex);
        }
      }
    }

    // att wildcard will inserted after all attributes were processed
    if (attWildcard !== null) {
      if (attWildcard.type !== -1) {
        this.fSchemaGrammar.addAttDef(typeInfo.templateElementIndex,
          attWildcard.name, attWildcard.type,
          attWildcard.enumeration, attWildcard.defaultType,
          attWildcard.defaultValue,
          attWildcard.datatypeValidator,
          attWildcard.list);
      } else {
        //REVISIT: unclear in Schema spec if should report error here.
        this.reportGenericSchemaError("The intensional intersection for {attribute wildcard}s must be expressible");
      }
    } else if (baseAttWildcard !== null) {
      this.fSchemaGrammar.addAttDef(typeInfo.templateElementIndex,
        baseAttWildcard.name, baseAttWildcard.type,
        baseAttWildcard.enumeration, baseAttWildcard.defaultType,
        baseAttWildcard.defaultValue,
        baseAttWildcard.datatypeValidator,
        baseAttWildcard.list);
    }

    typeInfo.attlistHead = this.fSchemaGrammar.getFirstAttributeDeclIndex(typeInfo.templateElementIndex);

    // For derivation by restriction, ensure that the resulting attribute list
    // satisfies the constraints in derivation-ok-restriction 2,3,4
    if (typeInfo.derivedBy === SchemaSymbols.RESTRICTION && (typeInfo.attlistHead > -1 && baseTypeInfo !== null)) {
      this.checkAttributesDerivationOKRestriction(typeInfo.attlistHead, this.fSchemaGrammar,
        attWildcard, baseTypeInfo.attlistHead, aGrammar, baseAttWildcard);
    }
  } // end processAttributes

  private isAttrOrAttrGroup(e: Element): boolean {
    const elementName = getLocalName(e);

    if (elementName === SchemaSymbols.ELT_ATTRIBUTE ||
      elementName === SchemaSymbols.ELT_ATTRIBUTEGROUP ||
      elementName === SchemaSymbols.ELT_ANYATTRIBUTE) {
      return true;
    } else {
      return false;
    }
  }

  private checkRecursingComplexType(): void {
    if (this.fCurrentTypeNameStack.length === 0) {
      if (this.fElementRecurseComplex.length !== 0) {
        const count = this.fElementRecurseComplex.length;

        for (let i = 0; i < count; i++) {
          const eobj = this.fElementRecurseComplex[i]!;
          const elementIndex = eobj.elementIndex;
          const typeName = eobj.typeName;

          const typeInfo = this.fComplexTypeRegistry.get(this.fTargetNSURIString + "," + typeName);
          if (typeInfo === null) {
            throwJava("Exception", "Internal Error in void checkRecursingComplexType(). ");
          } else {
            // update the element decl with info from the type
            this.fSchemaGrammar.getElementDecl(elementIndex, this.fTempElementDecl);
            this.fTempElementDecl.type = typeInfo.contentType;
            this.fTempElementDecl.contentSpecIndex = typeInfo.contentSpecHandle;
            this.fTempElementDecl.datatypeValidator = typeInfo.datatypeValidator;
            this.fSchemaGrammar.setElementDecl(elementIndex, this.fTempElementDecl);

            this.fSchemaGrammar.setFirstAttributeDeclIndex(elementIndex, typeInfo.attlistHead);
            this.fSchemaGrammar.setElementComplexTypeInfo(elementIndex, typeInfo);
            this.fSchemaGrammar.setElementDefinedScope(elementIndex, typeInfo.scopeDefined);
          }
        }
        this.fElementRecurseComplex.length = 0;
      }
    }
  }

  private handleOccurrences_IO(index: number, particle: Element): number {
    // Pass through, indicating we're not processing an <all>
    return this.handleOccurrences_IOI(index, particle, NOT_ALL_CONTEXT);
  }

  // Checks constraints for minOccurs, maxOccurs and expands content model
  // accordingly
  private handleOccurrences_IOI(index: number, particle: Element, allContextFlags: number): number {
    // if index is invalid, return
    if (index < 0) {
      return index;
    }

    let minOccurs = javaTrim(getAttribute(particle, SchemaSymbols.ATT_MINOCCURS));
    let maxOccurs = javaTrim(getAttribute(particle, SchemaSymbols.ATT_MAXOCCURS));
    const processingAllEl = (allContextFlags & PROCESSING_ALL_EL) !== 0;
    const processingAllGP = (allContextFlags & PROCESSING_ALL_GP) !== 0;
    const groupRefWithAll = (allContextFlags & GROUP_REF_WITH_ALL) !== 0;
    const isGroupChild = (allContextFlags & CHILD_OF_GROUP) !== 0;

    // Neither minOccurs nor maxOccurs may be specified
    // for the child of a model group definition.
    if (isGroupChild && (minOccurs.length !== 0 || maxOccurs.length !== 0)) {
      const group = castElement(getParentNode(particle)) ?? npe("handleOccurrences: the particle's parent");
      const args = [getAttribute(group, SchemaSymbols.ATT_NAME), getNodeName(particle)];
      this.reportSchemaError(SchemaMessageProvider.MinMaxOnGroupChild, args);
      minOccurs = maxOccurs = "1";
    }

    // If minOccurs=maxOccurs=0, no component is specified
    if (minOccurs === "0" && maxOccurs === "0") {
      return -2;
    }

    let min = 1, max = 1;

    if (minOccurs.length === 0) {
      minOccurs = "1";
    }
    if (maxOccurs.length === 0) {
      maxOccurs = "1";
    }

    // For the elements referenced in an <all>, minOccurs attribute
    // must be zero or one, and maxOccurs attribute must be one.
    // For a complex type definition that contains an <all> or a
    // reference a <group> whose model group is an all model group,
    // minOccurs and maxOccurs must be one.
    if (processingAllEl || groupRefWithAll || processingAllGP) {
      if ((processingAllGP || groupRefWithAll || minOccurs !== "0") && minOccurs !== "1") {
        let minMsg: number;

        if (processingAllEl) {
          minMsg = SchemaMessageProvider.BadMinMaxForAllElem;
        } else if (processingAllGP) {
          minMsg = SchemaMessageProvider.BadMinMaxForAllGp;
        } else {
          minMsg = SchemaMessageProvider.BadMinMaxForGroupWithAll;
        }

        this.reportSchemaError(minMsg, ["minOccurs", minOccurs]);
        minOccurs = "1";
      }

      if (maxOccurs !== "1") {
        let maxMsg: number;

        if (processingAllEl) {
          maxMsg = SchemaMessageProvider.BadMinMaxForAllElem;
        } else if (processingAllGP) {
          maxMsg = SchemaMessageProvider.BadMinMaxForAllGp;
        } else {
          maxMsg = SchemaMessageProvider.BadMinMaxForGroupWithAll;
        }

        this.reportSchemaError(maxMsg, ["maxOccurs", maxOccurs]);
        maxOccurs = "1";
      }
    }

    try {
      min = javaParseInt(minOccurs);
    } catch (e) {
      if (!isJava(e, "Exception")) throw e;
      this.reportSchemaError(SchemaMessageProvider.GenericError,
        ["illegal value for minOccurs or maxOccurs : '" + e.javaMessage + "' "]);
    }

    if (maxOccurs === "unbounded") {
      max = SchemaSymbols.OCCURRENCE_UNBOUNDED;
    } else {
      try {
        max = javaParseInt(maxOccurs);
      } catch (e) {
        if (!isJava(e, "Exception")) throw e;
        this.reportSchemaError(SchemaMessageProvider.GenericError,
          ["illegal value for minOccurs or maxOccurs : '" + e.javaMessage + "' "]);
      }

      // Check that minOccurs isn't greater than maxOccurs.
      // p-props-correct 2.1
      if (min > max) {
        this.reportGenericSchemaError("p-props-correct:2.1 Value of minOccurs '" + minOccurs + "' must not be greater than value of maxOccurs '" + maxOccurs + "'");
      }

      if (max < 1) {
        this.reportGenericSchemaError("p-props-correct:2.2 Value of maxOccurs " + maxOccurs + " is invalid.  It must be greater than or equal to 1");
      }
    }

    if (this.fSchemaGrammar.getDeferContentSpecExpansion()) {
      this.fSchemaGrammar.setContentSpecMinOccurs(index, min);
      this.fSchemaGrammar.setContentSpecMaxOccurs(index, max);
      return index;
    } else {
      return this.fSchemaGrammar.expandContentModel(index, min, max);
    }
  }

  /**
   * Traverses Schema attribute declaration.
   *
   *       <attribute
   *         default = string
   *         fixed = string
   *         form = (qualified | unqualified)
   *         id = ID
   *         name = NCName
   *         ref = QName
   *         type = QName
   *         use = (optional | prohibited | required) : optional
   *         {any attributes with non-schema namespace ...}>
   *         Content: (annotation? , simpleType?)
   *       <attribute/>
   *
   * @return 0 if the attribute schema is validated successfully, otherwise -1
   */
  private traverseAttributeDecl(attrDecl: Element, typeInfo: ComplexTypeInfoT | null, referredTo: boolean): number {
    // General Attribute Checking
    const scope = this.isTopLevel(attrDecl) ? ELE_CONTEXT_GLOBAL : ELE_CONTEXT_LOCAL;
    this.generalCheck(attrDecl, scope);

    ////// Get declared fields of the attribute
    const defaultStr = getAttribute(attrDecl, SchemaSymbols.ATT_DEFAULT);
    const fixedStr = getAttribute(attrDecl, SchemaSymbols.ATT_FIXED);
    const formStr = getAttribute(attrDecl, SchemaSymbols.ATT_FORM);//form attribute
    const attNameStr = getAttribute(attrDecl, SchemaSymbols.ATT_NAME);
    const refStr = getAttribute(attrDecl, SchemaSymbols.ATT_REF);
    const datatypeStr = getAttribute(attrDecl, SchemaSymbols.ATT_TYPE);
    const useStr = getAttribute(attrDecl, SchemaSymbols.ATT_USE);
    const simpleTypeChild = this.findAttributeSimpleType(attrDecl);

    const defaultAtt = getAttributeNode(attrDecl, SchemaSymbols.ATT_DEFAULT);
    const fixedAtt = getAttributeNode(attrDecl, SchemaSymbols.ATT_FIXED);
    const formAtt = getAttributeNode(attrDecl, SchemaSymbols.ATT_FORM);
    const attNameAtt = getAttributeNode(attrDecl, SchemaSymbols.ATT_NAME);
    const refAtt = getAttributeNode(attrDecl, SchemaSymbols.ATT_REF);
    const datatypeAtt = getAttributeNode(attrDecl, SchemaSymbols.ATT_TYPE);
    getAttributeNode(attrDecl, SchemaSymbols.ATT_USE); // useAtt (unused)

    this.checkEnumerationRequiredNotation(attNameStr, datatypeStr);

    ////// define attribute declaration Schema components
    let attName: number;        // attribute name indexed in the string pool
    let uriIndex: number;       // indexed for target namespace uri
    let attQName: QName;        // QName combining attName and uriIndex

    // attribute type
    let attType: number;
    let attIsList = false;
    let dataTypeSymbol = -1;
    let localpart: string | null = null;

    // validator
    let dv: DatatypeValidator | null;
    let dvIsDerivedFromID = false;

    // value constraints and use type
    let attValueAndUseType = 0;
    let attValueConstraint = -1;   // indexed value in a string pool

    ////// Check W3C's PR-Structure 3.2.3
    // --- Constraints on XML Representations of Attribute Declarations
    const isAttrTopLevel = this.isTopLevel(attrDecl);
    let isOptional = false;
    let isProhibited = false;
    let isRequired = false;

    let errorContext = "";
    errorContext += " -- ";
    if (typeInfo === null) {
      errorContext += "(global attribute) ";
    } else if (typeInfo.typeName === null) {
      errorContext += "(local attribute) ";
    } else {
      errorContext += "(attribute) " + typeInfo.typeName + "/";
    }
    errorContext += attNameStr + " " + refStr;

    if (useStr.length === 0 || useStr === SchemaSymbols.ATTVAL_OPTIONAL) {
      attValueAndUseType |= XMLAttributeDecl.USE_TYPE_OPTIONAL;
      isOptional = true;
    } else if (useStr === SchemaSymbols.ATTVAL_PROHIBITED) {
      attValueAndUseType |= XMLAttributeDecl.USE_TYPE_PROHIBITED;
      isProhibited = true;
    } else if (useStr === SchemaSymbols.ATTVAL_REQUIRED) {
      attValueAndUseType |= XMLAttributeDecl.USE_TYPE_REQUIRED;
      isRequired = true;
    } else {
      this.reportGenericSchemaError("An attribute cannot declare \"" +
        SchemaSymbols.ATT_USE + "\" as \"" + useStr + "\"" + errorContext);
    }
    void isProhibited;
    void isRequired;

    if (defaultAtt !== null && fixedAtt !== null) {
      this.reportGenericSchemaError("src-attribute.1: \"" + SchemaSymbols.ATT_DEFAULT +
        "\" and \"" + SchemaSymbols.ATT_FIXED +
        "\" cannot be both present" + errorContext);
    } else if (defaultAtt !== null && !isOptional) {
      this.reportGenericSchemaError("src-attribute.2: If both \"" + SchemaSymbols.ATT_DEFAULT +
        "\" and \"" + SchemaSymbols.ATT_USE + "\" " +
        "are present for an attribute declaration, \"" +
        SchemaSymbols.ATT_USE + "\" can only be \"" +
        SchemaSymbols.ATTVAL_OPTIONAL + "\", not \"" + useStr + "\"." + errorContext);
    }

    if (!isAttrTopLevel) {
      if ((refAtt === null) === (attNameAtt === null)) {
        this.reportGenericSchemaError("src-attribute.3.1: When the attribute's parent is not <schema> , one of \"" +
          SchemaSymbols.ATT_REF + "\" and \"" + SchemaSymbols.ATT_NAME +
          "\" should be declared, but not both." + errorContext);
        return -1;
      } else if (refAtt !== null && (simpleTypeChild !== null || formAtt !== null || datatypeAtt !== null)) {
        this.reportGenericSchemaError("src-attribute.3.2: When the attribute's parent is not <schema> and \"" +
          SchemaSymbols.ATT_REF + "\" is present, " +
          "all of <" + SchemaSymbols.ELT_SIMPLETYPE + ">, " +
          SchemaSymbols.ATT_FORM + " and " + SchemaSymbols.ATT_TYPE +
          " must be absent." + errorContext);
      }
    }

    if (datatypeAtt !== null && simpleTypeChild !== null) {
      this.reportGenericSchemaError("src-attribute.4: \"" + SchemaSymbols.ATT_TYPE + "\" and <" +
        SchemaSymbols.ELT_SIMPLETYPE + "> cannot both be present" + errorContext);
    }

    ////// Check W3C's PR-Structure 3.2.2
    // --- XML Representation of Attribute Declaration Schema Components

    // check case-dependent attribute declaration schema components
    if (isAttrTopLevel) {
      //// global attributes
      // set name component
      attName = this.fStringPool.addSymbol(attNameStr);
      if (this.fTargetNSURIString.length === 0) {
        uriIndex = EMPTY_STRING;
      } else {
        uriIndex = this.fTargetNSURI;
      }

      // attQName = new QName(-1,attName,attName,uriIndex);
      // Above line replaced by following 2 to work around a JIT problem.
      attQName = new QName();
      attQName.setValues(-1, attName, attName, uriIndex);
    } else if (refAtt === null) {
      //// local attributes
      // set name component
      attName = this.fStringPool.addSymbol(attNameStr);
      if ((formStr.length > 0 && formStr === SchemaSymbols.ATTVAL_QUALIFIED) ||
        (formStr.length === 0 && this.fAttributeDefaultQualified)) {
        uriIndex = this.fTargetNSURI;
      } else {
        uriIndex = EMPTY_STRING;
      }
      // attQName = new QName(-1,attName,attName,uriIndex);
      // Above line replaced by following 2 to work around a JIT problem.
      attQName = new QName();
      attQName.setValues(-1, attName, attName, uriIndex);
    } else {
      //// locally referenced global attributes
      let prefix: string;
      const colonptr = refStr.indexOf(":");
      if (colonptr > 0) {
        prefix = refStr.substring(0, colonptr);
        localpart = refStr.substring(colonptr + 1);
      } else {
        prefix = "";
        localpart = refStr;
      }

      const uriStr = this.resolvePrefixToURI(prefix);

      if (uriStr !== this.fTargetNSURIString) {
        this.addAttributeDeclFromAnotherSchema_SSOZZSI(localpart, uriStr, typeInfo, defaultAtt !== null, fixedAtt !== null, fixedStr, attValueAndUseType);
        return 0;
      }

      const referredAttribute = this.getTopLevelComponentByName(SchemaSymbols.ELT_ATTRIBUTE, localpart);
      if (referredAttribute !== null) {
        // don't need to traverse ref'd attribute if we're global; just make sure it's there...
        this.traverseAttributeDecl(referredAttribute, typeInfo, true);

        const referFixedAttr = getAttributeNode(referredAttribute, SchemaSymbols.ATT_FIXED);
        const referFixed = referFixedAttr === null ? null : attrGetValue(referFixedAttr);
        if (referFixed !== null && (defaultAtt !== null || (fixedAtt !== null && referFixed !== fixedStr))) {
          this.reportGenericSchemaError("au-props-correct.2: If the {attribute declaration} has a fixed {value constraint}, then if the attribute use itself has a {value constraint}, it must also be fixed and its value must match that of the {attribute declaration}'s {value constraint}" + errorContext);
        }

        // this nasty hack needed to ``override'' the
        // global attribute with "use" and "fixed" on the ref'ing attribute
        if (typeInfo !== null && (!isOptional || fixedStr.length > 0)) {
          const referredAttName = this.fStringPool.addSymbol(getAttribute(referredAttribute, SchemaSymbols.ATT_NAME));
          uriIndex = EMPTY_STRING;
          if (this.fTargetNSURIString.length > 0) {
            uriIndex = this.fTargetNSURI;
          }
          const referredAttQName = new QName(-1, referredAttName, referredAttName, uriIndex);

          const tempIndex = this.fSchemaGrammar.getAttributeDeclIndex(typeInfo.templateElementIndex, referredAttQName);
          const referredAttrDecl = new XMLAttributeDecl();
          this.fSchemaGrammar.getAttributeDecl(tempIndex, referredAttrDecl);

          let updated = false;

          const useDigits = XMLAttributeDecl.USE_TYPE_OPTIONAL |
            XMLAttributeDecl.USE_TYPE_PROHIBITED |
            XMLAttributeDecl.USE_TYPE_REQUIRED;

          const valueDigits = XMLAttributeDecl.VALUE_CONSTRAINT_DEFAULT |
            XMLAttributeDecl.VALUE_CONSTRAINT_FIXED;

          if (!isOptional && (referredAttrDecl.defaultType & useDigits) !== (attValueAndUseType & useDigits)) {
            if (referredAttrDecl.defaultType !== XMLAttributeDecl.USE_TYPE_PROHIBITED) {
              referredAttrDecl.defaultType |= useDigits;
              referredAttrDecl.defaultType ^= useDigits; // clear the use
              referredAttrDecl.defaultType |= attValueAndUseType & useDigits;
              updated = true;
            }
          }

          if (fixedStr.length > 0) {
            if ((referredAttrDecl.defaultType & XMLAttributeDecl.VALUE_CONSTRAINT_FIXED) === 0) {
              referredAttrDecl.defaultType |= valueDigits;
              referredAttrDecl.defaultType ^= valueDigits; // clear the value
              referredAttrDecl.defaultType |= XMLAttributeDecl.VALUE_CONSTRAINT_FIXED;
              referredAttrDecl.defaultValue = fixedStr;
              updated = true;
            }
          }

          if (updated) {
            this.fSchemaGrammar.setAttributeDecl(typeInfo.templateElementIndex, tempIndex, referredAttrDecl);
          }
        }
      } else if (this.fAttributeDeclRegistry.get(localpart) !== null) {
        this.addAttributeDeclFromAnotherSchema_SSOZZSI(localpart, uriStr, typeInfo, defaultAtt !== null, fixedAtt !== null, fixedStr, attValueAndUseType);
      } else {
        // REVISIT: Localize
        this.reportGenericSchemaError("Couldn't find top level attribute " + refStr + errorContext);
      }
      return 0;
    }

    if (uriIndex === this.fXsiURI) {
      this.reportGenericSchemaError("no-xsi: The {target namespace} of an attribute declaration must not match " + SchemaSymbols.URI_XSI + errorContext);
    }

    // validation of attribute type is same for each case of declaration
    if (simpleTypeChild !== null) {
      attType = XMLAttributeDecl.TYPE_SIMPLE;
      dataTypeSymbol = this.traverseSimpleTypeDecl(simpleTypeChild);
      localpart = this.fStringPool.toString(dataTypeSymbol);
      dv = this.fDatatypeRegistry.getDatatypeValidator(localpart);
    } else if (datatypeStr.length !== 0) {
      dataTypeSymbol = this.fStringPool.addSymbol(datatypeStr);
      let prefix: string;
      const colonptr = datatypeStr.indexOf(":");
      if (colonptr > 0) {
        prefix = datatypeStr.substring(0, colonptr);
        localpart = datatypeStr.substring(colonptr + 1);
      } else {
        prefix = "";
        localpart = datatypeStr;
      }
      const typeURI = this.resolvePrefixToURI(prefix);

      if (typeURI === SchemaSymbols.URI_SCHEMAFORSCHEMA) {
        dv = this.getDatatypeValidator(SchemaSymbols.URI_SCHEMAFORSCHEMA, localpart);

        if (localpart === "ID") {
          attType = XMLAttributeDecl.TYPE_ID;
        } else if (localpart === "IDREF") {
          attType = XMLAttributeDecl.TYPE_IDREF;
        } else if (localpart === "IDREFS") {
          attType = XMLAttributeDecl.TYPE_IDREF;
          attIsList = true;
        } else if (localpart === "ENTITY") {
          attType = XMLAttributeDecl.TYPE_ENTITY;
        } else if (localpart === "ENTITIES") {
          attType = XMLAttributeDecl.TYPE_ENTITY;
          attIsList = true;
        } else if (localpart === "NMTOKEN") {
          attType = XMLAttributeDecl.TYPE_NMTOKEN;
        } else if (localpart === "NMTOKENS") {
          attType = XMLAttributeDecl.TYPE_NMTOKEN;
          attIsList = true;
        } else if (localpart === SchemaSymbols.ELT_NOTATION) {
          attType = XMLAttributeDecl.TYPE_NOTATION;
        } else {
          attType = XMLAttributeDecl.TYPE_SIMPLE;
          if (dv === null && !referredTo) {
            // REVISIT:  localize
            this.reportGenericSchemaError("attribute " + attNameStr + " has a type (" + datatypeStr + ") which is not recognized as one of the predefined schema datatypes");
          }
        }
      } else { //isn't of the schema for schemas namespace...
        attType = XMLAttributeDecl.TYPE_SIMPLE;
        // check if the type is from the same Schema

        dv = this.getDatatypeValidator(typeURI, localpart);
        if (dv === null && typeURI === this.fTargetNSURIString) {
          const topleveltype = this.getTopLevelComponentByName(SchemaSymbols.ELT_SIMPLETYPE, localpart);
          if (topleveltype !== null) {
            this.traverseSimpleTypeDecl(topleveltype);
            dv = this.getDatatypeValidator(typeURI, localpart);
          } else if (!referredTo) {
            // REVISIT: Localize
            this.reportGenericSchemaError("simpleType not found : " + "(" + typeURI + ":" + localpart + ")" + errorContext);
          }
        }
        // (a separate statement in Java, not an else)
        if (dv === null && !referredTo) {
          // REVISIT:  localize
          this.reportGenericSchemaError("attribute " + attNameStr + " has an unrecognized type " + datatypeStr);
        }
      }
    } else {
      attType = XMLAttributeDecl.TYPE_SIMPLE;
      localpart = "string";
      dataTypeSymbol = this.fStringPool.addSymbol(localpart);
      dv = this.fDatatypeRegistry.getDatatypeValidator(localpart);
    } // if(...Type)

    // validation of data constraint is same for each case of declaration
    if (defaultStr.length > 0) {
      attValueAndUseType |= XMLAttributeDecl.VALUE_CONSTRAINT_DEFAULT;
      attValueConstraint = this.fStringPool.addString(defaultStr);
    } else if (fixedStr.length > 0) {
      attValueAndUseType |= XMLAttributeDecl.VALUE_CONSTRAINT_FIXED;
      attValueConstraint = this.fStringPool.addString(fixedStr);
    }

    ////// Check W3C's PR-Structure 3.2.6
    // --- Constraints on Attribute Declaration Schema Components
    // check default value is valid for the datatype.
    if (attType === XMLAttributeDecl.TYPE_SIMPLE && attValueConstraint !== -1) {
      try {
        if (dv !== null) {
          if (defaultStr.length > 0) {
            //REVISIT
            dv.validate(defaultStr, null);
          } else {
            dv.validate(fixedStr, null);
          }
        } else if (!referredTo) {
          this.reportSchemaError(SchemaMessageProvider.NoValidatorFor, [datatypeStr]);
        }
      } catch (e) {
        if (!isJava(e, "InvalidDatatypeValueException")) throw e;
        if (!referredTo) {
          this.reportSchemaError(SchemaMessageProvider.IncorrectDefaultType,
            [getAttribute(attrDecl, SchemaSymbols.ATT_NAME), e.javaMessage]);    //a-props-correct.2
        }
      }
    }

    // check the coexistence of ID and value constraint
    dvIsDerivedFromID = dv !== null && dv instanceof IDDatatypeValidator;
    if (dvIsDerivedFromID && attValueConstraint !== -1) {
      this.reportGenericSchemaError("a-props-correct.3: If type definition is or is derived from ID ," +
        "there must not be a value constraint" + errorContext);
    }

    if (attNameStr === "xmlns") {
      this.reportGenericSchemaError("no-xmlns: The {name} of an attribute declaration must not match 'xmlns'" + errorContext);
    }

    ////// every contraints were matched.  Now register the attribute declaration
    //put the top-levels in the attribute decl registry.
    if (isAttrTopLevel) {
      this.fTempAttributeDecl.datatypeValidator = dv;
      this.fTempAttributeDecl.name.setQName(attQName);
      this.fTempAttributeDecl.type = attType;
      this.fTempAttributeDecl.defaultType = attValueAndUseType;
      this.fTempAttributeDecl.list = attIsList;
      if (attValueConstraint !== -1) {
        this.fTempAttributeDecl.defaultValue = this.fStringPool.toString(attValueConstraint);
      } else {
        this.fTempAttributeDecl.defaultValue = null;
      }
      this.fAttributeDeclRegistry.put(attNameStr, new XMLAttributeDecl(this.fTempAttributeDecl));
    }

    // add attribute to attr decl pool in fSchemaGrammar,
    if (typeInfo !== null) {
      // check that there aren't duplicate attributes
      const temp = this.fSchemaGrammar.getAttributeDeclIndex(typeInfo.templateElementIndex, attQName);
      if (temp > -1) {
        this.reportGenericSchemaError("ct-props-correct.4:  Duplicate attribute " +
          this.fStringPool.toString(attQName.rawname) + " in type definition");
      }

      // check that there aren't multiple attributes with type derived from ID
      if (dvIsDerivedFromID) {
        if (typeInfo.containsAttrTypeID()) {
          this.reportGenericSchemaError("ct-props-correct.5: More than one attribute derived from type ID cannot appear in the same complex type definition.");
        }
        typeInfo.setContainsAttrTypeID();
      }
      this.fSchemaGrammar.addAttDef(typeInfo.templateElementIndex,
        attQName, attType,
        dataTypeSymbol, attValueAndUseType,
        this.fStringPool.toString(attValueConstraint), dv, attIsList);
    }

    return 0;
  } // end of method traverseAttribute

  private addAttributeDeclFromAnotherSchema_SSOZZSI(name: string, uriStr: string, typeInfo: ComplexTypeInfoT | null, hasDefault: boolean, hasFixed: boolean, fixedValue: string, attValueAndUseType: number): number {
    const grammar = this.resolver().getGrammar(uriStr);
    if (uriStr === null || !(grammar instanceof SchemaGrammar)) {
      // REVISIT: Localize
      this.reportGenericSchemaError("no attribute named \"" + name
        + "\" was defined in schema : " + uriStr);
      return -1;
    }
    const aGrammar = grammar;

    const attrRegistry = aGrammar.getAttributeDeclRegistry();
    if (attrRegistry === null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("no attribute named \"" + name
        + "\" was defined in schema : " + uriStr);
      return -1;
    }

    let referredAttrDecl = attrRegistry.get(name);

    if (referredAttrDecl === null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("no attribute named \"" + name
        + "\" was defined in schema : " + uriStr);
      return -1;
    }

    referredAttrDecl = new XMLAttributeDecl(referredAttrDecl);

    if (typeInfo !== null) {
      // check that there aren't duplicate attributes
      const temp = this.fSchemaGrammar.getAttributeDeclIndex(typeInfo.templateElementIndex, referredAttrDecl.name);
      if (temp > -1) {
        this.reportGenericSchemaError("ct-props-correct.4:  Duplicate attribute " +
          this.fStringPool.toString(referredAttrDecl.name.rawname) + " in type definition");
      }

      // check that there aren't multiple attributes with type derived from ID
      if (referredAttrDecl.datatypeValidator !== null && referredAttrDecl.datatypeValidator instanceof IDDatatypeValidator) {
        if (typeInfo.containsAttrTypeID()) {
          this.reportGenericSchemaError("ct-props-correct.5: More than one attribute derived from type ID cannot appear in the same complex type definition");
        }
        typeInfo.setContainsAttrTypeID();
      }

      /**
       * Copied (and modified) the following code from traverseAttributeDecl
       * because we also need to override "use" and "fixed" of the attribute
       * from another namespace. - sandyg
       */
      const isReferFixed = (referredAttrDecl.defaultType & XMLAttributeDecl.DEFAULT_TYPE_FIXED) !== 0;
      // (the ternary is inverted in Java; kept)
      const referFixed = isReferFixed ? null : referredAttrDecl.defaultValue;
      if (referFixed !== null && (hasDefault || (hasFixed && referFixed !== fixedValue))) {
        this.reportGenericSchemaError("au-props-correct.2: If the {attribute declaration} has a fixed {value constraint}, then if the attribute use itself has a {value constraint}, it must also be fixed and its value must match that of the {attribute declaration}'s {value constraint}");
      }

      // this nasty hack needed to ``override'' the
      // global attribute with "use" and "fixed" on the ref'ing attribute
      if ((attValueAndUseType & XMLAttributeDecl.USE_TYPE_OPTIONAL) === 0 || fixedValue.length > 0) {
        const useDigits = XMLAttributeDecl.USE_TYPE_OPTIONAL |
          XMLAttributeDecl.USE_TYPE_PROHIBITED |
          XMLAttributeDecl.USE_TYPE_REQUIRED;

        const valueDigits = XMLAttributeDecl.VALUE_CONSTRAINT_DEFAULT |
          XMLAttributeDecl.VALUE_CONSTRAINT_FIXED;

        if ((attValueAndUseType & XMLAttributeDecl.USE_TYPE_OPTIONAL) === 0 &&
          (referredAttrDecl.defaultType & useDigits) !== (attValueAndUseType & useDigits)) {
          if (referredAttrDecl.defaultType !== XMLAttributeDecl.USE_TYPE_PROHIBITED) {
            referredAttrDecl.defaultType |= useDigits;
            referredAttrDecl.defaultType ^= useDigits; // clear the use
            referredAttrDecl.defaultType |= attValueAndUseType & useDigits;
          }
        }

        if (fixedValue.length > 0) {
          if ((referredAttrDecl.defaultType & XMLAttributeDecl.VALUE_CONSTRAINT_FIXED) === 0) {
            referredAttrDecl.defaultType |= valueDigits;
            referredAttrDecl.defaultType ^= valueDigits; // clear the value
            referredAttrDecl.defaultType |= XMLAttributeDecl.VALUE_CONSTRAINT_FIXED;
            referredAttrDecl.defaultValue = fixedValue;
          }
        }
      }
      //***************************************

      this.fSchemaGrammar.addAttDef(typeInfo.templateElementIndex,
        referredAttrDecl.name, referredAttrDecl.type,
        -1, referredAttrDecl.defaultType,
        referredAttrDecl.defaultValue,
        referredAttrDecl.datatypeValidator,
        referredAttrDecl.list);
    }

    return 0;
  }

  /*
   * <attributeGroup
   *   id = ID
   *   name = NCName
   *   ref = QName>
   *   Content: (annotation?, (attribute|attributeGroup)*, anyAttribute?)
   * </>
   */
  private traverseAttributeGroupDecl(attrGrpDecl: Element, typeInfo: ComplexTypeInfoT | null, anyAttDecls: XMLAttributeDecl[] | null): number {
    // General Attribute Checking
    const scope = this.isTopLevel(attrGrpDecl) ? ELE_CONTEXT_GLOBAL : ELE_CONTEXT_LOCAL;
    this.generalCheck(attrGrpDecl, scope);

    // attributeGroup name
    const attGrpNameStr = getAttribute(attrGrpDecl, SchemaSymbols.ATT_NAME);
    this.fStringPool.addSymbol(attGrpNameStr);

    const ref = getAttribute(attrGrpDecl, SchemaSymbols.ATT_REF);
    let child = this.checkContent(attrGrpDecl, getFirstChildElement_O(attrGrpDecl), true);

    if (ref.length !== 0) {
      if (this.isTopLevel(attrGrpDecl)) {
        // REVISIT:  localize
        this.reportGenericSchemaError("An attributeGroup with \"ref\" present must not have <schema> or <redefine> as its parent");
      }
      if (attGrpNameStr.length !== 0) {
        // REVISIT:  localize
        this.reportGenericSchemaError("attributeGroup " + attGrpNameStr + " cannot refer to another attributeGroup, but it refers to " + ref);
      }
      if (child !== null) {
        // REVISIT:  localize
        this.reportGenericSchemaError("An attributeGroup with \"ref\" present must be empty");
      }

      let prefix = "";
      let localpart = ref;
      const colonptr = ref.indexOf(":");
      if (colonptr > 0) {
        prefix = ref.substring(0, colonptr);
        localpart = ref.substring(colonptr + 1);
      }
      const uriStr = this.resolvePrefixToURI(prefix);
      if (uriStr !== this.fTargetNSURIString) {
        this.traverseAttributeGroupDeclFromAnotherSchema(localpart, uriStr, typeInfo, anyAttDecls);

        return -1;
        // TO DO
        // REVISIT: different NS, not supported yet.
        // REVISIT: Localize
        //reportGenericSchemaError("Feature not supported: see an attribute from different NS");
      } else {
        const parent = castElement(getParentNode(attrGrpDecl));
        // Check if we are in the middle of traversing this attribute group (i.e. circular references)
        // ??? the spec only mentioned direct circular ref
        if (this.fCurrentAttrGroupNameStack.lastIndexOf(localpart) > -1) {
          const grandParent = castElement(getParentNode(parent ?? npe("traverseAttributeGroupDecl: parent"))) ?? npe("traverseAttributeGroupDecl: grandparent");
          if (getLocalName(grandParent) !== SchemaSymbols.ELT_REDEFINE) {
            this.reportGenericSchemaError("src-attribute_group.3: Circular attribute group reference is disallowed outside <redefine> -- " + ref);
          }
          return -1;
        }
      }

      if (typeInfo !== null) {
        // only do this if we're traversing because we were ref'd here; when we come
        // upon this decl by itself we're just validating.
        const referredAttrGrp = this.getTopLevelComponentByName(SchemaSymbols.ELT_ATTRIBUTEGROUP, localpart);
        if (referredAttrGrp !== null) {
          this.traverseAttributeGroupDecl(referredAttrGrp, typeInfo, anyAttDecls);
        } else {
          // REVISIT: Localize
          this.reportGenericSchemaError("Couldn't find top level attributeGroup " + ref);
        }
        return -1;
      }
    } else if (attGrpNameStr.length === 0) {
      // REVISIT:  localize
      this.reportGenericSchemaError("an attributeGroup must have a name or a ref attribute present");
    }

    this.fCurrentAttrGroupNameStack.push(attGrpNameStr);

    for (; child !== null; child = getNextSiblingElement_O(child)) {
      if (getLocalName(child) === SchemaSymbols.ELT_ATTRIBUTE) {
        this.traverseAttributeDecl(child, typeInfo, false);
      } else if (getLocalName(child) === SchemaSymbols.ELT_ATTRIBUTEGROUP) {
        // NamespacesScope currScope = (NamespacesScope)fNamespacesScope.clone(); ...
        throw new XercesNotModeled("TraverseSchema.traverseAttributeGroupDecl: a nested attributeGroup (NamespacesScope.clone)");
      } else {
        break;
      }
    }

    if (this.fCurrentAttrGroupNameStack.length === 0) throwJava("EmptyStackException");
    this.fCurrentAttrGroupNameStack.pop();

    if (child !== null) {
      if (getLocalName(child) === SchemaSymbols.ELT_ANYATTRIBUTE) {
        if (anyAttDecls !== null) {
          anyAttDecls.push(this.traverseAnyAttribute(child));
        }
        if (getNextSiblingElement_O(child) !== null) {
          // REVISIT:  localize
          this.reportGenericSchemaError("src-attribute_group.0: The content of an attributeGroup declaration must match (annotation?, ((attribute | attributeGroup)*, anyAttribute?))");
        }
        return -1;
      } else {
        // REVISIT:  localize
        this.reportGenericSchemaError("src-attribute_group.0: The content of an attributeGroup declaration must match (annotation?, ((attribute | attributeGroup)*, anyAttribute?))");
      }
    }
    return -1;
  } // end of method traverseAttributeGroup

  // This simple method takes an attribute declaration as a parameter and
  // returns null if there is no simpleType defined or the simpleType
  // declaration if one exists.  It also throws an error if more than one
  // <annotation> or <simpleType> group is present.
  private findAttributeSimpleType(attrDecl: Element): Element | null {
    const child = this.checkContent(attrDecl, getFirstChildElement_O(attrDecl), true);
    // if there is only a annotatoin, then no simpleType
    if (child === null) {
      return null;
    }
    // if the current one is not simpleType, or there are more elements,
    // report an error
    if (getLocalName(child) !== SchemaSymbols.ELT_SIMPLETYPE || getNextSiblingElement_O(child) !== null) {
      //REVISIT: localize
      this.reportGenericSchemaError("src-attribute.0: the content must match (annotation?, (simpleType?)) -- attribute declaration '" +
        getAttribute(attrDecl, SchemaSymbols.ATT_NAME) + "'");
    }
    if (getLocalName(child) === SchemaSymbols.ELT_SIMPLETYPE) {
      return child;
    }
    return null;
  } // end findAttributeSimpleType

  /**
   * Traverse element declaration:
   *  <element
   *         abstract = boolean
   *         block = #all or (possibly empty) subset of {substitutionGroup, extension, restriction}
   *         default = string
   *         substitutionGroup = QName
   *         final = #all or (possibly empty) subset of {extension, restriction}
   *         fixed = string
   *         form = qualified | unqualified
   *         id = ID
   *         maxOccurs = string
   *         minOccurs = nonNegativeInteger
   *         name = NCName
   *         nillable = boolean
   *         ref = QName
   *         type = QName>
   *   Content: (annotation? , (simpleType | complexType)? , (unique | key | keyref)*)
   *   </element>
   *
   * @return the QName of the element
   */
  private traverseElementDecl(elementDecl: Element): QName {
    // General Attribute Checking
    const scope = this.isTopLevel(elementDecl) ? ELE_CONTEXT_GLOBAL : ELE_CONTEXT_LOCAL;
    this.generalCheck(elementDecl, scope);

    let contentSpecType = -1;
    let contentSpecNodeIndex = -1;
    let typeNameIndex = -1;
    let scopeDefined = -2; //signal a error if -2 gets gets through
    //cause scope can never be -2.
    let dv: DatatypeValidator | null = null;

    const abstractStr = getAttribute(elementDecl, SchemaSymbols.ATT_ABSTRACT);
    let blockStr: string | null = getAttribute(elementDecl, SchemaSymbols.ATT_BLOCK);
    let defaultStr = getAttribute(elementDecl, SchemaSymbols.ATT_DEFAULT);
    let finalStr: string | null = getAttribute(elementDecl, SchemaSymbols.ATT_FINAL);
    const fixedStr = getAttribute(elementDecl, SchemaSymbols.ATT_FIXED);
    const formStr = getAttribute(elementDecl, SchemaSymbols.ATT_FORM);
    getAttribute(elementDecl, SchemaSymbols.ATT_MAXOCCURS); // maxOccursStr (unused)
    getAttribute(elementDecl, SchemaSymbols.ATT_MINOCCURS); // minOccursStr (unused)
    const nameStr = getAttribute(elementDecl, SchemaSymbols.ATT_NAME);
    const nillableStr = getAttribute(elementDecl, SchemaSymbols.ATT_NILLABLE);
    const refStr = getAttribute(elementDecl, SchemaSymbols.ATT_REF);
    const substitutionGroupStr = getAttribute(elementDecl, SchemaSymbols.ATT_SUBSTITUTIONGROUP);
    const typeStr = getAttribute(elementDecl, SchemaSymbols.ATT_TYPE);

    this.checkEnumerationRequiredNotation(nameStr, typeStr);

    const abstractAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_ABSTRACT);
    const blockAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_BLOCK);
    const defaultAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_DEFAULT);
    const finalAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_FINAL);
    const fixedAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_FIXED);
    const formAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_FORM);
    getAttributeNode(elementDecl, SchemaSymbols.ATT_MAXOCCURS); // maxOccursAtt (unused)
    getAttributeNode(elementDecl, SchemaSymbols.ATT_MINOCCURS); // minOccursAtt (unused)
    const nameAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_NAME);
    const nillableAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_NILLABLE);
    const refAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_REF);
    const substitutionGroupAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_SUBSTITUTIONGROUP);
    const typeAtt = getAttributeNode(elementDecl, SchemaSymbols.ATT_TYPE);

    if (defaultAtt !== null && fixedAtt !== null) {
      // REVISIT:  localize
      this.reportGenericSchemaError("src-element.1: an element cannot have both \"fixed\" and \"default\" present at the same time");
    }

    let fromAnotherSchema: string | null = null;

    if (this.isTopLevel(elementDecl)) {
      if (nameAtt === null) {
        // REVISIT:  localize
        this.reportGenericSchemaError("globally-declared element must have a name");
      } else if (refAtt !== null) {
        // REVISIT:  localize
        this.reportGenericSchemaError("globally-declared element " + nameStr + " cannot have a ref attribute");
      }

      const nameIndex = this.fStringPool.addSymbol(nameStr);
      const eltKey = this.fSchemaGrammar.getElementDeclIndex_III(this.fTargetNSURI, nameIndex, TOP_LEVEL_SCOPE);
      if (eltKey > -1) {
        return new QName(-1, nameIndex, nameIndex, this.fTargetNSURI);
      }
    }

    // parse out 'block', 'final', 'nillable', 'abstract'
    if (blockAtt === null) {
      blockStr = null;
    }
    const blockSet = this.parseBlockSet(blockStr);
    if (blockStr !== null && blockStr.length !== 0 &&
      (blockStr !== SchemaSymbols.ATTVAL_POUNDALL &&
        ((blockSet & SchemaSymbols.RESTRICTION) === 0 &&
          ((blockSet & SchemaSymbols.EXTENSION) === 0 &&
            (blockSet & SchemaSymbols.SUBSTITUTION) === 0)))) {
      this.reportGenericSchemaError("The values of the 'block' attribute of an element must be either #all or a list of 'substitution', 'restriction' and 'extension'; " + blockStr + " was found");
    }
    if (finalAtt === null) {
      finalStr = null;
    }
    const finalSet = this.parseFinalSet(finalStr);
    if (finalStr !== null && finalStr.length !== 0 &&
      (finalStr !== SchemaSymbols.ATTVAL_POUNDALL &&
        ((finalSet & SchemaSymbols.RESTRICTION) === 0 &&
          (finalSet & SchemaSymbols.EXTENSION) === 0))) {
      this.reportGenericSchemaError("The values of the 'final' attribute of an element must be either #all or a list of 'restriction' and 'extension'; " + finalStr + " was found");
    }
    const isNillable = nillableStr === SchemaSymbols.ATTVAL_TRUE || nillableStr === SchemaSymbols.ATTVAL_TRUE_1;
    const isAbstract = abstractStr === SchemaSymbols.ATTVAL_TRUE || abstractStr === SchemaSymbols.ATTVAL_TRUE_1;
    let elementMiscFlags = 0;
    if (isNillable) {
      elementMiscFlags += SchemaSymbols.NILLABLE;
    }
    if (isAbstract) {
      elementMiscFlags += SchemaSymbols.ABSTRACT;
    }
    // make the property of the element's value being fixed also appear in elementMiscFlags
    if (fixedAtt !== null) {
      elementMiscFlags += SchemaSymbols.FIXED;
    }

    //if this is a reference to a global element
    if (refAtt !== null) {
      //REVISIT top level check for ref
      if (abstractAtt !== null || blockAtt !== null || defaultAtt !== null ||
        finalAtt !== null || fixedAtt !== null || formAtt !== null ||
        nillableAtt !== null || substitutionGroupAtt !== null || typeAtt !== null) {
        this.reportSchemaError(SchemaMessageProvider.BadAttWithRef, null);   //src-element.2.2
      }
      if (nameAtt !== null) {
        // REVISIT: Localize
        this.reportGenericSchemaError("src-element.2.1: element " + nameStr + " cannot also have a ref attribute");
      }

      const child = getFirstChildElement_O(elementDecl);
      if (child !== null && getLocalName(child) === SchemaSymbols.ELT_ANNOTATION) {
        if (getNextSiblingElement_O(child) !== null) {
          this.reportSchemaError(SchemaMessageProvider.NoContentForRef, null);
        } else {
          this.traverseAnnotationDecl(child);
        }
      } else if (child !== null) {
        this.reportSchemaError(SchemaMessageProvider.NoContentForRef, null);
      }
      let prefix = "";
      let localpart = refStr;
      const colonptr = refStr.indexOf(":");
      if (colonptr > 0) {
        prefix = refStr.substring(0, colonptr);
        localpart = refStr.substring(colonptr + 1);
      }
      const localpartIndex = this.fStringPool.addSymbol(localpart);
      const uriString = this.resolvePrefixToURI(prefix);
      const eltName = new QName(this.fStringPool.addSymbol(prefix),
        localpartIndex,
        this.fStringPool.addSymbol(refStr),
        this.fStringPool.addSymbol(uriString));

      //if from another schema, just return the element QName
      if (uriString !== this.fTargetNSURIString) {
        return eltName;
      }

      const elementIndex = this.fSchemaGrammar.getElementDeclIndex_QI(eltName, TOP_LEVEL_SCOPE);
      //if not found, traverse the top level element that if referenced

      if (elementIndex === -1) {
        const targetElement = this.getTopLevelComponentByName(SchemaSymbols.ELT_ELEMENT, localpart);
        if (targetElement === null) {
          // REVISIT: Localize
          this.reportGenericSchemaError("Element " + localpart + " not found in the Schema");
          //REVISIT, for now, the QName anyway
          return eltName;
        } else {
          // Problem with recursive decls if we attempt the traversal now.
          //eltName= traverseElementDecl(targetElement);
        }
      }

      if (this.fCurrentScope !== TOP_LEVEL_SCOPE) {
        if (this.fFullConstraintChecking) {
          // Add the name to a list of top-level elements we'll need to check later
          // for consistency wrt type
          this.fTopLevelElementsRefdFromGroup.push(eltName);
          this.fTopLevelElementsRefdFromGroup.push(this.fCurrentScope);
        }
      }

      return eltName;
    } else if (nameAtt === null) {
      // REVISIT: Localize
      this.reportGenericSchemaError("src-element.2.1: a local element must have a name or a ref attribute present");
    }

    // Handle the substitutionGroup
    let substitutionGroupElementDecl: Element | null = null;
    let substitutionGroupElementDeclIndex = -1;
    let noErrorSoFar = true;

    //
    // resolving the type for this element right here
    //

    let typeInfo: ComplexTypeInfoT | null = null;

    // element has a single child element, either a datatype or a type, null if primitive
    let child = getFirstChildElement_O(elementDecl);

    if (child !== null && getLocalName(child) === SchemaSymbols.ELT_ANNOTATION) {
      this.traverseAnnotationDecl(child);
      child = getNextSiblingElement_O(child);
    }
    if (child !== null && getLocalName(child) === SchemaSymbols.ELT_ANNOTATION) {
      // REVISIT: Localize
      this.reportGenericSchemaError("element declarations can contain at most one annotation Element Information Item");
    }

    let haveAnonType = false;

    // Handle Anonymous type if there is one
    if (child !== null) {
      let childName = getLocalName(child);

      if (childName === SchemaSymbols.ELT_COMPLEXTYPE) {
        if (getAttribute(child, SchemaSymbols.ATT_NAME).length > 0) {
          noErrorSoFar = false;
          // REVISIT: Localize
          this.reportGenericSchemaError("anonymous complexType in element '" + nameStr + "' has a name attribute");
        } else {
          // Determine what the type name will be
          const anonTypeName = this.genAnonTypeName(child);
          if (this.fCurrentTypeNameStack.lastIndexOf(anonTypeName) > -1) {
            // A recursing element using an anonymous type

            let uriInd = EMPTY_STRING;
            if (formStr === SchemaSymbols.ATTVAL_QUALIFIED ||
              this.fElementDefaultQualified) {
              uriInd = this.fTargetNSURI;
            }
            const nameIndex = this.fStringPool.addSymbol(nameStr);
            const tempQName = new QName(-1, nameIndex, nameIndex, uriInd);
            const eltIndex = this.fSchemaGrammar.addElementDecl(tempQName,
              this.fCurrentScope, this.fCurrentScope, -1, -1, -1, null);
            this.fElementRecurseComplex.push(new ElementInfo(eltIndex, anonTypeName));
            return tempQName;
          } else {
            typeNameIndex = this.traverseComplexTypeDecl_O(child);
            if (typeNameIndex !== -1) {
              typeInfo = this.fComplexTypeRegistry.get(this.fStringPool.toString(typeNameIndex) as string);
            } else {
              noErrorSoFar = false;
              // REVISIT: Localize
              this.reportGenericSchemaError("traverse complexType error in element '" + nameStr + "'");
            }
          }
        }

        haveAnonType = true;
        child = getNextSiblingElement_O(child);
      } else if (childName === SchemaSymbols.ELT_SIMPLETYPE) {
        if (getAttribute(child, SchemaSymbols.ATT_NAME).length > 0) {
          noErrorSoFar = false;
          // REVISIT: Localize
          this.reportGenericSchemaError("anonymous simpleType in element '" + nameStr + "' has a name attribute");
        } else {
          typeNameIndex = this.traverseSimpleTypeDecl(child);
        }
        if (typeNameIndex !== -1) {
          dv = this.fDatatypeRegistry.getDatatypeValidator(this.fStringPool.toString(typeNameIndex));
        } else {
          noErrorSoFar = false;
          // REVISIT: Localize
          this.reportGenericSchemaError("traverse simpleType error in element '" + nameStr + "'");
        }
        contentSpecType = XMLElementDecl.TYPE_SIMPLE;
        haveAnonType = true;
        child = getNextSiblingElement_O(child);
      } else if (typeAtt === null) { // "ur-typed" leaf
        contentSpecType = XMLElementDecl.TYPE_ANY;
        //REVISIT: is this right?
        //contentSpecType = fStringPool.addSymbol("UR_TYPE");
        // set occurrence count
        contentSpecNodeIndex = -1;
      }
      // see if there's something here; it had better be key, keyref or unique.
      if (child !== null) {
        childName = getLocalName(child);
      }
      while (child !== null && (childName === SchemaSymbols.ELT_KEY ||
        childName === SchemaSymbols.ELT_KEYREF ||
        childName === SchemaSymbols.ELT_UNIQUE)) {
        child = getNextSiblingElement_O(child);
        if (child !== null) {
          childName = getLocalName(child);
        }
      }
      if (child !== null) {
        // REVISIT: Localize
        noErrorSoFar = false;
        this.reportGenericSchemaError("src-element.0: the content of an element information item must match (annotation?, (simpleType | complexType)?, (unique | key | keyref)*)");
      }
    }

    // handle type="" here
    if (haveAnonType && typeAtt !== null) {
      noErrorSoFar = false;
      // REVISIT: Localize
      this.reportGenericSchemaError("src-element.3: Element '" + nameStr +
        "' have both a type attribute and a annoymous type child");
    }
    // type specified as an attribute and no child is type decl.
    else if (typeAtt !== null) {
      let prefix = "";
      let localpart = typeStr;
      const colonptr = typeStr.indexOf(":");
      if (colonptr > 0) {
        prefix = typeStr.substring(0, colonptr);
        localpart = typeStr.substring(colonptr + 1);
      }
      const typeURI = this.resolvePrefixToURI(prefix);

      if (!(typeURI === SchemaSymbols.URI_SCHEMAFORSCHEMA &&
        localpart === "anyType")) {
        // check if the type is from the same Schema
        if (typeURI !== this.fTargetNSURIString &&
          typeURI !== SchemaSymbols.URI_SCHEMAFORSCHEMA) {
          fromAnotherSchema = typeURI;
          typeInfo = this.getTypeInfoFromNS(typeURI, localpart);
          if (typeInfo === null) {
            dv = this.getTypeValidatorFromNS(typeURI, localpart);
            if (dv === null) {
              //TO DO: report error here;
              noErrorSoFar = false;
              this.reportGenericSchemaError("Could not find type " + localpart
                + " in schema " + typeURI);
            }
          }
        } else {
          typeInfo = this.fComplexTypeRegistry.get(typeURI + "," + localpart);
          if (typeInfo === null) {
            dv = this.getDatatypeValidator(typeURI, localpart);
            // Java: "if (dv == null) if (...) {...} else {...}" -- the else binds to the inner if
            if (dv === null) {
              if (typeURI === SchemaSymbols.URI_SCHEMAFORSCHEMA &&
                this.fTargetNSURIString !== SchemaSymbols.URI_SCHEMAFORSCHEMA) {
                noErrorSoFar = false;
                // REVISIT: Localize
                this.reportGenericSchemaError("type not found : " + typeURI + ":" + localpart);
              } else {
                let topleveltype = this.getTopLevelComponentByName(SchemaSymbols.ELT_COMPLEXTYPE, localpart);
                if (topleveltype !== null) {
                  if (this.fCurrentTypeNameStack.lastIndexOf(localpart) > -1) {
                    //then we found a recursive element using complexType.
                    // REVISIT: this will be broken when recursing happens between 2 schemas
                    let uriInd = EMPTY_STRING;
                    if (formStr === SchemaSymbols.ATTVAL_QUALIFIED ||
                      this.fElementDefaultQualified) {
                      uriInd = this.fTargetNSURI;
                    }
                    const nameIndex = this.fStringPool.addSymbol(nameStr);
                    const tempQName = new QName(-1, nameIndex, nameIndex, uriInd);
                    const eltIndex = this.fSchemaGrammar.addElementDecl(tempQName,
                      this.fCurrentScope, this.fCurrentScope, -1, -1, -1, null);
                    this.fElementRecurseComplex.push(new ElementInfo(eltIndex, localpart));
                    return tempQName;
                  } else {
                    // Squirrel away the baseTypeNameStack.
                    let savedbaseNameStack: string[] | null = null;
                    if (this.fBaseTypeNameStack.length !== 0) {
                      savedbaseNameStack = this.fBaseTypeNameStack;
                      this.fBaseTypeNameStack = [];
                    }
                    typeNameIndex = this.traverseComplexTypeDecl_OZ(topleveltype, true);
                    if (savedbaseNameStack !== null) {
                      this.fBaseTypeNameStack = savedbaseNameStack;
                    }
                    typeInfo = this.fComplexTypeRegistry.get(this.fStringPool.toString(typeNameIndex) as string);
                  }
                } else {
                  topleveltype = this.getTopLevelComponentByName(SchemaSymbols.ELT_SIMPLETYPE, localpart);
                  if (topleveltype !== null) {
                    typeNameIndex = this.traverseSimpleTypeDecl(topleveltype);
                    dv = this.getDatatypeValidator(typeURI, localpart);
                  } else {
                    noErrorSoFar = false;
                    // REVISIT: Localize
                    this.reportGenericSchemaError("type not found : " + typeURI + ":" + localpart);
                  }
                }
              }
            }
          }
        }
      }
    }
    // now we need to make sure that our substitution (if any)
    // is valid, now that we have all the requisite type-related info.
    let substitutionGroupUri: string | null = null;
    let substitutionGroupLocalpart: string | null = null;
    let substitutionGroupFullName: string | null = null;
    let substitutionGroupEltTypeInfo: ComplexTypeInfoT | null = null;
    let substitutionGroupEltDV: DatatypeValidator | null = null;
    let subGrammar: SchemaGrammar = this.fSchemaGrammar;
    let ignoreSub = false;

    if (substitutionGroupStr.length > 0) {
      if (refAtt !== null) {
        // REVISIT: Localize
        this.reportGenericSchemaError("a local element cannot have a substitutionGroup");
      }
      substitutionGroupUri = this.resolvePrefixToURI(this.getPrefix(substitutionGroupStr));
      substitutionGroupLocalpart = this.getLocalPart(substitutionGroupStr);
      substitutionGroupFullName = substitutionGroupUri + "," + substitutionGroupLocalpart;

      if (substitutionGroupUri !== this.fTargetNSURIString) {
        const grammar = this.resolver().getGrammar(substitutionGroupUri);
        if (grammar !== null && grammar instanceof SchemaGrammar) {
          subGrammar = grammar;
          substitutionGroupElementDeclIndex = subGrammar.getElementDeclIndex_III(this.fStringPool.addSymbol(substitutionGroupUri),
            this.fStringPool.addSymbol(substitutionGroupLocalpart),
            TOP_LEVEL_SCOPE);
          if (substitutionGroupElementDeclIndex <= -1) {
            // REVISIT:  localize
            noErrorSoFar = false;
            this.reportGenericSchemaError("couldn't find substitutionGroup " + substitutionGroupLocalpart + " referenced by element " + nameStr
              + " in the SchemaGrammar " + substitutionGroupUri);
          } else {
            substitutionGroupEltTypeInfo = this.getElementDeclTypeInfoFromNS(substitutionGroupUri, substitutionGroupLocalpart);
            if (substitutionGroupEltTypeInfo === null) {
              substitutionGroupEltDV = this.getElementDeclTypeValidatorFromNS(substitutionGroupUri, substitutionGroupLocalpart);
            }
          }
        } else {
          // REVISIT:  locallize
          noErrorSoFar = false;
          this.reportGenericSchemaError("couldn't find a schema grammar with target namespace '" + substitutionGroupUri + "' for element '" + substitutionGroupStr + "'");
        }
      } else {
        substitutionGroupElementDecl = this.getTopLevelComponentByName(SchemaSymbols.ELT_ELEMENT, substitutionGroupLocalpart);
        if (substitutionGroupElementDecl === null) {
          substitutionGroupElementDeclIndex =
            this.fSchemaGrammar.getElementDeclIndex_III(this.fTargetNSURI, this.getLocalPartIndex(substitutionGroupStr), TOP_LEVEL_SCOPE);
          if (substitutionGroupElementDeclIndex === -1) {
            noErrorSoFar = false;
            // REVISIT: Localize
            this.reportGenericSchemaError("unable to locate substitutionGroup affiliation element "
              + substitutionGroupStr
              + " in element declaration "
              + nameStr);
          }
        } else {
          substitutionGroupElementDeclIndex =
            this.fSchemaGrammar.getElementDeclIndex_III(this.fTargetNSURI, this.getLocalPartIndex(substitutionGroupStr), TOP_LEVEL_SCOPE);

          if (substitutionGroupElementDeclIndex === -1) {
            // check for mutual recursion!
            const key = this.fTargetNSURIString + "," + getAttribute(substitutionGroupElementDecl, SchemaSymbols.ATT_NAME);
            if (this.fSubstitutionGroupRecursionRegistry.indexOf(key) !== -1) {
              ignoreSub = true;
            } else {
              this.fSubstitutionGroupRecursionRegistry.push(key);
              this.traverseElementDecl(substitutionGroupElementDecl);
              substitutionGroupElementDeclIndex =
                this.fSchemaGrammar.getElementDeclIndex_III(this.fTargetNSURI, this.getLocalPartIndex(substitutionGroupStr), TOP_LEVEL_SCOPE);
              const at = this.fSubstitutionGroupRecursionRegistry.indexOf(this.fTargetNSURIString + "," + getAttribute(substitutionGroupElementDecl, SchemaSymbols.ATT_NAME));
              if (at !== -1) this.fSubstitutionGroupRecursionRegistry.splice(at, 1);
            }
          }
        }

        if (!ignoreSub && substitutionGroupElementDeclIndex !== -1) {
          substitutionGroupEltTypeInfo = this.fSchemaGrammar.getElementComplexTypeInfo(substitutionGroupElementDeclIndex);
          if (substitutionGroupEltTypeInfo === null) {
            this.fSchemaGrammar.getElementDecl(substitutionGroupElementDeclIndex, this.fTempElementDecl);
            substitutionGroupEltDV = this.fTempElementDecl.datatypeValidator;
          }
        }
      }
      if (substitutionGroupElementDeclIndex <= -1) {
        ignoreSub = true;
      }
      if (!ignoreSub) {
        this.checkSubstitutionGroupOK(elementDecl, substitutionGroupElementDecl, noErrorSoFar, substitutionGroupElementDeclIndex, subGrammar, typeInfo, substitutionGroupEltTypeInfo, dv, substitutionGroupEltDV);
      }
    }

    // this element is ur-type, check its substitutionGroup affiliation.
    // if there is substitutionGroup affiliation and not type definition found for this element,
    // then grab substitutionGroup affiliation's type and give it to this element
    if (noErrorSoFar && typeInfo === null && dv === null) {
      typeInfo = substitutionGroupEltTypeInfo;
      dv = substitutionGroupEltDV;
    }

    let isAnyType = false;
    if (typeInfo === null && dv === null) {
      if (noErrorSoFar) {
        // Actually this Element's type definition is ur-type;
        isAnyType = true;
        contentSpecType = XMLElementDecl.TYPE_ANY;
      } else {
        noErrorSoFar = false;
        // REVISIT: Localize
        this.reportGenericSchemaError("untyped element : " + nameStr);
      }
    }

    // if element belongs to a compelx type
    if (typeInfo !== null) {
      contentSpecNodeIndex = typeInfo.contentSpecHandle;
      contentSpecType = typeInfo.contentType;
      scopeDefined = typeInfo.scopeDefined;
      dv = typeInfo.datatypeValidator;
    }

    // if element belongs to a simple type
    if (dv !== null) {
      contentSpecType = XMLElementDecl.TYPE_SIMPLE;
      if (typeInfo === null) {
        fromAnotherSchema = null; // not to switch schema in this case
      }
    }

    // Now we can handle validation etc. of default and fixed attributes,
    // since we finally have all the type information.
    if (fixedAtt !== null) defaultStr = fixedStr;
    if (defaultStr.length !== 0) {
      if (typeInfo !== null &&
        (typeInfo.contentType !== XMLElementDecl.TYPE_MIXED_SIMPLE &&
          typeInfo.contentType !== XMLElementDecl.TYPE_MIXED_COMPLEX &&
          typeInfo.contentType !== XMLElementDecl.TYPE_SIMPLE)) {
        // REVISIT: Localize
        this.reportGenericSchemaError("e-props-correct.2.1: element " + nameStr + " has a fixed or default value and must have a mixed or simple content model");
      }
      if (typeInfo !== null &&
        (typeInfo.contentType === XMLElementDecl.TYPE_MIXED_SIMPLE ||
          typeInfo.contentType === XMLElementDecl.TYPE_MIXED_COMPLEX)) {
        if (!this.particleEmptiable(typeInfo.contentSpecHandle)) {
          this.reportGenericSchemaError("e-props-correct.2.2.2: for element " + nameStr + ", the {content type} is mixed, then the {content type}'s particle must be emptiable");
        }
      }

      try {
        if (dv !== null) {
          dv.validate(defaultStr, null);
        }
      } catch (e) {
        if (!isJava(e, "InvalidDatatypeValueException")) throw e;
        this.reportGenericSchemaError("e-props-correct.2: invalid fixed or default value '" + defaultStr + "' in element " + nameStr);
      }
    }

    if (defaultStr.length !== 0 &&
      dv !== null && dv instanceof IDDatatypeValidator) {
      this.reportGenericSchemaError("e-props-correct.4: If the {type definition} or {type definition}'s {content type} is or is derived from ID then there must not be a {value constraint} -- element " + nameStr);
    }

    //
    // Create element decl
    //

    const elementNameIndex = this.fStringPool.addSymbol(nameStr);
    const localpartIndex = elementNameIndex;
    let uriIndex = EMPTY_STRING;
    let enclosingScope = this.fCurrentScope;

    //refer to 4.3.2 in "XML Schema Part 1: Structures"
    if (this.isTopLevel(elementDecl)) {
      uriIndex = this.fTargetNSURI;
      enclosingScope = TOP_LEVEL_SCOPE;
    } else if (formStr !== SchemaSymbols.ATTVAL_UNQUALIFIED &&
      (formStr === SchemaSymbols.ATTVAL_QUALIFIED ||
        this.fElementDefaultQualified)) {
      uriIndex = this.fTargetNSURI;
    }

    const eltQName = new QName(-1, localpartIndex, elementNameIndex, uriIndex);

    // Check if an element exists at this scope.
    // If it does, check it against the type of the new element
    const existingEltNdx = this.fSchemaGrammar.getElementDeclIndex_III(eltQName.uri,
      eltQName.localpart, enclosingScope);

    if (existingEltNdx > -1) {
      if (!this.checkDuplicateElementTypes(existingEltNdx, typeInfo, dv)) {
        noErrorSoFar = false;

        this.reportGenericSchemaError("duplicate element decl in the same scope with different types : " +
          this.fStringPool.toString(localpartIndex));
      }
    }

    // add element decl to pool

    let attrListHead = -1;

    // copy up attribute decls from type object
    if (typeInfo !== null) {
      attrListHead = typeInfo.attlistHead;
    }
    const elementIndex = this.fSchemaGrammar.addElementDecl(eltQName, enclosingScope, scopeDefined,
      contentSpecType, contentSpecNodeIndex,
      attrListHead, dv);
    // for anyType, we add an attribute wildcard for this element
    if (isAnyType) {
      this.fSchemaGrammar.addAttDef(elementIndex,
        // name
        new QName(),
        // type (namespace constaint)
        XMLAttributeDecl.TYPE_ANY_ANY,
        // enumeration (namespace list)
        -1,
        // defaultType (process contents)
        XMLAttributeDecl.PROCESSCONTENTS_STRICT,
        // defaultValue
        null,
        // datatypeValidator
        null,
        // list
        false);
    }

    this.fSchemaGrammar.setElementComplexTypeInfo(elementIndex, typeInfo);
    // REVISIT: should we report error if typeInfo was null?

    // mark element if its type belongs to different Schema.
    this.fSchemaGrammar.setElementFromAnotherSchemaURI(elementIndex, fromAnotherSchema);

    // set BlockSet, FinalSet, Nillable and Abstract for this element decl
    this.fSchemaGrammar.setElementDeclBlockSet(elementIndex, blockSet);
    this.fSchemaGrammar.setElementDeclFinalSet(elementIndex, finalSet);
    this.fSchemaGrammar.setElementDeclMiscFlags(elementIndex, elementMiscFlags);
    this.fSchemaGrammar.setElementDefault(elementIndex, defaultStr);

    // setSubstitutionGroupElementFullName
    this.fSchemaGrammar.setElementDeclSubstitutionGroupAffFullName(elementIndex, substitutionGroupFullName);

    // substitutionGroup: double-direction
    if (substitutionGroupStr.length > 0 && !ignoreSub) {
      // subGrammar.addElementDeclOneSubstitutionGroupQName(substitutionGroupElementDeclIndex, eltQName, fSchemaGrammar, elementIndex)
      void subGrammar;
      throw new XercesNotModeled("TraverseSchema.traverseElementDecl: SchemaGrammar.addElementDeclOneSubstitutionGroupQName (substitutionGroup)");
    }

    //
    // key/keyref/unique processing
    //

    let ic = getFirstChildElementNS_OO(elementDecl, IDENTITY_CONSTRAINTS);
    if (ic !== null) {
      const elementIndexObj = elementIndex;
      let identityConstraints = this.fIdentityConstraints.get(elementIndexObj) ?? null;
      if (identityConstraints === null) {
        identityConstraints = [];
        this.fIdentityConstraints.set(elementIndexObj, identityConstraints);
      }
      while (ic !== null) {
        identityConstraints.push(ic);
        ic = getNextSiblingElementNS_OO(ic, IDENTITY_CONSTRAINTS);
      }
    }

    return eltQName;
  } // end of method traverseElementDecl(Element)

  // this method will take a name, and look for it among the top-level components, starting from
  // the schema currently being traversed and going down the list of included / redefined schemas.
  private getTopLevelComponentByName(componentCategory: string, name: string): Element | null {
    let child: Element | null = null;
    let curr = this.fSchemaInfoListRoot;
    for (; curr !== null || curr === this.fSchemaInfoListRoot; curr = (curr ?? npe("TraverseSchema.getTopLevelComponentByName: curr.getNext()")).getNext()) {
      if (curr !== null) curr.restore();
      if (componentCategory === SchemaSymbols.ELT_GROUP) {
        child = this.fSchemaGrammar.topLevelGroupDecls.get(name);
      } else if (componentCategory === SchemaSymbols.ELT_ATTRIBUTEGROUP && this.fSchemaInfoListRoot === null) {
        child = this.fSchemaGrammar.topLevelAttrGrpDecls.get(name);
      } else if (componentCategory === SchemaSymbols.ELT_ATTRIBUTE) {
        child = this.fSchemaGrammar.topLevelAttrDecls.get(name);
      }

      if (child !== null) {
        break;
      }

      child = getFirstChildElement_O(this.fSchemaRootElement ?? npe("TraverseSchema.getTopLevelComponentByName: fSchemaRootElement"));

      if (child === null) {
        continue;
      }

      while (child !== null) {
        if (getLocalName(child) === componentCategory) {
          if (getAttribute(child, SchemaSymbols.ATT_NAME) === name) {
            break;
          }
        } else if (this.fRedefineSucceeded && getLocalName(child) === SchemaSymbols.ELT_REDEFINE) {
          let gChild = getFirstChildElement_O(child);
          while (gChild !== null) {
            if (getLocalName(gChild) === componentCategory) {
              if (getAttribute(gChild, SchemaSymbols.ATT_NAME) === name) {
                break;
              }
            }
            gChild = getNextSiblingElement_O(gChild);
          }
          if (gChild !== null) {
            child = gChild;
            break;
          }
        }
        child = getNextSiblingElement_O(child);
      }
      if (child !== null || this.fSchemaInfoListRoot === null) break;
    }
    // have to reset fSchemaInfoList
    if (curr !== null) {
      curr.restore();
    } else if (this.fSchemaInfoListRoot !== null) {
      this.fSchemaInfoListRoot.restore();
    }
    return child;
  }

  private isTopLevel(component: Element): boolean {
    const parentName = parentLocalName(component);
    return parentName.endsWith(SchemaSymbols.ELT_SCHEMA)
      || parentName.endsWith(SchemaSymbols.ELT_REDEFINE);
  }

  /**
   * Traverse Group Declaration.
   *
   * <group
   *         id = ID
   *         maxOccurs = string
   *         minOccurs = nonNegativeInteger
   *         name = NCName
   *         ref = QName>
   *   Content: (annotation? , (all | choice | sequence)?)
   * <group/>
   */
  private traverseGroupDecl(groupDecl: Element): GroupInfo | null {
    // General Attribute Checking
    const scope = this.isTopLevel(groupDecl) ? ELE_CONTEXT_GLOBAL : ELE_CONTEXT_LOCAL;
    this.generalCheck(groupDecl, scope);

    const groupName = getAttribute(groupDecl, SchemaSymbols.ATT_NAME);
    const ref = getAttribute(groupDecl, SchemaSymbols.ATT_REF);
    let gInfo: GroupInfo | null = null;
    const child = this.checkContent(groupDecl, getFirstChildElement_O(groupDecl), true);

    if (ref.length !== 0) {
      if (this.isTopLevel(groupDecl)) {
        // REVISIT:  localize
        this.reportGenericSchemaError("A group with \"ref\" present must not have <schema> or <redefine> as its parent");
      }
      if (groupName.length !== 0) {
        // REVISIT:  localize
        this.reportGenericSchemaError("group " + groupName + " cannot refer to another group, but it refers to " + ref);
      }

      // there should be no children for <group ref="...">
      if (getFirstChildElement_O(groupDecl) !== null) {
        this.reportGenericSchemaError("A group with \"ref\" present must not have children");
      }
      let prefix = "";
      let localpart = ref;
      const colonptr = ref.indexOf(":");
      if (colonptr > 0) {
        prefix = ref.substring(0, colonptr);
        localpart = ref.substring(colonptr + 1);
      }
      this.fStringPool.addSymbol(localpart); // localpartIndex (unused)

      const uriStr = this.resolvePrefixToURI(prefix);

      if (uriStr !== this.fTargetNSURIString) {
        gInfo = this.traverseGroupDeclFromAnotherSchema(localpart, uriStr);
        if (gInfo !== null) {
          if (DEBUG_NEW_GROUP) {
            this.findAndCreateElements(gInfo.contentSpecIndex, gInfo.scope);
          }
        }
        return gInfo;
      }

      // (try ... catch (ClassCastException): the registry holds only GroupInfo here, so no cast fails)
      gInfo = this.fGroupNameRegistry.get(uriStr + "," + localpart);
      if (gInfo !== null) {
        // Ensure any LEAF elements are created at the
        // scope of the referencing type
        if (DEBUG_NEW_GROUP) {
          this.findAndCreateElements(gInfo.contentSpecIndex, gInfo.scope);
        }
        return gInfo;
      }

      // Check if we are in the middle of traversing this group (i.e. circular references)
      if (this.fCurrentGroupNameStack.lastIndexOf(localpart) > -1) {
        this.reportGenericSchemaError("mg-props-correct: Circular definition for group " + localpart);
        return null;
      }

      const referredGroup = this.getTopLevelComponentByName(SchemaSymbols.ELT_GROUP, localpart);
      if (referredGroup === null) {
        // REVISIT: Localize
        this.reportGenericSchemaError("Group " + localpart + " not found in the Schema");
        //REVISIT, this should be some custom Exception
        //throw new RuntimeException("Group " + localpart + " not found in the Schema");
      } else {
        gInfo = this.traverseGroupDecl(referredGroup);
      }

      // Now that we have a tree, ensure any LEAF elements are created at the
      // scope of the referencing type
      if (gInfo !== null) {
        if (DEBUG_NEW_GROUP) {
          this.findAndCreateElements(gInfo.contentSpecIndex, gInfo.scope);
        }
      }
      return gInfo;
    } else if (groupName.length === 0) {
      // REVISIT: Localize
      this.reportGenericSchemaError("a <group> must have a name or a ref present");
    }

    const qualifiedGroupName = this.fTargetNSURIString + "," + groupName;
    // (try ... catch (ClassCastException): as above)
    gInfo = this.fGroupNameRegistry.get(qualifiedGroupName);
    if (gInfo !== null) {
      // Ensure any LEAF elements are created at the
      // scope of the referencing type
      if (DEBUG_NEW_GROUP) {
        this.findAndCreateElements(gInfo.contentSpecIndex, gInfo.scope);
      }
      return gInfo;
    }

    // if we're here then we're traversing a top-level group that we've never seen before.
    // Push the group name onto a stack, so that we can check for circular groups
    this.fCurrentGroupNameStack.push(groupName);

    // Save the scope and set the current scope to -1
    const savedScope = this.fCurrentScope;
    if (DEBUG_NEW_GROUP) {
      this.fCurrentScope = this.fScopeCount++;
    } else {
      this.fCurrentScope = -1;
    }

    let index = -2;

    let illegalChild = false;
    const childName = child !== null ? getLocalName(child) : "";

    if (childName === SchemaSymbols.ELT_ALL) {
      index = this.traverseAll(child as Element);
    } else if (childName === SchemaSymbols.ELT_CHOICE) {
      index = this.traverseChoice(child as Element);
    } else if (childName === SchemaSymbols.ELT_SEQUENCE) {
      index = this.traverseSequence(child as Element);
    } else if (childName.length !== 0 || (child !== null && getNextSiblingElement_O(child) !== null)) {
      illegalChild = true;
      this.reportSchemaError(SchemaMessageProvider.GroupContentRestricted, ["group", childName]);
    }

    //Must have all or choice or sequence child.
    if (child === null) {
      this.reportGenericSchemaError("Named group must contain an 'all', 'choice' or 'sequence' child");
    } else if (getNextSiblingElement_O(child) !== null) {
      illegalChild = true;
      this.reportSchemaError(SchemaMessageProvider.GroupContentRestricted, ["group", childName]);
    }
    if (!illegalChild && child !== null) {
      index = this.handleOccurrences_IOI(index, child, CHILD_OF_GROUP);
    }

    gInfo = new GroupInfo();
    gInfo.contentSpecIndex = index;
    gInfo.scope = this.fCurrentScope;
    this.fCurrentScope = savedScope;
    if (this.fCurrentGroupNameStack.length === 0) throwJava("EmptyStackException");
    this.fCurrentGroupNameStack.pop();
    this.fGroupNameRegistry.put(qualifiedGroupName, gInfo);
    return gInfo;
  }

  private findAndCreateElements(csIndex: number, scope: number): void {
    if (csIndex < 0 || this.fCurrentScope === TOP_LEVEL_SCOPE) {
      return;
    }

    this.fSchemaGrammar.getContentSpec(csIndex, this.tempContentSpec1);

    const type = this.tempContentSpec1.type;
    const left = this.tempContentSpec1.value;
    const right = this.tempContentSpec1.otherValue;

    if (type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
      const eltNdx = this.fSchemaGrammar.getElementDeclIndex_III(right, left, scope);
      if (eltNdx < 0) {
        return;
      }

      // ComplexTypeInfo typeInfo = fSchemaGrammar.getElementComplexTypeInfo(eltNdx);
      // int newIdx = fSchemaGrammar.cloneElementDecl(eltNdx, fCurrentScope, scopeDefined); ...
      throw new XercesNotModeled("TraverseSchema.findAndCreateElements: SchemaGrammar.cloneElementDecl (a group's local element)");
    } else if (type === XMLContentSpec.CONTENTSPECNODE_CHOICE ||
      type === XMLContentSpec.CONTENTSPECNODE_ALL ||
      type === XMLContentSpec.CONTENTSPECNODE_SEQ) {
      this.findAndCreateElements(left, scope);

      if (right !== -2) {
        this.findAndCreateElements(right, scope);
      }
    } else if (type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
      type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE ||
      type === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE) {
      this.findAndCreateElements(left, scope);
    }
    return;
  }

  /**
   * Traverse the Sequence declaration
   *
   * <sequence
   *   id = ID
   *   maxOccurs = string
   *   minOccurs = nonNegativeInteger>
   *   Content: (annotation? , (element | group | choice | sequence | any)*)
   * </sequence>
   */
  traverseSequence(sequenceDecl: Element): number {
    // General Attribute Checking
    const scope = ELE_CONTEXT_LOCAL;
    this.generalCheck(sequenceDecl, scope);

    let child = this.checkContent(sequenceDecl, getFirstChildElement_O(sequenceDecl), true);

    const csnType = XMLContentSpec.CONTENTSPECNODE_SEQ;

    let left = -2;
    let right = -2;
    let hadContent = false;

    for (;
      child !== null;
      child = getNextSiblingElement_O(child)) {
      let index = -2;

      let seeParticle = false;
      const childName = getLocalName(child);
      if (childName === SchemaSymbols.ELT_ELEMENT) {
        const eltQName = this.traverseElementDecl(child);
        index = this.fSchemaGrammar.addContentSpecNode(XMLContentSpec.CONTENTSPECNODE_LEAF,
          eltQName.localpart,
          eltQName.uri,
          false);
        seeParticle = true;
      } else if (childName === SchemaSymbols.ELT_GROUP) {
        const grpInfo = this.traverseGroupDecl(child);
        index = grpInfo !== null ? grpInfo.contentSpecIndex : -2;

        // A content type of all can only appear
        // as the content type of a complex type definition.
        if (this.hasAllContent(index)) {
          this.reportSchemaError(SchemaMessageProvider.AllContentLimited, ["sequence"]);
          continue;
        }

        seeParticle = true;
      } else if (childName === SchemaSymbols.ELT_CHOICE) {
        index = this.traverseChoice(child);
        seeParticle = true;
      } else if (childName === SchemaSymbols.ELT_SEQUENCE) {
        index = this.traverseSequence(child);
        seeParticle = true;
      } else if (childName === SchemaSymbols.ELT_ANY) {
        index = this.traverseAny(child);
        seeParticle = true;
      } else {
        this.reportSchemaError(SchemaMessageProvider.SeqChoiceContentRestricted, ["sequence", childName]);
        continue;
      }

      if (index !== -2) {
        hadContent = true;
      }

      if (seeParticle) {
        index = this.handleOccurrences_IO(index, child);
      }
      if (left === -2) {
        left = index;
      } else if (right === -2) {
        right = index;
      } else {
        left = this.fSchemaGrammar.addContentSpecNode(csnType, left, right, false);
        right = index;
      }
    }

    if (hadContent) {
      if (right !== -2 || this.fSchemaGrammar.getDeferContentSpecExpansion()) {
        left = this.fSchemaGrammar.addContentSpecNode(csnType, left, right, false);
      }
    }

    return left;
  }

  // Determines whether a content spec tree represents an "all" content model
  private hasAllContent(contentSpecIndex: number): boolean {
    // If the content is not empty, is the top node ALL?
    if (contentSpecIndex > -1) {
      const content = new XMLContentSpec();
      this.fSchemaGrammar.getContentSpec(contentSpecIndex, content);

      // An ALL node could be optional, so we have to be prepared
      // to look one level below a ZERO_OR_ONE node for an ALL.
      if (content.type === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE) {
        this.fSchemaGrammar.getContentSpec(content.value, content);
      }

      return content.type === XMLContentSpec.CONTENTSPECNODE_ALL;
    }

    return false;
  }

  // check the prefix of each element: must be SchemaForSchema
  // general constrain checking on attriubtes
  private generalCheck(element: Element, scope: number): JavaHashtable<string, AttrValue> | null {
    const uri = getNamespaceURI(element);
    if (uri === null || uri !== SchemaSymbols.URI_SCHEMAFORSCHEMA) {
      this.reportGenericSchemaError("The namespce name for '" + getLocalName(element) + "' must be " + SchemaSymbols.URI_SCHEMAFORSCHEMA);
    }
    return this.fGeneralAttrCheck.checkAttributes(element, scope);
  }

  private parseBlockSet(blockString: string | null): number {
    if (blockString === null) {
      return this.fBlockDefault;
    } else if (blockString === SchemaSymbols.ATTVAL_POUNDALL) {
      return SchemaSymbols.SUBSTITUTION + SchemaSymbols.EXTENSION + SchemaSymbols.RESTRICTION;
    } else {
      let extend = 0;
      let restrict = 0;
      let substitute = 0;

      const t = stringTokens(blockString, " ");
      for (const token of t) {
        if (token === SchemaSymbols.ATTVAL_SUBSTITUTION) {
          if (substitute === 0) {
            substitute = SchemaSymbols.SUBSTITUTION;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'substitution' already in the list");
          }
        } else if (token === SchemaSymbols.ATTVAL_EXTENSION) {
          if (extend === 0) {
            extend = SchemaSymbols.EXTENSION;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'extension' is already in the list");
          }
        } else if (token === SchemaSymbols.ATTVAL_RESTRICTION) {
          if (restrict === 0) {
            restrict = SchemaSymbols.RESTRICTION;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'restriction' is already in the list");
          }
        } else {
          // REVISIT: Localize
          this.reportGenericSchemaError("Invalid block value (" + blockString + ")");
        }
      }

      const defaultVal = extend + restrict + substitute;
      return defaultVal === 0 ? this.fBlockDefault : defaultVal;
    }
  }

  private parseFinalSet(finalString: string | null): number {
    if (finalString === null) {
      return this.fFinalDefault;
    } else if (finalString === SchemaSymbols.ATTVAL_POUNDALL) {
      return SchemaSymbols.EXTENSION + SchemaSymbols.LIST + SchemaSymbols.RESTRICTION + SchemaSymbols.UNION;
    } else {
      let extend = 0;
      let restrict = 0;
      let list = 0;
      let union = 0;

      const t = stringTokens(finalString, " ");
      for (const token of t) {
        if (token === SchemaSymbols.ELT_UNION) {
          if (union === 0) {
            union = SchemaSymbols.UNION;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'union' is already in the list");
          }
        } else if (token === SchemaSymbols.ATTVAL_EXTENSION) {
          if (extend === 0) {
            extend = SchemaSymbols.EXTENSION;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'extension' is already in the list");
          }
        } else if (token === SchemaSymbols.ELT_LIST) {
          if (list === 0) {
            list = SchemaSymbols.LIST;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'list' is already in the list");
          }
        } else if (token === SchemaSymbols.ATTVAL_RESTRICTION) {
          if (restrict === 0) {
            restrict = SchemaSymbols.RESTRICTION;
          } else {
            // REVISIT: Localize
            this.reportGenericSchemaError("The value 'restriction' is already in the list");
          }
        } else {
          // REVISIT: Localize
          this.reportGenericSchemaError("Invalid final value (" + finalString + ")");
        }
      }

      const defaultVal = extend + restrict + list + union;
      return defaultVal === 0 ? this.fFinalDefault : defaultVal;
    }
  }

  private reportGenericSchemaError(error: string): void {
    if (this.fErrorReporter === null) {
      throw new XercesNotModeled("TraverseSchema.reportGenericSchemaError with no error reporter (System.err): " + error);
    } else {
      this.reportSchemaError(SchemaMessageProvider.GenericError, [error]);
    }
  }

  private reportSchemaError(major: number, args: readonly (string | null)[] | null): void {
    if (this.fErrorReporter === null) {
      throw new XercesNotModeled("TraverseSchema.reportSchemaError with no error reporter (System.out), major " + major);
    } else {
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(),
        SCHEMA_DOMAIN,
        major,
        SchemaMessageProvider.MSG_NONE,
        args,
        EH.ERRORTYPE_RECOVERABLE_ERROR);
    }
  }

  // ----------------------------------------------------------------------------------------------
  // Never run on the corpus: each throws XercesNotModeled where the Java would run it.
  // ----------------------------------------------------------------------------------------------

  private traverseInclude(_includeDecl: Element): void {
    throw new XercesNotModeled("TraverseSchema.traverseInclude");
  }

  private traverseRedefine(_redefineDecl: Element): void {
    throw new XercesNotModeled("TraverseSchema.traverseRedefine");
  }

  private traverseNotationDecl(_notation: Element): number {
    throw new XercesNotModeled("TraverseSchema.traverseNotationDecl");
  }

  private traverseNotationFromAnotherSchema(_notationName: string, _uriStr: string): string | null {
    throw new XercesNotModeled("TraverseSchema.traverseNotationFromAnotherSchema");
  }

  private genAnonTypeName(_complexTypeDecl: Element): string {
    throw new XercesNotModeled("TraverseSchema.genAnonTypeName (an anonymous complexType)");
  }

  private traverseChoice(_choiceDecl: Element): number {
    throw new XercesNotModeled("TraverseSchema.traverseChoice");
  }

  private traverseAll(_allDecl: Element): number {
    throw new XercesNotModeled("TraverseSchema.traverseAll");
  }

  private traverseComplexContentDecl(_typeNameIndex: number, _complexContentDecl: Element, _typeInfo: ComplexTypeInfoT, _mixedOnComplexTypeDecl: boolean): void {
    throw new XercesNotModeled("TraverseSchema.traverseComplexContentDecl");
  }

  private handleComplexTypeError(message: string | null, _typeNameIndex: number, _typeInfo: ComplexTypeInfoT): void {
    throw new XercesNotModeled("TraverseSchema.handleComplexTypeError: " + message);
  }

  private getTypeInfoFromNS(_newSchemaURI: string, _localpart: string): ComplexTypeInfoT | null {
    throw new XercesNotModeled("TraverseSchema.getTypeInfoFromNS");
  }

  private getTypeValidatorFromNS(_newSchemaURI: string, _localpart: string): DatatypeValidator | null {
    throw new XercesNotModeled("TraverseSchema.getTypeValidatorFromNS");
  }

  private getElementDeclTypeInfoFromNS(_newSchemaURI: string, _localpart: string): ComplexTypeInfoT | null {
    throw new XercesNotModeled("TraverseSchema.getElementDeclTypeInfoFromNS");
  }

  private getElementDeclTypeValidatorFromNS(_newSchemaURI: string, _localpart: string): DatatypeValidator | null {
    throw new XercesNotModeled("TraverseSchema.getElementDeclTypeValidatorFromNS");
  }

  private checkSubstitutionGroupOK(_elementDecl: Element, _substitutionGroupElementDecl: Element | null, _noErrorSoFar: boolean,
    _substitutionGroupElementDeclIndex: number, _substitutionGroupGrammar: SchemaGrammar, _typeInfo: ComplexTypeInfoT | null,
    _substitutionGroupEltTypeInfo: ComplexTypeInfoT | null, _dv: DatatypeValidator | null, _substitutionGroupEltDV: DatatypeValidator | null): boolean {
    throw new XercesNotModeled("TraverseSchema.checkSubstitutionGroupOK");
  }

  private particleEmptiable(_contentSpecIndex: number): boolean {
    throw new XercesNotModeled("TraverseSchema.particleEmptiable");
  }

  private importContentSpec(_aGrammar: SchemaGrammar | null, _contentSpecHead: number): number {
    throw new XercesNotModeled("TraverseSchema.importContentSpec");
  }

  private checkSimpleTypeDerivationOK(_newTypeValidator: DatatypeValidator | null, _baseValidator: DatatypeValidator | null): boolean {
    throw new XercesNotModeled("TraverseSchema.checkSimpleTypeDerivationOK");
  }

  private AWildCardIntersection(_oneAny: XMLAttributeDecl, _anotherAny: XMLAttributeDecl): XMLAttributeDecl {
    throw new XercesNotModeled("TraverseSchema.AWildCardIntersection");
  }

  private checkAttributesDerivationOKRestriction(_dAttListHead: number, _dGrammar: SchemaGrammar, _dAttWildCard: XMLAttributeDecl | null,
    _bAttListHead: number, _bGrammar: SchemaGrammar | null, _bAttWildCard: XMLAttributeDecl | null): void {
    throw new XercesNotModeled("TraverseSchema.checkAttributesDerivationOKRestriction");
  }

  private checkDuplicateElementTypes(_eltNdx: number, _typeInfo: ComplexTypeInfoT | null, _dv: DatatypeValidator | null): boolean {
    throw new XercesNotModeled("TraverseSchema.checkDuplicateElementTypes");
  }

  private traverseAttributeGroupDeclFromAnotherSchema(_attGrpName: string, _uriStr: string, _typeInfo: ComplexTypeInfoT | null, _anyAttDecls: XMLAttributeDecl[] | null): number {
    throw new XercesNotModeled("TraverseSchema.traverseAttributeGroupDeclFromAnotherSchema");
  }

  private traverseGroupDeclFromAnotherSchema(_groupName: string, _uriStr: string): GroupInfo | null {
    throw new XercesNotModeled("TraverseSchema.traverseGroupDeclFromAnotherSchema");
  }

  private addAttributeDeclFromAnotherSchema_SSO(_name: string, _uriStr: string, _typeInfo: ComplexTypeInfoT | null): number {
    throw new XercesNotModeled("TraverseSchema.addAttributeDeclFromAnotherSchema(String,String,ComplexTypeInfo)");
  }

  private getPrefix(_s: string): string {
    throw new XercesNotModeled("TraverseSchema.getPrefix");
  }

  private getLocalPart(_s: string): string {
    throw new XercesNotModeled("TraverseSchema.getLocalPart");
  }

  private getLocalPartIndex(_s: string): number {
    throw new XercesNotModeled("TraverseSchema.getLocalPartIndex");
  }

  private reportCosListOfAtomic(): void {
    throw new XercesNotModeled("TraverseSchema.reportCosListOfAtomic");
  }

  private isListDatatype(_validator: DatatypeValidator | null): boolean {
    throw new XercesNotModeled("TraverseSchema.isListDatatype");
  }
}

/** XUtil.getNextSiblingElementNS(Node, String[][]): not run (no identity constraints in the corpus) */
function getNextSiblingElementNS_OO(_node: Element, _elemNames: readonly (readonly string[])[]): Element | null {
  throw new XercesNotModeled("XUtil.getNextSiblingElementNS");
}
