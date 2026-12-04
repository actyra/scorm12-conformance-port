/**
 * org.adl.parsers.dom.ADLElement, ported exactly, quirks included:
 *   - checkMultiplicity(int, String) tests `multiplicity >= min || multiplicity <= max`, which holds for
 *     every value, so that form always reports "passed the multiplicity test"
 *   - getAttribute sorts the attributes by local name (selection sort, as written) and returns the first
 *     whose local name matches exactly, ignoring namespace
 *   - getSubElement / getTypeAttribute / getIdentifierrefAttribute / getMultiplicityUsed match child
 *     elements by local name, ignoring case
 *   - getText concatenates the trimmed value of each text and CDATA child
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { javaTrim } from "../../java/runtime.ts";
import { CDATA_SECTION_NODE, TEXT_NODE, isElement, type Attr, type Element } from "../dom.ts";
import { MessageHandler, MessageType, type Message } from "../messages.ts";

export class ADLElement {
  readonly messageHandler = new MessageHandler();
  multiplicity = -1;
  min = -1;
  max = -1;
  spm = -1;

  elemName: string;

  constructor(elemName: string) {
    this.elemName = elemName;
  }

  getAttribute(node: Element, name: string): string {
    for (const a of this.sortAttributes(node.attributes)) {
      if (a.localName === name) return a.value;
    }
    return "";
  }

  sortAttributes(attrs: readonly Attr[]): Attr[] {
    const arr = [...attrs];
    const n = arr.length;
    for (let i = 0; i < n - 1; i++) {
      let least = arr[i]!.localName;
      let at = i;
      for (let j = i + 1; j < n; j++) {
        const s = arr[j]!.localName;
        if (s < least) {
          least = s;
          at = j;
        }
      }
      if (at !== i) {
        const t = arr[i]!;
        arr[i] = arr[at]!;
        arr[at] = t;
      }
    }
    return arr;
  }

  private firstChild(node: Element, localName: string): Element | null {
    for (const c of node.children) if (isElement(c) && eqIgnoreCase(c.localName, localName)) return c;
    return null;
  }

  getSubElement(node: Element, localName: string): string {
    const c = this.firstChild(node, localName);
    return c === null ? "" : this.getText(c);
  }

  getTypeAttribute(node: Element, localName: string): string {
    const c = this.firstChild(node, localName);
    return c === null ? "" : this.getAttribute(c, "type");
  }

  getIdentifierrefAttribute(node: Element, localName: string): string {
    const c = this.firstChild(node, localName);
    return c === null ? "" : this.getAttribute(c, "identifierref");
  }

  getText(node: Element): string {
    let s = "";
    for (const c of node.children) {
      if (c.nodeType === TEXT_NODE || c.nodeType === CDATA_SECTION_NODE) s += javaTrim(c.value);
    }
    return s;
  }

  getMultiplicityUsed(node: Element, localName: string): number {
    let n = 0;
    for (const c of node.children) if (isElement(c) && eqIgnoreCase(c.localName, localName)) n++;
    return n;
  }

  /** checkMultiplicity(int, String): the condition is always true (see the file comment). */
  checkMultiplicityOwn(cls: number, location: string): boolean {
    let ok = false;
    let type: number;
    let text: string;
    if (this.multiplicity >= this.min || this.multiplicity <= this.max) {
      type = MessageType.PASSED;
      text = `Element <${this.elemName}> passed the multiplicity test`;
      ok = true;
    } else if (this.min === this.max) {
      type = MessageType.FAILED;
      text = `The multiplicity for element <${this.elemName}> is ${this.min} and only ${this.max} and ${this.multiplicity} were found.`;
    } else if (this.spm > 0) {
      type = MessageType.WARNING;
      text = `The smallest permitted maximum for element <${this.elemName}> is ${this.spm} and ${this.multiplicity} were found.`;
      ok = true;
    } else {
      type = MessageType.FAILED;
      text = `The multiplicity for element <${this.elemName}> is ${this.min} or ${this.max} and ${this.multiplicity} were found.`;
    }
    this.messageHandler.addMessage(cls, type, text, location);
    return ok;
  }

  /** checkMultiplicity(int, String, String, int, int, int): a count against min..max. */
  checkMultiplicityCount(cls: number, location: string, name: string, min: number, max: number, found: number): boolean {
    let ok = false;
    let type: number;
    let text: string;
    if (found >= min && found <= max) {
      type = MessageType.PASSED;
      text = `Element <${name}> passed the multiplicity test`;
      ok = true;
    } else if (min === max) {
      type = MessageType.FAILED;
      text = `The multiplicity for element <${name}> is ${min} and only ${max} and ${found} were found.`;
    } else {
      type = MessageType.FAILED;
      text = `The multiplicity for element <${name}> is ${min} or ${max} and ${found} were found.`;
    }
    this.messageHandler.addMessage(cls, type, text, location);
    return ok;
  }

  /** checkMultiplicity(int, String, String, int, int, String, boolean): a required value must not be blank. */
  checkMultiplicityValue(cls: number, location: string, name: string, min: number, max: number, value: string, isAttribute: boolean): boolean {
    let ok = true;
    if (min > 0) {
      if (eqIgnoreCase(value, "")) {
        this.messageHandler.addMessage(
          cls,
          MessageType.FAILED,
          isAttribute ? `Attribute "${name}" was not found or was left blank.` : `Element <${name}> was not found or was left blank.`,
          location,
        );
        const what = isAttribute ? `The multiplicity for attribute "${name}"` : `The multiplicity for element <${name}>`;
        this.messageHandler.addMessage(cls, MessageType.FAILED, min === max ? `${what} is ${min} and only ${max}` : `${what} is ${min} or ${max}`, location);
        ok = false;
      }
    } else {
      this.messageHandler.addMessage(
        cls,
        MessageType.PASSED,
        isAttribute ? `Attribute "${name}" passed the multiplicity test` : `Element <${name}> passed the multiplicity test`,
        location,
      );
    }
    return ok;
  }

  getMessage(cls: number): Message[] {
    return this.messageHandler.getMessage(cls);
  }
}
