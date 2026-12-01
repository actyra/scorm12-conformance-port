/**
 * org.adl.parsers.dom.ADLMetadata, ported exactly. Quirks kept:
 *   - schemaMult / schemaversionMult count <schema> children of the <schema> element itself, so they are
 *     0 when the element is present and -1 when it is absent; when absent, the message after the
 *     multiplicity block repeats "Testing element <schema> for minimum conformance"
 *   - a failed <schema> vocabulary test still returns true; <schemaversion>'s vocabulary is tested only
 *     when <schema> is "ADL SCORM" (ignoring case)
 *   - the smallest-permitted-maximum messages name element <metadata>, and the schema one has no space
 *     before "element"
 *   - <location> is URL-decoded when read (URLDecoder.decode, which throws on a bad escape)
 */
import { eqIgnoreCase } from "../../datamodel/errors.ts";
import { isElement, parentElement, type Element } from "../dom.ts";
import { MessageClassification, MessageType } from "../messages.ts";
import { checkJavaUrl, urlDecode } from "../platform.ts";
import { ADLCPLocationRules, MetadataRules, SchemaRules, SchemaversionRules } from "../rules.ts";
import { ADLElement } from "./element.ts";

export interface FileProbe {
  /** new java.io.File(path).isFile() */
  isFile(path: string): boolean;
}

export class ADLMetadata extends ADLElement {
  metadataRoot: Element | null = null;
  parentElementName = "";
  parentElementID = "";
  schema = "";
  schemaversion = "";
  adlcpLocation = "";
  /**
   * Whether a <location> child was read. CPDOMParser tests getMetadataLocation() with != "", a
   * reference comparison: the field starts as the interned literal "", but getText builds every value
   * from new String(), so any <location>, even an empty one, makes the comparison true.
   */
  adlcpLocationRead = false;
  /** "contentaggregation", "sco", "asset" or "package", from the parent element (fillMetadata) */
  metadataType = "";
  schemaMult = -1;
  schemaversionMult = -1;
  adlcpLocationMult = -1;
  private readonly messageClass = MessageClassification.MINIMUM;

  private readonly files: FileProbe;

  constructor(files: FileProbe) {
    super("metadata");
    this.files = files;
  }

  fillMetadata(node: Element): boolean {
    const parent = parentElement(node)!;
    this.multiplicity = this.getMultiplicityUsed(parent, this.elemName);
    this.parentElementName = parent.localName;
    const p = this.parentElementName;
    this.parentElementID =
      eqIgnoreCase(p, "manifest") || eqIgnoreCase(p, "organization") || eqIgnoreCase(p, "item") || eqIgnoreCase(p, "resource")
        ? this.getAttribute(parent, "identifier")
        : this.getAttribute(parent, "href");
    this.metadataType =
      eqIgnoreCase(p, "organization") || eqIgnoreCase(p, "item")
        ? "contentaggregation"
        : eqIgnoreCase(p, "resource")
          ? eqIgnoreCase(this.getAttribute(parent, "scormtype"), "sco") ? "sco" : "asset"
          : eqIgnoreCase(p, "manifest") ? "package" : "asset";
    for (const c of node.children) {
      if (!isElement(c)) continue;
      if (eqIgnoreCase(c.localName, "schema")) {
        this.schemaMult = this.getMultiplicityUsed(c, "schema");
        this.schema = this.getText(c);
        continue;
      }
      if (eqIgnoreCase(c.localName, "schemaversion")) {
        this.schemaversionMult = this.getMultiplicityUsed(c, "schemaversion");
        this.schemaversion = this.getText(c);
        continue;
      }
      if (eqIgnoreCase(c.localName, "location")) {
        this.adlcpLocationMult = this.getMultiplicityUsed(node, "location");
        this.adlcpLocation = urlDecode(this.getText(c));
        this.adlcpLocationRead = true;
        continue;
      }
      if (!eqIgnoreCase(c.localName, "lom")) continue;
      this.metadataRoot = c;
    }
    return true;
  }

  private isPackageLevel(): boolean {
    const p = this.parentElementName;
    return eqIgnoreCase(p, "manifest") || eqIgnoreCase(p, "resource") || eqIgnoreCase(p, "file");
  }

  private isAggregationLevel(): boolean {
    const p = this.parentElementName;
    return eqIgnoreCase(p, "organization") || eqIgnoreCase(p, "item");
  }

