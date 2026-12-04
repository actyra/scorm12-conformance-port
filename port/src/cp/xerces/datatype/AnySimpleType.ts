/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/AnySimpleType.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: AnySimpleType() (an empty body). AnySimpleType(DatatypeValidator, Hashtable, boolean),
 * validate, compare and getWSFacet never ran: the three methods throw XercesNotModeled; the
 * three-argument constructor is not translated (DatatypeValidatorFactoryImpl's reflection table throws
 * XercesNotModeled for it). Left out: clone.
 */
import { AbstractDatatypeValidator, notModeled } from "./AbstractDatatypeValidator.ts";

export class AnySimpleType extends AbstractDatatypeValidator {
  constructor() {
    super();
  }

  validate(_content: string | null, _state: unknown): unknown {
    return notModeled("AnySimpleType.validate");
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("AnySimpleType.compare");
  }

  override getWSFacet(): number {
    return notModeled("AnySimpleType.getWSFacet");
  }
}
