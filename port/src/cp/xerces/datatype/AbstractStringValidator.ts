/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/AbstractStringValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the constructor (the no-argument one is this(null, null, false), so one TS constructor
 * with optional trailing parameters is exactly equivalent), inheritAdditionalFacets,
 * checkBaseFacetConstraints, derivationList, validate, checkContent, getLength, checkValueSpace,
 * setTokenType, validateToken. Left out: clone (never run).
 *
 * Facets arrive as a JavaHashtable: values are String, a Vector (string[]) for enumeration, and a Short
 * (number) for the "fixed" flags. The Java compares the key with FACET_SPECIAL_TOKEN and the token types
 * with their constants by reference (==); every such String comes from these constants, so === on the
 * value is the same test.
 */
import { AbstractDatatypeValidator, castShort, castString, castVector } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { FACET_ENUMERATION, FACET_FIXED, FACET_LENGTH, FACET_MAXLENGTH, FACET_MINLENGTH, FACET_PATTERN } from "./DatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import { javaParseInt } from "./JavaBigDecimal.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { RegularExpression } from "../regex/RegularExpression.ts";
import * as XMLCharacterProperties from "../XMLCharacterProperties.ts";
import { JavaThrowable, throwJava, vectorToString, type JavaHashtable } from "../java.ts";

export abstract class AbstractStringValidator extends AbstractDatatypeValidator {
  protected fLength = 0;
  protected fMaxLength = 2147483647;
  protected fMinLength = 0;
  protected fEnumeration: string[] | null = null;

  /** _dummy_ facet for which special token parser to use */
  static readonly FACET_SPECIAL_TOKEN = "specialToken";
  static readonly SPECIAL_TOKEN_NONE = "NONE";
  static readonly SPECIAL_TOKEN_NMTOKEN = "NMTOKEN";
  static readonly SPECIAL_TOKEN_NAME = "Name";
  static readonly SPECIAL_TOKEN_IDNAME = "ID(Name)";
  static readonly SPECIAL_TOKEN_IDREFNAME = "IDREF(Name)";
  static readonly SPECIAL_TOKEN_NCNAME = "NCName";
  static readonly SPECIAL_TOKEN_IDNCNAME = "ID(NCName)";
  static readonly SPECIAL_TOKEN_IDREFNCNAME = "IDREF(NCName)";
  static readonly SPECIAL_TOKEN_ENTITY = "ENTITY(NCName)";

  /** flags special token parser */
  protected fTokenType: string = AbstractStringValidator.SPECIAL_TOKEN_NONE;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super();
    // Set base type
    this.fBaseValidator = base;

