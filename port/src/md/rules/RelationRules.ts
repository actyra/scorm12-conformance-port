/**
 * org.adl.testsuite.metadata.rules.RelationRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - verifyAssetMandatory returns false (no mandatory sub-elements) and writes nothing
 *   - only the first <kind> and the first <resource> are tested; with more than one only the multiplicity
 *     FAILED is written. The `n > 1` / `n == 1` branches have no else (the count is never 0 there)
 *   - <kind> is a best-practice vocabulary (restricted = false), case-sensitive
 *   - verifyResource (public, as in Java) tests only the first <description> (later ones are skipped
 *     without a message); writes INFO + FAILED for EVERY <identifier>, with "7.2" / "7.2.1" written
 *     whatever the element number; and runs CatalogentryRules.verifyAssetOptional on EVERY <catalogentry>
 *     (the "10 or less" / "More than 10" message once, at the first)
 *   - verifyResource's result is bl && bl5 && bl2: an <identifier> anywhere fails it
 *   - optionalNotUsed is cleared by every <kind> and <resource>, including ones not tested
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped.
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes } from "../util.ts";
import { CatalogentryRules } from "./CatalogentryRules.ts";

export class RelationRules extends MetadataUtil {
  private elemNum: string;
  private relationNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.relationNode = node;
    this.elemNum = string;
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
    let bl3 = false;
    let bl4 = false;
    for (const node of childNodes(this.relationNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "kind")) {
        if (!bl3) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "RelationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <kind>...");
          this.setMessage(MessageType.INFO, "RelationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <kind> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.relationNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "RelationRules::verifyAssetOptional()", "More than 1 <kind> element was found .. 0 or 1 allowed");
            bl = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "RelationRules::verifyAssetOptional()", "0 or 1 <kind> element was found");
            if (!this.verifyKind(node as Element)) {
              bl = false;
            }
          }
          bl3 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "resource")) continue;
      if (!bl4) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "RelationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <resource>...");
        this.setMessage(MessageType.INFO, "RelationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <resource> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.relationNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "RelationRules::verifyAssetOptional()", "More than 1 <resource> element was found .. 0 or 1 allowed");
          bl2 = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "RelationRules::verifyAssetOptional()", "0 or 1 <resource> element was found");
          if (!this.verifyResource(node as Element, this.elemNum + ".2")) {
            bl2 = false;
          }
        }
        bl4 = true;
      }
      this.optionalNotUsed = false;
    }
    return bl && bl2;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyKind(node: Element): boolean {
    const bl2 = false;
    const vector = this.buildVocabKind();
    const bl = this.verifyVocabulary(node, vector, "kind", bl2);
    return bl;
  }

  verifyResource(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = true;
    let bl6 = false;
    for (const node2 of childNodes(node)) {
      let catalogentryRules: CatalogentryRules;
      let n: number;
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "description")) {
        if (bl4) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "RelationRules::verifyResource()", "Testing element " + string + ".2 <description>...");
        this.setMessage(MessageType.INFO, "RelationRules::verifyResource()", "Testing element " + string + ".2 <description> for multiplicity...");
        n = this.getMultiplicityUsed(node, string2);
        if (n > 1) {
          this.setMessage(MessageType.FAILED, "RelationRules::verifyResource()", "More than 1 <description> element was found .. 0 or 1 allowed");
          bl = false;
        } else if (n === 1) {
          this.setMessage(MessageType.PASSED, "RelationRules::verifyResource()", "0 or 1 <description> element was found");
          if (!this.verifyDescription(node2 as Element, string + ".2")) {
            bl = false;
          }
        }
        bl4 = true;
        continue;
      }
      if (eqIgnoreCase(string2, "identifier")) {
        bl5 = false;
        this.setMessage(MessageType.INFO, "RelationRules::verifyResource()", "Testing element 7.2 <resource> for reserved element <identifier>..");
        this.setMessage(MessageType.FAILED, "RelationRules::verifyResource()", "Element 7.2.1 <identifier> was found and is a Reserved element");
        continue;
      }
      if (!eqIgnoreCase(string2, "catalogentry")) continue;
      if (!bl6) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "RelationRules::verifyResource()", "Testing element " + string + ".3 <catalogentry>...");
        this.setMessage(MessageType.INFO, "RelationRules::verifyResource()", "Testing element " + string + ".3 <catalogentry> for multiplicity...");
        n = this.getMultiplicityUsed(node, string2);
        if (n > 10) {
          this.setMessage(MessageType.WARNING, "RelationRules::verifyResource()", "More than 10 <catalogentry> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "RelationRules::verifyResource()", "10 or less <catalogentry> elements were found");
        }
        bl6 = true;
      }
      if (!(bl3 = (catalogentryRules = new CatalogentryRules(node2 as Element, string + ".3")).verifyAssetOptional())) {
        bl2 = false;
      }
      this.appendMessages(catalogentryRules.getMessages());
    }
    void bl3;
    return bl && bl5 && bl2;
  }

  private verifyDescription(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<description>", string, 1000);
    return bl;
  }

  private buildVocabKind(): string[] {
    const vector: string[] = [];
    vector.push("IsPartOf");
    vector.push("HasPart");
    vector.push("IsVersionOf");
    vector.push("HasVersion");
    vector.push("IsFormatOf");
    vector.push("HasFormat");
    vector.push("References");
    vector.push("IsReferencedBy");
    vector.push("IsBasedOn");
    vector.push("IsBasisFor");
    vector.push("Requires");
    vector.push("IsRequiredBy");
    return vector;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
