/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/Hash2intTable.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Complete: a hashtable keyed by three ints with an int value (-1 when absent). The bucket index is
 * Java's int remainder, which is negative for a negative key sum; the Java array access then throws
 * ArrayIndexOutOfBoundsException, and so does this.
 */
import { throwJava } from "./java.ts";

const INITIAL_BUCKET_SIZE = 4;
const HASHTABLE_SIZE = 256;

export class Hash2intTable {
  private fHashTable: (Int32Array | null)[] = new Array<Int32Array | null>(HASHTABLE_SIZE).fill(null);

  /** fHashTable[hash] with Java's bounds check */
  private bucketAt(hash: number): Int32Array | null {
    if (hash < 0 || hash >= this.fHashTable.length) throwJava("ArrayIndexOutOfBoundsException", String(hash));
    return this.fHashTable[hash]!;
  }

  put(key1: number, key2: number, key3: number, value: number): void {
    const hash = ((key1 + key2 + key3 + 2) | 0) % HASHTABLE_SIZE;
    let bucket = this.bucketAt(hash);

    if (bucket === null) {
      bucket = new Int32Array(1 + 4 * INITIAL_BUCKET_SIZE);
      bucket[0] = 1;
      bucket[1] = key1;
      bucket[2] = key2;
      bucket[3] = key3;
      bucket[4] = value;
      this.fHashTable[hash] = bucket;
    } else {
      let count = bucket[0]!;
      let offset = 1 + 4 * count;
      if (offset === bucket.length) {
        const newSize = count + INITIAL_BUCKET_SIZE;
        const newBucket = new Int32Array(1 + 4 * newSize);
        newBucket.set(bucket.subarray(0, offset), 0);
        bucket = newBucket;
        this.fHashTable[hash] = bucket;
      }
      let found = false;
      let j = 1;
      for (let i = 0; i < count; i++) {
        if (bucket[j] === key1 && bucket[j + 1] === key2 && bucket[j + 2] === key3) {
          bucket[j + 3] = value;
          found = true;
          break;
        }
        j += 4;
      }
      if (!found) {
        bucket[offset++] = key1;
        bucket[offset++] = key2;
        bucket[offset++] = key3;
        bucket[offset] = value;
        bucket[0] = ++count;
      }
    }
  }

  get(key1: number, key2: number, key3: number): number {
    const hash = ((key1 + key2 + key3 + 2) | 0) % HASHTABLE_SIZE;
    const bucket = this.bucketAt(hash);

    if (bucket === null) {
      return -1;
    }
    const count = bucket[0]!;

    let j = 1;
    for (let i = 0; i < count; i++) {
      if (bucket[j] === key1 && bucket[j + 1] === key2 && bucket[j + 2] === key3) {
        return bucket[j + 3]!;
      }
      j += 4;
    }
    return -1;
  }
}
