/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/framework/XMLContentSpec.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The content spec "struct", its inner interface Provider, the default constructor, clear(), and the
 * static toString(Provider, StringPool, int) with its helper appendContentSpec, which build the
 * "(a,b,c)" text of the "The content of element type ... must match ..." messages.
 * Left out (never run on the corpus): the other three constructors, the three setValues overloads,
 * hashCode and equals.
 *
 * Naming: the static toString(Provider, StringPool, int) overloads the toString() every Java class
 * inherits from Object, so under the overload rule it is toString_OOI.
 * StringBuffer.append(String) of a null String appends "null", and so does "..." + null; sb() below
 * does the same for StringPool.toString's null.
 */
import type { StringPool } from "./StringPool.ts";

/** XMLContentSpec.Provider */
export interface Provider {
  /** Fills in contentSpec for contentSpecIndex; false when there is no such node. */
  getContentSpec(contentSpecIndex: number, contentSpec: XMLContentSpec): boolean;
}

/** A Java String in a StringBuffer.append or a string concatenation: null is "null". */
function sb(s: string | null): string {
  return s === null ? "null" : s;
}

export class XMLContentSpec {
  static readonly CONTENTSPECNODE_LEAF = 0;
  static readonly CONTENTSPECNODE_ZERO_OR_ONE = 1;
  static readonly CONTENTSPECNODE_ZERO_OR_MORE = 2;
  static readonly CONTENTSPECNODE_ONE_OR_MORE = 3;
  static readonly CONTENTSPECNODE_CHOICE = 4;
  static readonly CONTENTSPECNODE_SEQ = 5;
  static readonly CONTENTSPECNODE_ANY = 6;
  static readonly CONTENTSPECNODE_ANY_OTHER = 7;
  static readonly CONTENTSPECNODE_ANY_NS = 8;
  static readonly CONTENTSPECNODE_ALL = 9;
  static readonly CONTENTSPECNODE_ANY_LAX = 22;
  static readonly CONTENTSPECNODE_ANY_OTHER_LAX = 23;
  static readonly CONTENTSPECNODE_ANY_NS_LAX = 24;
  static readonly CONTENTSPECNODE_ANY_SKIP = 38;
  static readonly CONTENTSPECNODE_ANY_OTHER_SKIP = 39;
  static readonly CONTENTSPECNODE_ANY_NS_SKIP = 40;

  type = -1;
  value = -1;
  otherValue = -1;

  /** XMLContentSpec() */
  constructor() {
    this.clear();
  }

  clear(): void {
    this.type = -1;
    this.value = -1;
    this.otherValue = -1;
  }

