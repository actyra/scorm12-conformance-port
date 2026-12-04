/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/RegularExpression.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated (the coverage list): RegularExpression.<clinit> (wordchar), compile(Token),
 * compile(Token, Op, boolean), matches(String), matches(String, int, int, Match), matchString,
 * RegularExpression(String, String), prepare, isSet, setPattern(String, int), setPattern(String, String);
 * the inner class Context (constructor, resetCommon, reset(String, int, int, int)). All lines of each,
 * including the branches the corpus did not take.
 *
 * Public API: new RegularExpression(regex, options) and matches(target), the Java
 * matches(String). Java overloads carry the parameter-letter suffix (matches_S, matches_SIIO, compile_O,
 * compile_OOZ, setPattern_SI, setPattern_SS, Context.reset_SIII); matches(target) is also exported under
 * its plain name because it is the entry point other code calls.
 *
 * Left out (never run on the corpus): the other constructors and matches overloads (char[],
 * CharacterIterator, String with Match), matchCharArray, matchCharacterIterator, getPattern, toString,
 * getOptions, equals, hashCode, getNumberOfGroups, Context.reset for char[] / CharacterIterator, and the
 * helpers getWordType0, getWordType, getPreviousWordType, regionMatches, regionMatchesIgnoreCase,
 * isEOLChar, isWordChar, matchIgnoreCase (module-level stubs below that throw XercesNotModeled, called
 * where matchString / matches call them), the Match class (a non-null Match is never created: the
 * public entry passes null and XML Schema mode has no back references) and BMPattern (the fixed-string
 * search, which XML Schema mode never builds unless the whole pattern is one character). The "i" option
 * reaches RangeToken.getCaseInsensitiveToken / matchIgnoreCase and throws XercesNotModeled.
 *
 * Errors: a malformed pattern throws ParseException (a JavaThrowable, javaClass "ParseException", message
 * from RegexParser's bundle) or, where the Java does, a plain RuntimeException (an invalid {n,m}
 * quantifier, a reversed range in a character class). A null pattern or target is a NullPointerException.
 *
 * Synchronization (synchronized methods and blocks) has no counterpart here: the port is single-threaded.
 */
import { XercesNotModeled, npe, throwJava } from "../java.ts";
import { Op, type ChildOp, type UnionOp } from "./Op.ts";
import { ParserForXMLSchema } from "./ParserForXMLSchema.ts";
import * as REUtil from "./REUtil.ts";
import { RegexParser } from "./RegexParser.ts";
import { Token, type RangeToken } from "./Token.ts";

/** org.apache.xerces.utils.regex.Match: not translated (see the header); only ever null here. */
export interface Match {
  readonly notTranslated: never;
}

/** target.charAt(i) with String.charAt's checks (NullPointerException, StringIndexOutOfBoundsException). */
function jcharAt(s: string | null, i: number): number {
  if (s === null) npe("RegularExpression: target is null");
  if (i < 0 || i >= s.length) throwJava("StringIndexOutOfBoundsException", "String index out of range: " + i);
  return s.charCodeAt(i);
}

// ---- Helpers that were never run on the corpus (see the header): each throws XercesNotModeled. ----

function getPreviousWordType_SIIII(_target: string | null, _begin: number, _end: number, _offset: number, _opts: number): number {
  throw new XercesNotModeled("RegularExpression.getPreviousWordType (\\b \\B \\< \\>)");
}
function getWordType_SIIII(_target: string | null, _begin: number, _end: number, _offset: number, _opts: number): number {
  throw new XercesNotModeled("RegularExpression.getWordType (\\b \\B \\< \\>)");
}
function regionMatches_SIISI(_text: string | null, _offset: number, _limit: number, _part: string | null, _partlen: number): boolean {
  throw new XercesNotModeled("RegularExpression.regionMatches (literal string)");
}
function regionMatches_SIIII(_text: string | null, _offset: number, _limit: number, _offset2: number, _partlen: number): boolean {
  throw new XercesNotModeled("RegularExpression.regionMatches (back reference)");
}
function regionMatchesIgnoreCase_SIISI(_text: string | null, _offset: number, _limit: number, _part: string | null, _partlen: number): boolean {
  throw new XercesNotModeled("RegularExpression.regionMatchesIgnoreCase (literal string, option i)");
}
function regionMatchesIgnoreCase_SIIII(_text: string | null, _offset: number, _limit: number, _offset2: number, _partlen: number): boolean {
  throw new XercesNotModeled("RegularExpression.regionMatchesIgnoreCase (back reference, option i)");
}
function isEOLChar(_ch: number): boolean {
  throw new XercesNotModeled("RegularExpression.isEOLChar ('.', anchors)");
}
function matchIgnoreCase(_chardata: number, _ch: number): boolean {
  throw new XercesNotModeled("RegularExpression.matchIgnoreCase (option i)");
}
/** Character.toUpperCase / toLowerCase(char): only reached with the "i" option. */
function characterCase(_ch: number): number {
  throw new XercesNotModeled("Character.toUpperCase / toLowerCase (option i)");
}
/** Match methods (getBeginning, getEnd, setBeginning, setEnd, setNumberOfGroups, setSource) and new Match(). */
function matchNotModeled(what: string): never {
  throw new XercesNotModeled("org.apache.xerces.utils.regex.Match." + what);
}
/** BMPattern (constructor and matches): the fixed-string optimization. */
function bmPatternNotModeled(what: string): never {
  throw new XercesNotModeled("org.apache.xerces.utils.regex.BMPattern." + what + " (fixed-string search)");
}

