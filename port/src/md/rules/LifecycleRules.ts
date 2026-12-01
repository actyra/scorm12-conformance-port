/**
 * org.adl.testsuite.metadata.rules.LifecycleRules, ported exactly.
 *
 * Quirks kept:
 *   - verifyAssetMandatory returns false and says nothing (<lifecycle> has no mandatory sub-elements for
 *     an asset); LomRules never calls it
 *   - verifyScoMandatory tests only the first <version>; its count messages carry the location
 *     "LifecycleRules::verifyAssetOptional()" and say "0 or 1 <version>" although the not-found message
 *     says it "must appear 1 and only 1 time"
 *   - <status> multiplicity always PASSES "existed 1 and only 1 time" whatever the count, and every
 *     <status> is tested against the vocabulary (restricted)
 *   - verifyAssetOptional tests only the first <version> (later ones are skipped silently) and every
 *     <contribute> with a new ContributeRules (verifyAssetOptionalLifecycle)
 *   - verifyScoOptional tests only <contribute>; optionalNotUsed is cleared only by a <contribute>
 *     (verifyAssetOptional also clears it on <contribute> only, and LomRules ignores it on that path)
 *   - getMultiplicityUsed compares names case-insensitively
 */
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { childNodes, MetadataUtil } from "../util.ts";
import { ContributeRules } from "./ContributeRules.ts";

export class LifecycleRules extends MetadataUtil {
  private elemNum: string;
  private lifecycleNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.lifecycleNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    return false;
  }

  verifyScoMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    for (const node of childNodes(this.lifecycleNode)) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "version")) {
        if (!bl3) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".1 <version>...");
          this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".1 <version> for multiplicity...");
          const n2 = this.getMultiplicityUsed(this.lifecycleNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "LifecycleRules::verifyAssetOptional()", "More than 1 <version> element was found .. 0 or 1 allowed");
            bl = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "LifecycleRules::verifyAssetOptional()", "0 or 1 <version> element was found");
            if (!this.verifyVersion(node as Element, this.elemNum + ".1")) {
              bl = false;
            }
          }
        }
        bl3 = true;
        continue;
      }
      if (!eqIgnoreCase(string, "status")) continue;
      if (!bl4) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".2 <status>...");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".2 <status> for multiplicity...");
        this.setMessage(MessageType.PASSED, "LifecycleRules::verifyScoMandatory()", "Element " + this.elemNum + ".2 <status> existed 1 and only 1 time");
        bl4 = true;
      }
      if (this.verifyStatus(node as Element)) continue;
      bl2 = false;
    }
    if (!bl3) {
      this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".1 <version> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LifecycleRules::verifyScoMandatory()", "Element " + this.elemNum + ".1 <version> was not found and " + "must appear 1 and only 1 time");
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".2 <status> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LifecycleRules::verifyScoMandatory()", "Element " + this.elemNum + ".2 <status> was not found and " + "must appear 1 and only 1 time");
    }
    return bl && bl2 && bl3 && bl4;
  }

  verifyCaMandatory(): boolean {
    return this.verifyScoMandatory();
  }

  verifyAssetOptional(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    let bl6 = false;
    let bl7 = true;
    for (const node of childNodes(this.lifecycleNode)) {
      let contributeRules: ContributeRules;
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "version")) {
        if (bl4) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <version>...");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <version> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.lifecycleNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "LifecycleRules::verifyAssetOptional()", "More than 1 <version> element was found .. 0 or 1 allowed");
          bl = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "LifecycleRules::verifyAssetOptional()", "0 or 1 <version> element was found");
          if (!this.verifyVersion(node as Element, this.elemNum + ".1")) {
            bl = false;
          }
        }
        bl4 = true;
        continue;
      }
      if (eqIgnoreCase(string, "status")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LifecycleRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <status>...");
          this.setMessage(MessageType.INFO, "LifecycleRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <status> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LifecycleRules::verifyAssetOptional()", "Element " + this.elemNum + ".2 <status> existed 1 and only 1 time");
          bl5 = true;
        }
        if (this.verifyStatus(node as Element)) continue;
        bl2 = false;
        continue;
      }
      if (!eqIgnoreCase(string, "contribute")) continue;
      if (!bl6) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <contribute>...");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <contribute> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.lifecycleNode, string);
        if (n2 > 30) {
          this.setMessage(MessageType.WARNING, "LifecycleRules::verifyAssetOptional()", "More than 30 <contribute> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "LifecycleRules::verifyAssetOptional()", "30 or less <contribute> elements were found");
        }
        bl6 = true;
      }
      if (!(bl7 = (contributeRules = new ContributeRules(node as Element, this.elemNum + ".3")).verifyAssetOptionalLifecycle())) {
        bl3 = false;
      }
      this.appendMessages(contributeRules.getMessages());
      this.optionalNotUsed = false;
    }
    void bl7;
    return bl && bl2 && bl3;
  }

  verifyScoOptional(): boolean {
    let bl = true;
    let bl2 = false;
    let bl3 = true;
    for (const node of childNodes(this.lifecycleNode)) {
      let contributeRules: ContributeRules;
      let string: string;
      if (node.nodeType !== ELEMENT_NODE || !eqIgnoreCase((string = (node as Element).localName), "contribute")) continue;
      if (!bl2) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoOptional()", "Testing element " + this.elemNum + ".3 <contribute>...");
        this.setMessage(MessageType.INFO, "LifecycleRules::verifyScoOptional()", "Testing element " + this.elemNum + ".3 <contribute> for multiplicity...");
        const n = this.getMultiplicityUsed(this.lifecycleNode, string);
        if (n > 30) {
          this.setMessage(MessageType.WARNING, "LifecycleRules::verifyScoOptional()", "More than 30 <contribute> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "LifecycleRules::verifyScoOptional()", "30 or less <contribute> elements were found");
        }
        bl2 = true;
      }
      if (!(bl3 = (contributeRules = new ContributeRules(node as Element, this.elemNum + ".3")).verifyAssetOptionalLifecycle())) {
        bl = false;
      }
      this.appendMessages(contributeRules.getMessages());
      this.optionalNotUsed = false;
    }
    void bl3;
    return bl;
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyVersion(node: Element, string: string): boolean {
    let bl = true;
    bl = this.verifyLangstring(node, "<version>", string, 50);
    return bl;
  }

  private verifyStatus(node: Element): boolean {
    let bl = true;
    const bl2 = true;
    const vector = this.buildVocabStatus();
    bl = this.verifyVocabulary(node, vector, "status", bl2);
    return bl;
  }

  private buildVocabStatus(): string[] {
    const vector: string[] = [];
    vector.push("Draft");
    vector.push("Final");
    vector.push("Revised");
    vector.push("Unavailable");
    return vector;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
