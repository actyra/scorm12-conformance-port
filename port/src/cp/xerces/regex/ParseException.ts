/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/ParseException.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * ParseException(String mes, int location) and getLocation(). It is a JavaThrowable whose javaClass is
 * "ParseException" (a RuntimeException in java.ts HIERARCHY); javaMessage is getMessage(). The class is
 * not in the coverage list (no corpus pattern was malformed), but the translated parser and
 * REUtil.parseOptions construct it, so it gets its own module (no imports but java.ts, so it never
 * takes part in the regex package's import cycles).
 */
import { JavaThrowable } from "../java.ts";

export class ParseException extends JavaThrowable {
  location: number;

  constructor(mes: string, location: number) {
    super("ParseException", mes);
    this.location = location;
  }

  getLocation(): number {
    return this.location;
  }
}
