/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMNode.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The abstract syntax-tree node of a content model. Java's package-private methods are public here.
 * fType is a JS private field (#fType) because CMAny declares its own private fType, which in Java is
 * a separate field. Left out (never run on the corpus): setFollowPos and the unused fFollowPos.
 */
import { CMStateSet } from "./CMStateSet.ts";

export abstract class CMNode {
  #fType: number;
  private fFirstPos: CMStateSet | null = null;
  private fLastPos: CMStateSet | null = null;
  private fMaxStates = -1;

  constructor(type: number) {
    this.#fType = type;
  }

  /** throws CMException */
  abstract isNullable(): boolean;

  type(): number {
    return this.#fType;
  }

  firstPos(): CMStateSet {
    if (this.fFirstPos === null) {
      this.fFirstPos = new CMStateSet(this.fMaxStates);
      this.calcFirstPos(this.fFirstPos);
    }
    return this.fFirstPos;
  }

  lastPos(): CMStateSet {
    if (this.fLastPos === null) {
      this.fLastPos = new CMStateSet(this.fMaxStates);
      this.calcLastPos(this.fLastPos);
    }
    return this.fLastPos;
  }

  setMaxStates(maxStates: number): void {
    this.fMaxStates = maxStates;
  }

  protected abstract calcFirstPos(toSet: CMStateSet): void;
  protected abstract calcLastPos(toSet: CMStateSet): void;
}
