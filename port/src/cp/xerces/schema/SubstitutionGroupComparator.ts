/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/SubstitutionGroupComparator.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the public constructor and isEquivalentTo. Java's (SchemaGrammar) cast of the resolver's
 * Grammar, caught as ClassCastException, is an instanceof test with the same report-and-return-false;
 * the reportError call passes fErrorReporter.getLocator() first, as the Java does (lines 150 and 187).
 * The SAXException is thrown with throwJava.
 * Left out (never run on the corpus): the private no-argument constructor, getStringPool,
 * getErrorReporter and isAllowedByWildcard.
 */
import type { QName } from "../CharDataChunk.ts";
import { ERRORTYPE_RECOVERABLE_ERROR, type XMLErrorReporter } from "../XMLEntityHandler.ts";
import { throwJava } from "../java.ts";
import { XML_DOMAIN } from "../messages.ts";
import type { StringPool } from "../StringPool.ts";
import { MSG_GENERIC_SCHEMA_ERROR, SCHEMA_GENERIC_ERROR } from "../XMLMessagesData.ts";
import type { GrammarResolverImpl } from "../common/GrammarResolverImpl.ts";
import { XMLElementDecl } from "../common/XMLElementDecl.ts";
import type { ComplexTypeInfo } from "./ComplexTypeInfo.ts";
import { SchemaGrammar } from "./SchemaGrammar.ts";
import * as SchemaSymbols from "./SchemaSymbols.ts";

export class SubstitutionGroupComparator {
  // constants
  private readonly TOP_LEVEL_SCOPE = -1;

  // private data members
  private fStringPool: StringPool | null = null;
  private fGrammarResolver: GrammarResolverImpl | null = null;
  private fErrorReporter: XMLErrorReporter | null = null;

  constructor(grammarResolver: GrammarResolverImpl | null, stringPool: StringPool | null, errorReporter: XMLErrorReporter | null) {
    this.fGrammarResolver = grammarResolver;
    this.fStringPool = stringPool;
    this.fErrorReporter = errorReporter;
  }

