/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMUniOp.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Complete: the ?, * and + node of a content model syntax tree.
 */
import { VAL_UST } from "../ImplementationMessagesData.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { CMException } from "./CMException.ts";
import { CMNode } from "./CMNode.ts";
import type { CMStateSet } from "./CMStateSet.ts";

export class CMUniOp extends CMNode {
  private fChild: CMNode;

  /** throws CMException */
  constructor(type: number, childNode: CMNode) {
    super(type);

    // Insure that its one of the types we require
    if (
      this.type() !== XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE &&
      this.type() !== XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE &&
      this.type() !== XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE
    ) {
      throw new CMException(VAL_UST);
    }

    // Store the node and init any data that needs it
    this.fChild = childNode;
  }

  getChild(): CMNode {
    return this.fChild;
  }

  isNullable(): boolean {
    //
    //  For debugging purposes, make sure we got rid of all non '*'
    //  repetitions. Otherwise, '*' style nodes are always nullable.
    //
    if (this.type() === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE) return this.fChild.isNullable();
    else return true;
  }

  protected calcFirstPos(toSet: CMStateSet): void {
    // Its just based on our child node's first pos
    toSet.setTo(this.fChild.firstPos());
  }

  protected calcLastPos(toSet: CMStateSet): void {
    // Its just based on our child node's last pos
    toSet.setTo(this.fChild.lastPos());
  }
}
