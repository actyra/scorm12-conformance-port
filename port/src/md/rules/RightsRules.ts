/**
 * org.adl.testsuite.metadata.rules.RightsRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - verifyAssetMandatory tests only the FIRST <cost> and the FIRST <copyrightandotherrestrictions>; later
 *     ones are skipped without a message, and with more than one only the multiplicity FAILED is written
 *   - verifyAssetOptional writes the multiplicity message once and tests only the first <description>
 *   - every multiplicity branch is `n > 1` / `n == 1` with no else; the count can never be 0 there (the
 *     element being looked at is one of them), so there is no message for 0
 *   - the <description> "More than 1" FAILED location is "GeneralRulesRules::verifyAssetOptional()"
 *   - <cost> and <copyrightandotherrestrictions> are restricted vocabularies (yes / no, case-sensitive)
 *   - optionalNotUsed is cleared by every <description>, including ones not tested
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped.
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes } from "../util.ts";

export class RightsRules extends MetadataUtil {
  private elemNum: string;
  private rightsNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.rightsNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    for (const node of childNodes(this.rightsNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "cost")) {
        if (bl3) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "RightsRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <cost>...");
        this.setMessage(MessageType.INFO, "RightsRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <cost> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.rightsNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "RightsRules::verifyAssetMandatory()", "More than 1 <cost> element was found .. 1 and only 1 allowed");
          bl = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "RightsRules::verifyAssetMandatory()", "1 and only 1 <cost> element was found");
          if (!this.verifyCost(node as Element)) {
            bl = false;
          }
        }
        bl3 = true;
        continue;
      }
      if (!eqIgnoreCase(string, "copyrightandotherrestrictions") || bl4) continue;
      this.setMessage(MessageType.OTHER, "", "");
      this.setMessage(MessageType.INFO, "RightsRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <copyrightandotherrestrictions>...");
      this.setMessage(MessageType.INFO, "RightsRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <copyrightandotherrestrictions> for " + "multiplicity...");
      n2 = this.getMultiplicityUsed(this.rightsNode, string);
      if (n2 > 1) {
        this.setMessage(MessageType.FAILED, "RightsRules::verifyAssetMandatory()", "More than 1 <copyrightandotherrestrictions> element was found .. 1 and only 1 allowed");
        bl2 = false;
      } else if (n2 === 1) {
        this.setMessage(MessageType.PASSED, "RightsRules::verifyAssetMandatory()", "1 and only 1 <copyrightandotherrestrictions> element was found");
        if (!this.verifyCopyrightandotherrestrictions(node as Element)) {
          bl2 = false;
        }
      }
      bl4 = true;
    }
    if (!bl3) {
      this.setMessage(MessageType.INFO, "RightsRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <cost> for " + "multiplicity...");
      this.setMessage(MessageType.FAILED, "RightsRules::verifyAssetMandatory()", "Element " + this.elemNum + ".1 <cost> was not found and " + "must appear 1 and only 1 time");
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "RightsRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <copyrightandotherrestrictions> for multiplicity...");
      this.setMessage(MessageType.FAILED, "RightsRules::verifyAssetMandatory()", "Element " + this.elemNum + ".2 <copyrightandotherrestrictions> was not found and " + "must appear 1 and only 1 time");
    }
    return bl && bl2 && bl3 && bl4;
  }

  verifyScoMandatory(): boolean {
    return this.verifyAssetMandatory();
  }

  verifyCaMandatory(): boolean {
    return this.verifyScoMandatory();
  }

  verifyAssetOptional(): boolean {
    let bl = true;
    let bl2 = false;
    for (const node of childNodes(this.rightsNode)) {
      let string: string;
      if (node.nodeType !== ELEMENT_NODE || !eqIgnoreCase((string = (node as Element).localName), "description")) continue;
      if (!bl2) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "RightsRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <description>...");
        this.setMessage(MessageType.INFO, "RightsRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <description> for multiplicity...");
        const n = this.getMultiplicityUsed(this.rightsNode, string);
        if (n > 1) {
          this.setMessage(MessageType.FAILED, "GeneralRulesRules::verifyAssetOptional()", "More than 1 <description> element was found .. 0 or 1 allowed");
          bl = false;
        } else if (n === 1) {
          this.setMessage(MessageType.PASSED, "RightsRules::verifyAssetOptional()", "0 or 1 <description> element was found");
          if (!this.verifyDescription(node as Element, this.elemNum + ".3")) {
            bl = false;
          }
        }
        bl2 = true;
      }
      this.optionalNotUsed = false;
    }
    return bl;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyCost(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabCost();
    const bl = this.verifyVocabulary(node, vector, "cost", bl2);
    return bl;
  }

  private verifyCopyrightandotherrestrictions(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabCopyrightandotherrestrictions();
    const bl = this.verifyVocabulary(node, vector, "copyrightandotherrestrictions", bl2);
    return bl;
  }

  private verifyDescription(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<description>", string, 1000);
    return bl;
  }

  private buildVocabCost(): string[] {
    const vector: string[] = [];
    vector.push("yes");
    vector.push("no");
    return vector;
  }

  private buildVocabCopyrightandotherrestrictions(): string[] {
    const vector: string[] = [];
    vector.push("yes");
    vector.push("no");
    return vector;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