/** private static final boolean isSet(int options, int flag) */
function isSet(options: number, flag: number): boolean {
  return (options & flag) === flag;
}

export class Context {
  ciTarget: unknown = null; // CharacterIterator: not translated
  strTarget: string | null = null;
  charTarget: Uint16Array | null = null; // char[]: not translated
  start = 0;
  limit = 0;
  length = 0;
  match: Match | null = null;
  inuse = false;
  offsets: Int32Array | null = null;

  constructor() {}

  private resetCommon(nofclosures: number): void {
    this.length = this.limit - this.start;
    this.inuse = true;
    this.match = null;
    if (this.offsets === null || this.offsets.length !== nofclosures) {
      if (nofclosures < 0) throwJava("NegativeArraySizeException", String(nofclosures));
      this.offsets = new Int32Array(nofclosures);
    }
    for (let i = 0; i < nofclosures; i++) this.offsets[i] = -1;
  }
  /** reset(String target, int start, int limit, int nofclosures) */
  reset_SIII(target: string | null, start: number, limit: number, nofclosures: number): void {
    this.strTarget = target;
    this.start = start;
    this.limit = limit;
    this.resetCommon(nofclosures);
  }
}

export class RegularExpression {
  static readonly DEBUG = false;

  /**
   * Compiles a token tree into an operation flow.
   * (compile(Token))
   */
  private compile_O(tok: Token | null): void {
    if (this.operations !== null) return;
    this.numberOfClosures = 0;
    this.operations = this.compile_OOZ(tok, null, false);
  }

