/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/RegexParser.java and the
 * resource bundle src/org/apache/xerces/utils/regex/message.properties), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated (the coverage list): RegexParser(), setLocale, ex, isSet, parse, setContext, read, next,
 * parseRegex, parseTerm, parseFactor, parseAtom.
 *
 * Left out (never run on the corpus; the only parser that ran is ParserForXMLSchema, which overrides
 * most of them): RegexParser(Locale), and every process* method, checkQuestion, parseCharacterClass,
 * parseSetOperations, getTokenForShorthand, decodeEscaped, processBacksolidus_pP, hexChar and the
 * ReferencePosition constructor. The ones that translated code calls are stubs that throw
 * XercesNotModeled; ParserForXMLSchema overrides the stub wherever the Java subclass overrides the method.
 *
 * Messages: ex() reads ResourceBundle "org.apache.xerces.utils.regex.message" for Locale.getDefault().
 * The jar probe (port/oracle/xerces-probes/regex/probe-regex.js, 2026-11-30) runs with default locale en_US,
 * which resolves to the base message.properties (there is no message_en). MESSAGES holds the keys of that
 * file that a translated method can reach: parser.parse.1, parser.next.1-4, parser.factor.1,
 * parser.atom.4, parser.cc.2, parser.cc.6, parser.cc.7. The other keys are thrown only by untranslated
 * methods, or after a call that throws XercesNotModeled (parser.parse.2 needs a back reference,
 * parser.atom.5 needs \p, parser.cc.5 needs a -[...] subtraction). A key not in the table throws
 * MissingResourceException, as ResourceBundle.getString does. Property-file escapes are resolved
 * ("\\" in the file is one backslash).
 *
 * Import order: ParserForXMLSchema.ts extends this class and RegularExpression.ts imports both, so this
 * module imports RegularExpression.ts and is part of a cycle. Every module of the package can be imported
 * first except this one (importing RegexParser.ts first evaluates ParserForXMLSchema.ts before this class
 * exists). Import RegularExpression.ts.
 */
import { XercesNotModeled, npe, throwJava } from "../java.ts";
import { ParseException } from "./ParseException.ts";
import * as REUtil from "./REUtil.ts";
import { RegularExpression } from "./RegularExpression.ts";
import { Token, type RangeToken } from "./Token.ts";

const C = (s: string): number => s.charCodeAt(0);

/** A RegexParser method that was never run on the corpus. */
function nm(method: string): never {
  throw new XercesNotModeled("RegexParser." + method);
}

/** (char)ch in a Java string concatenation */
function jchar(ch: number): string {
  return String.fromCharCode(ch & 0xffff);
}

/** org/apache/xerces/utils/regex/message.properties, the keys translated code can reach (see the header). */
const MESSAGES: Readonly<Record<string, string>> = {
  "parser.parse.1": "Wrong character.",
  "parser.next.1": "A character is required after \\.",
  "parser.next.2": "'?' is not expected.  '(?:' or '(?=' or '(?!' or '(?<' or '(?#' or '(?>'?",
  "parser.next.3": "'(?<=' or '(?<!' is expected.",
  "parser.next.4": "A comment is not terminated.",
  "parser.factor.1": "')' is expected.",
  "parser.atom.4": "Unexpected meta character.",
  "parser.cc.2": "Unexpected end of the pattern in a character class.",
  "parser.cc.6": "'[' is invalid in a characer class.  Write '\\['.",
  "parser.cc.7": "']' is invalid in a characer class.  Write '\\]'.",
};

/** The ResourceBundle the parser holds (getString only). */
interface MessageBundle {
  getString(key: string): string;
}

const BUNDLE: MessageBundle = {
  getString(key: string): string {
    const s = MESSAGES[key];
    if (s === undefined)
      throwJava("MissingResourceException", "Can't find resource for bundle java.util.PropertyResourceBundle, key " + key);
    return s;
  },
};

/** RegexParser.ReferencePosition: never constructed on the corpus (back references); the type of the references Vector. */
interface ReferencePosition {
  refNumber: number;
  position: number;
}

/**
 * A Regular Expression Parser.
 */
