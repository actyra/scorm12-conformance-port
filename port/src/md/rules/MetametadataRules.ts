/**
 * org.adl.testsuite.metadata.rules.MetametadataRules, ported exactly.
 *
 * Quirks kept:
 *   - the reserved-element check for <identifier> runs in both verifyAssetMandatory and
 *     verifyAssetOptional, once per <identifier>, with slightly different text ("Reserved  element" with
 *     two spaces in the mandatory one; "reserved  element <identifier>.." in the optional INFO)
 *   - verifyAssetMandatory's DebugIndicator verdict leaves out bl3, but the returned one includes it
 *   - every <metadatascheme> is tested, each by itself (the multiplicity messages come once, at the first)
 *   - verifyAssetOptional: only the first <language> is tested, and it is passed elemNum + ".2" (the
 *     element is .5), so its messages name 3.2; a <language> count of 0 (unreachable) or 1 PASSES
 *     "0 or 1"; the FAILED text says "<languge>"; the multiplicity INFO reads "Testing element 3..5
 *     <language> for multiplicity..." with the location "LomRules::verifyAssetOptional()"
 *   - the <contribute> multiplicity INFO always says "3.3" (not elemNum)
 *   - bl8 (catalogentry / contribute verdict) is assigned and never read
 *   - verifyLanguage's n == 0 FAILED carries the location "MetametadataRules::verifyMetadatascheme()"
 *     and its PASSED "MetametadataRules::verifyverifyLanguage()" (locations are never printed)
 *   - verifyLanguage tests "n <= 1" after "n == 0", the same as n == 1
 *   - the "nodeList == null" tests are always true (getChildNodes never returns null)
 */
import { ELEMENT_NODE, type Element, type XNode } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { childNodes, isTextOrCdata, MetadataUtil } from "../util.ts";
import { CatalogentryRules } from "./CatalogentryRules.ts";
import { ContributeRules } from "./ContributeRules.ts";

