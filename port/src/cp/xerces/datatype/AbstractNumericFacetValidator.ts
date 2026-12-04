/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/AbstractNumericFacetValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the constructor (the no-argument one is this(null, null, false): one TS constructor with
 * optional parameters), initializeValues and the hooks with an empty body (inheritAdditionalFacets,
 * checkBaseFacetConstraints, checkFacetConstraints); the abstract methods stay abstract.
 *
 * The facet values are Objects in the Java (BigDecimal, Double, int[] ...): `unknown` here, handed to
 * the subclass's compareValues and get* methods as they are.
 */
import { AbstractDatatypeValidator, castShort, castString, castVector } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import {
  FACET_ENUMERATION, FACET_FIXED, FACET_MAXEXCLUSIVE, FACET_MAXINCLUSIVE, FACET_MINEXCLUSIVE, FACET_MININCLUSIVE, FACET_PATTERN,
} from "./DatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import * as DM from "../DatatypeMessagesData.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { RegularExpression } from "../regex/RegularExpression.ts";
import { JavaThrowable, throwJava, type JavaHashtable } from "../java.ts";

export abstract class AbstractNumericFacetValidator extends AbstractDatatypeValidator {
  protected fEnumeration: unknown[] | null = null;
  protected fMaxInclusive: unknown = null;
  protected fMaxExclusive: unknown = null;
  protected fMinInclusive: unknown = null;
  protected fMinExclusive: unknown = null;

  protected static readonly INDETERMINATE = 2;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super();
    this.fBaseValidator = base;

