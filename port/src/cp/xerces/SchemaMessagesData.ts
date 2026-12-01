/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/schema/SchemaMessageProvider.java: the code constants and fgMessageKeys), Apache Software License 1.1.
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/msg/SchemaMessages.java: the CONTENTS bundle), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * GENERATED from the Java source by port/scripts/gen-xerces-data.ts; the values are the Java literals verbatim.
 */

// codes
export const MSG_BAD_MAJORCODE = 0;
export const MSG_FORMAT_FAILURE = 1;
export const NoValidatorFor = 2;
export const IncorrectDatatype = 3;
export const AttMissingType = 4;
export const NotADatatype = 5;
export const TextOnlyContentWithType = 6;
export const FeatureUnsupported = 7;
export const NestedOnlyInElemOnly = 8;
export const EltRefOnlyInMixedElemOnly = 9;
export const OnlyInEltContent = 10;
export const OrderIsAll = 11;
export const DatatypeWithType = 12;
export const DatatypeQualUnsupported = 13;
export const GroupContentRestricted = 14;
export const UnknownBaseDatatype = 15;
export const BadAttWithRef = 16;
export const NoContentForRef = 17;
export const IncorrectDefaultType = 18;
export const IllegalAttContent = 19;
export const ValueNotInteger = 20;
export const DatatypeError = 21;
export const TypeAlreadySet = 22;
export const GenericError = 23;
export const UnclassifiedError = 24;
export const ContentError = 25;
export const AnnotationError = 26;
export const ListUnionRestrictionError = 27;
export const ProhibitedAttributePresent = 28;
export const UniqueNotEnoughValues = 29;
export const KeyNotEnoughValues = 30;
export const KeyRefNotEnoughValues = 31;
export const DuplicateField = 32;
export const DuplicateUnique = 33;
export const DuplicateKey = 34;
export const KeyNotFound = 35;
export const UnknownField = 36;
export const KeyRefReferNotFound = 37;
export const FixedDiffersFromActual = 38;
export const InvalidBaseType = 39;
export const FieldMultipleMatch = 40;
export const KeyRefOutOfScope = 41;
export const AbsentKeyValue = 42;
export const KeyMatchesNillable = 43;
export const BadMinMaxForAllElem = 44;
export const BadMinMaxForGroupWithAll = 45;
export const SeqChoiceContentRestricted = 46;
export const AllContentRestricted = 47;
export const AllContentLimited = 48;
export const MinMaxOnGroupChild = 49;
export const BadMinMaxForAllGp = 50;
export const SchemaLocation = 51;
export const UniqueParticleAttribution = 52;
export const Con3X3ElementAppearance = 53;
export const Con3X3AttributeAppearance = 54;
export const Con3X3AttributeMustAppear = 55;
export const Con3X3AttributeInvalidValue = 56;
export const CardinalityNotEqual = 57;
export const MSG_MAX_CODE = 58;
export const MSG_NONE = 0;

export const fgMessageKeys: readonly string[] = [
  "BadMajorCode",
  "FormatFailed",
  "NoValidatorFor",
  "IncorrectDatatype",
  "AttMissingType",
  "NotADatatype",
  "TextOnlyContentWithType",
  "FeatureUnsupported",
  "NestedOnlyInElemOnly",
  "EltRefOnlyInMixedElemOnly",
  "OnlyInEltContent",
  "OrderIsAll",
  "DatatypeWithType",
  "DatatypeQualUnsupported",
  "GroupContentRestricted",
  "UnknownBaseDatatype",
  "BadAttWithRef",
  "NoContentForRef",
  "IncorrectDefaultType",
  "IllegalAttContent",
  "ValueNotInteger",
  "DatatypeError",
  "TypeAlreadySet",
  "GenericError",
  "UnclassifiedError",
  "ContentError",
  "AnnotationError",
  "ListUnionRestrictionError",
  "ProhibitedAttributePresent",
  "UniqueNotEnoughValues",
  "KeyNotEnoughValues",
  "KeyRefNotEnoughValues",
  "DuplicateField",
  "DuplicateUnique",
  "DuplicateKey",
  "KeyNotFound",
  "UnknownField",
  "KeyRefReferNotFound",
  "FixedDiffersFromActual",
  "InvalidBaseType",
  "FieldMultipleMatch",
  "KeyRefOutOfScope",
  "AbsentKeyValue",
  "KeyMatchesNillable",
  "BadMinMaxForAllElem",
  "BadMinMaxForGroupWithAll",
  "SeqChoiceContentRestricted",
  "AllContentRestricted",
  "AllContentLimited",
  "MinMaxOnGroupChild",
  "BadMinMaxForAllGp",
  "SchemaLocation",
  "UniqueParticleAttribution",
  "Con3X3ElementAppearance",
  "Con3X3AttributeAppearance",
  "Con3X3AttributeMustAppear",
  "Con3X3AttributeInvalidValue",
  "CardinalityNotEqual",
];

