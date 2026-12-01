/**
 * Java-semantics shim.
 *
 * The ADL test suite's behavior depends on JVM details (StringTokenizer collapsing empty
 * tokens, Integer/Double parsing rules, Vector bounds checks, Double.compareTo ordering,
 * exceptions that are swallowed or propagated). This module reproduces those details so
 * the TypeScript port answers exactly like the original classes.
 *
 * Profiles:
 *   "1.4" - rules of the JRE the suite shipped for (1.3.1 / 1.4.2). DEFAULT.
 *   "8"   - rules of the Java 8 runtime used to generate the oracle vectors.
 * Known differences: Java 7+ Integer.parseInt accepts a leading '+'; Java 5+ Double parsing
 * accepts hexadecimal floating-point literals ("0x1.8p1").
 */

export type JavaProfile = "1.4" | "8";

let profile: JavaProfile = "1.4";

export function setJavaProfile(p: JavaProfile): void {
  profile = p;
}

export function getJavaProfile(): JavaProfile {
  return profile;
}

/** Exception hierarchy, by simple class name -> parent simple class name. */
const HIERARCHY: Record<string, string> = {
  RuntimeException: "Exception",
  IllegalArgumentException: "RuntimeException",
  NumberFormatException: "IllegalArgumentException",
  IndexOutOfBoundsException: "RuntimeException",
  ArrayIndexOutOfBoundsException: "IndexOutOfBoundsException",
  StringIndexOutOfBoundsException: "IndexOutOfBoundsException",
  NoSuchElementException: "RuntimeException",
  NullPointerException: "RuntimeException",
  ClassCastException: "RuntimeException",
  /** org.w3c.dom.DOMException */
  DOMException: "RuntimeException",
};

/** A Java exception thrown by ported code. `javaClass` is the simple class name. */
export class JavaException extends Error {
  readonly javaClass: string;
  constructor(javaClass: string, message = "") {
    super(message === "" ? javaClass : `${javaClass}: ${message}`);
    this.name = "JavaException";
    this.javaClass = javaClass;
  }
  /** instanceof by Java class name, following the hierarchy above. */
  isA(cls: string): boolean {
    let c: string | undefined = this.javaClass;
    while (c !== undefined) {
      if (c === cls) return true;
      c = HIERARCHY[c];
    }
    return false;
  }
}

export function isJava(e: unknown, cls: string): e is JavaException {
  return e instanceof JavaException && e.isA(cls);
}

export function throwJava(cls: string, message = ""): never {
  throw new JavaException(cls, message);
}

