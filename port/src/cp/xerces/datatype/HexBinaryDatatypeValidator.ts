/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/HexBinaryDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: HexBinaryDatatypeValidator() (super(null, null, false)). The three-argument constructor
 * is not translated (DatatypeValidatorFactoryImpl's reflection table throws XercesNotModeled for it);
 * assignAdditionalFacets, checkValueSpace, getLength and compare never ran and throw XercesNotModeled.
 * Left out: clone.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export class HexBinaryDatatypeValidator extends AbstractStringValidator {
  constructor() {
    super(null, null, false); // Native, No Facets defined, Restriction
  }

  protected override assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("HexBinaryDatatypeValidator.assignAdditionalFacets");
  }

  protected override checkValueSpace(_content: string | null): void {
    notModeled("HexBinaryDatatypeValidator.checkValueSpace");
  }

  protected override getLength(_content: string | null): number {
    return notModeled("HexBinaryDatatypeValidator.getLength");
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("HexBinaryDatatypeValidator.compare");
  }
}
