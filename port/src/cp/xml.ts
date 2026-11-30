/**
 * A namespace-aware XML 1.0 parser that builds the DOM the way Xerces 1.4's DOMParser does for the
 * Content Package test, for WELL-FORMED input.
 *
 * Scope (stage 1 of the port): it is exact for documents Xerces accepts, and it refuses (XmlError) both
 * input that is not well-formed and constructs it does not model. Xerces' well-formedness messages are
 * not reproduced here yet; a refusal carries only a short reason for the caller.
 *
 * DOM shape, as Xerces builds it:
 *   - line ends are normalized first (CR LF and lone CR become LF)
 *   - character data, character references and the five predefined entities go into one Text node until
 *     markup intervenes; CDATA sections are their own nodes
 *   - a reference to a declared internal general entity becomes an EntityRef node holding the parsed
 *     replacement text
 *   - attribute values are normalized as CDATA (no DTD types): each tab or line feed becomes a space,
 *     character references are kept literally
 *   - nothing outside the root element is kept (comments, PIs and the DOCTYPE are read and dropped)
 */
import { CDATA_SECTION_NODE, Comment, Element, EntityRef, NS, ProcessingInstruction, TEXT_NODE, Text, type Attr, type Parent } from "./dom.ts";

export class XmlError extends Error {
  /** "not-well-formed": Xerces would report a fatal error; "unsupported": a construct this parser does not model */
  readonly kind: "not-well-formed" | "unsupported";

  constructor(kind: "not-well-formed" | "unsupported", message: string) {
    super(message);
    this.kind = kind;
  }
}

export interface XmlDocument {
  root: Element;
}

const PREDEFINED: Record<string, string> = { lt: "<", gt: ">", amp: "&", apos: "'", quot: '"' };

// XML 1.0 names, approximated with Unicode classes (exact name tables are a stage 2 concern).
const NAME_START = /[\p{L}\p{Nl}_:]/u;
const NAME_CHAR = /[\p{L}\p{Nl}\p{Nd}\p{Mn}\p{Mc}\p{Lm}._:\-·]/u;

function isXmlChar(c: number): boolean {
  return c === 0x9 || c === 0xa || c === 0xd || (c >= 0x20 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd) || (c >= 0x10000 && c <= 0x10ffff);
}

function isSpace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

interface RawAttr {
  name: string;
  value: string;
}

export function parseXml(input: string): XmlDocument {
  return new Parser(input.replace(/\r\n?/g, "\n")).document();
}

class Parser {
  private pos = 0;
  private readonly entities = new Map<string, string>();
  private readonly expanding = new Set<string>();
  private readonly s: string;

  constructor(s: string) {
    this.s = s;
    for (let i = 0; i < s.length; i++) {
      const c = s.codePointAt(i)!;
      if (!isXmlChar(c)) this.fail("not-well-formed", `invalid character U+${c.toString(16).toUpperCase()}`);
      if (c > 0xffff) i++;
    }
  }

  private fail(kind: XmlError["kind"], why: string): never {
    throw new XmlError(kind, why);
  }

  private startsWith(t: string): boolean {
    return this.s.startsWith(t, this.pos);
  }

  private expect(t: string): void {
    if (!this.startsWith(t)) this.fail("not-well-formed", `expected "${t}" at ${this.pos}`);
    this.pos += t.length;
  }

  private skipSpace(): boolean {
    const p = this.pos;
    while (isSpace(this.s[this.pos])) this.pos++;
    return this.pos > p;
  }

  private name(): string {
    const p = this.pos;
    const first = this.s.codePointAt(p);
    if (first === undefined || !NAME_START.test(String.fromCodePoint(first))) this.fail("not-well-formed", `name expected at ${p}`);
    this.pos += first > 0xffff ? 2 : 1;
    for (;;) {
      const c = this.s.codePointAt(this.pos);
      if (c === undefined || !NAME_CHAR.test(String.fromCodePoint(c))) break;
      this.pos += c > 0xffff ? 2 : 1;
    }
    return this.s.slice(p, this.pos);
  }

