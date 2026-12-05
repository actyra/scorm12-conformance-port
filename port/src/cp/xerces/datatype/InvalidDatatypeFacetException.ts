/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/InvalidDatatypeFacetException.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The coverage does not list this class (no corpus schema had an invalid facet), but translated
 * branches of the datatype validators construct it. Translated: InvalidDatatypeFacetException(String).
 * Left out: the other constructors and the major/minor code accessors (nothing translated calls them).
 */
import { XMLException } from "./XMLException.ts";

export class InvalidDatatypeFacetException extends XMLException {
  constructor(message: string | null) {
    super(message, "InvalidDatatypeFacetException");
  }
}
