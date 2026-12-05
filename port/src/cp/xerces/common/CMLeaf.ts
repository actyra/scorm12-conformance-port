/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMLeaf.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Content model leaf node. The two Java constructors, CMLeaf(QName, int) and CMLeaf(QName), are one
 * constructor with an optional position: CMLeaf(QName) leaves fPosition at its initial -1, which is
 * the default here. Left out (never run on the corpus): getPosition and the debugging
 * toString(StringPool).
 */
import { QName } from "../CharDataChunk.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { CMNode } from "./CMNode.ts";
import type { CMStateSet } from "./CMStateSet.ts";

export class CMLeaf extends CMNode {
  /** This is the element that this leaf represents. */
  private fElement: QName = new QName();
  /** DFA position; -1 is an epsilon node */
  private fPosition = -1;

  /** throws CMException */
  constructor(element: QName, position = -1) {
    super(XMLContentSpec.CONTENTSPECNODE_LEAF);

    // Store the element index and position
    this.fElement.setQName(element);
    this.fPosition = position;
  }

  getElement(): QName {
    return this.fElement;
  }

  setPosition(newPosition: number): void {
    this.fPosition = newPosition;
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