  checkConformance(baseDir: string): boolean {
    const n = this.messageClass;
    const loc = "ADLMetadata::checkConformance()";
    if (this.isPackageLevel()) {
      this.min = MetadataRules.MIN;
      this.max = MetadataRules.MAX;
    } else if (this.isAggregationLevel()) {
      this.min = MetadataRules.AMIN;
      this.max = MetadataRules.AMAX;
    }
    this.messageHandler.addMessage(n, MessageType.INFO, `Testing element <${this.elemName}> for minimum conformance`, loc);
    let bl = this.checkMultiplicityOwn(n, loc);
    bl = this.checkSchema() && bl;
    bl = this.checkSchemaversion() && bl;
    if (this.metadataRoot === null && this.adlcpLocationMult > 0) {
      bl = this.checkADLCPLocation(baseDir) && bl;
    } else if (this.adlcpLocationMult > 0) {
      this.messageHandler.addMessage(n, MessageType.FAILED, "Element <location> can not be used in conjunction with in-line meta-data", loc);
      bl = false;
    }
    return bl;
  }

  checkSchema(): boolean {
    let bl = true;
    const name = "schema";
    const n2 = this.messageClass;
    let n3: number = MessageType.INFO;
    let text = "";
    const loc = "ADLMetadata::checkSchema()";
    let n4 = -1;
    let n5 = -1;
    if (this.isPackageLevel()) {
      n4 = SchemaRules.MIN;
      n5 = SchemaRules.MAX;
    } else if (this.isAggregationLevel()) {
      n4 = SchemaRules.AMIN;
      n5 = SchemaRules.AMAX;
    }
    const spm = SchemaRules.VALUESPM;
    const vocab = SchemaRules.VOCAB;
    text = `Testing element <${name}> for minimum conformance`;
    this.messageHandler.addMessage(n2, n3, text, loc);
    if (this.schemaMult !== -1) {
      if (this.schemaMult >= n4 && this.schemaMult <= n5) {
        n3 = MessageType.PASSED;
        text = `Element <${name}> passed the multiplicity test`;
        bl = true;
      } else if (n4 === n5) {
        n3 = MessageType.FAILED;
        text = `The multiplicity for element <${name}> is ${n4} and only ${n5} and ${this.multiplicity} were found.`;
      } else {
        n3 = MessageType.FAILED;
        text = `The multiplicity for element <${name}> is ${n4} or ${n5} and ${this.multiplicity} were found.`;
      }
    }
    this.messageHandler.addMessage(n2, n3, text, loc);
    const len = this.schema.length;
    if (len > spm) {
      this.messageHandler.addMessage(n2, MessageType.WARNING, `The smallest permitted maximum for the value of element <${this.elemName}> is ${spm} and a length of ${len} was found.`, loc);
    } else {
      this.messageHandler.addMessage(n2, MessageType.PASSED, `The value, "${this.schema}"element <${this.elemName}> passed the smallest permitted maximum test`, loc);
    }
    if (!eqIgnoreCase(this.schema, "")) {
      let found = false;
      for (let i = 0; i < vocab.length && !found; i++) {
        if (!eqIgnoreCase(this.schema, vocab[i]!)) continue;
        this.messageHandler.addMessage(n2, MessageType.PASSED, `Element <${name}> passed the vocabulary test`, loc);
        found = true;
      }
      if (!found) {
        this.messageHandler.addMessage(n2, MessageType.FAILED, `Element <${name}> did not adhere to the restricted vocabulary and failed the vocabulary test`, loc);
        this.messageHandler.addMessage(n2, MessageType.FAILED, `Vocabulary list for element <${name}> is as follows:`, loc);
        for (const v of vocab) this.messageHandler.addMessage(n2, MessageType.FAILED, v, loc);
        bl = true;
      }
    }
    return bl;
  }

