/**
 * org.adl.testsuite.metadata.rules.ContributeRules, ported exactly.
 *
 * Quirks kept:
 *   - verifyAssetMandatory returns false and says nothing (<contribute> has no mandatory sub-elements);
 *     verifyScoMandatory and verifyCaMandatory return it
 *   - only the first <role> and the first <date> are tested; later ones are skipped silently. A <role> or
 *     <date> count over 1 FAILS without testing the element; a count of 1 (or, unreachably, 0) PASSES
 *     "1 and only 1 <role>" / "0 or 1 <date>" and tests it
 *   - verifyDate is called with elemNum + ".2" (the <date> element is .3), so its first message names .2
 *   - verifyAssetOptionalMetametadata's <date> messages carry the location "ContributeRules::verifyAssetOptional()",
 *     and a <date> count over 1 clears bl (the role verdict) instead of bl3; verifyDate's not-found
 *     messages carry "ContributeRules::verifyRole()" (locations are never printed; kept for tracing)
 *   - the role vocabulary is checked as a Best Practice vocabulary (restricted = false), so the
 *     verifyBestPracticeLang state on this object applies
 *   - verifyCentity: the text gathered (string3) is never reset, so it accumulates across all <vcard>
 *     children of one <centity>; for each text/CDATA child of a <vcard> it appends getTaggedData(vcard),
 *     the whole trimmed text of that vcard, so a vcard with two text nodes is counted twice; the length
 *     test after each vcard (including one with no text) judges the running total. The WARNING has no
 *     space before "<centity>"; its INFO location is "ContributeRules()::verifyCentity()"
 *   - verifyCentity looks only at <vcard> children (case-insensitive) and FAILS when there is none
 *   - verifyDate tests every <datetime> and every <description> with a new DatetypeRules each; the
 *     multiplicity messages say "1 and only 1" / "0 or 1" whatever the count; only bl3 and bl4 decide
 *     the result (bl and bl2 are assigned and never read)
 */
import { ELEMENT_NODE, type Element, type XNode } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { childNodes, isTextOrCdata, MetadataUtil } from "../util.ts";
import { DatetypeRules } from "./DatetypeRules.ts";

export class ContributeRules extends MetadataUtil {
  private elemNum: string;
  private contributeNode: Element;
  /** never read or written after construction in the original */
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.contributeNode = node;
    this.elemNum = string;
    void this.optionalNotUsed;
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

