/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/StringDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the constructor (the no-argument one is this(null, null, false): one TS constructor with
 * optional parameters), assignAdditionalFacets, inheritAdditionalFacets, checkBaseFacetConstraints,
 * getWSFacet, whiteSpaceValue. compare (a java.text.Collator compare) never ran: it throws
 * XercesNotModeled. Left out: clone (never run).
 *
 * fWhiteSpace has no initializer in the Java, so the value assignAdditionalFacets stores while the
 * superclass constructor runs survives. A TS field declaration would reset it after super() returns
 * (ES2022 class fields), so it is `declare`d and given Java's default (0, PRESERVE) after super() only
 * when nothing set it.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { castString, notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { COLLAPSE, FACET_WHITESPACE, PRESERVE, REPLACE } from "./DatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import * as DM from "../DatatypeMessagesData.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { throwJava, type JavaHashtable } from "../java.ts";

export class StringDatatypeValidator extends AbstractStringValidator {
  declare private fWhiteSpace: number;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
    if (this.fWhiteSpace === undefined) this.fWhiteSpace = PRESERVE;
  }

  protected override assignAdditionalFacets(key: string, facets: JavaHashtable<string, unknown>): void {
    this.fWhiteSpace = PRESERVE;
    if (key === SchemaSymbols.ELT_WHITESPACE) {
      this.fFacetsDefined |= FACET_WHITESPACE;
      const ws = castString(facets.get(key));

      // whiteSpace = preserve || whiteSpace = replace || whiteSpace = collapse
      if (ws === SchemaSymbols.ATT_PRESERVE) {
        this.fWhiteSpace = PRESERVE;
      } else if (ws === SchemaSymbols.ATT_REPLACE) {
        this.fWhiteSpace = REPLACE;
      } else if (ws === SchemaSymbols.ATT_COLLAPSE) {
        this.fWhiteSpace = COLLAPSE;
      } else {
        throw new InvalidDatatypeFacetException("whiteSpace value '" + ws + "' must be one of 'preserve', 'replace', 'collapse'.");
      }
    } else {
      throw new InvalidDatatypeFacetException(this.getErrorString(DM.ILLEGAL_STRING_FACET, DM.MSG_NONE, [key]));
    }
  }

  /** ((StringDatatypeValidator)fBaseValidator) */
  private stringBase(): StringDatatypeValidator {
    if (!(this.fBaseValidator instanceof StringDatatypeValidator)) {
      if (this.fBaseValidator === null) throwJava("NullPointerException", "fBaseValidator");
      throwJava("ClassCastException", "StringDatatypeValidator");
    }
    return this.fBaseValidator;
  }

  protected override inheritAdditionalFacets(): void {
    // inherit whiteSpace
    if ((this.fFacetsDefined & FACET_WHITESPACE) === 0 && (this.stringBase().fFacetsDefined & FACET_WHITESPACE) !== 0) {
      this.fFacetsDefined |= FACET_WHITESPACE;
      this.fWhiteSpace = this.stringBase().fWhiteSpace;
    }
  }

  /**
   * string needs to check constraints on whiteSpace; the check is done against fBaseValidator:
   * (whiteSpace = preserve || whiteSpace = replace) && base.whiteSpace = collapse, or
   * whiteSpace = preserve && base.whiteSpace = replace
   */
  protected override checkBaseFacetConstraints(): void {
    if ((this.fFacetsDefined & FACET_WHITESPACE) !== 0 && (this.stringBase().fFacetsDefined & FACET_WHITESPACE) !== 0) {
      if ((this.stringBase().fFlags & FACET_WHITESPACE) !== 0 && this.fWhiteSpace !== this.stringBase().fWhiteSpace) {
        throw new InvalidDatatypeFacetException(
          "whiteSpace value = '" + this.whiteSpaceValue(this.fWhiteSpace) + "' must be equal to base.whiteSpace value = '" +
            this.whiteSpaceValue(this.stringBase().fWhiteSpace) + "' with attribute {fixed} = true",
        );
      }
      if ((this.fWhiteSpace === PRESERVE || this.fWhiteSpace === REPLACE) && this.stringBase().fWhiteSpace === COLLAPSE) {
        throw new InvalidDatatypeFacetException("It is an error if whiteSpace = 'preserve' or 'replace' and base.whiteSpace = 'collapse'.");
      }
      if (this.fWhiteSpace === PRESERVE && this.stringBase().fWhiteSpace === REPLACE) {
        throw new InvalidDatatypeFacetException("It is an error if whiteSpace = 'preserve' and base.whiteSpace = 'replace'.");
      }
    }
  }

  override getWSFacet(): number {
    return this.fWhiteSpace;
  }

  compare(_value1: string | null, _value2: string | null): number {
    return notModeled("StringDatatypeValidator.compare");
  }

  private whiteSpaceValue(ws: number): string {
    return ws !== PRESERVE ? (ws === REPLACE ? "replace" : "collapse") : "preserve";
  }
}
