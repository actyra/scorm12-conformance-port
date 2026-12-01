/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/ENTITYDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the static ENTITY_VALIDATE and both constructors (the no-argument one is this(null, null,
 * false): one TS constructor with optional parameters). getWSFacet, validate (the unparsed-entity check
 * through DefaultEntityHandler.isUnparsedEntity and StringPool.addSymbol) and compare never ran: they
 * throw XercesNotModeled rather than fall through to StringDatatypeValidator's. Left out: clone.
 */
import { StringDatatypeValidator } from "./StringDatatypeValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export class ENTITYDatatypeValidator extends StringDatatypeValidator {
  static readonly ENTITY_VALIDATE = 0;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    // all facets are handled in StringDatatypeValidator
    super(base, facets, derivedByList);

    // list types are handled by ListDatatypeValidator, we do nothing here.
    if (derivedByList) return;

    this.setTokenType(ENTITYDatatypeValidator.SPECIAL_TOKEN_ENTITY);
  }

  override getWSFacet(): number {
    return notModeled("ENTITYDatatypeValidator.getWSFacet");
  }

  override validate(_content: string | null, _state: unknown): unknown {
    return notModeled("ENTITYDatatypeValidator.validate");
  }

  override compare(_content1: string | null, _content2: string | null): number {
    return notModeled("ENTITYDatatypeValidator.compare");
  }
}
