/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DateTimeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: DateTimeValidator() (super(null, null, false)) and initializeValues. The three-argument
 * constructor is not translated (DatatypeValidatorFactoryImpl's reflection table throws XercesNotModeled
 * for every date/time type). Every other method (validate, compare, parse and the date arithmetic, the
 * facet set/get methods, assignAdditionalFacets, compareValues, setEnumeration ...) never ran: the ones a
 * caller can reach through the DatatypeValidator interface or the superclass constructor throw
 * XercesNotModeled, the rest are left out.
 *
 * The fields initializeValues sets have no initializer in the Java and are set while the superclass
 * constructor runs (initializeValues is called from AbstractNumericFacetValidator's constructor). A TS
 * field declaration would reset them after super() returns, so they are `declare`d.
 */
import { AbstractNumericFacetValidator } from "./AbstractNumericFacetValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export abstract class DateTimeValidator extends AbstractNumericFacetValidator {
  // define constants
  protected static readonly CY = 0;
  protected static readonly M = 1;
  protected static readonly D = 2;
  protected static readonly h = 3;
  protected static readonly m = 4;
  protected static readonly s = 5;
  protected static readonly ms = 6;
  protected static readonly utc = 7;
  protected static readonly hh = 0;
  protected static readonly mm = 1;

  // comparison
  protected static readonly LESS_THAN = -1;
  protected static readonly EQUAL = 0;
  protected static readonly GREATER_THAN = 1;

  /** CCYY, MM, DD, h, m, s, ms + timeZone */
  protected static readonly TOTAL_SIZE = 8;

  /** date obj size for gMonth datatype (without time zone): --09-- */
  protected static readonly MONTH_SIZE = 6;

  /** date obj must have at least 6 chars after year (without time zone): "-MM-DD" */
  private static readonly YEARMONTH_SIZE = 7;

  // define constants to be used in assigning default values for all date/time excluding duration
  protected static readonly YEAR = 2000;
  protected static readonly MONTH = 1;
  protected static readonly DAY = 15;

  /** obj to store timeZone for date/time object excluding duration */
  declare protected timeZone: Int32Array;

  /** size of enumeration if any */
  declare protected fEnumSize: number;

  /** size of string buffer */
  declare protected fEnd: number;
  declare protected fStart: number;

  /** storage for string value of date/time object (a StringBuffer) */
  declare protected fBuffer: string;

  /** {CY, M, D, h, m, s, ms, utc} */
  declare protected fDateValue: Int32Array;
  declare private fTempDate: Int32Array;

  /** error message buffer (a StringBuffer) */
  declare protected message: string;

  constructor() {
    super(null, null, false); // Native, No Facets defined, Restriction
    if (this.fEnumSize === undefined) this.fEnumSize = 0;
  }

  protected override initializeValues(): void {
    this.fDateValue = new Int32Array(DateTimeValidator.TOTAL_SIZE);
    this.fTempDate = new Int32Array(DateTimeValidator.TOTAL_SIZE);
    this.fEnd = 30;
    this.fStart = 0;
    // new StringBuffer(TOTAL_SIZE) / new StringBuffer(fEnd): empty buffers (the capacity is not observable)
    this.message = "";
    this.fBuffer = "";
    this.timeZone = new Int32Array(2);
  }

  validate(_content: string | null, _state: unknown): unknown {
    return notModeled("DateTimeValidator.validate");
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("DateTimeValidator.compare");
  }

  protected assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("DateTimeValidator.assignAdditionalFacets");
  }

  protected compareValues(_value1: unknown, _value2: unknown): number {
    return notModeled("DateTimeValidator.compareValues");
  }

  protected setMaxInclusive(_value: string): void {
    notModeled("DateTimeValidator.setMaxInclusive");
  }

  protected setMinInclusive(_value: string): void {
    notModeled("DateTimeValidator.setMinInclusive");
  }

  protected setMaxExclusive(_value: string): void {
    notModeled("DateTimeValidator.setMaxExclusive");
  }

  protected setMinExclusive(_value: string): void {
    notModeled("DateTimeValidator.setMinExclusive");
  }

  protected setEnumeration(_enumeration: string[]): void {
    notModeled("DateTimeValidator.setEnumeration");
  }

  protected getMaxInclusive(_isBase: boolean): string | null {
    return notModeled("DateTimeValidator.getMaxInclusive");
  }

  protected getMinInclusive(_isBase: boolean): string | null {
    return notModeled("DateTimeValidator.getMinInclusive");
  }

  protected getMaxExclusive(_isBase: boolean): string | null {
    return notModeled("DateTimeValidator.getMaxExclusive");
  }

  protected getMinExclusive(_isBase: boolean): string | null {
    return notModeled("DateTimeValidator.getMinExclusive");
  }
}
