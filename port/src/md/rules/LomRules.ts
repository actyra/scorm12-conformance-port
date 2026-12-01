/**
 * org.adl.testsuite.metadata.rules.LomRules, ported exactly.
 *
 * Quirks kept:
 *   - a null lom node (no document element) throws NullPointerException at getChildNodes(), in every
 *     verify method, as the original does
 *   - each category's multiplicity messages come once, at its first element, and say "existed 1 and only
 *     1 time" whatever the count (only <relation>, <annotation> and <classification> are counted, against
 *     100 / 30 / 40); every element of a category is tested with a new rule object, and the category's
 *     verdict is that of the LAST one tested
 *   - getMultiplicityUsed compares names case-insensitively
 *   - verifyScoMandatory (and verifyCaMandatory) call TechnicalRules.verifyAssetMandatory and
 *     RightsRules.verifyAssetMandatory, not the Sco methods
 *   - verifyScoOptional (and verifyCaOptional) call RelationRules.verifyAssetOptional; its <relation>
 *     multiplicity INFO and <educational> PASSED carry "LomRules::verifyAssetOptional()" locations
 *   - verifyAssetOptional prints the <lifecycle> and <educational> multiplicity lines but not those of
 *     <metametadata>, <general>, <technical> and <rights>; verifyScoOptional prints <educational>,
 *     <relation> and <annotation> lines but not <classification>'s
 *   - optionalNotUsed: verifyAssetOptional clears it outright for <lifecycle>, <educational>,
 *     <relation>, <annotation> and <classification>, and otherwise ANDs in the child's own flag;
 *     verifyScoOptional ANDs in the child's flag for <lifecycle> and <classification> too. The flag
 *     lives on the object and is never reset, so it carries from one verify call to the next
 *   - the "Testing element element 7 <relation>" / "element element 8 <annotation>" texts are as written
 *   - the DebugIndicator blocks recompute the verdict for printing only; they are dropped (OFF)
 */
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { throwJava } from "../../java/runtime.ts";
import { childNodes, MetadataUtil } from "../util.ts";
import { AnnotationRules } from "./AnnotationRules.ts";
import { ClassificationRules } from "./ClassificationRules.ts";
import { EducationalRules } from "./EducationalRules.ts";
import { GeneralRules } from "./GeneralRules.ts";
import { LifecycleRules } from "./LifecycleRules.ts";
import { MetametadataRules } from "./MetametadataRules.ts";
import { RelationRules } from "./RelationRules.ts";
import { RightsRules } from "./RightsRules.ts";
import { TechnicalRules } from "./TechnicalRules.ts";

export class LomRules extends MetadataUtil {
  private lomNode: Element | null;
  private optionalNotUsed = true;

  constructor(node: Element | null) {
    super();
    this.lomNode = node;
  }

  /** this.lomNode.getChildNodes(): a null lom node throws NullPointerException here */
  private lomChildren(): Element["children"] {
    if (this.lomNode === null) throwJava("NullPointerException", "LomRules: lomNode is null");
    return childNodes(this.lomNode);
  }

  /** this.lomNode as getMultiplicityUsed's argument; non-null once lomChildren() has returned */
  private lom(): Element {
    if (this.lomNode === null) throwJava("NullPointerException", "LomRules: lomNode is null");
    return this.lomNode;
  }

