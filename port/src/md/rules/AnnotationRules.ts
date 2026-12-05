/**
 * org.adl.testsuite.metadata.rules.AnnotationRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - verifyAssetMandatory returns false (no mandatory sub-elements) and writes nothing
 *   - only the first <person>, <date> and <description> is tested; with more than one only the multiplicity
 *     FAILED is written. The `n > 1` / `n == 1` branches have no else (the count is never 0 there)
 *   - verifyPerson: the text accumulator (string3) is declared once for the whole <person> and never reset,
 *     so every <vcard> after the first is judged on the text of all the <vcard>s before it plus its own;
 *     for each text/CDATA child of a <vcard> it appends that <vcard>'s WHOLE tagged data again (k text
 *     children give k copies) and writes the "Testing element <vcard> for character length.." INFO (whose
 *     location is "AnnotationRules()::verifyPerson()"); a <vcard> with no text adds nothing and is judged
 *     on the carried-over text; the length test runs once per <vcard>, and its WARNING text has no space
 *     between the element number and "<person>"
 *   - verifyDate: bl and bl2 are plain assignments, so the LAST <datetime> and the LAST <description>
 *     decide the result; a missing <datetime> only adds a message (naming AnnotationRules::verifyRole())
 *     and does not fail; the "1 and only 1" / "0 or 1" PASSED messages are written at the first one
 *     whatever the count
 *   - optionalNotUsed is cleared by every optional element, including ones not tested
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped (verifyAssetOptional's debug block only assigns a
 * local and has no side effect).
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element, type XNode } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes, isTextOrCdata } from "../util.ts";
import { DatetypeRules } from "./DatetypeRules.ts";

export class AnnotationRules extends MetadataUtil {
  private elemNum: string;
  private annotationNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.annotationNode = node;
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
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    let bl6 = false;
    for (const node of childNodes(this.annotationNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "person")) {
        if (!bl4) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "AnnotationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <person>...");
          this.setMessage(MessageType.INFO, "AnnotationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <person> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.annotationNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "AnnotationRules::verifyAssetOptional()", "More than 1 <person> element was found .. 0 or 1 allowed");
            bl = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "AnnotationRules::verifyAssetOptional()", "0 or 1 <person> element was found");
            if (!this.verifyPerson(node as Element, this.elemNum + ".1")) {
              bl = false;
            }
          }
          bl4 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "date")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "AnnotationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <date>...");
          this.setMessage(MessageType.INFO, "AnnotationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <date> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.annotationNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "AnnotationRules::verifyAssetOptional()", "More than 1 <date> element was found .. 0 or 1 allowed");
            bl2 = false;
          } else if (n2 === 1) {
            this.setMessage(MessageType.PASSED, "AnnotationRules::verifyAssetOptional()", "0 or 1 <date> element was found");
            if (!this.verifyDate(node as Element, this.elemNum + ".2")) {
              bl2 = false;
            }
          }
          bl5 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "description")) continue;
      if (!bl6) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "AnnotationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <description>...");
        this.setMessage(MessageType.INFO, "AnnotationRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <description> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.annotationNode, string);
        if (n2 > 1) {
          this.setMessage(MessageType.FAILED, "AnnotationRules::verifyAssetOptional()", "More than 1 <description> element was found .. 0 or 1 allowed");
          bl3 = false;
        } else if (n2 === 1) {
          this.setMessage(MessageType.PASSED, "AnnotationRules::verifyAssetOptional()", "0 or 1 <description> element was found");
          if (!this.verifyDescription(node as Element, this.elemNum + ".3")) {
            bl3 = false;
          }
        }
        bl6 = true;
      }
      this.optionalNotUsed = false;
    }
    return bl && bl2 && bl3;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyPerson(node: Element, string: string): boolean {
    let bl = true;
    let string2 = "";
    let bl2 = false;
    let string3 = "";
    const n = 1000;
    const nodeList = childNodes(node);
    // nodeList != null: getChildNodes() never answers null
    for (let i = 0; i < nodeList.length; ++i) {
      let node3: XNode;
      const node2 = nodeList[i]!;
      if (node2.nodeType !== ELEMENT_NODE || !eqIgnoreCase((string2 = (node2 as Element).localName), "vcard")) continue;
      if (!bl2) {
        this.setMessage(MessageType.INFO, "AnnotationRules::verifyPerson()", "Testing element <vcard>");
        bl2 = true;
      }
      // (nodeList2 = (node3 = nodeList.item(i)).getChildNodes()) == null never holds
      node3 = nodeList[i]!;
      const nodeList2 = childNodes(node3 as Element);
      for (let j = 0; j < nodeList2.length; ++j) {
        node3 = nodeList2[j]!;
        if (!isTextOrCdata(node3)) continue;
        this.setMessage(MessageType.INFO, "AnnotationRules()::verifyPerson()", "Testing element <vcard> for character length..");
        string3 = string3 + this.getTaggedData(node2 as Element);
      }
      if (string3.length > n) {
        this.setMessage(MessageType.WARNING, "AnnotationRules::verifyPerson()", "The text contained in element " + string + "<person> is greater" + " than " + n);
        continue;
      }
      if (string3.length < 1) {
        bl = false;
        this.setMessage(MessageType.FAILED, "AnnotationRules::verifyPerson()", "No text was found in element " + string + " <person> and fails the minimum " + "character length test");
        continue;
      }
      this.setMessage(MessageType.PASSED, "AnnotationRules::verifyPerson()", "Character length for element " + string + " <person> has been verified");
    }
    if (!bl2) {
      bl = false;
      this.setMessage(MessageType.FAILED, "AnnotationRules::verifyPerson()", "No vcard element was found in element " + string + " <person>");
    }
    void string2;
    return bl;
  }

  private verifyDate(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = false;
    let bl4 = false;
    this.setMessage(MessageType.INFO, "AnnotationRules::verifyDate()", "Testing element " + string + " <date> for " + "Element <datetime>...");
    for (const node2 of childNodes(node)) {
      let datetypeRules: DatetypeRules;
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "datetime")) {
        if (!bl3) {
          this.setMessage(MessageType.INFO, "AnnotationRules::verifyDate()", "Testing element <datetime> for multiplicity...");
          this.setMessage(MessageType.PASSED, "AnnotationRules::verifyDate()", "Element <datetime> existed 1 and only 1 time");
          bl3 = true;
        }
        datetypeRules = new DatetypeRules(node2 as Element);
        bl = datetypeRules.verifyDatetime();
        this.appendMessages(datetypeRules.getMessages());
        continue;
      }
      if (!eqIgnoreCase(string2, "description")) continue;
      if (!bl4) {
        this.setMessage(MessageType.INFO, "AnnotationRules::verifyDate()", "Testing element <description>...");
        this.setMessage(MessageType.INFO, "AnnotationRules::verifyDate()", "Testing element <description> for multiplicity...");
        this.setMessage(MessageType.PASSED, "AnnotationRules::verifyDate()", "Element <description> existed 0 or 1 time");
        bl4 = true;
      }
      datetypeRules = new DatetypeRules(node2 as Element);
      bl2 = datetypeRules.verifyDescription();
      this.appendMessages(datetypeRules.getMessages());
    }
    if (!bl3) {
      this.setMessage(MessageType.INFO, "AnnotationRules::verifyRole()", "Testing element <datetime> for multiplicity...");
      this.setMessage(MessageType.FAILED, "AnnotationRules::verifyRole()", "Element <datetime> was not found and must appear 1 and only 1 time");
    }
    return bl2 && bl;
  }

  private verifyDescription(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<description>", string, 1000);
    return bl;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
