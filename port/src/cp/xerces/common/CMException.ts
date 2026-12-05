/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMException.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Complete. A JavaThrowable of class "CMException" (in java.ts's HIERARCHY, extends Exception) that
 * carries the ImplementationMessages error code. The Java constructor passes no message, so
 * getMessage() (javaMessage) is null.
 */
import { JavaThrowable } from "../java.ts";

export class CMException extends JavaThrowable {
  private fErrorCode: number;

  constructor(errCode: number) {
    super("CMException", null);
    this.fErrorCode = errCode;
  }

  getErrorCode(): number {
    return this.fErrorCode;
  }
}
