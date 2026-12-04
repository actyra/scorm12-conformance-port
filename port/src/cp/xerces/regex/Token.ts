/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/Token.java and
 * src/org/apache/xerces/utils/regex/RangeToken.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated (the coverage list for the package): Token.<clinit> in full (the token_* constants, the
 * categories / categoryNames / blockNames / blockRanges tables, token_grapheme / token_ccs), the
 * createParen / createClosure / createConcat (both) / createUnion / createRange / createChar / createAnchor
 * factories, Token(int), complementRanges and getMinLength; the inner classes CharToken (constructor,
 * getChar), ConcatToken (constructor, size, getChild), ClosureToken (constructor, getChild,
 * setMin/setMax/getMin/getMax), ParenToken (constructor, getChild, getParenNumber) and UnionToken
 * (constructor, addChild, size, getChild); and RangeToken (constructor, addRange, isSorted, setSorted,
 * isCompacted, setCompacted, sortRanges, compactRanges, complementRanges, match, createMap).
 *
 * Left out (never run on the corpus): the other factories (createEmpty, createNGClosure, createString
 * are stubs that throw XercesNotModeled because translated code calls them), the base-class versions of
 * the virtual methods (size, getChild, addChild, addRange, getMin, getChar, getString, ...: every
 * translated token overrides the ones it needs, so reaching a base version means a subclass method that
 * was not translated, and it throws XercesNotModeled), getMaxLength, analyzeFirstCharacter,
 * findFixedString, toString, getRange, getGraphemePattern, getCombiningCharacterSequence, the classes
 * StringToken / ConditionToken / ModifierToken / FixedStringContainer, and in RangeToken mergeRanges,
 * subtractRanges, intersectRanges, getCaseInsensitiveToken, dumpRanges, toString (stubs that throw
 * XercesNotModeled where translated code calls them).
 *
 * Module layout (not Java): RangeToken extends Token, and Token's static initializer builds RangeTokens.
 * Under ESM, two modules that need each other at load time (class extends on one side, the static
 * initializer on the other) fail with a TDZ ReferenceError whichever is imported first, so both classes
 * live in this module and RangeToken.ts re-exports RangeToken. The body of Token.<clinit>'s static block
 * is Token.clinit(), called once at the bottom of this module after RangeToken is defined; Java runs it on
 * first use of Token, which nothing here can observe.
 *
 * int[] is an Int32Array (ranges and map never hold anything but ints); a read or write that Java could
 * make out of bounds goes through iget/iset (ArrayIndexOutOfBoundsException).
 */
import { JavaHashtable, XercesNotModeled, npe, throwJava } from "../java.ts";
import * as REUtil from "./REUtil.ts";