export class RegexParser {
  static readonly T_CHAR = 0;
  static readonly T_EOF = 1;
  static readonly T_OR = 2; // '|'
  static readonly T_STAR = 3; // '*'
  static readonly T_PLUS = 4; // '+'
  static readonly T_QUESTION = 5; // '?'
  static readonly T_LPAREN = 6; // '('
  static readonly T_RPAREN = 7; // ')'
  static readonly T_DOT = 8; // '.'
  static readonly T_LBRACKET = 9; // '['
  static readonly T_BACKSOLIDUS = 10; // '\'
  static readonly T_CARET = 11; // '^'
  static readonly T_DOLLAR = 12; // '$'
  static readonly T_LPAREN2 = 13; // '(?:'
  static readonly T_LOOKAHEAD = 14; // '(?='
  static readonly T_NEGATIVELOOKAHEAD = 15; // '(?!'
  static readonly T_LOOKBEHIND = 16; // '(?<='
  static readonly T_NEGATIVELOOKBEHIND = 17; // '(?<!'
  static readonly T_INDEPENDENT = 18; // '(?>'
  static readonly T_SET_OPERATIONS = 19; // '(?['
  static readonly T_POSIX_CHARCLASS_START = 20; // '[:' in a character class
  static readonly T_COMMENT = 21; // '(?#'
  static readonly T_MODIFIERS = 22; // '(?' [\-,a-z,A-Z]
  static readonly T_CONDITION = 23; // '(?('
  static readonly T_XMLSCHEMA_CC_SUBTRACTION = 24; // '-[' in a character class

  offset = 0;
  regex: string | null = null;
  regexlen = 0;
  options = 0;
  resources: MessageBundle | null = null;
  chardata = 0;
  nexttoken = 0;
  static readonly S_NORMAL = 0;
  static readonly S_INBRACKETS = 1;
  static readonly S_INXBRACKETS = 2;
  context = RegexParser.S_NORMAL;
  parennumber = 1;
  hasBackReferences = false;
  references: ReferencePosition[] | null = null;

  constructor() {
    this.setLocale(null); // Locale.getDefault()
  }

  /**
   * setLocale(Locale): the bundle for the default locale (see the header). The catch of
   * MissingResourceException cannot happen: the bundle is part of this module.
   */
  setLocale(_locale: unknown): void {
    this.resources = BUNDLE;
  }

  ex(key: string, loc: number): ParseException {
    return new ParseException((this.resources ?? npe("RegexParser.resources")).getString(key), loc);
  }

  private isSet(flag: number): boolean {
    return (this.options & flag) === flag;
  }

  /** this.regex.charAt(i), with String.charAt's bounds check */
  private regexCharAt(i: number): number {
    const s = this.regex ?? npe("RegexParser.regex");
    if (i < 0 || i >= s.length) throwJava("StringIndexOutOfBoundsException", "String index out of range: " + i);
    return s.charCodeAt(i);
  }

  parse(regex: string | null, options: number): Token {
    this.options = options;
    this.offset = 0;
    this.setContext(RegexParser.S_NORMAL);
    this.parennumber = 1;
    this.hasBackReferences = false;
    this.regex = regex;
    if (this.isSet(RegularExpression.EXTENDED_COMMENT)) this.regex = REUtil.stripExtendedComment(this.regex ?? npe("RegexParser.regex"));
    this.regexlen = (this.regex ?? npe("RegexParser.regex")).length;

    this.next();
    const ret = this.parseRegex();
    if (this.offset !== this.regexlen) throw this.ex("parser.parse.1", this.offset);
    if (this.references !== null) {
      for (let i = 0; i < this.references.length; i++) {
        const position = this.references[i]!;
        if (this.parennumber <= position.refNumber) throw this.ex("parser.parse.2", position.position);
      }
      this.references.length = 0; // removeAllElements()
    }
    return ret;
  }

  protected setContext(con: number): void {
    this.context = con;
  }

  read(): number {
    return this.nexttoken;
  }

