/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/dom/ParentNode.java, ChildNode.java,
 * NodeImpl.java, ElementImpl.java, ElementNSImpl.java, AttrImpl.java, AttrNSImpl.java and
 * NamedNodeMapImpl.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The org.w3c.dom calls that TraverseSchema, GeneralAttrCheck and XUtil make, answered the way the
 * Xerces DOM implementation answers them, over the node classes of src/cp/dom.ts (which the stage-2
 * DOMParser builds). Each helper names the Impl method it mirrors. Schema documents are parsed with
 * namespaces on, so every element is an ElementNSImpl and every attribute an AttrNSImpl.
 *
 * Left out: the rest of the DOM. One difference in representation: dom.ts keeps a document's root
 * element with parent null and holds the document's children in DocumentNode, so getNextSibling and
 * getParentNode of a root element answer null where Xerces would answer the root's sibling or the
 * DocumentImpl. No translated code asks either question of a schema root.
 */
import { ELEMENT_NODE } from "../../dom.ts";
import type { Attr, Element, EntityRef, Parent, XNode } from "../../dom.ts";
import { npe, throwJava } from "../java.ts";

/** A node that can have children: what ParentNode covers (ElementImpl, EntityReferenceImpl). */
export type DomParent = Element | EntityRef;

/** ParentNode.getFirstChild(): firstChild, null when there are no children. */
export function getFirstChild(node: DomParent): XNode | null {
  return node.children.length > 0 ? node.children[0]! : null;
}

/**
 * ChildNode.getNextSibling(): `isLastChild() ? null : nextSibling`, i.e. the next entry in the parent's
 * child list. A node with no parent (a root element here, see the header) answers null.
 */
export function getNextSibling(node: XNode): XNode | null {
  const parent = node.parent;
  if (parent === null) return null;
  const i = parent.children.indexOf(node);
  if (i < 0) npe("DomUtil.getNextSibling: node not among its parent's children");
  return i + 1 < parent.children.length ? parent.children[i + 1]! : null;
}

/** NodeImpl.getNodeType() of each Impl class: ELEMENT_NODE 1, TEXT_NODE 3, ... */
export function getNodeType(node: XNode): number {
  return node.nodeType;
}

/** ChildNode.getParentNode(): the owner node when owned. A root element answers null here (header). */
export function getParentNode(node: XNode): Parent | null {
  return node.parent;
}

/** NodeImpl.isElement-style cast `(Element)node`: a ClassCastException for any other node. */
export function castElement(node: XNode | null): Element | null {
  if (node === null) return null;
  if (node.nodeType !== ELEMENT_NODE) throwJava("ClassCastException", "org.apache.xerces.dom.NodeImpl cannot be cast to org.w3c.dom.Element");
  return node as Element;
}

/** ElementNSImpl.getLocalName(): the local part of the qualified name. */
export function getLocalName(e: Element): string {
  return e.localName;
}

/** ElementNSImpl.getNamespaceURI(): null when the element is in no namespace. */
export function getNamespaceURI(e: Element): string | null {
  return e.namespaceURI;
}

/** ElementImpl.getNodeName() / getTagName(): the qualified name. */
export function getNodeName(e: Element): string {
  return e.name;
}

/**
 * NamedNodeMapImpl.getNamedItem(name): the attribute whose nodeName (qualified name) equals name.
 * ElementImpl.getAttributeNode(name) returns it (or null).
 */
export function getAttributeNode(e: Element, name: string): Attr | null {
  for (const a of e.attributes) {
    if (a.name === name) return a;
  }
  return null;
}

/** ElementImpl.getAttribute(name): the attribute's value, or "" when there is no such attribute. */
export function getAttribute(e: Element, name: string): string {
  const attr = getAttributeNode(e, name);
  return attr === null ? "" : attr.value;
}

/**
 * NamedNodeMapImpl.item(index) over ElementImpl.getAttributes():
 * `(nodes != null && index < nodes.size()) ? nodes.elementAt(index) : null`.
 * The map is sorted by qualified name (NamedNodeMapImpl.findNamePoint), as dom.ts keeps it.
 */
export function getAttributesItem(e: Element, index: number): Attr | null {
  if (index < 0) throwJava("ArrayIndexOutOfBoundsException", String(index));
  return index < e.attributes.length ? e.attributes[index]! : null;
}

/** NamedNodeMapImpl.getLength() over ElementImpl.getAttributes(). */
export function getAttributesLength(e: Element): number {
  return e.attributes.length;
}

/** AttrImpl.getName(): the qualified name. */
export function attrGetName(a: Attr): string {
  return a.name;
}

/** AttrImpl.getValue(): the attribute's text. */
export function attrGetValue(a: Attr): string {
  return a.value;
}

/** AttrNSImpl.getNamespaceURI(): null for an unprefixed attribute. */
export function attrGetNamespaceURI(a: Attr): string | null {
  return a.namespaceURI;
}

/** AttrNSImpl.getLocalName(). */
export function attrGetLocalName(a: Attr): string {
  return a.localName;
}
