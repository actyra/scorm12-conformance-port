/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DatatypeValidator.java
 * and src/org/apache/xerces/validators/datatype/StateMessageDatatype.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The validate() state argument is a java.lang.Object in the Java: here a StateMessageDatatype, an
 * Object[] (an array), a JavaHashtable, or null, as the callers pass them.
 */

export const FACET_LENGTH = 0x1 << 0;
export const FACET_MINLENGTH = 0x1 << 1;
export const FACET_MAXLENGTH = 0x1 << 2;
export const FACET_PATTERN = 0x1 << 3;
export const FACET_ENUMERATION = 0x1 << 4;
export const FACET_MAXINCLUSIVE = 0x1 << 5;
export const FACET_MAXEXCLUSIVE = 0x1 << 6;
export const FACET_MININCLUSIVE = 0x1 << 7;
export const FACET_MINEXCLUSIVE = 0x1 << 8;
export const FACET_TOTALDIGITS = 0x1 << 9;
export const FACET_FRACTIONDIGITS = 0x1 << 10;
export const FACET_ENCODING = 0x1 << 11;
export const FACET_DURATION = 0x1 << 12;
export const FACET_PERIOD = 0x1 << 13;
export const FACET_WHITESPACE = 0x1 << 14;
export const FACET_FIXED = "fixed";

export const PRESERVE = 0;
export const REPLACE = 1;
export const COLLAPSE = 2;

/** org.apache.xerces.validators.datatype.StateMessageDatatype */
export interface StateMessageDatatype {
  getDatatypeObject(): unknown;
  setDatatypeObject(data: unknown): void;
  getDatatypeState(): number;
}

/** org.apache.xerces.validators.datatype.DatatypeValidator */
export interface DatatypeValidator {
  /** throws InvalidDatatypeValueException (a JavaThrowable whose isA("InvalidDatatypeValueException")) */
  validate(content: string | null, state: unknown): unknown;
  getWSFacet(): number;
  getBaseValidator(): DatatypeValidator | null;
  compare(value1: string | null, value2: string | null): number;
}
