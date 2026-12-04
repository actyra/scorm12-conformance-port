/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/NOTATIONDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: both constructors (the no-argument one is this(null, null, false): one TS constructor
 * with optional parameters; the commented-out NCName/anyURI validators of the Java stay out).
 * assignAdditionalFacets, checkValueSpace (an empty body in the Java, overriding nothing that does
 * work) and compare never ran: assignAdditionalFacets and compare throw XercesNotModeled; the inherited
 * empty checkValueSpace is the same as the Java's.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import type { JavaHashtable } from "../java.ts";

export class NOTATIONDatatypeValidator extends AbstractStringValidator {
  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
  }

  protected override assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("NOTATIONDatatypeValidator.assignAdditionalFacets");
  }

  compare(_content1: string | null, _content2: string | null): number {
    return notModeled("NOTATIONDatatypeValidator.compare");
  }
}
