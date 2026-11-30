/**
 * org.adl.parsers.dom.ADLItem, ported exactly. Quirks kept:
 *   - filling a nested <item> writes that child's element counts (prerequisites, maxtimeallowed, ...)
 *     into the PARENT's own fields before handing them to the child, so an item with nested items is
 *     checked against the counts of its last nested item
 *   - an item's "type" is read from a child named "prerequisite" (singular), which never matches the
 *     schema's <prerequisites>, and top-level items never get one: the type check sees "" and reports
 *     "Element <item> passed the vocabulary test"
 *   - the attribute is spelled "identitierref" in its messages
 *   - checkTimespan: the hours/minutes range result is overwritten by the seconds test, an empty
 *     seconds token throws NoSuchElementException (not caught here), and a fraction longer than two
 *     characters passes
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { StringTokenizer, isJava, parseJavaDouble, parseJavaInt } from "../../java/runtime.ts";
import { isElement, parentElement, type Element } from "../dom.ts";
import { MessageClassification, MessageType } from "../messages.ts";
import {
  ADLCPDatafromlmsRules,
  ADLCPMasteryscoreRules,
  ADLCPMaxtimeallowedRules,
  ADLCPPrerequisitesRules,
  ADLCPTimelimitactionRules,
  ADLCPTypeRules,
  IdentifierRules,
  IdentifierrefRules,
  IsvisibleRules,
  ItemRules,
  ParametersRules,
  TitleRules,
} from "../rules.ts";
import { ADLElement } from "./element.ts";
import { ADLMetadata, type FileProbe } from "./metadata.ts";

const AGG = "aggregation";

export class ADLItem extends ADLElement {
  adlMetadata: ADLMetadata | null = null;
  identifier = "";
  identifierref = "";
  title = "";
  prerequisites = "";
  type = "";
  maxTimeAllowed = "";
  timeLimitAction = "";
  parameterString = "";
  dataFromLMS = "";
  masteryScore = "";
  isVisible = "";
  level = 0;
  readonly itemList: ADLItem[] = [];
  idExists = false;
  prerequisitesMultiplicityUsed = 0;
  maxTimeAllowedMultiplicityUsed = 0;
  timeLimitActionMultiplicityUsed = 0;
  dataFromLMSMultiplicityUsed = 0;
  masteryScoreMultiplicityUsed = 0;
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("item");
    this.files = files;
  }

  fillItem(node: Element, ids: readonly string[]): boolean {
    let bl = true;
    ++this.level;
    this.multiplicity = this.getMultiplicityUsed(parentElement(node)!, this.elemName);
    for (const id of ids) {
      if (!eqIgnoreCase(this.identifierref, id)) continue;
      this.idExists = true;
      break;
    }
    for (const node2 of node.children) {
      if (!isElement(node2)) continue;
      if (eqIgnoreCase(node2.localName, "item")) {
        const child = new ADLItem(this.files);
        const identifier = this.getAttribute(node2, "identifier");
        const identifierref = this.getAttribute(node2, "identifierref");
        const isvisible = this.getAttribute(node2, "isvisible");
        const parameters = this.getAttribute(node2, "parameters");
        const title = this.getSubElement(node2, "title");
        const prerequisites = this.getSubElement(node2, "prerequisites");
        const timelimitaction = this.getSubElement(node2, "timelimitaction");
        const maxtimeallowed = this.getSubElement(node2, "maxtimeallowed");
        const datafromlms = this.getSubElement(node2, "datafromlms");
        const masteryscore = this.getSubElement(node2, "masteryscore");
        this.prerequisitesMultiplicityUsed = this.getMultiplicityUsed(node2, "prerequisites");
        this.maxTimeAllowedMultiplicityUsed = this.getMultiplicityUsed(node2, "maxtimeallowed");
        this.timeLimitActionMultiplicityUsed = this.getMultiplicityUsed(node2, "timelimitaction");
        this.dataFromLMSMultiplicityUsed = this.getMultiplicityUsed(node2, "datafromlms");
        this.masteryScoreMultiplicityUsed = this.getMultiplicityUsed(node2, "masteryscore");
        const type = this.getTypeAttribute(node2, "prerequisite");
        child.identifier = identifier;
        child.identifierref = identifierref;
        child.isVisible = isvisible;
        child.parameterString = parameters;
        child.title = title;
        child.prerequisites = prerequisites;
        child.timeLimitAction = timelimitaction;
        child.maxTimeAllowed = maxtimeallowed;
        child.dataFromLMS = datafromlms;
        child.masteryScore = masteryscore;
        child.type = type;
        child.level = this.level;
        child.prerequisitesMultiplicityUsed = this.prerequisitesMultiplicityUsed;
        child.maxTimeAllowedMultiplicityUsed = this.maxTimeAllowedMultiplicityUsed;
        child.timeLimitActionMultiplicityUsed = this.timeLimitActionMultiplicityUsed;
        child.dataFromLMSMultiplicityUsed = this.dataFromLMSMultiplicityUsed;
        child.masteryScoreMultiplicityUsed = this.masteryScoreMultiplicityUsed;
        bl = child.fillItem(node2, ids);
        this.itemList.push(child);
        if (bl) continue;
        break;
      }
      if (eqIgnoreCase(node2.localName, "metadata")) {
        this.adlMetadata = new ADLMetadata(this.files);
        bl = this.adlMetadata.fillMetadata(node2) && bl;
        continue;
      }
      if (eqIgnoreCase(node2.localName, "sequencing")) throw new Error("ADLSequence (an item <sequencing> element) is not ported");
    }
    return bl;
  }

  /** Every item below this one, depth first (ADLItem.getItemList). */
  getItemList(): ADLItem[] {
    const out: ADLItem[] = [];
    for (const it of this.itemList) {
      out.push(it);
      out.push(...it.getItemList());
    }
    return out;
  }

  checkConformance(pif: string, baseDir: string): boolean {
    if (eqIgnoreCase(pif, AGG)) {
      this.min = ItemRules.AMIN;
      this.max = ItemRules.AMAX;
    } else {
      this.min = ItemRules.RMIN;
      this.max = ItemRules.RMAX;
    }
    this.spm = ItemRules.SPM;
    const n = this.messageClass;
    const loc = "ADLItem::checkConformance()";
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    bl = this.checkIdentifier() && bl;
    bl = this.checkIdentifierref(pif) && bl;
    bl = this.checkIsVisible(pif) && bl;
    bl = this.checkParameters(pif) && bl;
    bl = this.checkAdlcpprerequisites(pif) && bl;
    bl = this.checkAdlcpmaxtimeallowed(pif) && bl;
    bl = this.checkAdlcptimelimitaction(pif) && bl;
    bl = this.checkAdlcpdatafromlms(pif) && bl;
    bl = this.checkAdlcpmasteryscore(pif) && bl;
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

  /** The "smallest permitted maximum" message pair every value check ends with. */
  private spmMessage(kind: "attribute" | "element", name: string, value: string, spm: number, loc: string): void {
    const what = kind === "attribute" ? `attribute "${name}"` : `element <${name}>`;
    if (value.length > spm) this.add(MessageType.WARNING, `The smallest permitted maximum for the value of ${what} is ${spm} and a length of ${value.length} was found.`, loc);
    else this.add(MessageType.PASSED, `The value, "${value}", of ${what} passed the smallest permitted maximum test`, loc);
  }

  private vocabulary(kind: "attribute" | "element", name: string, value: string, vocab: readonly string[], loc: string): boolean {
    for (const v of vocab) {
      if (!eqIgnoreCase(value, v)) continue;
      this.add(MessageType.PASSED, kind === "attribute" ? `Attribute "${name}" passed the vocabulary test` : `Element <${name}> passed the vocabulary test`, loc);
      return true;
    }
    const what = kind === "attribute" ? `Attribute "${name}"` : `Element <${name}>`;
    this.add(MessageType.FAILED, `${what} did not adhere to the restricted vocabulary and failed the vocabulary test`, loc);
    this.add(MessageType.FAILED, `Vocabulary list for ${kind === "attribute" ? `attribute "${name}"` : `element <${name}>`} is as follows:`, loc);
    for (const v of vocab) this.add(MessageType.FAILED, v, loc);
    return false;
  }

  checkIdentifier(): boolean {
    const loc = "ADLItem::checkIdentifier()";
    this.add(MessageType.INFO, `Testing attribute "identifier" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, "identifier", IdentifierRules.MIN, IdentifierRules.MAX, this.identifier, true);
    this.spmMessage("attribute", "identifier", this.identifier, IdentifierRules.VALUESPM, loc);
    return bl;
  }

  checkIdentifierref(pif: string): boolean {
    const name = "identitierref";
    const loc = "ADLItem::checkIdentitierref()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(
      this.messageClass,
      loc,
      name,
      agg ? IdentifierrefRules.AMIN : IdentifierrefRules.RMIN,
      agg ? IdentifierrefRules.AMAX : IdentifierrefRules.RMAX,
      this.identifierref,
      true,
    );
    this.spmMessage("attribute", name, this.identifierref, IdentifierrefRules.VALUESPM, loc);
    if (eqIgnoreCase(this.identifierref, "") && agg) {
      this.add(MessageType.PASSED, `Attribute "${name}" was not found or was left blank.  It is assumed that there is no content associated with this entry in the organization`, loc);
    } else if (this.idExists) {
      this.add(MessageType.PASSED, `Resource identifier "${this.identifierref}" has been found`, loc);
    } else {
      this.add(MessageType.FAILED, `Resource identifier "${this.identifierref}" could not be found and failed the referenced identifier test`, loc);
      bl = false;
    }
    return bl;
  }

  checkIsVisible(pif: string): boolean {
    const name = "isvisible";
    const loc = "ADLItem::checkStructure()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(
      this.messageClass,
      loc,
      name,
      agg ? IsvisibleRules.AMIN : IsvisibleRules.RMIN,
      agg ? IsvisibleRules.AMAX : IsvisibleRules.RMAX,
      this.isVisible,
      true,
    );
    if (eqIgnoreCase(this.isVisible, "")) {
      this.add(MessageType.PASSED, `Attribute "${name}" was not found or was left blank.  It is assumed that the default value of "true" will be used.`, loc);
    } else if (!this.vocabulary("attribute", name, this.isVisible, IsvisibleRules.VOCAB, loc)) {
      bl = false;
    }
    return bl;
  }

  checkParameters(pif: string): boolean {
    const name = "parameters";
    const loc = "ADLItem::checkParameters()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(
      this.messageClass,
      loc,
      name,
      agg ? ParametersRules.AMIN : ParametersRules.RMIN,
      agg ? ParametersRules.AMAX : ParametersRules.RMAX,
      this.parameterString,
      true,
    );
    this.spmMessage("attribute", name, this.parameterString, ParametersRules.VALUESPM, loc);
    return bl;
  }

  checkTitle(pif: string): boolean {
    const name = "title";
    const loc = "ADLItem::checkTitle()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    const bl = this.checkMultiplicityValue(this.messageClass, loc, name, agg ? TitleRules.AMIN : TitleRules.RMIN, agg ? TitleRules.AMAX : TitleRules.RMAX, this.title, false);
    this.spmMessage("element", name, this.title, TitleRules.VALUESPM, loc);
    return bl;
  }

  checkAdlcpprerequisites(pif: string): boolean {
    const name = "prerequisites";
    const loc = "ADLItem::checkAdlcpprerequisites()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    let bl = this.checkMultiplicityCount(
      this.messageClass,
      loc,
      name,
      agg ? ADLCPPrerequisitesRules.AMIN : ADLCPPrerequisitesRules.RMIN,
      agg ? ADLCPPrerequisitesRules.AMAX : ADLCPPrerequisitesRules.RMAX,
      this.prerequisitesMultiplicityUsed,
    );
    this.spmMessage("element", name, this.prerequisites, ADLCPPrerequisitesRules.VALUESPM, loc);
    bl = this.checkType(pif) && bl;
    return bl;
  }

  checkType(pif: string): boolean {
    const name = "type";
    const loc = "ADLItem::checkType()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing attribute "${name}" for minimum comformance`, loc);
    let bl = this.checkMultiplicityValue(this.messageClass, loc, name, agg ? ADLCPTypeRules.AMIN : ADLCPTypeRules.RMIN, agg ? ADLCPTypeRules.AMAX : ADLCPTypeRules.RMAX, this.type, true);
    if (eqIgnoreCase(this.type, "")) {
      this.add(MessageType.PASSED, `Element <${this.elemName}> passed the vocabulary test`, loc);
    } else if (!this.vocabulary("attribute", name, this.type, ADLCPTypeRules.VOCAB, loc)) {
      bl = false;
    }
    return bl;
  }

  checkAdlcpmaxtimeallowed(pif: string): boolean {
    const name = "maxtimeallowed";
    const loc = "ADLItem::checkAdlcpmaxtimeallowed()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    let bl = this.checkMultiplicityCount(
      this.messageClass,
      loc,
      name,
      agg ? ADLCPMaxtimeallowedRules.AMIN : ADLCPMaxtimeallowedRules.RMIN,
      agg ? ADLCPMaxtimeallowedRules.AMAX : ADLCPMaxtimeallowedRules.RMAX,
      this.maxTimeAllowedMultiplicityUsed,
    );
    this.spmMessage("element", name, this.maxTimeAllowed, ADLCPMaxtimeallowedRules.VALUESPM, loc);
    if (!eqIgnoreCase(this.maxTimeAllowed, "")) bl = this.checkTimespan(this.maxTimeAllowed) && bl;
    return bl;
  }

  checkAdlcptimelimitaction(pif: string): boolean {
    const name = "timelimitaction";
    const loc = "ADLItem::checkAdlcptimelimitaction()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    let bl = this.checkMultiplicityCount(
      this.messageClass,
      loc,
      name,
      agg ? ADLCPTimelimitactionRules.AMIN : ADLCPTimelimitactionRules.RMIN,
      agg ? ADLCPTimelimitactionRules.AMAX : ADLCPTimelimitactionRules.RMAX,
      this.timeLimitActionMultiplicityUsed,
    );
    if (!eqIgnoreCase(this.timeLimitAction, "") && !this.vocabulary("element", name, this.timeLimitAction, ADLCPTimelimitactionRules.VOCAB, loc)) bl = false;
    return bl;
  }

  checkAdlcpdatafromlms(pif: string): boolean {
    const name = "datafromlms";
    const loc = "ADLItem::checkAdlcpdatafromlms()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    const bl = this.checkMultiplicityCount(
      this.messageClass,
      loc,
      name,
      agg ? ADLCPDatafromlmsRules.AMIN : ADLCPDatafromlmsRules.RMIN,
      agg ? ADLCPDatafromlmsRules.AMAX : ADLCPDatafromlmsRules.RMAX,
      this.dataFromLMSMultiplicityUsed,
    );
    this.spmMessage("element", name, this.dataFromLMS, ADLCPDatafromlmsRules.VALUESPM, loc);
    return bl;
  }

  checkAdlcpmasteryscore(pif: string): boolean {
    const name = "masteryscore";
    const loc = "ADLItem::checkAdlcpmasteryscore()";
    const agg = eqIgnoreCase(pif, AGG);
    this.add(MessageType.INFO, `Testing element <${name}> for minimum comformance`, loc);
    const bl = this.checkMultiplicityCount(
      this.messageClass,
      loc,
      name,
      agg ? ADLCPMasteryscoreRules.AMIN : ADLCPMasteryscoreRules.RMIN,
      agg ? ADLCPMasteryscoreRules.AMAX : ADLCPMasteryscoreRules.RMAX,
      this.masteryScoreMultiplicityUsed,
    );
    this.spmMessage("element", name, this.masteryScore, ADLCPMasteryscoreRules.VALUESPM, loc);
    return bl;
  }

  checkTimespan(value: string): boolean {
    let bl = false;
    const tok = new StringTokenizer(value, ":");
    const loc = "ADLItem::checkTimespan()";
    if (tok.countTokens() === 3) {
      const hours = tok.nextToken();
      const minutes = tok.nextToken();
      const seconds = tok.nextToken();
      if (hours.length >= 2 && hours.length <= 4 && minutes.length === 2 && seconds.length <= 5) {
        try {
          const h = parseJavaInt(hours);
          const m = parseJavaInt(minutes);
          if (h >= 0 && h <= 9999 && m >= 0 && m <= 99) bl = true;
          const tok2 = new StringTokenizer(seconds, ".");
          const count = tok2.countTokens();
          const whole = tok2.nextToken(); // NoSuchElementException when seconds is all dots: not caught
          if (whole.length === 2) {
            parseJavaDouble(whole);
            bl = true;
          } else {
            bl = false;
          }
          if (count === 2 && bl) {
            const frac = tok2.nextToken();
            if (frac.length <= 2) parseJavaDouble(frac);
            bl = true;
          }
        } catch (e) {
          if (!isJava(e, "NumberFormatException")) throw e;
          bl = false;
        }
      }
    }
    if (!bl) {
      this.add(
        MessageType.FAILED,
        `The value, "${value}", of element <maxtimeallowed>  did not adhere to the timespan data type format of hhhh:mm:ss.ss and fails the data type format test`,
        loc,
      );
    } else {
      this.add(MessageType.PASSED, `The value, "${value}", of element <maxtimeallowed> passed the data type format test`, loc);
    }
    return bl;
  }

  getMetadata(): (ADLMetadata | null)[] {
    const out: (ADLMetadata | null)[] = [this.adlMetadata];
    for (const it of this.itemList) out.push(...it.getMetadata());
    return out;
  }
}
