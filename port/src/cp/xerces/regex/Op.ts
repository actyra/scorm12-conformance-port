/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/Op.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated (the coverage list): Op.<clinit>, createChar, createUnion, createClosure, createRange,
 * Op(int); CharOp (constructor, getData), UnionOp (constructor, addElement, size, elementAt), ChildOp
 * (constructor, setChild, getChild), ModifierOp (constructor, getData), RangeOp (constructor, getToken).
 *
 * Left out (never run on the corpus): the other factories (createDot, createAnchor, createCapture,
 * createNonGreedyClosure, createQuestion, createLook, createBackReference, createString,
 * createIndependent, createModifier, createCondition: stubs that throw XercesNotModeled, because
 * RegularExpression.compile calls them), ModifierOp.getData2, and the classes StringOp and ConditionOp.
 * The base-class virtual methods (size, elementAt, getChild, getData, getData2, getToken, getString)
 * were never run either: in Java they throw "Internal Error"; here they throw XercesNotModeled, so a
 * call that would have reached an untranslated override cannot answer wrongly.
 */
import { XercesNotModeled, throwJava } from "../java.ts";
import type { RangeToken, Token } from "./Token.ts";

export class Op {
  static readonly DOT = 0;
  static readonly CHAR = 1; // Single character
  static readonly RANGE = 3; // [a-zA-Z]
  static readonly NRANGE = 4; // [^a-zA-Z]
  static readonly ANCHOR = 5; // ^ $ ...
  static readonly STRING = 6; // literal String
  static readonly CLOSURE = 7; // X*
  static readonly NONGREEDYCLOSURE = 8; // X*?
  static readonly QUESTION = 9; // X?
  static readonly NONGREEDYQUESTION = 10; // X??
  static readonly UNION = 11; // X|Y
  static readonly CAPTURE = 15; // ( and )
  static readonly BACKREFERENCE = 16; // \1 \2 ...
  static readonly LOOKAHEAD = 20; // (?=...)
  static readonly NEGATIVELOOKAHEAD = 21; // (?!...)
  static readonly LOOKBEHIND = 22; // (?<=...)
  static readonly NEGATIVELOOKBEHIND = 23; // (?<!...)
  static readonly INDEPENDENT = 24; // (?>...)
  static readonly MODIFIER = 25; // (?ims-ims:...)
  static readonly CONDITION = 26; // (?(..)yes|no)

  static nofinstances = 0;
  static readonly COUNT = false;

  static createDot(): Op {
    throw new XercesNotModeled("Op.createDot ('.')");
  }
  static createChar(data: number): CharOp {
    if (Op.COUNT) Op.nofinstances++;
    return new CharOp(Op.CHAR, data);
  }
  static createAnchor(_data: number): CharOp {
    throw new XercesNotModeled("Op.createAnchor (anchors)");
  }
  static createCapture(_number: number, _next: Op | null): CharOp {
    throw new XercesNotModeled("Op.createCapture (capturing group)");
  }
  static createUnion(size: number): UnionOp {
    if (Op.COUNT) Op.nofinstances++;
    //System.err.println("Creates UnionOp");
    return new UnionOp(Op.UNION, size);
  }
  static createClosure(id: number): ChildOp {
    if (Op.COUNT) Op.nofinstances++;
    return new ModifierOp(Op.CLOSURE, id, -1);
  }
  static createNonGreedyClosure(): ChildOp {
    throw new XercesNotModeled("Op.createNonGreedyClosure");
  }
  static createQuestion(_nongreedy: boolean): ChildOp {
    throw new XercesNotModeled("Op.createQuestion (bounded repeat {n,m} with m > n)");
  }
  static createRange(tok: Token): RangeOp {
    if (Op.COUNT) Op.nofinstances++;
    return new RangeOp(Op.RANGE, tok);
  }
  static createLook(_type: number, _next: Op | null, _branch: Op | null): ChildOp {
    throw new XercesNotModeled("Op.createLook (lookahead/lookbehind)");
  }
  static createBackReference(_refno: number): CharOp {
    throw new XercesNotModeled("Op.createBackReference");
  }
  static createString(_literal: string | null): Op {
    throw new XercesNotModeled("Op.createString");
  }
  static createIndependent(_next: Op | null, _branch: Op | null): ChildOp {
    throw new XercesNotModeled("Op.createIndependent");
  }
  static createModifier(_next: Op | null, _branch: Op | null, _add: number, _mask: number): ModifierOp {
    throw new XercesNotModeled("Op.createModifier");
  }
  static createCondition(_next: Op | null, _ref: number, _conditionflow: Op | null, _yesflow: Op | null, _noflow: Op | null): Op {
    throw new XercesNotModeled("Op.createCondition");
  }

  type: number;
  next: Op | null = null;

  constructor(type: number) {
    this.type = type;
  }

  size(): number {
    // for UNION
    throw new XercesNotModeled("Op.size (type " + this.type + ")");
  }
  elementAt(_index: number): Op | null {
    // for UNIoN
    throw new XercesNotModeled("Op.elementAt (type " + this.type + ")");
  }
  getChild(): Op | null {
    // for CLOSURE, QUESTION
    throw new XercesNotModeled("Op.getChild (type " + this.type + ")");
  }
  // ModifierOp
  getData(): number {
    // CharOp  for CHAR, BACKREFERENCE, CAPTURE, ANCHOR,
    throw new XercesNotModeled("Op.getData (type " + this.type + ")");
  }
  getData2(): number {
    // ModifierOp
    throw new XercesNotModeled("Op.getData2 (type " + this.type + ")");
  }
  getToken(): RangeToken {
    // RANGE, NRANGE
    throw new XercesNotModeled("Op.getToken (type " + this.type + ")");
  }
  getString(): string | null {
    // STRING
    throw new XercesNotModeled("Op.getString (type " + this.type + ")");
  }
}

// ================================================================
export class CharOp extends Op {
  charData: number;
  constructor(type: number, data: number) {
    super(type);
    this.charData = data;
  }
  override getData(): number {
    return this.charData;
  }
}

// ================================================================
export class UnionOp extends Op {
  branches: (Op | null)[];
  constructor(type: number, _size: number) {
    super(type);
    this.branches = []; // new Vector(size): the size is only the initial capacity
  }
  addElement(op: Op | null): void {
    this.branches.push(op);
  }
  override size(): number {
    return this.branches.length;
  }
  override elementAt(index: number): Op | null {
    if (index < 0 || index >= this.branches.length) throwJava("ArrayIndexOutOfBoundsException", index + " >= " + this.branches.length);
    return this.branches[index]!;
  }
}

// ================================================================
export class ChildOp extends Op {
  child: Op | null = null;
  constructor(type: number) {
    super(type);
  }
  setChild(child: Op | null): void {
    this.child = child;
  }
  override getChild(): Op | null {
    return this.child;
  }
}
// ================================================================
export class ModifierOp extends ChildOp {
  v1: number;
  v2: number;
  constructor(type: number, v1: number, v2: number) {
    super(type);
    this.v1 = v1;
    this.v2 = v2;
  }
  override getData(): number {
    return this.v1;
  }
  // getData2() was never run (only a MODIFIER op reads it): left out, the base version throws XercesNotModeled.
}
// ================================================================
export class RangeOp extends Op {
  tok: Token;
  constructor(type: number, tok: Token) {
    super(type);
    this.tok = tok;
  }
  override getToken(): RangeToken {
    // (RangeToken)this.tok: the only caller passes a RANGE or NRANGE token, which is always a RangeToken
    return this.tok as RangeToken;
  }
}
