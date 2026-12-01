/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/InvalidDatatypeValueException.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: InvalidDatatypeValueException(String), getMinorCode, getMajorCode, setMinorCode,
 * setMajorCode, with the Java's swapped assignments kept (setMinorCode sets majorCode and setMajorCode
 * sets minorCode). Left out (never run): the other three constructors.
 */
import { XMLException } from "./XMLException.ts";

export class InvalidDatatypeValueException extends XMLException {
  private majorCode = -1;
  private minorCode = -1;

  constructor(msg: string | null) {
    super(msg, "InvalidDatatypeValueException");
  }

  getMinorCode(): number {
    return this.minorCode;
  }

  getMajorCode(): number {
    return this.majorCode;
  }

  setMinorCode(code: number): void {
    this.majorCode = code;
  }

  setMajorCode(code: number): void {
    this.minorCode = code;
  }
}
