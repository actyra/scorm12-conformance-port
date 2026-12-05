/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/Base64BinaryDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: Base64BinaryDatatypeValidator() (super(null, null, false)). The three-argument
 * constructor is not translated (DatatypeValidatorFactoryImpl's reflection table throws
 * XercesNotModeled for it); assignAdditionalFacets, checkValueSpace, getLength and compare never ran and
 * throw XercesNotModeled.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export class Base64BinaryDatatypeValidator extends AbstractStringValidator {
  constructor() {
    super(null, null, false); // Native, No Facets defined, Restriction
  }

  protected override assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("Base64BinaryDatatypeValidator.assignAdditionalFacets");
  }

  protected override checkValueSpace(_content: string | null): void {
    notModeled("Base64BinaryDatatypeValidator.checkValueSpace");
  }

  protected override getLength(_content: string | null): number {
    return notModeled("Base64BinaryDatatypeValidator.getLength");
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("Base64BinaryDatatypeValidator.compare");
  }
}