  //public methods
  /** throws Exception */
  isEquivalentTo(anElement: QName, exemplar: QName): boolean {
    if (anElement.localpart === exemplar.localpart && anElement.uri === exemplar.uri) {
      return true; // they're the same!
    }

    if (this.fGrammarResolver === null || this.fStringPool === null) {
      throwJava("SAXException", "Internal error; tried to check an element against a substitutionGroup, but no GrammarResolver is defined");
    }

    // ??? TODO: first try to use
    // sGrammar.getElementDeclAllSubstitutionGroupQNames();
    // which should save lots of time

    let uriIndex = anElement.uri;
    let localpartIndex = anElement.localpart;
    let uri = this.fStringPool.toString(anElement.uri);
    let localpart = this.fStringPool.toString(anElement.localpart);

    // In addition to simply trying to find a chain between anElement and exemplar,
    // we need to make sure that no steps in the chain are blocked.
    // That is, at every step, we need to make sure that the element
    // being substituted for will permit being substituted
    // for, and whether the type of the element will permit derivations in
    // instance documents of this sort.
    if (uri === null) {
      return false;
    }
    let sGrammar: SchemaGrammar | null = null;
    {
      const g = this.fGrammarResolver.getGrammar(uri);
      if (g !== null && !(g instanceof SchemaGrammar)) {
        //since the return Grammar is not a SchemaGrammar, bail out
        const er = "Grammar with URI " + uri + " is not a schema grammar!";
        const a = [er];
        this.#errorReporter().reportError(this.#errorReporter().getLocator(), XML_DOMAIN, MSG_GENERIC_SCHEMA_ERROR, SCHEMA_GENERIC_ERROR, a, ERRORTYPE_RECOVERABLE_ERROR);
        return false;
      }
      sGrammar = g;
    }
    if (sGrammar === null) {
      return false;
    }

    // this will be the index of anElement
    let elementIndex = sGrammar.getElementDeclIndex_III(uriIndex, localpartIndex, this.TOP_LEVEL_SCOPE);
    const anElementIndex = elementIndex;

    let substitutionGroupFullName = sGrammar.getElementDeclSubstitutionGroupAffFullName(elementIndex);
    let foundIt = false;
    while (substitutionGroupFullName !== null) {
      const commaAt = substitutionGroupFullName.indexOf(",");
      uri = "";
      localpart = substitutionGroupFullName;
      if (commaAt >= 0) {
        if (commaAt > 0) {
          uri = substitutionGroupFullName.substring(0, commaAt);
        }
        localpart = substitutionGroupFullName.substring(commaAt + 1);
      }
      {
        const g = this.fGrammarResolver.getGrammar(uri);
        if (g !== null && !(g instanceof SchemaGrammar)) {
          //since the return Grammar is not a SchemaGrammar, bail out
          const er = "Grammar with URI " + uri + " is not a schema grammar!";
          const a = [er];
          this.#errorReporter().reportError(this.#errorReporter().getLocator(), XML_DOMAIN, MSG_GENERIC_SCHEMA_ERROR, SCHEMA_GENERIC_ERROR, a, ERRORTYPE_RECOVERABLE_ERROR);
          return false;
        }
        sGrammar = g;
      }
      if (sGrammar === null) {
        return false;
      }
      uriIndex = this.fStringPool.addSymbol(uri);
      localpartIndex = this.fStringPool.addSymbol(localpart);
      elementIndex = sGrammar.getElementDeclIndex_III(uriIndex, localpartIndex, this.TOP_LEVEL_SCOPE);
      if (elementIndex === -1) {
        return false;
      }

      if (uriIndex === exemplar.uri && localpartIndex === exemplar.localpart) {
        // time to check for block value on element
        if ((sGrammar.getElementDeclBlockSet(elementIndex) & SchemaSymbols.SUBSTITUTION) !== 0) {
          return false;
        }
        foundIt = true;
        break;
      }

      substitutionGroupFullName = sGrammar.getElementDeclSubstitutionGroupAffFullName(elementIndex);
    }

    if (!foundIt) {
      return false;
    }
    // this will contain anElement's complexType information.
    const aComplexType = sGrammar.getElementComplexTypeInfo(anElementIndex);
    // elementIndex contains the index of the substitutionGroup head
    const exemplarBlockSet = sGrammar.getElementDeclBlockSet(elementIndex);
    if (aComplexType === null) {
      // check on simpleType case
      const anElementDecl = new XMLElementDecl();
      sGrammar.getElementDecl(anElementIndex, anElementDecl);
      const anElementDV = anElementDecl.datatypeValidator;
      const exemplarDecl = new XMLElementDecl();
      sGrammar.getElementDecl(elementIndex, exemplarDecl);
      const exemplarDV = exemplarDecl.datatypeValidator;
      return anElementDV === null || anElementDV === exemplarDV || (exemplarBlockSet & SchemaSymbols.RESTRICTION) === 0;
    }
    // now we have to make sure there are no blocks on the complexTypes that this is based upon
    const anElementDerivationMethod = aComplexType.derivedBy;
    if ((anElementDerivationMethod & exemplarBlockSet) !== 0) return false;
    // this will contain exemplar's complexType information.
    const exemplarComplexType = sGrammar.getElementComplexTypeInfo(elementIndex);
    for (let tempType: ComplexTypeInfo | null = aComplexType; tempType !== null && tempType !== exemplarComplexType; tempType = tempType.baseComplexTypeInfo) {
      if ((tempType.blockSet & anElementDerivationMethod) !== 0) {
        return false;
      }
    }
    return true;
  }

  /** fErrorReporter.reportError on a null reporter is a NullPointerException */
  #errorReporter(): XMLErrorReporter {
    if (this.fErrorReporter === null) throwJava("NullPointerException", "SubstitutionGroupComparator.fErrorReporter");
    return this.fErrorReporter;
  }
}
