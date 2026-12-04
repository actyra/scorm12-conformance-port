/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/ParserForXMLSchema.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * A regular expression parser for the XML Shema.
 *
 * Translated (the coverage list): ParserForXMLSchema.<clinit> (ranges, ranges2), ParserForXMLSchema(),
 * processStar, processPlus, checkQuestion, processParen, parseCharacterClass (all its lines; the corpus
 * ran 41 of 78).
 *
 * Left out (never run on the corpus): ParserForXMLSchema(Locale), and the other overrides
 * (processCaret, processDollar, the lookahead/lookbehind and \A \Z \z \b \B \< \> anchors,
 * processQuestion, processParen2, processCondition, processModifiers, processIndependent,
 * processBacksolidus_c/C/i/I/g/X, processBackreference, processCIinCharacterClass, parseSetOperations,
 * getTokenForShorthand, decodeEscaped): each one is a stub that throws XercesNotModeled, so it still
 * hides the RegexParser version the way the Java override does. getRange, setupRange and the SPACES /
 * NAMECHARS / LETTERS / DIGITS tables are left out with getTokenForShorthand (their only user).
 */
import { XercesNotModeled, npe, throwJava } from "../java.ts";
import { RegexParser } from "./RegexParser.ts";
import { Token, type RangeToken } from "./Token.ts";
import type { JavaHashtable } from "../java.ts";

const C = (s: string): number => s.charCodeAt(0);

/** A ParserForXMLSchema method that was never run on the corpus. */
function nm(method: string): never {
  throw new XercesNotModeled("ParserForXMLSchema." + method);
}

/** (char)ch in a Java string concatenation */
function jchar(ch: number): string {
  return String.fromCharCode(ch & 0xffff);
}

export class ParserForXMLSchema extends RegexParser {
  constructor() {
    super();
    //this.setLocale(Locale.getDefault());
  }

  override processCaret(): Token {
    return nm("processCaret ('^' is a literal in XML Schema mode)");
  }
  override processDollar(): Token {
    return nm("processDollar ('$' is a literal in XML Schema mode)");
  }
  override processLookahead(): Token {
    return nm("processLookahead");
  }
  override processNegativelookahead(): Token {
    return nm("processNegativelookahead");
  }
  override processLookbehind(): Token {
    return nm("processLookbehind");
  }
  override processNegativelookbehind(): Token {
    return nm("processNegativelookbehind");
  }
  override processBacksolidus_A(): Token {
    return nm("processBacksolidus_A");
  }
  override processBacksolidus_Z(): Token {
    return nm("processBacksolidus_Z");
  }
  override processBacksolidus_z(): Token {
    return nm("processBacksolidus_z");
  }
  override processBacksolidus_b(): Token {
    return nm("processBacksolidus_b");
  }
  override processBacksolidus_B(): Token {
    return nm("processBacksolidus_B");
  }
  override processBacksolidus_lt(): Token {
    return nm("processBacksolidus_lt");
  }
  override processBacksolidus_gt(): Token {
    return nm("processBacksolidus_gt");
  }
  override processStar(tok: Token): Token {
    this.next();
    return Token.createClosure(tok);
  }
  override processPlus(tok: Token): Token {
    // X+ -> XX*
    this.next();
    return Token.createConcat_OO(tok, Token.createClosure(tok));
  }
  override processQuestion(_tok: Token): Token {
    return nm("processQuestion ('?')");
  }
  override checkQuestion(_off: number): boolean {
    return false;
  }
  override processParen(): Token {
    this.next();
    const tok = Token.createParen(this.parseRegex(), 0);
    if (this.read() !== RegexParser.T_RPAREN) throw this.ex("parser.factor.1", this.offset - 1);
    this.next(); // Skips ')'
    return tok;
  }
  override processParen2(): Token {
    return nm("processParen2 ('(?:')");
  }
  override processCondition(): Token {
    return nm("processCondition");
  }
  override processModifiers(): Token {
    return nm("processModifiers");
  }
  override processIndependent(): Token {
    return nm("processIndependent");
  }
  override processBacksolidus_c(): Token {
    return nm("processBacksolidus_c");
  }
  override processBacksolidus_C(): Token {
    return nm("processBacksolidus_C");
  }
  override processBacksolidus_i(): Token {
    return nm("processBacksolidus_i");
  }
  override processBacksolidus_I(): Token {
    return nm("processBacksolidus_I");
  }
  override processBacksolidus_g(): Token {
    return nm("processBacksolidus_g");
  }
  override processBacksolidus_X(): Token {
    return nm("processBacksolidus_X");
  }
  override processBackreference(): Token {
    return nm("processBackreference");
  }

  processCIinCharacterClass(_tok: RangeToken, _c: number): number {
    return nm("processCIinCharacterClass (\\i \\I \\c \\C in a character class)");
  }

