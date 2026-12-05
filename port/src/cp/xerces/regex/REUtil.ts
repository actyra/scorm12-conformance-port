/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/regex/REUtil.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated (the coverage list): REUtil.<clinit> (CACHESIZE, regexCache), isHighSurrogate,
 * getOptionValue, parseOptions. The class has only static members; they are module-level exports here
 * (import * as REUtil).
 *
 * Left out (never run on the corpus): composeFromSurrogates, isLowSurrogate, decomposeToSurrogates,
 * stripExtendedComment (stubs that throw XercesNotModeled, because translated code calls them: a
 * supplementary character in a pattern or a target, the "x" option), substring, createOptionString,
 * main, createRegex, matches, quoteMeta, dumpString.
 */
import { XercesNotModeled } from "../java.ts";
import { ParseException } from "./ParseException.ts";
import { RegularExpression } from "./RegularExpression.ts";

export function composeFromSurrogates(_high: number, _low: number): number {
  throw new XercesNotModeled("REUtil.composeFromSurrogates (supplementary character)");
}

export function isLowSurrogate(_ch: number): boolean {
  throw new XercesNotModeled("REUtil.isLowSurrogate (supplementary character)");
}

export function isHighSurrogate(ch: number): boolean {
  return (ch & 0xfc00) === 0xd800;
}

export function decomposeToSurrogates(_ch: number): string {
  throw new XercesNotModeled("REUtil.decomposeToSurrogates (supplementary character)");
}

// ================================================================

export function getOptionValue(ch: number): number {
  let ret = 0;
  switch (ch) {
    case 0x69: // 'i'
      ret = RegularExpression.IGNORE_CASE;
      break;
    case 0x6d: // 'm'
      ret = RegularExpression.MULTIPLE_LINES;
      break;
    case 0x73: // 's'
      ret = RegularExpression.SINGLE_LINE;
      break;
    case 0x78: // 'x'
      ret = RegularExpression.EXTENDED_COMMENT;
      break;
    case 0x75: // 'u'
      ret = RegularExpression.USE_UNICODE_CATEGORY;
      break;
    case 0x77: // 'w'
      ret = RegularExpression.UNICODE_WORD_BOUNDARY;
      break;
    case 0x46: // 'F'
      ret = RegularExpression.PROHIBIT_FIXED_STRING_OPTIMIZATION;
      break;
    case 0x48: // 'H'
      ret = RegularExpression.PROHIBIT_HEAD_CHARACTER_OPTIMIZATION;
      break;
    case 0x58: // 'X'
      ret = RegularExpression.XMLSCHEMA_MODE;
      break;
    case 0x2c: // ','
      ret = RegularExpression.SPECIAL_COMMA;
      break;
    default:
  }
  return ret;
}

export function parseOptions(opts: string | null): number {
  if (opts === null) return 0;
  let options = 0;
  for (let i = 0; i < opts.length; i++) {
    const v = getOptionValue(opts.charCodeAt(i));
    if (v === 0) throw new ParseException("Unknown Option: " + opts.substring(i), -1);
    options |= v;
  }
  return options;
}

// ================================================================

export function stripExtendedComment(_regex: string): string {
  throw new XercesNotModeled("REUtil.stripExtendedComment (option x)");
}

export const CACHESIZE = 20;
export const regexCache: (RegularExpression | null)[] = new Array<RegularExpression | null>(CACHESIZE).fill(null);