  next(): void {
    if (this.offset >= this.regexlen) {
      this.chardata = -1;
      this.nexttoken = RegexParser.T_EOF;
      return;
    }

    let ret: number;
    let ch = this.regexCharAt(this.offset++);
    this.chardata = ch;

    if (this.context === RegexParser.S_INBRACKETS) {
      // In a character class, this.chardata has one character, that is to say,
      // a pair of surrogates is composed and stored to this.chardata.
      switch (ch) {
        case 0x5c: // '\\'
          ret = RegexParser.T_BACKSOLIDUS;
          if (this.offset >= this.regexlen) throw this.ex("parser.next.1", this.offset - 1);
          this.chardata = this.regexCharAt(this.offset++);
          break;

        case 0x2d: // '-'
          if (this.isSet(RegularExpression.XMLSCHEMA_MODE) && this.offset < this.regexlen && this.regexCharAt(this.offset) === C("[")) {
            this.offset++;
            ret = RegexParser.T_XMLSCHEMA_CC_SUBTRACTION;
          } else ret = RegexParser.T_CHAR;
          break;

        case 0x5b: // '['
          if (!this.isSet(RegularExpression.XMLSCHEMA_MODE) && this.offset < this.regexlen && this.regexCharAt(this.offset) === C(":")) {
            this.offset++;
            ret = RegexParser.T_POSIX_CHARCLASS_START;
            break;
          } // Through down
        // falls through
        default:
          if (REUtil.isHighSurrogate(ch) && this.offset < this.regexlen) {
            const low = this.regexCharAt(this.offset);
            if (REUtil.isLowSurrogate(low)) {
              this.chardata = REUtil.composeFromSurrogates(ch, low);
              this.offset++;
            }
          }
          ret = RegexParser.T_CHAR;
      }
      this.nexttoken = ret;
      return;
    }

    switch (ch) {
      case 0x7c: // '|'
        ret = RegexParser.T_OR;
        break;
      case 0x2a: // '*'
        ret = RegexParser.T_STAR;
        break;
      case 0x2b: // '+'
        ret = RegexParser.T_PLUS;
        break;
      case 0x3f: // '?'
        ret = RegexParser.T_QUESTION;
        break;
      case 0x29: // ')'
        ret = RegexParser.T_RPAREN;
        break;
      case 0x2e: // '.'
        ret = RegexParser.T_DOT;
        break;
      case 0x5b: // '['
        ret = RegexParser.T_LBRACKET;
        break;
      case 0x5e: // '^'
        ret = RegexParser.T_CARET;
        break;
      case 0x24: // '$'
        ret = RegexParser.T_DOLLAR;
        break;
      case 0x28: // '('
        ret = RegexParser.T_LPAREN;
        if (this.offset >= this.regexlen) break;
        if (this.regexCharAt(this.offset) !== C("?")) break;
        if (++this.offset >= this.regexlen) throw this.ex("parser.next.2", this.offset - 1);
        ch = this.regexCharAt(this.offset++);
        switch (ch) {
          case 0x3a: // ':'
            ret = RegexParser.T_LPAREN2;
            break;
          case 0x3d: // '='
            ret = RegexParser.T_LOOKAHEAD;
            break;
          case 0x21: // '!'
            ret = RegexParser.T_NEGATIVELOOKAHEAD;
            break;
          case 0x5b: // '['
            ret = RegexParser.T_SET_OPERATIONS;
            break;
          case 0x3e: // '>'
            ret = RegexParser.T_INDEPENDENT;
            break;
          case 0x3c: // '<'
            if (this.offset >= this.regexlen) throw this.ex("parser.next.2", this.offset - 3);
            ch = this.regexCharAt(this.offset++);
            if (ch === C("=")) {
              ret = RegexParser.T_LOOKBEHIND;
            } else if (ch === C("!")) {
              ret = RegexParser.T_NEGATIVELOOKBEHIND;
            } else throw this.ex("parser.next.3", this.offset - 3);
            break;
          case 0x23: // '#'
            while (this.offset < this.regexlen) {
              ch = this.regexCharAt(this.offset++);
              if (ch === C(")")) break;
            }
            if (ch !== C(")")) throw this.ex("parser.next.4", this.offset - 1);
            ret = RegexParser.T_COMMENT;
            break;
          default:
            if (ch === C("-") || (C("a") <= ch && ch <= C("z")) || (C("A") <= ch && ch <= C("Z"))) {
              // Options
              this.offset--;
              ret = RegexParser.T_MODIFIERS;
              break;
            } else if (ch === C("(")) {
              // conditional
              ret = RegexParser.T_CONDITION; // this.offsets points the next of '('.
              break;
            }
            throw this.ex("parser.next.2", this.offset - 2);
        }
        break;

      case 0x5c: // '\\'
        ret = RegexParser.T_BACKSOLIDUS;
        if (this.offset >= this.regexlen) throw this.ex("parser.next.1", this.offset - 1);
        this.chardata = this.regexCharAt(this.offset++);
        break;

      default:
        ret = RegexParser.T_CHAR;
        if (REUtil.isHighSurrogate(this.chardata) && this.offset < this.regexlen)
          this.chardata = REUtil.composeFromSurrogates(this.chardata, this.regexCharAt(this.offset++));
    }
    this.nexttoken = ret;
  }

