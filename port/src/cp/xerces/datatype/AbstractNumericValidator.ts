/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/AbstractNumericValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the constructor (the no-argument one is super(null, null, false): one TS constructor with
 * optional parameters), validate, boundsCheck. checkContentEnum never ran (only the List and Union
 * validators call it): it throws XercesNotModeled. Left out: clone.
 */
import { AbstractNumericFacetValidator } from "./AbstractNumericFacetValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { FACET_MAXEXCLUSIVE, FACET_MAXINCLUSIVE, FACET_MINEXCLUSIVE, FACET_MININCLUSIVE } from "./DatatypeValidator.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import * as DM from "../DatatypeMessagesData.ts";
import { throwJava, type JavaHashtable } from "../java.ts";

export abstract class AbstractNumericValidator extends AbstractNumericFacetValidator {
  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
  }

  /** Validate string against lexical space of datatype */
  validate(content: string | null, state: unknown): unknown {
    // REVISIT: should we pass state?
    this.checkContent(content, state, null, false);
    return null;
  }

  protected checkContentEnum(_content: string | null, _state: unknown, _enumeration: string[] | null): void {
    notModeled("AbstractNumericValidator.checkContentEnum");
  }

  /** content - string value to be evaluated */
  protected abstract checkContent(content: string | null, State: unknown, enumeration: string[] | null, asBase: boolean): void;

  /** check that a facet is in range, assumes that facets are compatible -- compatibility ensured by setFacets */
  protected boundsCheck(d: unknown): void {
    let minOk = true;
    let maxOk = true;
    let upperBound: string | null = "";

    let lowerBound: string | null = "";
    let lowerBoundIndicator = "";
    let upperBoundIndicator = "";
    let compare: number;
    if ((this.fFacetsDefined & FACET_MAXINCLUSIVE) !== 0) {
      compare = this.compareValues(d, this.fMaxInclusive);
      maxOk = compare === 1 ? false : true;
      upperBound = this.getMaxInclusive(false);
      if (upperBound !== null) {
        upperBoundIndicator = "<=";
      } else {
        upperBound = "";
      }
    }
    if ((this.fFacetsDefined & FACET_MAXEXCLUSIVE) !== 0) {
      compare = this.compareValues(d, this.fMaxExclusive);
      maxOk = compare === -1 ? true : false;
      upperBound = this.getMaxExclusive(false);
      if (upperBound !== null) {
        upperBoundIndicator = "<";
      } else {
        upperBound = "";
      }
    }

    if ((this.fFacetsDefined & FACET_MININCLUSIVE) !== 0) {
      compare = this.compareValues(d, this.fMinInclusive);
      minOk = compare === -1 ? false : true;
      lowerBound = this.getMinInclusive(false);
      if (lowerBound !== null) {
        lowerBoundIndicator = "<=";
      } else {
        lowerBound = "";
      }
    }
    if ((this.fFacetsDefined & FACET_MINEXCLUSIVE) !== 0) {
      compare = this.compareValues(d, this.fMinExclusive);
      minOk = compare === 1 ? true : false;
      lowerBound = this.getMinExclusive(false);
      if (lowerBound !== null) {
        lowerBoundIndicator = "<";
      } else {
        lowerBound = "";
      }
    }

    if (!(minOk && maxOk)) {
      if (d === null || d === undefined) throwJava("NullPointerException", "d.toString()");
      throw new InvalidDatatypeValueException(
        this.getErrorString(DM.OUT_OF_BOUNDS, DM.MSG_NONE, [String(d), lowerBound, upperBound, lowerBoundIndicator, upperBoundIndicator]),
      );
    }
  }
}
