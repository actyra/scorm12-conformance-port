/**
 * org.adl.testsuite.metadata.MetadataUtil, ported exactly. Every rule class extends it.
 *
 * The rules read the DOM of MetaDataDOMParser.validate()'s second parse, which is not pruned again, so
 * whatever text, CDATA and processing-instruction nodes that parse produced are what they count.
 *
 * Quirks kept:
 *   - getMultiplicityUsed compares local names with equalsIgnoreCase; peek compares them with equals
 *   - getTaxonMultiplicityUsed adds to a counter on the object that is never reset, so a second call
 *     on the same object keeps counting from where the first stopped
 *   - verifyLangstring's multiplicity messages come out once, from inside the loop, at the first
 *     <langstring> child; a <langstring> holding no text, or more than one text/CDATA node, is reported
 *     per element; a single text node holding only whitespace has length 0 after trim
 *   - verifyRestrictedLang compares <source> and <value> text with equals (case matters), and the
 *     "1 and only 1 <langstring>" PASSED message is written whatever the count
 *   - verifyBestPracticeLang tests string2.equals("value") (case matters) where the other branch uses
 *     equalsIgnoreCase("source"); the type/name state (typeNotUsed, typeAndNameResult, validTypeValue,
 *     notBest, valueOfType) lives on the object and carries from one call to the next
 *   - verifyVocabulary's multiplicity messages say "existed 1 and only 1 time" whatever the count, and
 *     the result is that of the last <source> and last <value> child tested
 *   - getTaggedData concatenates the trimmed value of every text and CDATA child (String.trim: only
 *     characters up to U+0020)
 */
import { eqIgnoreCase } from "../datamodel/errors.ts";
import { CDATA_SECTION_NODE, ELEMENT_NODE, TEXT_NODE, type Element, type Parent, type Text, type XNode } from "../cp/dom.ts";
import { MessageType, type Message } from "../cp/messages.ts";
import { javaTrim, throwJava } from "../java/runtime.ts";

/** Node.getChildNodes() of an element or entity reference (the rules only ever ask elements). */
export function childNodes(n: Parent): XNode[] {
  return n.children;
}

/** Node.getLocalName(): an element's local name; null for every other node type. */
export function localNameOf(n: XNode): string | null {
  return n.nodeType === ELEMENT_NODE ? (n as Element).localName : null;
}

/** node.getNodeType() == 3 || node.getNodeType() == 4 */
export function isTextOrCdata(n: XNode): n is Text {
  return n.nodeType === TEXT_NODE || n.nodeType === CDATA_SECTION_NODE;
}

/** Node.getParentNode() of an element, as the rules use it (an element or entity reference parent). */
export function parentOf(e: Element): Parent {
  // the document is the only other parent; no rule asks for the root's parent
  if (e.parent === null) throwJava("NullPointerException", "MetadataUtil: the document element's parent");
  return e.parent;
}

export class MetadataUtil {
  /** protected Vector messages */
  protected messages: Message[] = [];
  private notBest = false;
  private valueOfType = "";
  private typeNotUsed = true;
  private validTypeValue = true;
  private typeAndNameResult = true;
  private taxonCount = 0;

  getMultiplicityUsed(node: Parent, name: string): number {
    let n = 0;
    for (const c of childNodes(node)) {
      if (c.nodeType !== ELEMENT_NODE || !eqIgnoreCase((c as Element).localName, name)) continue;
      ++n;
    }
    return n;
  }

  getTaxonMultiplicityUsed(node: Parent, name: string): number {
    for (const c of childNodes(node)) {
      if (c.nodeType !== ELEMENT_NODE || !eqIgnoreCase((c as Element).localName, name)) continue;
      ++this.taxonCount;
      this.getTaxonMultiplicityUsed(c as Element, name);
    }
    return this.taxonCount;
  }