  /**
   * regex ::= term (`|` term)*
   * term ::= factor+
   * factor ::= ('^' | '$' | '\A' | '\Z' | '\z' | '\b' | '\B' | '\<' | '\>'
   *            | atom (('*' | '+' | '?' | minmax ) '?'? )?)
   *            | '(?=' regex ')'  | '(?!' regex ')'  | '(?&lt;=' regex ')'  | '(?&lt;!' regex ')'
   * atom ::= char | '.' | range | '(' regex ')' | '(?:' regex ')' | '\' [0-9]
   *          | '\w' | '\W' | '\d' | '\D' | '\s' | '\S' | category-block
   */
  parseRegex(): Token {
    let tok = this.parseTerm();
    let parent: Token | null = null;
    while (this.read() === RegexParser.T_OR) {
      this.next(); // '|'
      if (parent === null) {
        parent = Token.createUnion();
        parent.addChild(tok);
        tok = parent;
      }
      tok.addChild(this.parseTerm());
    }

    return tok;
  }

  /**
   * term ::= factor+
   */
  parseTerm(): Token {
    let ch = this.read();
    if (ch === RegexParser.T_OR || ch === RegexParser.T_RPAREN || ch === RegexParser.T_EOF) {
      return Token.createEmpty();
    } else {
      let tok = this.parseFactor();
      let concat: Token | null = null;
      while ((ch = this.read()) !== RegexParser.T_OR && ch !== RegexParser.T_RPAREN && ch !== RegexParser.T_EOF) {
        if (concat === null) {
          concat = Token.createConcat_();
          concat.addChild(tok);
          tok = concat;
        }
        concat.addChild(this.parseFactor());
        //tok = Token.createConcat(tok, this.parseFactor());
      }
      return tok;
    }
  }

  // ----------------------------------------------------------------
  // The process* methods, never run in RegexParser itself (stubs).

  processCaret(): Token {
    return nm("processCaret");
  }
  processDollar(): Token {
    return nm("processDollar");
  }
  processLookahead(): Token {
    return nm("processLookahead");
  }
  processNegativelookahead(): Token {
    return nm("processNegativelookahead");
  }
  processLookbehind(): Token {
    return nm("processLookbehind");
  }
  processNegativelookbehind(): Token {
    return nm("processNegativelookbehind");
  }
  processBacksolidus_A(): Token {
    return nm("processBacksolidus_A");
  }
  processBacksolidus_Z(): Token {
    return nm("processBacksolidus_Z");
  }
  processBacksolidus_z(): Token {
    return nm("processBacksolidus_z");
  }
  processBacksolidus_b(): Token {
    return nm("processBacksolidus_b");
  }
  processBacksolidus_B(): Token {
    return nm("processBacksolidus_B");
  }
  processBacksolidus_lt(): Token {
    return nm("processBacksolidus_lt");
  }
  processBacksolidus_gt(): Token {
    return nm("processBacksolidus_gt");
  }
  processStar(_tok: Token): Token {
    return nm("processStar");
  }
  processPlus(_tok: Token): Token {
    return nm("processPlus");
  }
  processQuestion(_tok: Token): Token {
    return nm("processQuestion");
  }
  checkQuestion(_off: number): boolean {
    return nm("checkQuestion");
  }
  processParen(): Token {
    return nm("processParen");
  }
  processParen2(): Token {
    return nm("processParen2");
  }
  processCondition(): Token {
    return nm("processCondition");
  }
  processModifiers(): Token {
    return nm("processModifiers");
  }
  processIndependent(): Token {
    return nm("processIndependent");
  }
  processBacksolidus_c(): Token {
    return nm("processBacksolidus_c");
  }
  processBacksolidus_C(): Token {
    return nm("processBacksolidus_C");
  }
  processBacksolidus_i(): Token {
    return nm("processBacksolidus_i");
  }
  processBacksolidus_I(): Token {
    return nm("processBacksolidus_I");
  }
  processBacksolidus_g(): Token {
    return nm("processBacksolidus_g");
  }
  processBacksolidus_X(): Token {
    return nm("processBacksolidus_X");
  }
  processBackreference(): Token {
    return nm("processBackreference");
  }