  /**
   * Converts a token to an operation.
   * (compile(Token, Op, boolean))
   */
  private compile_OOZ(tok: Token | null, next: Op | null, reverse: boolean): Op | null {
    if (tok === null) npe("RegularExpression.compile: token is null");
    let ret: Op | null;
    switch (tok.type) {
      case Token.DOT:
        ret = Op.createDot();
        ret.next = next;
        break;

      case Token.CHAR:
        ret = Op.createChar(tok.getChar());
        ret.next = next;
        break;

      case Token.ANCHOR:
        ret = Op.createAnchor(tok.getChar());
        ret.next = next;
        break;

      case Token.RANGE:
      case Token.NRANGE:
        ret = Op.createRange(tok);
        ret.next = next;
        break;

      case Token.CONCAT:
        ret = next;
        if (!reverse) {
          for (let i = tok.size() - 1; i >= 0; i--) {
            ret = this.compile_OOZ(tok.getChild(i), ret, false);
          }
        } else {
          for (let i = 0; i < tok.size(); i++) {
            ret = this.compile_OOZ(tok.getChild(i), ret, true);
          }
        }
        break;

      case Token.UNION: {
        const uni: UnionOp = Op.createUnion(tok.size());
        for (let i = 0; i < tok.size(); i++) {
          uni.addElement(this.compile_OOZ(tok.getChild(i), next, reverse));
        }
        ret = uni; // ret.next is null.
        break;
      }

      case Token.CLOSURE:
      case Token.NONGREEDYCLOSURE: {
        const child = tok.getChild(0);
        const min = tok.getMin();
        let max = tok.getMax();
        if (min >= 0 && min === max) {
          // {n}
          ret = next;
          for (let i = 0; i < min; i++) {
            ret = this.compile_OOZ(child, ret, reverse);
          }
          break;
        }
        if (min > 0 && max > 0) max -= min;
        if (max > 0) {
          // X{2,6} -> XX(X(X(XX?)?)?)?
          ret = next;
          for (let i = 0; i < max; i++) {
            const q: ChildOp = Op.createQuestion(tok.type === Token.NONGREEDYCLOSURE);
            q.next = next;
            q.setChild(this.compile_OOZ(child, ret, reverse));
            ret = q;
          }
        } else {
          let op: ChildOp;
          if (tok.type === Token.NONGREEDYCLOSURE) {
            op = Op.createNonGreedyClosure();
          } else {
            // Token.CLOSURE
            if (child.getMinLength() === 0) op = Op.createClosure(this.numberOfClosures++);
            else op = Op.createClosure(-1);
          }
          op.next = next;
          op.setChild(this.compile_OOZ(child, op, reverse));
          ret = op;
        }
        if (min > 0) {
          for (let i = 0; i < min; i++) {
            ret = this.compile_OOZ(child, ret, reverse);
          }
        }
        break;
      }

      case Token.EMPTY:
        ret = next;
        break;

      case Token.STRING:
        ret = Op.createString(tok.getString());
        ret.next = next;
        break;

      case Token.BACKREFERENCE:
        ret = Op.createBackReference(tok.getReferenceNumber());
        ret.next = next;
        break;

      case Token.PAREN:
        if (tok.getParenNumber() === 0) {
          ret = this.compile_OOZ(tok.getChild(0), next, reverse);
        } else if (reverse) {
          next = Op.createCapture(tok.getParenNumber(), next);
          next = this.compile_OOZ(tok.getChild(0), next, reverse);
          ret = Op.createCapture(-tok.getParenNumber(), next);
        } else {
          next = Op.createCapture(-tok.getParenNumber(), next);
          next = this.compile_OOZ(tok.getChild(0), next, reverse);
          ret = Op.createCapture(tok.getParenNumber(), next);
        }
        break;

      case Token.LOOKAHEAD:
        ret = Op.createLook(Op.LOOKAHEAD, next, this.compile_OOZ(tok.getChild(0), null, false));
        break;
      case Token.NEGATIVELOOKAHEAD:
        ret = Op.createLook(Op.NEGATIVELOOKAHEAD, next, this.compile_OOZ(tok.getChild(0), null, false));
        break;
      case Token.LOOKBEHIND:
        ret = Op.createLook(Op.LOOKBEHIND, next, this.compile_OOZ(tok.getChild(0), null, true));
        break;
      case Token.NEGATIVELOOKBEHIND:
        ret = Op.createLook(Op.NEGATIVELOOKBEHIND, next, this.compile_OOZ(tok.getChild(0), null, true));
        break;

      case Token.INDEPENDENT:
        ret = Op.createIndependent(next, this.compile_OOZ(tok.getChild(0), null, reverse));
        break;

      case Token.MODIFIERGROUP:
        // Op.createModifier(next, compile(child), ((Token.ModifierToken)tok).getOptions(), ...getOptionsMask()):
        // Token.ModifierToken is not translated (its factory never ran), so no token has this type.
        throw new XercesNotModeled("RegularExpression.compile: Token.ModifierToken");

      case Token.CONDITION:
        // Token.ConditionToken is not translated (its factory never ran), so no token has this type.
        throw new XercesNotModeled("RegularExpression.compile: Token.ConditionToken");

      default:
        throwJava("RuntimeException", "Unknown token type: " + tok.type);
    } // switch (tok.type)
    return ret;
  }

  //Public

  /**
   * Checks whether the <var>target</var> text <strong>contains</strong> this pattern or not.
   * The Java matches(String); same as matches_S (exported under its plain name, see the header).
   *
   * @return true if the target is matched to this regular expression.
   */
  matches(target: string | null): boolean {
    return this.matches_S(target);
  }

  /**
   * matches(String target)
   *
   * @return true if the target is matched to this regular expression.
   */
  matches_S(target: string | null): boolean {
    return this.matches_SIIO(target, 0, (target ?? npe("RegularExpression.matches(null)")).length, null);
  }

