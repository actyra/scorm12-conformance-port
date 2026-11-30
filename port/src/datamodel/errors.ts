/**
 * Port of org.adl.datamodels.cmi.DMErrorManager.
 *
 * Quirk reproduced: in the original, `currentErrorCode` is a STATIC field, so every instance
 * shares one "last error". `DMErrorManager.resetShared()` restores the class-load state for tests.
 */
import type { CMIRequest } from "./request.ts";

export const ERRORS: readonly (readonly [code: string, description: string, diagnostic: string])[] = [
  ["0", "No Error", "The previous LMS API Function call completed successfully."],
  ["101", "General Exception", "An unspecified, unexpected exception has occurred."],
  ["201", "Invalid argument error", ""],
  ["202", "Element cannot have children", ""],
  ["203", "Element not an array - cannot have count", ""],
  ["301", "Not initialized", "The LMS is not initialized."],
  ["401", "Not implemented error", "The data model element in question was not implemented."],
  [
    "402",
    "Invalid set value, element is a keyword",
    "Trying to set a reserved keyword in the data model.  Trying to set a keyword (_count, _children, or _version).  This is prohibited.",
  ],
  [
    "403",
    "Element is read only",
    "Data Element is Read Only (Not Writeable).  Cannot call LMSSetValue() for the element in question.",
  ],
  [
    "404",
    "Element is write only",
    "Data Element is Write Only (Not Readable).  Cannot call LMSGetValue() for the element in question.",
  ],
  [
    "405",
    "Incorrect Data Type",
    "Invalid Type being used for setting element.  The type being used as the set value argument does not match that of the element being set.",
  ],
];

let currentErrorCode = "0";

/** Java String.equalsIgnoreCase: null is never equal; otherwise per-UTF-16-unit upper/lower compare. */
export function eqIgnoreCase(a: string, b: string | null): boolean {
  if (b === null || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const c1 = a[i];
    const c2 = b[i];
    if (c1 === c2) continue;
    const u1 = c1.toUpperCase();
    const u2 = c2.toUpperCase();
    if (u1.length === 1 && u2.length === 1 && u1 === u2) continue;
    const l1 = u1.length === 1 ? u1.toLowerCase() : c1;
    const l2 = u2.length === 1 ? u2.toLowerCase() : c2;
    if (l1.length === 1 && l2.length === 1 && l1 === l2) continue;
    return false;
  }
  return true;
}

export class DMErrorManager {
  constructor() {
    currentErrorCode = "0";
  }

  static resetShared(): void {
    currentErrorCode = "0";
  }

  recNotImplementedError(_req: CMIRequest): void {
    this.SetCurrentErrorCode("401");
  }

  recKeyWordError(_keyword: string): void {
    this.SetCurrentErrorCode("402");
  }

  recGetKeyWordError(keyword: string): void {
    if (keyword === "_children") this.SetCurrentErrorCode("202");
    else if (keyword === "_count") this.SetCurrentErrorCode("203");
    else this.SetCurrentErrorCode("401");
  }

  GetCurrentErrorCode(): string {
    return currentErrorCode;
  }

  SetCurrentErrorCode(code: string): void {
    currentErrorCode = code;
  }

  ClearCurrentErrorCode(): void {
    currentErrorCode = ERRORS[0][0];
  }

  GetErrorDescription(code: string | null): string {
    return this.getErrorElement(code)[1];
  }

  GetErrorDiagnostic(code: string | null): string {
    return this.getErrorElement(code)[2];
  }

  private getErrorElement(code: string | null): readonly [string, string, string] {
    for (const row of ERRORS) if (eqIgnoreCase(row[0], code)) return row;
    return ["", "", ""];
  }

  isValidErrorCode(code: string | null): boolean {
    return ERRORS.some((row) => eqIgnoreCase(row[0], code));
  }
}