    // list types are handled by ListDatatypeValidator, we do nothing here.
    if (derivedByList) return;
    this.initializeValues();
    // Set Facets if any defined
    if (facets !== null) {
      let result: number; // result of comparison
      let enumeration: string[] | null = null;
      for (const key of facets.keys()) {
        let value: string | null = null;
        try {
          if (key === SchemaSymbols.ELT_PATTERN) {
            this.fFacetsDefined |= FACET_PATTERN;
            this.fPattern = castString(facets.get(key));
            if (this.fPattern !== null) this.fRegex = new RegularExpression(this.fPattern, "X");
          } else if (key === SchemaSymbols.ELT_ENUMERATION) {
            enumeration = castVector(facets.get(key));
            this.fFacetsDefined |= FACET_ENUMERATION;
          } else if (key === SchemaSymbols.ELT_MAXINCLUSIVE) {
            value = castString(facets.get(key));
            this.fFacetsDefined |= FACET_MAXINCLUSIVE;
            this.setMaxInclusive(value);
          } else if (key === SchemaSymbols.ELT_MAXEXCLUSIVE) {
            value = castString(facets.get(key));
            this.fFacetsDefined |= FACET_MAXEXCLUSIVE;
            this.setMaxExclusive(value);
          } else if (key === SchemaSymbols.ELT_MININCLUSIVE) {
            value = castString(facets.get(key));
            this.fFacetsDefined |= FACET_MININCLUSIVE;
            this.setMinInclusive(value);
          } else if (key === SchemaSymbols.ELT_MINEXCLUSIVE) {
            value = castString(facets.get(key));
            this.fFacetsDefined |= FACET_MINEXCLUSIVE;
            this.setMinExclusive(value);
          } else if (key === FACET_FIXED) {
            // fixed flags
            this.fFlags = castShort(facets.get(key));
          } else {
            this.assignAdditionalFacets(key, facets);
          }
        } catch (ex) {
          if (!(ex instanceof JavaThrowable && ex.isA("Exception"))) throw ex;
          if (value === null) {
            // invalid facet error
            throw new InvalidDatatypeFacetException(ex.javaMessage);
          } else {
            throw new InvalidDatatypeFacetException(this.getErrorString(DM.ILLEGAL_FACET_VALUE, DM.MSG_NONE, [value, key]));
          }
        }
      }

      if (this.fFacetsDefined !== 0) {
        // check 4.3.8.c1 error: maxInclusive + maxExclusive
        if ((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && (this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
          throw new InvalidDatatypeFacetException("It is an error for both maxInclusive and maxExclusive to be specified for the same datatype.");
        }
        // check 4.3.9.c1 error: minInclusive + minExclusive
        if ((this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0 && (this.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
          throw new InvalidDatatypeFacetException("It is an error for both minInclusive and minExclusive to be specified for the same datatype.");
        }

        // check 4.3.7.c1 must: minInclusive <= maxInclusive
        if ((this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0 && (this.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
          result = this.compareValues(this.fMinInclusive, this.fMaxInclusive);
          if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
            throw new InvalidDatatypeFacetException(
              "minInclusive value ='" + this.getMinInclusive(false) + "'must be <= maxInclusive value ='" + this.getMaxInclusive(false) + "'. ",
            );
          }
        }
        // check 4.3.8.c2 must: minExclusive <= maxExclusive ??? minExclusive < maxExclusive
        if ((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && (this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) {
          result = this.compareValues(this.fMinExclusive, this.fMaxExclusive);
          if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
            throw new InvalidDatatypeFacetException(
              "minExclusive value ='" + this.getMinExclusive(false) + "'must be <= maxExclusive value ='" + this.getMaxExclusive(false) + "'. ",
            );
          }
        }
        // check 4.3.9.c2 must: minExclusive < maxInclusive
        if ((this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0 && (this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) {
          if (this.compareValues(this.fMinExclusive, this.fMaxInclusive) !== -1) {
            throw new InvalidDatatypeFacetException(
              "minExclusive value ='" + this.getMinExclusive(false) + "'must be > maxInclusive value ='" + this.getMaxInclusive(false) + "'. ",
            );
          }
        }
        // check 4.3.10.c1 must: minInclusive < maxExclusive
        if ((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && (this.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
          if (this.compareValues(this.fMinInclusive, this.fMaxExclusive) !== -1) {
            throw new InvalidDatatypeFacetException(
              "minInclusive value ='" + this.getMinInclusive(false) + "'must be < maxExclusive value ='" + this.getMaxExclusive(false) + "'. ",
            );
          }
        }
        this.checkFacetConstraints();
      }

      if (base !== null) {
        if (!(base instanceof AbstractNumericFacetValidator)) throwJava("ClassCastException", "AbstractNumericFacetValidator");
        const numBase: AbstractNumericFacetValidator = base;
        if (this.fFacetsDefined !== 0) {
          // maxInclusive > base.maxInclusive
          // maxInclusive >= base.maxExclusive
          // maxInclusive < base.minInclusive
          // maxInclusive <= base.minExclusive
          if ((this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
            if ((numBase.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
              result = this.compareValues(this.fMaxInclusive, numBase.fMaxInclusive);
              if ((numBase.fFlags & FACET_MAXINCLUSIVE) !== 0 && result !== 0) {
                throw new InvalidDatatypeFacetException(
                  "maxInclusive value = '" + this.getMaxInclusive(false) + "' must be equal to base.maxInclusive value = '" + this.getMaxInclusive(true) +
                    "' with attribute {fixed} = true",
                );
              }
              if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "maxInclusive value ='" + this.getMaxInclusive(false) + "' must be <= base.maxInclusive value ='" + this.getMaxInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && this.compareValues(this.fMaxInclusive, numBase.fMaxExclusive) !== -1) {
              throw new InvalidDatatypeFacetException(
                "maxInclusive value ='" + this.getMaxInclusive(false) + "' must be < base.maxExclusive value ='" + this.getMaxExclusive(true) + "'.",
              );
            }
            if ((numBase.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
              result = this.compareValues(this.fMaxInclusive, numBase.fMinInclusive);
              if (result === -1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "maxInclusive value ='" + this.getMaxInclusive(false) + "' must be >= base.minInclusive value ='" + this.getMinInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0 && this.compareValues(this.fMaxInclusive, numBase.fMinExclusive) !== 1) {
              throw new InvalidDatatypeFacetException(
                "maxInclusive value ='" + this.getMaxInclusive(false) + "' must be > base.minExclusive value ='" + this.getMinExclusive(true) + "'.",
              );
            }
          }

          // maxExclusive > base.maxExclusive
          // maxExclusive > base.maxInclusive
          // maxExclusive <= base.minInclusive
          // maxExclusive <= base.minExclusive
          if ((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0) {
            if ((numBase.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0) {
              result = this.compareValues(this.fMaxExclusive, numBase.fMaxExclusive);
              if ((numBase.fFlags & FACET_MAXEXCLUSIVE) !== 0 && result !== 0) {
                throw new InvalidDatatypeFacetException(
                  "maxExclusive value = '" + this.getMaxExclusive(false) + "' must be equal to base.maxExclusive value = '" + this.getMaxExclusive(true) +
                    "' with attribute {fixed} = true",
                );
              }
              if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "maxExclusive value ='" + this.getMaxExclusive(false) + "' must be < base.maxExclusive value ='" + this.getMaxExclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
              result = this.compareValues(this.fMaxExclusive, numBase.fMaxInclusive);
              if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "maxExclusive value ='" + this.getMaxExclusive(false) + "' must be <= base.maxInclusive value ='" + this.getMaxInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0 && this.compareValues(this.fMaxExclusive, numBase.fMinExclusive) !== 1) {
              throw new InvalidDatatypeFacetException(
                "maxExclusive value ='" + this.getMaxExclusive(false) + "' must be > base.minExclusive value ='" + this.getMinExclusive(true) + "'.",
              );
            }
            if ((numBase.fFacetsDefined & FACET_MININCLUSIVE) !== 0 && this.compareValues(this.fMaxExclusive, numBase.fMinInclusive) !== 1) {
              throw new InvalidDatatypeFacetException(
                "maxExclusive value ='" + this.getMaxExclusive(false) + "' must be > base.minInclusive value ='" + this.getMinInclusive(true) + "'.",
              );
            }
          }

          // minExclusive < base.minExclusive
          // minExclusive > base.maxInclusive ??? minExclusive >= base.maxInclusive
          // minExclusive < base.minInclusive
          // minExclusive >= base.maxExclusive
          if ((this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) {
            if ((numBase.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) {
              result = this.compareValues(this.fMinExclusive, numBase.fMinExclusive);
              if ((numBase.fFlags & FACET_MINEXCLUSIVE) !== 0 && result !== 0) {
                throw new InvalidDatatypeFacetException(
                  "minExclusive value = '" + this.getMinExclusive(false) + "' must be equal to base.minExclusive value = '" + this.getMinExclusive(true) +
                    "' with attribute {fixed} = true",
                );
              }
              if (result === -1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "minExclusive value ='" + this.getMinExclusive(false) + "' must be >= base.minExclusive value ='" + this.getMinExclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
              result = this.compareValues(this.fMinExclusive, numBase.fMaxInclusive);
              if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "minExclusive value ='" + this.getMinExclusive(false) + "' must be <= base.maxInclusive value ='" + this.getMaxInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
              result = this.compareValues(this.fMinExclusive, numBase.fMinInclusive);
              if (result === -1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "minExclusive value ='" + this.getMinExclusive(false) + "' must be >= base.minInclusive value ='" + this.getMinInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && this.compareValues(this.fMinExclusive, numBase.fMaxExclusive) !== -1) {
              throw new InvalidDatatypeFacetException(
                "minExclusive value ='" + this.getMinExclusive(false) + "' must be < base.maxExclusive value ='" + this.getMaxExclusive(true) + "'.",
              );
            }
          }

          // minInclusive < base.minInclusive
          // minInclusive > base.maxInclusive
          // minInclusive <= base.minExclusive
          // minInclusive >= base.maxExclusive
          if ((this.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
            if ((numBase.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
              result = this.compareValues(this.fMinInclusive, numBase.fMinInclusive);
              if ((numBase.fFlags & FACET_MININCLUSIVE) !== 0 && result !== 0) {
                throw new InvalidDatatypeFacetException(
                  "minInclusive value = '" + this.getMinInclusive(false) + "' must be equal to base.minInclusive value = '" + this.getMinInclusive(true) +
                    "' with attribute {fixed} = true",
                );
              }
              if (result === -1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "minInclusive value ='" + this.getMinInclusive(false) + "' must be >= base.minInclusive value ='" + this.getMinInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
              result = this.compareValues(this.fMinInclusive, numBase.fMaxInclusive);
              if (result === 1 || result === AbstractNumericFacetValidator.INDETERMINATE) {
                throw new InvalidDatatypeFacetException(
                  "minInclusive value ='" + this.getMinInclusive(false) + "' must be <= base.maxInclusive value ='" + this.getMaxInclusive(true) + "'.",
                );
              }
            }
            if ((numBase.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0 && this.compareValues(this.fMinInclusive, numBase.fMinExclusive) !== 1) {
              throw new InvalidDatatypeFacetException(
                "minInclusive value ='" + this.getMinInclusive(false) + "' must be > base.minExclusive value ='" + this.getMinExclusive(true) + "'.",
              );
            }
            if ((numBase.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && this.compareValues(this.fMinInclusive, numBase.fMaxExclusive) !== -1) {
              throw new InvalidDatatypeFacetException(
                "minInclusive value ='" + this.getMinInclusive(false) + "' must be < base.maxExclusive value ='" + this.getMaxExclusive(true) + "'.",
              );
            }
          }
          this.checkBaseFacetConstraints();
        }
        // check question error: fractionDigits > base.fractionDigits ???
        // check question error: fractionDigits > base.totalDigits ???
        // check question error: totalDigits conflicts with bounds ???

        // inherit enumeration
        if ((this.fFacetsDefined & FACET_ENUMERATION) === 0 && (numBase.fFacetsDefined & FACET_ENUMERATION) !== 0) {
          this.fFacetsDefined |= FACET_ENUMERATION;
          this.fEnumeration = numBase.fEnumeration;
        }
        // inherit maxExclusive
        if ((numBase.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0 && !((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0) && !((this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0)) {
          this.fFacetsDefined |= FACET_MAXEXCLUSIVE;
          this.fMaxExclusive = numBase.fMaxExclusive;
        }
        // inherit maxInclusive
        if ((numBase.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0 && !((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0) && !((this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0)) {
          this.fFacetsDefined |= FACET_MAXINCLUSIVE;
          this.fMaxInclusive = numBase.fMaxInclusive;
        }
        // inherit minExclusive
        if ((numBase.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0 && !((this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) && !((this.fFacetsDefined & FACET_MININCLUSIVE) !== 0)) {
          this.fFacetsDefined |= FACET_MINEXCLUSIVE;
          this.fMinExclusive = numBase.fMinExclusive;
        }
        // inherit minExclusive
        if ((numBase.fFacetsDefined & FACET_MININCLUSIVE) !== 0 && !((this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) && !((this.fFacetsDefined & FACET_MININCLUSIVE) !== 0)) {
          this.fFacetsDefined |= FACET_MININCLUSIVE;
          this.fMinInclusive = numBase.fMinInclusive;
        }

        this.inheritAdditionalFacets();

        // inherit fixed values
        this.fFlags |= numBase.fFlags;

        // check 4.3.5.c0 must: enumeration values from the value space of base
        if ((this.fFacetsDefined & FACET_ENUMERATION) !== 0) {
          if (enumeration !== null) {
            try {
              this.setEnumeration(enumeration);
            } catch (idve) {
              if (!(idve instanceof JavaThrowable && idve.isA("Exception"))) throw idve;
              throw new InvalidDatatypeFacetException(idve.javaMessage);
            }
          }
        }
      }
    } // End of Facet setup
  }

  /** Compares values in value space of give datatype */
  protected abstract compareValues(value1: unknown, value2: unknown): number;

  // set* functions used to set facets values
  protected abstract setMaxInclusive(value: string): void;
  protected abstract setMinInclusive(value: string): void;
  protected abstract setMaxExclusive(value: string): void;
  protected abstract setMinExclusive(value: string): void;
  /** throws InvalidDatatypeValueException */
  protected abstract setEnumeration(enumeration: string[]): void;

  // get* functions used to output error messages
  protected abstract getMaxInclusive(isBase: boolean): string | null;
  protected abstract getMinInclusive(isBase: boolean): string | null;
  protected abstract getMaxExclusive(isBase: boolean): string | null;
  protected abstract getMinExclusive(isBase: boolean): string | null;

  /** date/times need to initialize structure objects */
  protected initializeValues(): void {}

  /** decimal has fractionDigits and totalDigits facets; all other datatypes throw InvalidDatatypeFacetException */
  protected abstract assignAdditionalFacets(key: string, facets: JavaHashtable<string, unknown>): void;

  /** decimal needs to inherit totalDigits and fractionDigits */
  protected inheritAdditionalFacets(): void {}

  /** decimal needs to check constraints on totalDigits and fractionDigits; the check is done against fBaseValidator */
  protected checkBaseFacetConstraints(): void {}

  /** decimal needs to check constraints on totalDigits and fractionDigits */
  protected checkFacetConstraints(): void {}
}
