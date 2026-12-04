/**
 * Translated from Apache Xerces-J 1.4.4 (no single source file: the Java platform behavior the
 * translated classes rely on), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Java semantics the translation needs and JavaScript does not give for free:
 *   - checked exceptions and their class hierarchy (XMLParser.parse() turns any Exception into a
 *     SAXException, but rethrows SAXException and IOException as they are)
 *   - char[] arrays that throw ArrayIndexOutOfBoundsException instead of answering undefined
 *   - Integer.toHexString and java.text.MessageFormat.format (the subset the message bundles use)
 *
 * Two errors here are not Java: XercesNotModeled (a construct whose code was not translated) and
 * XercesHang (the original never returns from this parse). Neither is ever turned into a SAXException.
 */

/** Simple class name -> superclass simple name, for the exceptions the translation throws or catches. */
const HIERARCHY: Record<string, string> = {
  Exception: "Throwable",
  RuntimeException: "Exception",
  NullPointerException: "RuntimeException",
  IllegalArgumentException: "RuntimeException",
  NumberFormatException: "IllegalArgumentException",
  IndexOutOfBoundsException: "RuntimeException",
  ArrayIndexOutOfBoundsException: "IndexOutOfBoundsException",
  StringIndexOutOfBoundsException: "IndexOutOfBoundsException",
  MissingResourceException: "RuntimeException",
  IOException: "Exception",
  MalformedURLException: "IOException",
  FileNotFoundException: "IOException",
  SAXException: "Exception",
  SAXParseException: "SAXException",
  SAXNotRecognizedException: "SAXException",
  SAXNotSupportedException: "SAXException",
  ClassCastException: "RuntimeException",
  CloneNotSupportedException: "Exception",
  UnsupportedEncodingException: "IOException",
  ConnectException: "IOException",
  UnknownHostException: "IOException",
  EmptyStackException: "RuntimeException",
  // org.apache.xerces.utils.URI.MalformedURIException extends IOException
  MalformedURIException: "IOException",
  // org.apache.xerces.validators.datatype
  XMLException: "Exception",
  InvalidDatatypeValueException: "XMLException",
  InvalidDatatypeFacetException: "XMLException",
  SchemaDateTimeException: "RuntimeException",
  // org.apache.xerces.validators.common.CMException
  CMException: "Exception",
  // org.apache.xerces.utils.regex.ParseException
  ParseException: "RuntimeException",
  // TraverseSchema's private ComplexTypeRecoverableError and ParticleRecoverableError
  ComplexTypeRecoverableError: "Exception",
  ParticleRecoverableError: "Exception",
};

/** A Java exception raised by translated code. */
export class JavaThrowable extends Error {
  readonly javaClass: string;
  /** Throwable.getMessage() */
  readonly javaMessage: string | null;
  constructor(javaClass: string, message: string | null = null) {
    super(message === null ? javaClass : `${javaClass}: ${message}`);
    this.name = "JavaThrowable";
    this.javaClass = javaClass;
    this.javaMessage = message;
  }
  isA(cls: string): boolean {
    let c: string | undefined = this.javaClass;
    while (c !== undefined) {
      if (c === cls) return true;
      c = HIERARCHY[c];
    }
    return false;
  }
}

export function throwJava(cls: string, message: string | null = null): never {
  throw new JavaThrowable(cls, message);
}

/** A NullPointerException: the translation dereferenced what Java would have found null. */
export function npe(what: string): never {
  throw new JavaThrowable("NullPointerException", what);
}

/** Thrown for a construct whose Xerces code path was not translated. Never wrapped as a SAXException. */
export class XercesNotModeled extends Error {
  constructor(what: string) {
    super(what);
    this.name = "XercesNotModeled";
  }
}

/** The original loops forever on this input (the oracle timed out); raised by the translation's loop guards. */
export class XercesHang extends Error {
  constructor(where: string) {
    super("Xerces 1.4.4 does not return from this parse: " + where);
    this.name = "XercesHang";
  }
}

/**
 * Not Java: the loop guard behind XercesHang. A loop that the original never leaves is one whose
 * observable state (reader id, reader offset, scanner state, ...) stops changing. Each pass calls
 * check() with that state; the same state LIMIT passes in a row raises XercesHang. A loop that is
 * making progress changes its key, so a long legitimate run is never cut off.
 */
