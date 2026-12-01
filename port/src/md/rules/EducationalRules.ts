/**
 * org.adl.testsuite.metadata.rules.EducationalRules, ported exactly (CFR-decompiled source is the authority).
 *
 * Quirks kept:
 *   - verifyAssetMandatory returns false (no mandatory sub-elements) and writes nothing
 *   - single-occurrence elements (interactivitytype, interactivitylevel, semanticdensity, difficulty,
 *     typicallearningtime, description) are tested only at their first occurrence, and with more than one
 *     only the multiplicity FAILED is written; multi-occurrence elements (learningresourcetype,
 *     intendedenduserrole, context, typicalagerange, language) get their multiplicity message once and are
 *     verified at every occurrence, and their "More than N" is only a WARNING
 *   - the vocabulary kind differs per element: restricted (true) for interactivitytype, interactivitylevel,
 *     semanticdensity, intendedenduserrole and difficulty; best practice (false) for learningresourcetype
 *     and context
 *   - the vocabulary token "Self Assesment" is misspelled, as in the original, and comparisons are
 *     case-sensitive (MetadataUtil)
 *   - verifyTypicallearningtime returns bl3 && bl4: a <datetime> that fails DatetypeRules.verifyDatetime
 *     does not fail it, a missing <datetime> does; every <datetime> and <description> child is checked,
 *     the "1 and only 1" / "0 or 1" PASSED messages are written at the first one whatever the count, and the
 *     missing-datetime messages name EducationalRules::verifyRole()
 *   - verifyLanguage's PASSED location is "EducationalRules::verifyverifyLanguage()"
 *   - optionalNotUsed is cleared by any optional element, including ones whose test failed
 *
 * The Java private no-arg constructor is dropped (TypeScript allows one constructor). DebugIndicator.ON
 * is false in the original, so its blocks are dropped.
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { ELEMENT_NODE, type Element } from "../../cp/dom.ts";
import { MessageType } from "../../cp/messages.ts";
import { MetadataUtil, childNodes, isTextOrCdata } from "../util.ts";
import { DatetypeRules } from "./DatetypeRules.ts";

export class EducationalRules extends MetadataUtil {
  private elemNum: string;
  private educationalNode: Element;
  private optionalNotUsed = true;

  constructor(node: Element, string: string) {
    super();
    this.educationalNode = node;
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
    let bl4 = true;
    let bl5 = true;
    let bl6 = true;
    let bl7 = true;
    let bl8 = true;
    let bl9 = true;
    let bl10 = true;
    let bl11 = true;
    let bl12 = false;
    let bl13 = false;
    let bl14 = false;
    let bl15 = false;
    let bl16 = false;
    let bl17 = false;
    let bl18 = false;
    let bl19 = false;
    let bl20 = false;
    let bl21 = false;
    let bl22 = false;
    for (const node of childNodes(this.educationalNode)) {
      let n2: number;
      if (node.nodeType !== ELEMENT_NODE) continue;
      const string = (node as Element).localName;
      if (eqIgnoreCase(string, "interactivitytype")) {
        if (!bl12) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <interactivitytype>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".1 <interactivitytype> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "EducationalRules::verifyAssetOptional()", "More than 1 <interactivitytype> element was found...0 or 1 allowed");
            bl = false;
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "0 or 1 <interactivitytype> element was found");
            if (!this.verifyInteractivitytype(node as Element)) {
              bl = false;
            }
          }
          bl12 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "learningresourcetype")) {
        if (!bl13) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <learningresourcetype>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".2 <learningresourcetype> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "EducationalRules::verifyAssetOptional()", "More than 10 <learningresourcetype> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "10 or less <learningresourcetype> elements were found");
          }
          bl13 = true;
        }
        if (!this.verifyLearningresourcetype(node as Element)) {
          bl2 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "interactivitylevel")) {
        if (!bl14) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <interactivitylevel>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".3 <interactivitylevel> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "EducationalRules::verifyAssetOptional()", "More than 1 <interactivitylevel> element was found...0 or 1 allowed");
            bl3 = false;
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "0 or 1 <interactivitylevel> element was found");
            if (!this.verifyInteractivitylevel(node as Element)) {
              bl3 = false;
            }
          }
          bl14 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "semanticdensity")) {
        if (!bl15) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <semanticdensity>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".4 <semanticdensity> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "EducationalRules::verifyAssetOptional()", "More than 1 <semanticdensity> element was found...0 or 1 allowed");
            bl4 = false;
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "0 or 1 <semanticdensity> element was found");
            if (!this.verifySemanticdensity(node as Element)) {
              bl4 = false;
            }
          }
          bl15 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "intendedenduserrole")) {
        if (!bl16) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".5 <intendedenduserrole>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".5 <intendedenduserrole> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "EducationalRules::verifyAssetOptional()", "More than 10 <intendedenduserrole> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "10 or less <intendedenduserrole> elements were found");
          }
          bl16 = true;
        }
        if (!this.verifyIntendedenduserrole(node as Element)) {
          bl5 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "context")) {
        if (!bl17) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".6 <context>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".6 <context> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 10) {
            this.setMessage(MessageType.WARNING, "EducationalRules::verifyAssetOptional()", "More than 10 <context> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "10 or less <context> elements were found");
          }
          bl17 = true;
        }
        if (!this.verifyContext(node as Element)) {
          bl6 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "typicalagerange")) {
        if (!bl18) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".7 <typicalagerange>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".7 <typicalagerange> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 5) {
            this.setMessage(MessageType.WARNING, "EducationalRules::verifyAssetOptional()", "More than 5 <typicalagerange> elements were found");
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "5 or less <typicalagerange> elements were found");
          }
          bl18 = true;
        }
        if (!this.verifyTypicalagerange(node as Element, this.elemNum + ".7")) {
          bl7 = false;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "difficulty")) {
        if (!bl19) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".8 <difficulty>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".8 <difficulty> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "EducationalRules::verifyAssetOptional()", "More than 1 <difficulty> element was found...0 or 1 allowed");
            bl8 = false;
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "0 or 1 <difficulty> element was found");
            if (!this.verifyDifficulty(node as Element)) {
              bl8 = false;
            }
          }
          bl19 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "typicallearningtime")) {
        if (!bl20) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".9 <typicallearningtime>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".9 <typicallearningtime> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "EducationalRules::verifyAssetOptional()", "More than 1 <typicallearningtime> element was found...0 or 1 allowed");
            bl9 = false;
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "0 or 1 <typicallearningtime> element was found");
            if (!this.verifyTypicallearningtime(node as Element, this.elemNum + ".9")) {
              bl9 = false;
            }
          }
          bl20 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (eqIgnoreCase(string, "description")) {
        if (!bl21) {
          this.setMessage(MessageType.OTHER, "", "");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".10 <description>...");
          this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".10 <description> for multiplicity...");
          n2 = this.getMultiplicityUsed(this.educationalNode, string);
          if (n2 > 1) {
            this.setMessage(MessageType.FAILED, "EducationalRules::verifyAssetOptional()", "More than 1 <description> element was found...0 or 1 allowed");
            bl10 = false;
          } else {
            this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "0 or 1 <description> element was found");
            if (!this.verifyDescription(node as Element, this.elemNum + ".10")) {
              bl10 = false;
            }
          }
          bl21 = true;
        }
        this.optionalNotUsed = false;
        continue;
      }
      if (!eqIgnoreCase(string, "language")) continue;
      if (!bl22) {
        this.setMessage(MessageType.OTHER, "", "");
        this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".11 <language>...");
        this.setMessage(MessageType.INFO, "EducationalRules::verifyAssetOptional()", "Testing element " + this.elemNum + ".11 <language> for multiplicity...");
        n2 = this.getMultiplicityUsed(this.educationalNode, string);
        if (n2 > 10) {
          this.setMessage(MessageType.WARNING, "EducationalRules::verifyAssetOptional()", "More than 10 <language> elements were found");
        } else {
          this.setMessage(MessageType.PASSED, "EducationalRules::verifyAssetOptional()", "10 or less <language> elements were found");
        }
        bl22 = true;
      }
      if (!this.verifyLanguage(node as Element, this.elemNum + ".11")) {
        bl11 = false;
      }
      this.optionalNotUsed = false;
    }
    return bl && bl2 && bl3 && bl4 && bl5 && bl6 && bl7 && bl8 && bl9 && bl10 && bl11;
  }

  verifyScoOptional(): boolean {
    return this.verifyAssetOptional();
  }

  verifyCaOptional(): boolean {
    return this.verifyScoOptional();
  }

  private verifyInteractivitytype(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabInteractivitytype();
    const bl = this.verifyVocabulary(node, vector, "interactivitytype", bl2);
    return bl;
  }

  private verifyLearningresourcetype(node: Element): boolean {
    const bl2 = false;
    const vector = this.buildVocabLearningresourcetype();
    const bl = this.verifyVocabulary(node, vector, "learningresourcetype", bl2);
    return bl;
  }

  private verifyInteractivitylevel(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabInteractivitylevel();
    const bl = this.verifyVocabulary(node, vector, "interactivitylevel", bl2);
    return bl;
  }

  private verifySemanticdensity(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabSemanticdensity();
    const bl = this.verifyVocabulary(node, vector, "semanticdensity", bl2);
    return bl;
  }

  private verifyIntendedenduserrole(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabIntendedenduserrole();
    const bl = this.verifyVocabulary(node, vector, "intendedenduserrole", bl2);
    return bl;
  }

  private verifyContext(node: Element): boolean {
    const bl2 = false;
    const vector = this.buildVocabContext();
    const bl = this.verifyVocabulary(node, vector, "context", bl2);
    return bl;
  }

  private verifyTypicalagerange(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<typicalagerange>", string, 1000);
    return bl;
  }

  private verifyDifficulty(node: Element): boolean {
    const bl2 = true;
    const vector = this.buildVocabDifficulty();
    const bl = this.verifyVocabulary(node, vector, "difficulty", bl2);
    return bl;
  }

  private verifyTypicallearningtime(node: Element, string: string): boolean {
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    this.setMessage(MessageType.INFO, "EducationalRules::verifyTypicallearningtime()", "Testing element " + string + " <typicallearningtime> for " + "Element <datetime>...");
    for (const node2 of childNodes(node)) {
      let datetypeRules: DatetypeRules;
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "datetime")) {
        if (!bl4) {
          this.setMessage(MessageType.INFO, "EducationalRules::verifyTypicallearningtime()", "Testing element <datetime> for multiplicity...");
          this.setMessage(MessageType.PASSED, "EducationalRules::verifyTypicallearningtime()", "Element <datetime> existed 1 and only 1 time");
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
        this.setMessage(MessageType.INFO, "EducationalRules::verifyTypicallearningtime()", "Testing element <description>...");
        this.setMessage(MessageType.INFO, "EducationalRules::verifyTypicallearningtime()", "Testing element <description> for multiplicity...");
        this.setMessage(MessageType.PASSED, "EducationalRules::verifyTypicallearningtime()", "Element <description> existed 0 or 1 time");
        bl5 = true;
      }
      if (!(bl = (datetypeRules = new DatetypeRules(node2 as Element)).verifyDescription())) {
        bl3 = false;
      }
      this.appendMessages(datetypeRules.getMessages());
    }
    if (!bl4) {
      this.setMessage(MessageType.INFO, "EducationalRules::verifyRole()", "Testing element <datetime> for multiplicity...");
      this.setMessage(MessageType.FAILED, "EducationalRules::verifyRole()", "Element <datetime> was not found and must appear 1 and only 1 time");
    }
    void bl;
    void bl2;
    return bl3 && bl4;
  }

  private verifyDescription(node: Element, string: string): boolean {
    const bl = this.verifyLangstring(node, "<description>", string, 1000);
    return bl;
  }

  private verifyLanguage(node: Element, string: string): boolean {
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
      this.setMessage(MessageType.FAILED, "EducationalRules::verifyLanguage()", "No data was found in element <language> and fails the minimum character length test");
    } else if (n === 1) {
      for (const node2 of nodeList) {
        if (!isTextOrCdata(node2)) continue;
        this.setMessage(MessageType.INFO, "EducationalRules::verifyLanguage()", "Testing element " + string + " <language> for " + "character length...");
        string2 = this.getTaggedData(node);
        if (string2.length > n2) {
          this.setMessage(MessageType.WARNING, "EducationalRules::verifyLanguage()", "The text contained in element " + string + " <language> is greater than " + n2);
          continue;
        }
        if (string2.length < 1) {
          bl = false;
          this.setMessage(MessageType.FAILED, "EducationalRules::verifyLanguage()", "No text was found in element " + string + " <language> and fails the minimum " + "character length test");
          continue;
        }
        this.setMessage(MessageType.PASSED, "EducationalRules::verifyverifyLanguage()", "Character length for element " + string + " <language> has been verified");
      }
    } else {
      bl = false;
      this.setMessage(MessageType.FAILED, "EducationalRules::verifyLanguage()", "Too many text strings were found in <language> and fails the test");
    }
    return bl;
  }

  private buildVocabInteractivitytype(): string[] {
    const vector: string[] = [];
    vector.push("Active");
    vector.push("Expositive");
    vector.push("Mixed");
    vector.push("Undefined");
    return vector;
  }

  private buildVocabLearningresourcetype(): string[] {
    const vector: string[] = [];
    vector.push("Exercise");
    vector.push("Simulation");
    vector.push("Questionnaire");
    vector.push("Diagram");
    vector.push("Figure");
    vector.push("Graph");
    vector.push("Index");
    vector.push("Slide");
    vector.push("Table");
    vector.push("Narrative Text");
    vector.push("Exam");
    vector.push("Experiment");
    vector.push("Problem Statement");
    vector.push("Self Assesment");
    return vector;
  }

  private buildVocabInteractivitylevel(): string[] {
    const vector: string[] = [];
    vector.push("very low");
    vector.push("low");
    vector.push("medium");
    vector.push("high");
    vector.push("very high");
    return vector;
  }

  private buildVocabSemanticdensity(): string[] {
    const vector: string[] = [];
    vector.push("very low");
    vector.push("low");
    vector.push("medium");
    vector.push("high");
    vector.push("very high");
    return vector;
  }

  private buildVocabIntendedenduserrole(): string[] {
    const vector: string[] = [];
    vector.push("Teacher");
    vector.push("Author");
    vector.push("Learner");
    vector.push("Manager");
    return vector;
  }

  private buildVocabContext(): string[] {
    const vector: string[] = [];
    vector.push("Primary Education");
    vector.push("Secondary Education");
    vector.push("Higher Education");
    vector.push("University First Cycle");
    vector.push("University Second Cycle");
    vector.push("University Postgrade");
    vector.push("Technical School First Cycle");
    vector.push("Technical School Second Cycle");
    vector.push("Professional Formation");
    vector.push("Continuous Formation");
    vector.push("Vocational Training");
    return vector;
  }

  private buildVocabDifficulty(): string[] {
    const vector: string[] = [];
    vector.push("very easy");
    vector.push("easy");
    vector.push("medium");
    vector.push("difficult");
    vector.push("very difficult");
    return vector;
  }

  getOptionalNotUsed(): boolean {
    return this.optionalNotUsed;
  }
}
