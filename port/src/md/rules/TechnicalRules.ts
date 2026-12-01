/**
 * org.adl.testsuite.metadata.rules.TechnicalRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - verifyAssetMandatory checks only the FIRST <format> (later ones are skipped by `if (bl3) continue`),
 *     but runs verifyLocation on EVERY <location>
 *   - the <format> multiplicity WARNING (more than 40) still verifies the first <format>; it never fails
 *   - verifyFormat's "too many text strings" FAILED message names GeneralRules::verifyLanguage() and
 *     <language> (copied text in the original)
 *   - the <size> multiplicity INFO says "element 4.2" whatever elemNum is
 *   - verifyInstallationremarks passes "<installationremarks>" (with brackets) and "4.5";
 *     verifyOtherplatformrequirements passes "otherplatformrequirements" (no brackets) and "4.6", whatever
 *     elemNum is
 *   - verifySize parses with new Long(String) (java-num.ts parseJavaLong, JDK 8 rules: a leading '+' is
 *     accepted under the "8" profile, Unicode digits per Java 8's tables, long range) and only a negative
 *     value or a NumberFormatException fails; the "Character length for element  <size>" text has two
 *     spaces; once bl is false the per-text-node PASSED digital-resource message is no longer written
 *   - every per-text-node loop runs its body once per text/CDATA child, but the loops are only entered when
 *     exactly one such child exists, so each body runs once
 *   - verifyDuration's messages name verifyTypicallearningtime() and, for a missing <datetime>,
 *     verifyRole(); every <datetime> and <description> child is checked (the "1 and only 1" / "0 or 1"
 *     PASSED messages are written at the first one whatever the count); a missing <datetime> only adds a
 *     message and does not fail (the result is bl3 && bl2)
 *   - optionalNotUsed is cleared by any optional element, including ones whose test failed
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped.
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { isJava } from "../../java/runtime.ts";
import { MetadataUtil, childNodes, isTextOrCdata } from "../util.ts";
import { DatetypeRules } from "./DatetypeRules.ts";
import { RequirementRules } from "./RequirementRules.ts";
import { parseJavaLong } from "./java-num.ts";

export class TechnicalRules extends MetadataUtil {
  private elemNum: string;
  private technicalNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.technicalNode = node;
    this.elemNum = string;
  }

  verifyAssetMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    for (const node of childNodes(this.technicalNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "format")) {
        if (bl3) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <format>...");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <format> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.technicalNode, string);
        if (n2 > 40) {
          this.setMessage(MessageType.WARNING, "TechnicalRules::verifyAssetMandatory()", "More than 40 <format> elements were found");
          if (!this.verifyFormat(node as Element, this.elemNum + ".1")) {
            bl = false;
          }
        } else {
          this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetMandatory()", "40 or less <format> elements were found");
          if (!this.verifyFormat(node as Element, this.elemNum + ".1")) {
            bl = false;
          }
        }
        bl3 = true;
        continue;
      }
      if (!eqIgnoreCase(string, "location")) continue;
      if (!bl4) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".3 <location>...");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".3 <location> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.technicalNode, string);
        if (n2 > 10) {
          this.setMessage(MessageType.WARNING, "TechnicalRules::verifyAssetMandatory()", "More than 10 <location> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetMandatory()", "10 or less <location> elements were found");
        }
        bl4 = true;
      }
      if (this.verifyLocation(node as Element, this.elemNum + ".3")) continue;
      bl2 = false;
    }
    if (!bl3) {
      this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".1 <format> for multiplicity...");
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifyAssetMandatory()", "Element " + this.elemNum + ".1 <format> was not found and " + "must appear 1 or more times");
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetMandatory()", "Testing element " + this.elemNum + ".3 <location> for multiplicity...");
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifyAssetMandatory()", "element " + this.elemNum + ".3 <location> was not found and " + "must appear 1 or more times");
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
    let bl3 = true;
    let bl4 = true;
    let bl5 = true;
    let bl6 = false;
    let bl7 = false;
    let bl8 = false;
    let bl9 = false;
    let bl10 = false;
    let bl11 = true;
    for (const node of childNodes(this.technicalNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "size")) {
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <size>...");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element 4.2 <size> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.technicalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "TechnicalRules::verifyAssetOptional()", "More than 1 <size> element was found...0 or 1 allowed");
            bl = false;
          } else {
            this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetOptional()", "0 or 1 <size> element was found");
            if (!this.verifySize(node as Element, this.elemNum + ".2")) {
              bl = false;
            }
          }
          bl6 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "requirement")) {
        let requirementRules: RequirementRules;
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <requirement>...");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <requirement> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.technicalNode, string);
          if (n2 > 40) {
            this.setMessage(MessageType.WARNING, "TechnicalRules::verifyAssetOptional()", "More than 40 <requirement> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetOptional()", "40 or less <requirement> elements were found");
          }
          bl7 = true;
        }
        if (!(bl11 = (requirementRules = new RequirementRules(node as Element, this.elemNum + ".4")).verifyAssetOptional())) {
          bl2 = false;
        }
        this.appendMessages(requirementRules.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "installationremarks")) {
        if (!bl8) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".5 <installationremarks>...");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".5 <installationremarks> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.technicalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "TechnicalRules::verifyAssetOptional()", "More than 1 <installationremarks> element was found...0 or 1 allowed");
            bl3 = false;
          } else {
            this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetOptional()", "0 or 1 <installationremarks> element was found");
            if (!this.verifyInstallationremarks(node as Element, this.elemNum + ".5")) {
              bl3 = false;
            }
          }
          bl8 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "otherplatformrequirements")) {
        if (!bl9) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".6 <otherplatformrequirements>...");
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".6 <otherplatformrequirements> for " + "multiplicity...");
          n2 = this.getMultiplicityUsed(this.technicalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "TechnicalRules::verifyAssetOptional()", "More than 1 <otherplatformrequirements> element was found...0 or 1 allowed");
            bl4 = false;
          } else {
            this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetOptional()", "0 or 1 <otherplatformrequirements> element was found");
            if (!this.verifyOtherplatformrequirements(node as Element, this.elemNum + ".6")) {
              bl4 = false;
            }
          }
          bl9 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "duration")) continue;
      if (!bl10) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".7 <duration>...");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".7 <duration> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.technicalNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "TechnicalRules::verifyAssetOptional()", "More than 1 <duration> element was found...0 or 1 allowed");
          bl5 = false;
        } else {
          this.setMessage(MessageType.PASSED, "TechnicalRules::verifyAssetOptional()", "0 or 1 <duration> element was found");
          if (!this.verifyDuration(node as Element, this.elemNum + ".7")) {
            bl5 = false;
          }
        }
        bl10 = true;
      }
      this.optionalNotUsed = false;
    }
    void bl11;
    return bl && bl2 && bl3 && bl4 && bl5;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyFormat(node: Element, string: string): boolean {
    let bl = true;
    const n = 500;
    let n2 = 0;
    let string2 = "";
    const nodeList = childNodes(node);
    // nodeList != null: getChildNodes() never answers null
    for (const node2 of nodeList) {
      if (!isTextOrCdata(node2)) continue;
      ++n2;
    }
    if (n2 === 0) {
      bl = false;
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifyFormat()", "No data was found in element <format> and fails the minimum character length test");
    } else if (n2 === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyFormat()", "Testing element " + string + " <format> for " + "character length...");
        string2 = this.getTaggedData(node);
        if (string2.length > n) {
          this.setMessage(MessageType.WARNING, "TechnicalRules::verifyFormat()", "The text contained in element " + string + " <format> is greater than " + n);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "TechnicalRules::verifyFormat()", "No text was found in element " + string + " <format> and fails the minimum " + "character length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "TechnicalRules::verifyFormat()", "Character length for element " + string + " <format> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "GeneralRules::verifyLanguage()", "Too many text strings were found in <language> and fails the test");
    }
    return bl;
  }

  private verifySize(node: Element, string: string): boolean {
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
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "No data was found in element <size> and fails the minimum character length test");
    } else if (n === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        this.setMessage(MessageType.INFO, "TechnicalRules::verifySize()", "Testing element " + string + " <size> for " + "digital resource in bytes...");
        string2 = this.getTaggedData(node);
        try {
          // Long l = new Long(string2); if (l.compareTo(new Long("0")) < 0)
          const l = parseJavaLong(string2);
          if (l < parseJavaLong("0")) {
            this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "Text in element " + string + " <size> " + "was not a byte and fails the digital " + "resource in bytes test");
            this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "value = " + string2);
            bl = false;
          }
        } catch (numberFormatException) {
          if (!isJava(numberFormatException, "NumberFormatException")) throw numberFormatException;
          this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "Text in element " + string + " <size> " + "was not a byte and fails the digital " + "resource in bytes test");
          this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "value = " + string2);
          bl = false;
        }
        if (bl) {
          this.setMessage(MessageType.PASSED, "TechnicalRules::verifySize()", "Digital resource in bytes for element " + string + " <size> has been verified");
        }
        this.setMessage(MessageType.INFO, "TechnicalRules::verifySize()", "Testing element " + string + " <size> for " + "character length...");
        if (string2.length > n2) {
          this.setMessage(MessageType.WARNING, "TechnicalRules::verifySize()", "The text contained in element " + string + " <size> is greater than " + n2);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "No text was found in element " + string + " <size> and fails the minimum character " + "length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "TechnicalRules::verifySize()", "Character length for element  <size> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifySize()", "Too many text strings were found in <size> and fails the test");
    }
    return bl;
  }

  private verifyLocation(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let n = 0;
    const n2 = 1000;
    const nodeList = childNodes(node);
    for (const node2 of nodeList) {
      if (!isTextOrCdata(node2)) continue;
      ++n;
    }
    if (n === 0) {
      bl = false;
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifyLocation()", "No data was found in element <location> and fails the minimum character length test");
    } else if (n === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        string2 = this.getTaggedData(node);
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyLocation()", "Testing text of element " + string + " <location> for character length...");
        if (string2.length > n2) {
          this.setMessage(MessageType.WARNING, "TechnicalRules::verifyLocation()", "The text contained in element " + string + " <location> is greater than " + n2);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "TechnicalRules::verifyLocation()", "No text was found in element " + string + " <location> and fails the minimum " + "character length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "TechnicalRules::verifyLocation()", "Character length for element  <location> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifyLocation()", "Too many text strings were found in <location> and fails the test");
    }
    return bl;
  }

  private verifyInstallationremarks(node: Element, string: string): boolean {
    void string;
    const bl = this.verifyLangstring(node, "<installationremarks>", "4.5", 1000);
    return bl;
  }

  private verifyOtherplatformrequirements(node: Element, string: string): boolean {
    void string;
    const bl = this.verifyLangstring(node, "otherplatformrequirements", "4.6", 1000);
    return bl;
  }

  private verifyDuration(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    this.setMessage(MessageType.INFO, "TechnicalRules::verifyTypicallearningtime()", "Testing element " + string + " <duration> for " + "element <datetime>...");
    for (const node2 of childNodes(node)) {
      let datetypeRules: DatetypeRules;
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "datetime")) {
        if (!bl4) {
          this.setMessage(MessageType.INFO, "TechnicalRules::verifyTypicallearningtime()", "Testing element <datetime> for multiplicity...");
          this.setMessage(MessageType.PASSED, "TechnicalRules::verifyTypicallearningtime()", "Element <datetime> existed 1 and only 1 time");
          bl4 = true;
        }
        if (!(bl = (datetypeRules = new DatetypeRules(node2 as Element)).verifyDatetime())) {
          bl2 = false;
        }
        this.appendMessages(datetypeRules.getMessages());
        continue;
      }
      if (!eqIgnoreCase(string2, "description")) continue;
      if (!bl5) {
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyTypicallearningtime()", "Testing element <description>...");
        this.setMessage(MessageType.INFO, "TechnicalRules::verifyTypicallearningtime()", "Testing element <description> for multiplicity...");
        this.setMessage(MessageType.PASSED, "TechnicalRules::verifyTypicallearningtime()", "Element <description> existed 0 or 1 time");
        bl5 = true;
      }
      if (!(bl = (datetypeRules = new DatetypeRules(node2 as Element)).verifyDescription())) {
        bl3 = false;
      }
      this.appendMessages(datetypeRules.getMessages());
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "TechnicalRules::verifyRole()", "Testing element <datetime> for multiplicity...");
      this.setMessage(MessageType.FAILED, "TechnicalRules::verifyRole()", "Element <datetime> was not found and must appear 1 and only 1 time");
    }
    void bl;
    return bl3 && bl2;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}