/** int[] element read with Java's bounds check. */
function iget(a: Int32Array, i: number): number {
  if (i < 0 || i >= a.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return a[i]!;
}

/** int[] element write with Java's bounds check. */
function iset(a: Int32Array, i: number, v: number): void {
  if (i < 0 || i >= a.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  a[i] = v;
}

/** Vector.elementAt with its bounds check. */
function elementAt<T>(v: T[], index: number): T {
  if (index < 0 || index >= v.length) throwJava("ArrayIndexOutOfBoundsException", index + " >= " + v.length);
  return v[index]!;
}

const C = (s: string): number => s.charCodeAt(0);

/**
 * This class represents a node in parse tree.
 */
export class Token {
  static readonly COUNTTOKENS = true;
  static tokens = 0;

  static readonly CHAR = 0; // Literal char
  static readonly DOT = 11; // .
  static readonly CONCAT = 1; // XY
  static readonly UNION = 2; // X|Y|Z
  static readonly CLOSURE = 3; // X*
  static readonly RANGE = 4; // [a-zA-Z] etc.
  static readonly NRANGE = 5; // [^a-zA-Z] etc.
  static readonly PAREN = 6; // (X) or (?:X)
  static readonly EMPTY = 7; //
  static readonly ANCHOR = 8; // ^ $ \b \B \< \> \A \Z \z
  static readonly NONGREEDYCLOSURE = 9; // *? +?
  static readonly STRING = 10; // strings
  static readonly BACKREFERENCE = 12; // back references
  static readonly LOOKAHEAD = 20; // (?=...)
  static readonly NEGATIVELOOKAHEAD = 21; // (?!...)
  static readonly LOOKBEHIND = 22; // (?<=...)
  static readonly NEGATIVELOOKBEHIND = 23; // (?<!...)
  static readonly INDEPENDENT = 24; // (?>...)
  static readonly MODIFIERGROUP = 25; // (?ims-ims:...)
  static readonly CONDITION = 26; // (?(...)yes|no)

  static readonly UTF16_MAX = 0x10ffff;

  type: number;

  static token_dot: Token | null = null;
  static token_0to9: Token | null = null;
  static token_wordchars: Token | null = null;
  static token_not_0to9: Token | null = null;
  static token_not_wordchars: Token | null = null;
  static token_spaces: Token | null = null;
  static token_not_spaces: Token | null = null;
  static token_empty: Token | null = null;
  static token_linebeginning: Token | null = null;
  static token_linebeginning2: Token | null = null;
  static token_lineend: Token | null = null;
  static token_stringbeginning: Token | null = null;
  static token_stringend: Token | null = null;
  static token_stringend2: Token | null = null;
  static token_wordedge: Token | null = null;
  static token_not_wordedge: Token | null = null;
  static token_wordbeginning: Token | null = null;
  static token_wordend: Token | null = null;

  /**
   * Not Java: the static { ... } block of Token.<clinit>, run once at the bottom of this module (see the
   * header). The other static fields of <clinit> are initialized where they are declared.
   */
  static clinit(): void {
    Token.token_empty = new Token(Token.EMPTY);

    Token.token_linebeginning = Token.createAnchor(C("^"));
    Token.token_linebeginning2 = Token.createAnchor(C("@"));
    Token.token_lineend = Token.createAnchor(C("$"));
    Token.token_stringbeginning = Token.createAnchor(C("A"));
    Token.token_stringend = Token.createAnchor(C("z"));
    Token.token_stringend2 = Token.createAnchor(C("Z"));
    Token.token_wordedge = Token.createAnchor(C("b"));
    Token.token_not_wordedge = Token.createAnchor(C("B"));
    Token.token_wordbeginning = Token.createAnchor(C("<"));
    Token.token_wordend = Token.createAnchor(C(">"));

    Token.token_dot = new Token(Token.DOT);

    Token.token_0to9 = Token.createRange();
    Token.token_0to9.addRange(C("0"), C("9"));
    Token.token_wordchars = Token.createRange();
    Token.token_wordchars.addRange(C("0"), C("9"));
    Token.token_wordchars.addRange(C("A"), C("Z"));
    Token.token_wordchars.addRange(C("_"), C("_"));
    Token.token_wordchars.addRange(C("a"), C("z"));
    Token.token_spaces = Token.createRange();
    Token.token_spaces.addRange(C("\t"), C("\t"));
    Token.token_spaces.addRange(C("\n"), C("\n"));
    Token.token_spaces.addRange(C("\f"), C("\f"));
    Token.token_spaces.addRange(C("\r"), C("\r"));
    Token.token_spaces.addRange(C(" "), C(" "));

    Token.token_not_0to9 = Token.complementRanges(Token.token_0to9);
    Token.token_not_wordchars = Token.complementRanges(Token.token_wordchars);
    Token.token_not_spaces = Token.complementRanges(Token.token_spaces);
  }

  static createParen(child: Token, pnumber: number): ParenToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new ParenToken(Token.PAREN, child, pnumber);
  }
  static createClosure(tok: Token): ClosureToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new ClosureToken(Token.CLOSURE, tok);
  }
  /** Token.createNGClosure: never run on the corpus. */
  static createNGClosure(_tok: Token): ClosureToken {
    throw new XercesNotModeled("Token.createNGClosure (non-greedy closure)");
  }
  /** createConcat(Token, Token) */
  static createConcat_OO(tok1: Token, tok2: Token): ConcatToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new ConcatToken(tok1, tok2);
  }
  /** createConcat() */
  static createConcat_(): UnionToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new UnionToken(Token.CONCAT); // *** It is not a bug.
  }
  static createUnion(): UnionToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new UnionToken(Token.UNION);
  }
  /** Token.createEmpty: never run on the corpus (an empty pattern, an empty branch of '|'). */
  static createEmpty(): Token {
    throw new XercesNotModeled("Token.createEmpty (empty pattern or empty alternative)");
  }
  static createRange(): RangeToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new RangeToken(Token.RANGE);
  }
  static createChar(ch: number): CharToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new CharToken(Token.CHAR, ch);
  }
  private static createAnchor(ch: number): CharToken {
    if (Token.COUNTTOKENS) Token.tokens++;
    return new CharToken(Token.ANCHOR, ch);
  }
  /** Token.createString: never run on the corpus (two adjacent literal characters merge into a STRING token). */
  static createString(_str: string | null): Token {
    throw new XercesNotModeled("Token.createString (adjacent literal characters)");
  }

  /** protected Token(int type); public here because the static initializer (Token.clinit) calls it. */
  constructor(type: number) {
    this.type = type;
  }

  /**
   * A number of children.
   */
  size(): number {
    throw new XercesNotModeled("Token.size (type " + this.type + ")");
  }
  getChild(_index: number): Token {
    throw new XercesNotModeled("Token.getChild (type " + this.type + ")");
  }
  addChild(_tok: Token | null): void {
    throw new XercesNotModeled("Token.addChild (type " + this.type + ")");
  }

  // for RANGE or NRANGE
  addRange(_start: number, _end: number): void {
    throw new XercesNotModeled("Token.addRange (type " + this.type + ")");
  }
  sortRanges(): void {
    throw new XercesNotModeled("Token.sortRanges (type " + this.type + ")");
  }
  compactRanges(): void {
    throw new XercesNotModeled("Token.compactRanges (type " + this.type + ")");
  }
  mergeRanges(_tok: Token): void {
    throw new XercesNotModeled("Token.mergeRanges (type " + this.type + ")");
  }
  subtractRanges(_tok: Token): void {
    throw new XercesNotModeled("Token.subtractRanges (type " + this.type + ")");
  }
  static complementRanges(tok: Token): Token {
    return RangeToken.complementRanges(tok);
  }

  setMin(_min: number): void {
    // for CLOSURE
    throw new XercesNotModeled("Token.setMin (type " + this.type + ")");
  }
  setMax(_max: number): void {
    // for CLOSURE
    throw new XercesNotModeled("Token.setMax (type " + this.type + ")");
  }
  getMin(): number {
    // for CLOSURE
    throw new XercesNotModeled("Token.getMin (type " + this.type + ")");
  }
  getMax(): number {
    // for CLOSURE
    throw new XercesNotModeled("Token.getMax (type " + this.type + ")");
  }
  getReferenceNumber(): number {
    // for STRING
    throw new XercesNotModeled("Token.getReferenceNumber (type " + this.type + ")");
  }
  getString(): string | null {
    // for STRING
    throw new XercesNotModeled("Token.getString (type " + this.type + ")");
  }

  getParenNumber(): number {
    throw new XercesNotModeled("Token.getParenNumber (type " + this.type + ")");
  }
  getChar(): number {
    throw new XercesNotModeled("Token.getChar (type " + this.type + ")");
  }

  /**
   * How many characters are needed?
   */
  getMinLength(): number {
    switch (this.type) {
      case Token.CONCAT: {
        let sum = 0;
        for (let i = 0; i < this.size(); i++) sum += this.getChild(i).getMinLength();
        return sum;
      }

      case Token.CONDITION:
      case Token.UNION: {
        if (this.size() === 0) return 0;
        let ret = this.getChild(0).getMinLength();
        for (let i = 1; i < this.size(); i++) {
          const min = this.getChild(i).getMinLength();
          if (min < ret) ret = min;
        }
        return ret;
      }

      case Token.CLOSURE:
      case Token.NONGREEDYCLOSURE:
        if (this.getMin() >= 0) return Math.imul(this.getMin(), this.getChild(0).getMinLength());
        return 0;

      case Token.EMPTY:
      case Token.ANCHOR:
        return 0;

      case Token.DOT:
      case Token.CHAR:
      case Token.RANGE:
      case Token.NRANGE:
        return 1;

      case Token.INDEPENDENT:
      case Token.PAREN:
      case Token.MODIFIERGROUP:
        return this.getChild(0).getMinLength();

      case Token.BACKREFERENCE:
        return 0; // *******

      case Token.STRING:
        return (this.getString() ?? npe("Token.getString()")).length;

      case Token.LOOKAHEAD:
      case Token.NEGATIVELOOKAHEAD:
      case Token.LOOKBEHIND:
      case Token.NEGATIVELOOKBEHIND:
        return 0; // ***** Really?

      default:
        throwJava("RuntimeException", "Token#getMinLength(): Invalid Type: " + this.type);
    }
  }

  /** NFAArrow#match; overridden by RangeToken (CharToken.match was never run). */
  match(_ch: number): boolean {
    throw new XercesNotModeled("Token.match (type " + this.type + ")");
  }

  // ------------------------------------------------------
  static categories: JavaHashtable<string, Token> = new JavaHashtable<string, Token>();
  static categories2: JavaHashtable<string, Token> | null = null;
  static readonly categoryNames: readonly (string | null)[] = [
    "Cn", "Lu", "Ll", "Lt", "Lm", "Lo", "Mn", "Me", "Mc", "Nd",
    "Nl", "No", "Zs", "Zl", "Zp", "Cc", "Cf", null, "Co", "Cs",
    "Pd", "Ps", "Pe", "Pc", "Po", "Sm", "Sc", "Sk", "So", // 28
    "Pi", "Pf", // 29, 30
    "L", "M", "N", "Z", "C", "P", "S", // 31-37
  ];

  // Schema Rec. {Datatypes} - Punctuation
  static readonly CHAR_INIT_QUOTE = 29; // Pi - initial quote
  static readonly CHAR_FINAL_QUOTE = 30; // Pf - final quote
  static readonly CHAR_LETTER = 31;
  static readonly CHAR_MARK = 32;
  static readonly CHAR_NUMBER = 33;
  static readonly CHAR_SEPARATOR = 34;
  static readonly CHAR_OTHER = 35;
  static readonly CHAR_PUNCTUATION = 36;
  static readonly CHAR_SYMBOL = 37;

  //blockNames in UNICODE 3.1 that supported by XML Schema REC
  static readonly blockNames: readonly string[] = [
    /*0000..007F;*/ "Basic Latin",
    /*0080..00FF;*/ "Latin-1 Supplement",
    /*0100..017F;*/ "Latin Extended-A",
    /*0180..024F;*/ "Latin Extended-B",
    /*0250..02AF;*/ "IPA Extensions",
    /*02B0..02FF;*/ "Spacing Modifier Letters",
    /*0300..036F;*/ "Combining Diacritical Marks",
    /*0370..03FF;*/ "Greek",
    /*0400..04FF;*/ "Cyrillic",
    /*0530..058F;*/ "Armenian",
    /*0590..05FF;*/ "Hebrew",
    /*0600..06FF;*/ "Arabic",
    /*0700..074F;*/ "Syriac",
    /*0780..07BF;*/ "Thaana",
    /*0900..097F;*/ "Devanagari",
    /*0980..09FF;*/ "Bengali",
    /*0A00..0A7F;*/ "Gurmukhi",
    /*0A80..0AFF;*/ "Gujarati",
    /*0B00..0B7F;*/ "Oriya",
    /*0B80..0BFF;*/ "Tamil",
    /*0C00..0C7F;*/ "Telugu",
    /*0C80..0CFF;*/ "Kannada",
    /*0D00..0D7F;*/ "Malayalam",
    /*0D80..0DFF;*/ "Sinhala",
    /*0E00..0E7F;*/ "Thai",
    /*0E80..0EFF;*/ "Lao",
    /*0F00..0FFF;*/ "Tibetan",
    /*1000..109F;*/ "Myanmar",
    /*10A0..10FF;*/ "Georgian",
    /*1100..11FF;*/ "Hangul Jamo",
    /*1200..137F;*/ "Ethiopic",
    /*13A0..13FF;*/ "Cherokee",
    /*1400..167F;*/ "Unified Canadian Aboriginal Syllabics",
    /*1680..169F;*/ "Ogham",
    /*16A0..16FF;*/ "Runic",
    /*1780..17FF;*/ "Khmer",
    /*1800..18AF;*/ "Mongolian",
    /*1E00..1EFF;*/ "Latin Extended Additional",
    /*1F00..1FFF;*/ "Greek Extended",
    /*2000..206F;*/ "General Punctuation",
    /*2070..209F;*/ "Superscripts and Subscripts",
    /*20A0..20CF;*/ "Currency Symbols",
    /*20D0..20FF;*/ "Combining Marks for Symbols",
    /*2100..214F;*/ "Letterlike Symbols",
    /*2150..218F;*/ "Number Forms",
    /*2190..21FF;*/ "Arrows",
    /*2200..22FF;*/ "Mathematical Operators",
    /*2300..23FF;*/ "Miscellaneous Technical",
    /*2400..243F;*/ "Control Pictures",
    /*2440..245F;*/ "Optical Character Recognition",
    /*2460..24FF;*/ "Enclosed Alphanumerics",
    /*2500..257F;*/ "Box Drawing",
    /*2580..259F;*/ "Block Elements",
    /*25A0..25FF;*/ "Geometric Shapes",
    /*2600..26FF;*/ "Miscellaneous Symbols",
    /*2700..27BF;*/ "Dingbats",
    /*2800..28FF;*/ "Braille Patterns",
    /*2E80..2EFF;*/ "CJK Radicals Supplement",
    /*2F00..2FDF;*/ "Kangxi Radicals",
    /*2FF0..2FFF;*/ "Ideographic Description Characters",
    /*3000..303F;*/ "CJK Symbols and Punctuation",
    /*3040..309F;*/ "Hiragana",
    /*30A0..30FF;*/ "Katakana",
    /*3100..312F;*/ "Bopomofo",
    /*3130..318F;*/ "Hangul Compatibility Jamo",
    /*3190..319F;*/ "Kanbun",
    /*31A0..31BF;*/ "Bopomofo Extended",
    /*3200..32FF;*/ "Enclosed CJK Letters and Months",
    /*3300..33FF;*/ "CJK Compatibility",
    /*3400..4DB5;*/ "CJK Unified Ideographs Extension A",
    /*4E00..9FFF;*/ "CJK Unified Ideographs",
    /*A000..A48F;*/ "Yi Syllables",
    /*A490..A4CF;*/ "Yi Radicals",
    /*AC00..D7A3;*/ "Hangul Syllables",
    /*D800..DB7F;*/ "High Surrogates",
    /*DB80..DBFF;*/ "High Private Use Surrogates",
    /*DC00..DFFF;*/ "Low Surrogates",
    /*E000..F8FF;*/ "Private Use",
    /*F900..FAFF;*/ "CJK Compatibility Ideographs",
    /*FB00..FB4F;*/ "Alphabetic Presentation Forms",
    /*FB50..FDFF;*/ "Arabic Presentation Forms-A",
    /*FE20..FE2F;*/ "Combining Half Marks",
    /*FE30..FE4F;*/ "CJK Compatibility Forms",
    /*FE50..FE6F;*/ "Small Form Variants",
    /*FE70..FEFE;*/ "Arabic Presentation Forms-B",
    /*FEFF..FEFF;*/ "Specials",
    /*FF00..FFEF;*/ "Halfwidth and Fullwidth Forms",
    //missing Specials add manually
    /*10300..1032F;*/ "Old Italic",
    /*10330..1034F;*/ "Gothic",
    /*10400..1044F;*/ "Deseret",
    /*1D000..1D0FF;*/ "Byzantine Musical Symbols",
    /*1D100..1D1FF;*/ "Musical Symbols",
    /*1D400..1D7FF;*/ "Mathematical Alphanumeric Symbols",
    /*20000..2A6D6;*/ "CJK Unified Ideographs Extension B",
    /*2F800..2FA1F;*/ "CJK Compatibility Ideographs Supplement",
    /*E0000..E007F;*/ "Tags",
    //missing 2 private use add manually
  ];
  //ADD THOSE MANUALLY
  //F0000..FFFFD; "Private Use",
  //100000..10FFFD; "Private Use"
  //FFF0..FFFD; "Specials",
  // The Java source writes the supplementary ranges as "ူ0" etc.; a Java (and JS) \u escape takes
  // exactly four hex digits, so that is U+1030 followed by '0'. Copied as written, the string is the same
  // sequence of UTF-16 code units in both languages.
  static readonly blockRanges: string =
    "\u0000\u007F\u0080ÿĀſƀɏɐʯʰ˿̀ͯ" +
    "ͰϿЀӿ԰֏֐׿؀ۿ܀ݏހ޿" +
    "ऀॿঀ৿਀੿઀૿଀୿஀௿ఀ౿ಀ೿" +
    "ഀൿ඀෿฀๿຀໿ༀ࿿က႟Ⴀჿᄀᇿ" +
    "ሀ፿Ꭰ᏿᐀ᙿ ᚟ᚠ᛿ក៿᠀᢯Ḁỿ" +
    "ἀ῿ ⁯⁰₟₠⃏⃐⃿℀⅏⅐↏←⇿∀⋿" +
    "⌀⏿␀␿⑀⑟①⓿─╿▀▟■◿☀⛿✀➿" +
    "⠀⣿⺀⻿⼀⿟⿰⿿　〿぀ゟ゠ヿ㄀ㄯ㄰㆏" +
    "㆐㆟ㆠㆿ㈀㋿㌀㏿㐀䶵一鿿ꀀ꒏꒐꓏" +
    "가힣\uD800\uDB7F\uDB80􏰀\uDFFF豈﫿ﬀﭏﭐ﷿" +
    "︠︯︰﹏﹐﹯ﹰ﻾﻿﻿＀￯ူ0ဲFဳ0ဴF" +
    "၀0၄Fᴀ0ᴏFsᴐ0ᴟFᵀ0ᵿF 0⩭6⾀0⾡F0F";

  // ------------------------------------------------------

  static readonly viramaString: string =
    "्" + // ;DEVANAGARI SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "্" + //;BENGALI SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "੍" + //;GURMUKHI SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "્" + //;GUJARATI SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "୍" + //;ORIYA SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "்" + //;TAMIL SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "్" + //;TELUGU SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "್" + //;KANNADA SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "്" + //;MALAYALAM SIGN VIRAMA;Mn;9;ON;;;;;N;;;;;
    "ฺ" + //;THAI CHARACTER PHINTHU;Mn;9;ON;;;;;N;THAI VOWEL SIGN PHINTHU;;;;
    "྄"; //;TIBETAN MARK HALANTA;Mn;9;ON;;;;;N;TIBETAN VIRAMA;;;;

  private static token_grapheme: Token | null = null;

  /**
   * Combing Character Sequence in Perl 5.6.
   */
  private static token_ccs: Token | null = null;
}

