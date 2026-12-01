/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/IntStack.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * size, push, pop, clear and the private ensureCapacity. Left out (never run on the corpus): peek and
 * the debugging print. ensureCapacity's Java relies on catching the NullPointerException of the
 * not-yet-allocated array and the ArrayIndexOutOfBoundsException of a full one; the same two cases are
 * tested explicitly here. pop() of an empty stack reads index -1: ArrayIndexOutOfBoundsException.
 */
import { throwJava } from "./java.ts";

export class IntStack {
  /** Stack depth. */
  private fDepth = 0;

  /** Stack data. */
  private fData: Int32Array | null = null;

  /** Returns the size of the stack. */
  size(): number {
    return this.fDepth;
  }

  /** Pushes a value onto the stack. */
  push(value: number): void {
    this.ensureCapacity(this.fDepth + 1);
    this.fData![this.fDepth++] = value;
  }

  /** Pops a value off of the stack. */
  pop(): number {
    const i = --this.fDepth;
    if (this.fData === null) throwJava("NullPointerException", "IntStack.pop");
    if (i < 0 || i >= this.fData.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
    return this.fData[i]!;
  }

  /** Clears the stack. */
  clear(): void {
    this.fDepth = 0;
  }

  /** Ensures capacity. */
  private ensureCapacity(size: number): boolean {
    if (this.fData === null) {
      // catch (NullPointerException e)
      this.fData = new Int32Array(32);
    } else if (size < 0 || size >= this.fData.length) {
      // catch (ArrayIndexOutOfBoundsException e)
      const newdata = new Int32Array(this.fData.length * 2);
      newdata.set(this.fData, 0);
      this.fData = newdata;
    } else {
      return this.fData[size] !== 0;
    }
    return true;
  }
}
