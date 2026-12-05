/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/ContentLeafNameTypeVector.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The default constructor and setValues. Left out (never run on the corpus): the two other
 * constructors. setValues copies the QName references (System.arraycopy of a QName[]), not the QNames.
 */
import type { QName } from "../CharDataChunk.ts";
import { throwJava } from "../java.ts";

export class ContentLeafNameTypeVector {
  leafNames: (QName | null)[] | null = null;
  leafTypes: Int32Array | null = null;
  leafCount = 0;

  setValues(names: readonly (QName | null)[], types: Int32Array, count: number): void {
    if (count > 0) {
      this.leafNames = new Array<QName | null>(count).fill(null);
      this.leafTypes = new Int32Array(count);
      this.leafCount = count;
      if (count > names.length || count > types.length) throwJava("ArrayIndexOutOfBoundsException", "arraycopy");
      for (let i = 0; i < count; i++) this.leafNames[i] = names[i] ?? null;
      this.leafTypes.set(types.subarray(0, count), 0);
    }
  }
}