    if (this.derivationList(derivedByList)) return;
    // Set Facets if any defined
    if (facets !== null) {
      for (const key of facets.keys()) {
        if (key === SchemaSymbols.ELT_LENGTH) {
          this.fFacetsDefined |= FACET_LENGTH;
          const lengthValue = castString(facets.get(key));
          try {
            this.fLength = javaParseInt(lengthValue);
          } catch (nfe) {
            if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
            throw new InvalidDatatypeFacetException("Length value '" + lengthValue + "' is invalid.");
          }
          // check 4.3.1.c0 must: length >= 0
          if (this.fLength < 0) throw new InvalidDatatypeFacetException("Length value '" + lengthValue + "'  must be a nonNegativeInteger.");
        } else if (key === SchemaSymbols.ELT_MINLENGTH) {
          this.fFacetsDefined |= FACET_MINLENGTH;
          const minLengthValue = castString(facets.get(key));
          try {
            this.fMinLength = javaParseInt(minLengthValue);
          } catch (nfe) {
            if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
            throw new InvalidDatatypeFacetException("minLength value '" + minLengthValue + "' is invalid.");
          }
          // check 4.3.2.c0 must: minLength >= 0
          if (this.fMinLength < 0) throw new InvalidDatatypeFacetException("minLength value '" + minLengthValue + "'  must be a nonNegativeInteger.");
        } else if (key === SchemaSymbols.ELT_MAXLENGTH) {
          this.fFacetsDefined |= FACET_MAXLENGTH;
          const maxLengthValue = castString(facets.get(key));
          try {
            this.fMaxLength = javaParseInt(maxLengthValue);
          } catch (nfe) {
            if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
            throw new InvalidDatatypeFacetException("maxLength value '" + maxLengthValue + "' is invalid.");
          }
          // check 4.3.3.c0 must: maxLength >= 0
          if (this.fMaxLength < 0) throw new InvalidDatatypeFacetException("maxLength value '" + maxLengthValue + "'  must be a nonNegativeInteger.");
        } else if (key === SchemaSymbols.ELT_PATTERN) {
          this.fFacetsDefined |= FACET_PATTERN;
          this.fPattern = castString(facets.get(key));
          if (this.fPattern !== null) this.fRegex = new RegularExpression(this.fPattern, "X");
        } else if (key === SchemaSymbols.ELT_ENUMERATION) {
          this.fEnumeration = castVector(facets.get(key));
          this.fFacetsDefined |= FACET_ENUMERATION;
        } else if (key === FACET_FIXED) {
          // fixed flags
          this.fFlags = castShort(facets.get(key));
        } else if (key === AbstractStringValidator.FACET_SPECIAL_TOKEN) {
          // special token parser
          this.setTokenType(castString(facets.get(key)));
        } else {
          this.assignAdditionalFacets(key, facets);
        }
      }

      if (base !== null) {
        // check 4.3.5.c0 must: enumeration values from the value space of base
        if ((this.fFacetsDefined & FACET_ENUMERATION) !== 0 && this.fEnumeration !== null) {
          let i = 0;
          try {
            for (; i < this.fEnumeration.length; i++) {
              if (!(base instanceof AbstractStringValidator)) throwJava("ClassCastException", "AbstractStringValidator");
              base.checkContent(castString(this.fEnumeration[i]), null, false);
            }
          } catch (idve) {
            if (!(idve instanceof JavaThrowable && idve.isA("Exception"))) throw idve;
            throw new InvalidDatatypeFacetException("Value of enumeration = '" + this.fEnumeration[i] + "' must be from the value space of base.");
          }
        }
      }

      // check 4.3.1.c1 error: length & (maxLength | minLength)
      if ((this.fFacetsDefined & FACET_LENGTH) !== 0) {
        if ((this.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
          throw new InvalidDatatypeFacetException("It is an error for both length and maxLength to be members of facets.");
        } else if ((this.fFacetsDefined & FACET_MINLENGTH) !== 0) {
          throw new InvalidDatatypeFacetException("It is an error for both length and minLength to be members of facets.");
        }
      }

      // check 4.3.2.c1 must: minLength <= maxLength
      if ((this.fFacetsDefined & (FACET_MINLENGTH | FACET_MAXLENGTH)) !== 0) {
        if (this.fMinLength > this.fMaxLength) {
          throw new InvalidDatatypeFacetException("Value of minLength = '" + this.fMinLength + "'must be <= the value of maxLength = '" + this.fMaxLength + "'.");
        }
      }

      // if base type is string, check facets against base.facets, and inherit facets from base
      if (base !== null) {
        if (!(base instanceof AbstractStringValidator)) throwJava("ClassCastException", "AbstractStringValidator");
        const strBase: AbstractStringValidator = base;

        // check 4.3.1.c1 error: length & (base.maxLength | base.minLength)
        if ((this.fFacetsDefined & FACET_LENGTH) !== 0) {
          if ((strBase.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
            throw new InvalidDatatypeFacetException("It is an error for both length and maxLength to be members of facets.");
          } else if ((strBase.fFacetsDefined & FACET_MINLENGTH) !== 0) {
            throw new InvalidDatatypeFacetException("It is an error for both length and minLength to be members of facets.");
          } else if ((strBase.fFacetsDefined & FACET_LENGTH) !== 0) {
            // check 4.3.1.c2 error: length != base.length
            if (this.fLength !== strBase.fLength) {
              throw new InvalidDatatypeFacetException("Value of length = '" + this.fLength + "' must be = the value of base.length = '" + strBase.fLength + "'.");
            }
          }
        }

        // check 4.3.1.c1 error: base.length & (maxLength | minLength)
        if ((strBase.fFacetsDefined & FACET_LENGTH) !== 0) {
          if ((this.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
            throw new InvalidDatatypeFacetException("It is an error for both length and maxLength to be members of facets.");
          } else if ((this.fFacetsDefined & FACET_MINLENGTH) !== 0) {
            throw new InvalidDatatypeFacetException("It is an error for both length and minLength to be members of facets.");
          }
        }

        // check 4.3.2.c1 must: minLength <= base.maxLength
        if ((this.fFacetsDefined & FACET_MINLENGTH) !== 0) {
          if ((strBase.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
            if (this.fMinLength > strBase.fMaxLength) {
              throw new InvalidDatatypeFacetException("Value of minLength = '" + this.fMinLength + "'must be <= the value of maxLength = '" + this.fMaxLength + "'.");
            }
          } else if ((strBase.fFacetsDefined & FACET_MINLENGTH) !== 0) {
            if ((strBase.fFlags & FACET_MINLENGTH) !== 0 && this.fMinLength !== strBase.fMinLength) {
              throw new InvalidDatatypeFacetException(
                "minLength value = '" + this.fMinLength + "' must be equal to base.minLength value = '" + strBase.fMinLength + "' with attribute {fixed} = true",
              );
            }
            // check 4.3.2.c2 error: minLength < base.minLength
            if (this.fMinLength < strBase.fMinLength) {
              throw new InvalidDatatypeFacetException("Value of minLength = '" + this.fMinLength + "' must be >= the value of base.minLength = '" + strBase.fMinLength + "'.");
            }
          }
        }

        // check 4.3.2.c1 must: base.minLength <= maxLength
        if ((strBase.fFacetsDefined & FACET_MINLENGTH) !== 0 && (this.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
          if (strBase.fMinLength > this.fMaxLength) {
            throw new InvalidDatatypeFacetException("Value of minLength = '" + this.fMinLength + "'must be <= the value of maxLength = '" + this.fMaxLength + "'.");
          }
        }

        // check 4.3.3.c1 error: maxLength > base.maxLength
        if ((this.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
          if ((strBase.fFlags & FACET_MAXLENGTH) !== 0 && this.fMaxLength !== strBase.fMaxLength) {
            throw new InvalidDatatypeFacetException(
              "maxLength value = '" + this.fMaxLength + "' must be equal to base.maxLength value = '" + strBase.fMaxLength + "' with attribute {fixed} = true",
            );
          }
          if ((strBase.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
            if (this.fMaxLength > strBase.fMaxLength) {
              throw new InvalidDatatypeFacetException("Value of maxLength = '" + this.fMaxLength + "' must be <= the value of base.maxLength = '" + strBase.fMaxLength + "'.");
            }
          }
        }

        this.checkBaseFacetConstraints();

        // inherit length
        if ((strBase.fFacetsDefined & FACET_LENGTH) !== 0) {
          if ((this.fFacetsDefined & FACET_LENGTH) === 0) {
            this.fFacetsDefined |= FACET_LENGTH;
            this.fLength = strBase.fLength;
          }
        }
        // inherit minLength
        if ((strBase.fFacetsDefined & FACET_MINLENGTH) !== 0) {
          if ((this.fFacetsDefined & FACET_MINLENGTH) === 0) {
            this.fFacetsDefined |= FACET_MINLENGTH;
            this.fMinLength = strBase.fMinLength;
          }
        }
        // inherit maxLength
        if ((strBase.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
          if ((this.fFacetsDefined & FACET_MAXLENGTH) === 0) {
            this.fFacetsDefined |= FACET_MAXLENGTH;
            this.fMaxLength = strBase.fMaxLength;
          }
        }
        // inherit enumeration
        if ((this.fFacetsDefined & FACET_ENUMERATION) === 0 && (strBase.fFacetsDefined & FACET_ENUMERATION) !== 0) {
          this.fFacetsDefined |= FACET_ENUMERATION;
          this.fEnumeration = strBase.fEnumeration;
        }
        this.inheritAdditionalFacets();

        // inherit fixed values
        this.fFlags |= strBase.fFlags;
      }
    } // End of Facets Setting
  }

  /** string has whiteSpace facet; all other datatypes throw InvalidDatatypeFacetException */
  protected abstract assignAdditionalFacets(key: string, facets: JavaHashtable<string, unknown>): void;

  /** string has additional whiteSpace facet */
  protected inheritAdditionalFacets(): void {}

  /** string needs to check constraints on whiteSpace; the check is done against fBaseValidator */
  protected checkBaseFacetConstraints(): void {}

  protected derivationList(derivedByList: boolean): boolean {
    // list types are handled by ListDatatypeValidator, we do nothing here.
    return derivedByList;
  }

  /** validate that a string is a W3C string type */
  validate(content: string | null, state: unknown): unknown {
    this.checkContent(content, state, false);
    return null;
  }

  /** private in the Java; called on the base validator, hence not `private` here */
  protected checkContent(content: string | null, state: unknown, asBase: boolean): void {
    // validate against parent type if any
    if (this.fBaseValidator !== null) {
      // validate content as a base type
      if (!(this.fBaseValidator instanceof AbstractStringValidator)) throwJava("ClassCastException", "AbstractStringValidator");
      this.fBaseValidator.checkContent(content, state, true);
    }

    // we check pattern first
    if ((this.fFacetsDefined & FACET_PATTERN) !== 0) {
      if (this.fRegex === null || this.fRegex.matches(content) === false) {
        throw new InvalidDatatypeValueException("Value '" + content + "' does not match regular expression facet '" + this.fPattern + "'.");
      }
    }

    // validate special kinds of token, in place of old pattern matching
    if (this.fTokenType !== AbstractStringValidator.SPECIAL_TOKEN_NONE) {
      AbstractStringValidator.validateToken(this.fTokenType, content);
    }

    // if this is a base validator, we only need to check pattern facet
    // all other facet were inherited by the derived type
    if (asBase) return;

    this.checkValueSpace(content);
    const length = this.getLength(content);

    if ((this.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
      if (length > this.fMaxLength) {
        throw new InvalidDatatypeValueException("Value '" + content + "' with length '" + length + "' exceeds maximum length facet of '" + this.fMaxLength + "'.");
      }
    }
    if ((this.fFacetsDefined & FACET_MINLENGTH) !== 0) {
      if (length < this.fMinLength) {
        throw new InvalidDatatypeValueException("Value '" + content + "' with length '" + length + "' is less than minimum length facet of '" + this.fMinLength + "'.");
      }
    }

    if ((this.fFacetsDefined & FACET_LENGTH) !== 0) {
      if (length !== this.fLength) {
        throw new InvalidDatatypeValueException("Value '" + content + "' with length '" + length + "' is not equal to length facet '" + this.fLength + "'.");
      }
    }

    if ((this.fFacetsDefined & FACET_ENUMERATION) !== 0 && this.fEnumeration !== null) {
      // Vector.contains(content): equals() on each element
      if (this.fEnumeration.indexOf(content as string) < 0) {
        throw new InvalidDatatypeValueException("Value '" + content + "' must be one of " + vectorToString(this.fEnumeration));
      }
    }
  }

  protected getLength(content: string | null): number {
    if (content === null) throwJava("NullPointerException", "content.length()");
    return content.length;
  }

  protected checkValueSpace(_content: string | null): void {}

  setTokenType(tokenType: string): void {
    this.fTokenType = tokenType;
  }

  protected static validateToken(tokenType: string, content: string | null): void {
    if (content === null || content.length === 0) {
      throw new InvalidDatatypeValueException("The length of the content must be greater than 0");
    }
    let seenErr = false;
    if (tokenType === AbstractStringValidator.SPECIAL_TOKEN_NMTOKEN) {
      // PATTERN "\\c+"
      seenErr = !XMLCharacterProperties.validNmtoken(content);
    } else if (
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_NAME ||
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_IDNAME ||
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_IDREFNAME
    ) {
      // PATTERN "\\i\\c*"
      seenErr = !XMLCharacterProperties.validName(content);
    } else if (
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_NCNAME ||
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_IDNCNAME ||
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_IDREFNCNAME ||
      tokenType === AbstractStringValidator.SPECIAL_TOKEN_ENTITY
    ) {
      // PATTERN "[\\i-[:]][\\c-[:]]*"
      seenErr = !XMLCharacterProperties.validNCName(content);
    }
    if (seenErr) {
      throw new InvalidDatatypeValueException("Value '" + content + "' is not a valid " + tokenType);
    }
  }
}