  /**
   * Checks whether the <var>target</var> text <strong>contains</strong> this pattern
   * in specified range or not.
   * (matches(String target, int start, int end, Match match))
   *
   * @param start Start offset of the range.
   * @param end  End offset +1 of the range.
   * @param match A Match instance for storing matching result.
   * @return Offset of the start position in <VAR>target</VAR>; or -1 if not match.
   */
  matches_SIIO(target: string | null, start: number, end: number, match: Match | null): boolean {
    // synchronized (this) {
    if (this.operations === null) this.prepare();
    if (this.context === null) this.context = new Context();
    // }
    // synchronized (this.context) {
    const con: Context = this.context.inuse ? new Context() : this.context;
    con.reset_SIII(target, start, end, this.numberOfClosures);
    // }
    if (match !== null) {
      matchNotModeled("setNumberOfGroups / setSource");
    } else if (this.hasBackReferences) {
      matchNotModeled("<init>");
    }
    con.match = match;

    if (isSet(this.options, RegularExpression.XMLSCHEMA_MODE)) {
      // (DEBUG prints left out: DEBUG is false)
      const matchEnd = this.matchString(con, this.operations, con.start, 1, this.options);
      if (matchEnd === con.limit) {
        if (con.match !== null) {
          matchNotModeled("setBeginning / setEnd");
        }
        con.inuse = false;
        return true;
      }
      return false;
    }

    /*
     * The pattern has only fixed string.
     * The engine uses Boyer-Moore.
     */
    if (this.fixedStringOnly) {
      //System.err.println("DEBUG: fixed-only: "+this.fixedString);
      bmPatternNotModeled("matches");
    }

    /*
     * The pattern contains a fixed string.
     * The engine checks with Boyer-Moore whether the text contains the fixed string or not.
     * If not, it return with false.
     */
    if (this.fixedString !== null) {
      bmPatternNotModeled("matches");
    }

    const limit = con.limit - this.minlength;
    let matchStart: number;
    let matchEnd = -1;

    /*
     * Checks whether the expression starts with ".*".
     */
    if (this.operations !== null && this.operations.type === Op.CLOSURE && (this.operations.getChild() ?? npe("Op.getChild()")).type === Op.DOT) {
      if (isSet(this.options, RegularExpression.SINGLE_LINE)) {
        matchStart = con.start;
        matchEnd = this.matchString(con, this.operations, con.start, 1, this.options);
      } else {
        let previousIsEOL = true;
        for (matchStart = con.start; matchStart <= limit; matchStart++) {
          const ch = jcharAt(target, matchStart);
          if (isEOLChar(ch)) {
            previousIsEOL = true;
          } else {
            if (previousIsEOL) {
              if (0 <= (matchEnd = this.matchString(con, this.operations, matchStart, 1, this.options))) break;
            }
            previousIsEOL = false;
          }
        }
      }
    } else if (this.firstChar !== null) {
      /*
       * Optimization against the first character.
       */
      //System.err.println("DEBUG: with firstchar-matching: "+this.firstChar);
      let range: RangeToken = this.firstChar;
      if (isSet(this.options, RegularExpression.IGNORE_CASE)) {
        range = this.firstChar.getCaseInsensitiveToken();
        for (matchStart = con.start; matchStart <= limit; matchStart++) {
          let ch = jcharAt(target, matchStart);
          if (REUtil.isHighSurrogate(ch) && matchStart + 1 < con.limit) {
            ch = REUtil.composeFromSurrogates(ch, jcharAt(target, matchStart + 1));
            if (!range.match(ch)) continue;
          } else {
            if (!range.match(ch)) {
              const ch1 = characterCase(ch);
              if (!range.match(ch1)) if (!range.match(characterCase(ch1))) continue;
            }
          }
          if (0 <= (matchEnd = this.matchString(con, this.operations, matchStart, 1, this.options))) break;
        }
      } else {
        for (matchStart = con.start; matchStart <= limit; matchStart++) {
          let ch = jcharAt(target, matchStart);
          if (REUtil.isHighSurrogate(ch) && matchStart + 1 < con.limit) ch = REUtil.composeFromSurrogates(ch, jcharAt(target, matchStart + 1));
          if (!range.match(ch)) continue;
          if (0 <= (matchEnd = this.matchString(con, this.operations, matchStart, 1, this.options))) break;
        }
      }
    } else {
      /*
       * Straightforward matching.
       */
      for (matchStart = con.start; matchStart <= limit; matchStart++) {
        if (0 <= (matchEnd = this.matchString(con, this.operations, matchStart, 1, this.options))) break;
      }
    }

    if (matchEnd >= 0) {
      if (con.match !== null) {
        matchNotModeled("setBeginning / setEnd");
      }
      con.inuse = false;
      return true;
    } else {
      con.inuse = false;
      return false;
    }
  }

