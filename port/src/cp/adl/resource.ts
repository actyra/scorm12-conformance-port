/**
 * org.adl.parsers.dom.ADLResources, ADLResource and ADLFile, ported exactly. Quirks kept:
 *   - every <dependency> of a resource is given the identifierref of the resource's FIRST <dependency>
 *     (getIdentifierrefAttribute is called on the resource node, not on the dependency)
 *   - the dependency's attribute is spelled "identitierref" in its messages
 *   - a query or fragment is cut from an href only when "?" / "#" is not its first character
 *   - ADLResource replaces its href with the URL-decoded one before the "detected" and URL messages;
 *     ADLFile keeps the href as written. The two classes' URL messages are worded differently.
 *   - the file path is baseDir + every xml:base on the way down + href, concatenated as strings
 *   - URLDecoder.decode throws IllegalArgumentException on a bad escape; nothing here catches it
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { isElement, parentElement, type Element } from "../dom.ts";
import { MessageClassification, MessageType } from "../messages.ts";
import { checkJavaUrl, urlDecode } from "../platform.ts";
import { ADLCPScormtypeRules, FileRules, HrefRules, IdentifierRules, IdentifierrefRules, ResourceRules, ResourcesRules, TypeRules } from "../rules.ts";
import { ADLElement } from "./element.ts";
import { ADLMetadata, type FileProbe } from "./metadata.ts";

/** xml:base as the ADL classes keep it: backslashes made forward, and a trailing slash ensured. */
export function normalizeXmlBase(base: string): string {
  if (base.length === 0) return base;
  const b = base.replace(/\\/g, "/");
  return b.endsWith("/") ? b : b + "/";
}

/** The href's path part: cut at "?" then "#", each only when found past index 0. */
function stripQueryFragment(href: string): string {
  let s = href;
  const q = s.indexOf("?");
  if (q > 0) s = s.slice(0, q);
  const f = s.indexOf("#");
  if (f > 0) s = s.slice(0, f);
  return s;
}

function isHttpBase(base: string): boolean {
  return base.length > 6 && (base.slice(0, 5) === "http:" || base.slice(0, 6) === "https:");
}

export class ADLResources extends ADLElement {
  readonly resourceList: ADLResource[] = [];
  xmlBase = "";
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("resources");
    this.files = files;
  }

  fillResources(node: Element): boolean {
    let bl = true;
    this.xmlBase = normalizeXmlBase(this.getAttribute(node, "base"));
    this.multiplicity = this.getMultiplicityUsed(parentElement(node)!, this.elemName);
    for (const c of node.children) {
      if (!isElement(c) || !eqIgnoreCase(c.localName, "resource")) continue;
      const r = new ADLResource(this.files);
      bl = r.fillResource(c);
      this.resourceList.push(r);
    }
    return bl;
  }

  /** checkConformance(baseDir, the manifest's xml:base). */
  checkConformance(baseDir: string, manifestBase: string): boolean {
    const loc = "ADLResources::checkConformance(String)";
    this.min = ResourcesRules.MIN;
    this.max = ResourcesRules.MAX;
    this.spm = ResourcesRules.SPM;
    const n = this.messageClass;
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    const bases = manifestBase + this.xmlBase;
    for (const r of this.resourceList) {
      bl = r.checkConformance(baseDir, bases) && bl;
      this.messageHandler.appendMessage(n, r.getMessage(n));
    }
    return bl;
  }

  setIdExists(ids: readonly string[]): boolean {
    let bl = true;
    for (const r of this.resourceList) bl = r.setIdExists(ids) && bl;
    return bl;
  }

  getResourceID(): string[] {
    return this.resourceList.map((r) => r.identifier);
  }

  getMetadata(): (ADLMetadata | null)[] {
    return this.resourceList.flatMap((r) => r.getMetadata());
  }
}

