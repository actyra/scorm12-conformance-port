/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/AnyURIDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: both constructors (the no-argument one is super(null, null, false): one TS constructor
 * with optional parameters), checkValueSpace. assignAdditionalFacets and compare never ran: they throw
 * XercesNotModeled.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { notModeled } from "./AbstractDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { InvalidDatatypeValueException } from "./InvalidDatatypeValueException.ts";
import { URI } from "../URI.ts";
import { JavaThrowable, throwJava, type JavaHashtable } from "../java.ts";

export class AnyURIDatatypeValidator extends AbstractStringValidator {
  private fTempURI: URI | null = null;

  constructor(base: DatatypeValidator | null = null, facets: JavaHashtable<string, unknown> | null = null, derivedByList = false) {
    super(base, facets, derivedByList);
  }

  protected override assignAdditionalFacets(_key: string, _facets: JavaHashtable<string, unknown>): void {
    notModeled("AnyURIDatatypeValidator.assignAdditionalFacets");
  }

  protected override checkValueSpace(content: string | null): void {
    // check 3.2.17.c0 must: URI (rfc 2396/2723)
    try {
      if (this.fTempURI === null) {
        this.fTempURI = URI.create_S("http://www.template.com");
      }
      if (content === null) throwJava("NullPointerException", "content.length()");
      if (content.length !== 0) {
        // Support for relative URLs
        // According to Java 1.1: URLs may also be specified with a
        // String and the URL object that it is related to.
        URI.create_OS(this.fTempURI, content);
      }
    } catch (ex) {
      if (!(ex instanceof JavaThrowable && ex.isA("MalformedURIException"))) throw ex;
      throw new InvalidDatatypeValueException("Value '" + content + "' is a Malformed URI ");
    }
  }

  compare(_content1: string | null, _content2: string | null): number {
    return notModeled("AnyURIDatatypeValidator.compare");
  }
}