  verifyAssetMandatory(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = false;
    let bl6 = false;
    let bl7 = false;
    let bl8 = false;
    for (const node of this.lomChildren()) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "metametadata")) {
        if (!bl5) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 3 <metametadata>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 3 <metametadata> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetMandatory()", "Element 3 <metametadata> existed 1 and only 1 time");
          bl5 = true;
        }
        const metadataUtil = new MetametadataRules(node as Element, "3");
        bl2 = metadataUtil.verifyAssetMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "general")) {
        if (!bl6) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 1 <general>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 1 <general> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetMandatory()", "Element 1 <general> existed 1 and only 1 time");
          bl6 = true;
        }
        const metadataUtil = new GeneralRules(node as Element, "1");
        bl = metadataUtil.verifyAssetMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "technical")) {
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 4 <technical>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 4 <technical> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetMandatory()", "Element 4 <technical> existed 1 and only 1 time");
          bl7 = true;
        }
        const metadataUtil = new TechnicalRules(node as Element, "4");
        bl3 = metadataUtil.verifyAssetMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (!eqIgnoreCase(string, "rights")) continue;
      if (!bl8) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 6 <rights>...");
        this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 6 <rights> for multiplicity...");
        this.setMessage(MessageType.PASSED, "LomRules::verifyAssetMandatory()", "Element 6 <rights> existed 1 and only 1 time");
        bl8 = true;
      }
      const metadataUtil = new RightsRules(node as Element, "6");
      bl4 = metadataUtil.verifyAssetMandatory();
      this.appendMessages(metadataUtil.getMessages());
    }
    if (!bl5) {
      this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 3 <metametadata> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyAssetMandatory()", "Element 3 <metametadata> was not found and must appear 1 and only 1 time");
    }
    if (!bl6) {
      this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 1 <general> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyAssetMandatory()", "Element 1 <general> was not found and must appear 1 and only 1 time");
    }
    if (!bl7) {
      this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 4 <technical> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyAssetMandatory()", "Element 4 <technical> was not found and must appear 1 and only 1 time");
    }
    if (!bl8) {
      this.setMessage(MessageType.INFO, "LomRules::verifyAssetMandatory()", "Testing element 6 <rights> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyAssetMandatory()", "Element 6 <rights> was not found and must appear 1 and only 1 time");
    }
    return bl2 && bl && bl3 && bl4 && bl5 && bl6 && bl7 && bl8;
  }

  verifyScoMandatory(): boolean {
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
    for (const node of this.lomChildren()) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "metametadata")) {
        if (!bl7) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 3 <metametadata>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 3 <metametadata> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyScoMandatory()", "Element 3 <metametadata> existed 1 and only 1 time");
          bl7 = true;
        }
        const metadataUtil = new MetametadataRules(node as Element, "3");
        bl = metadataUtil.verifyScoMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "general")) {
        if (!bl8) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 1 <general>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 1 <general> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyScoMandatory()", "Element 1 <general> existed 1 and only 1 time");
          bl8 = true;
        }
        const metadataUtil = new GeneralRules(node as Element, "1");
        bl2 = metadataUtil.verifyScoMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "lifecycle")) {
        if (!bl9) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 2 <lifecycle>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 2 <lifecycle> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyScoMandatory()", "Element 2 <lifecycle> existed 1 and only 1 time");
          bl9 = true;
        }
        const metadataUtil = new LifecycleRules(node as Element, "2");
        bl3 = metadataUtil.verifyScoMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "technical")) {
        if (!bl10) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 4 <technical>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 4 <technical> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyScoMandatory()", "Element 4 <technical> existed 1 and only 1 time");
          bl10 = true;
        }
        const metadataUtil = new TechnicalRules(node as Element, "4");
        bl4 = metadataUtil.verifyAssetMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (eqIgnoreCase(string, "rights")) {
        if (!bl11) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 6 <rights>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 6 <rights> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyScoMandatory()", "Element 6 <rights> existed 1 and only 1 time");
          bl11 = true;
        }
        const metadataUtil = new RightsRules(node as Element, "6");
        bl5 = metadataUtil.verifyAssetMandatory();
        this.appendMessages(metadataUtil.getMessages());
        continue;
      }
      if (!eqIgnoreCase(string, "classification")) continue;
      if (!bl12) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 9 <classification>...");
        this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 9 <classification> for multiplicity...");
        const n2 = this.getMultiplicityUsed(this.lom(), string);
        if (n2 > 40) {
          this.setMessage(MessageType.WARNING, "LomRules::verifyScoMandatory()", "More than 40 <classification> elements were found");
          bl12 = true;
        } else {
          this.setMessage(MessageType.PASSED, "LomRules::verifyScoMandatory()", "40 or less <classification> elements were found");
          bl12 = true;
        }
      }
      const metadataUtil = new ClassificationRules(node as Element, "9");
      bl6 = metadataUtil.verifyScoMandatory();
      this.appendMessages(metadataUtil.getMessages());
    }
    if (!bl7) {
      this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 3 <metametadata> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyScoMandatory()", "Element 3 <metametadata> was not found and must appear 1 and only 1 time");
    }
    if (!bl8) {
      this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 1 <general> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyScoMandatory()", "Element 1 <general> was not found and must appear 1 and only 1 time");
    }
    if (!bl9) {
      this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 2 <lifecycle> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyScoMandatory()", "Element 2 <lifecycle> was not found and must appear 1 and only 1 time");
    }
    if (!bl10) {
      this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 4 <technical> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyScoMandatory()", "Element 4 <technical> was not found and must appear 1 and only 1 time");
    }
    if (!bl11) {
      this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 6 <rights> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyScoMandatory()", "Element 6 <rights> was not found and must appear 1 and only 1 time");
    }
    if (!bl12) {
      this.setMessage(MessageType.INFO, "LomRules::verifyScoMandatory()", "Testing element 9 <classification> for multiplicity...");
      this.setMessage(MessageType.FAILED, "LomRules::verifyScoMandatory()", "Element 9 <classification> was not found and must appear 1 or more times");
    }
    return bl && bl2 && bl3 && bl4 && bl5 && bl6 && bl7 && bl8 && bl9 && bl10 && bl11 && bl12;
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
    let bl7 = true;
    let bl8 = true;
    let bl9 = true;
    let bl10 = false;
    let bl11 = false;
    let bl12 = false;
    let bl13 = false;
    let bl14 = false;
    let bl15 = false;
    let bl16 = false;
    let bl17 = false;
    let bl18 = false;
    for (const node of this.lomChildren()) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "metametadata")) {
        if (!bl10) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 3 <metametadata>...");
          bl10 = true;
        }
        const metadataUtil = new MetametadataRules(node as Element, "3");
        bl = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.isOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "general")) {
        if (!bl11) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 1 <general>...");
          bl11 = true;
        }
        const metadataUtil = new GeneralRules(node as Element, "1");
        bl2 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "lifecycle")) {
        if (!bl12) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 2 <lifecycle>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 2 <lifecycle> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetOptional()", "Element 2 <lifecycle> existed 1 and only 1 time");
          bl12 = true;
        }
        const metadataUtil = new LifecycleRules(node as Element, "2");
        bl3 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "technical")) {
        if (!bl13) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 4 <technical>...");
          bl13 = true;
        }
        const metadataUtil = new TechnicalRules(node as Element, "4");
        bl4 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "educational")) {
        if (!bl14) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 5 <educational>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 5 <educational> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetOptional()", "Element 5 <educational> existed 1 and only 1 time");
          bl14 = true;
        }
        const metadataUtil = new EducationalRules(node as Element, "5");
        bl5 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "rights")) {
        if (!bl15) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 6 <rights>...");
          bl15 = true;
        }
        const metadataUtil = new RightsRules(node as Element, "6");
        bl6 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "relation")) {
        if (!bl16) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 7 <relation>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element element 7 <relation> for multiplicity...");
          const n2 = this.getMultiplicityUsed(this.lom(), string);
          if (n2 > 100) {
            this.setMessage(MessageType.WARNING, "LomRules::verifyAssetOptional()", "More than 100 <relation> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "LomRules::verifyAssetOptional()", "100 or less <relation> elements were found");
          }
          bl16 = true;
        }
        const metadataUtil = new RelationRules(node as Element, "7");
        bl7 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "annotation")) {
        if (!bl17) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 8 <annotation>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element element 8 <annotation> for multiplicity...");
          const n3 = this.getMultiplicityUsed(this.lom(), string);
          if (n3 > 30) {
            this.setMessage(MessageType.WARNING, "LomRules::verifyAssetOptional()", "More than 30 <annotation> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "LomRules::verifyAssetOptional()", "30 or less <annotation> elements were found");
          }
          bl17 = true;
        }
        const metadataUtil = new AnnotationRules(node as Element, "8");
        bl8 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "classification")) continue;
      if (!bl18) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 9 <classification>...");
        this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element 9 <classification> for multiplicity...");
        const n4 = this.getMultiplicityUsed(this.lom(), string);
        if (n4 > 40) {
          this.setMessage(MessageType.WARNING, "LomRules::verifyAssetOptional()", "More than 40 <classification> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetOptional()", "40 or less <classification> elements were found");
        }
        bl18 = true;
      }
      const metadataUtil = new ClassificationRules(node as Element, "9");
      bl9 = metadataUtil.verifyAssetOptional();
      this.appendMessages(metadataUtil.getMessages());
      this.optionalNotUsed = false;
    }
    return bl && bl2 && bl3 && bl4 && bl5 && bl6 && bl7 && bl8 && bl9;
  }

  verifyScoOptional(): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = true;
    let bl5 = true;
    let bl6 = true;
    let bl7 = true;
    let bl8 = true;
    let bl9 = true;
    let bl10 = false;
    let bl11 = false;
    let bl12 = false;
    let bl13 = false;
    let bl14 = false;
    let bl15 = false;
    let bl16 = false;
    let bl17 = false;
    let bl18 = false;
    for (const node of this.lomChildren()) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "metametadata")) {
        if (!bl10) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 3 <metametadata>...");
          bl10 = true;
        }
        const metadataUtil = new MetametadataRules(node as Element, "3");
        bl3 = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.isOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "general")) {
        if (!bl11) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 1 <general>...");
          bl11 = true;
        }
        const metadataUtil = new GeneralRules(node as Element, "1");
        bl = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "lifecycle")) {
        if (!bl12) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 2 <lifecycle>...");
          bl12 = true;
        }
        const metadataUtil = new LifecycleRules(node as Element, "2");
        bl2 = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "technical")) {
        if (!bl13) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 4 <technical>...");
          bl13 = true;
        }
        const metadataUtil = new TechnicalRules(node as Element, "4");
        bl4 = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "educational")) {
        if (!bl14) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 5 <educational>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 5 <educational> for multiplicity...");
          this.setMessage(MessageType.PASSED, "LomRules::verifyAssetOptional()", "Element 5 <educational> existed 1 and only 1 time");
          bl14 = true;
        }
        const metadataUtil = new EducationalRules(node as Element, "5");
        bl5 = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "rights")) {
        if (!bl15) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 6 <rights>...");
          bl15 = true;
        }
        const metadataUtil = new RightsRules(node as Element, "6");
        bl6 = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
        continue;
      }
      if (eqIgnoreCase(string, "relation")) {
        if (!bl16) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 7 <relation>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyAssetOptional()", "Testing element element 7 <relation> for multiplicity...");
          const n2 = this.getMultiplicityUsed(this.lom(), string);
          if (n2 > 100) {
            this.setMessage(MessageType.WARNING, "LomRules::verifyScoOptional()", "More than 100 <relation> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "LomRules::verifyScoOptional()", "100 or less <relation> elements were found");
          }
          bl16 = true;
        }
        const metadataUtil = new RelationRules(node as Element, "7");
        bl7 = metadataUtil.verifyAssetOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "annotation")) {
        if (!bl17) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 8 <annotation>...");
          this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element element 8 <annotation> for multiplicity...");
          const n3 = this.getMultiplicityUsed(this.lom(), string);
          if (n3 > 30) {
            this.setMessage(MessageType.WARNING, "LomRules::verifyScoOptional()", "More than 30 <annotation> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "LomRules::verifyScoOptional()", "30 or less <annotation> elements were found");
          }
          bl17 = true;
        }
        const metadataUtil = new AnnotationRules(node as Element, "8");
        bl8 = metadataUtil.verifyScoOptional();
        this.appendMessages(metadataUtil.getMessages());
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "classification")) continue;
      if (!bl18) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "LomRules::verifyScoOptional()", "Testing element 9 <classification>...");
        bl18 = true;
      }
      const metadataUtil = new ClassificationRules(node as Element, "9");
      bl9 = metadataUtil.verifyScoOptional();
      this.appendMessages(metadataUtil.getMessages());
      this.optionalNotUsed = this.optionalNotUsed && metadataUtil.getOptionalNotUsed();
    }
    return bl3 && bl && bl2 && bl4 && bl5 && bl6 && bl7 && bl8 && bl9;
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  isOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
