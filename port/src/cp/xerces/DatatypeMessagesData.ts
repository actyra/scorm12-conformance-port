/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DatatypeMessageProvider.java: the code constants and fgMessageKeys), Apache Software License 1.1.
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/msg/DatatypeMessages.java: the CONTENTS bundle), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * GENERATED from the Java source by port/scripts/gen-xerces-data.ts; the values are the Java literals verbatim.
 */

// codes
export const MSG_BAD_MAJORCODE = 0;
export const MSG_FORMAT_FAILURE = 1;
export const NOT_BOOLEAN = 2;
export const NOT_DECIMAL = 3;
export const NOT_FLOAT = 4;
export const NOT_DOUBLE = 5;
export const INVALID_ENUM_VALUE = 6;
export const OUT_OF_BOUNDS = 7;
export const NOT_ENUM_VALUE = 8;
export const FRACTION_GREATER_TOTALDIGITS = 9;
export const FRACTION_EXCEEDED = 10;
export const TOTALDIGITS_EXCEEDED = 11;
export const ILLEGAL_FACET_VALUE = 12;
export const ILLEGAL_ANYURI_FACET = 13;
export const ILLEGAL_BOOLEAN_FACET = 14;
export const ILLEGAL_BASE64_FACET = 15;
export const ILLEGAL_DATETIME_FACET = 16;
export const ILLEGAL_DECIMAL_FACET = 17;
export const ILLEGAL_DOUBLE_FACET = 18;
export const ILLEGAL_FLOAT_FACET = 19;
export const ILLEGAL_HEXBINARY_FACET = 20;
export const ILLEGAL_NOTATION_FACET = 21;
export const ILLEGAL_QNAME_FACET = 22;
export const ILLEGAL_STRING_FACET = 23;
export const ILLEGAL_LIST_FACET = 24;
export const ILLEGAL_UNION_FACET = 25;
export const ILLEGAL_ANYSIMPLETYPE_FACET = 26;
export const MSG_MAX_CODE = 27;
export const MSG_NONE = 0;

export const fgMessageKeys: readonly string[] = [
  "BadMajorCode",
  "FormatFailed",
  "NotBoolean",
  "NotDecimal",
  "NotFloat",
  "NotDouble",
  "InvalidEnumValue",
  "OutOfBounds",
  "NotAnEnumValue",
  "FractionDigitsLargerThanTotalDigits",
  "FractionDigitsExceeded",
  "TotalDigitsExceeded",
  "IllegalFacetValue",
  "IllegalAnyURIFacet",
  "IllegalBooleanFacet",
  "IllegalBase64Facet",
  "IllegalDateTimeFacet",
  "IllegalDecimalFacet",
  "IllegalDoubleFacet",
  "IllegalFloatFacet",
  "IllegalHexBinaryFacet",
  "IllegalNotationFacet",
  "IllegalQNameFacet",
  "IllegalStringFacet",
  "IllegalListFacet",
  "IllegalUnionFacet",
  "IllegalAnySimpleTypeFacet",
];

/** ListResourceBundle contents in source order (a later duplicate key wins, as in the bundle's HashMap). */
export const CONTENTS: readonly (readonly [string, string])[] = [
  ["BadMajorCode", "The majorCode parameter to createMessage was out of bounds"],
  ["FormatFailed", "An internal error occurred while formatting the following message:\n  "],
  ["NotBoolean", "{0} is not a boolean"],
  ["NotDecimal", "{0} is not a decimal"],
  ["NotFloat", "{0} is not a float"],
  ["NotDouble", "{0} is not a double"],
  ["InvalidEnumValue", "Invalid value for Enum constant: {0}"],
  ["OutOfBounds", "{0} is out of bounds:[ {1} {3} X  {4} {2} ]"],
  ["NotAnEnumValue", "{0} is not one of the specified enum values"],
  ["FractionDigitsLargerThanTotalDigits", "FractionDigits Facet must be less than or equal to TotalDigits Facet"],
  ["TotalDigitsExceeded", "{0} has exceeded the totalDigits Facet {1}"],
  ["FractionDigitsExceeded", "{0} has execeed the fractionDigits Facet {1}"],
  ["IllegalFacetValue", "Illegal value {0} for facet {1}"],
  ["IllegalAnyURIFacet", "Illegal facet {0} for anyURI type"],
  ["IllegalBooleanFacet", "Illegal facet {0} for boolean type"],
  ["IllegalBase64Facet", "Illegal facet {0} for base64Binary type"],
  ["IllegalDateTimeFacet", "Illegal facet {0} for date/time types"],
  ["IllegalDecimalFacet", "Illegal facet {0} for decimal type"],
  ["IllegalDoubleFacet", "Illegal facet {0} for double type"],
  ["IllegalFloatFacet", "Illegal facet {0} for float type"],
  ["IllegalHexBinaryFacet", "Illegal facet {0} for hexBinary type"],
  ["IllegalNotationFacet", "Illegal facet {0} for NOTATION type"],
  ["IllegalQNameFacet", "Illegal facet {0} for  QName type"],
  ["IllegalStringFacet", "Illegal facet {0} for string type"],
  ["IllegalListFacet", "Illegal facet {0} for list type"],
  ["IllegalUnionFacet", "Illegal facet {0} for union type"],
  ["IllegalAnySimpleTypeFacet", "Cannot specify any facet for anySimpleType"],
];