  /**
   * @return -1 when not match; offset of the end of matched string when match.
   */
  private matchString(con: Context, op: Op | null, offset: number, dx: number, opts: number): number {
    const target = con.strTarget;

    while (true) {
      if (op === null) return offset;
      if (offset > con.limit || offset < con.start) return -1;
      switch (op.type) {
        case Op.CHAR:
          if (isSet(opts, RegularExpression.IGNORE_CASE)) {
            const ch = op.getData();
            if (dx > 0) {
              if (offset >= con.limit || !matchIgnoreCase(ch, jcharAt(target, offset))) return -1;
              offset++;
            } else {
              const o1 = offset - 1;
              if (o1 >= con.limit || o1 < 0 || !matchIgnoreCase(ch, jcharAt(target, o1))) return -1;
              offset = o1;
            }
          } else {
            const ch = op.getData();
            if (dx > 0) {
              if (offset >= con.limit || ch !== jcharAt(target, offset)) return -1;
              offset++;
            } else {
              const o1 = offset - 1;
              if (o1 >= con.limit || o1 < 0 || ch !== jcharAt(target, o1)) return -1;
              offset = o1;
            }
          }
          op = op.next;
          break;

        case Op.DOT:
          if (dx > 0) {
            if (offset >= con.limit) return -1;
            let ch = jcharAt(target, offset);
            if (isSet(opts, RegularExpression.SINGLE_LINE)) {
              if (REUtil.isHighSurrogate(ch) && offset + 1 < con.limit) offset++;
            } else {
              if (REUtil.isHighSurrogate(ch) && offset + 1 < con.limit) ch = REUtil.composeFromSurrogates(ch, jcharAt(target, ++offset));
              if (isEOLChar(ch)) return -1;
            }
            offset++;
          } else {
            let o1 = offset - 1;
            if (o1 >= con.limit || o1 < 0) return -1;
            let ch = jcharAt(target, o1);
            if (isSet(opts, RegularExpression.SINGLE_LINE)) {
              if (REUtil.isLowSurrogate(ch) && o1 - 1 >= 0) o1--;
            } else {
              if (REUtil.isLowSurrogate(ch) && o1 - 1 >= 0) ch = REUtil.composeFromSurrogates(jcharAt(target, --o1), ch);
              if (!isEOLChar(ch)) return -1;
            }
            offset = o1;
          }
          op = op.next;
          break;

        case Op.RANGE:
        case Op.NRANGE:
          if (dx > 0) {
            if (offset >= con.limit) return -1;
            let ch = jcharAt(target, offset);
            if (REUtil.isHighSurrogate(ch) && offset + 1 < con.limit) ch = REUtil.composeFromSurrogates(ch, jcharAt(target, ++offset));
            let tok = op.getToken();
            if (isSet(opts, RegularExpression.IGNORE_CASE)) {
              tok = tok.getCaseInsensitiveToken();
              if (!tok.match(ch)) {
                if (ch >= 0x10000) return -1;
                let uch: number;
                if (!tok.match((uch = characterCase(ch))) && !tok.match(characterCase(uch))) return -1;
              }
            } else {
              if (!tok.match(ch)) return -1;
            }
            offset++;
          } else {
            let o1 = offset - 1;
            if (o1 >= con.limit || o1 < 0) return -1;
            let ch = jcharAt(target, o1);
            if (REUtil.isLowSurrogate(ch) && o1 - 1 >= 0) ch = REUtil.composeFromSurrogates(jcharAt(target, --o1), ch);
            let tok = op.getToken();
            if (isSet(opts, RegularExpression.IGNORE_CASE)) {
              tok = tok.getCaseInsensitiveToken();
              if (!tok.match(ch)) {
                if (ch >= 0x10000) return -1;
                let uch: number;
                if (!tok.match((uch = characterCase(ch))) && !tok.match(characterCase(uch))) return -1;
              }
            } else {
              if (!tok.match(ch)) return -1;
            }
            offset = o1;
          }
          op = op.next;
          break;

        case Op.ANCHOR: {
          let go = false;
          switch (op.getData()) {
            case 0x5e: // '^'
              if (isSet(opts, RegularExpression.MULTIPLE_LINES)) {
                if (!(offset === con.start || (offset > con.start && isEOLChar(jcharAt(target, offset - 1))))) return -1;
              } else {
                if (offset !== con.start) return -1;
              }
              break;

            case 0x40: // '@'                         // Internal use only.
              // The @ always matches line beginnings.
              if (!(offset === con.start || (offset > con.start && isEOLChar(jcharAt(target, offset - 1))))) return -1;
              break;

            case 0x24: // '$'
              if (isSet(opts, RegularExpression.MULTIPLE_LINES)) {
                if (!(offset === con.limit || (offset < con.limit && isEOLChar(jcharAt(target, offset))))) return -1;
              } else {
                if (
                  !(
                    offset === con.limit ||
                    (offset + 1 === con.limit && isEOLChar(jcharAt(target, offset))) ||
                    (offset + 2 === con.limit &&
                      jcharAt(target, offset) === RegularExpression.CARRIAGE_RETURN &&
                      jcharAt(target, offset + 1) === RegularExpression.LINE_FEED)
                  )
                )
                  return -1;
              }
              break;

            case 0x41: // 'A'
              if (offset !== con.start) return -1;
              break;

            case 0x5a: // 'Z'
              if (
                !(
                  offset === con.limit ||
                  (offset + 1 === con.limit && isEOLChar(jcharAt(target, offset))) ||
                  (offset + 2 === con.limit &&
                    jcharAt(target, offset) === RegularExpression.CARRIAGE_RETURN &&
                    jcharAt(target, offset + 1) === RegularExpression.LINE_FEED)
                )
              )
                return -1;
              break;

            case 0x7a: // 'z'
              if (offset !== con.limit) return -1;
              break;

            case 0x62: // 'b'
              if (con.length === 0) return -1;
              {
                const after = getWordType_SIIII(target, con.start, con.limit, offset, opts);
                if (after === RegularExpression.WT_IGNORE) return -1;
                const before = getPreviousWordType_SIIII(target, con.start, con.limit, offset, opts);
                if (after === before) return -1;
              }
              break;

            case 0x42: // 'B'
              if (con.length === 0) go = true;
              else {
                const after = getWordType_SIIII(target, con.start, con.limit, offset, opts);
                go = after === RegularExpression.WT_IGNORE || after === getPreviousWordType_SIIII(target, con.start, con.limit, offset, opts);
              }
              if (!go) return -1;
              break;

            case 0x3c: // '<'
              if (con.length === 0 || offset === con.limit) return -1;
              if (
                getWordType_SIIII(target, con.start, con.limit, offset, opts) !== RegularExpression.WT_LETTER ||
                getPreviousWordType_SIIII(target, con.start, con.limit, offset, opts) !== RegularExpression.WT_OTHER
              )
                return -1;
              break;

            case 0x3e: // '>'
              if (con.length === 0 || offset === con.start) return -1;
              if (
                getWordType_SIIII(target, con.start, con.limit, offset, opts) !== RegularExpression.WT_OTHER ||
                getPreviousWordType_SIIII(target, con.start, con.limit, offset, opts) !== RegularExpression.WT_LETTER
              )
                return -1;
              break;
          } // switch anchor type
          op = op.next;
          break;
        }

        case Op.BACKREFERENCE:
          {
            const refno = op.getData();
            if (refno <= 0 || refno >= this.nofparen)
              throwJava("RuntimeException", "Internal Error: Reference number must be more than zero: " + refno);
            // con.match.getBeginning(refno) / getEnd(refno), then regionMatches or regionMatchesIgnoreCase:
            // a back reference needs a Match (not translated).
            if (con.match === null) npe("RegularExpression.matchString: con.match");
            matchNotModeled("getBeginning / getEnd (back reference)");
          }
          break;
        case Op.STRING:
          {
            const literal = op.getString();
            const literallen = (literal ?? npe("Op.getString()")).length;
            if (!isSet(opts, RegularExpression.IGNORE_CASE)) {
              if (dx > 0) {
                if (!regionMatches_SIISI(target, offset, con.limit, literal, literallen)) return -1;
                offset += literallen;
              } else {
                if (!regionMatches_SIISI(target, offset - literallen, con.limit, literal, literallen)) return -1;
                offset -= literallen;
              }
            } else {
              if (dx > 0) {
                if (!regionMatchesIgnoreCase_SIISI(target, offset, con.limit, literal, literallen)) return -1;
                offset += literallen;
              } else {
                if (!regionMatchesIgnoreCase_SIISI(target, offset - literallen, con.limit, literal, literallen)) return -1;
                offset -= literallen;
              }
            }
          }
          op = op.next;
          break;

        case Op.CLOSURE:
          {
            /*
             * Saves current position to avoid
             * zero-width repeats.
             */
            const id = op.getData();
            const offsets = con.offsets ?? npe("Context.offsets");
            if (id >= 0) {
              const previousOffset = offsets[id]!;
              if (previousOffset < 0 || previousOffset !== offset) {
                offsets[id] = offset;
              } else {
                offsets[id] = -1;
                op = op.next;
                break;
              }
            }
            const ret = this.matchString(con, op.getChild(), offset, dx, opts);
            if (id >= 0) offsets[id] = -1;
            if (ret >= 0) return ret;
            op = op.next;
          }
          break;

        case Op.QUESTION:
          {
            const ret = this.matchString(con, op.getChild(), offset, dx, opts);
            if (ret >= 0) return ret;
            op = op.next;
          }
          break;

        case Op.NONGREEDYCLOSURE:
        case Op.NONGREEDYQUESTION:
          {
            const ret = this.matchString(con, op.next, offset, dx, opts);
            if (ret >= 0) return ret;
            op = op.getChild();
          }
          break;

        case Op.UNION:
          for (let i = 0; i < op.size(); i++) {
            const ret = this.matchString(con, op.elementAt(i), offset, dx, opts);
            // (DEBUG print left out)
            if (ret === con.length) return ret;
          }
          return -1;

        case Op.CAPTURE: {
          const refno = op.getData();
          if (con.match !== null && refno > 0) {
            matchNotModeled("getBeginning / setBeginning (capture)");
          } else if (con.match !== null && refno < 0) {
            matchNotModeled("getEnd / setEnd (capture)");
          }
          op = op.next;
          break;
        }

        case Op.LOOKAHEAD:
          if (0 > this.matchString(con, op.getChild(), offset, 1, opts)) return -1;
          op = op.next;
          break;
        case Op.NEGATIVELOOKAHEAD:
          if (0 <= this.matchString(con, op.getChild(), offset, 1, opts)) return -1;
          op = op.next;
          break;
        case Op.LOOKBEHIND:
          if (0 > this.matchString(con, op.getChild(), offset, -1, opts)) return -1;
          op = op.next;
          break;
        case Op.NEGATIVELOOKBEHIND:
          if (0 <= this.matchString(con, op.getChild(), offset, -1, opts)) return -1;
          op = op.next;
          break;

        case Op.INDEPENDENT:
          {
            const ret = this.matchString(con, op.getChild(), offset, dx, opts);
            if (ret < 0) return ret;
            offset = ret;
            op = op.next;
          }
          break;

        case Op.MODIFIER:
          {
            let localopts = opts;
            localopts |= op.getData();
            localopts &= ~op.getData2();
            //System.err.println("MODIFIER: "+Integer.toString(opts, 16)+" -> "+Integer.toString(localopts, 16));
            const ret = this.matchString(con, op.getChild(), offset, dx, localopts);
            if (ret < 0) return ret;
            offset = ret;
            op = op.next;
          }
          break;

        case Op.CONDITION:
          // (Op.ConditionOp)op: Op.ConditionOp is not translated (Op.createCondition never ran).
          throw new XercesNotModeled("RegularExpression.matchString: Op.ConditionOp");

        default:
          throwJava("RuntimeException", "Unknown operation type: " + op.type);
      } // switch (op.type)
    } // while
  }

