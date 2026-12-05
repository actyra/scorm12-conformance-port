/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMAny.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Content model "any" (wildcard) leaf. Its own private fType shadows CMNode's in the Java; here it is
 * the JS private #fType, a separate field as in Java. Left out (never run on the corpus): getType,
 * setPosition and the debugging toString(StringPool).
 */
import type { CMStateSet } from "./CMStateSet.ts";
import { CMNode } from "./CMNode.ts";

export class CMAny extends CMNode {
  /** CONTENTSPECNODE_ANY, _ANY_OTHER or _ANY_NS (possibly with the lax/skip bits) */
  #fType: number;
  /** URI of the any content model */
  private fURI: number;
  /** DFA position; -1 is an epsilon node */
  private fPosition = -1;

  /** throws CMException */
  constructor(type: number, uri: number, position: number) {
    super(type);
    // Store the information
    this.#fType = type;
    this.fURI = uri;
    this.fPosition = position;
  }

  getURI(): number {
    return this.fURI;
  }

  getPosition(): number {
    return this.fPosition;
  }

  isNullable(): boolean {
    // Leaf nodes are never nullable unless its an epsilon node
    return this.fPosition === -1;
  }

  protected calcFirstPos(toSet: CMStateSet): void {
    // If we are an epsilon node, then the first pos is an empty set
    if (this.fPosition === -1) toSet.zeroBits();
    // Otherwise, its just the one bit of our position
    else toSet.setBit(this.fPosition);
  }

  protected calcLastPos(toSet: CMStateSet): void {
    // If we are an epsilon node, then the last pos is an empty set
    if (this.fPosition === -1) toSet.zeroBits();
    // Otherwise, its just the one bit of our position
    else toSet.setBit(this.fPosition);
  }
}
