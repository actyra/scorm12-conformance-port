/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLAttrList.java),
 * Apache Software License 1.1. Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The Java keeps each column in chunks of 32 slots (int[][] / byte[][]), allocating a chunk the first
 * time an attribute lands in it. Chunks are only ever allocated for the chunk that holds fAttrCount,
 * so the allocated slots are always a prefix [0, 32 * chunks). Here each column is one flat array
 * holding that prefix; a read past it is the NullPointerException of an unallocated chunk, and a
 * negative slot is the ArrayIndexOutOfBoundsException of chunk -1.
 *
 * Left out: the org.xml.sax.AttributeList view (getAttributeList, getLength, getName(i), ...), which
 * only SAXParser uses.
 */
import { QName } from "./CharDataChunk.ts";
import { npe, throwJava } from "./java.ts";
import { EMPTY_STRING, type StringPool } from "./StringPool.ts";

const CHUNK_SHIFT = 5;
const CHUNK_SIZE = 1 << CHUNK_SHIFT;

const ATTFLAG_SPECIFIED = 1;
const ATTFLAG_LASTATTR = 2;
const ATTFLAG_NEEDSEARCH = 4;

export class XMLAttrList {
  private fStringPool: StringPool;
  private fCurrentHandle = -1;
  private fAttrCount = 0;
  private fAllocated = 0;
  private fAttPrefix: number[] = [];
  private fAttLocalpart: number[] = [];
  private fAttName: number[] = [];
  private fAttURI: number[] = [];
  private fAttValue: number[] = [];
  private fAttType: number[] = [];
  private fAttFlags: number[] = [];
  private fAttributeQName = new QName();

  constructor(stringPool: StringPool) {
    this.fStringPool = stringPool;
  }

  reset(stringPool: StringPool): void {
    this.fStringPool = stringPool;
    this.fCurrentHandle = -1;
    this.fAttrCount = 0;
  }

  /** the chunk lookup: chunk -1 is out of bounds, an unallocated chunk is null */
  private slot(attrIndex: number): number {
    if (attrIndex < 0) throwJava("ArrayIndexOutOfBoundsException", String(attrIndex >> CHUNK_SHIFT));
    if (attrIndex >= this.fAllocated) npe("XMLAttrList: unallocated chunk " + (attrIndex >> CHUNK_SHIFT));
    return attrIndex;
  }

  addAttrByName(attrName: number, attValue: number, attType: number, specified: boolean, search: boolean): number {
    this.fAttributeQName.setValues(-1, attrName, attrName);
    return this.addAttr(this.fAttributeQName, attValue, attType, specified, search);
  }

  addAttr(attribute: QName, attValue: number, attType: number, specified: boolean, search: boolean): number {
    if (search) {
      for (let attrIndex = this.fCurrentHandle; attrIndex < this.fAttrCount; attrIndex++) {
        if (this.fStringPool.equalNames(this.fAttName[this.slot(attrIndex)]!, attribute.rawname)) {
          return -1;
        }
      }
    }
    this.ensureCapacity(this.fAttrCount);
    const i = this.fAttrCount;
    this.fAttPrefix[i] = attribute.prefix;
    this.fAttLocalpart[i] = attribute.localpart;
    this.fAttName[i] = attribute.rawname;
    this.fAttURI[i] = attribute.uri;
    this.fAttValue[i] = attValue;
    this.fAttType[i] = attType;
    this.fAttFlags[i] = (specified ? ATTFLAG_SPECIFIED : 0) | (search ? ATTFLAG_NEEDSEARCH : 0);
    return this.fAttrCount++;
  }

  startAttrList(): number {
    this.fCurrentHandle = this.fAttrCount;
    return this.fCurrentHandle;
  }