  document(): XmlDocument {
    if (this.startsWith("<?xml") && isSpace(this.s[this.pos + 5])) this.xmlDecl();
    this.misc(true);
    if (!this.startsWith("<") || this.startsWith("</")) this.fail("not-well-formed", "root element expected");
    const root = this.element(null, new Map([["xml", NS.XML]]));
    this.misc(false);
    if (this.pos < this.s.length) this.fail("not-well-formed", "content after the root element");
    return { root };
  }

  private xmlDecl(): void {
    this.pos += 5;
    const end = this.s.indexOf("?>", this.pos);
    if (end < 0) this.fail("not-well-formed", "unterminated XML declaration");
    const body = this.s.slice(this.pos, end);
    const m = /^\s+version\s*=\s*(["'])1\.0\1(\s+encoding\s*=\s*(["'])[A-Za-z][A-Za-z0-9._-]*\3)?(\s+standalone\s*=\s*(["'])(yes|no)\5)?\s*$/.exec(body);
    if (!m) this.fail("not-well-formed", "XML declaration not understood");
    this.pos = end + 2;
  }

  /** Comments, PIs and white space outside the root; the DOCTYPE is allowed once, before it. */
  private misc(beforeRoot: boolean): void {
    let doctypeSeen = false;
    for (;;) {
      this.skipSpace();
      if (this.startsWith("<!--")) this.comment();
      else if (this.startsWith("<?")) this.pi();
      else if (beforeRoot && !doctypeSeen && this.startsWith("<!DOCTYPE")) {
        this.doctype();
        doctypeSeen = true;
      } else return;
    }
  }

  private comment(): Comment {
    this.pos += 4;
    const end = this.s.indexOf("--", this.pos);
    if (end < 0) this.fail("not-well-formed", "unterminated comment");
    if (this.s[end + 2] !== ">") this.fail("not-well-formed", '"--" inside a comment');
    const c = new Comment(this.s.slice(this.pos, end));
    this.pos = end + 3;
    return c;
  }

  private pi(): ProcessingInstruction {
    this.pos += 2;
    const target = this.name();
    if (target.toLowerCase() === "xml") this.fail("not-well-formed", "reserved PI target");
    let data = "";
    if (!this.startsWith("?>")) {
      if (!this.skipSpace()) this.fail("not-well-formed", "space expected after PI target");
      const end = this.s.indexOf("?>", this.pos);
      if (end < 0) this.fail("not-well-formed", "unterminated PI");
      data = this.s.slice(this.pos, end);
      this.pos = end;
    }
    this.pos += 2;
    return new ProcessingInstruction(target, data);
  }

  private doctype(): void {
    this.pos += 9;
    if (!this.skipSpace()) this.fail("not-well-formed", "space expected after DOCTYPE");
    this.name();
    this.skipSpace();
    if (this.startsWith("SYSTEM") || this.startsWith("PUBLIC")) this.fail("unsupported", "external DTD");
    if (this.startsWith("[")) {
      this.pos++;
      for (;;) {
        this.skipSpace();
        if (this.startsWith("]")) break;
        if (this.startsWith("<!--")) this.comment();
        else if (this.startsWith("<?")) this.pi();
        else if (this.startsWith("<!ENTITY")) this.entityDecl();
        else if (this.startsWith("%")) this.fail("unsupported", "parameter entity reference in the DTD");
        else if (this.startsWith("<!")) this.fail("unsupported", "DTD markup declaration other than ENTITY");
        else this.fail("not-well-formed", "markup declaration expected");
      }
      this.pos++;
      this.skipSpace();
    }
    this.expect(">");
  }

  private entityDecl(): void {
    this.pos += 8;
    if (!this.skipSpace()) this.fail("not-well-formed", "space expected after ENTITY");
    if (this.startsWith("%")) this.fail("unsupported", "parameter entity declaration");
    const name = this.name();
    if (!this.skipSpace()) this.fail("not-well-formed", "space expected after entity name");
    const q = this.s[this.pos];
    if (q !== '"' && q !== "'") this.fail("unsupported", "external entity");
    this.pos++;
    const end = this.s.indexOf(q, this.pos);
    if (end < 0) this.fail("not-well-formed", "unterminated entity value");
    const raw = this.s.slice(this.pos, end);
    this.pos = end + 1;
    this.skipSpace();
    this.expect(">");
    if (raw.includes("%")) this.fail("unsupported", "parameter entity reference in an entity value");
    // character references are replaced when the entity is declared; general entity references stay
    const value = raw.replace(/&#(x[0-9a-fA-F]+|[0-9]+);/g, (_, n: string) => this.charRef(n));
    if (!this.entities.has(name)) this.entities.set(name, value); // the first declaration binds
  }

  private charRef(n: string): string {
    const c = n[0] === "x" ? parseInt(n.slice(1), 16) : parseInt(n, 10);
    if (!isXmlChar(c)) this.fail("not-well-formed", "character reference to an invalid character");
    return String.fromCodePoint(c);
  }

  /** Reads one element (the parser is at "<"); scope maps prefixes to namespace names. */
  private element(parent: Parent | null, scope: Map<string, string>): Element {
    this.pos++;
    const qname = this.name();
    const raw: RawAttr[] = [];
    for (;;) {
      const sp = this.skipSpace();
      if (this.startsWith("/>") || this.startsWith(">")) break;
      if (!sp) this.fail("not-well-formed", "space expected between attributes");
      const name = this.name();
      this.skipSpace();
      this.expect("=");
      this.skipSpace();
      if (raw.some((a) => a.name === name)) this.fail("not-well-formed", `duplicate attribute ${name}`);
      raw.push({ name, value: this.attValue() });
    }
    // namespace declarations first, then names
    let inner = scope;
    for (const a of raw) {
      if (a.name === "xmlns" || a.name.startsWith("xmlns:")) {
        if (inner === scope) inner = new Map(scope);
        const prefix = a.name === "xmlns" ? "" : a.name.slice(6);
        if (prefix !== "" && a.value === "") this.fail("not-well-formed", "empty namespace name for a prefix");
        inner.set(prefix, a.value);
      }
    }
    const resolve = (q: string, isAttr: boolean): [string, string | null] => {
      const i = q.indexOf(":");
      if (i < 0) return [q, isAttr ? null : inner.get("") || null];
      const prefix = q.slice(0, i);
      const local = q.slice(i + 1);
      if (local === "" || local.includes(":")) this.fail("not-well-formed", `bad qualified name ${q}`);
      const uri = inner.get(prefix);
      if (uri === undefined) this.fail("not-well-formed", `unbound prefix ${prefix}`);
      return [local, uri];
    };
    const [local, uri] = resolve(qname, false);
    const el = new Element(qname, local, uri);
    for (const a of raw) {
      let attr: Attr;
      if (a.name === "xmlns") attr = { name: a.name, localName: "xmlns", namespaceURI: NS.XMLNS, value: a.value, specified: true };
      else if (a.name.startsWith("xmlns:")) attr = { name: a.name, localName: a.name.slice(6), namespaceURI: NS.XMLNS, value: a.value, specified: true };
      else {
        const [al, au] = resolve(a.name, true);
        attr = { name: a.name, localName: al, namespaceURI: au, value: a.value, specified: true };
      }
      el.setAttribute(attr);
    }
    // two attributes with the same expanded name
    const seen = new Set<string>();
    for (const a of el.attributes) {
      if (a.namespaceURI === null) continue;
      const k = a.namespaceURI + "\u0000" + a.localName;
      if (seen.has(k)) this.fail("not-well-formed", `duplicate attribute ${a.localName}`);
      seen.add(k);
    }
    if (parent !== null) parent.appendChild(el);
    if (this.startsWith("/>")) {
      this.pos += 2;
      return el;
    }
    this.pos++;
    this.content(el, inner, false);
    this.expect("</");
    const close = this.name();
    if (close !== qname) this.fail("not-well-formed", `end tag </${close}> does not match <${qname}>`);
    this.skipSpace();
    this.expect(">");
    return el;
  }

  /** An attribute value, normalized as CDATA. */
  private attValue(): string {
    const q = this.s[this.pos];
    if (q !== '"' && q !== "'") this.fail("not-well-formed", "quoted attribute value expected");
    this.pos++;
    const end = this.s.indexOf(q, this.pos);
    if (end < 0) this.fail("not-well-formed", "unterminated attribute value");
    const raw = this.s.slice(this.pos, end);
    this.pos = end + 1;
    return this.normalizeAttr(raw);
  }

  private normalizeAttr(raw: string): string {
    let out = "";
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i]!;
      if (ch === "<") this.fail("not-well-formed", '"<" in an attribute value');
      if (ch === "&") {
        const semi = raw.indexOf(";", i);
        if (semi < 0) this.fail("not-well-formed", "unterminated reference in an attribute value");
        const ref = raw.slice(i + 1, semi);
        i = semi;
        if (ref.startsWith("#")) {
          if (!/^#(x[0-9a-fA-F]+|[0-9]+)$/.test(ref)) this.fail("not-well-formed", "bad character reference");
          out += this.charRef(ref.slice(1));
        } else if (ref in PREDEFINED) out += PREDEFINED[ref];
        else out += this.expandInAttr(ref);
      } else out += ch === "\t" || ch === "\n" || ch === "\r" ? " " : ch;
    }
    return out;
  }

  private expandInAttr(name: string): string {
    const v = this.entities.get(name);
    if (v === undefined) this.fail("not-well-formed", `undeclared entity ${name}`);
    if (this.expanding.has(name)) this.fail("not-well-formed", `recursive entity ${name}`);
    this.expanding.add(name);
    try {
      return this.normalizeAttr(v);
    } finally {
      this.expanding.delete(name);
    }
  }

  /** Content of an element (or of an entity's replacement text, when inEntity) up to "</" or the end. */
  private content(parent: Parent, scope: Map<string, string>, inEntity: boolean): void {
    const text = (t: string): void => {
      const last = parent.children[parent.children.length - 1];
      if (last instanceof Text && last.nodeType === TEXT_NODE) last.value += t;
      else parent.appendChild(new Text(t));
    };
    for (;;) {
      if (this.pos >= this.s.length) {
        if (inEntity) return;
        this.fail("not-well-formed", "document ends inside an element");
      }
      if (this.startsWith("</")) {
        if (inEntity) this.fail("not-well-formed", "end tag inside an entity's replacement text");
        return;
      }
      if (this.startsWith("<!--")) parent.appendChild(this.comment());
      else if (this.startsWith("<![CDATA[")) {
        this.pos += 9;
        const end = this.s.indexOf("]]>", this.pos);
        if (end < 0) this.fail("not-well-formed", "unterminated CDATA section");
        parent.appendChild(new Text(this.s.slice(this.pos, end), CDATA_SECTION_NODE));
        this.pos = end + 3;
      } else if (this.startsWith("<?")) parent.appendChild(this.pi());
      else if (this.startsWith("<!")) this.fail("not-well-formed", "markup declaration in content");
      else if (this.startsWith("<")) this.element(parent, scope);
      else if (this.startsWith("&")) {
        const semi = this.s.indexOf(";", this.pos);
        if (semi < 0) this.fail("not-well-formed", "unterminated reference");
        const ref = this.s.slice(this.pos + 1, semi);
        if (ref.startsWith("#")) {
          if (!/^#(x[0-9a-fA-F]+|[0-9]+)$/.test(ref)) this.fail("not-well-formed", "bad character reference");
          text(this.charRef(ref.slice(1)));
        } else {
          if (!/^[\p{L}_:][\p{L}\p{Nd}._:\-]*$/u.test(ref)) this.fail("not-well-formed", "bad entity reference");
          if (ref in PREDEFINED) text(PREDEFINED[ref]!);
          else this.entityRef(ref, parent, scope);
        }
        this.pos = semi + 1;
      } else {
        let end = this.pos;
        while (end < this.s.length && this.s[end] !== "<" && this.s[end] !== "&") end++;
        const chunk = this.s.slice(this.pos, end);
        if (chunk.includes("]]>")) this.fail("not-well-formed", '"]]>" in content');
        text(chunk);
        this.pos = end;
      }
    }
  }

  private entityRef(name: string, parent: Parent, scope: Map<string, string>): void {
    const v = this.entities.get(name);
    if (v === undefined) this.fail("not-well-formed", `undeclared entity ${name}`);
    if (this.expanding.has(name)) this.fail("not-well-formed", `recursive entity ${name}`);
    const ref = new EntityRef(name);
    parent.appendChild(ref);
    // parse the replacement text in place, with its own position
    const sub = new Parser(v);
    for (const [k, val] of this.entities) sub.entities.set(k, val);
    for (const k of this.expanding) sub.expanding.add(k);
    sub.expanding.add(name);
    sub.content(ref, scope, true);
  }
}
