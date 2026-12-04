/**
 * The translation of org.apache.xerces.validators.datatype (src/cp/xerces/datatype) and
 * org.apache.xerces.utils.URI (src/cp/xerces/URI.ts) against the original jar.
 *
 * Every expected line below was recorded from Xerces 1.4.4 in legacy/testsuite.jar under Java 8 Nashorn
 * on 2026-11-30 by the probes oracle/xerces-probes/datatype/probe.js (output probe-out-lf.txt, PROBE_LINES)
 * and probe2.js (output probe2-out.txt, PROBE2_LINES). The two arrays are those outputs
 * verbatim, one string per line. The harness functions below repeat each probe statement for statement
 * against the translation and print each result in the probe's own line format, so a test is a
 * line-by-line comparison with the jar.
 *
 * The probes call XMLCharacterProperties.initCharFlags() first, as a real parse does through its readers;
 * the translation initializes those flags lazily.
 *
 * NOT_MODELED lists the lines where the jar answers but the translation throws XercesNotModeled, because
 * the Java method the jar ran there never ran on the corpus (oracle/cp-xerces-coverage.txt) and is not
 * translated. For those lines the expected output is "<label> => XercesNotModeled" instead of the jar's.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatatypeValidatorFactoryImpl } from "../src/cp/xerces/datatype/DatatypeValidatorFactoryImpl.ts";
import type { DatatypeValidator, StateMessageDatatype } from "../src/cp/xerces/datatype/DatatypeValidator.ts";
import { InvalidDatatypeValueException } from "../src/cp/xerces/datatype/InvalidDatatypeValueException.ts";
import { URI } from "../src/cp/xerces/URI.ts";
import { JavaHashtable, JavaThrowable, XercesNotModeled } from "../src/cp/xerces/java.ts";

/** probe.js output (probe-out-lf.txt), recorded from the jar on 2026-11-30 */
const PROBE_LINES: string[] = [
  "dtd get ID => IDDatatypeValidator ws=2",
  "dtd get IDREF => IDREFDatatypeValidator ws=2",
  "dtd get NMTOKEN => StringDatatypeValidator ws=2",
  "dtd get string => StringDatatypeValidator ws=0",
  "dtd get ENTITY => ENTITYDatatypeValidator ws=2",
  "dtd get NOTATION => NOTATIONDatatypeValidator ws=2",
  "dtd get NCName => null",
  "dtd get boolean => null",
  "dtd ID \"ITEM2\" => ok",
  "dtd ID \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid ID(Name)\" major=-1 minor=-1",
  "dtd ID \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid ID(Name)\" major=-1 minor=-1",
  "dtd ID \"I:TEM2\" => ok",
  "dtd ID \"ÉTAPE2\" => ok",
  "dtd ID \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "dtd ID \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid ID(Name)\" major=-1 minor=-1",
  "dtd ID \"_x\" => ok",
  "dtd ID \"a:\" => ok",
  "dtd ID \":a\" => ok",
  "dtd ID \"a-b.c\" => ok",
  "dtd ID \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid ID(Name)\" major=-1 minor=-1",
  "dtd IDREF \"ITEM2\" => ok",
  "dtd IDREF \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid IDREF(Name)\" major=-1 minor=-1",
  "dtd IDREF \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid IDREF(Name)\" major=-1 minor=-1",
  "dtd IDREF \"I:TEM2\" => ok",
  "dtd IDREF \"ÉTAPE2\" => ok",
  "dtd IDREF \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "dtd IDREF \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid IDREF(Name)\" major=-1 minor=-1",
  "dtd IDREF \"_x\" => ok",
  "dtd IDREF \"a:\" => ok",
  "dtd IDREF \":a\" => ok",
  "dtd IDREF \"a-b.c\" => ok",
  "dtd IDREF \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid IDREF(Name)\" major=-1 minor=-1",
  "dtd NMTOKEN \"ITEM2\" => ok",
  "dtd NMTOKEN \"2ITEM\" => ok",
  "dtd NMTOKEN \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid NMTOKEN\" major=-1 minor=-1",
  "dtd NMTOKEN \"I:TEM2\" => ok",
  "dtd NMTOKEN \"ÉTAPE2\" => ok",
  "dtd NMTOKEN \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "dtd NMTOKEN \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid NMTOKEN\" major=-1 minor=-1",
  "dtd NMTOKEN \"_x\" => ok",
  "dtd NMTOKEN \"a:\" => ok",
  "dtd NMTOKEN \":a\" => ok",
  "dtd NMTOKEN \"a-b.c\" => ok",
  "dtd NMTOKEN \"-ab\" => ok",
  "get anySimpleType => AnySimpleType ws=0",
  "get boolean => BooleanDatatypeValidator ws=2",
  "get float => FloatDatatypeValidator ws=2",
  "get double => DoubleDatatypeValidator ws=2",
  "get decimal => DecimalDatatypeValidator ws=2",
  "get hexBinary => HexBinaryDatatypeValidator ws=2",
  "get base64Binary => Base64BinaryDatatypeValidator ws=2",
  "get anyURI => AnyURIDatatypeValidator ws=2",
  "get QName => QNameDatatypeValidator ws=2",
  "get duration => DurationDatatypeValidator ws=2",
  "get gDay => DayDatatypeValidator ws=2",
  "get time => TimeDatatypeValidator ws=2",
  "get dateTime => DateTimeDatatypeValidator ws=2",
  "get date => DateDatatypeValidator ws=2",
  "get gMonthDay => MonthDayDatatypeValidator ws=2",
  "get gYearMonth => YearMonthDatatypeValidator ws=2",
  "get gYear => YearDatatypeValidator ws=2",
  "get gMonth => MonthDatatypeValidator ws=2",
  "get string => StringDatatypeValidator ws=0",
  "get ID => IDDatatypeValidator ws=2",
  "get IDREF => IDREFDatatypeValidator ws=2",
  "get ENTITY => ENTITYDatatypeValidator ws=2",
  "get NOTATION => NOTATIONDatatypeValidator ws=2",
  "get IDREFS => ListDatatypeValidator ws=2",
  "get ENTITIES => ListDatatypeValidator ws=2",
  "get NMTOKEN => StringDatatypeValidator ws=2",
  "get NMTOKENS => ListDatatypeValidator ws=2",
  "get normalizedString => StringDatatypeValidator ws=1",
  "get token => StringDatatypeValidator ws=2",
  "get language => StringDatatypeValidator ws=2",
  "get Name => StringDatatypeValidator ws=2",
  "get NCName => StringDatatypeValidator ws=2",
  "get integer => DecimalDatatypeValidator ws=2",
  "get nonPositiveInteger => DecimalDatatypeValidator ws=2",
  "get negativeInteger => DecimalDatatypeValidator ws=2",
  "get long => DecimalDatatypeValidator ws=2",
  "get int => DecimalDatatypeValidator ws=2",
  "get short => DecimalDatatypeValidator ws=2",
  "get byte => DecimalDatatypeValidator ws=2",
  "get nonNegativeInteger => DecimalDatatypeValidator ws=2",
  "get unsignedLong => DecimalDatatypeValidator ws=2",
  "get unsignedInt => DecimalDatatypeValidator ws=2",
  "get unsignedShort => DecimalDatatypeValidator ws=2",
  "get unsignedByte => DecimalDatatypeValidator ws=2",
  "get positiveInteger => DecimalDatatypeValidator ws=2",
  "get nosuch => null",
  "boolean \"true\" => ok",
  "boolean \"false\" => ok",
  "boolean \"1\" => ok",
  "boolean \"0\" => ok",
  "boolean \"TRUE\" => InvalidDatatypeValueException: \"TRUE is not a boolean\" major=-1 minor=-1",
  "boolean \"yes\" => InvalidDatatypeValueException: \"yes is not a boolean\" major=-1 minor=-1",
  "boolean \"\" => InvalidDatatypeValueException: \" is not a boolean\" major=-1 minor=-1",
  "boolean \" true\" => InvalidDatatypeValueException: \" true is not a boolean\" major=-1 minor=-1",
  "ID \"ITEM2\" => ok",
  "ID \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ID \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ID \"I:TEM2\" => InvalidDatatypeValueException: \"Value 'I:TEM2' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ID \"ÉTAPE2\" => ok",
  "ID \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "ID \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ID \"_x\" => ok",
  "ID \"a:\" => InvalidDatatypeValueException: \"Value 'a:' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ID \":a\" => InvalidDatatypeValueException: \"Value ':a' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ID \"a-b.c\" => ok",
  "ID \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid ID(NCName)\" major=-1 minor=-1",
  "IDREF \"ITEM2\" => ok",
  "IDREF \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "IDREF \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "IDREF \"I:TEM2\" => InvalidDatatypeValueException: \"Value 'I:TEM2' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "IDREF \"ÉTAPE2\" => ok",
  "IDREF \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "IDREF \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "IDREF \"_x\" => ok",
  "IDREF \"a:\" => InvalidDatatypeValueException: \"Value 'a:' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "IDREF \":a\" => InvalidDatatypeValueException: \"Value ':a' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "IDREF \"a-b.c\" => ok",
  "IDREF \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "NCName \"ITEM2\" => ok",
  "NCName \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid NCName\" major=-1 minor=-1",
  "NCName \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid NCName\" major=-1 minor=-1",
  "NCName \"I:TEM2\" => InvalidDatatypeValueException: \"Value 'I:TEM2' is not a valid NCName\" major=-1 minor=-1",
  "NCName \"ÉTAPE2\" => ok",
  "NCName \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "NCName \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid NCName\" major=-1 minor=-1",
  "NCName \"_x\" => ok",
  "NCName \"a:\" => InvalidDatatypeValueException: \"Value 'a:' is not a valid NCName\" major=-1 minor=-1",
  "NCName \":a\" => InvalidDatatypeValueException: \"Value ':a' is not a valid NCName\" major=-1 minor=-1",
  "NCName \"a-b.c\" => ok",
  "NCName \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid NCName\" major=-1 minor=-1",
  "NMTOKEN \"ITEM2\" => ok",
  "NMTOKEN \"2ITEM\" => ok",
  "NMTOKEN \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid NMTOKEN\" major=-1 minor=-1",
  "NMTOKEN \"I:TEM2\" => ok",
  "NMTOKEN \"ÉTAPE2\" => ok",
  "NMTOKEN \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "NMTOKEN \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid NMTOKEN\" major=-1 minor=-1",
  "NMTOKEN \"_x\" => ok",
  "NMTOKEN \"a:\" => ok",
  "NMTOKEN \":a\" => ok",
  "NMTOKEN \"a-b.c\" => ok",
  "NMTOKEN \"-ab\" => ok",
  "QName \"ITEM2\" => ok",
  "QName \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid QName\" major=-1 minor=-1",
  "QName \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid QName\" major=-1 minor=-1",
  "QName \"I:TEM2\" => ok",
  "QName \"ÉTAPE2\" => ok",
  "QName \"\" => InvalidDatatypeValueException: \"Value '' is not a valid QName\" major=-1 minor=-1",
  "QName \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid QName\" major=-1 minor=-1",
  "QName \"_x\" => ok",
  "QName \"a:\" => InvalidDatatypeValueException: \"Value 'a:' is not a valid QName\" major=-1 minor=-1",
  "QName \":a\" => InvalidDatatypeValueException: \"Value ':a' is not a valid QName\" major=-1 minor=-1",
  "QName \"a-b.c\" => ok",
  "QName \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid QName\" major=-1 minor=-1",
  "Name \"ITEM2\" => ok",
  "Name \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid Name\" major=-1 minor=-1",
  "Name \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid Name\" major=-1 minor=-1",
  "Name \"I:TEM2\" => ok",
  "Name \"ÉTAPE2\" => ok",
  "Name \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "Name \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid Name\" major=-1 minor=-1",
  "Name \"_x\" => ok",
  "Name \"a:\" => ok",
  "Name \":a\" => ok",
  "Name \"a-b.c\" => ok",
  "Name \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid Name\" major=-1 minor=-1",
  "ENTITY \"ITEM2\" => ok",
  "ENTITY \"2ITEM\" => InvalidDatatypeValueException: \"Value '2ITEM' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "ENTITY \"ITEM 2\" => InvalidDatatypeValueException: \"Value 'ITEM 2' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "ENTITY \"I:TEM2\" => InvalidDatatypeValueException: \"Value 'I:TEM2' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "ENTITY \"ÉTAPE2\" => ok",
  "ENTITY \"\" => InvalidDatatypeValueException: \"The length of the content must be greater than 0\" major=-1 minor=-1",
  "ENTITY \"1 2\" => InvalidDatatypeValueException: \"Value '1 2' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "ENTITY \"_x\" => ok",
  "ENTITY \"a:\" => InvalidDatatypeValueException: \"Value 'a:' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "ENTITY \":a\" => InvalidDatatypeValueException: \"Value ':a' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "ENTITY \"a-b.c\" => ok",
  "ENTITY \"-ab\" => InvalidDatatypeValueException: \"Value '-ab' is not a valid ENTITY(NCName)\" major=-1 minor=-1",
  "string \"ITEM2\" => ok",
  "string \"2ITEM\" => ok",
  "string \"ITEM 2\" => ok",
  "string \"I:TEM2\" => ok",
  "string \"ÉTAPE2\" => ok",
  "string \"\" => ok",
  "string \"1 2\" => ok",
  "string \"_x\" => ok",
  "string \"a:\" => ok",
  "string \":a\" => ok",
  "string \"a-b.c\" => ok",
  "string \"-ab\" => ok",
  "token \"ITEM2\" => ok",
  "token \"2ITEM\" => ok",
  "token \"ITEM 2\" => ok",
  "token \"I:TEM2\" => ok",
  "token \"ÉTAPE2\" => ok",
  "token \"\" => ok",
  "token \"1 2\" => ok",
  "token \"_x\" => ok",
  "token \"a:\" => ok",
  "token \":a\" => ok",
  "token \"a-b.c\" => ok",
  "token \"-ab\" => ok",
  "ID-state \"ITEM1\" => ok",
  "ID-state \"ITEM2\" => ok",
  "ID-state \"ITEM1\" => InvalidDatatypeValueException: \"ID 'ITEM1'  has to be unique\" major=76 minor=76",
  "ID-state \"2BAD\" => InvalidDatatypeValueException: \"Value '2BAD' is not a valid ID(NCName)\" major=-1 minor=-1",
  "ids size => 2",
  "IDREF-state \"ITEM1\" => ok",
  "IDREF-state \"RES-1\" => ok",
  "IDREF-state \"zeta\" => ok",
  "IDREF-state \"alpha\" => ok",
  "IDREF-state \"ITEM2\" => ok",
  "IDREF-state \"m9\" => ok",
  "IDREF-state \"RES-1\" => ok",
  "IDREF-state \"b\" => ok",
  "IDREF-state \"2BAD\" => InvalidDatatypeValueException: \"Value '2BAD' is not a valid IDREF(NCName)\" major=-1 minor=-1",
  "refs keys => b,ITEM2,zeta,ITEM1,RES-1,m9,alpha",
  "IDREF-check null => InvalidDatatypeValueException: \"b\" major=81 minor=2",
  "IDREF-check2 null => InvalidDatatypeValueException: \"b\" major=81 minor=2",
  "IDREF-check3 null => ok",
  "anyURI \"100%.htm\" => InvalidDatatypeValueException: \"Value '100%.htm' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"bad%zz.htm\" => InvalidDatatypeValueException: \"Value 'bad%zz.htm' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"shared\\\\api.js\" => InvalidDatatypeValueException: \"Value 'shared\\\\api.js' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"C:\\\\Windows\\\\win.ini\" => InvalidDatatypeValueException: \"Value 'C:\\\\Windows\\\\win.ini' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"http://[::1/x\" => InvalidDatatypeValueException: \"Value 'http://[::1/x' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"café.htm\" => InvalidDatatypeValueException: \"Value 'café.htm' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"file:///C:/sco.htm\" => ok",
  "anyURI \"jar:file:/x.jar!/a\" => ok",
  "anyURI \"a b.htm\" => ok",
  "anyURI \"#frag\" => ok",
  "anyURI \"?q\" => ok",
  "anyURI \"../up.htm\" => ok",
  "anyURI \"\" => ok",
  "anyURI \" \" => ok",
  "anyURI \"http://host:80/x\" => ok",
  "anyURI \"http://host:8a/x\" => InvalidDatatypeValueException: \"Value 'http://host:8a/x' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"http://user@host/x\" => ok",
  "anyURI \"http://us er@host/x\" => ok",
  "anyURI \"http://-bad/x\" => InvalidDatatypeValueException: \"Value 'http://-bad/x' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"http://1.2.3/x\" => InvalidDatatypeValueException: \"Value 'http://1.2.3/x' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"http://1.2.3.4/x\" => ok",
  "anyURI \"mailto:x@y\" => ok",
  "anyURI \"x:y\" => ok",
  "anyURI \"%41.htm\" => ok",
  "anyURI \"a%4\" => InvalidDatatypeValueException: \"Value 'a%4' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a?b%zz\" => InvalidDatatypeValueException: \"Value 'a?b%zz' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a#b%zz\" => InvalidDatatypeValueException: \"Value 'a#b%zz' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a#b#c\" => InvalidDatatypeValueException: \"Value 'a#b#c' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a?b?c\" => ok",
  "anyURI \"http://\" => ok",
  "anyURI \"http:///x\" => ok",
  "anyURI \"http:\" => ok",
  "anyURI \"a{b}.htm\" => InvalidDatatypeValueException: \"Value 'a{b}.htm' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a|b\" => InvalidDatatypeValueException: \"Value 'a|b' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a^b\" => InvalidDatatypeValueException: \"Value 'a^b' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a`b\" => InvalidDatatypeValueException: \"Value 'a`b' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a\\\"b\" => InvalidDatatypeValueException: \"Value 'a\\\"b' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a<b\" => InvalidDatatypeValueException: \"Value 'a<b' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"1abc:foo\" => InvalidDatatypeValueException: \"Value '1abc:foo' is a Malformed URI \" major=-1 minor=-1",
  "anyURI \"a+b:c\" => ok",
  "anyURI \"HTTP://X.ORG/Y\" => ok",
  "create s5 => StringDatatypeValidator",
  "s5 \"abcdef\" => InvalidDatatypeValueException: \"Value 'abcdef' with length '6' exceeds maximum length facet of '5'.\" major=-1 minor=-1",
  "s5 \"abcde\" => ok",
  "create senum => StringDatatypeValidator",
  "senum \"SCO\" => InvalidDatatypeValueException: \"Value 'SCO' must be one of [asset, sco]\" major=-1 minor=-1",
  "senum \"sco\" => ok",
  "create slen => StringDatatypeValidator",
  "slen \"ab\" => InvalidDatatypeValueException: \"Value 'ab' with length '2' is not equal to length facet '3'.\" major=-1 minor=-1",
  "slen \"abc\" => ok",
  "create smin => StringDatatypeValidator",
  "smin \"a\" => InvalidDatatypeValueException: \"Value 'a' with length '1' is less than minimum length facet of '2'.\" major=-1 minor=-1",
  "create sbad1 => InvalidDatatypeFacetException: \"maxLength value 'abc' is invalid.\"",
  "create sbad2 => InvalidDatatypeFacetException: \"maxLength value '-1'  must be a nonNegativeInteger.\"",
  "create sbad3 => InvalidDatatypeFacetException: \"Illegal facet foo for string type\"",
  "create sbad4 => InvalidDatatypeFacetException: \"whiteSpace value 'nope' must be one of 'preserve', 'replace', 'collapse'.\"",
  "create sbad5 => InvalidDatatypeFacetException: \"It is an error for both length and maxLength to be members of facets.\"",
  "create sbad6 => InvalidDatatypeFacetException: \"Value of minLength = '4'must be <= the value of maxLength = '3'.\"",
  "create sbad7 => InvalidDatatypeFacetException: \"Value of maxLength = '6' must be <= the value of base.maxLength = '5'.\"",
  "create sbad8 => InvalidDatatypeFacetException: \"It is an error if whiteSpace = 'preserve' or 'replace' and base.whiteSpace = 'collapse'.\"",
  "create sbad9 => InvalidDatatypeFacetException: \"Value of enumeration = '2bad' must be from the value space of base.\"",
  "create s5d => StringDatatypeValidator",
  "s5d \"a\" => InvalidDatatypeValueException: \"Value 'a' with length '1' is less than minimum length facet of '2'.\" major=-1 minor=-1",
  "s5d \"abcdef\" => InvalidDatatypeValueException: \"Value 'abcdef' with length '6' exceeds maximum length facet of '5'.\" major=-1 minor=-1",
  "s5d \"abc\" => ok",
  "create tokd => StringDatatypeValidator",
  "tokd \"abcd\" => InvalidDatatypeValueException: \"Value 'abcd' with length '4' exceeds maximum length facet of '3'.\" major=-1 minor=-1",
  "tokd \"2a\" => InvalidDatatypeValueException: \"Value '2a' is not a valid NCName\" major=-1 minor=-1",
  "tokd \"ab\" => ok",
  "create uribad => AnyURIDatatypeValidator",
  "create uribad2 => InvalidDatatypeFacetException: \"Illegal facet foo for string type\"",
  "create urid => AnyURIDatatypeValidator",
  "urid \"a.htm\" => InvalidDatatypeValueException: \"Value 'a.htm' with length '5' exceeds maximum length facet of '4'.\" major=-1 minor=-1",
  "urid \"%zz\" => InvalidDatatypeValueException: \"Value '%zz' is a Malformed URI \" major=-1 minor=-1",
  "create qd => QNameDatatypeValidator",
  "qd \"a:bcd\" => InvalidDatatypeValueException: \"Value 'a:bcd' with length '5' exceeds maximum length facet of '4'.\" major=-1 minor=-1",
  "qd \"a:b\" => ok",
  "create bbad => InvalidDatatypeFacetException: \"Illegal facet length for boolean type\"",
  "create intws => InvalidDatatypeFacetException: \"whiteSpace value 'preserve' for this type must be 'collapse'.\"",
  "create intws2 => DecimalDatatypeValidator",
  "create fixedS => StringDatatypeValidator",
  "create fixedS2 => InvalidDatatypeFacetException: \"maxLength value = '4' must be equal to base.maxLength value = '5' with attribute {fixed} = true\"",
  "create sfx => StringDatatypeValidator",
  "create idd => IDDatatypeValidator",
  "idd \"abcd\" => InvalidDatatypeValueException: \"Value 'abcd' with length '4' exceeds maximum length facet of '3'.\" major=-1 minor=-1",
  "idd \"2a\" => InvalidDatatypeValueException: \"Value '2a' is not a valid ID(NCName)\" major=-1 minor=-1",
  "idd \"ab\" => ok",
  "decimal \"1\" => ok",
  "integer \"1\" => ok",
  "nonNegativeInteger \"1\" => ok",
  "positiveInteger \"1\" => ok",
  "decimal \"1.0\" => ok",
  "integer \"1.0\" => InvalidDatatypeValueException: \"'1.0' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "nonNegativeInteger \"1.0\" => InvalidDatatypeValueException: \"'1.0' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "positiveInteger \"1.0\" => InvalidDatatypeValueException: \"'1.0' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "decimal \"-1\" => ok",
  "integer \"-1\" => ok",
  "nonNegativeInteger \"-1\" => InvalidDatatypeValueException: \"-1 is out of bounds:[ 0 <= X    ]\" major=-1 minor=-1",
  "positiveInteger \"-1\" => InvalidDatatypeValueException: \"-1 is out of bounds:[ 1 <= X    ]\" major=-1 minor=-1",
  "decimal \"+5\" => ok",
  "integer \"+5\" => ok",
  "nonNegativeInteger \"+5\" => ok",
  "positiveInteger \"+5\" => ok",
  "decimal \"+-5\" => InvalidDatatypeValueException: \"'+-5' is not a decimal\" major=-1 minor=-1",
  "integer \"+-5\" => InvalidDatatypeValueException: \"'+-5' is not a decimal\" major=-1 minor=-1",
  "nonNegativeInteger \"+-5\" => InvalidDatatypeValueException: \"'+-5' is not a decimal\" major=-1 minor=-1",
  "positiveInteger \"+-5\" => InvalidDatatypeValueException: \"'+-5' is not a decimal\" major=-1 minor=-1",
  "decimal \"abc\" => InvalidDatatypeValueException: \"'abc' is not a decimal\" major=-1 minor=-1",
  "integer \"abc\" => InvalidDatatypeValueException: \"'abc' is not a decimal\" major=-1 minor=-1",
  "nonNegativeInteger \"abc\" => InvalidDatatypeValueException: \"'abc' is not a decimal\" major=-1 minor=-1",
  "positiveInteger \"abc\" => InvalidDatatypeValueException: \"'abc' is not a decimal\" major=-1 minor=-1",
  "decimal \"\" => InvalidDatatypeValueException: \"'' is not a decimal\" major=-1 minor=-1",
  "integer \"\" => InvalidDatatypeValueException: \"'' is not a decimal\" major=-1 minor=-1",
  "nonNegativeInteger \"\" => InvalidDatatypeValueException: \"'' is not a decimal\" major=-1 minor=-1",
  "positiveInteger \"\" => InvalidDatatypeValueException: \"'' is not a decimal\" major=-1 minor=-1",
  "decimal \"1e3\" => ok",
  "integer \"1e3\" => ok",
  "nonNegativeInteger \"1e3\" => ok",
  "positiveInteger \"1e3\" => ok",
  "decimal \"1E-2\" => ok",
  "integer \"1E-2\" => InvalidDatatypeValueException: \"'1E-2' with fractionDigits = '2' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "nonNegativeInteger \"1E-2\" => InvalidDatatypeValueException: \"'1E-2' with fractionDigits = '2' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "positiveInteger \"1E-2\" => InvalidDatatypeValueException: \"'1E-2' with fractionDigits = '2' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "decimal \".5\" => ok",
  "integer \".5\" => InvalidDatatypeValueException: \"'.5' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "nonNegativeInteger \".5\" => InvalidDatatypeValueException: \"'.5' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "positiveInteger \".5\" => InvalidDatatypeValueException: \"'.5' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\" major=-1 minor=-1",
  "decimal \"5.\" => ok",
  "integer \"5.\" => ok",
  "nonNegativeInteger \"5.\" => ok",
  "positiveInteger \"5.\" => ok",
  "decimal \"-0\" => ok",
  "integer \"-0\" => ok",
  "nonNegativeInteger \"-0\" => ok",
  "positiveInteger \"-0\" => InvalidDatatypeValueException: \"0 is out of bounds:[ 1 <= X    ]\" major=-1 minor=-1",
  "decimal \"00012\" => ok",
  "integer \"00012\" => ok",
  "nonNegativeInteger \"00012\" => ok",
  "positiveInteger \"00012\" => ok",
  "decimal \"1,5\" => InvalidDatatypeValueException: \"'1,5' is not a decimal\" major=-1 minor=-1",
  "integer \"1,5\" => InvalidDatatypeValueException: \"'1,5' is not a decimal\" major=-1 minor=-1",
  "nonNegativeInteger \"1,5\" => InvalidDatatypeValueException: \"'1,5' is not a decimal\" major=-1 minor=-1",
  "positiveInteger \"1,5\" => InvalidDatatypeValueException: \"'1,5' is not a decimal\" major=-1 minor=-1",
  "decimal \" 1\" => InvalidDatatypeValueException: \"' 1' is not a decimal\" major=-1 minor=-1",
  "integer \" 1\" => InvalidDatatypeValueException: \"' 1' is not a decimal\" major=-1 minor=-1",
  "nonNegativeInteger \" 1\" => InvalidDatatypeValueException: \"' 1' is not a decimal\" major=-1 minor=-1",
  "positiveInteger \" 1\" => InvalidDatatypeValueException: \"' 1' is not a decimal\" major=-1 minor=-1",
  "create dtd3 => DecimalDatatypeValidator",
  "dtd3 \"123\" => ok",
  "dtd3 \"1234\" => InvalidDatatypeValueException: \"'1234' with totalDigits = '4' has exceeded the totalDigits Facet '3'\" major=-1 minor=-1",
  "dtd3 \"12.3\" => ok",
  "dtd3 \"1.234\" => InvalidDatatypeValueException: \"'1.234' with totalDigits = '4' has exceeded the totalDigits Facet '3'\" major=-1 minor=-1",
  "dtd3 \"-123\" => ok",
  "dtd3 \"-1234\" => InvalidDatatypeValueException: \"'-1234' with totalDigits = '4' has exceeded the totalDigits Facet '3'\" major=-1 minor=-1",
  "dtd3 \"0.001\" => ok",
  "dtd3 \"1E+3\" => ok",
  "create dfd2 => DecimalDatatypeValidator",
  "dfd2 \"1.23\" => ok",
  "dfd2 \"1.234\" => InvalidDatatypeValueException: \"'1.234' with fractionDigits = '3' has execeed the fractionDigits Facet '2'\" major=-1 minor=-1",
  "dfd2 \"12.34\" => ok",
  "dfd2 \"123.45\" => InvalidDatatypeValueException: \"'123.45' with totalDigits = '5' has exceeded the totalDigits Facet '4'\" major=-1 minor=-1",
  "create dbad1 => InvalidDatatypeFacetException: \"Illegal value 0 for facet totalDigits\"",
  "create dbad2 => InvalidDatatypeFacetException: \"Illegal value x for facet totalDigits\"",
  "create dbad3 => InvalidDatatypeFacetException: \"Illegal value null for facet length\"",
  "create dbad4 => InvalidDatatypeFacetException: \"Illegal value x for facet minInclusive\"",
  "create dbad5 => InvalidDatatypeFacetException: \"fractionDigits value ='3'must be <= totalDigits value ='2'. \"",
  "create dbad6 => InvalidDatatypeFacetException: \"minInclusive value ='5'must be <= maxInclusive value ='1'. \"",
  "create dbad7 => InvalidDatatypeFacetException: \"minInclusive value ='-5' must be >= base.minInclusive value ='0'.\"",
  "create dbad8 => InvalidDatatypeFacetException: \"Illegal value -1 for facet fractionDigits\"",
  "create dmin => DecimalDatatypeValidator",
  "dmin \"1.5\" => ok",
  "dmin \"1.49\" => InvalidDatatypeValueException: \"1.49 is out of bounds:[ 1.5 <= X    ]\" major=-1 minor=-1",
  "dmin \"2\" => ok",
  "dmin \"-3\" => InvalidDatatypeValueException: \"-3 is out of bounds:[ 1.5 <= X    ]\" major=-1 minor=-1",
  "create dmm => DecimalDatatypeValidator",
  "dmm \"1\" => ok",
  "dmm \"10\" => ok",
  "dmm \"11\" => InvalidDatatypeValueException: \"11 is out of bounds:[ 1 <= X  <= 10 ]\" major=-1 minor=-1",
  "dmm \"0\" => InvalidDatatypeValueException: \"0 is out of bounds:[ 1 <= X  <= 10 ]\" major=-1 minor=-1",
  "long \"9223372036854775808\" => InvalidDatatypeValueException: \"9223372036854775808 is out of bounds:[ -9223372036854775808 <= X  <= 9223372036854775807 ]\" major=-1 minor=-1",
  "byte \"9223372036854775808\" => InvalidDatatypeValueException: \"9223372036854775808 is out of bounds:[ -128 <= X  <= 127 ]\" major=-1 minor=-1",
  "long \"9223372036854775807\" => ok",
  "byte \"9223372036854775807\" => InvalidDatatypeValueException: \"9223372036854775807 is out of bounds:[ -128 <= X  <= 127 ]\" major=-1 minor=-1",
  "long \"-129\" => ok",
  "byte \"-129\" => InvalidDatatypeValueException: \"-129 is out of bounds:[ -128 <= X  <= 127 ]\" major=-1 minor=-1",
  "long \"127\" => ok",
  "byte \"127\" => ok",
  "language \"en\" => ok",
  "language \"en-US\" => ok",
  "language \"english\" => InvalidDatatypeValueException: \"Value 'english' does not match regular expression facet '([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*'.\" major=-1 minor=-1",
  "language \"i-klingon\" => ok",
  "language \"x-a\" => ok",
  "language \"\" => InvalidDatatypeValueException: \"Value '' does not match regular expression facet '([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*'.\" major=-1 minor=-1",
  "language \"e1\" => InvalidDatatypeValueException: \"Value 'e1' does not match regular expression facet '([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*'.\" major=-1 minor=-1",
  "language \"EN-gb-x\" => ok",
  "create dbl => DoubleDatatypeValidator",
  "create flt => FloatDatatypeValidator",
  "create dbl2 => DoubleDatatypeValidator",
  "base => ok \"file:///C:/Desktop/\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/\" port=-1 ssp=\"///C:/Desktop/\"",
  "rel \"imscp_rootv1p1p2.xsd\" => ok \"file:///C:/Desktop/imscp_rootv1p1p2.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/imscp_rootv1p1p2.xsd\" port=-1 ssp=\"///C:/Desktop/imscp_rootv1p1p2.xsd\"",
  "rel \"../x.xsd\" => ok \"file:///C:/x.xsd\" scheme=\"file\" host=\"\" path=\"/C:/x.xsd\" port=-1 ssp=\"///C:/x.xsd\"",
  "rel \"IMSCP.XSD\" => ok \"file:///C:/Desktop/IMSCP.XSD\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/IMSCP.XSD\" port=-1 ssp=\"///C:/Desktop/IMSCP.XSD\"",
  "rel \"sub/a b.xsd\" => ok \"file:///C:/Desktop/sub/a b.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/sub/a b.xsd\" port=-1 ssp=\"///C:/Desktop/sub/a b.xsd\"",
  "rel \"./a.xsd\" => ok \"file:///C:/Desktop/a.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/a.xsd\" port=-1 ssp=\"///C:/Desktop/a.xsd\"",
  "rel \"a/../b.xsd\" => ok \"file:///C:/Desktop/b.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/b.xsd\" port=-1 ssp=\"///C:/Desktop/b.xsd\"",
  "rel \"../../../x.xsd\" => ok \"file:///../x.xsd\" scheme=\"file\" host=\"\" path=\"/../x.xsd\" port=-1 ssp=\"///../x.xsd\"",
  "rel \"/abs.xsd\" => ok \"file:///abs.xsd\" scheme=\"file\" host=\"\" path=\"/abs.xsd\" port=-1 ssp=\"///abs.xsd\"",
  "rel \"//host/x.xsd\" => ok \"file://host/x.xsd\" scheme=\"file\" host=\"host\" path=\"/x.xsd\" port=-1 ssp=\"//host/x.xsd\"",
  "rel \"#f\" => ok \"file:///C:/Desktop/#f\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/\" port=-1 ssp=\"///C:/Desktop/#f\"",
  "rel \"?q\" => ok \"file:///C:/Desktop/?q\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/\" port=-1 ssp=\"///C:/Desktop/?q\"",
  "rel \"http://www.imsglobal.org/xsd/x.xsd\" => ok \"http://www.imsglobal.org/xsd/x.xsd\" scheme=\"http\" host=\"www.imsglobal.org\" path=\"/xsd/x.xsd\" port=-1 ssp=\"//www.imsglobal.org/xsd/x.xsd\"",
  "rel \"sub/./c/../d.xsd\" => ok \"file:///C:/Desktop/sub/d.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/sub/d.xsd\" port=-1 ssp=\"///C:/Desktop/sub/d.xsd\"",
  "rel \"a/..\" => ok \"file:///C:/Desktop/\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/\" port=-1 ssp=\"///C:/Desktop/\"",
  "rel \"a/.\" => ok \"file:///C:/Desktop/a/\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/a/\" port=-1 ssp=\"///C:/Desktop/a/\"",
  "rel \"..\" => ok \"file:///C:/\" scheme=\"file\" host=\"\" path=\"/C:/\" port=-1 ssp=\"///C:/\"",
  "rel \"../\" => ok \"file:///C:/\" scheme=\"file\" host=\"\" path=\"/C:/\" port=-1 ssp=\"///C:/\"",
  "rel \"x/../../y\" => ok \"file:///C:/y\" scheme=\"file\" host=\"\" path=\"/C:/y\" port=-1 ssp=\"///C:/y\"",
  "rel \"C:/x.xsd\" => ok \"file:///C:/Desktop/C:/x.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Desktop/C:/x.xsd\" port=-1 ssp=\"///C:/Desktop/C:/x.xsd\"",
  "rel \"C:\\\\x.xsd\" => MalformedURIException: \"Path contains invalid character: \\\\\"",
  "rel \"file:x.xsd\" => ok \"file:x.xsd\" scheme=\"file\" host=null path=\"x.xsd\" port=-1 ssp=\"x.xsd\"",
  "base2 => ok \"file:///C:/Program Files/ADL/a.xml\" scheme=\"file\" host=\"\" path=\"/C:/Program Files/ADL/a.xml\" port=-1 ssp=\"///C:/Program Files/ADL/a.xml\"",
  "rel2 \"b.xsd\" => ok \"file:///C:/Program Files/ADL/b.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Program Files/ADL/b.xsd\" port=-1 ssp=\"///C:/Program Files/ADL/b.xsd\"",
  "rel2 \"../c.xsd\" => ok \"file:///C:/Program Files/c.xsd\" scheme=\"file\" host=\"\" path=\"/C:/Program Files/c.xsd\" port=-1 ssp=\"///C:/Program Files/c.xsd\"",
  "rel2 \"\" => ok \"file:///C:/Program Files/ADL/a.xml\" scheme=\"file\" host=\"\" path=\"/C:/Program Files/ADL/a.xml\" port=-1 ssp=\"///C:/Program Files/ADL/a.xml\"",
  "S \"http://www.imsglobal.org/xsd/x.xsd\" => ok \"http://www.imsglobal.org/xsd/x.xsd\" scheme=\"http\" host=\"www.imsglobal.org\" path=\"/xsd/x.xsd\" port=-1 ssp=\"//www.imsglobal.org/xsd/x.xsd\"",
  "S \"imscp.xsd\" => MalformedURIException: \"No scheme found in URI.\"",
  "S \"C:/x\" => MalformedURIException: \"No scheme found in URI.\"",
  "S \"file:///C:/a/b.xml\" => ok \"file:///C:/a/b.xml\" scheme=\"file\" host=\"\" path=\"/C:/a/b.xml\" port=-1 ssp=\"///C:/a/b.xml\"",
  "S \"file:/C:/a b.xml\" => ok \"file:/C:/a b.xml\" scheme=\"file\" host=null path=\"/C:/a b.xml\" port=-1 ssp=\"/C:/a b.xml\"",
  "S \"\" => MalformedURIException: \"Cannot initialize URI with empty parameters.\"",
  "S \"  \" => MalformedURIException: \"Cannot initialize URI with empty parameters.\"",
  "S \"http://WWW.X.org:8080/p?q#f\" => ok \"http://WWW.X.org:8080/p?q#f\" scheme=\"http\" host=\"WWW.X.org\" path=\"/p\" port=8080 ssp=\"//WWW.X.org:8080/p?q#f\"",
  "S \"HTTP://x/\" => ok \"http://x/\" scheme=\"http\" host=\"x\" path=\"/\" port=-1 ssp=\"//x/\"",
  "S \"ab:c\" => ok \"ab:c\" scheme=\"ab\" host=null path=\"c\" port=-1 ssp=\"c\"",
  "S \"http://a@b:1/x\" => ok \"http://a@b:1/x\" scheme=\"http\" host=\"b\" path=\"/x\" port=1 ssp=\"//a@b:1/x\"",
  "S \"http://a:99999/x\" => MalformedURIException: \"Invalid port number!\"",
  "S \"urn:isbn:1\" => ok \"urn:isbn:1\" scheme=\"urn\" host=null path=\"isbn:1\" port=-1 ssp=\"isbn:1\"",
  "S \"http://x.y./z\" => ok \"http://x.y./z\" scheme=\"http\" host=\"x.y.\" path=\"/z\" port=-1 ssp=\"//x.y./z\"",
  "S \"http://x..y/z\" => MalformedURIException: \"Host is not a well formed address!\"",
  "S \"http://-x/z\" => MalformedURIException: \"Host is not a well formed address!\"",
  "S \"http://x-/z\" => ok \"http://x-/z\" scheme=\"http\" host=\"x-\" path=\"/z\" port=-1 ssp=\"//x-/z\"",
  "S \"http://1.2.3.4./z\" => MalformedURIException: \"Host is not a well formed address!\"",
  "S \"http://256.1.1.1/z\" => ok \"http://256.1.1.1/z\" scheme=\"http\" host=\"256.1.1.1\" path=\"/z\" port=-1 ssp=\"//256.1.1.1/z\"",
  "SSSSS null host => ok \"file:/x\" scheme=\"file\" host=null path=\"/x\" port=-1 ssp=\"/x\"",
  "SSSSS bad scheme => MalformedURIException: \"The scheme is not conformant.\"",
  "SSSSS empty scheme => MalformedURIException: \"Scheme is required!\"",
  "SSSSS host => ok \"http://www.x.org/x y\" scheme=\"http\" host=\"www.x.org\" path=\"/x y\" port=-1 ssp=\"//www.x.org/x y\"",
  "SSSSS bad path => MalformedURIException: \"Path contains invalid escape sequence!\"",
  "SSSSS path q => ok \"file:///x\" scheme=\"file\" host=\"\" path=\"/x\" port=-1 ssp=\"///x\"",
  "SSSSS null path => ok \"file://\" scheme=\"file\" host=\"\" path=null port=-1 ssp=\"//\"",
];

