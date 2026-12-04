/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/QNameDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the static fgStrValidator, both constructors (the no-argument one is this(null, null,
 * false): one TS constructor with optional parameters), checkValueSpace, setNCNameValidator.
 * assignAdditionalFacets and compare never ran: they throw XercesNotModeled.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import { JavaThrowable, throwJava, type JavaHashtable } from "../java.ts";

export class QNameDatatypeValidator extends AbstractStringValidator {
  /** for the NCName validator (REVISIT: synch issues?) */
  private static fgStrValidator: DatatypeValidator | null = null;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
  }

  protected override assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("QNameDatatypeValidator.assignAdditionalFacets");
  }

  protected override checkValueSpace(content: string | null): void {
    // check 3.2.18.c0 must: "NCName:NCName"
    try {
      if (content === null) throwJava("NullPointerException", "content.indexOf");
      const v = QNameDatatypeValidator.fgStrValidator;
      const posColon = content.indexOf(":");
      if (posColon >= 0) {
        if (v === null) throwJava("NullPointerException", "fgStrValidator");
        v.validate(content.substring(0, posColon), null);
      }
      if (v === null) throwJava("NullPointerException", "fgStrValidator");
      v.validate(content.substring(posColon + 1), null);
    } catch (idve) {
      if (!(idve instanceof JavaThrowable && idve.isA("InvalidDatatypeValueException"))) throw idve;
      throw new InvalidDatatypeValueException("Value '" + content + "' is not a valid QName");
    }
  }

  compare(_content: string | null, _facetValue: string | null): number {
    return notModeled("QNameDatatypeValidator.compare");
  }

  static setNCNameValidator(dv: DatatypeValidator | null): void {
    // make a string validator for NCName
    if (QNameDatatypeValidator.fgStrValidator === null) {
      QNameDatatypeValidator.fgStrValidator = dv;
    }
  }
}
