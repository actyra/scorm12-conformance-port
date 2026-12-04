/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/XMLException.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: XMLException(String). Left out (never run): XMLException(), XMLException(Exception),
 * XMLException(String, Exception) and getException(). The second constructor parameter is not Java: it
 * carries the simple class name of a subclass into JavaThrowable.javaClass.
 */
import { JavaThrowable } from "../java.ts";

export class XMLException extends JavaThrowable {
  constructor(message: string | null, javaClass = "XMLException") {
    super(javaClass, message);
  }
}
