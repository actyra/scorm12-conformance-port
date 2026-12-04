/**
 * org.adl.parsers.dom.ADLOrganizations and ADLOrganization, ported exactly. Quirks kept:
 *   - an organization's isvisible is never read, so it always gets the PASSED "default value of true" line
 *   - top-level items never get a "type" (setType is not called), and their element counts come from
 *     locals, unlike nested items (see item.ts)
 *   - the "default" attribute is matched to organization identifiers ignoring case
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { isElement, parentElement, type Element } from "../dom.ts";
import { MessageClassification, MessageType } from "../messages.ts";
import { DefaultRules, IdentifierRules, IsvisibleRules, OrganizationRules, OrganizationsRules, StructureRules, TitleRules } from "../rules.ts";
import { ADLElement } from "./element.ts";
import { ADLItem } from "./item.ts";
import { ADLMetadata, type FileProbe } from "./metadata.ts";

const AGG = "aggregation";

export class ADLOrganizations extends ADLElement {
  readonly organizationList: ADLOrganization[] = [];
  defaultAttr = "";
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("organizations");
    this.files = files;
  }

  fillOrgs(node: Element, ids: readonly string[]): boolean {
    let bl = true;
    this.multiplicity = this.getMultiplicityUsed(parentElement(node)!, this.elemName);
    this.defaultAttr = this.getAttribute(node, "default");
    for (const c of node.children) {
      if (!isElement(c) || !eqIgnoreCase(c.localName, "organization")) continue;
      const org = new ADLOrganization(this.files);
      bl = org.fillOrg(c, ids);
      this.organizationList.push(org);
    }
    return bl;
  }

  getItemList(): ADLItem[] {
    return this.organizationList.flatMap((o) => o.getItemList());
  }

  checkConformance(pif: string, baseDir: string): boolean {
    this.min = OrganizationsRules.MIN;
    this.max = OrganizationsRules.MAX;
    this.spm = OrganizationsRules.SPM;
    const count = this.organizationList.length;
    const n = this.messageClass;
    const loc = "ADLOrganizations::checkConformance()";
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    bl = this.checkDefault(pif) && bl;
    if (eqIgnoreCase(pif, AGG) && count < 1) {
      this.messageHandler.addMessage(n, MessageType.FAILED, "Element <organization> was not found.", loc);
      bl = false;
    } else if (eqIgnoreCase(pif, "resource") && count > 0) {
      this.messageHandler.addMessage(n, MessageType.FAILED, "Element <organizations> is not empty.", loc);
      bl = false;
    } else {
      for (const org of this.organizationList) {
        bl = org.checkConformance(pif, baseDir) && bl;
        this.messageHandler.appendMessage(n, org.getMessage(n));
      }
    }
    return bl;
  }

  checkDefault(pif: string): boolean {
    const name = "default";
    const n = this.messageClass;
    const loc = "ADLOrganizations::checkDefault()";
    const agg = eqIgnoreCase(pif, AGG);
    const ids = this.organizationList.map((o) => o.identifierAttr);
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(n, loc, name, agg ? DefaultRules.AMIN : DefaultRules.RMIN, agg ? DefaultRules.AMAX : DefaultRules.RMAX, this.defaultAttr, true);
    if (agg && this.defaultAttr !== "") {
      if (ids.some((id) => eqIgnoreCase(id, this.defaultAttr))) {
        this.messageHandler.addMessage(n, MessageType.PASSED, `Organization identifier "${this.defaultAttr}" has been found`, loc);
      } else {
        this.messageHandler.addMessage(n, MessageType.FAILED, `Organization identifier "${this.defaultAttr}" could not be found and failed the referenced identifier test`, loc);
        bl = false;
      }
    } else if (agg && ids.length > 1) {
      this.messageHandler.addMessage(
        n,
        MessageType.WARNING,
        "Multiple <organization> elements have been detected and it is best practice to use and set the default attribute of the <organizations> element to reference an identifier attribute of one of the <organization> elements",
        loc,
      );
    }
    return bl;
  }

  getMetadata(): (ADLMetadata | null)[] {
    return this.organizationList.flatMap((o) => o.getMetadata());
  }
}

export class ADLOrganization extends ADLElement {
  readonly itemList: ADLItem[] = [];
  adlMetadata: ADLMetadata | null = null;
  titleElem = "";
  identifierAttr = "";
  structureAttr = "";
  isVisible = "";
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("organization");
    this.files = files;
  }

  fillOrg(node: Element, ids: readonly string[]): boolean {
    let bl = true;
    this.multiplicity = this.getMultiplicityUsed(parentElement(node)!, this.elemName);
    this.identifierAttr = this.getAttribute(node, "identifier");
    this.structureAttr = this.getAttribute(node, "structure");
    for (const node2 of node.children) {
      if (!isElement(node2)) continue;
      if (eqIgnoreCase(node2.localName, "item")) {
        const item = new ADLItem(this.files);
        item.identifier = this.getAttribute(node2, "identifier");
        item.identifierref = this.getAttribute(node2, "identifierref");
        item.isVisible = this.getAttribute(node2, "isvisible");
        item.parameterString = this.getAttribute(node2, "parameters");
        item.title = this.getSubElement(node2, "title");
        item.prerequisites = this.getSubElement(node2, "prerequisites");
        item.timeLimitAction = this.getSubElement(node2, "timelimitaction");
        item.maxTimeAllowed = this.getSubElement(node2, "maxtimeallowed");
        item.dataFromLMS = this.getSubElement(node2, "datafromlms");
        item.masteryScore = this.getSubElement(node2, "masteryscore");
        item.level = 0;
        item.prerequisitesMultiplicityUsed = this.getMultiplicityUsed(node2, "prerequisites");
        item.maxTimeAllowedMultiplicityUsed = this.getMultiplicityUsed(node2, "maxtimeallowed");
        item.timeLimitActionMultiplicityUsed = this.getMultiplicityUsed(node2, "timelimitaction");
        item.dataFromLMSMultiplicityUsed = this.getMultiplicityUsed(node2, "datafromlms");
        item.masteryScoreMultiplicityUsed = this.getMultiplicityUsed(node2, "masteryscore");
        bl = item.fillItem(node2, ids);
        this.itemList.push(item);
        continue;
      }
      if (eqIgnoreCase(node2.localName, "title")) {
        this.titleElem = this.getText(node2);
        continue;
      }
      if (eqIgnoreCase(node2.localName, "metadata")) {
        this.adlMetadata = new ADLMetadata(this.files);
        bl = this.adlMetadata.fillMetadata(node2) && bl;
        continue;
      }
      if (eqIgnoreCase(node2.localName, "sequencing")) throw new Error("ADLSequence (an organization <sequencing> element) is not ported");
    }
    return bl;
  }

  getItemList(): ADLItem[] {
    const out: ADLItem[] = [];
    for (const it of this.itemList) {
      out.push(it);
      out.push(...it.getItemList());
    }
    return out;
  }

  checkConformance(pif: string, baseDir: string): boolean {
    const agg = eqIgnoreCase(pif, AGG);
    this.min = agg ? OrganizationRules.AMIN : OrganizationRules.RMIN;
    this.max = agg ? OrganizationRules.AMAX : OrganizationRules.RMAX;
    this.spm = OrganizationRules.SPM;
    const n = this.messageClass;
    const loc = "ADLOrganization::checkConformance()";
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    bl = this.checkIdentifier() && bl;
    bl = this.checkStructure(pif) && bl;
    bl = this.checkIsVisible(pif) && bl;
    bl = this.checkTitle(pif) && bl;
    for (const it of this.itemList) {
      bl = it.checkConformance(pif, baseDir) && bl;
      this.messageHandler.appendMessage(n, it.getMessage(n));
    }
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
    const loc = "ADLOrganization::checkIdentifier()";
    this.add(MessageType.INFO, `Testing attribute "identifier" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, "identifier", IdentifierRules.MIN, IdentifierRules.MAX, this.identifierAttr, true);
    const len = this.identifierAttr.length;
    if (len > IdentifierRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "identifier" is ${IdentifierRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.identifierAttr}", of attribute "identifier" passed the smallest permitted maximum test`, loc);
    return bl;
  }

  checkIsVisible(pif: string): boolean {
    const name = "isvisible";
    const loc = "ADLOrganization::checkIsVisible()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, agg ? IsvisibleRules.AMIN : IsvisibleRules.RMIN, agg ? IsvisibleRules.AMAX : IsvisibleRules.RMAX, this.isVisible, true);
    if (eqIgnoreCase(this.isVisible, "")) {
      this.add(MessageType.PASSED, `Attribute "${name}" was not found or was left blank.  It is assumed that the default value of "true" will be used.`, loc);
    } else {
      let found = false;
      for (const v of IsvisibleRules.VOCAB) {
        if (!eqIgnoreCase(this.isVisible, v)) continue;
        this.add(MessageType.PASSED, `Attribute "${name}" passed the vocabulary test`, loc);
        found = true;
        break;
      }
      if (!found) {
        this.add(MessageType.FAILED, `Attribute "${name}" did not adhere to the restricted vocabulary and failed the vocabulary test`, loc);
        this.add(MessageType.FAILED, `Vocabulary list for attribute "${name}" is as follows:`, loc);
        for (const v of IsvisibleRules.VOCAB) this.add(MessageType.FAILED, v, loc);
        bl = false;
      }
    }
    return bl;
  }

  checkStructure(pif: string): boolean {
    const name = "structure";
    const loc = "ADLOrganization::checkStructure()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, name, agg ? StructureRules.AMIN : StructureRules.RMIN, agg ? StructureRules.AMAX : StructureRules.RMAX, this.structureAttr, true);
    const len = this.structureAttr.length;
    if (len > StructureRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of attribute "${name}" is ${StructureRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.structureAttr}", of attribute "${name}" passed the smallest permitted maximum test`, loc);
    return bl;
  }

  checkTitle(pif: string): boolean {
    const name = "title";
    const loc = "ADLOrganization::checkTitle()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, name, agg ? TitleRules.AMIN : TitleRules.RMIN, agg ? TitleRules.AMAX : TitleRules.RMAX, this.titleElem, false);
    const len = this.titleElem.length;
    if (len > TitleRules.VALUESPM)
      this.add(MessageType.WARNING, `The smallest permitted maximum for the value of element <${name}> is ${TitleRules.VALUESPM} and a length of ${len} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${this.titleElem}", of element <${name}> passed the smallest permitted maximum test`, loc);
    return bl;
  }

  getMetadata(): (ADLMetadata | null)[] {
    const out: (ADLMetadata | null)[] = [this.adlMetadata];
    for (const it of this.itemList) out.push(...it.getMetadata());
    return out;
  }
}