export class ADLResource extends ADLElement {
  adlMetadata: ADLMetadata | null = null;
  readonly fileList: ADLFile[] = [];
  readonly dependencyList: string[] = [];
  readonly dependencyTextEmpty: boolean[] = [];
  readonly idExists: boolean[] = [];
  identifier = "";
  type = "";
  adlcpScormtype = "";
  href = "";
  xmlBase = "";
  fullLaunchLocation = "";
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("resource");
    this.files = files;
  }

  fillResource(node: Element): boolean {
    let bl = true;
    this.multiplicity = this.getMultiplicityUsed(parentElement(node)!, this.elemName);
    this.identifier = this.getAttribute(node, "identifier");
    this.type = this.getAttribute(node, "type");
    this.adlcpScormtype = this.getAttribute(node, "scormtype");
    this.href = this.getAttribute(node, "href");
    this.xmlBase = normalizeXmlBase(this.getAttribute(node, "base"));
    for (const node2 of node.children) {
      if (!isElement(node2)) continue;
      if (eqIgnoreCase(node2.localName, "file")) {
        const f = new ADLFile(this.files);
        bl = f.fillFile(node2) && bl;
        this.fileList.push(f);
        continue;
      }
      if (eqIgnoreCase(node2.localName, "dependency")) {
        this.dependencyTextEmpty.push(eqIgnoreCase(this.getText(node2), ""));
        this.dependencyList.push(this.getIdentifierrefAttribute(node, "dependency"));
        continue;
      }
      if (!eqIgnoreCase(node2.localName, "metadata")) continue;
      this.adlMetadata = new ADLMetadata(this.files);
      bl = this.adlMetadata.fillMetadata(node2) && bl;
    }
    if (this.dependencyTextEmpty.length !== this.dependencyList.length) bl = false;
    return bl;
  }

  /** checkConformance(baseDir, the xml:base of the manifest and of <resources>). */
  checkConformance(baseDir: string, bases: string): boolean {
    const loc = "ADLResource::checkConformance(String)";
    this.min = ResourceRules.MIN;
    this.max = ResourceRules.MAX;
    const n = this.messageClass;
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    const allBases = bases + this.xmlBase;
    bl = this.checkIdentifier() && bl;
    bl = this.checkType() && bl;
    bl = this.checkAdlcpScormtype() && bl;
    bl = this.checkHref(baseDir, allBases) && bl;
    for (const f of this.fileList) {
      bl = f.checkConformance(baseDir, allBases) && bl;
      this.messageHandler.appendMessage(n, f.getMessage(n));
    }
    bl = this.checkDependency() && bl;
    if (this.adlMetadata !== null) {
      bl = this.adlMetadata.checkConformance(baseDir) && bl;
      this.messageHandler.appendMessage(n, this.adlMetadata.getMessage(n));
    }
    return bl;
  }

  private add(type: number, text: string, loc: string): void {
    this.messageHandler.addMessage(this.messageClass, type, text, loc);
  }

  checkIdentifier(): boolean {
    const loc = "ADLResource::checkIdentifier()";
    this.add(MessageType.INFO, `Testing attribute "identifier" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, "identifier", IdentifierRules.MIN, IdentifierRules.MAX, this.identifier, true);
    const len = this.identifier.length;
    if (len > IdentifierRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "identifier" is ${IdentifierRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.identifier}", of attribute "identifier" passed the smallest permitted maximum test`, loc);
    return bl;
  }

  checkType(): boolean {
    const name = "type";
    const loc = "ADLResource::checkType()";
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, TypeRules.MIN, TypeRules.MAX, this.type, true);
    let found = false;
    for (const v of TypeRules.VOCAB) {
      if (!eqIgnoreCase(this.type, v)) continue;
      this.add(MessageType.PASSED, `Attribute "${name}" passed the vocabulary test`, loc);
      found = true;
      break;
    }
    if (!found) {
      this.add(MessageType.FAILED, `Attribute "${name}" did not adhere to the restricted vocabulary and failed the vocabulary test`, loc);
      this.add(MessageType.FAILED, `Vocabulary list for attribute "${name}" is as follows:`, loc);
      for (const v of TypeRules.VOCAB) this.add(MessageType.FAILED, v, loc);
      bl = false;
    }
    return bl;
  }

  checkAdlcpScormtype(): boolean {
    const name = "scormtype";
    const loc = "ADLResource::checkAdlcpScormtype()";
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, ADLCPScormtypeRules.MIN, ADLCPScormtypeRules.MAX, this.adlcpScormtype, true);
    let found = false;
    if (eqIgnoreCase(this.adlcpScormtype, "")) {
      this.add(MessageType.PASSED, `Element <${this.elemName}> passed the vocabulary test`, loc);
      found = true;
    } else {
      for (const v of ADLCPScormtypeRules.VOCAB) {
        if (!eqIgnoreCase(this.adlcpScormtype, v)) continue;
        this.add(MessageType.PASSED, `Attribute "${name}" passed the vocabulary test`, loc);
        found = true;
        break;
      }
    }
    if (!found) {
      this.add(MessageType.FAILED, `Attribute "${name}" did not adhere to the restricted vocabulary and failed the vocabulary test`, loc);
      this.add(MessageType.FAILED, `Vocabulary list for attribute "${name}" is as follows:`, loc);
      for (const v of ADLCPScormtypeRules.VOCAB) this.add(MessageType.FAILED, v, loc);
      bl = false;
    }
    return bl;
  }

  checkHref(baseDir: string, bases: string): boolean {
    const name = "href";
    const loc = "ADLResource::checkHref(String)";
    let min: number = HrefRules.MIN;
    if (eqIgnoreCase(this.adlcpScormtype, "asset")) min = 0;
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, min, HrefRules.MAX, this.href, true);
    if (eqIgnoreCase(this.href, "")) return bl;
    const len = this.href.length;
    if (len > HrefRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "${name}" is ${HrefRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.href}", of attribute "${name}" passed the smallest permitted maximum test`, loc);
    if (this.href[0] === "/") {
      this.add(
        MessageType.FAILED,
        `File  "${this.href}" is referenced to the users home directory.  The "href" attribute must reference a file that is local to the package or reference an external file`,
        loc,
      );
      bl = false;
    }
    const path = urlDecode(stripQueryFragment(this.href));
    this.href = urlDecode(this.href);
    const filePath = baseDir + bases + path;
    const launchPath = baseDir + bases + this.href;
    if (this.files.isFile(filePath)) {
      this.add(MessageType.PASSED, `File "${this.href}" has been detected`, loc);
      this.fullLaunchLocation = launchPath;
      return bl;
    }
    let spec = this.href;
    this.fullLaunchLocation = this.href;
    if (isHttpBase(bases)) this.fullLaunchLocation = spec = bases + spec;
    const url = checkJavaUrl(spec);
    if (!url.ok) {
      this.add(MessageType.FAILED, `URL "${this.href}" could not be verified for format`, loc);
      bl = false;
    } else if (eqIgnoreCase(url.protocol, "file")) {
      this.add(MessageType.FAILED, `URL "${this.href}" could not be verified for format`, loc);
      bl = false;
    } else {
      this.add(MessageType.PASSED, `URL "${this.href}" has been verified for format`, loc);
    }
    return bl;
  }

  checkDependency(): boolean {
    const loc = "ADLResource::checkDependency()";
    let bl = true;
    this.add(MessageType.INFO, "Testing element <dependency> for minimum conformance", loc);
    for (let i = 0; i < this.dependencyList.length; i++) {
      if (this.dependencyTextEmpty[i]) {
        this.add(MessageType.PASSED, "Element <dependency> is represented as an  empty element", loc);
      } else {
        this.add(MessageType.FAILED, "Element <dependency> is not represented as an  empty element because it contains text", loc);
        bl = false;
      }
      const exists = this.idExists[i];
      if (exists === undefined) throw new Error("ADLResource.checkDependency: idExists is shorter than the dependency list");
      bl = this.checkIdentifierref(this.dependencyList[i]!, exists) && bl;
    }
    return bl;
  }

  checkIdentifierref(value: string, exists: boolean): boolean {
    const name = "identitierref";
    const loc = "ADLResource::checkIdentitierref()";
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, IdentifierrefRules.AMIN, IdentifierrefRules.AMAX, value, true);
    const len = value.length;
    if (len > IdentifierrefRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "${name}" is ${IdentifierrefRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${value}", of attribute "${name}" passed the smallest permitted maximum test`, loc);
    if (eqIgnoreCase(value, "")) {
      this.add(MessageType.PASSED, `Attribute "${name}" was not found or was left blank.  It is assumed that there is no content associated with this entry in the organization`, loc);
    } else if (exists) {
      this.add(MessageType.PASSED, `Resource identifier "${value}" has been found`, loc);
    } else {
      this.add(MessageType.FAILED, `Resource identifier "${value}" could not be found and failed the referenced identifier test`, loc);
      bl = false;
    }
    return bl;
  }

  setIdExists(ids: readonly string[]): boolean {
    for (const dep of this.dependencyList) this.idExists.push(ids.some((id) => eqIgnoreCase(dep, id)));
    return this.idExists.length === this.dependencyList.length;
  }

  getMetadata(): (ADLMetadata | null)[] {
    return [this.adlMetadata, ...this.fileList.map((f) => f.adlMetadata)];
  }
}

