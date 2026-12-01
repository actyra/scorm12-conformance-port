/**
 * org.adl.testsuite.metadata.MetaDataDOMParser and MetaDataTester, ported exactly.
 *
 * The parser (MetaDataDOMParser.createParser): validation off, defer-node-expansion off,
 * continue-after-fatal-error on, and include-ignorable-whitespace left at the DOMParser default, on
 * (unlike ADLDOMParser, which turns it off). Probed in the jar 2026-12-01 (DOMParser.getFeature after
 * createParser and after validate()'s setFeature). Both parses run on one translated Xerces session
 * (xerces/index.ts AdlParser with setup "metadata").
 *
 * Quirks kept:
 *   - the error handlers record "Parser <kind> on line N:  <message>" (two spaces) while the message
 *     Vector holds fewer than 50 entries, counting whatever else is in it (searchFile's message, the
 *     first parse's); at exactly 50 they add one INFO "Message limit reached..." and then nothing more
 *   - the *NotCaught flags are never reset, and any warning makes validate() false
 *   - preProcess keeps the document only when the parse added no message, then always prunes it; a
 *     parse that threw adds its own message and then "There was a problem parsing the XML with
 *     validation off" as well
 *   - pruneTree removes an extension attribute with node.removeChild(attr); an Attr is never a child,
 *     so Xerces' ParentNode.internalRemoveChild throws DOMException NOT_FOUND_ERR ("DOM008 Not found"),
 *     which nothing here catches (only NullPointerException), so it reaches the driver
 *   - pruneTree removes an extension child element with `continue` and no index step back, so the
 *     next sibling is not examined at that level (it is still pruned inside, by the recursion)
 *   - whitespace-only text and CDATA (String.trim, so up to U+0020), ignorable whitespace and comments
 *     are removed; processing instructions stay; entity references are kept and pruned inside
 *   - the namespaces that count as not extensions are null, the IMS MD namespace, xml, xmlns and xsi;
 *     the IMS CP and ADL CP namespaces count as extensions here
 *   - validate() serializes the pruned document exactly as ADLDOMParser does (reparse.ts) and returns
 *     true when no handler fired in either parse, even if the second parse threw
 *   - searchFile treats a name starting "http:" or "https:" (longer than 6 characters) as a URL and
 *     never checks it; setupFileSource opens it with URL.openStream. With no network (the oracle sends
 *     http and https to a dead proxy) the open fails, the catch prints, and the parse gets an empty
 *     InputSource, which is the port's "no file" parse
 */
import { eqIgnoreCase } from "../datamodel/errors.ts";
import { CDATA_SECTION_NODE, COMMENT_NODE, ELEMENT_NODE, ENTITY_REFERENCE_NODE, NS, TEXT_NODE, type Element, type Parent, type Text, type XNode } from "../cp/dom.ts";
import { decodeCp1252 } from "../cp/cp1252.ts";
import { MessageType, type Message } from "../cp/messages.ts";
import { serializerOutput } from "../cp/reparse.ts";
import { AdlParser, type XercesError, type XercesResult } from "../cp/xerces/index.ts";
import { javaTrim, throwJava } from "../java/runtime.ts";
import { LomRules } from "./rules/LomRules.ts";

/** What MetaDataDOMParser asks of the file system. */
export interface MdHost {
  /** new java.io.File(path).isFile() */
  isFile(path: string): boolean;
  /** the bytes FileReader reads (decoded as Cp1252, the original's default encoding) */
  readFile(path: string): Uint8Array;
}

const PARSER_MESSAGE_CEILING = 50;
const NOT_EXTENSION = new Set<string>([NS.MD, NS.XML, NS.XMLNS, NS.XSI]);

function isUrlName(s: string): boolean {
  return s.length > 6 && (s.substring(0, 5) === "http:" || s.substring(0, 6) === "https:");
}

/** Node.getNamespaceURI() as pruneTree reads it: elements and attributes carry one, other nodes null. */
function namespaceOfNode(n: XNode): string | null {
  return n.nodeType === ELEMENT_NODE ? (n as Element).namespaceURI : null;
}

export class MetaDataDOMParser {
  protected messages: Message[] = [];
  protected fileName = "";
  /** getDocument(): null, or the document's element (itself possibly null) */
  protected document: { root: Element | null } | null = null;
  private warningNotCaught = true;
  private errorNotCaught = true;
  private fatalErrorNotCaught = true;
  private wellFormed: boolean;
  private extensionsUsed = false;
  private readonly session = new AdlParser("metadata");
  private readonly host: MdHost;