/** probe2.js output (probe2-out.txt), recorded from the jar on 2026-11-30 */
const PROBE2_LINES: string[] = [
  "nonNegativeInteger \"-1e3\" => InvalidDatatypeValueException: \"-1E+3 is out of bounds:[ 0 <= X    ]\"",
  "nonNegativeInteger \"-1E+3\" => InvalidDatatypeValueException: \"-1E+3 is out of bounds:[ 0 <= X    ]\"",
  "nonNegativeInteger \"-5E-1\" => InvalidDatatypeValueException: \"'-5E-1' with fractionDigits = '1' has execeed the fractionDigits Facet '0'\"",
  "nonNegativeInteger \"-0.00\" => InvalidDatatypeValueException: \"'-0.00' with fractionDigits = '2' has execeed the fractionDigits Facet '0'\"",
  "nonNegativeInteger \"-1234567E-15\" => InvalidDatatypeValueException: \"'-1234567E-15' with fractionDigits = '15' has execeed the fractionDigits Facet '0'\"",
  "dmin \"0.0000001\" => InvalidDatatypeValueException: \"1E-7 is out of bounds:[ 1.5 <= X    ]\"",
  "dmin \".5\" => InvalidDatatypeValueException: \"0.5 is out of bounds:[ 1.5 <= X    ]\"",
  "dmin \"-0.00\" => InvalidDatatypeValueException: \"0.00 is out of bounds:[ 1.5 <= X    ]\"",
  "dmin \"1E-7\" => InvalidDatatypeValueException: \"1E-7 is out of bounds:[ 1.5 <= X    ]\"",
  "dmin \"-12E-8\" => InvalidDatatypeValueException: \"-1.2E-7 is out of bounds:[ 1.5 <= X    ]\"",
  "dmin \"0E-9\" => InvalidDatatypeValueException: \"0E-9 is out of bounds:[ 1.5 <= X    ]\"",
  "dmin \"100E+2\" => ok",
  "dmin \"-0.000001\" => InvalidDatatypeValueException: \"-0.000001 is out of bounds:[ 1.5 <= X    ]\"",
  "maxLength \"+5\" \"abcdef\" => InvalidDatatypeValueException: \"Value 'abcdef' with length '6' exceeds maximum length facet of '5'.\"",
  "maxLength \"05\" \"abcdef\" => InvalidDatatypeValueException: \"Value 'abcdef' with length '6' exceeds maximum length facet of '5'.\"",
  "maxLength \"2147483648\" => InvalidDatatypeFacetException: \"maxLength value '2147483648' is invalid.\"",
  "maxLength \"-0\" \"abcdef\" => InvalidDatatypeValueException: \"Value 'abcdef' with length '6' exceeds maximum length facet of '0'.\"",
  "maxLength \" 5\" => InvalidDatatypeFacetException: \"maxLength value ' 5' is invalid.\"",
  "maxLength \"٥\" \"abcdef\" => InvalidDatatypeValueException: \"Value 'abcdef' with length '6' exceeds maximum length facet of '5'.\"",
  "S http://a:99999999999/x => ok http://a/x port=-1 host=a ui=null",
  "S http://a:/x => ok http://a/x port=-1 host=a ui=null",
  "S http://:80/x => ok http:///x port=-1 host= ui=null",
  "S http://@/x => ok http://@/x port=-1 host= ui=",
  "S http://a@/x => ok http://a@/x port=-1 host= ui=a",
  "decimal \"١٢\" => ok",
  "decimal \"1é\" => InvalidDatatypeValueException: \"'1é' is not a decimal\"",
];

