/**
 * org.adl.testsuite.metadata.rules.RequirementRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - the Java class declares its own private `valueOfType` and `typeNotUsed`, which shadow (do not
 *     replace) MetadataUtil's private fields of the same names. They are renamed here (ownValueOfType,
 *     ownTypeNotUsed) because TypeScript rejects a redeclared private; like the Java fields they are written
 *     and never read. verifyName reads MetadataUtil's valueOfType through getvalueOfType(), and
 *     verifyVocabulary reads MetadataUtil's typeNotUsed, which only verifyVocabulary(..., "type", ...) clears.
 *     So with two <type> elements (verifyType never runs) the <name> test still reports "No <type> element
 *     was detected"
 *   - verifyAssetMandatory returns false (no mandatory sub-elements) and writes nothing
 *   - only the first <type>, <name>, <minimumversion> and <maximumversion> is tested; with more than one,
 *     only the multiplicity FAILED is written and the element itself is not verified
 *   - <type> and <name> are best-practice vocabularies (restricted = false); the <name> vocabulary is picked
 *     by the value of <type> remembered from verifyType (equalsIgnoreCase "Operating System" / "Browser"),
 *     and when <name> comes before <type> in the document the remembered value is still "" and the "Other"
 *     list (a single " ") is used
 *   - verifyMaximumversion's PASSED text "Character length for element  <maximumversion>" has two spaces
 *     and no element number; verifyMinimumversion's has the number
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped.
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes, isTextOrCdata } from "../util.ts";

export class RequirementRules extends MetadataUtil {
  private elemNum: string;
  private requirementNode: Element;
  /** RequirementRules.valueOfType (shadows MetadataUtil.valueOfType; never read) */
  private ownValueOfType: string;
  /** RequirementRules.typeNotUsed (shadows MetadataUtil.typeNotUsed; never read) */
  private ownTypeNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.requirementNode = node;
    this.elemNum = string;
    this.ownValueOfType = "";
  }

  verifyAssetMandatory(): boolean {
    return false;
  }

  verifyScoMandatory(): boolean {
    return this.verifyAssetMandatory();
  }

  verifyCaMandatory(): boolean {
    return this.verifyScoMandatory();
  }

  verifyAssetOptional(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = false;
    let bl6 = false;
    let bl7 = false;
    let bl8 = false;
    for (const node of childNodes(this.requirementNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "type")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <type>...");
          this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <type> for " + "multiplicity...");
          n2 = this.getMultiplicityUsed(this.requirementNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "RequirementRules::verifyAssetOptional()", "More than 1 <type> element was found...0 or 1 allowed");
            bl = false;
          } else {
            this.setMessage(MessageType.PASSED, "RequirementRules::verifyAssetOptional()", "0 or 1 <type> element was found");
            if (!this.verifyType(node as Element)) {
              bl = false;
            }
          }
        }
        bl5 = true;
        this.ownTypeNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "name")) {
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <name>...");
          this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <name> for " + "multiplicity...");
          n2 = this.getMultiplicityUsed(this.requirementNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "RequirementRules::verifyAssetOptional()", "More than 1 <name> element was found...0 or 1 allowed");
            bl2 = false;
          } else {
            this.setMessage(MessageType.PASSED, "RequirementRules::verifyAssetOptional()", "0 or 1 <name> element was found");
            if (!this.verifyName(node as Element)) {
              bl2 = false;
            }
          }
        }
        bl6 = true;
        continue;
      }
      if (eqIgnoreCase(string, "minimumversion")) {
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <minimumversion>...");
          this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <minimumversion> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.requirementNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "RequirementRules::verifyAssetOptional()", "More than 1 <minimumversion> element was found...0 or 1 allowed");
            bl3 = false;
          } else {
            this.setMessage(MessageType.PASSED, "RequirementRules::verifyAssetOptional()", "0 or 1 <minimumversion> element was found");
            if (!this.verifyMinimumversion(node as Element, this.elemNum + ".3")) {
              bl3 = false;
            }
          }
        }
        bl7 = true;
        continue;
      }
      if (!eqIgnoreCase(string, "maximumversion")) continue;
      if (!bl8) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <maximumversion>...");
        this.setMessage(MessageType.INFO, "RequirementRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <maximumversion> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.requirementNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "RequirementRules::verifyAssetOptional()", "More than 1 <maximumversion> element was found...0 or 1 allowed");
          bl4 = false;
        } else {
          this.setMessage(MessageType.PASSED, "RequirementRules::verifyAssetOptional()", "0 or 1 <maximumversion> element was found");
          if (!this.verifyMaximumversion(node as Element, this.elemNum + ".4")) {
            bl4 = false;
          }
        }
      }
      bl8 = true;
    }
    void this.ownTypeNotUsed;
    void this.ownValueOfType;
    return bl && bl2 && bl3 && bl4;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyType(node: Element): boolean {
    const bl2 = false;
    const vector = this.buildVocabType();
    const bl = this.verifyVocabulary(node, vector, "type", bl2);
    return bl;
  }

  private verifyName(node: Element): boolean {
    const bl2 = false;
    let vector: string[] = [];
    const string = this.getvalueOfType();
    vector = eqIgnoreCase(string, "Operating System") ? this.buildVocabNameOS() : eqIgnoreCase(string, "Browser") ? this.buildVocabNameBrowser() : this.buildVocabNameOther();
    const bl = this.verifyVocabulary(node, vector, "name", bl2);
    return bl;
  }

  private verifyMinimumversion(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 30;
    const nodeList = childNodes(node);
    // nodeList != null: getChildNodes() never answers null
    for (const node2 of nodeList) {
      if (!isTextOrCdata(node2)) continue;
      ++n;
    }
    if (n === 0) {
      bl = false;
      this.setMessage(MessageType.FAILED, "RequirementRules::verifyMinimumversion()", "No data was found in element <minimumversion> and fails the minimum character length test");
    } else if (n === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        this.setMessage(MessageType.INFO, "RequirementRules::verifyMinimumversion()", "Testing text of element " + string + " <minimumversion> for character length...");
        string2 = this.getTaggedData(node);
        if (string2.length > n2) {
          this.setMessage(MessageType.WARNING, "RequirementRules::verifyMinimumversion()", "The text contained in element " + string + " <minimumversion> is greater than " + n2);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "RequirementRules::verifyMinimumversion()", "No text was found in element " + string + " <minimumversion> and fails the minimum " + "character length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "RequirementRules::verifyMinimumversion()", "Character length for element " + string + " <minimumversion> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "RequirementRules::verifyMinimumversion()", "Too many text strings were found in <minimumversion> and fails the test");
    }
    return bl;
  }

  private verifyMaximumversion(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 30;
    const nodeList = childNodes(node);
    for (const node2 of nodeList) {
      if (!isTextOrCdata(node2)) continue;
      ++n;
    }
    if (n === 0) {
      bl = false;
      this.setMessage(MessageType.FAILED, "RequirementRules::verifyMaximumversion()", "No data was found in element <maximumversion> and fails the minimum character length test");
    } else if (n === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        this.setMessage(MessageType.INFO, "RequirementRules::verifyMaximumversion()", "Testing text of element " + string + " <maximumversion> for character length...");
        string2 = this.getTaggedData(node);
        if (string2.length > n2) {
          this.setMessage(MessageType.WARNING, "RequirementRules::verifyMaximumversion()", "The text contained in element " + string + " <maximumversion> is greater than " + n2);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "RequirementRules::verifyMaximumversion()", "No text was found in element " + string + " <maximumversion> and fails the minimum " + "character length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "RequirementRules::verifyMaximumversion()", "Character length for element  <maximumversion> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "RequirementRules::verifyMaximumversion()", "Too many text strings were found in <maximumversion> and fails the test");
    }
    return bl;
  }

  private buildVocabType(): string[] {
    const vector: string[] = [];
    vector.push("Operating System");
    vector.push("Browser");
    return vector;
  }

  private buildVocabNameOS(): string[] {
    const vector: string[] = [];
    vector.push("PC-DOS");
    vector.push("MS-Windows");
    vector.push("MacOS");
    vector.push("Unix");
    vector.push("Multi-OS");
    vector.push("Other");
    vector.push("None");
    return vector;
  }

  private buildVocabNameBrowser(): string[] {
    const vector: string[] = [];
    vector.push("Any");
    vector.push("Netscape Communicator");
    vector.push("Microsoft Internet Explorer");
    vector.push("Opera");
    return vector;
  }

  private buildVocabNameOther(): string[] {
    const vector: string[] = [];
    vector.push(" ");
    return vector;
  }
}
