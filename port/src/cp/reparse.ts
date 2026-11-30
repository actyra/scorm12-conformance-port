/**
 * ADLDOMParser.parseDocumentNode: the pruned DOM's document element is written out with Xerces 1.4's
 * XMLSerializer (no indenting, no DTD) and parsed again with schema validation. The ADL checks read the
 * DOM of that second parse, so they see the text as the serializer rewrote it.
 *
 * The serializer (org.apache.xml.serialize.BaseMarkupSerializer / XMLSerializer), as it behaves here:
 *   - only attributes the first parse marked "specified" are written; values go through printEscaped,
 *     which leaves tab, LF and CR raw, so the second parse turns each into a space
 *   - in text outside xml:space="preserve", every space, tab, LF, CR and form feed is written as a
 *     single space (printText(..., false, ...) -> Printer.printSpace)
 *   - inside xml:space="preserve" text is written raw (LF and CR as they are)
 *   - CDATA sections are written as CDATA; consecutive sections run together into one (endCDATA only
 *     clears doCData, and content() closes the section only when the next node is not CDATA)
 *   - entity references are replaced by their children, written inline
 *   - comments and processing instructions are written as they are
 * Text on either side of something pruneTree removed therefore comes back as one text node.
 *
 * Validation itself is not done here (see the validator stage); this module only rebuilds the DOM the
 * second parse produces for a document that validates, schema attribute defaults included.
 */
import { CDATA_SECTION_NODE, COMMENT_NODE, ELEMENT_NODE, ENTITY_REFERENCE_NODE, NS, PROCESSING_INSTRUCTION_NODE, TEXT_NODE, type Element, type XNode } from "./dom.ts";
import { parseXml } from "./xml.ts";

const ENTITY_REF: Record<number, string> = { 60: "lt", 62: "gt", 34: "quot", 39: "apos", 38: "amp" };

/** BaseMarkupSerializer.printEscaped(int) with UTF-8 output (every character printable except U+00F7). */
function escapedChar(c: number): string {
  const ref = ENTITY_REF[c];
  if (ref !== undefined) return `&${ref};`;
  if ((c >= 32 && c !== 247) || c === 10 || c === 13 || c === 9) return String.fromCodePoint(c);
  return `&#x${c.toString(16)};`;
}

function printEscaped(s: string): string {
  let out = "";
  for (const ch of s) out += escapedChar(ch.codePointAt(0)!);
  return out;
}

/** printText(text, preserveSpace, unescaped=false). */
function printText(s: string, preserve: boolean): string {
  let out = "";
  for (const ch of s) {
    if (preserve) out += ch === "\n" || ch === "\r" ? ch : escapedChar(ch.codePointAt(0)!);
    else if (ch === " " || ch === "\f" || ch === "\t" || ch === "\n" || ch === "\r") out += " ";
    else out += escapedChar(ch.codePointAt(0)!);
  }
  return out;
}

class Writer {
  out = "";
  private inCData = false;
  private doCData = false;

  /** BaseMarkupSerializer.content(): close a CDATA section unless another one is starting. */
  private content(): void {
    if (this.inCData && !this.doCData) {
      this.out += "]]>";
      this.inCData = false;
    }
  }

  element(e: Element, inheritedPreserve: boolean): void {
    if (this.inCData) {
      this.out += "]]>";
      this.inCData = false;
    }
    let preserve = inheritedPreserve;
    this.out += "<" + e.name;
    for (const a of e.attributes) {
      if (a.specified) this.out += " " + a.name + '="' + printEscaped(a.value) + '"';
      if (a.name === "xml:space") preserve = a.value === "preserve";
    }
    if (e.children.length === 0) {
      this.out += "/>";
      return;
    }
    this.out += ">";
    const saved = [this.inCData, this.doCData] as const;
    this.inCData = false;
    this.doCData = false;
    for (const c of e.children) this.node(c, preserve);
    if (this.inCData) this.out += "]]>";
    [this.inCData, this.doCData] = saved;
    this.out += "</" + e.name + ">";
  }

  node(n: XNode, preserve: boolean): void {
    switch (n.nodeType) {
      case ELEMENT_NODE:
        this.element(n, preserve);
        break;
      case TEXT_NODE:
        this.content();
        this.out += printText(n.value, preserve);
        break;
      case CDATA_SECTION_NODE: {
        this.doCData = true;
        this.content();
        let s = n.value;
        let chunk = "";
        if (!this.inCData) {
          chunk += "<![CDATA[";
          this.inCData = true;
        }
        let i = s.indexOf("]]>");
        while (i >= 0) {
          chunk += s.slice(0, i + 2) + "]]><![CDATA[";
          s = s.slice(i + 2);
          i = s.indexOf("]]>");
        }
        this.out += chunk + s;
        this.doCData = false;
        break;
      }
      case ENTITY_REFERENCE_NODE:
        this.doCData = false;
        this.content();
        for (const c of n.children) this.node(c, preserve);
        break;
      case COMMENT_NODE:
        this.content();
        this.out += "<!--" + n.value + "-->";
        break;
      case PROCESSING_INSTRUCTION_NODE:
        this.content();
        this.out += "<?" + n.target + (n.data === "" ? "" : " " + n.data) + "?>";
        break;
    }
  }
}

/** The serialized text of the document element, as XMLSerializer.serialize(Element) writes it (no declaration). */
export function serializeElement(root: Element): string {
  const w = new Writer();
  w.element(root, false);
  return w.out;
}

/** Attribute defaults the four controlling XSDs declare (the only two): added, unspecified, where absent. */
const DEFAULTS: { ns: string; local: string; attr: string; value: string }[] = [
  { ns: NS.CP, local: "organization", attr: "structure", value: "hierarchical" },
  { ns: NS.MD, local: "location", attr: "type", value: "URI" },
];

function applyDefaults(e: Element): void {
  for (const d of DEFAULTS) {
    if (e.namespaceURI === d.ns && e.localName === d.local && !e.attributes.some((a) => a.namespaceURI === null && a.localName === d.attr)) {
      e.setAttribute({ name: d.attr, localName: d.attr, namespaceURI: null, value: d.value, specified: false });
    }
  }
  for (const c of e.children) if (c.nodeType === ELEMENT_NODE) applyDefaults(c);
}

/** The document element of the second parse, for a document the validator accepted. */
export function reparse(root: Element): Element {
  const second = parseXml(serializeElement(root)).root;
  applyDefaults(second);
  return second;
}