// ------------------------------------------------------
// The inner classes. StringToken, ConditionToken and ModifierToken were never constructed on the
// corpus (their factories are not translated).

/**
 * This class represents a node in parse tree.
 */
export class ConcatToken extends Token {
  child: Token;
  child2: Token;

  constructor(t1: Token, t2: Token) {
    super(Token.CONCAT);
    this.child = t1;
    this.child2 = t2;
  }

  override size(): number {
    return 2;
  }
  override getChild(index: number): Token {
    return index === 0 ? this.child : this.child2;
  }
}

/**
 * This class represents a node in parse tree.
 */
export class CharToken extends Token {
  chardata: number;

  constructor(type: number, ch: number) {
    super(type);
    this.chardata = ch;
  }

  override getChar(): number {
    return this.chardata;
  }
}

/**
 * This class represents a node in parse tree.
 */
export class ClosureToken extends Token {
  min = 0;
  max = 0;
  child: Token;

  constructor(type: number, tok: Token) {
    super(type);
    this.child = tok;
    this.setMin(-1);
    this.setMax(-1);
  }

  // size() was never run on a ClosureToken: left out (the base version throws XercesNotModeled).
  override getChild(_index: number): Token {
    return this.child;
  }

  override setMin(min: number): void {
    this.min = min;
  }
  override setMax(max: number): void {
    this.max = max;
  }
  override getMin(): number {
    return this.min;
  }
  override getMax(): number {
    return this.max;
  }
}

