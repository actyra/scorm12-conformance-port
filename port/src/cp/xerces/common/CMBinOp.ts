/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMBinOp.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Complete: the choice / sequence node of a content model syntax tree.
 */
import { VAL_BST } from "../ImplementationMessagesData.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { CMException } from "./CMException.ts";
import { CMNode } from "./CMNode.ts";
import type { CMStateSet } from "./CMStateSet.ts";

export class CMBinOp extends CMNode {
  private fLeftChild: CMNode;
  private fRightChild: CMNode;

  /** throws CMException */
  constructor(type: number, leftNode: CMNode, rightNode: CMNode) {
    super(type);

    // Insure that its one of the types we require
    if (this.type() !== XMLContentSpec.CONTENTSPECNODE_CHOICE && this.type() !== XMLContentSpec.CONTENTSPECNODE_SEQ) {
      throw new CMException(VAL_BST);
    }

    // Store the nodes and init any data that needs it
    this.fLeftChild = leftNode;
    this.fRightChild = rightNode;
  }

  getLeft(): CMNode {
    return this.fLeftChild;
  }

  getRight(): CMNode {
    return this.fRightChild;
  }

  isNullable(): boolean {
    //
    //  If its an alternation, then if either child is nullable then
    //  this node is nullable. If its a concatenation, then both of
    //  them have to be nullable.
    //
    if (this.type() === XMLContentSpec.CONTENTSPECNODE_CHOICE) return this.fLeftChild.isNullable() || this.fRightChild.isNullable();
    else if (this.type() === XMLContentSpec.CONTENTSPECNODE_SEQ) return this.fLeftChild.isNullable() && this.fRightChild.isNullable();
    else throw new CMException(VAL_BST);
  }

  protected calcFirstPos(toSet: CMStateSet): void {
    if (this.type() === XMLContentSpec.CONTENTSPECNODE_CHOICE) {
      // Its the the union of the first positions of our children.
      toSet.setTo(this.fLeftChild.firstPos());
      toSet.union(this.fRightChild.firstPos());
    } else if (this.type() === XMLContentSpec.CONTENTSPECNODE_SEQ) {
      //
      //  If our left child is nullable, then its the union of our
      //  children's first positions. Else is our left child's first
      //  positions.
      //
      toSet.setTo(this.fLeftChild.firstPos());
      if (this.fLeftChild.isNullable()) toSet.union(this.fRightChild.firstPos());
    } else {
      throw new CMException(VAL_BST);
    }
  }

  protected calcLastPos(toSet: CMStateSet): void {
    if (this.type() === XMLContentSpec.CONTENTSPECNODE_CHOICE) {
      // Its the the union of the first positions of our children.
      toSet.setTo(this.fLeftChild.lastPos());
      toSet.union(this.fRightChild.lastPos());
    } else if (this.type() === XMLContentSpec.CONTENTSPECNODE_SEQ) {
      //
      //  If our right child is nullable, then its the union of our
      //  children's last positions. Else is our right child's last
      //  positions.
      //
      toSet.setTo(this.fRightChild.lastPos());
      if (this.fRightChild.isNullable()) toSet.union(this.fLeftChild.lastPos());
    } else {
      throw new CMException(VAL_BST);
    }
  }
}
