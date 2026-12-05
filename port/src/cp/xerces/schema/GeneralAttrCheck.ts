/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/GeneralAttrCheck.java,
 * with its package-private classes OneAttr and OneElement), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the static initializer whole (the DT_* indices, the allAttrs table and the per-element
 * attribute lists in fEleAttrsMap; its body was converted line by line from the Java by a script that
 * accepts only known line shapes), the constructor, checkAttributes, validate, checkNonSchemaAttributes,
 * and reportSchemaError (listed "never run" because the corpus raised no error here; translated
 * anyway so that errors reach the reporter). OneAttr's constructor; OneElement's two constructors as
 * one with an optional trailing allowNonSchemaAttr (the one-argument form is this(attrList, true)).
 * Left out: the private no-argument constructor; normalize (never run): checkNonSchemaAttributes
 * throws XercesNotModeled where it would call it.
 *
 * The static fields stay static (module-level here): fEleAttrsMap and fExtraDVs are shared by every
 * GeneralAttrCheck, and fExtraDVs is filled by the first constructor call only, as in Java (which
 * also assigns DT_XPATH twice and never DT_XPATH1; kept). ELE_CONTEXT_* and ATT_* are public static
 * non-final ints in Java; nothing assigns them, so they are constants here, also exposed as static
 * members of the class. checkAttributes returns the Hashtable of attribute name -> [value, Boolean
 * isDefault] (Object[] in Java). fProcessedElements is keyed by Element identity (ElementImpl does not
 * override hashCode/equals) and only looked up, so it is a Map; fNonSchemaAttrs is enumerated, so it is
 * a JavaHashtable.
 */
import type { Element } from "../../dom.ts";
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";
import type { DatatypeValidatorFactoryImpl } from "../datatype/DatatypeValidatorFactoryImpl.ts";
import { IDDatatypeValidator } from "../datatype/IDDatatypeValidator.ts";
import { InvalidDatatypeValueException } from "../datatype/InvalidDatatypeValueException.ts";
import type { GrammarResolverImpl } from "../common/GrammarResolverImpl.ts";
import { JavaHashtable, JavaThrowable, XercesNotModeled, npe, stringTokens } from "../java.ts";
import { SCHEMA_DOMAIN } from "../messages.ts";
import * as SchemaMessageProvider from "../SchemaMessagesData.ts";
import * as EH from "../XMLEntityHandler.ts";
import type { XMLErrorReporter } from "../XMLEntityHandler.ts";
import { SchemaGrammar } from "./SchemaGrammar.ts";
import * as SchemaSymbols from "./SchemaSymbols.ts";
import { attrGetLocalName, attrGetName, attrGetNamespaceURI, attrGetValue, getAttributeNode, getAttributesItem, getLocalName } from "./DomUtil.ts";

export class OneAttr {
  // name of the attribute
  name: string;
  // index of the datatype validator
  dvIndex: number;
  // whether it's optional, and has default value
  optdflt: number;
  // the default value of this attribute
  dfltValue: string | null;

  constructor(name: string, dvIndex: number, optdflt: number, dfltValue: string | null) {
    this.name = name;
    this.dvIndex = dvIndex;
    this.optdflt = optdflt;
    this.dfltValue = dfltValue;
  }
}

export class OneElement {
  // the list of attributes that can appear in one element
  attrList: JavaHashtable<string, OneAttr>;
  // the array of attributes that can appear in one element
  attrArray: OneAttr[];
  // does this element allow attributes from non-schema namespace
  allowNonSchemaAttr: boolean;

  /** OneElement(Hashtable) is this(attrList, true): the optional trailing parameter */
  constructor(attrList: JavaHashtable<string, OneAttr>, allowNonSchemaAttr = true) {
    this.attrList = attrList;

    const count = attrList.size();
    this.attrArray = new Array<OneAttr>(count);
    const en = attrList.elements();
    for (let i = 0; i < count; i++) this.attrArray[i] = en[i]!;

    this.allowNonSchemaAttr = allowNonSchemaAttr;
  }
}

// used to specify in which context the element appears: global or local
export const ELE_CONTEXT_GLOBAL = 0;
export const ELE_CONTEXT_LOCAL = 1;

// used to specify whether the attribute is optional,
// and whether it has a default value
export const ATT_REQUIRED = 0;
export const ATT_OPT_DFLT = 1;
export const ATT_OPT_NODFLT = 2;

// the prefix to distinguish gloval vs. local; name vs. ref
const PRE_GLOBAL = "G_";
const PRE_LOC_NAME = "LN_";
const PRE_LOC_REF = "LR_";

// used to store the map from element name to attribute list
const fEleAttrsMap = new JavaHashtable<string, OneElement>();

// used to store extra datatype validators
let fExtraDVs: (DatatypeValidator | null)[] = [];

// used to initialize fEleAttrsMap
// step 1: all possible data types
// DT_??? >= 0 : validate using a validator, which is initialized staticly
// DT_??? <  0 : validate directly, which is done in "validate()"
let dtCount = 0;

const DT_ANYURI = dtCount++;
const DT_BOOLEAN = dtCount++;
const DT_ID = dtCount++;
const DT_NONNEGINT = dtCount++;
const DT_QNAME = dtCount++;
const DT_STRING = dtCount++;
const DT_TOKEN = dtCount++;
const DT_NCNAME = dtCount++;
const DT_XPATH = dtCount++;
const DT_XPATH1 = dtCount++;

const DT_BLOCK = -1;
const DT_BLOCK1 = DT_BLOCK - 1;
const DT_FINAL = DT_BLOCK1 - 1;
const DT_FINAL1 = DT_FINAL - 1;
const DT_FORM = DT_FINAL1 - 1;
const DT_MAXOCCURS = DT_FORM - 1;
const DT_MAXOCCURS1 = DT_MAXOCCURS - 1;
const DT_MEMBERTYPES = DT_MAXOCCURS1 - 1;
const DT_MINOCCURS1 = DT_MEMBERTYPES - 1;
const DT_NAMESPACE = DT_MINOCCURS1 - 1;
const DT_PROCESSCONTENTS = DT_NAMESPACE - 1;
const DT_PUBLIC = DT_PROCESSCONTENTS - 1;
const DT_USE = DT_PUBLIC - 1;
const DT_WHITESPACE = DT_USE - 1;