  // ----------------------------------------------------------------

  /**
   * factor ::= ('^' | '$' | '\A' | '\Z' | '\z' | '\b' | '\B' | '\<' | '\>'
   *            | atom (('*' | '+' | '?' | minmax ) '?'? )?)
   *            | '(?=' regex ')'  | '(?!' regex ')'  | '(?&lt;=' regex ')'  | '(?&lt;!' regex ')'
   *            | '(?#' [^)]* ')'
   * minmax ::= '{' min (',' max?)? '}'
   * min ::= [0-9]+
   * max ::= [0-9]+
   */
  parseFactor(): Token {
    let ch = this.read();
    let tok: Token;
    switch (ch) {
      case RegexParser.T_CARET:
        return this.processCaret();
      case RegexParser.T_DOLLAR:
        return this.processDollar();
      case RegexParser.T_LOOKAHEAD:
        return this.processLookahead();
      case RegexParser.T_NEGATIVELOOKAHEAD:
        return this.processNegativelookahead();
      case RegexParser.T_LOOKBEHIND:
        return this.processLookbehind();
      case RegexParser.T_NEGATIVELOOKBEHIND:
        return this.processNegativelookbehind();

      case RegexParser.T_COMMENT:
        this.next();
        return Token.createEmpty();

      case RegexParser.T_BACKSOLIDUS:
        switch (this.chardata) {
          case 0x41: // 'A'
            return this.processBacksolidus_A();
          case 0x5a: // 'Z'
            return this.processBacksolidus_Z();
          case 0x7a: // 'z'
            return this.processBacksolidus_z();
          case 0x62: // 'b'
            return this.processBacksolidus_b();
          case 0x42: // 'B'
            return this.processBacksolidus_B();
          case 0x3c: // '<'
            return this.processBacksolidus_lt();
          case 0x3e: // '>'
            return this.processBacksolidus_gt();
        }
      // through down
    }
    tok = this.parseAtom();
    ch = this.read();
    switch (ch) {
      case RegexParser.T_STAR:
        return this.processStar(tok);
      case RegexParser.T_PLUS:
        return this.processPlus(tok);
      case RegexParser.T_QUESTION:
        return this.processQuestion(tok);
      case RegexParser.T_CHAR:
        if (this.chardata === C("{")) {
          // this.offset -> next of '{'
          let off = this.offset;
          let min = 0;
          let max = -1;
          if (off >= this.regexlen) break;
          ch = this.regexCharAt(off++);
          if (ch < C("0") || ch > C("9")) {
            throwJava("RuntimeException", "Invalid quantifier '" + jchar(ch) + "' in " + this.regex);
          }
          min = ch - C("0");
          while (off < this.regexlen && (ch = this.regexCharAt(off++)) >= C("0") && ch <= C("9")) {
            min = (Math.imul(min, 10) + ch - C("0")) | 0;
            ch = -1;
          }
          max = min;
          if (ch !== C("}") && ch !== C(",") && (ch < C("0") || ch > C("9"))) {
            throwJava("RuntimeException", "Invalid quantifier '" + jchar(ch) + "' in " + this.regex);
          }
          //REVISIT: check for invalid quantifiers!
          //
          else if (ch === C(",")) {
            if (ch === C("}")) {
              max = -1; // {min,}
            } else {
              max = ch - C("0"); // {min,max}
              while (off < this.regexlen && (ch = this.regexCharAt(off++)) >= C("0") && ch <= C("9")) {
                max = (Math.imul(max, 10) + ch - C("0")) | 0;
                ch = -1;
              }
              //if (min > max)
              //    throw new ParseException("parseFactor(): min > max: "+min+", "+max);

              if (ch !== C("}") && (ch < C("0") || ch > C("9"))) {
                throwJava("RuntimeException", "Invalid quantifier '" + jchar(ch) + "' in" + this.regex);
              }
            }
          }
          // off -> next of '}'
          if (this.checkQuestion(off)) {
            tok = Token.createNGClosure(tok);
            this.offset = off + 1;
          } else {
            tok = Token.createClosure(tok);
            this.offset = off;
          }
          tok.setMin(min);
          tok.setMax(max);
          //System.err.println("CLOSURE: "+min+", "+max);
          this.next();
        }
    }
    return tok;
  }