  checkSchemaversion(): boolean {
    let bl = true;
    const name = "schemaversion";
    const n2 = this.messageClass;
    let n3: number = MessageType.INFO;
    let text = "";
    const loc = "ADLMetadata::checkSchemaversion()";
    let n4 = -1;
    let n5 = -1;
    if (this.isPackageLevel()) {
      n4 = SchemaversionRules.MIN;
      n5 = SchemaversionRules.MAX;
    } else if (this.isAggregationLevel()) {
      n4 = SchemaversionRules.AMIN;
      n5 = SchemaversionRules.AMAX;
    }
    const spm = SchemaversionRules.VALUESPM;
    const vocab = SchemaversionRules.VOCAB;
    text = `Testing element <${name}> for minimum conformance`;
    this.messageHandler.addMessage(n2, n3, text, loc);
    if (this.schemaversionMult !== -1) {
      if (this.schemaversionMult >= n4 && this.schemaversionMult <= n5) {
        n3 = MessageType.PASSED;
        text = `Element <${name}> passed the multiplicity test`;
        bl = true;
      } else if (n4 === n5) {
        n3 = MessageType.FAILED;
        text = `The multiplicity for element <${name}> is ${n4} and only ${n5} and ${this.multiplicity} were found.`;
      } else {
        n3 = MessageType.FAILED;
        text = `The multiplicity for element <${name}> is ${n4} or ${n5} and ${this.multiplicity} were found.`;
      }
    }
    this.messageHandler.addMessage(n2, n3, text, loc);
    const len = this.schemaversion.length;
    if (len > spm) {
      this.messageHandler.addMessage(n2, MessageType.WARNING, `The smallest permitted maximum for the value of element <${this.elemName}> is ${spm} and a length of ${len} was found.`, loc);
    } else {
      this.messageHandler.addMessage(n2, MessageType.PASSED, `The value, "${this.schemaversion}" element <${this.elemName}> passed the smallest permitted maximum test`, loc);
    }
    if (eqIgnoreCase(this.schema, "ADL SCORM")) {
      let found = false;
      for (let i = 0; i < vocab.length && !found; i++) {
        if (!eqIgnoreCase(this.schemaversion, vocab[i]!)) continue;
        this.messageHandler.addMessage(n2, MessageType.PASSED, `Element <${name}> passed the vocabulary test`, loc);
        found = true;
      }
      if (!found) {
        this.messageHandler.addMessage(n2, MessageType.FAILED, `Element <${name}> did not adhere to the restricted vocabulary and failed the vocabulary test`, loc);
        this.messageHandler.addMessage(n2, MessageType.FAILED, `Vocabulary list for element <${name}> is as follows:`, loc);
        for (const v of vocab) this.messageHandler.addMessage(n2, MessageType.FAILED, v, loc);
        bl = false;
      }
    }
    return bl;
  }

  checkADLCPLocation(baseDir: string): boolean {
    const loc = "ADLMetadata::checkADLCPLocation()";
    let bl = true;
    const name = "location";
    const n = this.messageClass;
    let n2: number = MessageType.INFO;
    let text = `Testing element <${name}> for minimum comformance`;
    const min: number = ADLCPLocationRules.MIN;
    const max: number = ADLCPLocationRules.MAX;
    const spm = ADLCPLocationRules.VALUESPM;
    this.messageHandler.addMessage(n, n2, text, loc);
    if (this.adlcpLocationMult !== -1) {
      if (this.adlcpLocationMult >= min && this.adlcpLocationMult <= max) {
        n2 = MessageType.PASSED;
        text = `Element <${name}> passed the multiplicity test`;
      } else {
        n2 = MessageType.FAILED;
        text =
          min === max
            ? `The multiplicity for element <${name}> is ${min} and only ${max} and ${this.adlcpLocationMult} were found.`
            : `The multiplicity for element <${name}> is ${min} or ${max} and ${this.adlcpLocationMult} were found.`;
        bl = false;
      }
    }
    this.messageHandler.addMessage(n, n2, text, loc);
    if (!eqIgnoreCase(this.adlcpLocation, "")) {
      const len = this.adlcpLocation.length;
      if (len > spm) {
        this.messageHandler.addMessage(n, MessageType.WARNING, `The smallest permitted maximum for the value of element <${name}> is ${spm} and a length of ${len} was found.`, loc);
      } else {
        this.messageHandler.addMessage(n, MessageType.PASSED, `The value, "${this.adlcpLocation}"element <${name}> passed the smallest permitted maximum test`, loc);
      }
      if (this.files.isFile(baseDir + this.adlcpLocation)) {
        this.messageHandler.addMessage(n, MessageType.PASSED, `File "${this.adlcpLocation}" has been detected`, loc);
      } else {
        const url = checkJavaUrl(this.adlcpLocation);
        if (!url.ok) {
          this.messageHandler.addMessage(n, MessageType.FAILED, `URL "${this.adlcpLocation}" could not be detected`, loc);
          bl = false;
        } else if (eqIgnoreCase(url.protocol, "file")) {
          this.messageHandler.addMessage(n, MessageType.FAILED, `File or URL "${this.adlcpLocation}" could not be detected`, loc);
          bl = false;
        } else {
          this.messageHandler.addMessage(n, MessageType.PASSED, `URL "${this.adlcpLocation}" has been detected`, loc);
        }
      }
      if (this.metadataRoot !== null) {
        this.messageHandler.addMessage(
          n,
          MessageType.FAILED,
          "Both the <adlcp:location> element and in-line methods  were found to express metadata.  Only one or the other is allowed, but not both",
          loc,
        );
        bl = false;
      }
    }
    return bl;
  }
}
