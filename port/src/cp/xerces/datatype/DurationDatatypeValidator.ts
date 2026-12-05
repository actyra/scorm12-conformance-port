/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DurationDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the static DATETIMES table and DurationDatatypeValidator() (super(), then the fDuration
 * field initializer). The three-argument constructor is not translated (DatatypeValidatorFactoryImpl's
 * reflection table throws XercesNotModeled for it); parse, compareDates, dateToString and the other
 * methods never ran and are left out (DateTimeValidator's validate and compare throw XercesNotModeled).
 */
import { DateTimeValidator } from "./DateTimeValidator.ts";

const Z = 0x5a; // 'Z'

export class DurationDatatypeValidator extends DateTimeValidator {
  /**
   * order-relation on duration is a partial order. The dates below are used to for comparison of 2
   * durations, based on the fact that duration x and y is x<=y iff s+x<=s+y (see 3.2.6 duration W3C
   * schema datatype specs). The dates are in format: {CCYY,MM,DD, H, S, M, MS, timezone}
   */
  private static readonly DATETIMES: readonly (readonly number[])[] = [
    [1696, 9, 1, 0, 0, 0, 0, Z],
    [1697, 2, 1, 0, 0, 0, 0, Z],
    [1903, 3, 1, 0, 0, 0, 0, Z],
    [1903, 7, 1, 0, 0, 0, 0, Z],
  ];

  private fDuration: Int32Array[] | null = null;

  constructor() {
    super();
  }
}
