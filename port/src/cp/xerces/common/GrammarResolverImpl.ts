/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/GrammarResolverImpl.java
 * and src/org/apache/xerces/validators/common/GrammarResolver.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The namespace-keyed grammar pool and its lazily created datatype registry. The GrammarResolver
 * interface has this one implementation, so the class stands for both (DTDGrammar.ts re-exports it
 * under the stage-2 name GrammarResolver). Translated: the constructor, getGrammar,
 * getDatatypeRegistry, putGrammar and clearGrammarResolver.
 * Left out (never run on the corpus): getNSKeysInPool, size, nameSpaceKeys, removeGrammar, contains
 * and containsNameSpace.
 */
import { DatatypeValidatorFactoryImpl } from "../datatype/DatatypeValidatorFactoryImpl.ts";
import { JavaHashtable } from "../java.ts";
import type { Grammar } from "./Grammar.ts";

export class GrammarResolverImpl {
  /** Hashtable structure that represents a mapping between Namespace and a Grammar */
  private fGrammarRegistry = new JavaHashtable<string, Grammar>();
  private fDataTypeReg: DatatypeValidatorFactoryImpl | null = null;

  /** the Grammar for the namespace key, or null (a null key is Hashtable's NullPointerException) */
  getGrammar(nameSpaceKey: string): Grammar | null {
    return this.fGrammarRegistry.get(nameSpaceKey);
  }

  /** Java's declared type is the DatatypeValidatorFactory interface; the object is always this class */
  getDatatypeRegistry(): DatatypeValidatorFactoryImpl {
    if (this.fDataTypeReg === null) {
      //optimization -el
      this.fDataTypeReg = new DatatypeValidatorFactoryImpl();
    }
    return this.fDataTypeReg;
  }

  putGrammar(nameSpaceKey: string, grammar: Grammar): void {
    this.fGrammarRegistry.put(nameSpaceKey, grammar);
  }

  /** Reset internal Namespace/Grammar registry. */
  clearGrammarResolver(): void {
    this.fGrammarRegistry.clear();
    if (this.fDataTypeReg !== null) {
      //optimization -el
      this.fDataTypeReg.resetRegistry();
    }
  }
}
