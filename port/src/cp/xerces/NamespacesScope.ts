/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/NamespacesScope.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Each depth's row is the Java int[] with its fill count in slot 0. Left out: clone() and the copying
 * constructor (only the schema validator clones a scope).
 */
import { EMPTY_STRING } from "./StringPool.ts";
import { npe, throwJava } from "./java.ts";

export interface NamespacesHandler {
  startNamespaceDeclScope(prefix: number, uri: number): void;
  endNamespaceDeclScope(prefix: number): void;
}

export class NamespacesScope {
  private fHandler: NamespacesHandler;
  private fElementDepth = 0;
  private fNamespaceMappings: (number[] | null)[] = new Array<number[] | null>(8).fill(null);

  constructor(handler?: NamespacesHandler) {
    this.fHandler = handler ?? { startNamespaceDeclScope() {}, endNamespaceDeclScope() {} };
    const row = new Array<number>(9).fill(0);
    row[0] = 1;
    this.fNamespaceMappings[0] = row;
  }

  private row(depth: number): number[] {
    if (depth < 0 || depth >= this.fNamespaceMappings.length) throwJava("ArrayIndexOutOfBoundsException", String(depth));
    return this.fNamespaceMappings[depth] ?? npe("NamespacesScope: no mappings at depth " + depth);
  }

  setNamespaceForPrefix(prefix: number, namespace: number): void {
    let row = this.row(this.fElementDepth);
    let offset = row[0]!;
    if (offset === row.length) {
      const newMappings = row.slice(0, offset);
      for (let k = 0; k < 8; k++) newMappings.push(0);
      this.fNamespaceMappings[this.fElementDepth] = newMappings;
      row = newMappings;
    }
    row[offset++] = prefix;
    row[offset++] = namespace;
    row[0] = offset;
    if (this.fElementDepth > 0) this.fHandler.startNamespaceDeclScope(prefix, namespace);
  }

  getNamespaceForPrefix(prefix: number): number {
    for (let depth = this.fElementDepth; depth >= 0; depth--) {
      const row = this.row(depth);
      const offset = row[0]!;
      for (let i = 1; i < offset; i += 2) {
        if (prefix === row[i]) return row[i + 1]!;
      }
    }
    return EMPTY_STRING;
  }

  increaseDepth(): void {
    this.fElementDepth++;
    if (this.fElementDepth === this.fNamespaceMappings.length) {
      const grown = this.fNamespaceMappings.slice(0, this.fElementDepth);
      for (let k = 0; k < 8; k++) grown.push(null);
      this.fNamespaceMappings = grown;
    }
    if (this.fNamespaceMappings[this.fElementDepth] === null) {
      this.fNamespaceMappings[this.fElementDepth] = new Array<number>(9).fill(0);
    }
    this.row(this.fElementDepth)[0] = 1;
  }

  decreaseDepth(): void {
    if (this.fElementDepth > 0) {
      const row = this.row(this.fElementDepth);
      let offset = row[0]!;
      while (offset > 1) {
        offset -= 2;
        this.fHandler.endNamespaceDeclScope(row[offset]!);
      }
    }
    this.fElementDepth--;
  }
}
