/**
 * org.adl.parsers.dom.ADLManifest, ported exactly. Quirks kept:
 *   - sub-manifests are filled (their identifiers join the list identifierrefs are resolved against)
 *     but never checked
 *   - the identifier list holds sub-manifest identifiers and resource identifiers, in that order, so an
 *     item may "find" a sub-manifest
 *   - version's smallest permitted maximum is IdentifierRules.VALUESPM (2000), not VersionRules' 20
 *   - the root manifest's parent is the document ("#document"), so its multiplicity range is 1..1
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { isElement, parentNodeName, type Element } from "../dom.ts";
import { MessageClassification, MessageType } from "../messages.ts";
import { IdentifierRules, VersionRules } from "../rules.ts";
import { ADLElement } from "./element.ts";
import type { ADLItem } from "./item.ts";
import { ADLMetadata, type FileProbe } from "./metadata.ts";
import { ADLOrganizations } from "./organization.ts";
import { ADLResources, normalizeXmlBase } from "./resource.ts";

export class ADLManifest extends ADLElement {
  parentElem = "";
  adlMetadata: ADLMetadata | null = null;
  readonly orgs: ADLOrganizations;
  readonly rscs: ADLResources;
  readonly manifestList: ADLManifest[] = [];
  identifier = "";
  version = "";
  xmlBase = "";
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("manifest");
    this.files = files;
    this.orgs = new ADLOrganizations(files);
    this.rscs = new ADLResources(files);
  }

  fillManifest(node: Element): boolean {
    let bl = true;
    const ids: string[] = [];
    this.parentElem = parentNodeName(node);
    this.identifier = this.getAttribute(node, "identifier");
    this.version = this.getAttribute(node, "version");
    this.xmlBase = normalizeXmlBase(this.getAttribute(node, "base"));
    const kids = node.children;
    for (const c of kids) {
      if (!isElement(c) || !eqIgnoreCase(c.localName, "manifest")) continue;
      const sub = new ADLManifest(this.files);
      bl = sub.fillManifest(c) && bl;
      ids.push(...sub.getIDList());
      this.manifestList.push(sub);
    }
    for (const c of kids) {
      if (!isElement(c) || !eqIgnoreCase(c.localName, "resources")) continue;
      bl = this.rscs.fillResources(c) && bl;
      ids.push(...this.rscs.getResourceID());
      this.rscs.setIdExists(ids);
    }
    for (const c of kids) {
      if (!isElement(c)) continue;
      if (eqIgnoreCase(c.localName, "organizations")) {
        bl = this.orgs.fillOrgs(c, ids) && bl;
        continue;
      }
      if (!eqIgnoreCase(c.localName, "metadata")) continue;
      this.adlMetadata = new ADLMetadata(this.files);
      bl = this.adlMetadata.fillMetadata(c) && bl;
    }
    return bl;
  }

  checkConformance(pif: string, baseDir: string): boolean {
    const loc = "ADLManifest::checkConformance()";
    if (eqIgnoreCase(this.parentElem, "manifest")) {
      this.min = 0;
      this.max = -1;
    } else {
      this.min = 1;
      this.max = 1;
    }
    this.spm = -1;
    const n = this.messageClass;
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    bl = this.checkIdentifier() && bl;
    bl = this.checkVersion() && bl;
    if (this.adlMetadata !== null) {
      bl = this.adlMetadata.checkConformance(baseDir) && bl;
      this.messageHandler.appendMessage(n, this.adlMetadata.getMessage(n));
    }
    bl = this.orgs.checkConformance(pif, baseDir) && bl;
    this.messageHandler.appendMessage(n, this.orgs.getMessage(n));
    bl = this.rscs.checkConformance(baseDir, this.xmlBase) && bl;
    this.messageHandler.appendMessage(n, this.rscs.getMessage(n));
    return bl;
  }

  private add(type: number, text: string, loc: string): void {
    this.messageHandler.addMessage(this.messageClass, type, text, loc);
  }

  checkIdentifier(): boolean {
    const loc = "ADLManifest::checkIdentifier()";
    this.add(MessageType.INFO, `Testing attribute "identifier" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, "identifier", IdentifierRules.MIN, IdentifierRules.MAX, this.identifier, true);
    const len = this.identifier.length;
    if (len > IdentifierRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "identifier" is ${IdentifierRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.identifier}", of attribute "identifier" passed the smallest permitted maximum test`, loc);
    return bl;
  }

  checkVersion(): boolean {
    const loc = "ADLManifest::checkVersion()";
    this.add(MessageType.INFO, `Testing attribute "version" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, "version", VersionRules.MIN, VersionRules.MAX, this.version, true);
    const spm = IdentifierRules.VALUESPM;
    const len = this.version.length;
    if (len > spm) this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "version" is ${spm} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.version}", of attribute "version" passed the smallest permitted maximum test`, loc);
    return bl;
  }

  getIDList(): string[] {
    const out = [this.identifier];
    for (const m of this.manifestList) out.push(...m.getIDList());
    return out;
  }

  getItemList(): ADLItem[] {
    return this.orgs.getItemList();
  }

  /**
   * ADLManifest.getMetadata: this manifest's own record (null when it has none: the Vector holds the null),
   * then the resources', the organizations', and each sub-manifest's, recursively.
   */
  getMetadata(): (ADLMetadata | null)[] {
    const out: (ADLMetadata | null)[] = [this.adlMetadata];
    out.push(...this.rscs.getMetadata());
    out.push(...this.orgs.getMetadata());
    for (const m of this.manifestList) out.push(...m.getMetadata());
    return out;
  }

  /**
   * ADLManifest.getLaunchLines, as the strings in the order they are added to its HashSet (the caller
   * gives them Java's iteration order). With any item: each item's resource href (a SCO's
   * getFullLaunchLocation, via lookupResourceHref) plus its parameters, skipping items with no
   * identifierref and references that find no SCO. With no item at all: every SCO resource's launch
   * location. Only this manifest's organizations and resources are read, not sub-manifests'.
   */
  getLaunchLines(): string[] {
    const added: string[] = [];
    const items = this.orgs.getItemList();
    if (items.length > 0) {
      for (const it of items) {
        const ref = it.identifierref;
        if (ref === "") continue;
        const href = this.lookupResourceHref(ref);
        if (href === "") continue;
        added.push(href + it.parameterString);
      }
    } else {
      for (const r of this.rscs.resourceList) {
        if (!eqIgnoreCase(r.adlcpScormtype, "sco")) continue;
        added.push(r.fullLaunchLocation);
      }
    }
    return added;
  }

  /** ADLManifest.lookupResourceHref: the first resource with this identifier (case-sensitive) that is a SCO */
  lookupResourceHref(id: string): string {
    for (const r of this.rscs.resourceList) {
      if (r.identifier !== id || !eqIgnoreCase(r.adlcpScormtype, "sco")) continue;
      return r.fullLaunchLocation;
    }
    return "";
  }
}
