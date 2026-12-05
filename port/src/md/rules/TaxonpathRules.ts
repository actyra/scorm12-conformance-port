/**
 * org.adl.testsuite.metadata.rules.TaxonpathRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - verifyAssetMandatory returns false (no mandatory sub-elements) and writes nothing
 *   - only the first <source> is tested; with more than one only the multiplicity FAILED is written. The
 *     `n > 1` / `n == 1` branches have no else (the count is never 0 there)
 *   - the <taxon> multiplicity uses getTaxonMultiplicityUsed, which counts the <taxon> children and,
 *     recursively, the <taxon> children of each <taxon> (a <taxon> under any other element is not reached)
 *     into a counter on the object that is never reset; it is called once per TaxonpathRules (at the first
 *     <taxon>), so the count is every <taxon> in the chain, not just the top level
 *   - every top-level <taxon> is verified; verifyTaxon (public, as in Java) recurses into nested <taxon>
 *     elements, and for those it writes "Testing element <elemNum>.2 <taxon>..." under the location
 *     "TaxonpathRules::verifyAssetOptional()" and recurses with this.elemNum + ".2", not with its own
 *     element number, so nested taxons never get a deeper number; its found-flags are local to each call,
 *     so that INFO is written once per nesting parent
 *   - inside verifyTaxon only the first <id> and the first <entry> per <taxon> are tested
 *   - verifyId's PASSED text "Character length for element  <id>" has two spaces and no element number
 *   - verifyTaxon clears optionalNotUsed too
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped (the TAXONCOUNT debug print only reads n2).
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes, isTextOrCdata } from "../util.ts";

export class TaxonpathRules extends MetadataUtil {
  private elemNum: string;
  private taxonpathNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.taxonpathNode = node;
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
    for (const node of childNodes(this.taxonpathNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "source")) {
        if (!bl3) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TaxonpathRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <source>...");
          this.setMessage(MessageType.INFO, "TaxonpathRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <source> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.taxonpathNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "TaxonpathRules::verifyAssetOptional()", "More than 1 <source> element was found .. 0 or 1 allowed");
            bl = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "TaxonpathRules::verifyAssetOptional()", "0 or 1 <source> element was found");
            if (!this.verifySource(node as Element, this.elemNum + ".1")) {
              bl = false;
            }
          }
          bl3 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "taxon")) continue;
      if (!bl4) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "TaxonpathRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <taxon>...");
        this.setMessage(MessageType.INFO, "TaxonpathRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <taxon> for " + "multiplicity...");
        n2 = this.getTaxonMultiplicityUsed(this.taxonpathNode, string);
        if (n2 > 15) {
          this.setMessage(MessageType.WARNING, "TaxonpathRules::verifyAssetOptional()", "More than 15 <taxon> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "TaxonpathRules::verifyAssetOptional()", "15 or less <taxon> elements were found");
        }
        bl4 = true;
      }
      if (!this.verifyTaxon(node as Element, this.elemNum + ".2")) {
        bl2 = false;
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

  private verifySource(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<source>", string, 1000);
    return bl;
  }

  verifyTaxon(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    let bl5 = false;
    let bl6 = true;
    for (const node2 of childNodes(node)) {
      let n: number;
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "id")) {
        if (!bl3) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TaxonpathRules::verifyTaxon()", "Testing element " + string + ".1 <id>...");
          this.setMessage(MessageType.INFO, "TaxonpathRules::verifyTaxon()", "Testing element " + string + ".1 <id> for multiplicity...");
          n = this.getMultiplicityUsed(node, string2);
          if (n > 1) {
            this.setMessage(MessageType.FAILED, "TaxonpathRules::verifyTaxon()", "More than 1 <id> element was found .. 0 or 1 allowed");
            bl = false;
          } else if (n === 1) {
            this.setMessage(MessageType.PASSED, "TaxonpathRules::verifyTaxon()", "0 or 1 <id> element was found");
            if (!this.verifyId(node2 as Element, string + ".1")) {
              bl = false;
            }
          }
          bl3 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string2, "entry")) {
        if (!bl4) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TaxonpathRules::verifyTaxon()", "Testing element " + string + ".2 <entry>...");
          this.setMessage(MessageType.INFO, "TaxonpathRules::verifyTaxon()", "Testing element " + string + ".2 <entry> for multiplicity...");
          n = this.getMultiplicityUsed(node, string2);
          if (n > 1) {
            this.setMessage(MessageType.FAILED, "TaxonpathRules::verifyTaxon()", "More than 1 <entry> element was found .. 0 or 1 allowed");
            bl2 = false;
          } else if (n === 1) {
            this.setMessage(MessageType.PASSED, "TaxonpathRules::verifyTaxon()", "0 or 1 <entry> element was found");
            if (!this.verifyEntry(node2 as Element, string + ".2")) {
              bl2 = false;
            }
          }
          bl4 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string2, "taxon")) continue;
      if (!bl5) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "TaxonpathRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <taxon>...");
        bl5 = true;
      }
      if (!this.verifyTaxon(node2 as Element, this.elemNum + ".2")) {
        bl6 = false;
      }
      this.optionalNotUsed = false;
    }
    return bl && bl2 && bl6;
  }

  private verifyId(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 100;
    const nodeList = childNodes(node);
    // nodeList != null: getChildNodes() never answers null
    for (const node2 of nodeList) {
      if (!isTextOrCdata(node2)) continue;
      ++n;
    }
    if (n === 0) {
      bl = false;
      this.setMessage(MessageType.FAILED, "TaxonpathRules::verifyId()", "No data was found in element <id> and fails the minimum character length test");
    } else if (n === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        this.setMessage(MessageType.INFO, "TaxonpathRules::verifyId()", "Testing text of element " + string + " <id> for character length...");
        string2 = this.getTaggedData(node);
        if (string2.length > n2) {
          this.setMessage(MessageType.WARNING, "TaxonpathRules::verifyId()", "The text contained in element " + string + " <id> is greater than " + n2);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "TaxonpathRules::verifyId()", "No text was found in element " + string + " <id> and fails the minimum character " + "length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "TaxonpathRules::verifyId()", "Character length for element  <id> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "TaxonpathRules::verifyId()", "Too many text strings were found in <id> and fails the test");
    }
    return bl;
  }

  private verifyEntry(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<entry>", string, 500);
    return bl;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