export class ADLFile extends ADLElement {
  href = "";
  adlMetadata: ADLMetadata | null = null;
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("file");
    this.files = files;
  }

  fillFile(node: Element): boolean {
    let bl = true;
    this.multiplicity = this.getMultiplicityUsed(parentElement(node)!, this.elemName);
    this.href = this.getAttribute(node, "href");
    for (const c of node.children) {
      if (!isElement(c) || !eqIgnoreCase(c.localName, "metadata")) continue;
      this.adlMetadata = new ADLMetadata(this.files);
      bl = this.adlMetadata.fillMetadata(c) && bl;
    }
    return bl;
  }

  checkConformance(baseDir: string, bases: string): boolean {
    const loc = "ADLFile::checkConformance(String)";
    this.min = FileRules.MIN;
    this.max = FileRules.MAX;
    const n = this.messageClass;
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    bl = this.checkHref(baseDir, bases) && bl;
    if (this.adlMetadata !== null) {
      bl = this.adlMetadata.checkConformance(baseDir) && bl;
      this.messageHandler.appendMessage(n, this.adlMetadata.getMessage(n));
    }
    return bl;
  }

  private add(type: number, text: string, loc: string): void {
    this.messageHandler.addMessage(this.messageClass, type, text, loc);
  }

  checkHref(baseDir: string, bases: string): boolean {
    const name = "href";
    const loc = "ADLFile::checkHref(String)";
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, HrefRules.MIN, HrefRules.MAX, this.href, true);
    if (eqIgnoreCase(this.href, "")) return bl;
    const len = this.href.length;
    if (len > HrefRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "${name}" is ${HrefRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.href}", of attribute "${name}" passed the smallest permitted maximum test`, loc);
    if (this.href[0] === "/") {
      this.add(
        MessageType.FAILED,
        `File  "${this.href}" is referenced to the users home directory.  The "href" attribute must reference a file that is local to the package or reference an external file`,
        loc,
      );
      bl = false;
    }
    const path = urlDecode(stripQueryFragment(this.href));
    if (this.files.isFile(baseDir + bases + path)) {
      this.add(MessageType.PASSED, `File "${this.href}" has been detected`, loc);
      return bl;
    }
    const spec = isHttpBase(bases) ? bases + this.href : this.href;
    const url = checkJavaUrl(spec);
    if (!url.ok) {
      this.add(MessageType.FAILED, `URL "${this.href}" could not be verified for correct format`, loc);
      bl = false;
    } else if (eqIgnoreCase(url.protocol, "file")) {
      this.add(MessageType.FAILED, `File or URL "${this.href}" could not be detected or verified for format`, loc);
      bl = false;
    } else {
      this.add(MessageType.PASSED, `URL "${this.href}" has been verified for correct format`, loc);
    }
    return bl;
  }
}
