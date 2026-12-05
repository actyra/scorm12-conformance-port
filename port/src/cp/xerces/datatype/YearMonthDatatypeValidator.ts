/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/YearMonthDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The gYearMonth validator. Translated: YearMonthDatatypeValidator() (super()). The three-argument constructor is not
 * translated (DatatypeValidatorFactoryImpl's reflection table throws XercesNotModeled for it); parse,
 * dateToString and the other methods never ran and are left out (DateTimeValidator's validate and
 * compare throw XercesNotModeled).
 */
import { DateTimeValidator } from "./DateTimeValidator.ts";

export class YearMonthDatatypeValidator extends DateTimeValidator {
  constructor() {
    super();
  }
}