  /**
   * fileArg a path: MetaDataDOMParser(String, String), which searches for the file and parses it.
   * fileArg null: MetaDataDOMParser(Node, String), the Content Package test's inline meta-data. Nothing
   * is parsed: wellFormed is true, there is no document, and the rules run on the node itself.
   */
  constructor(fileArg: string | null, host: MdHost) {
    this.host = host;
    if (fileArg === null) {
      this.wellFormed = true;
      return;
    }
    this.fileName = this.searchFile(fileArg, "xml");
    this.wellFormed = this.preProcess();
  }

  getXMLFileName(): string {
    return this.fileName;
  }

  preProcess(): boolean {
    let bl = true;
    // createParser cannot fail here (no feature it sets is refused)
    const n = this.messages.length;
    let threw: XercesResult["threw"] = null;
    // fileName is never null: searchFile returns "" when it found nothing
    const result = this.session.parseFile(this.setupFileSource(this.fileName));
    this.recordParserMessages(result.errors);
    threw = result.threw;
    if (threw === null && this.messages.length === n) {
      this.document = result.hasDocument ? { root: result.root } : null;
    }
    if (threw === "SAXException") {
      this.setMessage(MessageType.FAILED, "MetaDataDOMParser::preProcess()", "Parser threw a SAXException.");
      bl = false;
    } else if (threw === "IOException") {
      this.setMessage(MessageType.FAILED, "MetaDataDOMParser::preProcess()", "Parser threw a IOException.");
      bl = false;
    }
    if (bl && this.document !== null) {
      // pruneTree's only catch is NullPointerException, which it cannot raise on an element
      this.pruneTree(this.document.root);
    } else {
      this.setMessage(MessageType.FAILED, "MetaDataDOMParser::preProcess()", "There was a problem parsing the XML with validation off");
      bl = false;
    }
    return bl;
  }

  validate(): boolean {
    let bl = false;
    // XMLSerializer.serialize(getDocumentElement()) on a document with no element: the serializer
    // dereferences it (BaseMarkupSerializer.serialize(Element) -> serializeNode), which is not caught here
    const root = this.document!.root;
    if (root === null) throwJava("NullPointerException", "XMLSerializer.serialize(null)");
    const bytes = serializerOutput(root);
    if (this.wellFormed) {
      const result = this.session.parseSerializedForMetadata(bytes);
      this.recordParserMessages(result.errors);
      if (result.threw === "SAXException") {
        this.setMessage(MessageType.FAILED, "MetaDataDOMParser::validate()", "SAXException thrown: could not parse");
      } else if (result.threw === "IOException") {
        this.setMessage(MessageType.FAILED, "MetaDataDOMParser::validate()", "IOException thrown: could not parse");
      }
      if (this.errorNotCaught && this.warningNotCaught && this.fatalErrorNotCaught) {
        this.document = result.hasDocument ? { root: result.root } : null;
        bl = true;
      } else {
        bl = false;
      }
    }
    return bl;
  }

  getNumMessages(): number {
    return this.messages.length;
  }

  clearMessages(): void {
    this.messages.length = 0;
  }

  getMessages(clear: boolean): Message[] {
    const copy = this.messages.slice();
    if (clear) this.clearMessages();
    return copy;
  }

  appendMessages(more: readonly Message[]): void {
    this.messages.push(...more);
  }

  setMessage(type: number, location: string, text: string): void {
    this.messages.push({ type, text, location });
  }

  /** warning/error/fatalError, called in the order the parse reported them */
  private recordParserMessages(errors: readonly XercesError[]): void {
    for (const e of errors) {
      let type: number;
      let location: string;
      let kind: string;
      if (e.severity === "warning") {
        this.warningNotCaught = false;
        [type, location, kind] = [MessageType.WARNING, "XMLDocTester::warning()", "warning"];
      } else if (e.severity === "error") {
        this.errorNotCaught = false;
        [type, location, kind] = [MessageType.FAILED, "XMLDocTester::error()", "error"];
      } else {
        this.fatalErrorNotCaught = false;
        [type, location, kind] = [MessageType.FAILED, "XMLDocTester::fatalError()", "fatal error"];
      }
      if (this.messages.length < PARSER_MESSAGE_CEILING) {
        this.setMessage(type, location, "Parser " + kind + " on line " + e.line + ":  " + e.message);
      } else if (this.messages.length === PARSER_MESSAGE_CEILING) {
        this.setMessage(MessageType.INFO, "", "Message limit reached.  Additional parser messages will not be logged.");
      }
    }
  }

