/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/MonthDayDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The gMonthDay validator. Translated: MonthDayDatatypeValidator() (super()). The three-argument constructor is not
 * translated (DatatypeValidatorFactoryImpl's reflection table throws XercesNotModeled for it); parse,
 * dateToString and the other methods never ran and are left out (DateTimeValidator's validate and
 * compare throw XercesNotModeled).
 */
import { DateTimeValidator } from "./DateTimeValidator.ts";

export class MonthDayDatatypeValidator extends DateTimeValidator {
  private static readonly MONTHDAY_SIZE = 7;

  constructor() {
    super();
  }
}
