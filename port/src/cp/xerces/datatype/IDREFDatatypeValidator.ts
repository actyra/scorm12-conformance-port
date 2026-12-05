/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/IDREFDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the statics (fNullValue, IDREF_VALIDATE, IDREF_CHECKID), both constructors (the
 * no-argument one is this(null, null, false): one TS constructor with optional parameters), getWSFacet,
 * validate, addIdRef, checkIdRefs. Left out: clone (never run).
 *
 * The validate() state is a StateMessageDatatype (XMLValidator's fValidateIDRef / fCheckIDRef): for
 * IDREF_VALIDATE its object is the fIdREFDefs Hashtable, for IDREF_CHECKID an Object[] {fIdDefs,
 * fIdREFDefs}. Hashtables are JavaHashtable; checkIdRefs reports the first key of fIdREFDefs, in the
 * JDK's enumeration order, that fIdDefs lacks.
 */
import { StringDatatypeValidator } from "./StringDatatypeValidator.ts";
import { castHashtable, castString } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator, StateMessageDatatype } from "./DatatypeValidator.ts";
import { COLLAPSE } from "./DatatypeValidator.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import * as XMLMessages from "../XMLMessagesData.ts";
import { throwJava, type JavaHashtable } from "../java.ts";

/** (StateMessageDatatype) state */
function castStateMessage(state: unknown): StateMessageDatatype | null {
  if (state === null || state === undefined) return null;
  if (typeof (state as StateMessageDatatype).getDatatypeState !== "function" || typeof (state as StateMessageDatatype).getDatatypeObject !== "function") {
    throwJava("ClassCastException", "StateMessageDatatype");
  }
  return state as StateMessageDatatype;
}

export class IDREFDatatypeValidator extends StringDatatypeValidator {
  private static readonly fNullValue: object = {};

  static readonly IDREF_VALIDATE = 0;
  static readonly IDREF_CHECKID = 1;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    // all facets are handled in StringDatatypeValidator
    super(base, facets, derivedByList);

    // list types are handled by ListDatatypeValidator, we do nothing here.
    if (derivedByList) return;

    // the type is NAME by default
    if (base !== null) {
      if (!(base instanceof IDREFDatatypeValidator)) throwJava("ClassCastException", "IDREFDatatypeValidator");
      this.setTokenType(base.fTokenType);
    } else {
      this.setTokenType(IDREFDatatypeValidator.SPECIAL_TOKEN_IDREFNAME);
    }
  }

  /** return value of whiteSpace facet */
  override getWSFacet(): number {
    return COLLAPSE;
  }

  override validate(content: string | null, state: unknown): unknown {
    const message = castStateMessage(state);
    if (message !== null && message.getDatatypeState() === IDREFDatatypeValidator.IDREF_CHECKID) {
      const params = message.getDatatypeObject();
      if (!Array.isArray(params)) throwJava("ClassCastException", "[Ljava.lang.Object;");
      this.checkIdRefs(castHashtable(params[0]), castHashtable(params[1]));
    } else {
      // use StringDatatypeValidator to validate content against facets
      super.validate(content, state);

      if (message !== null && message.getDatatypeState() === IDREFDatatypeValidator.IDREF_VALIDATE) {
        this.addIdRef(content, castHashtable(message.getDatatypeObject()));
      }
    }

    return null;
  }

  private addIdRef(content: string | null, IDREFList: JavaHashtable<string, unknown>): void {
    if (content === null) throwJava("NullPointerException", "Hashtable.containsKey(null)");
    if (IDREFList.containsKey(content)) return;
    // the Java catches OutOfMemoryError here and prints it; not modeled
    IDREFList.put(content, IDREFDatatypeValidator.fNullValue);
  }

  private checkIdRefs(IDList: JavaHashtable<string, unknown>, IDREFList: JavaHashtable<string, unknown>): void {
    for (const k of IDREFList.keys()) {
      const key = castString(k);
      if (!IDList.containsKey(key)) {
        const error = new InvalidDatatypeValueException(key);
        error.setMinorCode(XMLMessages.MSG_ELEMENT_WITH_ID_REQUIRED);
        error.setMajorCode(XMLMessages.VC_IDREF);
        throw error;
      }
    }
  }
}