  protected pruneTree(node: XNode | null): void {
    if (node === null) return;
    if (node.nodeType === ELEMENT_NODE) {
      const el = node as Element;
      const n2 = el.attributes.length;
      for (let i = 0; i < n2; ++i) {
        const attr = el.attributes[i]!;
        const ns = attr.namespaceURI;
        if (ns === null || NOT_EXTENSION.has(ns)) continue;
        this.extensionsUsed = true;
        // node.removeChild(attr): an Attr is not in the child list
        throwJava("DOMException", "DOM008 Not found");
      }
      const kids = el.children;
      for (let n = 0; n < kids.length; ++n) {
        const k = kids[n]!;
        const ns = namespaceOfNode(k);
        if (!(ns === null || NOT_EXTENSION.has(ns))) {
          this.extensionsUsed = true;
          removeChildAt(el, n);
          continue;
        }
        if (k.nodeType === TEXT_NODE || k.nodeType === CDATA_SECTION_NODE) {
          const t = k as Text;
          const trimmed = javaTrim(t.value);
          if (t.ignorable) {
            removeChildAt(el, n);
            --n;
            continue;
          }
          if (trimmed.length !== 0) continue;
          removeChildAt(el, n);
          --n;
          continue;
        }
        if (k.nodeType !== COMMENT_NODE) continue;
        removeChildAt(el, n);
        --n;
      }
      const count = kids.length;
      for (let i = 0; i < count; ++i) this.pruneTree(kids[i]!);
      return;
    }
    if (node.nodeType === ENTITY_REFERENCE_NODE) {
      const kids = (node as Parent).children;
      const count = kids.length;
      for (let i = 0; i < count; ++i) this.pruneTree(kids[i]!);
    }
    // processing instructions, comments, CDATA and text: nothing (debug output only)
  }

  /** setupFileSource: the text FileReader would read, or null for new InputSource() */
  private setupFileSource(name: string): string | null {
    if (this.host.isFile(name)) return decodeCp1252(this.host.readFile(name));
    // an http: or https: name: URL.openStream fails with no network, and the catch falls through
    return null;
  }

  private searchFile(name: string, kind: string): string {
    if (isUrlName(name)) return name;
    if (this.host.isFile(name)) return name;
    this.setMessage(MessageType.FAILED, "MetaDataDOMParser::searchFile()", kind + " File Not A Normal File.  Verify the" + " specified " + kind + " file, " + name + ", exists.");
    return "";
  }

  isWellFormed(): boolean {
    return this.wellFormed;
  }

  isExtensionsUsed(): boolean {
    return this.extensionsUsed;
  }
}

function removeChildAt(parent: Element, index: number): void {
  const [gone] = parent.children.splice(index, 1);
  if (gone !== undefined) gone.parent = null;
}

/**
 * org.adl.testsuite.metadata.MetaDataTester: the file constructor (parseType "file"), and the Node one
 * (parseType "node") the Content Package test uses for a <lom> written inside the manifest.
 */
export class MetaDataTester extends MetaDataDOMParser {
  private readonly metadataType: string;
  private optionalNotUsed = true;
  /** the Node constructor's xmlNode; null for parseType "file" */
  private readonly xmlNode: Element | null;

  constructor(metadataType: string, src: string | Element, host: MdHost) {
    super(typeof src === "string" ? src : null, host);
    this.metadataType = metadataType;
    this.xmlNode = typeof src === "string" ? null : src;
  }

  private rootForRules(): Element | null {
    // parseType "node": the node it was given
    if (this.xmlNode !== null) return this.xmlNode;
    // parseType "file": document.getDocumentElement()
    if (this.document === null) throwJava("NullPointerException", "MetaDataTester: document is null");
    return this.document.root;
  }

  verifyMandatory(): boolean {
    let bl = false;
    const lom = new LomRules(this.rootForRules());
    if (eqIgnoreCase(this.metadataType, "asset")) bl = lom.verifyAssetMandatory();
    else if (eqIgnoreCase(this.metadataType, "contentaggregation")) bl = lom.verifyCaMandatory();
    else if (eqIgnoreCase(this.metadataType, "sco")) bl = lom.verifyScoMandatory();
    this.appendMessages(lom.getMessages());
    return bl;
  }

  verifyOptional(): boolean {
    const lom = new LomRules(this.rootForRules());
    const bl = eqIgnoreCase(this.metadataType, "asset")
      ? lom.verifyAssetOptional()
      : eqIgnoreCase(this.metadataType, "contentaggregation")
        ? lom.verifyCaOptional()
        : lom.verifyScoOptional();
    this.appendMessages(lom.getMessages());
    this.optionalNotUsed = lom.isOptionalNotUsed() && this.optionalNotUsed;
    return bl;
  }

  isOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