/**
 * This class represents a node in parse tree.
 */
export class ParenToken extends Token {
  child: Token;
  parennumber: number;

  constructor(type: number, tok: Token, paren: number) {
    super(type);
    this.child = tok;
    this.parennumber = paren;
  }

  // size() was never run on a ParenToken: left out (the base version throws XercesNotModeled).
  override getChild(_index: number): Token {
    return this.child;
  }

  override getParenNumber(): number {
    return this.parennumber;
  }
}

/**
 * This class represents a node in parse tree.
 * for UNION or CONCAT.
 */
export class UnionToken extends Token {
  children: Token[] | null = null;

  constructor(type: number) {
    super(type);
  }

  override addChild(tok: Token | null): void {
    if (tok === null) return;
    if (this.children === null) this.children = [];
    if (this.type === Token.UNION) {
      this.children.push(tok);
      return;
    }
    // This is CONCAT, and new child is CONCAT.
    if (tok.type === Token.CONCAT) {
      for (let i = 0; i < tok.size(); i++) this.addChild(tok.getChild(i)); // Recursion
      return;
    }
    const size = this.children.length;
    if (size === 0) {
      this.children.push(tok);
      return;
    }
    const previous = elementAt(this.children, size - 1);
    if (!((previous.type === Token.CHAR || previous.type === Token.STRING) && (tok.type === Token.CHAR || tok.type === Token.STRING))) {
      this.children.push(tok);
      return;
    }

    // Two adjacent literals merge into a STRING token. Never run on the corpus: the merge needs
    // Token.createString and StringToken (not translated), and REUtil.decomposeToSurrogates for a
    // supplementary character. The statements up to the first untranslated call are kept; that call
    // throws XercesNotModeled, so nothing after it is reached.
    const nextMaxLength = tok.type === Token.CHAR ? 2 : (tok.getString() ?? npe("Token.getString()")).length;
    void nextMaxLength;
    if (previous.type === Token.CHAR) {
      // Replace previous token by STRING
      const ch = previous.getChar();
      if (ch >= 0x10000) REUtil.decomposeToSurrogates(ch);
      Token.createString(null);
    } else {
      // STRING
      previous.getString();
    }
    throw new XercesNotModeled("Token.UnionToken.addChild: merging literals into a StringToken");
  }

