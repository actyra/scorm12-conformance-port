/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DayDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The gDay validator. Translated: DayDatatypeValidator() (super()). The three-argument constructor is not
 * translated (DatatypeValidatorFactoryImpl's reflection table throws XercesNotModeled for it); parse,
 * dateToString and the other methods never ran and are left out (DateTimeValidator's validate and
 * compare throw XercesNotModeled).
 */
import { DateTimeValidator } from "./DateTimeValidator.ts";

export class DayDatatypeValidator extends DateTimeValidator {
  private static readonly DAY_SIZE = 5;

  constructor() {
    super();
  }
}