/** java.util.StringTokenizer with returnDelims=false: delimiters are a SET of chars; empty tokens never appear. */
export class StringTokenizer {
  private readonly tokens: string[];
  private pos = 0;
  constructor(str: string | null, delims: string) {
    if (str === null) throwJava("NullPointerException");
    this.tokens = [];
    let cur = "";
    for (const ch of str) {
      if (delims.includes(ch)) {
        if (cur !== "") this.tokens.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur !== "") this.tokens.push(cur);
  }
  countTokens(): number {
    return this.tokens.length - this.pos;
  }
  hasMoreTokens(): boolean {
    return this.pos < this.tokens.length;
  }
  nextToken(): string {
    if (this.pos >= this.tokens.length) throwJava("NoSuchElementException");
    return this.tokens[this.pos++];
  }
}

const ND = /^\p{Nd}$/u;

/** Character.digit(ch, 10) for one UTF-16 code unit; -1 when not a decimal digit. */
export function javaDigit(unit: string): number {
  if (unit >= "0" && unit <= "9") return unit.charCodeAt(0) - 48;
  if (!ND.test(unit)) return -1;
  // Unicode Nd digits occur in contiguous runs of ten starting at the digit zero.
  let cp = unit.charCodeAt(0);
  let start = cp;
  while (start > 0 && ND.test(String.fromCharCode(start - 1))) start--;
  return (cp - start) % 10;
}

/** new Integer(String) / Integer.parseInt(String) (radix 10). */
export function parseJavaInt(s: string | null): number {
  if (s === null) throwJava("NumberFormatException", "null");
  const len = s.length;
  if (len === 0) throwJava("NumberFormatException", `For input string: "${s}"`);
  let i = 0;
  let negative = false;
  const first = s[0];
  if (first === "-" || (first === "+" && profile === "8")) {
    negative = first === "-";
    i = 1;
    if (len === 1) throwJava("NumberFormatException", `For input string: "${s}"`);
  }
  let result = 0;
  for (; i < len; i++) {
    const d = javaDigit(s[i]);
    if (d < 0) throwJava("NumberFormatException", `For input string: "${s}"`);
    result = result * 10 + d;
    if (result > 2147483648) throwJava("NumberFormatException", `For input string: "${s}"`);
  }
  if (!negative && result > 2147483647) throwJava("NumberFormatException", `For input string: "${s}"`);
  return negative ? -result : result;
}

const DEC_RE = /^[+-]?(?:(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[fFdD]?$/;
const SPECIAL_RE = /^([+-]?)(NaN|Infinity)$/;
const HEX_RE = /^([+-]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?[pP]([+-]?\d+)[fFdD]?$/;

/** String.trim(): strips every char <= U+0020 from both ends. */
export function javaTrim(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && s.charCodeAt(a) <= 32) a++;
  while (b > a && s.charCodeAt(b - 1) <= 32) b--;
  return s.slice(a, b);
}

/** new Double(String) / Double.valueOf(String). */
export function parseJavaDouble(s: string | null): number {
  if (s === null) throwJava("NullPointerException");
  const t = javaTrim(s);
  const bad = (): never => throwJava("NumberFormatException", t === "" ? "empty String" : `For input string: "${t}"`);
  if (t === "") bad();
  const sp = SPECIAL_RE.exec(t);
  if (sp) {
    if (sp[2] === "NaN") return Number.NaN;
    return sp[1] === "-" ? -Infinity : Infinity;
  }
  if (DEC_RE.test(t)) {
    const body = /[fFdD]$/.test(t) ? t.slice(0, -1) : t;
    return Number(body);
  }
  if (profile === "8") {
    const hx = HEX_RE.exec(t);
    if (hx && (hx[2] + (hx[3] ?? "")).length > 0) {
      const intPart = hx[2];
      const frac = hx[3] ?? "";
      let mant = 0;
      for (const c of intPart + frac) mant = mant * 16 + parseInt(c, 16);
      const v = mant * Math.pow(2, parseInt(hx[4], 10) - 4 * frac.length);
      return hx[1] === "-" ? -v : v;
    }
  }
  return bad();
}

/** Double.compareTo: total order with -0.0 < 0.0 and NaN greater than everything (NaN == NaN). */
export function compareJavaDouble(a: number, b: number): number {
  if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1;
  if (Number.isNaN(b)) return -1;
  if (a < b) return -1;
  if (a > b) return 1;
  if (a === 0 && b === 0) {
    const na = Object.is(a, -0);
    const nb = Object.is(b, -0);
    if (na === nb) return 0;
    return na ? -1 : 1;
  }
  return 0;
}

/** java.util.Vector subset with the original bounds-check behavior (all violations -> ArrayIndexOutOfBoundsException). */
export class JavaVector<T> {
  private items: T[] = [];
  size(): number {
    return this.items.length;
  }
  isEmpty(): boolean {
    return this.items.length === 0;
  }
  elementAt(i: number): T {
    if (i >= this.items.length || i < 0) throwJava("ArrayIndexOutOfBoundsException", String(i));
    return this.items[i];
  }
  get(i: number): T {
    return this.elementAt(i);
  }
  set(i: number, v: T): T {
    if (i >= this.items.length || i < 0) throwJava("ArrayIndexOutOfBoundsException", String(i));
    const old = this.items[i];
    this.items[i] = v;
    return old;
  }
  /** add(index, element) == insertElementAt(element, index) */
  add(i: number, v: T): void {
    if (i > this.items.length || i < 0) throwJava("ArrayIndexOutOfBoundsException", String(i));
    this.items.splice(i, 0, v);
  }
  addElement(v: T): void {
    this.items.push(v);
  }
  contains(v: T): boolean {
    return this.items.includes(v);
  }
  removeAllElements(): void {
    this.items = [];
  }
  toArray(): T[] {
    return [...this.items];
  }
}

/** String.valueOf(Object) for values arriving from JavaScript through LiveConnect. */
export function javaValueOf(s: string | null): string {
  return s === null ? "null" : s;
}

/** String.substring(begin, end) with Java bounds checking. */
export function javaSubstring(s: string, begin: number, end: number = s.length): string {
  if (begin < 0 || end > s.length || begin > end) throwJava("StringIndexOutOfBoundsException", String(end));
  return s.substring(begin, end);
}