export class NoProgressGuard {
  static readonly LIMIT = 10000;
  private readonly where: string;
  private last = "";
  private count = 0;
  constructor(where: string) {
    this.where = where;
  }
  check(key: string): void {
    if (key === this.last) {
      if (++this.count >= NoProgressGuard.LIMIT) throw new XercesHang(this.where + " (state " + key + ")");
    } else {
      this.last = key;
      this.count = 0;
    }
  }
}

/** Java char[]: a fixed-length array of UTF-16 code units. */
export type CharArray = Uint16Array;

export function newCharArray(n: number): CharArray {
  return new Uint16Array(n);
}

/** data[i] with Java's bounds check. */
export function charAt(data: CharArray, i: number): number {
  if (i < 0 || i >= data.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return data[i]!;
}

/** data[i] = v with Java's bounds check. */
export function setChar(data: CharArray, i: number, v: number): void {
  if (i < 0 || i >= data.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  data[i] = v & 0xffff;
}

/** System.arraycopy for char[]. */
export function arraycopy(src: CharArray, srcPos: number, dst: CharArray, dstPos: number, n: number): void {
  if (srcPos < 0 || dstPos < 0 || n < 0 || srcPos + n > src.length || dstPos + n > dst.length) throwJava("ArrayIndexOutOfBoundsException");
  dst.set(src.subarray(srcPos, srcPos + n), dstPos);
}

/** new String(char[] data, int offset, int count) */
export function newString(data: CharArray, offset: number, count: number): string {
  if (offset < 0 || count < 0 || offset + count > data.length) throwJava("StringIndexOutOfBoundsException");
  let s = "";
  for (let i = 0; i < count; i += 8192) s += String.fromCharCode(...data.subarray(offset + i, offset + Math.min(count, i + 8192)));
  return s;
}

/** String.hashCode(): s[0]*31^(n-1) + ... + s[n-1], in 32-bit int arithmetic. */
export function stringHashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

/** A Java object usable as a Hashtable key: a String (by value), or any object with Java identity semantics. */
export type JavaKey = string | object;

let nextIdentityHash = 1;
const identityHashes = new WeakMap<object, number>();

/**
 * Object.hashCode() for a key that is not a String. Java's identity hash is not reproducible; a table
 * keyed by such objects must not be enumerated by anything observable (each use says so where it is).
 */
function keyHash(k: JavaKey): number {
  if (typeof k === "string") return stringHashCode(k);
  let h = identityHashes.get(k);
  if (h === undefined) {
    h = nextIdentityHash++;
    identityHashes.set(k, h);
  }
  return h;
}

interface HashtableEntry<K, V> {
  hash: number;
  key: K;
  value: V;
  next: HashtableEntry<K, V> | null;
}

/**
 * java.util.Hashtable (JDK 8): the bucket array, head insertion within a bucket, rehash to 2n+1 when
 * count reaches threshold = (int)(capacity * loadFactor), and keys()/elements() enumerating from the
 * last bucket down to the first. Enumeration order is therefore exactly the JDK's for String keys.
 * A null key or value throws NullPointerException, as the JDK does.
 */
export class JavaHashtable<K extends JavaKey, V> {
  private table: (HashtableEntry<K, V> | null)[];
  private count = 0;
  private threshold: number;
  private readonly loadFactor: number;

  constructor(initialCapacity = 11, loadFactor = 0.75) {
    if (initialCapacity < 0) throwJava("IllegalArgumentException", "Illegal Capacity: " + initialCapacity);
    if (initialCapacity === 0) initialCapacity = 1;
    this.loadFactor = loadFactor;
    this.table = new Array<HashtableEntry<K, V> | null>(initialCapacity).fill(null);
    this.threshold = Math.min(Math.trunc(initialCapacity * loadFactor), 0x7fffffff - 8 + 1);
  }

  size(): number {
    return this.count;
  }

  isEmpty(): boolean {
    return this.count === 0;
  }

  get(key: K): V | null {
    if (key === null || key === undefined) npe("Hashtable.get(null)");
    const hash = keyHash(key);
    const index = (hash & 0x7fffffff) % this.table.length;
    for (let e: HashtableEntry<K, V> | null = this.table[index] ?? null; e !== null; e = e.next) {
      if (e.hash === hash && e.key === key) return e.value;
    }
    return null;
  }

  containsKey(key: K): boolean {
    if (key === null || key === undefined) npe("Hashtable.containsKey(null)");
    const hash = keyHash(key);
    const index = (hash & 0x7fffffff) % this.table.length;
    for (let e: HashtableEntry<K, V> | null = this.table[index] ?? null; e !== null; e = e.next) {
      if (e.hash === hash && e.key === key) return true;
    }
    return false;
  }

  private rehash(): void {
    const oldCapacity = this.table.length;
    const oldMap = this.table;
    const newCapacity = (oldCapacity << 1) + 1;
    const newMap = new Array<HashtableEntry<K, V> | null>(newCapacity).fill(null);
    this.threshold = Math.min(Math.trunc(newCapacity * this.loadFactor), 0x7fffffff - 8 + 1);
    this.table = newMap;
    for (let i = oldCapacity; i-- > 0;) {
      for (let old: HashtableEntry<K, V> | null = oldMap[i] ?? null; old !== null;) {
        const e = old;
        old = old.next;
        const index = (e.hash & 0x7fffffff) % newCapacity;
        e.next = newMap[index]!;
        newMap[index] = e;
      }
    }
  }

  /** put: the previous value, or null */
  put(key: K, value: V): V | null {
    if (value === null || value === undefined) npe("Hashtable.put(key, null)");
    if (key === null || key === undefined) npe("Hashtable.put(null, value)");
    let hash = keyHash(key);
    let index = (hash & 0x7fffffff) % this.table.length;
    for (let e: HashtableEntry<K, V> | null = this.table[index] ?? null; e !== null; e = e.next) {
      if (e.hash === hash && e.key === key) {
        const old = e.value;
        e.value = value;
        return old;
      }
    }
    if (this.count >= this.threshold) {
      this.rehash();
      hash = keyHash(key);
      index = (hash & 0x7fffffff) % this.table.length;
    }
    this.table[index] = { hash, key, value, next: this.table[index]! };
    this.count++;
    return null;
  }

  remove(key: K): V | null {
    if (key === null || key === undefined) npe("Hashtable.remove(null)");
    const hash = keyHash(key);
    const index = (hash & 0x7fffffff) % this.table.length;
    let prev: HashtableEntry<K, V> | null = null;
    for (let e: HashtableEntry<K, V> | null = this.table[index] ?? null; e !== null; prev = e, e = e.next) {
      if (e.hash === hash && e.key === key) {
        if (prev !== null) prev.next = e.next;
        else this.table[index] = e.next;
        this.count--;
        return e.value;
      }
    }
    return null;
  }

  clear(): void {
    for (let index = this.table.length; --index >= 0;) this.table[index] = null;
    this.count = 0;
  }

  /** keys(): a snapshot in the JDK's enumeration order (last bucket first, each chain head to tail) */
  keys(): K[] {
    const out: K[] = [];
    for (let i = this.table.length; i-- > 0;) {
      for (let e: HashtableEntry<K, V> | null = this.table[i] ?? null; e !== null; e = e.next) out.push(e.key);
    }
    return out;
  }

  /** elements(): the values in the same order as keys() */
  elements(): V[] {
    const out: V[] = [];
    for (let i = this.table.length; i-- > 0;) {
      for (let e: HashtableEntry<K, V> | null = this.table[i] ?? null; e !== null; e = e.next) out.push(e.value);
    }
    return out;
  }

  /** entrySet() iteration order (the same walk) */
  entries(): [K, V][] {
    const out: [K, V][] = [];
    for (let i = this.table.length; i-- > 0;) {
      for (let e: HashtableEntry<K, V> | null = this.table[i] ?? null; e !== null; e = e.next) out.push([e.key, e.value]);
    }
    return out;
  }

  /** Hashtable.clone(): a shallow copy with the same bucket layout */
  clone(): JavaHashtable<K, V> {
    const t = new JavaHashtable<K, V>(this.table.length, this.loadFactor);
    t.threshold = this.threshold;
    t.count = this.count;
    for (let i = 0; i < this.table.length; i++) {
      let src: HashtableEntry<K, V> | null = this.table[i] ?? null;
      let tail: HashtableEntry<K, V> | null = null;
      while (src !== null) {
        const copy: HashtableEntry<K, V> = { hash: src.hash, key: src.key, value: src.value, next: null };
        if (tail === null) t.table[i] = copy;
        else tail.next = copy;
        tail = copy;
        src = src.next;
      }
    }
    return t;
  }
}

/**
 * java.util.StringTokenizer(str, delim, returnDelims=false): the tokens, in order. A delimiter is
 * any char of `delim`; empty tokens are never returned.
 */
export function stringTokens(str: string, delim: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < str.length) {
    while (i < str.length && delim.indexOf(str[i]!) >= 0) i++;
    if (i >= str.length) break;
    const start = i;
    while (i < str.length && delim.indexOf(str[i]!) < 0) i++;
    out.push(str.substring(start, i));
  }
  return out;
}

/** java.util.Vector.toString() / AbstractCollection.toString() of Strings: "[a, b]" */
export function vectorToString(v: readonly (string | null)[]): string {
  return "[" + v.map((s) => (s === null ? "null" : s)).join(", ") + "]";
}

/** java.lang.String.trim() */
export function javaTrim(s: string): string {
  let b = 0;
  let e = s.length;
  while (b < e && s.charCodeAt(b) <= 0x20) b++;
  while (e > b && s.charCodeAt(e - 1) <= 0x20) e--;
  return s.substring(b, e);
}

/** Java int arithmetic: wrap to 32-bit two's complement. */
export function i32(n: number): number {
  return n | 0;
}

/** Integer.toHexString: lowercase, no padding, negative values as unsigned 32-bit. */
export function toHexString(n: number): string {
  return (n >>> 0).toString(16);
}

/**
 * java.text.MessageFormat.format(pattern, args) for String (or null) arguments.
 *
 * The pattern parse follows MessageFormat.applyPattern: '' is a quote, '...' quotes literal text, {n}
 * is an argument. A {n,type...} element would need a sub-format; none of the Xerces 1.4.4 bundles has
 * one (a scan of msg/XMLMessages.java and msg/ImplementationMessages.java for "{<digit>," finds none),
 * so it is not modeled. Formatting: an argument index past the end prints "{n}", a null prints "null".
 * A malformed pattern throws IllegalArgumentException, as the JDK does.
 */
export function messageFormat(pattern: string, args: readonly (string | null)[]): string {
  const SEG_RAW = 0;
  const SEG_INDEX = 1;
  const SEG_TYPE = 2;
  const SEG_MODIFIER = 3;
  const segments: string[] = ["", "", "", ""];
  let part = SEG_RAW;
  let inQuote = false;
  let braceStack = 0;
  let out = "";
  for (let i = 0; i < pattern.length; ++i) {
    const ch = pattern[i]!;
    if (part === SEG_RAW) {
      if (ch === "'") {
        if (i + 1 < pattern.length && pattern[i + 1] === "'") {
          segments[part] += ch;
          ++i;
        } else {
          inQuote = !inQuote;
        }
      } else if (ch === "{" && !inQuote) {
        part = SEG_INDEX;
        // the literal text so far is emitted before the argument, as format() does with its offsets
        out += segments[SEG_RAW];
        segments[SEG_RAW] = "";
      } else {
        segments[part] += ch;
      }
    } else {
      if (inQuote) {
        segments[part] += ch;
        if (ch === "'") inQuote = false;
      } else {
        switch (ch) {
          case ",":
            if (part < SEG_MODIFIER) part++;
            else segments[part] += ch;
            break;
          case "{":
            ++braceStack;
            segments[part] += ch;
            break;
          case "}":
            if (braceStack === 0) {
              part = SEG_RAW;
              out += formatArgument(segments, args);
              segments[SEG_INDEX] = "";
              segments[SEG_TYPE] = "";
              segments[SEG_MODIFIER] = "";
            } else {
              --braceStack;
              segments[part] += ch;
            }
            break;
          case " ":
            if (part !== SEG_TYPE || segments[SEG_TYPE]!.length > 0) segments[part] += ch;
            break;
          case "'":
            inQuote = true;
            segments[part] += ch;
            break;
          default:
            segments[part] += ch;
            break;
        }
      }
    }
  }
  if (braceStack === 0 && part !== 0) throwJava("IllegalArgumentException", "Unmatched braces in the pattern.");
  return out + segments[SEG_RAW];
}

function formatArgument(segments: string[], args: readonly (string | null)[]): string {
  const index = segments[1]!;
  // makeFormat: Integer.parseInt of the index segment
  if (!/^[+-]?\d+$/.test(index)) throwJava("IllegalArgumentException", "can't parse argument number: " + index);
  const n = parseInt(index, 10);
  if (n < 0) throwJava("IllegalArgumentException", "negative argument number: " + n);
  if (segments[2]!.length > 0) throw new XercesNotModeled("MessageFormat sub-format {" + index + "," + segments[2] + "}");
  if (n >= args.length) return "{" + n + "}";
  const a = args[n];
  return a === null || a === undefined ? "null" : a;
}
