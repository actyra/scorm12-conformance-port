/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/XMLElementDecl.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The element declaration "struct": the default constructor and clear(). The identity-constraint
 * Vectors (unique, key, keyRef) are arrays of IdentityConstraint objects, typed unknown here.
 * Left out (never run on the corpus): the copy constructor, setValues, hashCode and equals.
 */
import { QName } from "../CharDataChunk.ts";
import type { DatatypeValidator } from "../datatype/DatatypeValidator.ts";

export class XMLElementDecl {
  static readonly TYPE_EMPTY = 0;
  static readonly TYPE_ANY = 1;
  /** for simple (a la-DTD) style MIXED */
  static readonly TYPE_MIXED_SIMPLE = 2;
  /** for complex mixed models */
  static readonly TYPE_MIXED_COMPLEX = 3;
  static readonly TYPE_CHILDREN = 4;
  static readonly TYPE_SIMPLE = 5;

  readonly name: QName = new QName();
  type = -1;
  list = false;
  datatypeValidator: DatatypeValidator | null = null;
  contentSpecIndex = -1;
  enclosingScope = -1;
  readonly unique: unknown[] = [];
  readonly key: unknown[] = [];
  readonly keyRef: unknown[] = [];

  constructor() {
    this.clear();
  }

  clear(): void {
    this.name.clear();
    this.type = -1;
    this.list = false;
    this.datatypeValidator = null;
    this.contentSpecIndex = -1;
    this.enclosingScope = -1;
    this.unique.length = 0;
    this.key.length = 0;
    this.keyRef.length = 0;
  }
}