  endAttrList(): number[] | null {
    if (this.fCurrentHandle === -1) return null;
    const oldHandle = this.fCurrentHandle;
    const attrIndex = this.fAttrCount - 1;
    this.fAttFlags[this.slot(attrIndex)]! |= ATTFLAG_LASTATTR;
    this.fCurrentHandle = -1;
    let dupCount = 0;
    let dupNames: number[] | null = null;
    for (let attrIndex1 = oldHandle + 1; attrIndex1 < this.fAttrCount; attrIndex1++) {
      if ((this.fAttFlags[this.slot(attrIndex1)]! & ATTFLAG_NEEDSEARCH) === 0) continue;
      for (let attrIndex2 = oldHandle; attrIndex2 < attrIndex1; attrIndex2++) {
        // the Java walks index2 down from attrIndex1 while attrIndex2 counts up: it compares
        // attrIndex1 with attrIndex1-1, attrIndex1-2, ..., oldHandle (the same set, reverse order)
        const other = attrIndex1 - (attrIndex2 - oldHandle) - 1;
        if (this.fStringPool.equalNames(this.fAttURI[attrIndex1]!, this.fAttURI[this.slot(other)]!) &&
            this.fStringPool.equalNames(this.fAttLocalpart[attrIndex1]!, this.fAttLocalpart[other]!)) {
          if (dupCount === 0) dupNames = [];
          // dupNames = new int[fAttrCount - oldHandle]: one slot per attribute, but every matching
          // pair takes a slot, so more pairs than attributes overflows it
          if (dupCount >= this.fAttrCount - oldHandle) throwJava("ArrayIndexOutOfBoundsException", String(dupCount));
          dupNames!.push(this.fAttName[attrIndex1]!);
          dupCount++;
        }
      }
    }
    return dupNames;
  }

  getAttrPrefix(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return -1;
    return this.fAttPrefix[attrIndex]!;
  }
  getAttrLocalpart(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return -1;
    return this.fAttLocalpart[attrIndex]!;
  }
  getAttrName(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return -1;
    return this.fAttName[attrIndex]!;
  }
  setAttrURI(attrIndex: number, uri: number): void {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return;
    this.fAttURI[attrIndex] = uri;
  }
  getAttrURI(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return -1;
    return this.fAttURI[attrIndex]!;
  }
  getAttValue(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return -1;
    return this.fAttValue[attrIndex]!;
  }
  setAttValue(attrIndex: number, attrValue: number): void {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return;
    this.fAttValue[attrIndex] = attrValue;
  }
  setAttType(attrIndex: number, attTypeIndex: number): void {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return;
    this.fAttType[attrIndex] = attTypeIndex;
  }
  getAttType(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return -1;
    return this.fAttType[attrIndex]!;
  }
  isSpecified(attrIndex: number): boolean {
    if (attrIndex < 0 || attrIndex >= this.fAttrCount) return true;
    return (this.fAttFlags[attrIndex]! & ATTFLAG_SPECIFIED) !== 0;
  }

  releaseAttrList(attrListHandle: number): void {
    if (attrListHandle === -1) return;
    let i = attrListHandle;
    while (true) {
      const last = (this.fAttFlags[this.slot(i)]! & ATTFLAG_LASTATTR) !== 0;
      this.fAttPrefix[i] = -1;
      this.fAttLocalpart[i] = -1;
      this.fAttName[i] = -1;
      this.fAttURI[i] = EMPTY_STRING;
      if ((this.fAttFlags[i]! & ATTFLAG_SPECIFIED) !== 0) this.fStringPool.releaseString(this.fAttValue[i]!);
      this.fAttValue[i] = -1;
      i++;
      if (last) break;
    }
    const lastIndex = i;
    if (this.fAttrCount === lastIndex) this.fAttrCount = attrListHandle;
  }

  getFirstAttr(attrListHandle: number): number {
    if (attrListHandle < 0 || attrListHandle >= this.fAttrCount) return -1;
    return attrListHandle;
  }

  getNextAttr(attrIndex: number): number {
    if (attrIndex < 0 || attrIndex + 1 >= this.fAttrCount) return -1;
    if ((this.fAttFlags[attrIndex]! & ATTFLAG_LASTATTR) !== 0) return -1;
    return attrIndex + 1;
  }

  /** ensureCapacity(chunk, index): allocate the chunk holding attrIndex (zero-filled, as new int[]) */
  private ensureCapacity(attrIndex: number): void {
    while (attrIndex >= this.fAllocated) {
      for (let k = 0; k < CHUNK_SIZE; k++) {
        this.fAttPrefix.push(0);
        this.fAttLocalpart.push(0);
        this.fAttName.push(0);
        this.fAttURI.push(0);
        this.fAttValue.push(0);
        this.fAttType.push(0);
        this.fAttFlags.push(0);
      }
      this.fAllocated += CHUNK_SIZE;
    }
  }
}
