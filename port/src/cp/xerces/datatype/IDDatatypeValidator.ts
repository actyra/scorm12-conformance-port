/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/IDDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the static fNullValue, both constructors (the no-argument one is this(null, null, false):
 * one TS constructor with optional parameters), getWSFacet, validate, addId. Left out: clone (never run).
 *
 * The validate() state is XMLValidator's fIdDefs, a java.util.Hashtable (JavaHashtable here); anything
 * else is a ClassCastException, as the Java's (Hashtable) cast.
 */
import { StringDatatypeValidator } from "./StringDatatypeValidator.ts";
import { castHashtable } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { COLLAPSE } from "./DatatypeValidator.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import * as XMLMessages from "../XMLMessagesData.ts";
import { throwJava, type JavaHashtable } from "../java.ts";

export class IDDatatypeValidator extends StringDatatypeValidator {
  private static readonly fNullValue: object = {};

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    // all facets are handled in StringDatatypeValidator
    super(base, facets, derivedByList);

    // list types are handled by ListDatatypeValidator, we do nothing here.
    if (derivedByList) return;

    // the type is NAME by default
    if (base !== null) {
      if (!(base instanceof IDDatatypeValidator)) throwJava("ClassCastException", "IDDatatypeValidator");
      this.setTokenType(base.fTokenType);
    } else {
      this.setTokenType(IDDatatypeValidator.SPECIAL_TOKEN_IDNAME);
    }
  }

  /** return value of whiteSpace facet */
  override getWSFacet(): number {
    return COLLAPSE;
  }

  override validate(content: string | null, state: unknown): unknown {
    // use StringDatatypeValidator to validate content against facets
    super.validate(content, state);

    if (state !== null && state !== undefined) {
      if (!this.addId(content, castHashtable(state))) {
        const error = new InvalidDatatypeValueException("ID '" + content + "'  has to be unique");
        error.setMinorCode(XMLMessages.MSG_ID_NOT_UNIQUE);
        error.setMajorCode(XMLMessages.VC_ID);
        throw error;
      }
    }

    return null;
  }

  private addId(content: string | null, IDList: JavaHashtable<string, unknown>): boolean {
    if (content === null) throwJava("NullPointerException", "Hashtable.containsKey(null)");
    if (IDList.containsKey(content)) return false;
    // the Java catches OutOfMemoryError here and prints it; not modeled
    IDList.put(content, IDDatatypeValidator.fNullValue);
    return true;
  }
}