  /**
   * Parses a character-class-expression, not a character-class-escape.
   *
   * c-c-expression   ::= '[' c-group ']'
   * c-group          ::= positive-c-group | negative-c-group | c-c-subtraction
   * positive-c-group ::= (c-range | c-c-escape)+
   * negative-c-group ::= '^' positive-c-group
   * c-c-subtraction  ::= (positive-c-group | negative-c-group) subtraction
   * subtraction      ::= '-' c-c-expression
   * c-range          ::= single-range | from-to-range
   * single-range     ::= multi-c-escape | category-c-escape | block-c-escape | <any XML char>
   * cc-normal-c      ::= <any character except [, ], \>
   * from-to-range    ::= cc-normal-c '-' cc-normal-c
   *
   * @param useNrage Ignored.
   * @return This returns no NrageToken.
   */
  override parseCharacterClass(_useNrange: boolean): RangeToken {
    this.setContext(RegexParser.S_INBRACKETS);
    this.next(); // '['
    let nrange = false;
    let base: RangeToken | null = null;
    let tok: RangeToken;
    if (this.read() === RegexParser.T_CHAR && this.chardata === C("^")) {
      nrange = true;
      this.next(); // '^'
      base = Token.createRange();
      base.addRange(0, Token.UTF16_MAX);
      tok = Token.createRange();
    } else {
      tok = Token.createRange();
    }
    let type: number;
    let firstloop = true;
    while ((type = this.read()) !== RegexParser.T_EOF) {
      // Don't use 'cotinue' for this loop.
      // single-range | from-to-range | subtraction
      if (type === RegexParser.T_CHAR && this.chardata === C("]") && !firstloop) {
        if (nrange) {
          (base ?? npe("base")).subtractRanges(tok);
          tok = base ?? npe("base");
        }
        break;
      }
      let c = this.chardata;
      let end = false;
      if (type === RegexParser.T_BACKSOLIDUS) {
        switch (c) {
          case 0x64: // 'd'
          case 0x44: // 'D'
          case 0x77: // 'w'
          case 0x57: // 'W'
          case 0x73: // 's'
          case 0x53: // 'S'
            tok.mergeRanges(this.getTokenForShorthand(c));
            end = true;
            break;

          case 0x69: // 'i'
          case 0x49: // 'I'
          case 0x63: // 'c'
          case 0x43: // 'C'
            c = this.processCIinCharacterClass(tok, c);
            if (c < 0) end = true;
            break;

          case 0x70: // 'p'
          case 0x50: {
            // 'P'
            const pstart = this.offset;
            const tok2 = this.processBacksolidus_pP(c);
            if (tok2 === null) throw this.ex("parser.atom.5", pstart);
            tok.mergeRanges(tok2);
            end = true;
            break;
          }

          default:
            c = this.decodeEscaped();
        } // \ + c
      } // backsolidus
      else if (type === RegexParser.T_XMLSCHEMA_CC_SUBTRACTION && !firstloop) {
        // Subraction
        if (nrange) {
          (base ?? npe("base")).subtractRanges(tok);
          tok = base ?? npe("base");
        }
        const range2 = this.parseCharacterClass(false);
        tok.subtractRanges(range2);
        if (this.read() !== RegexParser.T_CHAR || this.chardata !== C("]")) throw this.ex("parser.cc.5", this.offset);
        break; // Exit this loop
      }

      this.next();
      if (!end) {
        // if not shorthands...
        if (type === RegexParser.T_CHAR) {
          if (c === C("[")) throw this.ex("parser.cc.6", this.offset - 2);
          if (c === C("]")) throw this.ex("parser.cc.7", this.offset - 2);
        }
        if (this.read() !== RegexParser.T_CHAR || this.chardata !== C("-")) {
          // Here is no '-'.
          tok.addRange(c, c);
        } else {
          // Found '-'
          // Is this '-' is a from-to token??
          this.next(); // Skips '-'
          if ((type = this.read()) === RegexParser.T_EOF) throw this.ex("parser.cc.2", this.offset);
          // c '-' ']' -> '-' is a single-range.
          if (type === RegexParser.T_CHAR && this.chardata === C("]")) {
            tok.addRange(c, c);
            tok.addRange(C("-"), C("-"));
          }
          // c '-' '-[' -> '-' is a single-range.
          else if (type === RegexParser.T_XMLSCHEMA_CC_SUBTRACTION) {
            tok.addRange(c, c);
            tok.addRange(C("-"), C("-"));
          } else {
            let rangeend = this.chardata;
            if (type === RegexParser.T_CHAR) {
              if (rangeend === C("[")) throw this.ex("parser.cc.6", this.offset - 1);
              if (rangeend === C("]")) throw this.ex("parser.cc.7", this.offset - 1);
              if (rangeend === C("-")) throwJava("RuntimeException", "Invalid character '-' in the middle of positive character range");
            }
            if (type === RegexParser.T_BACKSOLIDUS) rangeend = this.decodeEscaped();
            this.next();
            if (c > rangeend) {
              throwJava(
                "RuntimeException",
                "The range end code point '" + jchar(rangeend) + "' is less than the start code point '" + jchar(c) + "'",
              );
            }
            tok.addRange(c, rangeend);
          }
        }
      }
      firstloop = false;
    }
    if (this.read() === RegexParser.T_EOF) throw this.ex("parser.cc.2", this.offset);
    tok.sortRanges();
    tok.compactRanges();
    //tok.dumpRanges();
    this.setContext(RegexParser.S_NORMAL);
    this.next(); // Skips ']'

    return tok;
  }

  override parseSetOperations(): RangeToken {
    return nm("parseSetOperations");
  }

  override getTokenForShorthand(_ch: number): Token {
    return nm("getTokenForShorthand (\\d \\D \\w \\W \\s \\S \\c \\C \\i \\I)");
  }

  override decodeEscaped(): number {
    return nm("decodeEscaped (a \\ escape in a character class, \\n \\t ... at top level)");
  }

  static ranges: JavaHashtable<string, Token> | null = null;
  static ranges2: JavaHashtable<string, Token> | null = null;
}
