/** Port of org.adl.datamodels.Element (one SCORM 1.2 data model element and its access rules). */

export type ValidatorName =
  | "checkBlank"
  | "checkBoolean"
  | "checkFeedback"
  | "checkString255"
  | "checkString4096"
  | "checkScoreDecimal"
  | "checkDecimal"
  | "checkVocabulary"
  | "checkIdentifier"
  | "checkInteger"
  | "checkSInteger"
  | "checkTime"
  | "checkTimespan";

export type VocabularyName =
  | "NULL"
  | "Mode"
  | "Status"
  | "Exit"
  | "Credit"
  | "Entry"
  | "TimeLimitAction"
  | "Interaction"
  | "Result";

export class Element {
  private value: string;
  private type: ValidatorName | "";
  private writeable: boolean;
  private implemented: boolean;
  private initialized: boolean;
  private readable: boolean;
  private mandatory: boolean;
  private vocabularyType: VocabularyName | "";

  /** new Element(value, type, vocabularyType, writeable, readable, mandatory); no arguments = Element(). */
  constructor(
    value?: string,
    type?: ValidatorName,
    vocabularyType?: VocabularyName,
    writeable?: boolean,
    readable?: boolean,
    mandatory?: boolean,
  ) {
    if (value === undefined) {
      this.value = "";
      this.type = "";
      this.vocabularyType = "";
      this.writeable = false;
      this.readable = false;
      this.initialized = false;
      this.implemented = false;
      this.mandatory = false;
      return;
    }
    this.value = value;
    this.type = type ?? "";
    this.vocabularyType = vocabularyType ?? "";
    this.writeable = writeable ?? false;
    this.readable = readable ?? false;
    // value.equalsIgnoreCase("") is just an emptiness test
    this.initialized = value !== "";
    this.mandatory = mandatory ?? false;
    this.implemented = true;
  }

  isWriteable(): boolean {
    return this.writeable;
  }
  isImplemented(): boolean {
    return this.implemented;
  }
  isInitialized(): boolean {
    return this.initialized;
  }
  isReadable(): boolean {
    return this.readable;
  }
  isMandatory(): boolean {
    return this.mandatory;
  }
  getVocabularyType(): VocabularyName | "" {
    return this.vocabularyType;
  }
  getValue(): string {
    return this.value;
  }
  setValue(v: string): void {
    this.value = v;
    this.initialized = true;
  }
  getType(): ValidatorName | "" {
    return this.type;
  }
}