  /**
   * A regular expression.
   * @serial
   */
  regex: string | null = null;
  /**
   * @serial
   */
  options = 0;

  /**
   * The number of parenthesis in the regular expression.
   * @serial
   */
  nofparen = 0;
  /**
   * Internal representation of the regular expression.
   * @serial
   */
  tokentree: Token | null = null;

  hasBackReferences = false;

  minlength = 0;
  operations: Op | null = null;
  numberOfClosures = 0;
  context: Context | null = null;
  firstChar: RangeToken | null = null;

  fixedString: string | null = null;
  fixedStringOptions = 0;
  fixedStringTable: unknown = null; // BMPattern: not translated
  fixedStringOnly = false;

  /**
   * Prepares for matching.  This method is called just before starting matching.
   */
  prepare(): void {
    if (Op.COUNT) Op.nofinstances = 0;
    this.compile_O(this.tokentree);
    /*
    if  (this.operations.type == Op.CLOSURE && this.operations.getChild().type == Op.DOT) { // .*
        Op anchor = Op.createAnchor(isSet(this.options, SINGLE_LINE) ? 'A' : '@');
        anchor.next = this.operations;
        this.operations = anchor;
    }
    */
    // (if (Op.COUNT) System.err.println(...): Op.COUNT is false)

    this.minlength = (this.tokentree ?? npe("RegularExpression.tokentree")).getMinLength();

    this.firstChar = null;
    if (!isSet(this.options, RegularExpression.PROHIBIT_HEAD_CHARACTER_OPTIMIZATION) && !isSet(this.options, RegularExpression.XMLSCHEMA_MODE)) {
      const firstChar = Token.createRange();
      void firstChar;
      // int fresult = this.tokentree.analyzeFirstCharacter(firstChar, this.options); ...
      throw new XercesNotModeled("Token.analyzeFirstCharacter (first-character optimization, a pattern without option X or H)");
    }

    if (this.operations !== null && (this.operations.type === Op.STRING || this.operations.type === Op.CHAR) && this.operations.next === null) {
      // (DEBUG print left out)
      this.fixedStringOnly = true;
      if (this.operations.type === Op.STRING) this.fixedString = this.operations.getString();
      else if (this.operations.getData() >= 0x10000) {
        // Op.CHAR
        this.fixedString = REUtil.decomposeToSurrogates(this.operations.getData());
      } else {
        this.fixedString = String.fromCharCode(this.operations.getData() & 0xffff); // new String(new char[]{(char)data})
      }
      this.fixedStringOptions = this.options;
      bmPatternNotModeled("<init>"); // new BMPattern(this.fixedString, 256, isSet(this.fixedStringOptions, IGNORE_CASE))
    } else if (!isSet(this.options, RegularExpression.PROHIBIT_FIXED_STRING_OPTIMIZATION) && !isSet(this.options, RegularExpression.XMLSCHEMA_MODE)) {
      // Token.FixedStringContainer container = new Token.FixedStringContainer();
      // this.tokentree.findFixedString(container, this.options); ...
      throw new XercesNotModeled("Token.findFixedString (fixed-string optimization, a pattern without option X or F)");
    }
  }

