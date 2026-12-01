/**
 * org.adl.testsuite.metadata.rules.GeneralRules, ported exactly.
 *
 * Quirks kept:
 *   - the reserved-element check for <identifier> runs in every verify method, once per <identifier>,
 *     and its messages always say "1 <general>" / "1.1" whatever elemNum is
 *   - only the first <title>, <structure> and <aggregationlevel> are tested; later ones are skipped
 *     silently. A count over 1 FAILS without testing the element
 *   - every <catalogentry>, <description>, <language>, <keyword> and <coverage> is tested; their
 *     multiplicity messages come once, at the first
 *   - several messages hard-code the element number instead of using elemNum: "Testing element 1.5
 *     <description> for multiplicity..." and the not-found messages of verifyAssetMandatory ("1.2 <title>",
 *     "1.5 <description>"); verifyScoMandatory's title not-found INFO has a stray space
 *     ("Testing element 1 .2 <title> for multiplicity..."); its description INFO says "element element"
 *   - verifyScoOptional's <language> messages say ".5 <language>..." then ".4 <language> for multiplicity..."
 *   - verifyScoMandatory and verifyCaMandatory do not test <language> or <coverage>; verifyAssetMandatory
 *     does not require <catalogentry> or <keyword>
 *   - the DebugIndicator verdicts leave out bl5 / bl9 / bl13; the returned verdicts include them
 *   - bl10 / bl14 (the catalogentry verdict) are assigned and never read
 *   - several locations are odd ("verifyScoMandatory()" without the class, "GeneralRulesRules::");
 *     locations are never printed and are kept for tracing
 *   - verifyLanguage reports one message per text/CDATA child only when there is exactly one such child;
 *     the "nodeList == null" test is always true
 *   - <structure> and <aggregationlevel> are checked against restricted vocabularies
 */
import { ELEMENT_NODE, type Element, type XNode } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { childNodes, isTextOrCdata, MetadataUtil } from "../util.ts";
import { CatalogentryRules } from "./CatalogentryRules.ts";