/** ListResourceBundle contents in source order (a later duplicate key wins, as in the bundle's HashMap). */
export const CONTENTS: readonly (readonly [string, string])[] = [
  ["BadMajorCode", "The majorCode parameter to createMessage was out of bounds."],
  ["FormatFailed", "An internal error occurred while formatting the following message:\n  "],
  ["NoValidatorFor", "No validator for datatype {0}"],
  ["IncorrectDatatype", "Incorrect datatype: {0}"],
  ["NotADatatype", "{0} is not a datatype."],
  ["TextOnlyContentWithType", "The content attribute must be 'textOnly' if you specify a type attribute."],
  ["FeatureUnsupported", "{0} is unsupported"],
  ["NestedOnlyInElemOnly", "Nested Element decls only allowed in elementOnly content"],
  ["EltRefOnlyInMixedElemOnly", "Element references only allowed in mixed or elementOnly content"],
  ["OnlyInEltContent", "{0} only allowed in elementOnly content."],
  ["OrderIsAll", "{0} not allowed if the order is all."],
  ["DatatypeWithType", "Datatype qualifiers can only be used if you specify a type attribute."],
  ["DatatypeQualUnsupported", "The datatype qualifier {0} is not supported."],
  ["GroupContentRestricted", "Error: {0} content must be one of choice, all or sequence.  Saw {1}."],
  ["UnknownBaseDatatype", "Unknown base type {0} for type {1}."],
  ["BadAttWithRef", "cannot use ref with any of type, block, final, abstract, nillable, default or fixed."],
  ["NoContentForRef", "Cannot have child content for an element declaration that has a ref attribute"],
  ["IncorrectDefaultType", "Incorrect type for {0}'s default value: {1}"],
  ["IllegalAttContent", "Illegal content {0} in attribute group"],
  ["ValueNotInteger", "Value of {0} is not an integer."],
  ["DatatypeError", "Datatype error: {0}."],
  ["TypeAlreadySet", "The type of the element has already been declared."],
  ["GenericError", "Schema error: {0}."],
  ["UnexpectedError", "UnexpectedError"],
  ["ContentError", "Content (annotation?,..) is incorrect for type {0}"],
  ["AnnotationError", "Annotation can only appear once: type {0}"],
  ["ListUnionRestrictionError", "List | Union | Restriction content is invalid for type {0}"],
  ["ProhibitedAttributePresent", "An attribute declared \"prohibited\" is present in this element definition."],
  ["UniqueNotEnoughValues", "Not enough values specified for <unique> identity constraint specified for element \"{0}\"."],
  ["KeyNotEnoughValues", "Not enough values specified for <key name=\"{1}\"> identity constraint specified for element \"{0}\"."],
  ["KeyRefNotEnoughValues", "Not enough values specified for <keyref name=\"{1}\"> identity constraint specified for element \"{0}\"."],
  ["DuplicateField", "Duplicate match in scope for field \"{0}\"."],
  ["DuplicateUnique", "Duplicate unique value [{0}] declared for identity constraint of element \"{1}\"."],
  ["DuplicateKey", "Duplicate key value [{0}] declared for identity constraint of element \"{1}\"."],
  ["KeyNotFound", "Key with value [{0}] not found for identity constraint of element \"{1}\"."],
  ["UnknownField", "Internal identity constraint error; unknown field \"{0}\"."],
  ["KeyRefReferNotFound", "Key reference declaration \"{0}\" refers to unknown key with name \"{1}\"."],
  ["FixedDiffersFromActual", "The content of this element is not equivalent to the value of the \"fixed\" attribute in the element's declaration in the schema."],
  ["InvalidBaseType", "itemType \"{0}\" must have a variety of atomic or union"],
  ["FieldMultipleMatch", "Identity constraint error:  field \"{0}\" matches more than one value within the scope of its selector; fields must match unique values"],
  ["KeyRefOutOfScope", "Identity Constraint error:  identity constraint \"{0}\" has a keyref which refers to a key or unique that is out of scope."],
  ["AbsentKeyValue", "Identity Constraint error (cvc-identity-constraint.4.2.1):  element \"{0}\" has a key with no value."],
  ["KeyMatchesNillable", "Identity Constraint error (cvc-identity-constraint.4.2.3):  element \"{0}\" has a key which matches an element which has nillable set to true."],
  ["BadMinMaxForAllElem", "cos-all-limited.2:  The {0} attribute of an element in an all schema component must have the value zero or one.  The value \"{1}\" is incorrect."],
  ["BadMinMaxForGroupWithAll", "Error:  cos-all-limited.1.2:  The {0} attribute in a reference to a named model group whose content model is \"all\" must have the value one.  The value \"{1}\" is incorrect."],
  ["SeqChoiceContentRestricted", "Error:  {0} content must be zero or more of element, group, choice, sequence or any.  Saw \"{1}\"."],
  ["AllContentRestricted", "Error:  The content of all is restricted to zero or more elements.  Saw \"{0}\"."],
  ["AllContentLimited", "Error:  cos-all-limited.1.2: A group whose content is \"all\" must only appear as the content type of a complex type definition.  Saw group in \"{0}\"."],
  ["MinMaxOnGroupChild", "Error:  The child ''{1}'' of the named group definition ''{0}'' must not specify either the minOccurs or maxOccurs attribute."],
  ["BadMinMaxForAllGp", "Error:  cos-all-limited.1.2:  The {0} attribute of a model group with \"all\" compositor that is part of a pair that is the content type of a complex type definition must have the value one.  The value \"{1}\" is incorrect."],
  ["SchemaLocation", "Value \"{0}\" is not valid 'schemaLocation' syntax. anyURI must be followed by schema file"],
  ["UniqueParticleAttribution", "Error: cos-nonambig: ({0}) and ({1}) violate the \"Unique Particle Attribution\" rule."],
  ["Con3X3ElementAppearance", "Error: constraint 3.x.3: Element ''{0}'' cannot appear here."],
  ["Con3X3AttributeAppearance", "Error: constraint 3.x.3: Attribute ''{1}'' cannot appear in element ''{0}''."],
  ["Con3X3AttributeMustAppear", "Error: constraint 3.x.3: Attribute ''{1}'' must appear in element ''{0}''."],
  ["Con3X3AttributeInvalidValue", "Error: constraint 3.x.3: Invalid attribute value for ''{1}'' in element ''{0}'': {2}."],
  ["CardinalityNotEqual", "Cardinality of Fields for keyref \"{0}\" and key \"{1}\" must match."],
];
