/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/XMLAttributeDecl.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The attribute declaration "struct". The two Java constructors, XMLAttributeDecl() (clear()) and
 * XMLAttributeDecl(XMLAttributeDecl) (setValues(copy)), are one constructor with an optional argument.
 * Left out: hashCode and equals (Object identity, as in JS).
 */
import { QName } from "../CharDataChunk.ts";
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";

export class XMLAttributeDecl {
  static readonly TYPE_CDATA = 0;
  static readonly TYPE_ENTITY = 1;
  static readonly TYPE_ENUMERATION = 2;
  static readonly TYPE_ID = 3;
  static readonly TYPE_IDREF = 4;
  static readonly TYPE_NMTOKEN = 5;
  static readonly TYPE_NOTATION = 6;
  static readonly TYPE_SIMPLE = 7;
  static readonly TYPE_ANY_ANY = 8;
  static readonly TYPE_ANY_OTHER = 9;
  static readonly TYPE_ANY_LIST = 11;

  static readonly DEFAULT_TYPE_IMPLIED = 1;
  static readonly DEFAULT_TYPE_REQUIRED = 2;
  static readonly DEFAULT_TYPE_PROHIBITED = 4;
  static readonly DEFAULT_TYPE_DEFAULT = 8;
  static readonly DEFAULT_TYPE_FIXED = 16;
  static readonly DEFAULT_TYPE_REQUIRED_AND_FIXED = XMLAttributeDecl.DEFAULT_TYPE_REQUIRED | XMLAttributeDecl.DEFAULT_TYPE_FIXED;

  static readonly USE_TYPE_OPTIONAL = XMLAttributeDecl.DEFAULT_TYPE_IMPLIED;
  static readonly USE_TYPE_REQUIRED = XMLAttributeDecl.DEFAULT_TYPE_REQUIRED;
  static readonly USE_TYPE_PROHIBITED = XMLAttributeDecl.DEFAULT_TYPE_PROHIBITED;
  static readonly VALUE_CONSTRAINT_DEFAULT = XMLAttributeDecl.DEFAULT_TYPE_DEFAULT;
  static readonly VALUE_CONSTRAINT_FIXED = XMLAttributeDecl.DEFAULT_TYPE_FIXED;

  static readonly PROCESSCONTENTS_STRICT = 1024;
  static readonly PROCESSCONTENTS_LAX = 2048;
  static readonly PROCESSCONTENTS_SKIP = 4096;

  name: QName = new QName();
  datatypeValidator: DatatypeValidator | null = null;
  type = -1;
  list = false;
  enumeration = -1;
  defaultType = XMLAttributeDecl.DEFAULT_TYPE_IMPLIED;
  defaultValue: string | null = null;

  /** XMLAttributeDecl() or XMLAttributeDecl(XMLAttributeDecl attributeDecl) */
  constructor(attributeDecl?: XMLAttributeDecl) {
    if (attributeDecl === undefined) this.clear();
    else this.setValues(attributeDecl);
  }

  clear(): void {
    this.name.clear();
    this.datatypeValidator = null;
    this.type = -1;
    this.list = false;
    this.enumeration = -1;
    this.defaultType = XMLAttributeDecl.DEFAULT_TYPE_IMPLIED;
    this.defaultValue = null;
  }

  setValues(attributeDecl: XMLAttributeDecl): void {
    this.name.setQName(attributeDecl.name);
    this.datatypeValidator = attributeDecl.datatypeValidator;
    this.type = attributeDecl.type;
    this.list = attributeDecl.list;
    this.enumeration = attributeDecl.enumeration;
    this.defaultType = attributeDecl.defaultType;
    this.defaultValue = attributeDecl.defaultValue;
  }
}