  override size(): number {
    return this.children === null ? 0 : this.children.length;
  }
  override getChild(index: number): Token {
    return elementAt(this.children ?? npe("UnionToken.children"), index);
  }
}

/**
 * This class represents a character class such as [a-z] or a period.
 * (RangeToken.java; see the header for why it is in this module.)
 */
export class RangeToken extends Token {
  ranges: Int32Array | null = null;
  sorted = false;
  compacted = false;
  icaseCache: RangeToken | null = null;
  map: Int32Array | null = null;
  nonMapIndex = 0;

  constructor(type: number) {
    super(type);
    this.setSorted(false);
  }

  // for RANGE or NRANGE
  override addRange(start: number, end: number): void {
    this.icaseCache = null;
    //System.err.println("Token#addRange(): "+start+" "+end);
    let r1: number;
    let r2: number;
    if (start <= end) {
      r1 = start;
      r2 = end;
    } else {
      r1 = end;
      r2 = start;
    }

    let pos = 0;
    if (this.ranges === null) {
      this.ranges = new Int32Array(2);
      this.ranges[0] = r1;
      this.ranges[1] = r2;
      this.setSorted(true);
    } else {
      pos = this.ranges.length;
      if (iget(this.ranges, pos - 1) + 1 === r1) {
        iset(this.ranges, pos - 1, r2);
        return;
      }
      const temp = new Int32Array(pos + 2);
      temp.set(this.ranges.subarray(0, pos), 0); // System.arraycopy(this.ranges, 0, temp, 0, pos)
      this.ranges = temp;
      if (iget(this.ranges, pos - 1) >= r1) this.setSorted(false);
      iset(this.ranges, pos++, r1);
      iset(this.ranges, pos, r2);
      if (!this.sorted) this.sortRanges();
    }
  }

