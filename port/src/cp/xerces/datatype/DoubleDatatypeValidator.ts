/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DoubleDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: both constructors (the no-argument one is this(null, null, false): one TS constructor
 * with optional parameters). Every other method never ran and throws XercesNotModeled: compare,
 * assignAdditionalFacets, compareValues, the set and get facet methods, setEnumeration, checkContent
 * (so validate is not modeled). Left out: checkContentEnum, getInvalidFacetMsg, dValueOf, enumCheck,
 * compareDoubles (private or reached only through the methods above).
 */
import { AbstractNumericValidator } from "./AbstractNumericValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export class DoubleDatatypeValidator extends AbstractNumericValidator {
  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("DoubleDatatypeValidator.compare");
  }

  protected assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("DoubleDatatypeValidator.assignAdditionalFacets");
  }

  protected compareValues(_value1: unknown, _value2: unknown): number {
    return notModeled("DoubleDatatypeValidator.compareValues");
  }

  protected setMaxInclusive(_value: string): void {
    notModeled("DoubleDatatypeValidator.setMaxInclusive");
  }

  protected setMinInclusive(_value: string): void {
    notModeled("DoubleDatatypeValidator.setMinInclusive");
  }

  protected setMaxExclusive(_value: string): void {
    notModeled("DoubleDatatypeValidator.setMaxExclusive");
  }

  protected setMinExclusive(_value: string): void {
    notModeled("DoubleDatatypeValidator.setMinExclusive");
  }

  protected setEnumeration(_enumeration: string[]): void {
    notModeled("DoubleDatatypeValidator.setEnumeration");
  }

  protected getMaxInclusive(_isBase: boolean): string | null {
    return notModeled("DoubleDatatypeValidator.getMaxInclusive");
  }

  protected getMinInclusive(_isBase: boolean): string | null {
    return notModeled("DoubleDatatypeValidator.getMinInclusive");
  }

  protected getMaxExclusive(_isBase: boolean): string | null {
    return notModeled("DoubleDatatypeValidator.getMaxExclusive");
  }

  protected getMinExclusive(_isBase: boolean): string | null {
    return notModeled("DoubleDatatypeValidator.getMinExclusive");
  }

  protected checkContent(_content: string | null, _state: unknown, _enumeration: string[] | null, _asBase: boolean): void {
    notModeled("DoubleDatatypeValidator.checkContent");
  }
}