export class MetametadataRules extends MetadataUtil {
  private elemNum: string;
  private metametadataNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.metametadataNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    let bl = true;
    let bl2 = false;
    let bl3 = true;
    for (const node of childNodes(this.metametadataNode)) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "metadatascheme")) {
        if (!bl2) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".4 <metadatascheme>...");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".4 <metadatascheme> for " + "multiplicity...");
          const n2 = this.getMultiplicityUsed(this.metametadataNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "MetametadataRules::verifyAssetMandatory()", "More than 10 <metadatascheme> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "MetametadataRules::verifyAssetMandatory()", "10 or less <metadatascheme> elements were found");
          }
          bl2 = true;
        }
        if (this.verifyMetadatascheme(node as Element, this.elemNum + ".4")) continue;
        bl = false;
        continue;
      }
      if (!eqIgnoreCase(string, "identifier")) continue;
      bl3 = false;
      this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetMandatory()", "Testing element 3 <metametadata> for reserved element <identifier>..");
      this.setMessage(MessageType.FAILED, "MetametadataRules::verifyAssetMandatory()", "Element 3.1 <identifier> was found and is a Reserved  element");
    }
    if (!bl2) {
      this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetMandatory()", "Testing element 3.4 <metadatascheme> for multiplicity...");
      this.setMessage(MessageType.FAILED, "MetametadataRules::verifyAssetMandatory()", "Element 3.4 <metadatascheme> was not found and must appear 1 or more times");
    }
    return bl && bl2 && bl3;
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
    let bl4 = false;
    let bl5 = false;
    let bl6 = false;
    let bl7 = true;
    let bl8 = true;
    for (const node of childNodes(this.metametadataNode)) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "catalogentry")) {
        let catalogentryRules: CatalogentryRules;
        if (!bl4) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <catalogentry>...");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <catalogentry> for multiplicity...");
          const n2 = this.getMultiplicityUsed(this.metametadataNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "MetametadataRules::verifyAssetOptional()", "More than 10 <catalogentry> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "MetametadataRules::verifyAssetOptional()", "10 or less <catalogentry> elements were found");
          }
          bl4 = true;
        }
        if (!(bl8 = (catalogentryRules = new CatalogentryRules(node as Element, this.elemNum + ".2")).verifyAssetOptional())) {
          bl = false;
        }
        this.appendMessages(catalogentryRules.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "contribute")) {
        let contributeRules: ContributeRules;
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <contribute>...");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetOptional()", "Testing element 3.3 <contribute> for multiplicity...");
          const n3 = this.getMultiplicityUsed(this.metametadataNode, string);
          if (n3 > 10) {
            this.setMessage(MessageType.WARNING, "MetametadataRules::verifyAssetOptional()", "More than 10 <contribute> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "MetametadataRules::verifyAssetOptional()", "10 or less <contribute> elements were found");
          }
          bl5 = true;
        }
        if (!(bl8 = (contributeRules = new ContributeRules(node as Element, this.elemNum + ".3")).verifyAssetOptionalMetametadata())) {
          bl2 = false;
        }
        this.appendMessages(contributeRules.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "language")) {
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".5 <language>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 3..5 <language> for multiplicity...");
          const n4 = this.getMultiplicityUsed(this.metametadataNode, string);
          if (n4 > 1) {
            this.setMessage(MessageType.FAILED, "MetametadataRules::verifyAssetOptional()", "More than 1 <languge> element was found...0 or 1 allowed");
            bl3 = false;
          } else {
            this.setMessage(MessageType.PASSED, "MetametadataRules::verifyAssetOptional()", "0 or 1 <language> element was found");
            if (!this.verifyLanguage(node as Element, this.elemNum + ".2")) {
              bl3 = false;
            }
          }
          bl6 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "identifier")) continue;
      bl7 = false;
      this.setMessage(MessageType.INFO, "MetametadataRules::verifyAssetOptional()", "Testing element 3 <metametadata> for reserved  element <identifier>..");
      this.setMessage(MessageType.FAILED, "MetametadataRules::verifyAssetOptional()", "Element 3.1 <identifier> was found and is a Reserved element");
    }
    void bl8;
    return bl && bl2 && bl3 && bl7;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyMetadatascheme(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 30;
    const nodeList: XNode[] | null = childNodes(node);
    void string;
    if (nodeList !== null) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        ++n;
      }
      if (n === 0) {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetametadataRules::verifyMetadatascheme()", "No data was found in element <metadatascheme> and fails the minimum character length test");
      } else if (n === 1) {
        for (const node2 of nodeList) {
          if (!isTextOrCdata(node2)) continue;
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyMetadatascheme()", "Testing text of element <metadatascheme> for character length...");
          string2 = this.getTaggedData(node);
          if (string2.length > n2) {
            this.setMessage(MessageType.WARNING, "MetametadataRules::verifyMetadatascheme()", "The text contained in element <metadatascheme> is greater than " + n2);
            continue;
          }
          if (string2.length < 1) {
            bl = false;
            this.setMessage(MessageType.FAILED, "MetametadataRules::verifyMetadatascheme()", "No text was found in element <metadatascheme> and fails the minimum character length test");
            continue;
          }
          this.setMessage(MessageType.PASSED, "MetametadataRules::verifyMetadatascheme()", "Character length for element <metadatascheme> has been verified");
        }
      } else {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetametadataRules::verifyMetadatascheme()", "Too many text strings were found in <metadatascheme> and fails the test");
      }
    }
    return bl;
  }

  private verifyLanguage(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 100;
    const nodeList: XNode[] | null = childNodes(node);
    if (nodeList !== null) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        ++n;
      }
      if (n === 0) {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetametadataRules::verifyMetadatascheme()", "No data was found in element <language> and fails the minimum character length test");
      } else if (n <= 1) {
        for (const node2 of nodeList) {
          if (!isTextOrCdata(node2)) continue;
          this.setMessage(MessageType.INFO, "MetametadataRules::verifyLanguage()", "Testing element " + string + " <language> for " + "character length...");
          string2 = this.getTaggedData(node);
          if (string2.length > n2) {
            this.setMessage(MessageType.WARNING, "MetametadataRules::verifyLanguage()", "The text contained in element " + string + " <language> is greater than " + n2);
            continue;
          }
          if (string2.length < 1) {
            bl = false;
            this.setMessage(MessageType.FAILED, "MetametadataRules::verifyLanguage()", "No text was found in element " + string + " <language> and fails the minimum " + "character length test");
            continue;
          }
          this.setMessage(MessageType.PASSED, "MetametadataRules::verifyverifyLanguage()", "Character length for element " + string + " <language> has been verified");
        }
      } else {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetametadataRules::verifyLanguage()", "Too many text strings were found in <language> and fails the test");
      }
    }
    return bl;
  }

  isOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
