/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DecimalDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: both constructors (the no-argument one is this(null, null, false): one TS constructor
 * with optional parameters), inheritAdditionalFacets, checkFacetConstraints, checkBaseFacetConstraints,
 * assignAdditionalFacets, compareValues, setMaxInclusive, setMinInclusive, getMinInclusive,
 * checkContent, stripPlusIfPresent. java.math.BigDecimal is JavaBigDecimal.
 *
 * Never run, throwing XercesNotModeled: compare, setMaxExclusive, setMinExclusive, setEnumeration,
 * getMaxInclusive, getMaxExclusive, getMinExclusive, enumCheck. So validating against a type with a
 * maxInclusive bound (long, int, short, byte, the unsigned types, nonPositiveInteger,
 * negativeInteger, or a schema's own) reaches getMaxInclusive in boundsCheck and is not modeled.
 *
 * fTotalDigits and fFractionDigits have no initializer in the Java, so the values assignAdditionalFacets
 * and inheritAdditionalFacets store while the superclass constructor runs survive. A TS field declaration
 * would reset them after super() returns, so they are `declare`d and given Java's default 0 after super()
 * only when nothing set them.
 */
import { AbstractNumericValidator } from "./AbstractNumericValidator.ts";
import { castString, notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { FACET_FRACTIONDIGITS, FACET_PATTERN, FACET_TOTALDIGITS } from "./DatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import { JavaBigDecimal, javaParseInt } from "./JavaBigDecimal.ts";
import * as DM from "../DatatypeMessagesData.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { JavaThrowable, throwJava, type JavaHashtable } from "../java.ts";

/** (BigDecimal) value */
function castBigDecimal(v: unknown): JavaBigDecimal {
  if (v === null || v === undefined) throwJava("NullPointerException", "BigDecimal");
  if (!(v instanceof JavaBigDecimal)) throwJava("ClassCastException", "java.math.BigDecimal");
  return v;
}

export class DecimalDatatypeValidator extends AbstractNumericValidator {
  declare protected fTotalDigits: number;
  declare protected fFractionDigits: number;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
    if (this.fTotalDigits === undefined) this.fTotalDigits = 0;
    if (this.fFractionDigits === undefined) this.fFractionDigits = 0;
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("DecimalDatatypeValidator.compare");
  }

  /** ((DecimalDatatypeValidator)fBaseValidator) */
  private decimalBase(): DecimalDatatypeValidator {
    if (!(this.fBaseValidator instanceof DecimalDatatypeValidator)) {
      if (this.fBaseValidator === null) throwJava("NullPointerException", "fBaseValidator");
      throwJava("ClassCastException", "DecimalDatatypeValidator");
    }
    return this.fBaseValidator;
  }

  protected override inheritAdditionalFacets(): void {
    // inherit totalDigits
    if ((this.decimalBase().fFacetsDefined & FACET_TOTALDIGITS) !== 0 && !((this.fFacetsDefined & FACET_TOTALDIGITS) !== 0)) {
      this.fFacetsDefined |= FACET_TOTALDIGITS;
      this.fTotalDigits = this.decimalBase().fTotalDigits;
    }
    // inherit fractionDigits
    if ((this.decimalBase().fFacetsDefined & FACET_FRACTIONDIGITS) !== 0 && !((this.fFacetsDefined & FACET_FRACTIONDIGITS) !== 0)) {
      this.fFacetsDefined |= FACET_FRACTIONDIGITS;
      this.fFractionDigits = this.decimalBase().fFractionDigits;
    }
  }

  protected override checkFacetConstraints(): void {
    // check 4.3.12.c1 must: fractionDigits <= totalDigits
    if ((this.fFacetsDefined & FACET_FRACTIONDIGITS) !== 0 && (this.fFacetsDefined & FACET_TOTALDIGITS) !== 0) {
      if (this.fFractionDigits > this.fTotalDigits) {
        throw new InvalidDatatypeFacetException("fractionDigits value ='" + this.fFractionDigits + "'must be <= totalDigits value ='" + this.fTotalDigits + "'. ");
      }
    }
  }

  protected override checkBaseFacetConstraints(): void {
    // check 4.3.11.c1 error: totalDigits > base.totalDigits
    if ((this.fFacetsDefined & FACET_TOTALDIGITS) !== 0) {
      if ((this.decimalBase().fFacetsDefined & FACET_TOTALDIGITS) !== 0) {
        if ((this.decimalBase().fFlags & FACET_TOTALDIGITS) !== 0 && this.fTotalDigits !== this.decimalBase().fTotalDigits) {
          throw new InvalidDatatypeFacetException(
            "totalDigits value = '" + this.fTotalDigits + "' must be equal to base.totalDigits value = '" + this.decimalBase().fTotalDigits +
              "' with attribute {fixed} = true",
          );
        }
        if (this.fTotalDigits > this.decimalBase().fTotalDigits) {
          throw new InvalidDatatypeFacetException(
            "totalDigits value ='" + this.fTotalDigits + "' must be <= base.totalDigits value ='" + this.decimalBase().fTotalDigits + "'.",
          );
        }
      }
    }
    // check fixed value for fractionDigits
    if ((this.fFacetsDefined & FACET_FRACTIONDIGITS) !== 0) {
      if ((this.decimalBase().fFacetsDefined & FACET_FRACTIONDIGITS) !== 0) {
        if ((this.decimalBase().fFlags & FACET_FRACTIONDIGITS) !== 0 && this.fFractionDigits !== this.decimalBase().fFractionDigits) {
          throw new InvalidDatatypeFacetException(
            "fractionDigits value = '" + this.fFractionDigits + "' must be equal to base.fractionDigits value = '" + this.decimalBase().fFractionDigits +
              "' with attribute {fixed} = true",
          );
        }
      }
    }
  }

  protected override assignAdditionalFacets(key: string, facets: JavaHashtable<string, unknown>): void {
    let value: string | null = null;
    try {
      if (key === SchemaSymbols.ELT_TOTALDIGITS) {
        value = castString(facets.get(key));
        this.fFacetsDefined |= FACET_TOTALDIGITS;
        this.fTotalDigits = javaParseInt(value);
        // check 4.3.11.c0 must: totalDigits > 0
        if (this.fTotalDigits <= 0) throw new InvalidDatatypeFacetException("totalDigits value '" + this.fTotalDigits + "' must be a positiveInteger.");
      } else if (key === SchemaSymbols.ELT_FRACTIONDIGITS) {
        value = castString(facets.get(key));
        this.fFacetsDefined |= FACET_FRACTIONDIGITS;
        this.fFractionDigits = javaParseInt(value);
        // check 4.3.12.c0 must: fractionDigits > 0
        if (this.fFractionDigits < 0) throw new InvalidDatatypeFacetException("fractionDigits value '" + this.fFractionDigits + "' must be a positiveInteger.");
      } else {
        throw new InvalidDatatypeFacetException(this.getErrorString(DM.ILLEGAL_DECIMAL_FACET, DM.MSG_NONE, [value, key]));
      }
    } catch (ex) {
      if (!(ex instanceof JavaThrowable && ex.isA("Exception"))) throw ex;
      throw new InvalidDatatypeFacetException(this.getErrorString(DM.ILLEGAL_FACET_VALUE, DM.MSG_NONE, [value, key]));
    }
  }

  protected compareValues(value1: unknown, value2: unknown): number {
    return castBigDecimal(value1).compareTo(castBigDecimal(value2));
  }

  protected setMaxInclusive(value: string): void {
    this.fMaxInclusive = JavaBigDecimal.create_S(DecimalDatatypeValidator.stripPlusIfPresent(value));
  }

  protected setMinInclusive(value: string): void {
    this.fMinInclusive = JavaBigDecimal.create_S(DecimalDatatypeValidator.stripPlusIfPresent(value));
  }

  protected setMaxExclusive(_value: string): void {
    notModeled("DecimalDatatypeValidator.setMaxExclusive");
  }

  protected setMinExclusive(_value: string): void {
    notModeled("DecimalDatatypeValidator.setMinExclusive");
  }

  protected setEnumeration(_enumeration: string[]): void {
    notModeled("DecimalDatatypeValidator.setEnumeration");
  }

  protected getMaxInclusive(_isBase: boolean): string | null {
    return notModeled("DecimalDatatypeValidator.getMaxInclusive");
  }

  protected getMinInclusive(isBase: boolean): string | null {
    return isBase ? castBigDecimal(this.decimalBase().fMinInclusive).toString() : castBigDecimal(this.fMinInclusive).toString();
  }

  protected getMaxExclusive(_isBase: boolean): string | null {
    return notModeled("DecimalDatatypeValidator.getMaxExclusive");
  }

  protected getMinExclusive(_isBase: boolean): string | null {
    return notModeled("DecimalDatatypeValidator.getMinExclusive");
  }

  protected checkContent(content: string | null, state: unknown, enumeration: string[] | null, asBase: boolean): void {
    // validate against parent type if any
    if (this.fBaseValidator !== null) {
      // validate content as a base type
      this.decimalBase().checkContent(content, state, enumeration, true);
    }

    // we check pattern first
    if ((this.fFacetsDefined & FACET_PATTERN) !== 0) {
      if (this.fRegex === null || this.fRegex.matches(content) === false) {
        // fRegex.getPattern(): RegularExpression.getPattern is not in the translated regex API
        if (this.fRegex === null) throwJava("NullPointerException", "fRegex.getPattern()");
        notModeled("DecimalDatatypeValidator.checkContent pattern failure (RegularExpression.getPattern)");
      }
    }

    // if this is a base validator, we only need to check pattern facet
    // all other facet were inherited by the derived type
    if (asBase) return;

    let d: JavaBigDecimal; // Is content a Decimal
    try {
      if (content === null) throwJava("NullPointerException", "stripPlusIfPresent(null)");
      d = JavaBigDecimal.create_S(DecimalDatatypeValidator.stripPlusIfPresent(content));
    } catch (nfe) {
      if (!(nfe instanceof JavaThrowable && nfe.isA("Exception"))) throw nfe;
      throw new InvalidDatatypeValueException(this.getErrorString(DM.NOT_DECIMAL, DM.MSG_NONE, ["'" + content + "'"]));
    }

    if (enumeration !== null) {
      // the call was made from List or Union
      const size = enumeration.length;
      const enumDecimal: JavaBigDecimal[] = new Array<JavaBigDecimal>(size);
      let i = 0;
      try {
        for (; i < size; i++) enumDecimal[i] = JavaBigDecimal.create_S(DecimalDatatypeValidator.stripPlusIfPresent(castString(enumeration[i])));
      } catch (nfe) {
        if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
        throw new InvalidDatatypeValueException(this.getErrorString(DM.INVALID_ENUM_VALUE, DM.MSG_NONE, [enumeration[i]!]));
      }
      this.enumCheck(d, enumDecimal);
    }

    if ((this.fFacetsDefined & FACET_FRACTIONDIGITS) !== 0) {
      if (d.scale() > this.fFractionDigits) {
        throw new InvalidDatatypeValueException(
          this.getErrorString(DM.FRACTION_EXCEEDED, DM.MSG_NONE, ["'" + content + "'" + " with fractionDigits = '" + d.scale() + "'", "'" + this.fFractionDigits + "'"]),
        );
      }
    }
    if ((this.fFacetsDefined & FACET_TOTALDIGITS) !== 0) {
      const totalDigits = d.movePointRight(d.scale()).toString().length - (d.signum() < 0 ? 1 : 0); // account for minus sign
      if (totalDigits > this.fTotalDigits) {
        throw new InvalidDatatypeValueException(
          this.getErrorString(DM.TOTALDIGITS_EXCEEDED, DM.MSG_NONE, ["'" + content + "'" + " with totalDigits = '" + totalDigits + "'", "'" + this.fTotalDigits + "'"]),
        );
      }
    }
    this.boundsCheck(d);
    if (this.fEnumeration !== null) this.enumCheck(d, this.fEnumeration as JavaBigDecimal[]);

    return;
  }

  private enumCheck(_v: JavaBigDecimal, _enum: JavaBigDecimal[]): void {
    notModeled("DecimalDatatypeValidator.enumCheck");
  }

  /**
   * This class deals with a bug in BigDecimal class present up to version 1.1.2. 1.1.3 knows how to deal
   * with the + sign. This method strips the first '+' if it found alone such as +33434.344. If we find +-
   * then nothing happens we just return the string passed.
   */
  private static stripPlusIfPresent(value: string): string {
    let strippedPlus = value;

    if (value.length >= 2 && value.charCodeAt(0) === 0x2b && value.charCodeAt(1) !== 0x2d) {
      strippedPlus = value.substring(1);
    }
    return strippedPlus;
  }
}