  verifyAssetOptionalLifecycle(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    let bl6 = false;
    for (const node of childNodes(this.contributeNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "role")) {
        if (bl4) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <role>...");
        n2 = this.getMultiplicityUsed(this.contributeNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "ContributeRules::verifyAssetOptional()", "More than 1 <role> element was found .. 1 and only 1 allowed");
          bl = false;
        } else {
          this.setMessage(MessageType.PASSED, "ContributeRules::verifyAssetOptional()", "1 and only 1 <role> element was found");
          if (!this.verifyRoleLifecycle(node as Element)) {
            bl = false;
          }
        }
        bl4 = true;
        continue;
      }
      if (eqIgnoreCase(string, "centity")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <centity>...");
          this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <centity> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.contributeNode, string);
          if (n2 > 40) {
            this.setMessage(MessageType.WARNING, "ContributeRules::verifyAssetOptional()", "More than 40 <centity> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "ContributeRules::verifyAssetOptional()", "40 or less <centity> elements were found");
          }
          bl5 = true;
        }
        if (this.verifyCentity(node as Element, this.elemNum + ".2")) continue;
        bl2 = false;
        continue;
      }
      if (!eqIgnoreCase(string, "date") || bl6) continue;
      this.setMessage(MessageType.OTHER, "", "");
      this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <date>...");
      n2 = this.getMultiplicityUsed(this.contributeNode, string);
      if (n2 > 1) {
        this.setMessage(MessageType.FAILED, "ContributeRules::verifyAssetOptional()", "More than 1 <date> element was found .. 0 or 1 allowed");
        bl3 = false;
      } else {
        this.setMessage(MessageType.PASSED, "ContributeRules::verifyAssetOptional()", "0 or 1 <date> element was found");
        if (!this.verifyDate(node as Element, this.elemNum + ".2")) {
          bl3 = false;
        }
      }
      bl6 = true;
    }
    return bl && bl2 && bl3;
  }

  verifyAssetOptionalMetametadata(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    let bl6 = false;
    for (const node of childNodes(this.contributeNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "role")) {
        if (bl4) continue;
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptionalMetametadata()", "Testing element " + this.elemNum + ".1 <role>...");
        n2 = this.getMultiplicityUsed(this.contributeNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "ContributeRules::verifyAssetOptionalMetametadata()", "More than 1 <role> element was found .. 1 and only 1 allowed");
          bl = false;
        } else {
          this.setMessage(MessageType.PASSED, "ContributeRules::verifyAssetOptionalMetametadata()", "1 and only 1 <role> element was found");
          if (!this.verifyRoleMetametadata(node as Element)) {
            bl = false;
          }
        }
        bl4 = true;
        continue;
      }
      if (eqIgnoreCase(string, "centity")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptionalMetametadata()", "Testing element " + this.elemNum + ".2 <centity>...");
          this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptionalMetametadata()", "Testing element " + this.elemNum + ".2 <centity> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.contributeNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "ContributeRules::verifyAssetOptionalMetametadata()", "More than 10 <centity> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "ContributeRules::verifyAssetOptionalMetametadata()", "10 or less <centity> elements were found");
          }
          bl5 = true;
        }
        if (this.verifyCentity(node as Element, this.elemNum + ".2")) continue;
        bl2 = false;
        continue;
      }
      if (!eqIgnoreCase(string, "date") || bl6) continue;
      this.setMessage(MessageType.OTHER, "", "");
      this.setMessage(MessageType.INFO, "ContributeRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <date>...");
      n2 = this.getMultiplicityUsed(this.contributeNode, string);
      if (n2 > 1) {
        this.setMessage(MessageType.FAILED, "ContributeRules::verifyAssetOptional()", "More than 1 <date> element was found .. 0 or 1 allowed");
        bl = false;
      } else {
        this.setMessage(MessageType.PASSED, "ContributeRules::verifyAssetOptional()", "0 or 1 <date> element was found");
        if (!this.verifyDate(node as Element, this.elemNum + ".2")) {
          bl3 = false;
        }
      }
      bl6 = true;
    }
    return bl && bl2 && bl3;
  }

  verifyScoOptionalLifecycle(): boolean {
    return this.verifyAssetOptionalLifecycle();
  }

  verifyCaOptionalLifecycle(): boolean {
    return this.verifyScoOptionalLifecycle();
  }

  verifyScoOptionalMetametadata(): boolean {
    return this.verifyAssetOptionalMetametadata();
  }

  verifyCaOptionalMetametadata(): boolean {
    return this.verifyScoOptionalMetametadata();
  }

  private verifyRoleLifecycle(node: Element): boolean {
    let bl = true;
    const bl2 = false;
    const vector = this.buildVocabLifecycleRole();
    bl = this.verifyVocabulary(node, vector, "role", bl2);
    return bl;
  }

  private verifyRoleMetametadata(node: Element): boolean {
    let bl = true;
    const bl2 = false;
    const vector = this.buildVocabMetametadataRole();
    bl = this.verifyVocabulary(node, vector, "role", bl2);
    return bl;
  }

  private verifyCentity(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = false;
    let string3 = "";
    const n = 1000;
    const nodeList: XNode[] | null = childNodes(node);
    if (nodeList !== null) {
      for (const node2 of nodeList) {
        if (node2.nodeType !== ELEMENT_NODE || !eqIgnoreCase((node2 as Element).localName, "vcard")) continue;
        if (!bl2) {
          this.setMessage(MessageType.INFO, "ContributeRules::verifyCentity()", "Testing element <vcard>");
          bl2 = true;
        }
        // node3 = nodeList.item(i): the same <vcard>; its child list is never null
        const nodeList2: XNode[] | null = childNodes(node2 as Element);
        if (nodeList2 === null) continue;
        for (const node3 of nodeList2) {
          if (!isTextOrCdata(node3)) continue;
          this.setMessage(MessageType.INFO, "ContributeRules()::verifyCentity()", "Testing element <vcard> for character length..");
          string3 = string3 + this.getTaggedData(node2 as Element);
        }
        if (string3.length > n) {
          this.setMessage(MessageType.WARNING, "ContributeRules::verifyCentity()", "The text contained in element " + string + "<centity> is greater than " + n);
          continue;
        }
        if (string3.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "ContributeRules::verifyCentity()", "No text was found in element " + string + " <centity> and fails the minimum " + "character length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "ContributeRules::verifyCentity()", "Character length for element " + string + " <centity> has been verified");
      }
      if (!bl2) {
        bl = false;
        this.setMessage(MessageType.FAILED, "ContributeRules::verifyCentity()", "No vcard element was found in element " + string + " <centity>");
      }
    }
    return bl;
  }

  private verifyDate(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = false;
    let bl6 = false;
    this.setMessage(MessageType.INFO, "ContributeRules::verifyDate()", "Testing element " + string + " <date> for " + "Element <datetime> and <description>...");
    for (const node2 of childNodes(node)) {
      let datetypeRules: DatetypeRules;
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "datetime")) {
        if (!bl5) {
          this.setMessage(MessageType.INFO, "ContributeRules::verifyDate()", "Testing element <datetime> for multiplicity...");
          this.setMessage(MessageType.PASSED, "ContributeRules::verifyDate()", "Element <datetime> existed 1 and only 1 time");
          bl5 = true;
        }
        if (!(bl = (datetypeRules = new DatetypeRules(node2 as Element)).verifyDatetime())) {
          bl3 = false;
        }
        this.appendMessages(datetypeRules.getMessages());
        continue;
      }
      if (!eqIgnoreCase(string2, "description")) continue;
      if (!bl6) {
        this.setMessage(MessageType.INFO, "ContributeRules::verifyDate()", "Testing element <description>...");
        this.setMessage(MessageType.INFO, "ContributeRules::verifyDate()", "Testing element <description> for multiplicity...");
        this.setMessage(MessageType.PASSED, "ContributeRules::verifyDate()", "Element <description> existed 0 or 1 time");
        bl6 = true;
      }
      if (!(bl2 = (datetypeRules = new DatetypeRules(node2 as Element)).verifyDescription())) {
        bl4 = false;
      }
      this.appendMessages(datetypeRules.getMessages());
    }
    if (!bl5) {
      this.setMessage(MessageType.INFO, "ContributeRules::verifyRole()", "Testing element <datetime> for multiplicity...");
      this.setMessage(MessageType.FAILED, "ContributeRules::verifyRole()", "Element <datetime> was not found and must appear 1 and only 1 time");
    }
    void bl;
    void bl2;
    return bl4 && bl3;
  }

  private buildVocabLifecycleRole(): string[] {
    const vector: string[] = [];
    vector.push("Author");
    vector.push("Publisher");
    vector.push("Unknown");
    vector.push("Initiator");
    vector.push("Terminator");
    vector.push("Validator");
    vector.push("Editor");
    vector.push("Graphical Designer");
    vector.push("Technical Implementer");
    vector.push("Content Provider");
    vector.push("Technical Validator");
    vector.push("Educational Validator");
    vector.push("Script Writer");
    vector.push("Instructional Designer");
    return vector;
  }

  private buildVocabMetametadataRole(): string[] {
    const vector: string[] = [];
    vector.push("Creator");
    vector.push("Validator");
    return vector;
  }
}
