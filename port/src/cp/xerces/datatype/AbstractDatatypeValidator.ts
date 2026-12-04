/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/AbstractDatatypeValidator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the fields, getWSFacet, getBaseValidator, getErrorString (its "Illegal Errorcode" fallback
 * kept). Left out: setLocale (never run; fLocale stays null, and the TS DatatypeMessageProvider takes no
 * Locale), clone (no translated caller).
 *
 * Also here, not Java classes: the Java casts the datatype validators make on facet values and validate()
 * states (a failed cast is a ClassCastException), shared by the files of this package.
 */
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { COLLAPSE } from "./DatatypeValidator.ts";
import { DatatypeMessageProvider } from "../messages.ts";
import { JavaHashtable, JavaThrowable, throwJava, XercesNotModeled } from "../java.ts";
import type { RegularExpression } from "../regex/RegularExpression.ts";

export abstract class AbstractDatatypeValidator implements DatatypeValidator {
  protected fBaseValidator: DatatypeValidator | null = null;
  protected fPattern: string | null = null;
  protected fRegex: RegularExpression | null = null;
  protected fFacetsDefined = 0;
  protected fMessageProvider = new DatatypeMessageProvider();
  protected fLocale: null = null;
  protected fFlags = 0;

  abstract validate(content: string | null, state: unknown): unknown;

  abstract compare(value1: string | null, value2: string | null): number;

  /** default value for whiteSpace facet is collapse; overridden in StringDatatypeValidator */
  getWSFacet(): number {
    return COLLAPSE;
  }

  getBaseValidator(): DatatypeValidator | null {
    return this.fBaseValidator;
  }

  protected getErrorString(major: number, minor: number, args: (string | null)[] | null): string {
    try {
      return this.fMessageProvider.createMessage(major, args);
    } catch (e) {
      if (!(e instanceof JavaThrowable && e.isA("Exception"))) throw e;
      return "Illegal Errorcode " + minor;
    }
  }
}

/** (String) value: a ClassCastException when it is not a String */
export function castString(v: unknown): string {
  if (typeof v !== "string") throwJava("ClassCastException", "java.lang.String");
  return v;
}

/** (Vector) value: a Vector is a string[] here */
export function castVector(v: unknown): string[] {
  if (!Array.isArray(v)) throwJava("ClassCastException", "java.util.Vector");
  return v as string[];
}

/** ((Short) value).shortValue(): the "fixed" facet flags TraverseSchema stores as new Short(flags) */
export function castShort(v: unknown): number {
  if (typeof v !== "number") throwJava("ClassCastException", "java.lang.Short");
  return (v << 16) >> 16;
}

/** (Hashtable) value */
export function castHashtable(v: unknown): JavaHashtable<string, unknown> {
  if (!(v instanceof JavaHashtable)) throwJava("ClassCastException", "java.util.Hashtable");
  return v as JavaHashtable<string, unknown>;
}

/** A Java method whose code the coverage never reached: reaching it here is not modeled. */
export function notModeled(where: string): never {
  throw new XercesNotModeled(where + " (not run on the corpus; not translated)");
}