/** the static initializer (GeneralAttrCheck.java lines 132-862), run once when this module loads */
function clinit(): void {
  fExtraDVs = new Array<DatatypeValidator | null>(dtCount).fill(null);

  // step 2: all possible attributes for all elements
  let attCount = 0;
  const ATT_ABSTRACT_D = attCount++;
  const ATT_ATTRIBUTE_FD_D = attCount++;
  const ATT_BASE_R = attCount++;
  const ATT_BASE_N = attCount++;
  const ATT_BLOCK_N = attCount++;
  const ATT_BLOCK1_N = attCount++;
  const ATT_BLOCK_D_D = attCount++;
  const ATT_DEFAULT_N = attCount++;
  const ATT_ELEMENT_FD_D = attCount++;
  const ATT_FINAL_N = attCount++;
  const ATT_FINAL1_N = attCount++;
  const ATT_FINAL_D_D = attCount++;
  const ATT_FIXED_N = attCount++;
  const ATT_FIXED_D = attCount++;
  const ATT_FORM_N = attCount++;
  const ATT_ID_N = attCount++;
  const ATT_ITEMTYPE_N = attCount++;
  const ATT_MAXOCCURS_D = attCount++;
  const ATT_MAXOCCURS1_D = attCount++;
  const ATT_MEMBER_T_N = attCount++;
  const ATT_MINOCCURS_D = attCount++;
  const ATT_MINOCCURS1_D = attCount++;
  const ATT_MIXED_D = attCount++;
  const ATT_MIXED_N = attCount++;
  const ATT_NAME_R = attCount++;
  const ATT_NAMESPACE_D = attCount++;
  const ATT_NAMESPACE_N = attCount++;
  const ATT_NILLABLE_D = attCount++;
  const ATT_PROCESS_C_D = attCount++;
  const ATT_PUBLIC_R = attCount++;
  const ATT_REF_R = attCount++;
  const ATT_REFER_R = attCount++;
  const ATT_SCHEMA_L_R = attCount++;
  const ATT_SCHEMA_L_N = attCount++;
  const ATT_SOURCE_N = attCount++;
  const ATT_SUBSTITUTION_G_N = attCount++;
  const ATT_SYSTEM_N = attCount++;
  const ATT_TARGET_N_N = attCount++;
  const ATT_TYPE_N = attCount++;
  const ATT_USE_D = attCount++;
  const ATT_VALUE_NNI_N = attCount++;
  const ATT_VALUE_STR_N = attCount++;
  const ATT_VALUE_WS_N = attCount++;
  const ATT_VERSION_N = attCount++;
  const ATT_XPATH_R = attCount++;
  const ATT_XPATH1_R = attCount++;

  // step 3: store all these attributes in an array
  const allAttrs = new Array<OneAttr>(attCount);
  allAttrs[ATT_ABSTRACT_D] = new OneAttr(SchemaSymbols.ATT_ABSTRACT,
    DT_BOOLEAN,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_FALSE);
  allAttrs[ATT_ATTRIBUTE_FD_D] = new OneAttr(SchemaSymbols.ATT_ATTRIBUTEFORMDEFAULT,
    DT_FORM,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_UNQUALIFIED);
  allAttrs[ATT_BASE_R] = new OneAttr(SchemaSymbols.ATT_BASE,
    DT_QNAME,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_BASE_N] = new OneAttr(SchemaSymbols.ATT_BASE,
    DT_QNAME,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_BLOCK_N] = new OneAttr(SchemaSymbols.ATT_BLOCK,
    DT_BLOCK,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_BLOCK1_N] = new OneAttr(SchemaSymbols.ATT_BLOCK,
    DT_BLOCK1,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_BLOCK_D_D] = new OneAttr(SchemaSymbols.ATT_BLOCKDEFAULT,
    DT_BLOCK,
    ATT_OPT_DFLT,
    "");
  allAttrs[ATT_DEFAULT_N] = new OneAttr(SchemaSymbols.ATT_DEFAULT,
    DT_STRING,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_ELEMENT_FD_D] = new OneAttr(SchemaSymbols.ATT_ELEMENTFORMDEFAULT,
    DT_FORM,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_UNQUALIFIED);
  allAttrs[ATT_FINAL_N] = new OneAttr(SchemaSymbols.ATT_FINAL,
    DT_FINAL,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_FINAL1_N] = new OneAttr(SchemaSymbols.ATT_FINAL,
    DT_FINAL1,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_FINAL_D_D] = new OneAttr(SchemaSymbols.ATT_FINALDEFAULT,
    DT_FINAL,
    ATT_OPT_DFLT,
    "");
  allAttrs[ATT_FIXED_N] = new OneAttr(SchemaSymbols.ATT_FIXED,
    DT_STRING,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_FIXED_D] = new OneAttr(SchemaSymbols.ATT_FIXED,
    DT_BOOLEAN,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_FALSE);
  allAttrs[ATT_FORM_N] = new OneAttr(SchemaSymbols.ATT_FORM,
    DT_FORM,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_ID_N] = new OneAttr(SchemaSymbols.ATT_ID,
    DT_ID,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_ITEMTYPE_N] = new OneAttr(SchemaSymbols.ATT_ITEMTYPE,
    DT_QNAME,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_MAXOCCURS_D] = new OneAttr(SchemaSymbols.ATT_MAXOCCURS,
    DT_MAXOCCURS,
    ATT_OPT_DFLT,
    "1");
  allAttrs[ATT_MAXOCCURS1_D] = new OneAttr(SchemaSymbols.ATT_MAXOCCURS,
    DT_MAXOCCURS1,
    ATT_OPT_DFLT,
    "1");
  allAttrs[ATT_MEMBER_T_N] = new OneAttr(SchemaSymbols.ATT_MEMBERTYPES,
    DT_MEMBERTYPES,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_MINOCCURS_D] = new OneAttr(SchemaSymbols.ATT_MINOCCURS,
    DT_NONNEGINT,
    ATT_OPT_DFLT,
    "1");
  allAttrs[ATT_MINOCCURS1_D] = new OneAttr(SchemaSymbols.ATT_MINOCCURS,
    DT_MINOCCURS1,
    ATT_OPT_DFLT,
    "1");
  allAttrs[ATT_MIXED_D] = new OneAttr(SchemaSymbols.ATT_MIXED,
    DT_BOOLEAN,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_FALSE);
  allAttrs[ATT_MIXED_N] = new OneAttr(SchemaSymbols.ATT_MIXED,
    DT_BOOLEAN,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_NAME_R] = new OneAttr(SchemaSymbols.ATT_NAME,
    DT_NCNAME,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_NAMESPACE_D] = new OneAttr(SchemaSymbols.ATT_NAMESPACE,
    DT_NAMESPACE,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_TWOPOUNDANY);
  allAttrs[ATT_NAMESPACE_N] = new OneAttr(SchemaSymbols.ATT_NAMESPACE,
    DT_ANYURI,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_NILLABLE_D] = new OneAttr(SchemaSymbols.ATT_NILLABLE,
    DT_BOOLEAN,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_FALSE);
  allAttrs[ATT_PROCESS_C_D] = new OneAttr(SchemaSymbols.ATT_PROCESSCONTENTS,
    DT_PROCESSCONTENTS,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_STRICT);
  allAttrs[ATT_PUBLIC_R] = new OneAttr(SchemaSymbols.ATT_PUBLIC,
    DT_PUBLIC,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_REF_R] = new OneAttr(SchemaSymbols.ATT_REF,
    DT_QNAME,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_REFER_R] = new OneAttr(SchemaSymbols.ATT_REFER,
    DT_QNAME,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_SCHEMA_L_R] = new OneAttr(SchemaSymbols.ATT_SCHEMALOCATION,
    DT_ANYURI,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_SCHEMA_L_N] = new OneAttr(SchemaSymbols.ATT_SCHEMALOCATION,
    DT_ANYURI,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_SOURCE_N] = new OneAttr(SchemaSymbols.ATT_SOURCE,
    DT_ANYURI,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_SUBSTITUTION_G_N] = new OneAttr(SchemaSymbols.ATT_SUBSTITUTIONGROUP,
    DT_QNAME,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_SYSTEM_N] = new OneAttr(SchemaSymbols.ATT_SYSTEM,
    DT_ANYURI,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_TARGET_N_N] = new OneAttr(SchemaSymbols.ATT_TARGETNAMESPACE,
    DT_ANYURI,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_TYPE_N] = new OneAttr(SchemaSymbols.ATT_TYPE,
    DT_QNAME,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_USE_D] = new OneAttr(SchemaSymbols.ATT_USE,
    DT_USE,
    ATT_OPT_DFLT,
    SchemaSymbols.ATTVAL_OPTIONAL);
  allAttrs[ATT_VALUE_NNI_N] = new OneAttr(SchemaSymbols.ATT_VALUE,
    DT_NONNEGINT,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_VALUE_STR_N] = new OneAttr(SchemaSymbols.ATT_VALUE,
    DT_STRING,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_VALUE_WS_N] = new OneAttr(SchemaSymbols.ATT_VALUE,
    DT_WHITESPACE,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_VERSION_N] = new OneAttr(SchemaSymbols.ATT_VERSION,
    DT_TOKEN,
    ATT_OPT_NODFLT,
    null);
  allAttrs[ATT_XPATH_R] = new OneAttr(SchemaSymbols.ATT_XPATH,
    DT_XPATH,
    ATT_REQUIRED,
    null);
  allAttrs[ATT_XPATH1_R] = new OneAttr(SchemaSymbols.ATT_XPATH,
    DT_XPATH1,
    ATT_REQUIRED,
    null);

  // step 4: for each element, make a list of possible attributes
  let attrList: JavaHashtable<string, OneAttr>;
  // Object[] attrArray; (declared, never used)
  let oneEle: OneElement;

  // for element "attribute" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // default = string
  attrList.put(SchemaSymbols.ATT_DEFAULT, allAttrs[ATT_DEFAULT_N]);
  // fixed = string
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  // type = QName
  attrList.put(SchemaSymbols.ATT_TYPE, allAttrs[ATT_TYPE_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_ATTRIBUTE, oneEle);

  // for element "attribute" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // default = string
  attrList.put(SchemaSymbols.ATT_DEFAULT, allAttrs[ATT_DEFAULT_N]);
  // fixed = string
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_N]);
  // form = (qualified | unqualified)
  attrList.put(SchemaSymbols.ATT_FORM, allAttrs[ATT_FORM_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  // type = QName
  attrList.put(SchemaSymbols.ATT_TYPE, allAttrs[ATT_TYPE_N]);
  // use = (optional | prohibited | required) : optional
  attrList.put(SchemaSymbols.ATT_USE, allAttrs[ATT_USE_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ATTRIBUTE, oneEle);

  // for element "attribute" - local ref
  attrList = new JavaHashtable<string, OneAttr>();
  // default = string
  attrList.put(SchemaSymbols.ATT_DEFAULT, allAttrs[ATT_DEFAULT_N]);
  // fixed = string
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // ref = QName
  attrList.put(SchemaSymbols.ATT_REF, allAttrs[ATT_REF_R]);
  // use = (optional | prohibited | required) : optional
  attrList.put(SchemaSymbols.ATT_USE, allAttrs[ATT_USE_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_REF + SchemaSymbols.ELT_ATTRIBUTE, oneEle);

  // for element "element" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // abstract = boolean : false
  attrList.put(SchemaSymbols.ATT_ABSTRACT, allAttrs[ATT_ABSTRACT_D]);
  // block = (#all | List of (substitution | extension | restriction | list | union))
  attrList.put(SchemaSymbols.ATT_BLOCK, allAttrs[ATT_BLOCK_N]);
  // default = string
  attrList.put(SchemaSymbols.ATT_DEFAULT, allAttrs[ATT_DEFAULT_N]);
  // final = (#all | List of (extension | restriction))
  attrList.put(SchemaSymbols.ATT_FINAL, allAttrs[ATT_FINAL_N]);
  // fixed = string
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  // nillable = boolean : false
  attrList.put(SchemaSymbols.ATT_NILLABLE, allAttrs[ATT_NILLABLE_D]);
  // substitutionGroup = QName
  attrList.put(SchemaSymbols.ATT_SUBSTITUTIONGROUP, allAttrs[ATT_SUBSTITUTION_G_N]);
  // type = QName
  attrList.put(SchemaSymbols.ATT_TYPE, allAttrs[ATT_TYPE_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_ELEMENT, oneEle);

  // for element "element" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // block = (#all | List of (substitution | extension | restriction | list | union))
  attrList.put(SchemaSymbols.ATT_BLOCK, allAttrs[ATT_BLOCK_N]);
  // default = string
  attrList.put(SchemaSymbols.ATT_DEFAULT, allAttrs[ATT_DEFAULT_N]);
  // fixed = string
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_N]);
  // form = (qualified | unqualified)
  attrList.put(SchemaSymbols.ATT_FORM, allAttrs[ATT_FORM_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // maxOccurs = (nonNegativeInteger | unbounded)  : 1
  attrList.put(SchemaSymbols.ATT_MAXOCCURS, allAttrs[ATT_MAXOCCURS_D]);
  // minOccurs = nonNegativeInteger : 1
  attrList.put(SchemaSymbols.ATT_MINOCCURS, allAttrs[ATT_MINOCCURS_D]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  // nillable = boolean : false
  attrList.put(SchemaSymbols.ATT_NILLABLE, allAttrs[ATT_NILLABLE_D]);
  // type = QName
  attrList.put(SchemaSymbols.ATT_TYPE, allAttrs[ATT_TYPE_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ELEMENT, oneEle);

  // for element "element" - local ref
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // maxOccurs = (nonNegativeInteger | unbounded)  : 1
  attrList.put(SchemaSymbols.ATT_MAXOCCURS, allAttrs[ATT_MAXOCCURS_D]);
  // minOccurs = nonNegativeInteger : 1
  attrList.put(SchemaSymbols.ATT_MINOCCURS, allAttrs[ATT_MINOCCURS_D]);
  // ref = QName
  attrList.put(SchemaSymbols.ATT_REF, allAttrs[ATT_REF_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_REF + SchemaSymbols.ELT_ELEMENT, oneEle);

  // for element "complexType" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // abstract = boolean : false
  attrList.put(SchemaSymbols.ATT_ABSTRACT, allAttrs[ATT_ABSTRACT_D]);
  // block = (#all | List of (extension | restriction))
  attrList.put(SchemaSymbols.ATT_BLOCK, allAttrs[ATT_BLOCK1_N]);
  // final = (#all | List of (extension | restriction))
  attrList.put(SchemaSymbols.ATT_FINAL, allAttrs[ATT_FINAL_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // mixed = boolean : false
  attrList.put(SchemaSymbols.ATT_MIXED, allAttrs[ATT_MIXED_D]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_COMPLEXTYPE, oneEle);

  // for element "complexType" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // mixed = boolean : false
  attrList.put(SchemaSymbols.ATT_MIXED, allAttrs[ATT_MIXED_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_COMPLEXTYPE, oneEle);

  // for element "simpleContent" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_SIMPLECONTENT, oneEle);

  // for element "restriction" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // base = QName
  attrList.put(SchemaSymbols.ATT_BASE, allAttrs[ATT_BASE_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_RESTRICTION, oneEle);

  // for element "extension" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // base = QName
  attrList.put(SchemaSymbols.ATT_BASE, allAttrs[ATT_BASE_R]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_EXTENSION, oneEle);

  // for element "attributeGroup" - local ref
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // ref = QName
  attrList.put(SchemaSymbols.ATT_REF, allAttrs[ATT_REF_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_REF + SchemaSymbols.ELT_ATTRIBUTEGROUP, oneEle);

  // for element "anyAttribute" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // namespace = ((##any | ##other) | List of (anyURI | (##targetNamespace | ##local)) )  : ##any
  attrList.put(SchemaSymbols.ATT_NAMESPACE, allAttrs[ATT_NAMESPACE_D]);
  // processContents = (lax | skip | strict) : strict
  attrList.put(SchemaSymbols.ATT_PROCESSCONTENTS, allAttrs[ATT_PROCESS_C_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ANYATTRIBUTE, oneEle);

  // for element "complexContent" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // mixed = boolean
  attrList.put(SchemaSymbols.ATT_MIXED, allAttrs[ATT_MIXED_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_COMPLEXCONTENT, oneEle);

  // for element "attributeGroup" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_ATTRIBUTEGROUP, oneEle);

  // for element "group" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_GROUP, oneEle);

  // for element "group" - local ref
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // maxOccurs = (nonNegativeInteger | unbounded)  : 1
  attrList.put(SchemaSymbols.ATT_MAXOCCURS, allAttrs[ATT_MAXOCCURS_D]);
  // minOccurs = nonNegativeInteger : 1
  attrList.put(SchemaSymbols.ATT_MINOCCURS, allAttrs[ATT_MINOCCURS_D]);
  // ref = QName
  attrList.put(SchemaSymbols.ATT_REF, allAttrs[ATT_REF_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_REF + SchemaSymbols.ELT_GROUP, oneEle);

  // for element "all" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // maxOccurs = 1 : 1
  attrList.put(SchemaSymbols.ATT_MAXOCCURS, allAttrs[ATT_MAXOCCURS1_D]);
  // minOccurs = (0 | 1) : 1
  attrList.put(SchemaSymbols.ATT_MINOCCURS, allAttrs[ATT_MINOCCURS1_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ALL, oneEle);

  // for element "choice" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // maxOccurs = (nonNegativeInteger | unbounded)  : 1
  attrList.put(SchemaSymbols.ATT_MAXOCCURS, allAttrs[ATT_MAXOCCURS_D]);
  // minOccurs = nonNegativeInteger : 1
  attrList.put(SchemaSymbols.ATT_MINOCCURS, allAttrs[ATT_MINOCCURS_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_CHOICE, oneEle);
  // for element "sequence" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_SEQUENCE, oneEle);

  // for element "any" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // maxOccurs = (nonNegativeInteger | unbounded)  : 1
  attrList.put(SchemaSymbols.ATT_MAXOCCURS, allAttrs[ATT_MAXOCCURS_D]);
  // minOccurs = nonNegativeInteger : 1
  attrList.put(SchemaSymbols.ATT_MINOCCURS, allAttrs[ATT_MINOCCURS_D]);
  // namespace = ((##any | ##other) | List of (anyURI | (##targetNamespace | ##local)) )  : ##any
  attrList.put(SchemaSymbols.ATT_NAMESPACE, allAttrs[ATT_NAMESPACE_D]);
  // processContents = (lax | skip | strict) : strict
  attrList.put(SchemaSymbols.ATT_PROCESSCONTENTS, allAttrs[ATT_PROCESS_C_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ANY, oneEle);

  // for element "unique" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_UNIQUE, oneEle);
  // for element "key" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_KEY, oneEle);

  // for element "keyref" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  // refer = QName
  attrList.put(SchemaSymbols.ATT_REFER, allAttrs[ATT_REFER_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_KEYREF, oneEle);

  // for element "selector" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // xpath = a subset of XPath expression
  attrList.put(SchemaSymbols.ATT_XPATH, allAttrs[ATT_XPATH_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_SELECTOR, oneEle);

  // for element "field" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // xpath = a subset of XPath expression
  attrList.put(SchemaSymbols.ATT_XPATH, allAttrs[ATT_XPATH1_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_FIELD, oneEle);

  // for element "notation" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  // public = A public identifier, per ISO 8879
  attrList.put(SchemaSymbols.ATT_PUBLIC, allAttrs[ATT_PUBLIC_R]);
  // system = anyURI
  attrList.put(SchemaSymbols.ATT_SYSTEM, allAttrs[ATT_SYSTEM_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_NOTATION, oneEle);

  // for element "annotation" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_ANNOTATION, oneEle);
  // for element "annotation" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ANNOTATION, oneEle);

  // for element "appinfo" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // source = anyURI
  attrList.put(SchemaSymbols.ATT_SOURCE, allAttrs[ATT_SOURCE_N]);
  oneEle = new OneElement(attrList, false);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_APPINFO, oneEle);

  // for element "documentation" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // source = anyURI
  attrList.put(SchemaSymbols.ATT_SOURCE, allAttrs[ATT_SOURCE_N]);
  // xml:lang = language ???
  oneEle = new OneElement(attrList, false);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_DOCUMENTATION, oneEle);

  // for element "simpleType" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // final = (#all | (list | union | restriction))
  attrList.put(SchemaSymbols.ATT_FINAL, allAttrs[ATT_FINAL1_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // name = NCName
  attrList.put(SchemaSymbols.ATT_NAME, allAttrs[ATT_NAME_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_SIMPLETYPE, oneEle);

  // for element "simpleType" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // final = (#all | (list | union | restriction))
  attrList.put(SchemaSymbols.ATT_FINAL, allAttrs[ATT_FINAL1_N]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_SIMPLETYPE, oneEle);

  // for element "restriction" - local name
  // already registered for complexType

  // for element "list" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // itemType = QName
  attrList.put(SchemaSymbols.ATT_ITEMTYPE, allAttrs[ATT_ITEMTYPE_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_LIST, oneEle);

  // for element "union" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // memberTypes = List of QName
  attrList.put(SchemaSymbols.ATT_MEMBERTYPES, allAttrs[ATT_MEMBER_T_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_UNION, oneEle);

  // for element "schema" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // attributeFormDefault = (qualified | unqualified) : unqualified
  attrList.put(SchemaSymbols.ATT_ATTRIBUTEFORMDEFAULT, allAttrs[ATT_ATTRIBUTE_FD_D]);
  // blockDefault = (#all | List of (substitution | extension | restriction | list | union))  : ''
  attrList.put(SchemaSymbols.ATT_BLOCKDEFAULT, allAttrs[ATT_BLOCK_D_D]);
  // elementFormDefault = (qualified | unqualified) : unqualified
  attrList.put(SchemaSymbols.ATT_ELEMENTFORMDEFAULT, allAttrs[ATT_ELEMENT_FD_D]);
  // finalDefault = (#all | List of (extension | restriction))  : ''
  attrList.put(SchemaSymbols.ATT_FINALDEFAULT, allAttrs[ATT_FINAL_D_D]);
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // targetNamespace = anyURI
  attrList.put(SchemaSymbols.ATT_TARGETNAMESPACE, allAttrs[ATT_TARGET_N_N]);
  // version = token
  attrList.put(SchemaSymbols.ATT_VERSION, allAttrs[ATT_VERSION_N]);
  // xml:lang = language ???
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_SCHEMA, oneEle);

  // for element "include" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // schemaLocation = anyURI
  attrList.put(SchemaSymbols.ATT_SCHEMALOCATION, allAttrs[ATT_SCHEMA_L_R]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_INCLUDE, oneEle);
  // for element "redefine" - global
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_REDEFINE, oneEle);

  // for element "import" - global
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // namespace = anyURI
  attrList.put(SchemaSymbols.ATT_NAMESPACE, allAttrs[ATT_NAMESPACE_N]);
  // schemaLocation = anyURI
  attrList.put(SchemaSymbols.ATT_SCHEMALOCATION, allAttrs[ATT_SCHEMA_L_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_GLOBAL + SchemaSymbols.ELT_IMPORT, oneEle);

  // for element "length" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // value = nonNegativeInteger
  attrList.put(SchemaSymbols.ATT_VALUE, allAttrs[ATT_VALUE_NNI_N]);
  // fixed = boolean : false
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_LENGTH, oneEle);
  // for element "minLength" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_MINLENGTH, oneEle);
  // for element "maxLength" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_MAXLENGTH, oneEle);
  // for element "totalDigits" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_TOTALDIGITS, oneEle);
  // for element "fractionDigits" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_FRACTIONDIGITS, oneEle);

  // for element "pattern" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // value = string
  attrList.put(SchemaSymbols.ATT_VALUE, allAttrs[ATT_VALUE_STR_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_PATTERN, oneEle);

  // for element "enumeration" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // value = anySimpleType ???
  attrList.put(SchemaSymbols.ATT_VALUE, allAttrs[ATT_VALUE_STR_N]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_ENUMERATION, oneEle);

  // for element "whiteSpace" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // value = preserve | replace | collapse
  attrList.put(SchemaSymbols.ATT_VALUE, allAttrs[ATT_VALUE_WS_N]);
  // fixed = boolean : false
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_WHITESPACE, oneEle);

  // for element "maxInclusive" - local name
  attrList = new JavaHashtable<string, OneAttr>();
  // id = ID
  attrList.put(SchemaSymbols.ATT_ID, allAttrs[ATT_ID_N]);
  // value = anySimpleType ???
  attrList.put(SchemaSymbols.ATT_VALUE, allAttrs[ATT_VALUE_STR_N]);
  // fixed = boolean : false
  attrList.put(SchemaSymbols.ATT_FIXED, allAttrs[ATT_FIXED_D]);
  oneEle = new OneElement(attrList);
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_MAXINCLUSIVE, oneEle);
  // for element "maxExclusive" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_MAXEXCLUSIVE, oneEle);
  // for element "minInclusive" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_MININCLUSIVE, oneEle);
  // for element "minExclusive" - local name
  fEleAttrsMap.put(PRE_LOC_NAME + SchemaSymbols.ELT_MINEXCLUSIVE, oneEle);
}
clinit();

/** catch (InvalidDatatypeValueException e): true when e is one (XercesNotModeled and the like are not) */
function isInvalidDatatypeValue(e: unknown): e is JavaThrowable {
  return e instanceof JavaThrowable && e.isA("InvalidDatatypeValueException");
}

/** One attribute value as checkAttributes stores it: Object[] {value, Boolean isDefault}. */
export type AttrValue = [string | null, boolean];

export class GeneralAttrCheck {
  static readonly ELE_CONTEXT_GLOBAL = ELE_CONTEXT_GLOBAL;
  static readonly ELE_CONTEXT_LOCAL = ELE_CONTEXT_LOCAL;
  static readonly ATT_REQUIRED = ATT_REQUIRED;
  static readonly ATT_OPT_DFLT = ATT_OPT_DFLT;
  static readonly ATT_OPT_NODFLT = ATT_OPT_NODFLT;

  private fIdDefs = new JavaHashtable<string, unknown>();

  // used to store utility reference: error reproter. set via constructor.
  protected fErrorReporter: XMLErrorReporter | null = null;

  // used to store the mapping from processed element to attributes
  protected fProcessedElements = new Map<Element, JavaHashtable<string, AttrValue>>();

  // used to store the mapping from processed element to attributes
  protected fNonSchemaAttrs = new JavaHashtable<string, (string | null)[]>();

  // constructor. Sets fDVRegistry and fErrorReproter
  constructor(er: XMLErrorReporter | null, datatypeRegistry: DatatypeValidatorFactoryImpl) {
    this.fErrorReporter = er;
    // synchronized (getClass())
    if (fExtraDVs[DT_ANYURI] === null) {
      // step 5: register all datatype validators for new types
      datatypeRegistry.expandRegistryToFullSchemaSet();
      // anyURI
      fExtraDVs[DT_ANYURI] = datatypeRegistry.getDatatypeValidator("anyURI");
      // boolean
      fExtraDVs[DT_BOOLEAN] = datatypeRegistry.getDatatypeValidator("boolean");
      // ID
      fExtraDVs[DT_ID] = datatypeRegistry.getDatatypeValidator("ID");
      // nonNegtiveInteger
      fExtraDVs[DT_NONNEGINT] = datatypeRegistry.getDatatypeValidator("nonNegativeInteger");
      // QName
      fExtraDVs[DT_QNAME] = datatypeRegistry.getDatatypeValidator("QName");
      // string
      fExtraDVs[DT_STRING] = datatypeRegistry.getDatatypeValidator("string");
      // token
      fExtraDVs[DT_TOKEN] = datatypeRegistry.getDatatypeValidator("token");
      // NCName
      fExtraDVs[DT_NCNAME] = datatypeRegistry.getDatatypeValidator("NCName");
      // xpath = a subset of XPath expression
      fExtraDVs[DT_XPATH] = fExtraDVs[DT_STRING]!;
      // xpath = a subset of XPath expression
      fExtraDVs[DT_XPATH] = fExtraDVs[DT_STRING]!;
    }
  }

  // check whether the specified element conforms to the attributes restriction
  // @param: element    - which element to check
  // @param: eleContext - the context in which the element is
  // @return: Hashtable - list of attributes and values
  checkAttributes(element: Element | null, eleContext: number): JavaHashtable<string, AttrValue> | null {
    if (element === null)
      return null;

    let attrValues = this.fProcessedElements.get(element) ?? null;
    if (attrValues !== null)
      return attrValues;

    // Get the proper name:
    // G_ for global;
    // LN_ for local + name;
    // LR_ for local + ref;
    const elName = getLocalName(element);
    let name: string;
    if (eleContext === ELE_CONTEXT_GLOBAL) {
      name = PRE_GLOBAL + elName;
    } else {
      if (getAttributeNode(element, SchemaSymbols.ATT_REF) === null)
        name = PRE_LOC_NAME + elName;
      else
        name = PRE_LOC_REF + elName;
    }

    // get desired attribute list of this element
    const oneEle = fEleAttrsMap.get(name);
    if (oneEle === null) {
      this.reportSchemaError(SchemaMessageProvider.Con3X3ElementAppearance, [elName]);
      return null;
    }

    attrValues = new JavaHashtable<string, AttrValue>();
    const attrList = oneEle.attrList;

    // traverse all attributes
    let sattr = null;
    let i = 0;
    while ((sattr = getAttributesItem(element, i++)) !== null) {
      // get the attribute name/value
      const attrName = attrGetName(sattr);
      let attrVal: string | null = attrGetValue(sattr);

      // skip anything starts with x/X m/M l/L ???
      // simply put their values in the return hashtable
      if (attrName.toLowerCase().startsWith("xml")) {
        attrValues.put(attrName, [attrGetValue(sattr), false]);
        continue;
      }

      // for attributes with namespace prefix
      const attrURI = attrGetNamespaceURI(sattr);
      if (attrURI !== null && attrURI.length !== 0) {
        // attributes with schema namespace are not allowed
        // and not allowed on "document" and "appInfo"
        if (attrURI === SchemaSymbols.URI_SCHEMAFORSCHEMA ||
          !oneEle.allowNonSchemaAttr) {
          this.reportSchemaError(SchemaMessageProvider.Con3X3AttributeAppearance, [elName, attrName]);
        } else {
          // for attributes from other namespace
          // store them in a list, and TRY to validate them after
          // schema traversal (because it's "lax")
          attrValues.put(attrName, [attrVal, false]);
          const attrRName = attrURI + "," + attrGetLocalName(sattr);
          let values = this.fNonSchemaAttrs.get(attrRName);
          if (values === null) {
            values = [];
            values.push(attrName);
            values.push(elName);
            values.push(attrVal);
            this.fNonSchemaAttrs.put(attrRName, values);
          } else {
            values.push(elName);
            values.push(attrVal);
          }
        }
        continue;
      }

      // check whether this attribute is allowed
      const oneAttr = attrList.get(attrName);
      if (oneAttr === null) {
        this.reportSchemaError(SchemaMessageProvider.Con3X3AttributeAppearance, [elName, attrName]);
        continue;
      }

      // check the value against the datatype
      try {
        // no checking on string needs to be done here.
        // no checking on xpath needs to be done here.
        // xpath values are validated in xpath parser
        if (oneAttr.dvIndex >= 0) {
          if (oneAttr.dvIndex !== DT_STRING &&
            oneAttr.dvIndex !== DT_XPATH &&
            oneAttr.dvIndex !== DT_XPATH1) {
            const dv = fExtraDVs[oneAttr.dvIndex] ?? npe("GeneralAttrCheck.fExtraDVs[" + oneAttr.dvIndex + "]");
            if (dv instanceof IDDatatypeValidator) {
              dv.validate(attrVal, this.fIdDefs);
            } else {
              dv.validate(attrVal, null);
            }
          }
          attrValues.put(attrName, [attrVal, false]);
        } else {
          attrVal = this.validate(attrName, attrVal, oneAttr.dvIndex);
          // a null value is Hashtable.put's NullPointerException only for the key; the Object[] holds it
          attrValues.put(attrName, [attrVal, false]);
        }
      } catch (ide) {
        if (!isInvalidDatatypeValue(ide)) throw ide;
        // ide.getLocalizedMessage() is getMessage()
        this.reportSchemaError(SchemaMessageProvider.Con3X3AttributeInvalidValue, [elName, attrName, ide.javaMessage]);
      }
    }

    // traverse all required attributes
    const reqAttrs = oneEle.attrArray;
    for (i = 0; i < reqAttrs.length; i++) {
      const oneAttr = reqAttrs[i]!;

      // if the attribute appreared, skip to the next one
      if (getAttributeNode(element, oneAttr.name) !== null)
        continue;

      // if the attribute is required, report an error
      if (oneAttr.optdflt === ATT_REQUIRED) {
        this.reportSchemaError(SchemaMessageProvider.Con3X3AttributeMustAppear, [elName, oneAttr.name]);
      }
      // if the attribute is optional with default value, apply it
      else if (oneAttr.optdflt === ATT_OPT_DFLT) {
        attrValues.put(oneAttr.name, [oneAttr.dfltValue, true]);
      }
    }

    this.fProcessedElements.set(element, attrValues);

    return attrValues;
  }

  private validate(_attr: string, value: string | null, dvIndex: number): string | null {
    let choice: number;

    if (value === null)
      return null;

    switch (dvIndex) {
      case DT_BLOCK:
        // block = (#all | List of (substitution | extension | restriction | list | union))
        choice = 0;
        if (value === SchemaSymbols.ATTVAL_POUNDALL) {
          choice = SchemaSymbols.SUBSTITUTION | SchemaSymbols.EXTENSION |
            SchemaSymbols.RESTRICTION | SchemaSymbols.LIST |
            SchemaSymbols.UNION;
        } else {
          for (const token of stringTokens(value, " ")) {
            if (token === SchemaSymbols.ATTVAL_SUBSTITUTION) {
              choice |= SchemaSymbols.SUBSTITUTION;
            } else if (token === SchemaSymbols.ATTVAL_EXTENSION) {
              choice |= SchemaSymbols.EXTENSION;
            } else if (token === SchemaSymbols.ATTVAL_RESTRICTION) {
              choice |= SchemaSymbols.RESTRICTION;
            } else if (token === SchemaSymbols.ELT_LIST) {
              choice |= SchemaSymbols.LIST;
            } else if (token === SchemaSymbols.ELT_UNION) {
              choice |= SchemaSymbols.RESTRICTION;
            } else {
              throw new InvalidDatatypeValueException("the value '" + value + "' must match (#all | List of (substitution | extension | restriction | list | union))");
            }
          }
        }
        //???            value = Integer.toString(choice);
        break;
      case DT_BLOCK1:
      case DT_FINAL:
        // block = (#all | List of (extension | restriction))
        // final = (#all | List of (extension | restriction))
        choice = 0;
        if (value === SchemaSymbols.ATTVAL_POUNDALL) {
          choice = SchemaSymbols.EXTENSION | SchemaSymbols.RESTRICTION;
        } else {
          for (const token of stringTokens(value, " ")) {
            if (token === SchemaSymbols.ATTVAL_EXTENSION) {
              choice |= SchemaSymbols.EXTENSION;
            } else if (token === SchemaSymbols.ATTVAL_RESTRICTION) {
              choice |= SchemaSymbols.RESTRICTION;
            } else {
              throw new InvalidDatatypeValueException("the value '" + value + "' must match (#all | List of (extension | restriction))");
            }
          }
        }
        //???            value = Integer.toString(choice);
        break;
      case DT_FINAL1:
        // final = (#all | (list | union | restriction))
        choice = 0;
        if (value === SchemaSymbols.ATTVAL_POUNDALL) {
          choice = SchemaSymbols.RESTRICTION | SchemaSymbols.LIST |
            SchemaSymbols.UNION;
        } else if (value === SchemaSymbols.ELT_LIST) {
          choice = SchemaSymbols.LIST;
        } else if (value === SchemaSymbols.ELT_UNION) {
          choice = SchemaSymbols.UNION;
        } else if (value === SchemaSymbols.ATTVAL_RESTRICTION) {
          choice = SchemaSymbols.RESTRICTION;
        } else {
          throw new InvalidDatatypeValueException("the value '" + value + "' must match (#all | (list | union | restriction))");
        }
        //???            value = Integer.toString(choice);
        break;
      case DT_FORM:
        // form = (qualified | unqualified)
        if (value !== SchemaSymbols.ATTVAL_QUALIFIED &&
          value !== SchemaSymbols.ATTVAL_UNQUALIFIED) {
          throw new InvalidDatatypeValueException("the value '" + value + "' must match (qualified | unqualified)");
        }
        break;
      case DT_MAXOCCURS:
        // maxOccurs = (nonNegativeInteger | unbounded)
        if (value !== "unbounded") {
          try {
            (fExtraDVs[DT_NONNEGINT] ?? npe("GeneralAttrCheck.fExtraDVs[DT_NONNEGINT]")).validate(value, null);
          } catch (ide) {
            if (!isInvalidDatatypeValue(ide)) throw ide;
            throw new InvalidDatatypeValueException("the value '" + value + "' must match (nonNegativeInteger | unbounded)");
          }
        }
        break;
      case DT_MAXOCCURS1:
        // maxOccurs = 1
        if (value !== "1")
          throw new InvalidDatatypeValueException("the value '" + value + "' must be '1'");
        break;
      case DT_MEMBERTYPES:
        // memberTypes = List of QName
        try {
          for (const token of stringTokens(value, " ")) {
            (fExtraDVs[DT_QNAME] ?? npe("GeneralAttrCheck.fExtraDVs[DT_QNAME]")).validate(token, null);
          }
        } catch (ide) {
          if (!isInvalidDatatypeValue(ide)) throw ide;
          throw new InvalidDatatypeValueException("the value '" + value + "' must match (List of QName)");
        }
        break;
      case DT_MINOCCURS1:
        // minOccurs = (0 | 1)
        if (value !== "0" && value !== "1")
          throw new InvalidDatatypeValueException("the value '" + value + "' must be '0' or '1'");
        break;
      case DT_NAMESPACE:
        // namespace = ((##any | ##other) | List of (anyURI | (##targetNamespace | ##local)) )
        if (value !== SchemaSymbols.ATTVAL_TWOPOUNDANY &&
          value !== SchemaSymbols.ATTVAL_TWOPOUNDOTHER) {
          const t = stringTokens(value, " ");
          try {
            for (const token of t) {
              if (token !== SchemaSymbols.ATTVAL_TWOPOUNDTARGETNS &&
                token !== SchemaSymbols.ATTVAL_TWOPOUNDLOCAL) {
                (fExtraDVs[DT_ANYURI] ?? npe("GeneralAttrCheck.fExtraDVs[DT_ANYURI]")).validate(token, null);
              }
            }
          } catch (ide) {
            if (!isInvalidDatatypeValue(ide)) throw ide;
            throw new InvalidDatatypeValueException("the value '" + value + "' must match ((##any | ##other) | List of (anyURI | (##targetNamespace | ##local)) )");
          }
        }
        break;
      case DT_PROCESSCONTENTS:
        // processContents = (lax | skip | strict)
        if (value !== SchemaSymbols.ATTVAL_SKIP &&
          value !== SchemaSymbols.ATTVAL_LAX &&
          value !== SchemaSymbols.ATTVAL_STRICT) {
          throw new InvalidDatatypeValueException("the value '" + value + "' must match (lax | skip | strict)");
        }
        break;
      case DT_PUBLIC:
        // public = A public identifier, per ISO 8879 ???
        (fExtraDVs[DT_TOKEN] ?? npe("GeneralAttrCheck.fExtraDVs[DT_TOKEN]")).validate(value, null);
        break;
      case DT_USE:
        // use = (optional | prohibited | required)
        if (value !== SchemaSymbols.ATTVAL_OPTIONAL &&
          value !== SchemaSymbols.ATTVAL_PROHIBITED &&
          value !== SchemaSymbols.ATTVAL_REQUIRED) {
          throw new InvalidDatatypeValueException("the value '" + value + "' must match (optional | prohibited | required)");
        }
        break;
      case DT_WHITESPACE:
        // value = preserve | replace | collapse
        if (value !== SchemaSymbols.ATT_PRESERVE &&
          value !== SchemaSymbols.ATT_REPLACE &&
          value !== SchemaSymbols.ATT_COLLAPSE) {
          throw new InvalidDatatypeValueException("the value '" + value + "' must match (preserve | replace | collapse)");
        }
        break;
    }

    return value;
  }

  // report an error. copied from TraverseSchema
  private reportSchemaError(major: number, args: readonly (string | null)[]): void {
    if (this.fErrorReporter === null) {
      // System.out.println("__TraverseSchemaError__ : " + fgMessageKeys[major]) and each argument
      throw new XercesNotModeled("GeneralAttrCheck.reportSchemaError with no error reporter (prints to System.out)");
    } else {
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(),
        SCHEMA_DOMAIN,
        major,
        SchemaMessageProvider.MSG_NONE,
        args,
        EH.ERRORTYPE_RECOVERABLE_ERROR);
    }
  }

  // validate attriubtes from non-schema namespaces
  checkNonSchemaAttributes(grammarResolver: GrammarResolverImpl): void {
    // for all attributes
    for (const attrRName of this.fNonSchemaAttrs.keys()) {
      // get name, uri, localpart
      const attrURI = attrRName.substring(0, attrRName.indexOf(","));
      const attrLocal = attrRName.substring(attrRName.indexOf(",") + 1);
      // find associated grammar
      const grammar = grammarResolver.getGrammar(attrURI);
      if (grammar === null || !(grammar instanceof SchemaGrammar))
        continue;
      const sGrammar = grammar;
      // then get all top-level attributes from that grammar
      const attrRegistry = sGrammar.getAttributeDeclRegistry();
      if (attrRegistry === null)
        continue;
      // and get the datatype validator, if there is one
      const tempAttrDecl = attrRegistry.get(attrLocal);
      if (tempAttrDecl === null)
        continue;
      const dv = tempAttrDecl.datatypeValidator;
      if (dv === null)
        continue;

      // get all values appeared with this attribute name
      const values = this.fNonSchemaAttrs.get(attrRName) ?? npe("GeneralAttrCheck.fNonSchemaAttrs");
      const attrName = values[0]!;
      // for each of the values
      const count = values.length;
      for (let i = 1; i < count; i += 2) {
        // normalize it according to the whiteSpace facet
        const elName = values[i]!;
        // attrVal = normalize((String)values.elementAt(i+1), dv.getWSFacet()): normalize is not translated
        // (never run). What would follow: dv.validate(attrVal, null), and on InvalidDatatypeValueException
        // reportSchemaError(Con3X3AttributeInvalidValue, {elName, attrName, ide.getLocalizedMessage()}).
        throw new XercesNotModeled("GeneralAttrCheck.normalize (validating non-schema attribute " + attrName + " on <" + elName + "> against " + attrRName + ")");
      }
    }
  }
}