  allContainAttributes(nodes: XNode[]): boolean {
    let n = 0;
    for (const node of nodes) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      for (const attr of (node as Element).attributes) {
        if (!eqIgnoreCase(attr.localName, "lang")) continue;
        ++n;
      }
    }
    return n === nodes.length;
  }

  verifyLangAttributes(nodes: XNode[]): boolean {
    let bl = true;
    let bl2 = false;
    const values: string[] = [];
    this.setMessage(MessageType.INFO, "MetadataUtil::verifyLangAttributes()", "Testing xml:lang value for element <langstring>...");
    for (const node of nodes) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      for (const attr of (node as Element).attributes) {
        if (!eqIgnoreCase(attr.localName, "lang")) continue;
        values.push(attr.value);
      }
    }
    if (values.length !== 0) {
      bl2 = true;
      const n = values.length;
      for (let i = 0; i < n - 1; ++i) {
        for (let j = i + 1; j < n; ++j) {
          if (values[i] !== values[j]) continue;
          bl = false;
        }
      }
    }
    if (!bl2) {
      this.setMessage(MessageType.INFO, "MetadataUtil::verifyLangAttribute()", "<langstring> element did not contain the optional xml:lang attribute");
    }
    return bl;
  }

  verifyLangstring(node: Element, string: string, string2: string, max: number): boolean {
    let bl = true;
    let bl2 = false;
    let bl3 = true;
    let bl4 = false;
    this.setMessage(MessageType.INFO, "MetadataUtil::verifyLangstring()", "Testing element " + string2 + " " + string + " for element <langstring>...");
    const langstrings: Element[] = [];
    for (const node2 of childNodes(node)) {
      const n2 = this.getMultiplicityUsed(node, "langstring");
      if (node2.nodeType !== ELEMENT_NODE || !eqIgnoreCase((node2 as Element).localName, "langstring")) continue;
      if (!bl4) {
        this.setMessage(MessageType.INFO, "MetadataUtil::verifyLangstring()", "Testing element <langstring> for multiplicity...");
        if (n2 > 10) {
          this.setMessage(MessageType.WARNING, "MetadataUtil::verifyLangstring()", "More than 10 <langstring> elements  were found ");
        } else {
          this.setMessage(MessageType.PASSED, "MetadataUtil::verifyLangstring()", "10 or less <langstring> elements  were found ");
        }
        bl4 = true;
      }
      langstrings.push(node2 as Element);
    }
    if (langstrings.length !== 0 && langstrings.length > 1) {
      bl2 = this.allContainAttributes(langstrings);
      if (bl2) {
        bl3 = this.verifyLangAttributes(langstrings);
        if (!bl3) {
          this.setMessage(MessageType.FAILED, "MetadataUtil::verifyLangstring()", "Multiple <langstring> elements are required to contain a different xml:lang attribute values");
          bl = false;
        } else {
          this.setMessage(MessageType.PASSED, "MetadataUtil::verifyLangstring()", "Multiple <langstring> elements contained different xml:lang attribute values");
        }
      } else {
        this.setMessage(MessageType.FAILED, "MetadataUtil::verifyLangstring()", "Multiple <langstring> elements are required to contain the xml:lang attribute");
        bl = false;
      }
    }
    this.setMessage(MessageType.INFO, "MetadataUtil::verifyLangstring()", "Testing text of element <langstring> for character length...");
    for (const ls of langstrings) {
      const kids = childNodes(ls);
      let n3 = 0;
      for (const k of kids) if (isTextOrCdata(k)) ++n3;
      if (n3 === 0) {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetadataUtil::verifyLangstring()", "No data was found in element " + string + " and fails the minimum " + "character length test");
        continue;
      }
      if (n3 === 1) {
        for (const k of kids) {
          if (!isTextOrCdata(k)) continue;
          const string3 = this.getTaggedData(ls);
          if (string3.length > max) {
            this.setMessage(MessageType.WARNING, "MetadataUtil::verifyLangstring()", "The text contained in element <langstring> is greater than " + max);
            continue;
          }
          if (string3.length < 1) {
            bl = false;
            this.setMessage(MessageType.FAILED, "MetadataUtil::verifyLangstring()", "No text was found in element <langstring> and fails the minimum character length test");
            continue;
          }
          this.setMessage(MessageType.PASSED, "MetadataUtil::verifyLangstring()", "Character length for element <langstring> has been verified");
        }
        continue;
      }
      bl = false;
      this.setMessage(MessageType.FAILED, "MetadataUtil::verifyLangstring()", "Too many text strings were found in <langstring> and fails the test");
      bl = false;
    }
    return bl && bl4 && bl3;
  }

  vocabLangAttributeExist(nodes: XNode[]): boolean {
    let bl = true;
    this.setMessage(MessageType.INFO, "MetadataUtil::vocabLangAttributeExist()", "Testing xml:lang value...");
    for (const node of nodes) {
      if (node.nodeType !== ELEMENT_NODE) continue;
      for (const attr of (node as Element).attributes) {
        if (!eqIgnoreCase(attr.localName, "lang")) continue;
        if (attr.value === "x-none") {
          this.setMessage(MessageType.PASSED, "MetadataUtil::vocabLangAttributeExist()", "<langstring> attribute value 'x-none'  existed");
          continue;
        }
        this.setMessage(MessageType.FAILED, "MetadataUtil::vocabLangAttributeExist()", "<langstring> attribute value did not equal 'x-none' ");
        bl = false;
      }
    }
    return bl;
  }

  verifyRestrictedLang(node: Element, string: string, vocab: string[]): boolean {
    let bl = true;
    let bl2 = false;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    this.setMessage(MessageType.INFO, "MetadataUtil::verifyRestrictedLang()", "Testing element <" + string + "> for element" + " <langstring>...");
    const langstrings: Element[] = [];
    for (const node2 of childNodes(node)) {
      this.getMultiplicityUsed(node, "langstring");
      if (node2.nodeType !== ELEMENT_NODE || !eqIgnoreCase((node2 as Element).localName, "langstring")) continue;
      if (!bl4) {
        this.setMessage(MessageType.INFO, "MetadataUtil::verifyRestrictedLang()", "Testing element <langstring> for multiplicity...");
        this.setMessage(MessageType.PASSED, "MetadataUtil::verifyRestrictedLang()", "1 and only 1 <langstring> element was found");
        bl4 = true;
      }
      langstrings.push(node2 as Element);
    }
    if (langstrings.length !== 0) {
      bl2 = this.allContainAttributes(langstrings);
      if (bl2) {
        bl3 = this.vocabLangAttributeExist(langstrings);
        if (!bl3) {
          this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "<langstring> element in vocabulary type is required to contain the xml:lang attribute with value 'x-none'");
          bl = false;
        }
      } else {
        this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "<langstring> element in vocabulary type is required to contain the xml:lang attribute with value 'x-none'");
        bl = false;
      }
    }
    for (const ls of langstrings) {
      const kids = childNodes(ls);
      let n = 0;
      for (const k of kids) if (isTextOrCdata(k)) ++n;
      if (n === 0) {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "No data was found in element <" + string + "> and fails the minimum character length " + "test");
        continue;
      }
      if (n === 1) {
        for (const k of kids) {
          if (!isTextOrCdata(k)) continue;
          const string2 = this.getTaggedData(ls);
          if (eqIgnoreCase(string, "source")) {
            this.setMessage(MessageType.INFO, "MetadataUtil::verifyRestrictedLang()", "Testing the value of <source>");
            if (string2 !== "LOMv1.0") {
              this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "<source> value found - '" + string2 + "' ");
              this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "Must equal 'LOMv1.0' for Restricted Vocabulary");
              bl = false;
              continue;
            }
            this.setMessage(MessageType.PASSED, "MetadataUtil::verifyRestrictedLang()", "<source> value equals 'LOMv1.0'");
            continue;
          }
          if (!eqIgnoreCase(string, "value")) continue;
          for (const token of vocab) {
            if (string2 !== token) continue;
            bl5 = true;
          }
          this.setMessage(MessageType.INFO, "MetadataUtil::verifyRestrictedLang()", "Testing the value of <value>");
          if (!bl5) {
            this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "Found '" + string2 + "' " + "- Not a valid Restricted Vocabulary token");
            bl = false;
            continue;
          }
          this.setMessage(MessageType.PASSED, "MetadataUtil::verifyRestrictedLang()", "Found '" + string2 + "' " + "- A valid Restricted Vocabulary token");
        }
        continue;
      }
      bl = false;
      this.setMessage(MessageType.FAILED, "MetadataUtil::verifyRestrictedLang()", "Too many text strings were found in <langstring> and fails the test");
      bl = false;
    }
    void bl2;
    return bl;
  }

  verifyBestPracticeLang(node: Element, string: string, string2: string, vocab: string[]): boolean {
    let bl = true;
    let bl2 = false;
    let bl3 = true;
    let bl4 = false;
    let bl5 = false;
    const n3 = 1000;
    this.setMessage(MessageType.INFO, "MetadataUtil::verifyBestPracticeLang()", "Testing element <" + string2 + "> for element" + " <langstring>...");
    const langstrings: Element[] = [];
    for (const node2 of childNodes(node)) {
      this.getMultiplicityUsed(node, "langstring");
      if (node2.nodeType !== ELEMENT_NODE || !eqIgnoreCase((node2 as Element).localName, "langstring")) continue;
      if (!bl4) {
        this.setMessage(MessageType.INFO, "MetadataUtil::verifyBestPracticeLang()", "Testing element <langstring> for multiplicity...");
        this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "1 and only 1 <langstring> element was found");
        bl4 = true;
      }
      langstrings.push(node2 as Element);
    }
    if (langstrings.length !== 0) {
      bl2 = this.allContainAttributes(langstrings);
      if (bl2) {
        bl3 = this.vocabLangAttributeExist(langstrings);
        if (!bl3) {
          this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "<langstring> element in vocabulary type is required to contain the xml:lang attribute with value 'x-none'");
          bl = false;
        }
      } else {
        this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "<langstring> element in vocabulary type is required to contain the xml:lang attribute with value 'x-none'");
        bl = false;
      }
    }
    for (const ls of langstrings) {
      const kids = childNodes(ls);
      let n = 0;
      for (const k of kids) if (isTextOrCdata(k)) ++n;
      if (n === 0) {
        bl = false;
        this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "No data was found in element <" + string2 + "> and fails the minimum character length " + "test");
        continue;
      }
      if (n === 1) {
        for (const k of kids) {
          if (!isTextOrCdata(k)) continue;
          const string3 = this.getTaggedData(ls);
          if (eqIgnoreCase(string2, "source")) {
            this.setMessage(MessageType.INFO, "MetadataUtil::verifyBestPracticeLang()", "Testing the value of <source>");
            if (string3 !== "LOMv1.0") {
              if (this.typeAndNameResult && this.validTypeValue) {
                this.setMessage(MessageType.WARNING, "MetadataUtil::verifyBestPracticeLang()", "<source> value found - '" + string3 + "' ");
                this.setMessage(MessageType.WARNING, "MetadataUtil::verifyBestPracticeLang()", "Must equal 'LOMv1.0' in order to adhear to Best Practice Vocabulary");
                this.notBest = true;
              }
              if (string3.length > n3) {
                this.setMessage(MessageType.WARNING, "MetadataUtil::verifyBestPracticeLang()", "The text contained in source <langstring> is greater than " + n3);
                continue;
              }
              if (string3.length < 1) {
                bl = false;
                this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "No text was found in source <langstring> and fails the minimum character length test");
                continue;
              }
              this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "Found '" + string3 + "' Character " + " length for this value has been " + "verified");
              continue;
            }
            if (this.validTypeValue && this.typeAndNameResult) {
              this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "<source> value equals 'LOMv1.0'");
              this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "<value> must now contain a valid Best Practice Vocabulary token");
              this.notBest = false;
              continue;
            }
            if (string3.length > n3) {
              this.setMessage(MessageType.WARNING, "MetadataUtil::verifyBestPracticeLang()", "The text contained in source <langstring> is greater than " + n3);
              continue;
            }
            if (string3.length < 1) {
              bl = false;
              this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "No text was found in source <langstring> and fails the minimum character length test");
              continue;
            }
            this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "Found '" + string3 + "' Character " + " length for this value has been " + "verified");
            continue;
          }
          if (string2 !== "value") continue;
          if (!this.notBest) {
            for (const token of vocab) {
              if (string3 !== token) continue;
              bl5 = true;
              if (!eqIgnoreCase(string, "type")) continue;
              this.valueOfType = string3;
            }
            this.setMessage(MessageType.INFO, "MetadataUtil::verifyBestPracticeLang()", "Testing the value of <value>");
            if (!bl5) {
              if (!this.notBest) {
                this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "Found '" + string3 + "' " + " - Not a valid Best Practice " + "Vocabulary token");
                bl = false;
              } else {
                this.setMessage(MessageType.WARNING, "MetadataUtil::verifyBestPracticeLang()", "Found '" + string3 + "' " + " - Not a valid Best Practice " + "Vocabulary token");
              }
              if (!eqIgnoreCase(string, "type")) continue;
              this.validTypeValue = false;
              continue;
            }
            this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "Found '" + string3 + "' " + "- A Valid Best Practice Vocabulary token");
            continue;
          }
          if (eqIgnoreCase(string, "type")) {
            this.validTypeValue = false;
          }
          if (string3.length > n3) {
            this.setMessage(MessageType.WARNING, "MetadataUtil::verifyBestPracticeLang()", "The text contained in value <langstring> is greater than " + n3);
            continue;
          }
          if (string3.length < 1) {
            this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "No text was found in value <langstring> and fails the minimum character length test");
            bl = false;
            continue;
          }
          this.setMessage(MessageType.PASSED, "MetadataUtil::verifyBestPracticeLang()", "Found '" + string3 + "' Character " + " length for this value has been " + "verified");
        }
        continue;
      }
      bl = false;
      this.setMessage(MessageType.FAILED, "MetadataUtil::verifyBestPracticeLang()", "Too many text strings were found in <langstring> and fails the test");
      bl = false;
    }
    void bl2;
    return bl;
  }

  verifyVocabulary(node: Element, vocab: string[], string: string, restricted: boolean): boolean {
    let bl3 = false;
    let bl4 = true;
    let bl5 = false;
    let bl6 = true;
    if (eqIgnoreCase(string, "type")) {
      this.typeNotUsed = false;
      this.setMessage(MessageType.INFO, "MetadataUtil::verifyVocabulary()", "Testing for element <name> to accompany  <type>");
      if (!this.peek(parentOf(node), "name")) {
        this.setMessage(MessageType.WARNING, "MetadataUtil::verifyVocabulary()", "No <name> element was detected.  Best Practice vocabulary will NOT be tested for element <type>.  It is recommended that the <type> and <name> elements accompany each other.");
        this.typeAndNameResult = false;
        this.notBest = true;
      } else {
        this.setMessage(MessageType.PASSED, "MetadataUtil::verifyVocabulary()", "<name> element was detected.  Best Practice vocabulary will be tested for element <type>.  It is recommended that the <type> and <name> elements accompany each other.");
      }
    } else if (eqIgnoreCase(string, "name")) {
      this.setMessage(MessageType.INFO, "MetadataUtil::verifyVocabulary()", "Testing for element <type> to accompany  <name>");
      if (this.typeNotUsed) {
        this.setMessage(MessageType.WARNING, "MetadataUtil::verifyVocabulary()", "No <type> element was detected.  Best Practice vocabulary will NOT be tested for element <name>.  It is recommended that the <type> and <name> elements accompany each other.");
        this.typeAndNameResult = false;
        this.notBest = true;
        this.validTypeValue = false;
      } else {
        this.setMessage(MessageType.PASSED, "MetadataUtil::verifyVocabulary()", "<type> element was detected.  Best Practice vocabulary will be tested for element <name>.  It is recommended that the <type> and <name> elements accompany each other.");
      }
      if (!this.validTypeValue && !this.typeNotUsed) {
        this.setMessage(MessageType.INFO, "MetadataUtil::verifyVocabulary()", "Testing if a best practice vocabulary list exists for element <name>");
        this.setMessage(MessageType.WARNING, "MetadataUtil::verifyVocabulary()", "Element 4.4.1 <type> did not adhere to the best practice vocabulary list, so there is no best practice vocabulary list for <name>.");
        this.notBest = true;
      }
    }
    this.setMessage(MessageType.INFO, "MetadataUtil::verifyVocabulary()", "Testing element <" + string + ">" + " for element <source> and <value>...");
    for (const node2 of childNodes(node)) {
      if (node2.nodeType !== ELEMENT_NODE) continue;
      const string2 = (node2 as Element).localName;
      if (eqIgnoreCase(string2, "source")) {
        if (!bl3) {
          this.setMessage(MessageType.INFO, "MetaDataUtil::verifyVocabulary()", "Testing element <source> for multiplicity...");
          this.setMessage(MessageType.PASSED, "MetaDataUtil::verifyVocabulary()", "Element <source> existed 1 and only 1 time");
          bl3 = true;
        }
        if (restricted) {
          bl4 = this.verifyRestrictedLang(node2 as Element, "source", vocab);
          continue;
        }
        bl4 = this.verifyBestPracticeLang(node2 as Element, string, "source", vocab);
        continue;
      }
      if (!eqIgnoreCase(string2, "value")) continue;
      if (!bl5) {
        this.setMessage(MessageType.INFO, "MetaDataUtil::verifyVocabulary()", "Testing element <value> for multiplicity...");
        this.setMessage(MessageType.PASSED, "MetaDataUtil::verifyVocabulary()", "Element <value> existed 1 and only 1 time");
        bl5 = true;
      }
      bl6 = restricted ? this.verifyRestrictedLang(node2 as Element, "value", vocab) : this.verifyBestPracticeLang(node2 as Element, string, "value", vocab);
    }
    return bl4 && bl6;
  }

  getvalueOfType(): string {
    return this.valueOfType;
  }

  getNumMessages(): number {
    return this.messages.length;
  }

  clearMessages(): void {
    this.messages.length = 0;
  }

  /** getMessages(): the Vector itself (a caller's addAll copies it) */
  getMessages(): Message[] {
    return this.messages;
  }

  appendMessages(more: readonly Message[]): void {
    this.messages.push(...more);
  }

  /** new Message(type, text, location): the text is the third argument here, as in the Java call sites */
  setMessage(type: number, location: string, text: string): void {
    this.messages.push({ type, text, location });
  }

  getTaggedData(node: Parent): string {
    let s = "";
    for (const k of childNodes(node)) {
      if (!isTextOrCdata(k)) continue;
      s = s + javaTrim(k.value);
    }
    return s;
  }

  peek(node: Parent, name: string): boolean {
    for (const c of childNodes(node)) {
      if (c.nodeType !== ELEMENT_NODE || (c as Element).localName !== name) continue;
      return true;
    }
    return false;
  }
}
