/**
 * The small part of the W3C DOM (as Xerces 1.x implements it) that the Content Package test reads.
 *
 * Xerces details that the original's behavior depends on, kept here:
 *   - an element's attributes are held sorted by qualified name (NamedNodeMapImpl inserts at the binary
 *     search point), in UTF-16 code unit order, which is what JavaScript's < compares
 *   - attributes of a namespace-aware parse have a namespace URI (null when unprefixed); xmlns and
 *     xmlns:p declarations are in http://www.w3.org/2000/xmlns/
 *   - text and CDATA are both "TextImpl" (CDATASectionImpl extends TextImpl), which pruneTree relies on
 *   - a reference to a declared general entity is an EntityReference node holding the parsed replacement
 *     text; pruneTree keeps it and recurses into it, and the serializer writes its children inline
 *   - an attribute added from a schema or DTD default is not "specified", and the serializer skips it
 */

export const NS = {
  CP: "http://www.imsproject.org/xsd/imscp_rootv1p1p2",
  MD: "http://www.imsglobal.org/xsd/imsmd_rootv1p2p1",
  ADL: "http://www.adlnet.org/xsd/adlcp_rootv1p2",
  XML: "http://www.w3.org/XML/1998/namespace",
  XMLNS: "http://www.w3.org/2000/xmlns/",
  XSI: "http://www.w3.org/2001/XMLSchema-instance",
} as const;

export const ELEMENT_NODE = 1;
export const TEXT_NODE = 3;
export const CDATA_SECTION_NODE = 4;
export const ENTITY_REFERENCE_NODE = 5;
export const PROCESSING_INSTRUCTION_NODE = 7;
export const COMMENT_NODE = 8;

export interface Attr {
  /** qualified name, e.g. "xsi:schemaLocation" */
  name: string;
  localName: string;
  namespaceURI: string | null;
  value: string;
  /** false for an attribute the parser added from a default */
  specified: boolean;
}

export type Parent = Element | EntityRef;

export class Element {
  readonly nodeType = ELEMENT_NODE;
  parent: Parent | null = null;
  attributes: Attr[] = [];
  children: XNode[] = [];
  /** qualified name */
  name: string;
  localName: string;
  namespaceURI: string | null;

  constructor(name: string, localName: string, namespaceURI: string | null) {
    this.name = name;
    this.localName = localName;
    this.namespaceURI = namespaceURI;
  }

  /** NamedNodeMapImpl.setNamedItem: replace a same-named attribute, or insert in name order. */
  setAttribute(a: Attr): void {
    let lo = 0;
    let hi = this.attributes.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const n = this.attributes[mid]!.name;
      if (n === a.name) {
        this.attributes[mid] = a;
        return;
      }
      if (a.name < n) hi = mid - 1;
      else lo = mid + 1;
    }
    this.attributes.splice(lo, 0, a);
  }

  hasAttribute(name: string): boolean {
    return this.attributes.some((a) => a.name === name);
  }

  /** NamedNodeMap.removeNamedItem(qualified name). */
  removeAttribute(name: string): void {
    const i = this.attributes.findIndex((a) => a.name === name);
    if (i >= 0) this.attributes.splice(i, 1);
  }

  appendChild(n: XNode): void {
    n.parent = this;
    this.children.push(n);
  }

  removeChild(n: XNode): void {
    const i = this.children.indexOf(n);
    if (i >= 0) this.children.splice(i, 1);
    n.parent = null;
  }
}

/** A reference to a declared general entity; its children are the parsed replacement text. */
export class EntityRef {
  readonly nodeType = ENTITY_REFERENCE_NODE;
  parent: Parent | null = null;
  children: XNode[] = [];
  name: string;

  constructor(name: string) {
    this.name = name;
  }

  appendChild(n: XNode): void {
    n.parent = this;
    this.children.push(n);
  }
}

export class Text {
  parent: Parent | null = null;
  value: string;
  /** CDATA section (4) or ordinary text (3) */
  readonly nodeType: typeof TEXT_NODE | typeof CDATA_SECTION_NODE;
  /**
   * TextImpl.isIgnorableWhitespace(): set only on a node DOMParser.ignorableWhitespace creates (with
   * include-ignorable-whitespace on); text appended to an existing node later keeps that node's flag
   */
  ignorable = false;

  constructor(value: string, nodeType: typeof TEXT_NODE | typeof CDATA_SECTION_NODE = TEXT_NODE) {
    this.value = value;
    this.nodeType = nodeType;
  }
}

export class Comment {
  readonly nodeType = COMMENT_NODE;
  parent: Parent | null = null;
  value: string;

  constructor(value: string) {
    this.value = value;
  }
}

export class ProcessingInstruction {
  readonly nodeType = PROCESSING_INSTRUCTION_NODE;
  parent: Parent | null = null;
  target: string;
  data: string;

  constructor(target: string, data: string) {
    this.target = target;
    this.data = data;
  }
}

export type XNode = Element | EntityRef | Text | Comment | ProcessingInstruction;

export function isElement(n: XNode): n is Element {
  return n.nodeType === ELEMENT_NODE;
}

/** Node.getNamespaceURI(): only elements carry one here (text, comments, PIs and entity references answer null). */
export function namespaceOf(n: XNode): string | null {
  return isElement(n) ? n.namespaceURI : null;
}

/** Node.getNodeName() of an element's parent; the root element's parent is the document, "#document". */
export function parentNodeName(e: Element): string {
  const p = e.parent;
  if (p === null) return "#document";
  return p.nodeType === ELEMENT_NODE ? p.name : "#entity-reference";
}

/** Node.getParentNode() as an element, for the ADL layer's getMultiplicityUsed(node.getParentNode(), ...). */
export function parentElement(e: Element): Element | null {
  const p = e.parent;
  return p !== null && p.nodeType === ELEMENT_NODE ? p : null;
}