  /** static toString(XMLContentSpec.Provider, StringPool, int) */
  static toString_OOI(provider: Provider, stringPool: StringPool, contentSpecIndex: number): string | null {
    // lookup content spec node
    const contentSpec = new XMLContentSpec();

    if (provider.getContentSpec(contentSpecIndex, contentSpec)) {
      // build string
      const str: StringBuf = { s: "" };
      const parentContentSpecType = contentSpec.type & 0x0f;
      let nextContentSpec: number;
      switch (parentContentSpecType) {
        case XMLContentSpec.CONTENTSPECNODE_LEAF: {
          str.s += "(";
          if (contentSpec.value === -1 && contentSpec.otherValue === -1) {
            str.s += "#PCDATA";
          } else {
            str.s += sb(stringPool.toString(contentSpec.value));
          }
          str.s += ")";
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE: {
          provider.getContentSpec(contentSpec.value, contentSpec);
          nextContentSpec = contentSpec.type;

          if (nextContentSpec === XMLContentSpec.CONTENTSPECNODE_LEAF) {
            str.s += "(";
            str.s += sb(stringPool.toString(contentSpec.value));
            str.s += ")";
          } else if (
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
          ) {
            str.s += "(";
            XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
            str.s += ")";
          } else {
            XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
          }
          str.s += "?";
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE: {
          provider.getContentSpec(contentSpec.value, contentSpec);
          nextContentSpec = contentSpec.type;

          if (nextContentSpec === XMLContentSpec.CONTENTSPECNODE_LEAF) {
            str.s += "(";
            if (contentSpec.value === -1 && contentSpec.otherValue === -1) {
              str.s += "#PCDATA";
            } else if (contentSpec.otherValue !== -1) {
              str.s += "##any:uri=" + sb(stringPool.toString(contentSpec.otherValue));
            } else if (contentSpec.value === -1) {
              str.s += "##any";
            } else {
              XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
            }
            str.s += ")";
          } else if (
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
          ) {
            str.s += "(";
            XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
            str.s += ")";
          } else {
            XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
          }
          str.s += "*";
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE: {
          provider.getContentSpec(contentSpec.value, contentSpec);
          nextContentSpec = contentSpec.type;

          if (nextContentSpec === XMLContentSpec.CONTENTSPECNODE_LEAF) {
            str.s += "(";
            if (contentSpec.value === -1 && contentSpec.otherValue === -1) {
              str.s += "#PCDATA";
            } else if (contentSpec.otherValue !== -1) {
              str.s += "##any:uri=" + sb(stringPool.toString(contentSpec.otherValue));
            } else if (contentSpec.value === -1) {
              str.s += "##any";
            } else {
              str.s += sb(stringPool.toString(contentSpec.value));
            }
            str.s += ")";
          } else if (
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
            nextContentSpec === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
          ) {
            str.s += "(";
            XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
            str.s += ")";
          } else {
            XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
          }
          str.s += "+";
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ALL:
        case XMLContentSpec.CONTENTSPECNODE_CHOICE:
        case XMLContentSpec.CONTENTSPECNODE_SEQ: {
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, parentContentSpecType);
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ANY: {
          str.s += "##any";
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ANY_OTHER: {
          str.s += "##other:uri=";
          str.s += sb(stringPool.toString(contentSpec.otherValue));
          break;
        }
        case XMLContentSpec.CONTENTSPECNODE_ANY_NS: {
          str.s += "namespace:uri=";
          str.s += sb(stringPool.toString(contentSpec.otherValue));
          break;
        }
        default: {
          str.s += "???";
        }
      } // switch type

      // return string
      return str.s;
    }

    // not found
    return null;
  }

  /**
   * Appends more information to the current string buffer. Does not preserve the contents of the
   * content spec node.
   */
  private static appendContentSpec(
    provider: Provider,
    stringPool: StringPool,
    contentSpec: XMLContentSpec,
    str: StringBuf,
    parens: boolean,
    parentContentSpecType: number,
  ): void {
    const thisContentSpec = contentSpec.type & 0x0f;
    switch (thisContentSpec) {
      case XMLContentSpec.CONTENTSPECNODE_LEAF: {
        if (contentSpec.value === -1 && contentSpec.otherValue === -1) {
          str.s += "#PCDATA";
        } else if (contentSpec.value === -1 && contentSpec.otherValue !== -1) {
          str.s += "##any:uri=" + sb(stringPool.toString(contentSpec.otherValue));
        } else if (contentSpec.value === -1) {
          str.s += "##any";
        } else {
          str.s += sb(stringPool.toString(contentSpec.value));
        }
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE: {
        if (
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
        ) {
          provider.getContentSpec(contentSpec.value, contentSpec);
          str.s += "(";
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
          str.s += ")";
        } else {
          provider.getContentSpec(contentSpec.value, contentSpec);
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
        }
        str.s += "?";
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE: {
        if (
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
        ) {
          provider.getContentSpec(contentSpec.value, contentSpec);
          str.s += "(";
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
          str.s += ")";
        } else {
          provider.getContentSpec(contentSpec.value, contentSpec);
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
        }
        str.s += "*";
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE: {
        if (
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
          parentContentSpecType === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
        ) {
          str.s += "(";
          provider.getContentSpec(contentSpec.value, contentSpec);
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
          str.s += ")";
        } else {
          provider.getContentSpec(contentSpec.value, contentSpec);
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
        }
        str.s += "+";
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_CHOICE:
      case XMLContentSpec.CONTENTSPECNODE_SEQ:
      case XMLContentSpec.CONTENTSPECNODE_ALL: {
        const type = contentSpec.type;
        if (parens) {
          if (type === XMLContentSpec.CONTENTSPECNODE_ALL) str.s += "all(";
          else str.s += "(";
        }
        const otherValue = contentSpec.otherValue;
        provider.getContentSpec(contentSpec.value, contentSpec);
        XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, contentSpec.type !== type, thisContentSpec);
        if (otherValue !== -2) {
          if (type === XMLContentSpec.CONTENTSPECNODE_CHOICE) {
            str.s += "|";
          } else {
            str.s += ",";
          }
          provider.getContentSpec(otherValue, contentSpec);
          XMLContentSpec.appendContentSpec(provider, stringPool, contentSpec, str, true, thisContentSpec);
        }
        if (parens) {
          str.s += ")";
        }
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_ANY: {
        str.s += "##any";
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_ANY_OTHER: {
        str.s += "##other:uri=";
        str.s += sb(stringPool.toString(contentSpec.otherValue));
        break;
      }
      case XMLContentSpec.CONTENTSPECNODE_ANY_NS: {
        str.s += "namespace:uri=";
        str.s += sb(stringPool.toString(contentSpec.otherValue));
        break;
      }
      default: {
        str.s += "???";
        break;
      }
    } // switch type
  }
}

/** The java.lang.StringBuffer the two methods share. */
interface StringBuf {
  s: string;
}