  private isSorted(): boolean {
    return this.sorted;
  }
  private setSorted(sort: boolean): void {
    this.sorted = sort;
    if (!sort) this.compacted = false;
  }
  private isCompacted(): boolean {
    return this.compacted;
  }
  private setCompacted(): void {
    this.compacted = true;
  }

  override sortRanges(): void {
    if (this.isSorted()) return;
    if (this.ranges === null) return;
    //System.err.println("Do sorting: "+this.ranges.length);

    // Bubble sort
    // Why? -- In many cases,
    //         this.ranges has few elements.
    const r = this.ranges;
    for (let i = r.length - 4; i >= 0; i -= 2) {
      for (let j = 0; j <= i; j += 2) {
        if (r[j]! > r[j + 2]! || (r[j] === r[j + 2] && r[j + 1]! > r[j + 3]!)) {
          let tmp: number;
          tmp = r[j + 2]!;
          r[j + 2] = r[j]!;
          r[j] = tmp;
          tmp = r[j + 3]!;
          r[j + 3] = r[j + 1]!;
          r[j + 1] = tmp;
        }
      }
    }
    this.setSorted(true);
  }

  /**
   * this.ranges is sorted.
   * (The Java's DEBUG println branches are left out: DEBUG is a local false.)
   */
  override compactRanges(): void {
    if (this.ranges === null || this.ranges.length <= 2) return;
    if (this.isCompacted()) return;
    const r = this.ranges;
    let base = 0; // Index of writing point
    let target = 0; // Index of processing point

    while (target < r.length) {
      if (base !== target) {
        r[base] = iget(r, target++);
        r[base + 1] = iget(r, target++);
      } else target += 2;
      let baseend = iget(r, base + 1);
      while (target < r.length) {
        if (baseend + 1 < iget(r, target)) break;
        if (baseend + 1 === iget(r, target)) {
          r[base + 1] = iget(r, target + 1);
          baseend = r[base + 1]!;
          target += 2;
        } else if (baseend >= iget(r, target + 1)) {
          target += 2;
        } else if (baseend < iget(r, target + 1)) {
          r[base + 1] = iget(r, target + 1);
          baseend = r[base + 1]!;
          target += 2;
        } else {
          throwJava(
            "RuntimeException",
            "Token#compactRanges(): Internel Error: [" + r[base] + "," + r[base + 1] + "] [" + r[target] + "," + r[target + 1] + "]",
          );
        }
      } // while
      base += 2;
    }

    if (base !== r.length) {
      const result = new Int32Array(base);
      result.set(r.subarray(0, base), 0); // System.arraycopy(this.ranges, 0, result, 0, base)
      this.ranges = result;
    }
    this.setCompacted();
  }

