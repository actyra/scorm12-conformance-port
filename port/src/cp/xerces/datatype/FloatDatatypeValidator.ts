/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/FloatDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: both constructors (the no-argument one is this(null, null, false): one TS constructor
 * with optional parameters). Every other method never ran and throws XercesNotModeled: compare,
 * assignAdditionalFacets, compareValues, the set and get facet methods, setEnumeration, checkContent
 * (so validate is not modeled). Left out: getInvalidFacetMsg, fValueOf, enumCheck, compareFloats
 * (private or reached only through the methods above).
 */
import { AbstractNumericValidator } from "./AbstractNumericValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export class FloatDatatypeValidator extends AbstractNumericValidator {
  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("FloatDatatypeValidator.compare");
  }

  protected assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("FloatDatatypeValidator.assignAdditionalFacets");
  }

  protected compareValues(_value1: unknown, _value2: unknown): number {
    return notModeled("FloatDatatypeValidator.compareValues");
  }

  protected setMaxInclusive(_value: string): void {
    notModeled("FloatDatatypeValidator.setMaxInclusive");
  }

  protected setMinInclusive(_value: string): void {
    notModeled("FloatDatatypeValidator.setMinInclusive");
  }

  protected setMaxExclusive(_value: string): void {
    notModeled("FloatDatatypeValidator.setMaxExclusive");
  }

  protected setMinExclusive(_value: string): void {
    notModeled("FloatDatatypeValidator.setMinExclusive");
  }

  protected setEnumeration(_enumeration: string[]): void {
    notModeled("FloatDatatypeValidator.setEnumeration");
  }

  protected getMaxInclusive(_isBase: boolean): string | null {
    return notModeled("FloatDatatypeValidator.getMaxInclusive");
  }

  protected getMinInclusive(_isBase: boolean): string | null {
    return notModeled("FloatDatatypeValidator.getMinInclusive");
  }

  protected getMaxExclusive(_isBase: boolean): string | null {
    return notModeled("FloatDatatypeValidator.getMaxExclusive");
  }

  protected getMinExclusive(_isBase: boolean): string | null {
    return notModeled("FloatDatatypeValidator.getMinExclusive");
  }

  protected checkContent(_content: string | null, _state: unknown, _enumeration: string[] | null, _asBase: boolean): void {
    notModeled("FloatDatatypeValidator.checkContent");
  }
}