  /**
   * atom ::= char | '.' | char-class | '(' regex ')' | '(?:' regex ')' | '\' [0-9]
   *          | '\w' | '\W' | '\d' | '\D' | '\s' | '\S' | category-block
   *          | '(?>' regex ')'
   * char ::= '\\' | '\' [efnrt] | bmp-code | character-1
   */
  parseAtom(): Token {
    const ch = this.read();
    let tok: Token | null = null;
    switch (ch) {
      case RegexParser.T_LPAREN:
        return this.processParen();
      case RegexParser.T_LPAREN2:
        return this.processParen2(); // '(?:'
      case RegexParser.T_CONDITION:
        return this.processCondition(); // '(?('
      case RegexParser.T_MODIFIERS:
        return this.processModifiers(); // (?modifiers ... )
      case RegexParser.T_INDEPENDENT:
        return this.processIndependent();
      case RegexParser.T_DOT:
        this.next(); // Skips '.'
        tok = Token.token_dot;
        break;

      /**
       * char-class ::= '[' ( '^'? range ','?)+ ']'
       * range ::= '\d' | '\w' | '\s' | category-block | range-char
       *           | range-char '-' range-char
       * range-char ::= '\[' | '\]' | '\\' | '\' [,-efnrtv] | bmp-code | character-2
       * bmp-char ::= '\' 'u' [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F]
       */
      case RegexParser.T_LBRACKET:
        return this.parseCharacterClass(true);
      case RegexParser.T_SET_OPERATIONS:
        return this.parseSetOperations();

      case RegexParser.T_BACKSOLIDUS:
        switch (this.chardata) {
          case 0x64: // 'd'
          case 0x44: // 'D'
          case 0x77: // 'w'
          case 0x57: // 'W'
          case 0x73: // 's'
          case 0x53: // 'S'
            tok = this.getTokenForShorthand(this.chardata);
            this.next();
            return tok;

          case 0x65: // 'e'
          case 0x66: // 'f'
          case 0x6e: // 'n'
          case 0x72: // 'r'
          case 0x74: // 't'
          case 0x75: // 'u'
          case 0x76: // 'v'
          case 0x78: {
            // 'x'
            const ch2 = this.decodeEscaped();
            if (ch2 < 0x10000) {
              tok = Token.createChar(ch2);
            } else {
              tok = Token.createString(REUtil.decomposeToSurrogates(ch2));
            }
            break;
          }

          case 0x63: // 'c'
            return this.processBacksolidus_c();
          case 0x43: // 'C'
            return this.processBacksolidus_C();
          case 0x69: // 'i'
            return this.processBacksolidus_i();
          case 0x49: // 'I'
            return this.processBacksolidus_I();
          case 0x67: // 'g'
            return this.processBacksolidus_g();
          case 0x58: // 'X'
            return this.processBacksolidus_X();
          case 0x31: // '1'
          case 0x32:
          case 0x33:
          case 0x34:
          case 0x35:
          case 0x36:
          case 0x37:
          case 0x38:
          case 0x39: // '9'
            return this.processBackreference();

          case 0x50: // 'P'
          case 0x70: {
            // 'p'
            const pstart = this.offset;
            tok = this.processBacksolidus_pP(this.chardata);
            if (tok === null) throw this.ex("parser.atom.5", pstart);
            break;
          }

          default:
            tok = Token.createChar(this.chardata);
        }
        this.next();
        break;

      case RegexParser.T_CHAR:
        tok = Token.createChar(this.chardata);
        this.next();
        break;

      default:
        throw this.ex("parser.atom.4", this.offset - 1);
    }
    return tok ?? npe("RegexParser.parseAtom: Token.token_dot");
  }

  processBacksolidus_pP(_c: number): RangeToken | null {
    return nm("processBacksolidus_pP (\\p / \\P)");
  }

  parseCharacterClass(_useNrange: boolean): RangeToken {
    return nm("parseCharacterClass");
  }

  parseSetOperations(): RangeToken {
    return nm("parseSetOperations");
  }

  getTokenForShorthand(_ch: number): Token {
    return nm("getTokenForShorthand");
  }

  decodeEscaped(): number {
    return nm("decodeEscaped");
  }
}
