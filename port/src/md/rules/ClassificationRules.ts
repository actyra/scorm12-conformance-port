/**
 * org.adl.testsuite.metadata.rules.ClassificationRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - the three profiles differ: verifyAssetMandatory returns false and writes nothing; verifyScoMandatory
 *     has its own body (purpose, description, keyword; no taxonpath) and verifyCaMandatory delegates to it;
 *     verifyAssetOptional tests purpose, taxonpath, description and keyword; verifyScoOptional tests
 *     taxonpath only (through TaxonpathRules.verifyScoOptional) and verifyCaOptional delegates to it
 *   - verifyScoMandatory tests only the FIRST <purpose> and the FIRST <description> (later ones are skipped
 *     without a message) but every <keyword>; its missing-element FAILED messages say "must appear 1 and
 *     only 1 time" for <purpose> and <description> even though the multiplicity messages say "0 or 1"
 *   - several "More than 1" FAILED locations name AnnotationRules:: (copied text in the original), and the
 *     <keyword> multiplicity INFO reads "Testing element element"
 *   - the `n > 1` / `n == 1` branches have no else (the count is never 0 there)
 *   - <purpose> is a best-practice vocabulary (restricted = false), case-sensitive
 *   - verifyDescription allows 2000 characters, verifyKeyword 1000
 *   - every <taxonpath> gets its own TaxonpathRules (so the never-reset taxon counter starts at 0 for each)
 *   - optionalNotUsed is cleared by every optional element, including ones not tested; verifyScoMandatory
 *     does not touch it
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped.
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes } from "../util.ts";
import { TaxonpathRules } from "./TaxonpathRules.ts";

export class ClassificationRules extends MetadataUtil {
  private elemNum: string;
  private classificationNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.classificationNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    return false;
  }

  verifyScoMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    let bl6 = false;
    for (const node of childNodes(this.classificationNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "purpose")) {
        if (bl4) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".1 <purpose>...");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".1 <purpose> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.classificationNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "AnnotationRules::verifyScoMandatory()", "More than 1 <purpose> element was found .. 0 or 1 allowed");
          bl = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "ClassificationRules::verifyScoMandatory()", "0 or 1 <purpose> element was found");
          if (!this.verifyPurpose(node as Element)) {
            bl = false;
          }
        }
        bl4 = true;
        continue;
      }
      if (eqIgnoreCase(string, "description")) {
        if (bl5) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".3 <description>...");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".3 <description> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.classificationNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "AnnotationRules::verifyScoMandatory()", "More than 1 <description> element was found .. 0 or 1 allowed");
          bl2 = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "ClassificationRules::verifyScoMandatory()", "0 or 1 <description> element was found");
          if (!this.verifyDescription(node as Element, this.elemNum + ".3")) {
            bl2 = false;
          }
        }
        bl5 = true;
        continue;
      }
      if (!eqIgnoreCase(string, "keyword")) continue;
      if (!bl6) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".4 <keyword>...");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element element " + this.elemNum + ".4 <keyword> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.classificationNode, string);
        if (n2 > 40) {
          this.setMessage(MessageType.WARNING, "ClassificationRules::verifyScoMandatory()", "More than 40 <keyword> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "ClassificationRules::verifyScoMandatory()", "40 or less <keyword> elements were found");
        }
        bl6 = true;
      }
      if (this.verifyKeyword(node as Element, this.elemNum + ".4")) continue;
      bl3 = false;
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".1 <purpose> for multiplicity...");
      this.setMessage(MessageType.FAILED, "ClassificationRules::verifyScoMandatory()", "Element " + this.elemNum + ".1 <purpose> was not found and " + "must appear 1 and only 1 time");
    }
    if (!bl5) {
      this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".3 <description> for multiplicity...");
      this.setMessage(MessageType.FAILED, "ClassificationRules::verifyScoMandatory()", "Element " + this.elemNum + ".3 <description> was not found and " + "must appear 1 and only 1 time");
    }
    if (!bl6) {
      this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".4 <keyword> for " + "multiplicity...");
      this.setMessage(MessageType.FAILED, "ClassificationRules::verifyScoMandatory()", "Element " + this.elemNum + ".4 <keyword> was not found and " + "must appear 1 or more times");
    }
    return bl && bl2 && bl3 && bl4 && bl5 && bl6;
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
    let bl9 = true;
    for (const node of childNodes(this.classificationNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "purpose")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <purpose>...");
          this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <purpose> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.classificationNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "AnnotationRules::verifyAssetOptional()", "More than 1 <purpose> element was found .. 0 or 1 allowed");
            bl = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "ClassificationRules::verifyAssetOptional()", "0 or 1 <purpose> element was found");
            if (!this.verifyPurpose(node as Element)) {
              bl = false;
            }
          }
          bl5 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "taxonpath")) {
        let taxonpathRules: TaxonpathRules;
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <taxonpath>...");
          this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <taxonpath> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.classificationNode, string);
          if (n2 > 15) {
            this.setMessage(MessageType.WARNING, "ClassificationRules::verifyAssetOptional()", "More than 15 <taxonpath> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "ClassificationRules::verifyAssetOptional()", "15 or less <taxonpath> elements were found");
          }
          bl6 = true;
        }
        if (!(bl9 = (taxonpathRules = new TaxonpathRules(node as Element, this.elemNum + ".2")).verifyAssetOptional())) {
          bl2 = false;
        }
        this.appendMessages(taxonpathRules.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "description")) {
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <description>...");
          this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <description> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.classificationNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "AnnotationRules::verifyAssetOptional()", "More than 1 <description> element was found .. 0 or 1 allowed");
            bl3 = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "ClassificationRules::verifyAssetOptional()", "0 or 1 <description> element was found");
            if (!this.verifyDescription(node as Element, this.elemNum + ".3")) {
              bl3 = false;
            }
          }
          bl7 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "keyword")) continue;
      if (!bl8) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <keyword>...");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyAssetOptional()", "Testing element element " + this.elemNum + ".4 <keyword> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.classificationNode, string);
        if (n2 > 40) {
          this.setMessage(MessageType.WARNING, "ClassificationRules::verifyAssetOptional()", "More than 40 <keyword> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "ClassificationRules::verifyAssetOptional()", "40 or less <keyword> elements were found");
        }
        bl8 = true;
      }
      if (!this.verifyKeyword(node as Element, this.elemNum + ".4")) {
        bl4 = false;
      }
      this.optionalNotUsed = false;
    }
    void bl9;
    return bl && bl2 && bl3 && bl4;
  }

  verifyScoOptional(): boolean {
    let bl = true;
    let bl2 = false;
    let bl3 = true;
    for (const node of childNodes(this.classificationNode)) {
      let taxonpathRules: TaxonpathRules;
      let string: string;
      if (node.nodeType !== ELEMENT_NODE || !eqIgnoreCase((string = (node as Element).localName), "taxonpath")) continue;
      if (!bl2) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoOptional()", "Testing element " + this.elemNum + ".2 <taxonpath>...");
        this.setMessage(MessageType.INFO, "ClassificationRules::verifyScoOptional()", "Testing element " + this.elemNum + ".2 <taxonpath> for multiplicity...");
        const n = this.getMultiplicityUsed(this.classificationNode, string);
        if (n > 15) {
          this.setMessage(MessageType.WARNING, "ClassificationRules::verifyScoOptional()", "More than 15 <taxonpath> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "ClassificationRules::verifyScoOptional()", "15 or less <taxonpath> elements were found");
        }
        bl2 = true;
      }
      if (!(bl3 = (taxonpathRules = new TaxonpathRules(node as Element, this.elemNum + ".2")).verifyScoOptional())) {
        bl = false;
      }
      this.appendMessages(taxonpathRules.getMessages());
      this.optionalNotUsed = false;
    }
    void bl3;
    return bl;
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyPurpose(node: Element): boolean {
    const bl2 = false;
    const vector = this.buildVocabPurpose();
    const bl = this.verifyVocabulary(node, vector, "purpose", bl2);
    return bl;
  }

  private verifyDescription(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<description>", string, 2000);
    return bl;
  }

  private verifyKeyword(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<keyword>", string, 1000);
    return bl;
  }

  private buildVocabPurpose(): string[] {
    const vector: string[] = [];
    vector.push("Discipline");
    vector.push("Idea");
    vector.push("Prerequisite");
    vector.push("Educational Objective");
    vector.push("Accessibility Restrictions");
    vector.push("Educational Level");
    vector.push("Skill Level");
    vector.push("Security Level");
    return vector;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