  /**
   * "i"
   */
  static readonly IGNORE_CASE = 1 << 1;

  /**
   * "s"
   */
  static readonly SINGLE_LINE = 1 << 2;

  /**
   * "m"
   */
  static readonly MULTIPLE_LINES = 1 << 3;

  /**
   * "x"
   */
  static readonly EXTENDED_COMMENT = 1 << 4;

  /**
   * This option redefines <span class="REGEX"><kbd>\d \D \w \W \s \S</kbd></span>.
   */
  static readonly USE_UNICODE_CATEGORY = 1 << 5; // "u"

  /**
   * An option.
   * This enables to process locale-independent word boundary for \b \B \< \>.
   */
  static readonly UNICODE_WORD_BOUNDARY = 1 << 6; // "w"

  /**
   * "H"
   */
  static readonly PROHIBIT_HEAD_CHARACTER_OPTIMIZATION = 1 << 7;
  /**
   * "F"
   */
  static readonly PROHIBIT_FIXED_STRING_OPTIMIZATION = 1 << 8;
  /**
   * "X". XML Schema mode.
   */
  static readonly XMLSCHEMA_MODE = 1 << 9;
  /**
   * ",".
   */
  static readonly SPECIAL_COMMA = 1 << 10;

  /**
   * Creates a new RegularExpression instance with options.
   * (RegularExpression(String regex, String options); the other constructors are not translated.)
   *
   * @param regex A regular expression
   * @param options A String consisted of "i" "m" "s" "u" "w" "," "X"
   * @exception ParseException <VAR>regex</VAR> is not conforming to the syntax.
   */
  constructor(regex: string | null, options: string | null) {
    this.setPattern_SS(regex, options);
  }

  /** setPattern(String newPattern, int options) */
  private setPattern_SI(newPattern: string | null, options: number): void {
    this.regex = newPattern;
    this.options = options;
    const rp: RegexParser = isSet(this.options, RegularExpression.XMLSCHEMA_MODE) ? new ParserForXMLSchema() : new RegexParser();
    this.tokentree = rp.parse(this.regex, this.options);
    this.nofparen = rp.parennumber;
    this.hasBackReferences = rp.hasBackReferences;

    this.operations = null;
    this.context = null;
  }
  /**
   * setPattern(String newPattern, String options)
   */
  setPattern_SS(newPattern: string | null, options: string | null): void {
    this.setPattern_SI(newPattern, REUtil.parseOptions(options));
  }

  // ================================================================

  private static readonly WT_IGNORE = 0;
  private static readonly WT_LETTER = 1;
  private static readonly WT_OTHER = 2;
  static wordchar: Token | null = null;

  // ================================================================

  static readonly LINE_FEED = 0x000a;
  static readonly CARRIAGE_RETURN = 0x000d;
  static readonly LINE_SEPARATOR = 0x2028;
  static readonly PARAGRAPH_SEPARATOR = 0x2029;
}