export class GeneralRules extends MetadataUtil {
  private elemNum: string;
  private generalNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.generalNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    let bl5 = true;
    for (const node of childNodes(this.generalNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "title")) {
        if (bl3) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <title>...");
        this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".2 <title> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.generalNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetMandatory()", "More than 1 <title> element was found .. 1 and only 1 allowed");
          bl = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetMandatory()", "1 and only 1 <title> element was found");
          if (!this.verifyTitle(node as Element, this.elemNum + ".2")) {
            bl = false;
          }
        }
        bl3 = true;
        continue;
      }
      if (eqIgnoreCase(string, "description")) {
        if (!bl4) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".5 <description>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element 1.5 <description> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyAssetMandatory()", "More than 10 <description> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetMandatory()", "10 or less <description> elements were found");
          }
          bl4 = true;
        }
        if (this.verifyDescription(node as Element, this.elemNum + ".5")) continue;
        bl2 = false;
        continue;
      }
      if (!eqIgnoreCase(string, "identifier")) continue;
      bl5 = false;
      this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element 1 <general> for reserved element <identifier>..");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetMandatory()", "Element 1.1 <identifier> was found and is a Reserved element");
    }
    if (!bl3) {
      this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element 1.2 <title> for multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetMandatory()", "Element 1.2 <title> was not found and must appear 1 and only 1 time");
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetMandatory()", "Testing element 1.5 <description> for multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetMandatory()", "Element 1.5 <description> was not found and must appear 1 or more times");
    }
    return bl && bl2 && bl3 && bl4 && bl5;
  }

  verifyScoMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = false;
    let bl6 = false;
    let bl7 = false;
    let bl8 = false;
    let bl9 = true;
    let bl10 = true;
    for (const node of childNodes(this.generalNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "title")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".2 <title>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".2 <title> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoMandatory()", "More than 1 <title> element was found...1 and only 1 allowed");
            bl = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyScoMandatory()", "1 and only 1 <title> element was found");
            if (!this.verifyTitle(node as Element, this.elemNum + ".2")) {
              bl = false;
            }
          }
        }
        bl5 = true;
        continue;
      }
      if (eqIgnoreCase(string, "catalogentry")) {
        let catalogentryRules: CatalogentryRules;
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".3 <catalogentry>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".3 <catalogentry> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyScoMandatory()", "More than 10 <catalogentry> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyScoMandatory()", "10 or less <catalogentry> elements were found");
          }
          bl6 = true;
        }
        if (!(bl10 = (catalogentryRules = new CatalogentryRules(node as Element, this.elemNum + ".3")).verifyScoMandatory())) {
          bl2 = false;
        }
        this.appendMessages(catalogentryRules.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "description")) {
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".5 <description>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element element " + this.elemNum + ".5 <description> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "verifyScoMandatory()", "More than 10 <description> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "verifyScoMandatory()", "10 or less <description> elements were found");
          }
          bl7 = true;
        }
        if (this.verifyDescription(node as Element, this.elemNum + ".5")) continue;
        bl3 = false;
        continue;
      }
      if (eqIgnoreCase(string, "keyword")) {
        if (!bl8) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".6 <keyword>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".6 <keyword> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "verifyScoMandatory()", "More than 10 <keyword> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "verifyScoMandatory()", "10 or less <keyword> elements were found");
          }
          bl8 = true;
        }
        if (this.verifyKeyword(node as Element, this.elemNum + ".6")) continue;
        bl4 = false;
        continue;
      }
      if (!eqIgnoreCase(string, "identifier")) continue;
      bl9 = false;
      this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element 1 <general> for reserved element <identifier>..");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoMandatory()", "Element 1.1 <identifier> was found and is a Reserved element");
    }
    if (!bl5) {
      this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + " .2 <title> for " + "multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoMandatory()", "Element " + this.elemNum + ".2 <title> was not found and " + "must appear 1 and only 1 time");
    }
    if (!bl6) {
      this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".3 <catalogentry> for " + "multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoMandatory()", "Element " + this.elemNum + ".3 <catalogentry> was not found and " + "must appear 1 or more times");
    }
    if (!bl7) {
      this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".5 <description> for " + "multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoMandatory()", "Element " + this.elemNum + ".5 <description> was not found and " + "must appear 1 or more times");
    }
    if (!bl8) {
      this.setMessage(MessageType.INFO, "GeneralRules::verifyScoMandatory()", "Testing element " + this.elemNum + ".6 <keyword> for " + "multiplicity...");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoMandatory()", "Element " + this.elemNum + ".6 <keyword> was not found and " + "must appear 1 or more times");
    }
    void bl10;
    return bl && bl2 && bl3 && bl4 && bl5 && bl6 && bl7 && bl8 && bl9;
  }

  verifyCaMandatory(): boolean {
    return this.verifyScoMandatory();
  }

  verifyAssetOptional(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = true;
    let bl6 = true;
    let bl7 = false;
    let bl8 = false;
    let bl9 = false;
    let bl10 = false;
    let bl11 = false;
    let bl12 = false;
    let bl13 = true;
    let bl14 = true;
    for (const node of childNodes(this.generalNode)) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "catalogentry")) {
        let catalogentryRules: CatalogentryRules;
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <catalogentry>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <catalogentry> for multiplicity...");
          const n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyAssetOptional()", "More than 10 <catalogentry> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetOptional()", "10 or less <catalogentry> elements were found");
          }
          bl7 = true;
        }
        if (!(bl14 = (catalogentryRules = new CatalogentryRules(node as Element, this.elemNum + ".3")).verifyAssetOptional())) {
          bl = false;
        }
        this.appendMessages(catalogentryRules.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "language")) {
        if (!bl8) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <language>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <language> for multiplicity...");
          const n3 = this.getMultiplicityUsed(this.generalNode, string);
          if (n3 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyAssetOptional()", "More than 10 <language> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetOptional()", "10 or less <language> elements were found");
          }
          bl8 = true;
        }
        if (!this.verifyLanguage(node as Element, this.elemNum + ".4")) {
          bl2 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "keyword")) {
        if (!bl9) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".6 <keyword>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".6 <keyword> for multiplicity...");
          const n4 = this.getMultiplicityUsed(this.generalNode, string);
          if (n4 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyAssetOptional()", "More than 10 <keyword> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetOptional()", "10 or less <keyword> elements were found");
          }
          bl9 = true;
        }
        if (!this.verifyKeyword(node as Element, this.elemNum + ".6")) {
          bl3 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "coverage")) {
        if (!bl10) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".7 <coverage>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".7 <coverage> for multiplicity...");
          const n5 = this.getMultiplicityUsed(this.generalNode, string);
          if (n5 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyAssetOptional()", "More than 10 <coverage> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetOptional()", "10 or less <coverage> elements were found");
          }
          bl10 = true;
        }
        if (!this.verifyCoverage(node as Element, this.elemNum + ".7")) {
          bl4 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "structure")) {
        if (!bl11) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".8 <structure>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".8 <structure> for multiplicity...");
          const n6 = this.getMultiplicityUsed(this.generalNode, string);
          if (n6 > 1) {
            this.setMessage(MessageType.FAILED, "GeneralRulesRules::verifyAssetOptional()", "More than 1 <structure> element was found .. 0 or 1 allowed");
            bl5 = false;
          } else if (n6 === 1) {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetOptional()", "0 or 1 <structure> element was found");
            if (!this.verifyStructure(node as Element)) {
              bl5 = false;
            }
          }
          bl11 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "aggregationlevel")) {
        if (!bl12) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".9 <aggregationlevel>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".9 <aggregationlevel> for multiplicity...");
          const n7 = this.getMultiplicityUsed(this.generalNode, string);
          if (n7 > 1) {
            this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetOptional()", "More than 1 <aggregationlevel> element was found .. 0 or 1 allowed");
            bl6 = false;
          } else if (n7 === 1) {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyAssetOptional()", "0 or 1 <aggregationlevel> element was found");
            if (!this.verifyAggregationlevel(node as Element)) {
              bl6 = false;
            }
          }
          bl12 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "identifier")) continue;
      bl13 = false;
      this.setMessage(MessageType.INFO, "GeneralRules::verifyAssetOptional()", "Testing element 1 <general> for reserved element <identifier>..");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyAssetOptional()", "Element 1.1 <identifier> was found and is a Reserved element");
    }
    void bl14;
    return bl && bl2 && bl3 && bl4 && bl5 && bl6 && bl13;
  }

  verifyScoOptional(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = false;
    let bl6 = false;
    let bl7 = false;
    let bl8 = false;
    let bl9 = true;
    for (const node of childNodes(this.generalNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "language")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".5 <language>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".4 <language> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyScoOptional()", "More than 10 <language> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyScoOptional()", "10 or less <language> elements were found");
          }
          bl5 = true;
        }
        if (!this.verifyLanguage(node as Element, this.elemNum + ".4")) {
          bl = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "coverage")) {
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".7 <coverage>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".7 <coverage> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyScoOptional()", "More than 10 <coverage> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyScoOptional()", "10 or less <coverage> elements were found");
          }
          bl6 = true;
        }
        if (!this.verifyCoverage(node as Element, this.elemNum + ".7")) {
          bl2 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "structure")) {
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".8 <structure>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".8 <structure> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "GeneralRulesRules::verifyScoOptional()", "More than 1 <structure> element was found .. 0 or 1 allowed");
            bl3 = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyScoOptional()", "0 or 1 <structure> element was found");
            if (!this.verifyStructure(node as Element)) {
              bl3 = false;
            }
          }
          bl7 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "aggregationlevel")) {
        if (!bl8) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".9 <aggregationlevel>...");
          this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element " + this.elemNum + ".9 <aggregationlevel> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.generalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoOptional()", "More than 1 <aggregationlevel> element was found .. 0 or 1 allowed");
            bl4 = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "GeneralRules::verifyScoOptional()", "0 or 1 <aggregationlevel> element was found");
            if (!this.verifyAggregationlevel(node as Element)) {
              bl4 = false;
            }
          }
          bl8 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "identifier")) continue;
      bl9 = false;
      this.setMessage(MessageType.INFO, "GeneralRules::verifyScoOptional()", "Testing element 1 <general> for reserved element <identifier>..");
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyScoOptional()", "Element 1.1 <identifier> was found and is a Reserved element");
    }
    return bl && bl2 && bl3 && bl4 && bl9;
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyTitle(node: Element, string: string): boolean {
    let bl = true;
    bl = this.verifyLangstring(node, "<title>", string, 1000);
    return bl;
  }

  private verifyDescription(node: Element, string: string): boolean {
    let bl = true;
    bl = this.verifyLangstring(node, "<description>", string, 2000);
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
        this.setMessage(MessageType.FAILED, "GeneralRules::verifyLanguage()", "No data was found in element <language> and fails the minimum character length test");
      } else if (n === 1) {
        for (const node2 of nodeList) {
          if (!isTextOrCdata(node2)) continue;
          this.setMessage(MessageType.INFO, "GeneralRules::verifyLanguage()", "Testing element " + string + " <language> for " + "character length...");
          string2 = this.getTaggedData(node);
          if (string2.length > n2) {
            this.setMessage(MessageType.WARNING, "GeneralRules::verifyLanguage()", "The text contained in element " + string + " <language> is greater than " + n2);
            continue;
          }
          if (string2.length < 1) {
            bl = false;
            this.setMessage(MessageType.FAILED, "GeneralRules::verifyLanguage()", "No text was found in element " + string + " <language> and fails the minimum " + "character length test");
            continue;
          }
          this.setMessage(MessageType.PASSED, "GeneralRules::verifyLanguage()", "Character length for element " + string + " <language> has been verified");
        }
      } else {
        bl = false;
        this.setMessage(MessageType.FAILED, "GeneralRules::verifyLanguage()", "Too many text strings were found in <language> and fails the test");
      }
    }
    return bl;
  }

  private verifyKeyword(node: Element, string: string): boolean {
    let bl = true;
    bl = this.verifyLangstring(node, "<keyword>", string, 1000);
    return bl;
  }

  private verifyCoverage(node: Element, string: string): boolean {
    let bl = true;
    bl = this.verifyLangstring(node, "<coverage>", string, 1000);
    return bl;
  }

  private verifyStructure(node: Element): boolean {
    let bl = true;
    const bl2 = true;
    const vector = this.buildVocabStructure();
    bl = this.verifyVocabulary(node, vector, "structure", bl2);
    return bl;
  }

  private verifyAggregationlevel(node: Element): boolean {
    let bl = true;
    const bl2 = true;
    const vector = this.buildVocabAggregationlevel();
    bl = this.verifyVocabulary(node, vector, "aggregationlevel", bl2);
    return bl;
  }

  private buildVocabStructure(): string[] {
    const vector: string[] = [];
    vector.push("Collection");
    vector.push("Mixed");
    vector.push("Linear");
    vector.push("Hierarchical");
    vector.push("Networked");
    vector.push("Branched");
    vector.push("Parceled");
    vector.push("Atomic");
    return vector;
  }

  private buildVocabAggregationlevel(): string[] {
    const vector: string[] = [];
    vector.push("1");
    vector.push("2");
    vector.push("3");
    vector.push("4");
    return vector;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