/**
 * Labels (the text before " => ") of the jar lines the translation answers with XercesNotModeled, and
 * the untranslated Java method each one reaches.
 */
const NOT_MODELED = new Map<string, string>([
  // getWSFacet overrides that never ran (the probe asks every registry entry for its whiteSpace facet)
  ["dtd get ENTITY", "ENTITYDatatypeValidator.getWSFacet"],
  ["get ENTITY", "ENTITYDatatypeValidator.getWSFacet"],
  ["get anySimpleType", "AnySimpleType.getWSFacet"],
  // AnyURIDatatypeValidator.checkValueSpace -> new URI(base, "#frag"): the spec has no path, scheme or host, so
  // initialize copies the base and reads p_base.getQueryString() (never run)
  ['anyURI "#frag"', "URI.getQueryString"],
  // a blank spec: initialize(URI, String) copies the base with initialize(URI) (never run)
  ['anyURI " "', "URI.initialize(URI)"],
  ['rel "#f"', "URI.getQueryString"],
  ['rel2 ""', "URI.initialize(URI)"],
  // AnyURIDatatypeValidator.assignAdditionalFacets (never run)
  ["create uribad2", "AnyURIDatatypeValidator.assignAdditionalFacets"],
  // the min/max consistency message reads getMaxInclusive (never run)
  ["create dbad6", "DecimalDatatypeValidator.getMaxInclusive"],
  // AbstractNumericValidator.boundsCheck reads getMaxInclusive whenever maxInclusive is set (never run)
  ['dmm "1"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['dmm "10"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['dmm "11"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['dmm "0"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['long "9223372036854775808"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['byte "9223372036854775808"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['long "9223372036854775807"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['byte "9223372036854775807"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['long "-129"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['byte "-129"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['long "127"', "DecimalDatatypeValidator.getMaxInclusive"],
  ['byte "127"', "DecimalDatatypeValidator.getMaxInclusive"],
  // DoubleDatatypeValidator.setMinInclusive (never run)
  ["create dbl2", "DoubleDatatypeValidator.setMinInclusive"],
]);

type Out = (label: string, value: string) => void;

/** JSON.stringify(String(s)), the probes' j() */
function j(s: string | null): string {
  return s === null ? "null" : JSON.stringify(String(s));
}

function className(v: DatatypeValidator | null): string {
  return v === null ? "null" : v.constructor.name;
}

/** probe.js val(): validate and print ok, the exception, or XercesNotModeled */
function val(out: Out, v: DatatypeValidator | null, label: string, s: string | null, state: unknown = null, codes = true): void {
  const l = label + " " + j(s);
  try {
    if (v === null) throw new JavaThrowable("NullPointerException", "v.validate");
    v.validate(s, state);
    out(l, "ok");
  } catch (e) {
    if (e instanceof XercesNotModeled) {
      out(l, "XercesNotModeled");
      return;
    }
    if (!(e instanceof JavaThrowable)) throw e;
    let extra = "";
    if (codes && e instanceof InvalidDatatypeValueException) extra = " major=" + e.getMajorCode() + " minor=" + e.getMinorCode();
    out(l, e.javaClass + ": " + j(e.javaMessage) + extra);
  }
}

/** probe.js mk(): a facets Hashtable (a Vector for an array, a Short for a number) and createDatatypeValidator */
function mk(out: Out, f: DatatypeValidatorFactoryImpl, name: string, baseName: string, facets: Record<string, string | number | string[]>, list: boolean): DatatypeValidator | null {
  try {
    const h = new JavaHashtable<string, unknown>();
    for (const k of Object.keys(facets)) {
      const fv = facets[k]!;
      h.put(k, Array.isArray(fv) ? [...fv] : fv);
    }
    const dv = f.createDatatypeValidator_SOOZ(name, f.getDatatypeValidator(baseName), h, list);
    out("create " + name, className(dv));
    return dv;
  } catch (e) {
    if (e instanceof XercesNotModeled) {
      out("create " + name, "XercesNotModeled");
      return null;
    }
    if (!(e instanceof JavaThrowable)) throw e;
    out("create " + name, e.javaClass + ": " + j(e.javaMessage));
    return null;
  }
}

/** probe.js u(): a URI and its accessors */
function u(out: Out, label: string, fn: () => URI): void {
  try {
    const x = fn();
    out(
      label,
      "ok " + j(x.toString()) + " scheme=" + j(x.getScheme()) + " host=" + j(x.getHost()) + " path=" + j(x.getPath()) + " port=" + x.getPort() + " ssp=" + j(x.getSchemeSpecificPart()),
    );
  } catch (e) {
    if (e instanceof XercesNotModeled) {
      out(label, "XercesNotModeled");
      return;
    }
    if (!(e instanceof JavaThrowable)) throw e;
    out(label, e.javaClass + ": " + j(e.javaMessage));
  }
}

function stateMessage(obj: unknown, state: number): StateMessageDatatype {
  return {
    getDatatypeObject: () => obj,
    setDatatypeObject: () => {},
    getDatatypeState: () => state,
  };
}

const NAMES = ["ITEM2", "2ITEM", "ITEM 2", "I:TEM2", "\u00C9TAPE2", "", "1 2", "_x", "a:", ":a", "a-b.c", "-ab"];

// ENTITYDatatypeValidator.validate never ran (XMLValidator does not validate ENTITY attributes on the corpus)
for (const n of NAMES) NOT_MODELED.set("ENTITY " + j(n), "ENTITYDatatypeValidator.validate");

function probe1Registries(out: Out): DatatypeValidatorFactoryImpl {
  // DTD-only registry
  const fd = new DatatypeValidatorFactoryImpl();
  fd.initializeDTDRegistry();
  for (const t of ["ID", "IDREF", "NMTOKEN", "string", "ENTITY", "NOTATION", "NCName", "boolean"]) {
    out("dtd get " + t, describe(fd.getDatatypeValidator(t)));
  }
  for (const n of NAMES) val(out, fd.getDatatypeValidator("ID"), "dtd ID", n);
  for (const n of NAMES) val(out, fd.getDatatypeValidator("IDREF"), "dtd IDREF", n);
  for (const n of NAMES) val(out, fd.getDatatypeValidator("NMTOKEN"), "dtd NMTOKEN", n);

  // full schema registry
  const f = new DatatypeValidatorFactoryImpl();
  f.expandRegistryToFullSchemaSet();
  for (const t of [
    "anySimpleType", "boolean", "float", "double", "decimal", "hexBinary", "base64Binary", "anyURI", "QName", "duration", "gDay", "time", "dateTime", "date",
    "gMonthDay", "gYearMonth", "gYear", "gMonth", "string", "ID", "IDREF", "ENTITY", "NOTATION", "IDREFS", "ENTITIES", "NMTOKEN", "NMTOKENS",
    "normalizedString", "token", "language", "Name", "NCName", "integer", "nonPositiveInteger", "negativeInteger", "long", "int", "short", "byte",
    "nonNegativeInteger", "unsignedLong", "unsignedInt", "unsignedShort", "unsignedByte", "positiveInteger", "nosuch",
  ]) {
    out("get " + t, describe(f.getDatatypeValidator(t)));
  }
  return f;
}

/** the probes' registry line: class name and getWSFacet() */
function describe(v: DatatypeValidator | null): string {
  if (v === null) return "null";
  try {
    return className(v) + " ws=" + v.getWSFacet();
  } catch (e) {
    if (!(e instanceof XercesNotModeled)) throw e;
    return "XercesNotModeled";
  }
}

function probe1Names(out: Out, f: DatatypeValidatorFactoryImpl): void {
  for (const s of ["true", "false", "1", "0", "TRUE", "yes", "", " true"]) val(out, f.getDatatypeValidator("boolean"), "boolean", s);
  for (const t of ["ID", "IDREF", "NCName", "NMTOKEN", "QName", "Name", "ENTITY", "string", "token"]) {
    for (const n of NAMES) val(out, f.getDatatypeValidator(t), t, n);
  }
}

function probe1IdState(out: Out, f: DatatypeValidatorFactoryImpl): void {
  // ID uniqueness: the state is a Hashtable, as XMLValidator passes fIdDefs
  const ids = new JavaHashtable<string, unknown>();
  val(out, f.getDatatypeValidator("ID"), "ID-state", "ITEM1", ids);
  val(out, f.getDatatypeValidator("ID"), "ID-state", "ITEM2", ids);
  val(out, f.getDatatypeValidator("ID"), "ID-state", "ITEM1", ids);
  val(out, f.getDatatypeValidator("ID"), "ID-state", "2BAD", ids);
  out("ids size", String(ids.size()));

  // IDREF with a StateMessageDatatype
  const refs = new JavaHashtable<string, unknown>();
  const validateRef = stateMessage(refs, 0);
  const checkRef = stateMessage([ids, refs], 1);
  const idref = f.getDatatypeValidator("IDREF");
  for (const s of ["ITEM1", "RES-1", "zeta", "alpha", "ITEM2", "m9", "RES-1", "b"]) val(out, idref, "IDREF-state", s, validateRef);
  val(out, idref, "IDREF-state", "2BAD", validateRef);
  out("refs keys", refs.keys().join(","));
  val(out, idref, "IDREF-check", null, checkRef);
  ids.put("RES-1", "x");
  ids.put("zeta", "x");
  val(out, idref, "IDREF-check2", null, checkRef);
  ids.put("alpha", "x");
  ids.put("m9", "x");
  ids.put("b", "x");
  val(out, idref, "IDREF-check3", null, checkRef);
}

function probe1AnyURI(out: Out, f: DatatypeValidatorFactoryImpl): void {
  for (const s of [
    "100%.htm", "bad%zz.htm", "shared\\api.js", "C:\\Windows\\win.ini", "http://[::1/x", "caf\u00E9.htm", "file:///C:/sco.htm", "jar:file:/x.jar!/a",
    "a b.htm", "#frag", "?q", "../up.htm", "", " ", "http://host:80/x", "http://host:8a/x", "http://user@host/x", "http://us er@host/x", "http://-bad/x",
    "http://1.2.3/x", "http://1.2.3.4/x", "mailto:x@y", "x:y", "%41.htm", "a%4", "a?b%zz", "a#b%zz", "a#b#c", "a?b?c", "http://", "http:///x", "http:",
    "a{b}.htm", "a|b", "a^b", "a`b", 'a"b', "a<b", "1abc:foo", "a+b:c", "HTTP://X.ORG/Y",
  ]) {
    val(out, f.getDatatypeValidator("anyURI"), "anyURI", s);
  }
}

function probe1StringFacets(out: Out, f: DatatypeValidatorFactoryImpl): void {
  const s5 = mk(out, f, "s5", "string", { maxLength: "5" }, false);
  val(out, s5, "s5", "abcdef");
  val(out, s5, "s5", "abcde");
  const se = mk(out, f, "senum", "string", { enumeration: ["asset", "sco"] }, false);
  val(out, se, "senum", "SCO");
  val(out, se, "senum", "sco");
  const sl = mk(out, f, "slen", "string", { length: "3" }, false);
  val(out, sl, "slen", "ab");
  val(out, sl, "slen", "abc");
  const smin = mk(out, f, "smin", "string", { minLength: "2" }, false);
  val(out, smin, "smin", "a");
  mk(out, f, "sbad1", "string", { maxLength: "abc" }, false);
  mk(out, f, "sbad2", "string", { maxLength: "-1" }, false);
  mk(out, f, "sbad3", "string", { foo: "x" }, false);
  mk(out, f, "sbad4", "string", { whiteSpace: "nope" }, false);
  mk(out, f, "sbad5", "string", { length: "2", maxLength: "3" }, false);
  mk(out, f, "sbad6", "string", { minLength: "4", maxLength: "3" }, false);
  mk(out, f, "sbad7", "s5", { maxLength: "6" }, false);
  mk(out, f, "sbad8", "token", { whiteSpace: "preserve" }, false);
  mk(out, f, "sbad9", "NCName", { enumeration: ["ok", "2bad"] }, false);
  const s5d = mk(out, f, "s5d", "s5", { minLength: "2" }, false);
  val(out, s5d, "s5d", "a");
  val(out, s5d, "s5d", "abcdef");
  val(out, s5d, "s5d", "abc");
  const tokd = mk(out, f, "tokd", "NCName", { maxLength: "3" }, false);
  val(out, tokd, "tokd", "abcd");
  val(out, tokd, "tokd", "2a");
  val(out, tokd, "tokd", "ab");
  mk(out, f, "uribad", "anyURI", { whiteSpace: "collapse" }, false);
  mk(out, f, "uribad2", "anyURI", { foo: "x" }, false);
  const urid = mk(out, f, "urid", "anyURI", { maxLength: "4" }, false);
  val(out, urid, "urid", "a.htm");
  val(out, urid, "urid", "%zz");
  const qd = mk(out, f, "qd", "QName", { maxLength: "4" }, false);
  val(out, qd, "qd", "a:bcd");
  val(out, qd, "qd", "a:b");
  mk(out, f, "bbad", "boolean", { length: "1" }, false);
  mk(out, f, "intws", "integer", { whiteSpace: "preserve" }, false);
  mk(out, f, "intws2", "integer", { whiteSpace: "collapse" }, false);
  mk(out, f, "fixedS", "string", { maxLength: "5", fixed: 4 }, false);
  mk(out, f, "fixedS2", "fixedS", { maxLength: "4" }, false);
  mk(out, f, "sfx", "s5", { maxLength: "5" }, false);
  const idd = mk(out, f, "idd", "ID", { maxLength: "3" }, false);
  val(out, idd, "idd", "abcd");
  val(out, idd, "idd", "2a");
  val(out, idd, "idd", "ab");
}

function probe1Decimal(out: Out, f: DatatypeValidatorFactoryImpl): void {
  for (const s of ["1", "1.0", "-1", "+5", "+-5", "abc", "", "1e3", "1E-2", ".5", "5.", "-0", "00012", "1,5", " 1"]) {
    val(out, f.getDatatypeValidator("decimal"), "decimal", s);
    val(out, f.getDatatypeValidator("integer"), "integer", s);
    val(out, f.getDatatypeValidator("nonNegativeInteger"), "nonNegativeInteger", s);
    val(out, f.getDatatypeValidator("positiveInteger"), "positiveInteger", s);
  }
  const dtd = mk(out, f, "dtd3", "decimal", { totalDigits: "3" }, false);
  for (const s of ["123", "1234", "12.3", "1.234", "-123", "-1234", "0.001", "1E+3"]) val(out, dtd, "dtd3", s);
  const dfd = mk(out, f, "dfd2", "decimal", { fractionDigits: "2", totalDigits: "4" }, false);
  for (const s of ["1.23", "1.234", "12.34", "123.45"]) val(out, dfd, "dfd2", s);
  mk(out, f, "dbad1", "decimal", { totalDigits: "0" }, false);
  mk(out, f, "dbad2", "decimal", { totalDigits: "x" }, false);
  mk(out, f, "dbad3", "decimal", { length: "1" }, false);
  mk(out, f, "dbad4", "decimal", { minInclusive: "x" }, false);
  mk(out, f, "dbad5", "decimal", { fractionDigits: "3", totalDigits: "2" }, false);
  mk(out, f, "dbad6", "decimal", { minInclusive: "5", maxInclusive: "1" }, false);
  mk(out, f, "dbad7", "nonNegativeInteger", { minInclusive: "-5" }, false);
  mk(out, f, "dbad8", "integer", { fractionDigits: "-1" }, false);
  const dmin = mk(out, f, "dmin", "decimal", { minInclusive: "1.5" }, false);
  for (const s of ["1.5", "1.49", "2", "-3"]) val(out, dmin, "dmin", s);
  const dmm = mk(out, f, "dmm", "decimal", { minInclusive: "1", maxInclusive: "10" }, false);
  for (const s of ["1", "10", "11", "0"]) val(out, dmm, "dmm", s);
  for (const s of ["9223372036854775808", "9223372036854775807", "-129", "127"]) {
    val(out, f.getDatatypeValidator("long"), "long", s);
    val(out, f.getDatatypeValidator("byte"), "byte", s);
  }
}

function probe1Language(out: Out, f: DatatypeValidatorFactoryImpl): void {
  const lang = f.getDatatypeValidator("language");
  for (const s of ["en", "en-US", "english", "i-klingon", "x-a", "", "e1", "EN-gb-x"]) val(out, lang, "language", s);

  // other primitives (their validate never ran)
  mk(out, f, "dbl", "double", {}, false);
  mk(out, f, "flt", "float", {}, false);
  mk(out, f, "dbl2", "double", { minInclusive: "1" }, false);
}

function probe1URI(out: Out): void {
  const base = URI.create_SSSSS("file", "", "/C:/Desktop/", null, null);
  u(out, "base", () => base);
  for (const s of [
    "imscp_rootv1p1p2.xsd", "../x.xsd", "IMSCP.XSD", "sub/a b.xsd", "./a.xsd", "a/../b.xsd", "../../../x.xsd", "/abs.xsd", "//host/x.xsd", "#f", "?q",
    "http://www.imsglobal.org/xsd/x.xsd", "sub/./c/../d.xsd", "a/..", "a/.", "..", "../", "x/../../y", "C:/x.xsd", "C:\\x.xsd", "file:x.xsd",
  ]) {
    u(out, "rel " + j(s), () => URI.create_OS(base, s));
  }
  const base2 = URI.create_SSSSS("file", "", "/C:/Program Files/ADL/a.xml", null, null);
  u(out, "base2", () => base2);
  for (const s of ["b.xsd", "../c.xsd", ""]) u(out, "rel2 " + j(s), () => URI.create_OS(base2, s));
  for (const s of [
    "http://www.imsglobal.org/xsd/x.xsd", "imscp.xsd", "C:/x", "file:///C:/a/b.xml", "file:/C:/a b.xml", "", "  ", "http://WWW.X.org:8080/p?q#f", "HTTP://x/", "ab:c",
    "http://a@b:1/x", "http://a:99999/x", "urn:isbn:1", "http://x.y./z", "http://x..y/z", "http://-x/z", "http://x-/z", "http://1.2.3.4./z", "http://256.1.1.1/z",
  ]) {
    u(out, "S " + j(s), () => URI.create_S(s));
  }
  u(out, "SSSSS null host", () => URI.create_SSSSS("file", null, "/x", null, null));
  u(out, "SSSSS bad scheme", () => URI.create_SSSSS("1file", "", "/x", null, null));
  u(out, "SSSSS empty scheme", () => URI.create_SSSSS("", "", "/x", null, null));
  u(out, "SSSSS host", () => URI.create_SSSSS("http", "www.x.org", "/x y", null, null));
  u(out, "SSSSS bad path", () => URI.create_SSSSS("file", "", "/x%zz", null, null));
  u(out, "SSSSS path q", () => URI.create_SSSSS("file", "", "/x?a#b", null, null));
  u(out, "SSSSS null path", () => URI.create_SSSSS("file", "", null, null, null));
}

/** probe2.js, statement for statement (its lines carry no major/minor codes and a different URI format) */
function probe2(out: Out): void {
  const f = new DatatypeValidatorFactoryImpl();
  f.expandRegistryToFullSchemaSet();
  const nn = f.getDatatypeValidator("nonNegativeInteger");
  for (const s of ["-1e3", "-1E+3", "-5E-1", "-0.00", "-1234567E-15"]) val(out, nn, "nonNegativeInteger", s, null, false);
  const h = new JavaHashtable<string, unknown>();
  h.put("minInclusive", "1.5");
  const dmin = f.createDatatypeValidator_SOOZ("dmin", f.getDatatypeValidator("decimal"), h, false);
  for (const s of ["0.0000001", ".5", "-0.00", "1E-7", "-12E-8", "0E-9", "100E+2", "-0.000001"]) val(out, dmin, "dmin", s, null, false);
  for (const m of ["+5", "05", "2147483648", "-0", " 5", "\u0665"]) {
    const hh = new JavaHashtable<string, unknown>();
    hh.put("maxLength", m);
    try {
      const v = f.createDatatypeValidator_SOOZ("m", f.getDatatypeValidator("string"), hh, false);
      val(out, v, "maxLength " + JSON.stringify(m), "abcdef", null, false);
    } catch (e) {
      if (!(e instanceof JavaThrowable)) throw e;
      out("maxLength " + JSON.stringify(m), e.javaClass + ": " + JSON.stringify(String(e.javaMessage)));
    }
  }
  for (const s of ["http://a:99999999999/x", "http://a:/x", "http://:80/x", "http://@/x", "http://a@/x"]) {
    try {
      const x = URI.create_S(s);
      out("S " + s, "ok " + x.toString() + " port=" + x.getPort() + " host=" + x.getHost() + " ui=" + x.getUserinfo());
    } catch (e) {
      if (!(e instanceof JavaThrowable)) throw e;
      out("S " + s, e.javaClass + ": " + e.javaMessage);
    }
  }
  val(out, f.getDatatypeValidator("decimal"), "decimal", "\u0661\u0662", null, false);
  val(out, f.getDatatypeValidator("decimal"), "decimal", "1\u00e9", null, false);
}

/** "<label> => <value>" -> label */
function labelOf(line: string): string {
  return line.substring(0, line.indexOf(" => "));
}

/** The jar's line, or the XercesNotModeled line where the translation stops */
function expectedLine(jarLine: string): string {
  const label = labelOf(jarLine);
  return NOT_MODELED.has(label) ? label + " => XercesNotModeled" : jarLine;
}

/**
 * Runs a section of the harness and compares its lines with the slice of the jar output whose first
 * line carries `firstLabel`. Every mismatching line is reported, each naming its case.
 */
function compareSection(jarLines: string[], firstLabel: string, count: number, run: (out: Out) => void): void {
  const start = jarLines.findIndex((l) => labelOf(l) === firstLabel);
  assert.ok(start >= 0, "no jar line labeled " + firstLabel);
  const expected = jarLines.slice(start, start + count).map(expectedLine);
  const actual: string[] = [];
  run((label, value) => actual.push(label + " => " + value));
  const mismatches: string[] = [];
  for (let i = 0; i < Math.max(expected.length, actual.length); i++) {
    if (actual[i] !== expected[i]) mismatches.push("expected: " + expected[i] + "\n  actual: " + actual[i]);
  }
  assert.deepEqual(mismatches, [], mismatches.join("\n"));
}

/** Section boundaries: [first label, line count] in PROBE_LINES; the sections cover the file exactly */
function sectionLength(firstLabel: string, nextLabel: string | null): number {
  const start = PROBE_LINES.findIndex((l) => labelOf(l) === firstLabel);
  const end = nextLabel === null ? PROBE_LINES.length : PROBE_LINES.findIndex((l) => labelOf(l) === nextLabel);
  return end - start;
}

let shared: DatatypeValidatorFactoryImpl | null = null;
const sink: Out = () => {};
/** The schema factory the later probe.js sections share (each mk() registers into it, as in the probe) */
function factory(): DatatypeValidatorFactoryImpl {
  if (shared === null) shared = probe1Registries(sink);
  return shared;
}

test("the recorded jar output is complete", () => {
  assert.equal(PROBE_LINES.length, 474);
  assert.equal(PROBE2_LINES.length, 26);
  for (const label of NOT_MODELED.keys()) assert.ok(PROBE_LINES.some((l) => labelOf(l) === label), "NOT_MODELED label not in the jar output: " + label);
});

test("DTD and schema registries: classes and whiteSpace facets, DTD ID/IDREF/NMTOKEN names", () => {
  compareSection(PROBE_LINES, "dtd get ID", sectionLength("dtd get ID", 'boolean "true"'), (out) => {
    probe1Registries(out);
  });
});

test("boolean and the name types: ID, IDREF, NCName, NMTOKEN, QName, Name, ENTITY, string, token", () => {
  compareSection(PROBE_LINES, 'boolean "true"', sectionLength('boolean "true"', 'ID-state "ITEM1"'), (out) => probe1Names(out, factory()));
});

test("ID uniqueness and IDREF collection and checking through the validator state", () => {
  compareSection(PROBE_LINES, 'ID-state "ITEM1"', sectionLength('ID-state "ITEM1"', 'anyURI "100%.htm"'), (out) => probe1IdState(out, factory()));
});

test("anyURI value space", () => {
  compareSection(PROBE_LINES, 'anyURI "100%.htm"', sectionLength('anyURI "100%.htm"', "create s5"), (out) => probe1AnyURI(out, factory()));
});

test("string-derived facets: length, minLength, maxLength, enumeration, whiteSpace, fixed, and facet errors", () => {
  compareSection(PROBE_LINES, "create s5", sectionLength("create s5", 'decimal "1"'), (out) => probe1StringFacets(out, factory()));
});

test("decimal and the integer types: fractionDigits, totalDigits, minInclusive, facet errors", () => {
  compareSection(PROBE_LINES, 'decimal "1"', sectionLength('decimal "1"', 'language "en"'), (out) => probe1Decimal(out, factory()));
});

test("language pattern facet; double and float creation", () => {
  compareSection(PROBE_LINES, 'language "en"', sectionLength('language "en"', "base"), (out) => probe1Language(out, factory()));
});

test("URI: relative resolution against a file base (expandSystemId shapes), parsing, the five-argument constructor", () => {
  compareSection(PROBE_LINES, "base", sectionLength("base", null), (out) => probe1URI(out));
});

test("probe2: BigDecimal toString in bounds messages, Integer.parseInt facets, port overflow, Unicode digits", () => {
  compareSection(PROBE2_LINES, 'nonNegativeInteger "-1e3"', PROBE2_LINES.length, (out) => probe2(out));
});
