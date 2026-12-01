/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/ListDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the constructor (the no-argument one is this(null, null, false): one TS constructor with
 * optional parameters). validate and compare never ran: they throw XercesNotModeled (so IDREFS,
 * ENTITIES and NMTOKENS values are not validated by the translation). Left out: the private helpers
 * reached only from validate (checkContent, checkContentEnum, ...), getFacets, clone.
 */
import { AbstractDatatypeValidator, castString, castVector, notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { FACET_ENUMERATION, FACET_LENGTH, FACET_MAXLENGTH, FACET_MINLENGTH, FACET_PATTERN } from "./DatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import { javaParseInt } from "./JavaBigDecimal.ts";
import * as DM from "../DatatypeMessagesData.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { RegularExpression } from "../regex/RegularExpression.ts";
import { JavaThrowable, type JavaHashtable } from "../java.ts";

export class ListDatatypeValidator extends AbstractDatatypeValidator {
  private fLength = 0;
  private fMaxLength = 2147483647;
  private fMinLength = 0;
  private fEnumeration: string[] | null = null;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, _derivedByList = false) {
    super();
    this.fBaseValidator = base; // Set base type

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
          if (this.fLength < 0) throw new InvalidDatatypeFacetException("Length value '" + lengthValue + "'  must be a nonNegativeInteger.");
        } else if (key === SchemaSymbols.ELT_MINLENGTH) {
          this.fFacetsDefined |= FACET_MINLENGTH;
          const minLengthValue = castString(facets.get(key));
          try {
            this.fMinLength = javaParseInt(minLengthValue);
          } catch (nfe) {
            if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
            throw new InvalidDatatypeFacetException("maxLength value '" + minLengthValue + "' is invalid.");
          }
        } else if (key === SchemaSymbols.ELT_MAXLENGTH) {
          this.fFacetsDefined |= FACET_MAXLENGTH;
          const maxLengthValue = castString(facets.get(key));
          try {
            this.fMaxLength = javaParseInt(maxLengthValue);
          } catch (nfe) {
            if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
            throw new InvalidDatatypeFacetException("maxLength value '" + maxLengthValue + "' is invalid.");
          }
        } else if (key === SchemaSymbols.ELT_ENUMERATION) {
          this.fFacetsDefined |= FACET_ENUMERATION;
          this.fEnumeration = castVector(facets.get(key));
        } else if (key === SchemaSymbols.ELT_PATTERN) {
          this.fFacetsDefined |= FACET_PATTERN;
          this.fPattern = castString(facets.get(key));
          if (this.fPattern !== null) this.fRegex = new RegularExpression(this.fPattern, "X");
        } else {
          throw new InvalidDatatypeFacetException(this.getErrorString(DM.ILLEGAL_LIST_FACET, DM.MSG_NONE, [key]));
        }
      }
      if ((this.fFacetsDefined & FACET_LENGTH) !== 0) {
        if ((this.fFacetsDefined & FACET_MAXLENGTH) !== 0) {
          throw new InvalidDatatypeFacetException("It is an error for both length and maxLength to be members of facets.");
        } else if ((this.fFacetsDefined & FACET_MINLENGTH) !== 0) {
          throw new InvalidDatatypeFacetException("It is an error for both length and minLength to be members of facets.");
        }
      }

      if ((this.fFacetsDefined & (FACET_MINLENGTH | FACET_MAXLENGTH)) !== 0) {
        if (this.fMinLength > this.fMaxLength) {
          throw new InvalidDatatypeFacetException("Value of minLength = " + this.fMinLength + "must be greater that the value of maxLength" + this.fMaxLength);
        }
      }

      // check 4.3.5.c0 must: enumeration values from the value space of base
      if (base !== null && (this.fFacetsDefined & FACET_ENUMERATION) !== 0 && this.fEnumeration !== null) {
        let i = 0;
        try {
          for (; i < this.fEnumeration.length; i++) {
            base.validate(castString(this.fEnumeration[i]), null);
          }
        } catch (idve) {
          if (!(idve instanceof JavaThrowable && idve.isA("Exception"))) throw idve;
          throw new InvalidDatatypeFacetException("Value of enumeration = '" + this.fEnumeration[i] + "' must be from the value space of base.");
        }
      }
    } // End of Facets Setting
  }

  validate(_content: string | null, _state: unknown): unknown {
    return notModeled("ListDatatypeValidator.validate");
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("ListDatatypeValidator.compare");
  }
}
