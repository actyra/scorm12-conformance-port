/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/CMStateSet.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The DFA builder's bit set: two ints for up to 64 bits, a (signed) byte array above that.
 * Left out (never run on the corpus): toString and intersection.
 *
 * Not Java: stateKey() is the set's value as a string. DFAContentModel.buildDFA keeps its states in a
 * java.util.Hashtable keyed by CMStateSet, whose equals/hashCode compare the bits; that table is only
 * ever probed with get/put, never enumerated, so a Map keyed by stateKey() finds exactly the same
 * entries (two sets have the same key iff isSameSet is true).
 */
import { VAL_CMSI } from "../ImplementationMessagesData.ts";
import { throwJava } from "../java.ts";
import { CMException } from "./CMException.ts";

export class CMStateSet {
  fBitCount = 0;
  fByteCount = 0;
  fBits1 = 0;
  fBits2 = 0;
  fByteArray: Int8Array | null = null;

  constructor(bitCount: number) {
    // Store the required bit count and insure its legal
    this.fBitCount = bitCount;
    if (this.fBitCount < 0) throw new CMException(VAL_CMSI);

    //
    //  Allocate the byte array if more than 64 bits are needed. Otherwise the two ints hold them.
    //
    if (this.fBitCount > 64) {
      this.fByteCount = (this.fBitCount / 8) | 0;
      if (this.fBitCount % 8 !== 0) this.fByteCount++;
      this.fByteArray = new Int8Array(this.fByteCount);
    }

    // Init all the bits to zero
    this.zeroBits();
  }

  private bytes(): Int8Array {
    if (this.fByteArray === null) throwJava("NullPointerException", "CMStateSet.fByteArray");
    return this.fByteArray;
  }

  getBit(bitToGet: number): boolean {
    if (bitToGet >= this.fBitCount) throw new CMException(VAL_CMSI);

    if (this.fBitCount < 65) {
      const mask = 0x1 << bitToGet % 32;
      if (bitToGet < 32) return (this.fBits1 & mask) !== 0;
      else return (this.fBits2 & mask) !== 0;
    } else {
      // Create the mask and byte values ((byte) cast: signed)
      const mask = ((0x1 << bitToGet % 8) << 24) >> 24;
      const ofs = bitToGet >> 3;

      // And access the right bit and byte
      return (this.bytes()[ofs]! & mask) !== 0;
    }
  }

  isEmpty(): boolean {
    if (this.fBitCount < 65) {
      return this.fBits1 === 0 && this.fBits2 === 0;
    } else {
      const a = this.bytes();
      for (let index = this.fByteCount - 1; index >= 0; index--) {
        if (a[index] !== 0) return false;
      }
    }
    return true;
  }

  isSameSet(setToCompare: CMStateSet): boolean {
    if (this.fBitCount !== setToCompare.fBitCount) return false;

    if (this.fBitCount < 65) {
      return this.fBits1 === setToCompare.fBits1 && this.fBits2 === setToCompare.fBits2;
    }

    const a = this.bytes();
    const b = setToCompare.bytes();
    for (let index = this.fByteCount - 1; index >= 0; index--) {
      if (a[index] !== b[index]) return false;
    }
    return true;
  }

  union(setToOr: CMStateSet): void {
    if (this.fBitCount < 65) {
      this.fBits1 |= setToOr.fBits1;
      this.fBits2 |= setToOr.fBits2;
    } else {
      const a = this.bytes();
      const b = setToOr.bytes();
      for (let index = this.fByteCount - 1; index >= 0; index--) a[index] = a[index]! | b[index]!;
    }
  }

  setBit(bitToSet: number): void {
    if (bitToSet >= this.fBitCount) throw new CMException(VAL_CMSI);

    if (this.fBitCount < 65) {
      const mask = 0x1 << bitToSet % 32;
      if (bitToSet < 32) {
        this.fBits1 &= ~mask;
        this.fBits1 |= mask;
      } else {
        this.fBits2 &= ~mask;
        this.fBits2 |= mask;
      }
    } else {
      // Create the mask and byte values ((byte) cast: signed)
      const mask = ((0x1 << bitToSet % 8) << 24) >> 24;
      const ofs = bitToSet >> 3;

      // And access the right bit and byte
      const a = this.bytes();
      a[ofs] = a[ofs]! & ~mask;
      a[ofs] = a[ofs]! | mask;
    }
  }

  setTo(srcSet: CMStateSet): void {
    // They have to be the same size
    if (this.fBitCount !== srcSet.fBitCount) throw new CMException(VAL_CMSI);

    if (this.fBitCount < 65) {
      this.fBits1 = srcSet.fBits1;
      this.fBits2 = srcSet.fBits2;
    } else {
      const a = this.bytes();
      const b = srcSet.bytes();
      for (let index = this.fByteCount - 1; index >= 0; index--) a[index] = b[index]!;
    }
  }

  zeroBits(): void {
    if (this.fBitCount < 65) {
      this.fBits1 = 0;
      this.fBits2 = 0;
    } else {
      const a = this.bytes();
      for (let index = this.fByteCount - 1; index >= 0; index--) a[index] = 0;
    }
  }

  /** equals(Object): false for anything that is not a CMStateSet */
  equals(o: unknown): boolean {
    if (!(o instanceof CMStateSet)) return false;
    return this.isSameSet(o);
  }

  hashCode(): number {
    if (this.fBitCount < 65) {
      return (this.fBits1 + Math.imul(this.fBits2, 31)) | 0;
    } else {
      let hash = 0;
      const a = this.bytes();
      for (let index = this.fByteCount - 1; index >= 0; index--) hash = (a[index]! + Math.imul(hash, 31)) | 0;
      return hash;
    }
  }

  /** Not Java: the set's value, for the Map that stands in for buildDFA's Hashtable (see the header). */
  stateKey(): string {
    if (this.fBitCount < 65) return this.fBitCount + ":" + this.fBits1 + "," + this.fBits2;
    return this.fBitCount + ":" + Array.from(this.bytes()).join(",");
  }
}
