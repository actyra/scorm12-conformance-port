/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/TraverseSchema.java:
 * the public inner class ComplexTypeInfo and the CT_* flag constants), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * In Java this is a non-static inner class of TraverseSchema; nothing in it uses the
 * enclosing instance, so the constructor takes no outer TraverseSchema. The CT_* constants are
 * private statics of TraverseSchema in Java; they are exported here for TraverseSchema's use.
 * Left out (never run on the corpus): setIsAbstractType.
 */
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";

export const CT_IS_ABSTRACT = 1;
export const CT_CONTAINS_ATTR_TYPE_ID = 2;
/** indicates that the declaration was traversed as opposed to processed due to a forward reference */
export const CT_DECL_SEEN = 4;

export class ComplexTypeInfo {
  typeName: string | null = null;

  baseDataTypeValidator: DatatypeValidator | null = null;
  baseComplexTypeInfo: ComplexTypeInfo | null = null;

  derivedBy = 0;
  blockSet = 0;
  finalSet = 0;

  miscFlags = 0;

  scopeDefined = -1;

  contentType = 0;
  contentSpecHandle = -1;
  templateElementIndex = -1;
  attlistHead = -1;
  datatypeValidator: DatatypeValidator | null = null;

  isAbstractType(): boolean {
    return (this.miscFlags & CT_IS_ABSTRACT) !== 0;
  }
  containsAttrTypeID(): boolean {
    return (this.miscFlags & CT_CONTAINS_ATTR_TYPE_ID) !== 0;
  }
  declSeen(): boolean {
    return (this.miscFlags & CT_DECL_SEEN) !== 0;
  }

  setContainsAttrTypeID(): void {
    this.miscFlags |= CT_CONTAINS_ATTR_TYPE_ID;
  }
  setDeclSeen(): void {
    this.miscFlags |= CT_DECL_SEEN;
  }
}
