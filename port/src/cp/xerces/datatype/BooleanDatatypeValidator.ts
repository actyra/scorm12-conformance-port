/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/BooleanDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the static fValueSpace, both constructors (the no-argument one is this(null, null,
 * false): one TS constructor with optional parameters), validate, checkContent. compare never ran: it
 * throws XercesNotModeled. Left out: getFacets, clone (never run).
 */
import { AbstractDatatypeValidator, castString, notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { FACET_PATTERN } from "./DatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import * as DM from "../DatatypeMessagesData.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { RegularExpression } from "../regex/RegularExpression.ts";
import { throwJava, type JavaHashtable } from "../java.ts";

export class BooleanDatatypeValidator extends AbstractDatatypeValidator {
  private static readonly fValueSpace: readonly string[] = ["false", "true", "0", "1"];

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super();
    this.fBaseValidator = base; // Set base type

    // list types are handled by ListDatatypeValidator, we do nothing here.
    if (derivedByList) return;

    // Set Facets if any defined
    if (facets !== null) {
      for (const key of facets.keys()) {
        if (key === SchemaSymbols.ELT_PATTERN) {
          this.fFacetsDefined |= FACET_PATTERN;
          this.fPattern = castString(facets.get(key));
          if (this.fPattern !== null) this.fRegex = new RegularExpression(this.fPattern, "X");
        } else {
          throw new InvalidDatatypeFacetException(this.getErrorString(DM.ILLEGAL_BOOLEAN_FACET, DM.MSG_NONE, [key]));
        }
      }
    } // End of facet setting
  }

  /** validate that a string matches the boolean datatype */
  validate(content: string | null, _state: unknown): unknown {
    this.checkContent(content, false);
    return null;
  }

  compare(_content1: string | null, _content2: string | null): number {
    return notModeled("BooleanDatatypeValidator.compare");
  }

  /** private in the Java; called on the base validator */
  protected checkContent(content: string | null, asBase: boolean): void {
    // validate against parent type if any
    if (this.fBaseValidator !== null) {
      // validate content as a base type
      if (!(this.fBaseValidator instanceof BooleanDatatypeValidator)) throwJava("ClassCastException", "BooleanDatatypeValidator");
      this.fBaseValidator.checkContent(content, true);
    }

    // we check pattern first
    if ((this.fFacetsDefined & FACET_PATTERN) !== 0) {
      if (this.fRegex === null || this.fRegex.matches(content) === false) {
        throw new InvalidDatatypeValueException("Value'" + content + "does not match regular expression facet" + this.fPattern);
      }
    }

    // if this is a base validator, we only need to check pattern facet
    // all other facet were inherited by the derived type
    if (asBase) return;

    let isContentInDomain = false;
    for (let i = 0; i < BooleanDatatypeValidator.fValueSpace.length; i++) {
      if (content === null) throwJava("NullPointerException", "content.equals");
      if (content === BooleanDatatypeValidator.fValueSpace[i]) isContentInDomain = true;
    }
    if (isContentInDomain === false) {
      throw new InvalidDatatypeValueException(this.getErrorString(DM.NOT_BOOLEAN, DM.MSG_NONE, [content]));
    }
  }
}
