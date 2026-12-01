/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/XMLContentModel.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The content model interface. Left out: whatCanGoHere and checkUniqueParticleAttribution, which no
 * content model ran on the corpus (the callers that reach them throw XercesNotModeled).
 */
import type { QName } from "../CharDataChunk.ts";
import type { SubstitutionGroupComparator } from "../schema/SubstitutionGroupComparator.ts";
import type { ContentLeafNameTypeVector } from "./ContentLeafNameTypeVector.ts";

export interface XMLContentModel {
  /**
   * -1 if the children are valid, else the 0-based index of the first child that failed (equal to
   * length when more content is required). Throws (Java "throws Exception") on error.
   */
  validateContent(children: readonly QName[], offset: number, length: number): number;

  /** validateContent, matching children through the SubstitutionGroupComparator */
  validateContentSpecial(children: readonly QName[], offset: number, length: number): number;

  setSubstitutionGroupComparator(comparator: SubstitutionGroupComparator | null): void;

  getContentLeafNameTypeVector(): ContentLeafNameTypeVector | null;
}
