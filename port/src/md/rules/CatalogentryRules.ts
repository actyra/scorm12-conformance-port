/**
 * org.adl.testsuite.metadata.rules.CatalogentryRules, ported exactly.
 *
 * Quirks kept:
 *   - verifyAssetOptional never sets its "catalog seen" flag (bl3): every <catalog> child reruns the
 *     multiplicity block, its messages and (when there is exactly one) verifyCatalog; verifyAssetMandatory
 *     sets it and tests only the first <catalog>
 *   - only the first <entry> is tested; a second one is skipped silently (the count message says so)
 *   - getMultiplicityUsed compares names case-insensitively, so "<Catalog>" counts with "<catalog>"
 *   - verifyAssetMandatory's not-found FAILED messages carry the location "GeneralRules::verifyAssetMandatory()";
 *     the PASSED ones say "CatalogentyRules::"; verifyAssetOptional's multiplicity INFO says "LomRules::"
 *     (locations are never printed; kept for tracing)
 *   - verifyCatalog's PASSED text has two spaces: "Character length for element  <catalog> has been verified"
 *   - verifyCatalog reports one message per text/CDATA child only when there is exactly one such child;
 *     a whitespace-only text has length 0 after trim and FAILS
 *   - the "nodeList == null" test in verifyCatalog is always true (getChildNodes never returns null)
 */
import { ELEMENT_NODE, type Element, type XNode } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { childNodes, isTextOrCdata, MetadataUtil } from "../util.ts";

export class CatalogentryRules extends MetadataUtil {
  private elemNum: string;
  private catalogentryNode: Element;

  constructor(node: Element, string: string) {
    super();
    this.catalogentryNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    for (const node of childNodes(this.catalogentryNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "catalog")) {
        if (bl3) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <catalog>...");
        this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <catalog> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.catalogentryNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyAssetMandatory()", "More than 1 <catalog> element was found .. 1 and only 1 allowed");
          bl = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "CatalogentyRules::verifyAssetMandatory()", "1 and only 1 <catalog> element was found");
          if (!this.verifyCatalog(node as Element, this.elemNum + ".1")) {
            bl = false;
          }
        }
        bl3 = true;
        continue;
      }
      if (!eqIgnoreCase(string, "entry") || bl4) continue;
      this.setMessage(MessageType.OTHER, "", "");
      this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <entry>...");
      this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <entry> for multiplicity...");
      n2 = this.getMultiplicityUsed(this.catalogentryNode, string);
      if (n2 > 1) {
        this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyAssetMandatory()", "More than 1 <entry> element was found .. 1 and only 1 allowed");
        bl2 = false;
      } else if (n2 === 1) {
        this.setMessage(MessageType.PASSED, "CatalogentyRules::verifyAssetMandatory()", "1 and only 1 <entry> element was found");
        if (!this.verifyEntry(node as Element, this.elemNum + ".2")) {
          bl2 = false;
        }
      }
      bl4 = true;
    }
    if (!bl3) {
      this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <catalog> for multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetMandatory()", "Element " + this.elemNum + ".1 <catalog> was not found and " + "must appear 1 and only 1 time");
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <entry> for multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetMandatory()", "Element " + this.elemNum + ".2 <entry> was not found and " + "must appear 1 and only 1 time");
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
    let bl2 = true;
    const bl3 = false; // never set: every <catalog> is tested
    let bl4 = false;
    for (const node of childNodes(this.catalogentryNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "catalog")) {
        if (bl3) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <catalog>...");
        this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <catalog> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.catalogentryNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyAssetOptional()", "More than 1 <catalog> element was found .. 1 and only 1 allowed");
          bl = false;
          continue;
        }
        if (n2 !== 1) continue;
        this.setMessage(MessageType.PASSED, "CatalogentyRules::verifyAssetOptional()", "1 and only 1 <catalog> element was found");
        if (this.verifyCatalog(node as Element, this.elemNum + ".1")) continue;
        bl = false;
        continue;
      }
      if (!eqIgnoreCase(string, "entry") || bl4) continue;
      this.setMessage(MessageType.OTHER, "", "");
      this.setMessage(MessageType.INFO, "CatalogentryRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <entry>...");
      this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <entry> for multiplicity...");
      n2 = this.getMultiplicityUsed(this.catalogentryNode, string);
      if (n2 > 1) {
        this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyAssetOptional()", "More than 1 <entry> element was found .. 1 and only 1 allowed");
        bl2 = false;
      } else if (n2 === 1) {
        this.setMessage(MessageType.PASSED, "CatalogentyRules::verifyAssetOptional()", "1 and only 1 <entry> element was found");
        if (!this.verifyEntry(node as Element, this.elemNum + ".2")) {
          bl2 = false;
        }
      }
      bl4 = true;
    }
    return bl && bl2;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyCatalog(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 1000;
    const nodeList: XNode[] | null = childNodes(node);
    if (nodeList !== null) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        ++n;
      }
      if (n === 0) {
        bl = false;
        this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyCatalog()", "No data was found in element <catalog> and fails the minimum character length test");
      } else if (n === 1) {
        for (const node2 of nodeList) {
          if (!isTextOrCdata(node2)) continue;
          this.setMessage(MessageType.INFO, "CatalogentryRules::verifyCatalog()", "Testing element " + string + " <catalog> " + "for character length...");
          string2 = this.getTaggedData(node);
          if (string2.length > n2) {
            this.setMessage(MessageType.WARNING, "CatalogentryRules::verifyCatalog()", "The text contained in element " + string + " <catalog> is greater than " + n2);
            continue;
          }
          if (string2.length < 1) {
            bl = false;
            this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyCatalog()", "No text was found in element " + string + " <catalog> and fails the minimum " + "character length test");
            continue;
          }
          this.setMessage(MessageType.PASSED, "CatalogentryRules::verifyCatalog()", "Character length for element  <catalog> has been verified");
        }
      } else {
        bl = false;
        this.setMessage(MessageType.FAILED, "CatalogentryRules::verifyCatalog()", "Too many text strings were found in <catalog> and fails the test");
      }
    }
    return bl;
  }

  private verifyEntry(node: Element, string: string): boolean {
    let bl = true;
    bl = this.verifyLangstring(node, "<entry>", string, 1000);
    return bl;
  }
}
