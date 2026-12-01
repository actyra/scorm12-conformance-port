/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/XUtil.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: getFirstChildElement(Node), getNextSiblingElement(Node), getFirstChildElementNS(Node,
 * String[][]). All three names are overloaded in XUtil, hence the suffixes. Left out (never run): the
 * other 18 methods (copyInto, the last-child, by-name and attribute variants).
 * The DOM calls go through DomUtil.ts.
 */
import type { Element, XNode } from "../../dom.ts";
import { ELEMENT_NODE } from "../../dom.ts";
import { getFirstChild, getLocalName, getNamespaceURI, getNextSibling, getNodeType, type DomParent } from "./DomUtil.ts";

/** Finds and returns the first child element node. */
export function getFirstChildElement_O(parent: DomParent): Element | null {
  // search for node
  let child = getFirstChild(parent);
  while (child !== null) {
    if (getNodeType(child) === ELEMENT_NODE) {
      return child as Element;
    }
    child = getNextSibling(child);
  }

  // not found
  return null;
}

/** Finds and returns the next sibling element node. */
export function getNextSiblingElement_O(node: XNode): Element | null {
  // search for node
  let sibling = getNextSibling(node);
  while (sibling !== null) {
    if (getNodeType(sibling) === ELEMENT_NODE) {
      return sibling as Element;
    }
    sibling = getNextSibling(sibling);
  }

  // not found
  return null;
}

/** Finds and returns the first child node with the given qualified name. */
export function getFirstChildElementNS_OO(parent: DomParent, elemNames: readonly (readonly string[])[]): Element | null {
  // search for node
  let child = getFirstChild(parent);
  while (child !== null) {
    if (getNodeType(child) === ELEMENT_NODE) {
      for (let i = 0; i < elemNames.length; i++) {
        // Node.getNamespaceURI()/getLocalName() of an element node
        const uri = getNamespaceURI(child as Element);
        if (uri !== null && uri === elemNames[i]![0] && getLocalName(child as Element) === elemNames[i]![1]) {
          return child as Element;
        }
      }
    }
    child = getNextSibling(child);
  }

  // not found
  return null;
}