  /** RangeToken.mergeRanges: never run on the corpus (\d \w \s \i \c \p{..} in a character class). */
  override mergeRanges(_token: Token): void {
    throw new XercesNotModeled("RangeToken.mergeRanges");
  }

  /** RangeToken.subtractRanges: never run on the corpus ([^...] and -[...] subtraction). */
  override subtractRanges(_token: Token): void {
    throw new XercesNotModeled("RangeToken.subtractRanges");
  }

  /**
   * for RANGE: Creates complement.
   * for NRANGE: Creates the same meaning RANGE.
   */
  static override complementRanges(token: Token): Token {
    if (token.type !== Token.RANGE && token.type !== Token.NRANGE)
      throwJava("IllegalArgumentException", "Token#complementRanges(): must be RANGE: " + token.type);
    if (!(token instanceof RangeToken)) throwJava("ClassCastException", "RangeToken");
    const tok = token;
    tok.sortRanges();
    tok.compactRanges();
    const tr = tok.ranges ?? npe("RangeToken.ranges");
    let len = tr.length + 2;
    if (iget(tr, 0) === 0) len -= 2;
    const last = iget(tr, tr.length - 1);
    if (last === Token.UTF16_MAX) len -= 2;
    const ret = Token.createRange();
    ret.ranges = new Int32Array(len);
    const rr = ret.ranges;
    let wp = 0;
    if (iget(tr, 0) > 0) {
      iset(rr, wp++, 0);
      iset(rr, wp++, iget(tr, 0) - 1);
    }
    for (let i = 1; i < tr.length - 2; i += 2) {
      iset(rr, wp++, iget(tr, i) + 1);
      iset(rr, wp++, iget(tr, i + 1) - 1);
    }
    if (last !== Token.UTF16_MAX) {
      iset(rr, wp++, last + 1);
      iset(rr, wp, Token.UTF16_MAX);
    }
    ret.setCompacted();
    return ret;
  }

