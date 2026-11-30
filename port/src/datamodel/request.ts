/**
 * Port of org.adl.datamodels.cmi.CMIRequest: splits "cmi.a.b.0.c" into model / base category /
 * subcategories / array indices / element, and hands tokens out one at a time.
 *
 * Quirks reproduced exactly:
 *  - `pattern_counter` is STATIC (shared by every request). It is reset by done() or when an
 *    ELEMENT token is handed out; a request that throws before either leaves it advanced.
 *  - fixed 10-slot arrays; overflow and index -1 raise ArrayIndexOutOfBoundsException.
 *  - a trailing numeric token makes the element the previous subcategory (or throws when none).
 *  - set requests split "name,value" on commas with StringTokenizer, so empty segments vanish.
 */
import { StringTokenizer, isJava, parseJavaInt, throwJava } from "../java/runtime.ts";

const MODEL = 1;
const BASE_CATEGORY = 2;
const SUB_CATEGORY = 3;
const ARRAY_INDEX = 4;
const ELEMENT = 5;
const VALUE = 6;

let patternCounter = 2;

/** Bounds-checked Java array read. */
function at<T>(arr: T[], i: number): T {
  if (i < 0 || i >= arr.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return arr[i];
}

/** Bounds-checked Java array write. */
function put<T>(arr: T[], i: number, v: T): void {
  if (i < 0 || i >= arr.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  arr[i] = v;
}

/** new Integer(token) that reports NumberFormatException as null. */
function tryInt(s: string): number | null {
  try {
    return parseJavaInt(s);
  } catch (e) {
    if (isJava(e, "NumberFormatException")) return null;
    throw e;
  }
}

export class CMIRequest {
  static resetShared(): void {
    patternCounter = 2;
  }
  /** Exposed for oracle comparisons only. */
  static sharedPatternCounter(): number {
    return patternCounter;
  }

  private readonly request: string;
  private model = "";
  private baseCategory = "";
  private readonly numSub = 10;
  private readonly subcategory: string[];
  private numOfSubCategories = 0;
  private numOfSubCatReturned = 0;
  private readonly numInd = 10;
  private readonly index: number[];
  private numOfInd = 0;
  private numOfIndReturned = 0;
  private element = "";
  private setValue = "";
  private totalNumberOfTokens = 0;
  private tokensRequested = 1;
  private tokensProcessed = 0;
  private readonly getRequest: boolean;
  private readonly setRequest: boolean;
  private readonly numPat = 10;
  private readonly pattern: number[];

  constructor(request: string | null, isGet: boolean) {
    this.request = request ?? "null";
    this.getRequest = isGet;
    this.index = new Array<number>(this.numInd).fill(-1);
    this.pattern = new Array<number>(this.numPat).fill(-1);
    this.subcategory = new Array<string>(this.numSub).fill("-1");
    if (isGet) {
      this.setRequest = false;
      this.parseGetRequest(request);
    } else {
      this.setRequest = true;
      const st = new StringTokenizer(request, ",");
      const n2 = st.countTokens();
      let n3 = 0;
      const name = st.nextToken();
      n3++;
      let value = "";
      if (n2 !== 1) {
        while (n3 < n2) {
          value = value + st.nextToken();
          if (++n3 === n2) continue;
          value = value + ",";
        }
      }
      this.totalNumberOfTokens++;
      this.parseSetRequest(name, value);
    }
  }

  getModel(): string {
    return this.model;
  }
  isForASetRequest(): boolean {
    return this.setRequest;
  }
  isAKeywordRequest(): boolean {
    return this.isAChildrenRequest() || this.isACountRequest() || this.isAVersionRequest();
  }
  isAChildrenRequest(): boolean {
    return this.element === "_children";
  }
  isACountRequest(): boolean {
    return this.element === "_count";
  }
  isAVersionRequest(): boolean {
    return this.element === "_version";
  }
  getRequest_(): string {
    return this.request;
  }
  getBaseCategory(): string {
    this.tokensRequested++;
    return this.baseCategory;
  }
  getValue(): string {
    return this.setValue;
  }
  getElement(): string {
    return this.element;
  }
  getTotalNumTokens(): number {
    return this.totalNumberOfTokens;
  }
  getNumSubCat(): number {
    return this.numOfSubCategories;
  }
  getNumIndices(): number {
    return this.numOfInd;
  }
  getIndex(n: number): number {
    return at(this.index, n);
  }
  getSubCategory(n: number): string {
    return n >= 0 && n < 10 ? this.subcategory[n] : "-1";
  }

  private parseGetRequest(request: string | null): void {
    const st = new StringTokenizer(request, ".");
    this.totalNumberOfTokens += st.countTokens();
    this.model = st.nextToken();
    this.tokensProcessed++;
    this.pattern[0] = MODEL;
    this.baseCategory = st.nextToken();
    this.tokensProcessed++;
    this.pattern[1] = BASE_CATEGORY;
    if (st.hasMoreTokens()) {
      let done = false;
      while (!done) {
        if (this.onLastToken()) {
          const tok = st.nextToken();
          const num = tryInt(tok);
          if (num !== null) {
            const n = this.findNextIndexLoc();
            put(this.index, n, num);
            this.numOfInd++;
            let p = this.findNextPatternLoc();
            put(this.pattern, p, ARRAY_INDEX);
            this.element = at(this.subcategory, this.numOfSubCategories - 1);
            p = this.findNextPatternLoc();
            put(this.pattern, p, ELEMENT);
          } else {
            this.element = tok;
            const p = this.findNextPatternLoc();
            put(this.pattern, p, ELEMENT);
          }
          this.tokensProcessed++;
          done = true;
          continue;
        }
        this.determineNextToken(st);
      }
    } else {
      this.element = this.baseCategory;
    }
  }

  private parseSetRequest(name: string, value: string): void {
    const st = new StringTokenizer(name, ".");
    this.totalNumberOfTokens += st.countTokens();
    this.model = st.nextToken();
    this.tokensProcessed++;
    this.pattern[0] = MODEL;
    this.baseCategory = st.nextToken();
    this.tokensProcessed++;
    this.pattern[1] = BASE_CATEGORY;
    if (st.hasMoreTokens()) {
      let done = false;
      while (!done) {
        if (this.onLastToken()) {
          this.setValue = value;
          this.tokensProcessed++;
          const p = this.findNextPatternLoc();
          put(this.pattern, p, VALUE);
          done = true;
          continue;
        }
        if (this.totalNumberOfTokens - this.tokensProcessed === 2) {
          this.element = st.nextToken();
          this.tokensProcessed++;
          const p = this.findNextPatternLoc();
          put(this.pattern, p, ELEMENT);
          continue;
        }
        this.determineNextToken(st);
      }
    } else {
      this.setValue = value;
      this.tokensProcessed++;
      const p = this.findNextPatternLoc();
      put(this.pattern, p, VALUE);
    }
  }

  private determineNextToken(st: StringTokenizer): void {
    const tok = st.nextToken();
    this.tokensProcessed++;
    const num = tryInt(tok);
    if (num !== null) {
      const n = this.findNextIndexLoc();
      put(this.index, n, num);
      this.numOfInd++;
      const p = this.findNextPatternLoc();
      put(this.pattern, p, ARRAY_INDEX);
    } else {
      const n = this.findNextSubLoc();
      put(this.subcategory, n, tok);
      this.numOfSubCategories++;
      const p = this.findNextPatternLoc();
      put(this.pattern, p, SUB_CATEGORY);
    }
  }

  private onLastToken(): boolean {
    return this.totalNumberOfTokens - this.tokensProcessed === 1;
  }

  /** Hands out the next token according to the shared pattern cursor. */
  getNextToken(): string {
    let s = "";
    if (patternCounter < 0 || patternCounter >= this.pattern.length) return s; // caught IndexOutOfBounds
    const kind = this.pattern[patternCounter];
    if (kind === SUB_CATEGORY) {
      if (this.numOfSubCatReturned >= 0 && this.numOfSubCatReturned < this.subcategory.length) {
        s = this.subcategory[this.numOfSubCatReturned];
        this.numOfSubCatReturned++;
      }
    } else if (kind === ARRAY_INDEX) {
      if (this.numOfIndReturned >= 0 && this.numOfIndReturned < this.index.length) {
        const n = this.index[this.numOfIndReturned];
        this.numOfIndReturned++;
        s = String(n);
      }
    } else if (kind === ELEMENT) {
      s = this.element;
      patternCounter = 2;
    } else if (kind === VALUE) {
      s = this.setValue;
    }
    if (kind !== ELEMENT) patternCounter++;
    this.tokensRequested++;
    return s;
  }

  hasMoreTokensToProcess(): boolean {
    if (this.setRequest) return this.totalNumberOfTokens - 1 - this.tokensRequested !== 0;
    return this.totalNumberOfTokens - this.tokensRequested !== 0;
  }

  done(): void {
    patternCounter = 2;
    this.tokensRequested = 1;
    this.numOfSubCatReturned = 0;
    this.numOfIndReturned = 0;
  }

  private findNextPatternLoc(): number {
    for (let i = 0; i <= this.numPat; i++) if (at(this.pattern, i) === -1) return i;
    return -1;
  }

  private findNextIndexLoc(): number {
    for (let i = 0; i <= this.numInd; i++) if (at(this.index, i) === -1) return i;
    return -1;
  }

  private findNextSubLoc(): number {
    for (let i = 0; i <= this.numSub; i++) if (at(this.subcategory, i).toLowerCase() === "-1") return i;
    return -1;
  }
}
