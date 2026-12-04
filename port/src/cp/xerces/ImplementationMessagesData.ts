/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/ImplementationMessages.java: the code constants and fgMessageKeys), Apache Software License 1.1.
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/msg/ImplementationMessages.java: the CONTENTS bundle), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * GENERATED from the Java source by port/scripts/gen-xerces-data.ts; the values are the Java literals verbatim.
 */

// codes
export const BAD_MAJORCODE = 0;
export const ENC4 = 1;
export const ENC5 = 2;
export const ENC6 = 3;
export const ENC7 = 4;
export const IO0 = 5;
export const VAL_BST = 6;
export const VAL_CMSI = 7;
export const VAL_CST = 8;
export const VAL_LST = 9;
export const VAL_NIICM = 10;
export const VAL_NPCD = 11;
export const VAL_UST = 12;
export const VAL_WCGHI = 13;
export const INT_DCN = 14;
export const INT_PCN = 15;
export const FATAL_ERROR = 16;
export const FORMAT_FAILED = 17;

export const fgMessageKeys: readonly string[] = [
  "BadMajorCode",
  "ENC4",
  "ENC5",
  "ENC6",
  "ENC7",
  "FileNotFound",
  "VAL_BST",
  "VAL_CMSI",
  "VAL_CST",
  "VAL_LST",
  "VAL_NIICM",
  "VAL_NPCD",
  "VAL_UST",
  "VAL_WCGHI",
  "INT_DCN",
  "INT_PCN",
  "FatalError",
  "FormatFailed",
];

/** ListResourceBundle contents in source order (a later duplicate key wins, as in the bundle's HashMap). */
export const CONTENTS: readonly (readonly [string, string])[] = [
  ["BadMajorCode", "The majorCode parameter to createMessage was out of bounds."],
  ["FormatFailed", "An internal error occurred while formatting the following message:\n  "],
  ["ENC4", "Invalid UTF-8 code. (byte: 0x{0})"],
  ["ENC5", "Invalid UTF-8 code. (bytes: 0x{0} 0x{1})"],
  ["ENC6", "Invalid UTF-8 code. (bytes: 0x{0} 0x{1} 0x{2})"],
  ["ENC7", "Invalid UTF-8 code. (bytes: 0x{0} 0x{1} 0x{2} 0x{3})"],
  ["FileNotFound", "File \"{0}\" not found."],
  ["VAL_BST", "Invalid ContentSpecNode.NODE_XXX value for binary op CMNode"],
  ["VAL_CMSI", "Invalid CMStateSet bit index"],
  ["VAL_CST", "Unknown ContentSpecNode.NODE_XXX value"],
  ["VAL_LST", "Invalid ContentSpecNode.NODE_XXX value for leaf CMNode"],
  ["VAL_NIICM", "Only * unary ops should be in the internal content model tree"],
  ["VAL_NPCD", "PCData node found in non-mixed model content"],
  ["VAL_UST", "Invalid ContentSpecNode.NODE_XXX value for unary op CMNode"],
  ["VAL_WCGHI", "The input to whatCanGoHere() is inconsistent"],
  ["INT_DCN", "Internal Error: dataChunk == NULL"],
  ["INT_PCN", "Internal Error: fPreviousChunk == NULL"],
  ["FatalError", "Stopping after fatal error: {0}"],
];