  /** RangeToken.getCaseInsensitiveToken: never run on the corpus (the "i" option). */
  getCaseInsensitiveToken(): RangeToken {
    throw new XercesNotModeled("RangeToken.getCaseInsensitiveToken (option i)");
  }

  override match(ch: number): boolean {
    if (this.map === null) this.createMap();
    const map = this.map!;
    const ranges = this.ranges ?? npe("RangeToken.ranges");
    let ret: boolean;
    if (this.type === Token.RANGE) {
      if (ch < RangeToken.MAPSIZE) return (map[Math.trunc(ch / 32)]! & (1 << (ch & 0x1f))) !== 0;
      ret = false;
      for (let i = this.nonMapIndex; i < ranges.length; i += 2) {
        if (ranges[i]! <= ch && ch <= ranges[i + 1]!) return true;
      }
    } else {
      if (ch < RangeToken.MAPSIZE) return (map[Math.trunc(ch / 32)]! & (1 << (ch & 0x1f))) === 0;
      ret = true;
      for (let i = this.nonMapIndex; i < ranges.length; i += 2) {
        if (ranges[i]! <= ch && ch <= ranges[i + 1]!) return false;
      }
    }
    return ret;
  }

  private static readonly MAPSIZE = 256;
  private createMap(): void {
    const asize = RangeToken.MAPSIZE / 32; // 32 is the number of bits in `int'.
    this.map = new Int32Array(asize);
    const ranges = this.ranges ?? npe("RangeToken.ranges");
    this.nonMapIndex = ranges.length;
    for (let i = 0; i < asize; i++) this.map[i] = 0;
    for (let i = 0; i < ranges.length; i += 2) {
      const s = ranges[i]!;
      const e = iget(ranges, i + 1);
      if (s < RangeToken.MAPSIZE) {
        for (let j = s; j <= e && j < RangeToken.MAPSIZE; j++) this.map[Math.trunc(j / 32)] |= 1 << (j & 0x1f); // s&0x1f : 0-31
      } else {
        this.nonMapIndex = i;
        break;
      }
      if (e >= RangeToken.MAPSIZE) {
        this.nonMapIndex = i;
        break;
      }
    }
    //for (int i = 0;  i < asize;  i ++)  System.err.println("Map: "+Integer.toString(this.map[i], 16));
  }
}

// Token.<clinit>: the static block, now that RangeToken exists (see the header).
Token.clinit();
