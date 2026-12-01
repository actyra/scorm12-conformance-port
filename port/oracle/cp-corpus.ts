/**
 * Deterministic corpus for the Content Package test ("manifest" test type), run through the ORIGINAL
 * ContentPackageDriver by oracle/cp-oracle-run.ts and replayed against the TS port by the tests.
 *
 * Every case starts from one of two sources and changes exactly what its id says:
 *   - BASE: a small aggregation package written in the style of ADL's own sample manifests, valid at
 *     every layer (well-formed, schema-valid, application-profile conformant, no extensions)
 *   - the seeds: ADL's sample courses LMSTestCourse01/02 (oracle/cp/seeds), whole
 * Mutations are text replacements that must match exactly once (or the generator stops), so a case
 * can never silently test the unchanged base.
 *
 * Families: well-formedness, character encoding, schema validity (CP, ADLCP, xml, IDs, wildcards,
 * schemaLocation handling), extensions (foreign namespaces, the pruning loop), and the ADL
 * application-profile rules (multiplicity, vocabularies, smallest permitted maximums, references,
 * href and location checks, timespan format), for both package types.
 *
 * Usage (npm run oracle:cp writes oracle/cp-golden.json; needs Windows and a Java 8 jjs, see cp-oracle-run.ts):
 *   node --experimental-strip-types --no-warnings oracle/cp-corpus.ts --golden <golden-out.json>
 *   node --experimental-strip-types --no-warnings oracle/cp-corpus.ts --corpus <corpus-out.json>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readZip } from "../web/zip.ts";
import type { CpCase } from "./cp-oracle-run.ts";

const here = dirname(fileURLToPath(import.meta.url));

const NS_CP = "http://www.imsproject.org/xsd/imscp_rootv1p1p2";
const NS_ADL = "http://www.adlnet.org/xsd/adlcp_rootv1p2";
const NS_MD = "http://www.imsglobal.org/xsd/imsmd_rootv1p2p1";
const SCHEMA_LOCATION = `${NS_CP} imscp_rootv1p1p2.xsd ${NS_MD} imsmd_rootv1p2p1.xsd ${NS_ADL} adlcp_rootv1p2.xsd`;

export const BASE_MANIFEST = `<?xml version = "1.0"?>
<manifest identifier="MANIFEST1" version="1.2" xmlns="${NS_CP}" xmlns:adlcp="${NS_ADL}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${SCHEMA_LOCATION}">
   <metadata>
      <schema>ADL SCORM</schema>
      <schemaversion>1.2</schemaversion>
   </metadata>
   <organizations default="ORG1">
      <organization identifier="ORG1">
         <title>Course One</title>
         <item identifier="ITEM1" identifierref="RES1" isvisible="true">
            <title>Lesson One</title>
            <adlcp:masteryscore>80</adlcp:masteryscore>
         </item>
         <item identifier="ITEM2" identifierref="RES2">
            <title>Lesson Two</title>
         </item>
      </organization>
   </organizations>
   <resources>
      <resource identifier="RES1" type="webcontent" adlcp:scormtype="sco" href="sco1.htm">
         <file href="sco1.htm"/>
         <dependency identifierref="RES3"/>
      </resource>
      <resource identifier="RES2" type="webcontent" adlcp:scormtype="sco" href="sco2.htm">
         <file href="sco2.htm"/>
      </resource>
      <resource identifier="RES3" type="webcontent" adlcp:scormtype="asset">
         <file href="shared/api.js"/>
      </resource>
   </resources>
</manifest>
`;

/** The package files besides the manifest. */
export const BASE_FILES: Record<string, string> = {
  "sco1.htm": "<html><body>SCO 1</body></html>\n",
  "sco2.htm": "<html><body>SCO 2</body></html>\n",
  "shared/api.js": "// shared\n",
};

type Edit = [from: string, to: string];

/** Applies each edit; each `from` must occur exactly once in the text at the time it is applied. */
export function edit(text: string, edits: Edit[], id: string): string {
  let t = text;
  for (const [from, to] of edits) {
    const at = t.indexOf(from);
    if (at < 0 || t.indexOf(from, at + 1) >= 0) throw new Error(`${id}: edit target ${JSON.stringify(from)} must occur exactly once`);
    t = t.slice(0, at) + to + t.slice(at + from.length);
  }
  if (t === text && edits.length > 0) throw new Error(`${id}: edits left the text unchanged`);
  return t;
}

/** The CP schema with titleType's maxLength changed from 200 to 5. */
function titleLimitedXsd(): string {
  const xsd = readFileSync(join(here, "..", "cp", "xsd", "imscp_rootv1p1p2.xsd"), "latin1");
  const type = xsd.indexOf('name="titleType"');
  const facet = xsd.indexOf('<xsd:maxLength value="200"/>', type);
  if (type < 0 || facet < 0) throw new Error("titleType facet not found in imscp_rootv1p1p2.xsd");
  return xsd.slice(0, facet) + '<xsd:maxLength value="5"/>' + xsd.slice(facet + '<xsd:maxLength value="200"/>'.length);
}

interface Opts {
  pifType?: "aggregation" | "resource";
  files?: Record<string, string>;
  dropFiles?: string[];
  b64?: Record<string, string>;
  manifest?: string;
}

const cases: CpCase[] = [];
const ids = new Set<string>();

/** A value as part of a case id: case ids name folders, so only [A-Za-z0-9_-] survive, others become _XX. */
function safeId(v: string): string {
  return [...new TextEncoder().encode(v)].map((b) => (/[A-Za-z0-9-]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `_${b.toString(16).toUpperCase().padStart(2, "0")}`)).join("");
}

function add(id: string, manifestText: string | null, o: Opts = {}): void {
  if (ids.has(id)) throw new Error(`duplicate case id ${id}`);
  if (!/^[A-Za-z0-9@_.-]+$/.test(id) || /[.]$/.test(id)) throw new Error(`case id ${id} is not a safe folder name`);
  ids.add(id);
  const files: Record<string, string> = { ...BASE_FILES, ...(o.files ?? {}) };
  for (const f of o.dropFiles ?? []) delete files[f];
  if (manifestText !== null) files["imsmanifest.xml"] = manifestText;
  const k: CpCase = { id, manifest: o.manifest ?? "imsmanifest.xml", testType: "manifest", pifType: o.pifType ?? "aggregation", files };
  if (o.b64) k.filesB64 = o.b64;
  cases.push(k);
}

/** A case from BASE with edits applied. */
function mut(id: string, edits: Edit[], o: Opts = {}): void {
  add(id, edit(BASE_MANIFEST, edits, id), o);
}

/** Both package types. */
function both(id: string, edits: Edit[], o: Opts = {}): void {
  mut(`${id}@agg`, edits, { ...o, pifType: "aggregation" });
  mut(`${id}@res`, edits, { ...o, pifType: "resource" });
}

/** Bytes, for encoding cases: BASE with its manifest written as the given bytes. */
function bytesCase(id: string, bytes: Uint8Array, o: Opts = {}): void {
  add(id, null, { ...o, b64: { "imsmanifest.xml": Buffer.from(bytes).toString("base64") } });
}

const ORGS_START = `   <organizations default="ORG1">`;
const ORG_BLOCK = BASE_MANIFEST.slice(BASE_MANIFEST.indexOf(ORGS_START), BASE_MANIFEST.indexOf("   <resources>"));
const RES_BLOCK = BASE_MANIFEST.slice(BASE_MANIFEST.indexOf("   <resources>"), BASE_MANIFEST.indexOf("</manifest>"));
const MD_BLOCK = BASE_MANIFEST.slice(BASE_MANIFEST.indexOf("   <metadata>"), BASE_MANIFEST.indexOf(ORGS_START));
const ITEM1_MASTERY = `            <adlcp:masteryscore>80</adlcp:masteryscore>\n`;
const ROOT_OPEN = BASE_MANIFEST.slice(BASE_MANIFEST.indexOf("<manifest "), BASE_MANIFEST.indexOf(">", BASE_MANIFEST.indexOf("<manifest ")) + 1);
const LOM_OK = `<lom xmlns="${NS_MD}"><general><title><langstring xml:lang="en">A title</langstring></title></general></lom>`;

// ---------------------------------------------------------------- baseline
both("base", []);
add("base-no-trailing-newline", BASE_MANIFEST.trimEnd());

// ---------------------------------------------------------------- well-formedness
mut("wf-missing-end-tag", [["         </item>\n         <item identifier=\"ITEM2\"", "         <item identifier=\"ITEM2\""]]);
mut("wf-mismatched-end-tag", [["</organizations>", "</organisations>"]]);
mut("wf-unquoted-attribute", [['identifier="ITEM2"', "identifier=ITEM2"]]);
mut("wf-unclosed-quote", [['identifierref="RES2"', 'identifierref="RES2']]);
mut("wf-duplicate-attribute", [['<item identifier="ITEM2"', '<item identifier="ITEM2" identifier="ITEM3"']]);
mut("wf-raw-ampersand", [["<title>Lesson Two</title>", "<title>Lessons & Tests</title>"]]);
mut("wf-undefined-entity", [["<title>Lesson Two</title>", "<title>Lesson&nbsp;Two</title>"]]);
mut("wf-lt-in-attribute", [['identifierref="RES2"', 'identifierref="RES<2"']]);
mut("wf-text-before-root", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\nstray text\n']]);
mut("wf-two-roots", [["</manifest>\n", "</manifest>\n<manifest identifier=\"M2\"/>\n"]]);
mut("wf-double-hyphen-comment", [["   <resources>", "   <!-- a -- b -->\n   <resources>"]]);
mut("wf-comment-ok", [["   <resources>", "   <!-- a comment -->\n   <resources>"]]);
mut("wf-pi-in-body", [["   <resources>", "   <?app hint?>\n   <resources>"]]);
mut("wf-xml-decl-not-first", [['<?xml version = "1.0"?>\n', '\n<?xml version = "1.0"?>\n']]);
mut("wf-xml-decl-version-2", [['<?xml version = "1.0"?>', '<?xml version = "2.0"?>']]);
mut("wf-xml-decl-standalone", [['<?xml version = "1.0"?>', '<?xml version="1.0" standalone="yes"?>']]);
mut("wf-no-xml-decl", [['<?xml version = "1.0"?>\n', ""]]);
mut("wf-truncated", [["   </resources>\n</manifest>\n", "   </resources>\n"]]);
mut("wf-control-char", [["<title>Lesson Two</title>", "<title>Lesson\u0001Two</title>"]]);
mut("wf-cdata-title", [["<title>Lesson Two</title>", "<title><![CDATA[Lesson <Two>]]></title>"]]);
mut("wf-char-reference", [["<title>Lesson Two</title>", "<title>Lesson&#233;&#x41;Two</title>"]]);
mut("wf-bad-char-reference", [["<title>Lesson Two</title>", "<title>Lesson&#1;Two</title>"]]);
mut("wf-predefined-entities", [["<title>Lesson Two</title>", "<title>a &lt; b &amp;&amp; c &gt; d &quot;e&quot; &apos;f&apos;</title>"]]);
mut("wf-attribute-no-value", [['<item identifier="ITEM2"', '<item checked identifier="ITEM2"']]);
mut("wf-element-name-digit", [["   <resources>", "   <1bad/>\n   <resources>"]]);
mut("wf-unbound-element-prefix", [["   <resources>", "   <foo:bar/>\n   <resources>"]]);
mut("wf-unbound-attribute-prefix", [['<item identifier="ITEM2"', '<item foo:x="1" identifier="ITEM2"']]);
mut("wf-xsi-unbound", [[' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"', ""]]);
mut("wf-doctype-internal-entity", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY course "Course From Entity"> ]>\n'], ["<title>Course One</title>", "<title>&course;</title>"]]);
mut("wf-doctype-unused", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY course "x"> ]>\n']]);
mut("wf-doctype-external-missing", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest SYSTEM "missing.dtd">\n']]);
// <!ELEMENT> with EMPTY or ANY content in the first (non-validating) parse; the serializer drops the
// DOCTYPE, so the validating parse never sees these declarations
mut("wf-doctype-element-any", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ELEMENT manifest ANY> ]>\n']]);
mut("wf-doctype-element-empty", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ELEMENT manifest EMPTY> ]>\n']]);
mut("wf-doctype-element-twice", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ELEMENT manifest ANY> <!ELEMENT manifest EMPTY> ]>\n']]);
mut("wf-doctype-element-children", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ELEMENT organizations ANY>\n<!ELEMENT item EMPTY> <!ELEMENT title ANY> ]>\n']]);
mut("wfr-subset-element-unterminated", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ELEMENT manifest ANY ]>\n']]);
mut("wf-end-tag-extra", [["</manifest>\n", "</manifest>\n</extra>\n"]]);
mut("wf-trailing-comment", [["</manifest>\n", "</manifest>\n<!-- end -->\n"]]);
add("wf-empty-file", "");
add("wf-only-declaration", '<?xml version = "1.0"?>\n');
add("wf-whitespace-only", "   \n\n");

// Recovery: the original parses with continue-after-fatal-error, so after an error Xerces keeps
// scanning and may report more (or the same error many times). These put the scanner in different
// states when the error hits.
mut("wfr-two-errors", [["<title>Lesson Two</title>", "<title>Lessons & Tests</title>"], ['identifierref="RES2"', 'identifierref="RES<2"']]);
mut("wfr-missing-title-end", [["<title>Lesson Two</title>", "<title>Lesson Two"]]);
mut("wfr-missing-resource-end", [["         <file href=\"sco2.htm\"/>\n      </resource>\n", "         <file href=\"sco2.htm\"/>\n"]]);
mut("wfr-missing-manifest-child-end", [["   </resources>\n", ""]]);
mut("wfr-root-unquoted-attribute", [['<manifest identifier="MANIFEST1"', "<manifest identifier=MANIFEST1"]]);
mut("wfr-root-duplicate-attribute", [['<manifest identifier="MANIFEST1"', '<manifest identifier="MANIFEST1" identifier="M2"']]);
mut("wfr-root-lt-in-attribute", [['<manifest identifier="MANIFEST1"', '<manifest identifier="M<1"']]);
mut("wfr-lt-in-text", [["<title>Lesson Two</title>", "<title>a < b</title>"]]);
mut("wfr-raw-ampersand-twice", [["<title>Lesson Two</title>", "<title>a & b & c</title>"]]);
mut("wfr-ampersand-in-attribute", [['identifierref="RES2"', 'identifierref="R&S2"']]);
mut("wfr-text-after-root", [["</manifest>\n", "</manifest>\ntrailing text\n"]]);
mut("wfr-cdata-unterminated", [["<title>Lesson Two</title>", "<title><![CDATA[Lesson Two</title>"]]);
mut("wfr-comment-unterminated", [["   <resources>", "   <!-- never closed\n   <resources>"]]);
mut("wfr-pi-reserved-in-body", [["   <resources>", "   <?XML x?>\n   <resources>"]]);
mut("wfr-end-tag-space-before-name", [["</organizations>", "</ organizations>"]]);
mut("wfr-start-tag-unclosed", [['<item identifier="ITEM2" identifierref="RES2">', '<item identifier="ITEM2" identifierref="RES2"']]);
add("wfr-eof-in-start-tag", BASE_MANIFEST.slice(0, BASE_MANIFEST.indexOf('identifier="ITEM2"') + 'identifier="IT'.length));
add("wfr-eof-in-comment", BASE_MANIFEST.replace("</manifest>\n", "<!-- trailing"));
add("wfr-eof-after-lt", BASE_MANIFEST.replace("</manifest>\n", "<"));
mut("wfr-subset-bad-entity-name", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY 1t "x"> ]>\n']]);
mut("wfr-subset-unterminated-value", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY t "x> ]>\n']]);
mut("wfr-subset-unknown-declaration", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!FOO bar> ]>\n']]);
mut("wfr-subset-entity-with-markup", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY t "<b>bold</b>"> ]>\n'], ["<title>Course One</title>", "<title>&t;</title>"]]);
mut("wfr-entity-recursive", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY a "&b;"> <!ENTITY b "&a;"> ]>\n'], ["<title>Course One</title>", "<title>&a;</title>"]]);
mut("wfr-entity-unbalanced", [['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [ <!ENTITY t "<b>x"> ]>\n'], ["<title>Course One</title>", "<title>&t;</b></title>"]]);
mut("wfr-xmlns-prefix-empty", [['xmlns:adlcp="', 'xmlns:adlcp="" xmlns:x="']]);
mut("wfr-two-colons-in-name", [["   <resources>", "   <a:b:c xmlns:a=\"urn:a\"/>\n   <resources>"]]);
add("wfr-bom-only", "﻿");
add("wfr-text-only", "just text\n");

// ---------------------------------------------------------------- character encoding
// The original reads the manifest through java.io.FileReader, i.e. in the JVM's default encoding
// (Cp1252), whatever the XML declaration says. These cases pin that down.
const enc = (s: string) => new TextEncoder().encode(s);
const withTitle = (t: string) => edit(BASE_MANIFEST, [["<title>Lesson Two</title>", `<title>${t}</title>`]], "enc");
bytesCase("enc-utf8-bom", new Uint8Array([0xef, 0xbb, 0xbf, ...enc(BASE_MANIFEST)]));
bytesCase("enc-utf8-nonascii", enc(withTitle("Le\u00e7on deux \u2013 \u00e9t\u00e9")));
bytesCase("enc-utf8-declared-nonascii", enc(withTitle("Le\u00e7on").replace('<?xml version = "1.0"?>', '<?xml version="1.0" encoding="UTF-8"?>')));
bytesCase("enc-latin1-declared", new Uint8Array([...Buffer.from(withTitle("Le\u00e7on").replace('<?xml version = "1.0"?>', '<?xml version="1.0" encoding="ISO-8859-1"?>'), "latin1")]));
{
  // 0x81 0x8d 0x8f 0x90 0x9d have no Cp1252 mapping; 0x80 and 0x99 do (euro sign, trade mark)
  const raw = Buffer.from(withTitle("X\u0001Y"), "latin1");
  const at = raw.indexOf(0x01);
  bytesCase("enc-cp1252-undefined-bytes", Buffer.concat([raw.subarray(0, at), Buffer.from([0x81, 0x8d, 0x8f, 0x90, 0x9d, 0x80, 0x99]), raw.subarray(at + 1)]));
}
{
  const t = BASE_MANIFEST.replace('<?xml version = "1.0"?>', '<?xml version="1.0" encoding="UTF-16"?>');
  const le = Buffer.from("\ufeff" + t, "utf16le");
  bytesCase("enc-utf16le-bom", le);
}
bytesCase("enc-crlf", enc(BASE_MANIFEST.replace(/\n/g, "\r\n")));
bytesCase("enc-cr-only", enc(BASE_MANIFEST.replace(/\n/g, "\r")));
bytesCase("enc-tabs", enc(BASE_MANIFEST.replace(/   /g, "\t")));
bytesCase("enc-nbsp-in-title", enc(withTitle("Lesson\u00a0Two")));
bytesCase("enc-declared-unknown", enc(BASE_MANIFEST.replace('<?xml version = "1.0"?>', '<?xml version="1.0" encoding="no-such-encoding"?>')));

// ---------------------------------------------------------------- schema: structure
both("xsd-no-organizations", [[ORG_BLOCK, ""]]);
both("xsd-no-resources", [[RES_BLOCK, ""]]);
mut("xsd-resources-before-organizations", [[ORG_BLOCK + RES_BLOCK, RES_BLOCK + ORG_BLOCK]]);
mut("xsd-metadata-after-organizations", [[MD_BLOCK + ORG_BLOCK, ORG_BLOCK + MD_BLOCK]]);
mut("xsd-two-metadata", [[MD_BLOCK, MD_BLOCK + MD_BLOCK]]);
mut("xsd-two-organizations-elements", [[ORG_BLOCK, ORG_BLOCK + ORG_BLOCK.replace(/ORG1/g, "ORGX").replace(/ITEM/g, "ITX")]]);
mut("xsd-two-resources-elements", [[RES_BLOCK, RES_BLOCK + "   <resources/>\n"]]);
mut("xsd-unknown-cp-element", [["   <resources>", "   <bogus/>\n   <resources>"]]);
mut("xsd-unknown-cp-element-in-item", [["<title>Lesson Two</title>", "<title>Lesson Two</title>\n            <bogus/>"]]);
mut("xsd-title-after-item", [["         <title>Course One</title>\n         <item identifier=\"ITEM1\"", "         <item identifier=\"ITEM0\">\n            <title>Zero</title>\n         </item>\n         <title>Course One</title>\n         <item identifier=\"ITEM1\""]]);
mut("xsd-two-titles", [["<title>Lesson Two</title>", "<title>Lesson Two</title>\n            <title>Again</title>"]]);
mut("xsd-item-metadata-before-title", [["<title>Lesson Two</title>", "<metadata/>\n            <title>Lesson Two</title>"]]);
mut("xsd-adlcp-before-title", [["            <title>Lesson One</title>\n" + ITEM1_MASTERY, ITEM1_MASTERY + "            <title>Lesson One</title>\n"]]);
mut("xsd-file-after-dependency", [["         <file href=\"sco1.htm\"/>\n         <dependency identifierref=\"RES3\"/>", "         <dependency identifierref=\"RES3\"/>\n         <file href=\"sco1.htm\"/>"]]);
mut("xsd-text-in-resources", [["   <resources>\n", "   <resources>\n      stray\n"]]);
mut("xsd-text-in-manifest", [["   <resources>", "   words\n   <resources>"]]);
mut("xsd-text-in-dependency", [['<dependency identifierref="RES3"/>', '<dependency identifierref="RES3">text</dependency>']]);
mut("xsd-child-in-title", [["<title>Lesson Two</title>", "<title>Lesson <b>Two</b></title>"]]);
mut("xsd-empty-title", [["<title>Lesson Two</title>", "<title/>"]]);
mut("xsd-no-item-title", [["            <title>Lesson Two</title>\n", ""]]);
mut("xsd-no-org-title", [["         <title>Course One</title>\n", ""]]);
mut("xsd-empty-metadata", [[MD_BLOCK, "   <metadata/>\n"]]);
mut("xsd-schemaversion-before-schema", [["      <schema>ADL SCORM</schema>\n      <schemaversion>1.2</schemaversion>", "      <schemaversion>1.2</schemaversion>\n      <schema>ADL SCORM</schema>"]]);
both("xsd-empty-organizations", [[ORG_BLOCK, "   <organizations/>\n"]]);
mut("xsd-organization-without-items", [[ORG_BLOCK, '   <organizations default="ORG1">\n      <organization identifier="ORG1">\n         <title>Empty</title>\n      </organization>\n   </organizations>\n']]);
mut("xsd-empty-resources", [[RES_BLOCK, "   <resources/>\n"], ['identifierref="RES1" ', ""], [' identifierref="RES2"', ""]]);
mut("xsd-nested-items", [["            <title>Lesson Two</title>\n", "            <title>Lesson Two</title>\n            <item identifier=\"ITEM2A\" identifierref=\"RES1\">\n               <title>Two A</title>\n               <item identifier=\"ITEM2A1\">\n                  <title>Two A one</title>\n               </item>\n            </item>\n"]]);
mut("xsd-submanifest", [["   </resources>\n", `   </resources>\n   <manifest identifier="SUB1">\n      <organizations/>\n      <resources>\n         <resource identifier="SUBRES1" type="webcontent" adlcp:scormtype="asset" href="sco2.htm"/>\n      </resources>\n   </manifest>\n`]]);
mut("xsd-submanifest-no-resources", [["   </resources>\n", `   </resources>\n   <manifest identifier="SUB1">\n      <organizations/>\n   </manifest>\n`]]);
mut("xsd-submanifest-before-resources", [[RES_BLOCK, `   <manifest identifier="SUB1">\n      <organizations/>\n      <resources/>\n   </manifest>\n` + RES_BLOCK]]);

// ---------------------------------------------------------------- schema: attributes and simple types
mut("xsd-manifest-no-identifier", [['<manifest identifier="MANIFEST1" ', "<manifest "]]);
mut("xsd-item-no-identifier", [['<item identifier="ITEM2" ', "<item "]]);
mut("xsd-org-no-identifier", [['<organization identifier="ORG1">', "<organization>"], ['default="ORG1"', ""]]);
mut("xsd-resource-no-identifier", [['<resource identifier="RES2" ', "<resource "], [' identifierref="RES2"', ""]]);
mut("xsd-resource-no-type", [['identifier="RES2" type="webcontent" ', 'identifier="RES2" ']]);
mut("xsd-file-no-href", [['<file href="sco2.htm"/>', "<file/>"]]);
mut("xsd-dependency-no-identifierref", [['<dependency identifierref="RES3"/>', "<dependency/>"]]);
mut("xsd-duplicate-id-items", [['<item identifier="ITEM2"', '<item identifier="ITEM1"']]);
mut("xsd-duplicate-id-across", [['<item identifier="ITEM2"', '<item identifier="RES1"']]);
mut("xsd-duplicate-id-manifest-org", [['<organization identifier="ORG1">', '<organization identifier="MANIFEST1">'], ['default="ORG1"', 'default="MANIFEST1"']]);
mut("xsd-id-starts-with-digit", [['<item identifier="ITEM2"', '<item identifier="2ITEM"']]);
mut("xsd-id-with-space", [['<item identifier="ITEM2"', '<item identifier="ITEM 2"']]);
mut("xsd-id-with-colon", [['<item identifier="ITEM2"', '<item identifier="I:TEM2"']]);
mut("xsd-id-empty", [['<item identifier="ITEM2"', '<item identifier=""']]);
mut("xsd-id-leading-space", [['<item identifier="ITEM2"', '<item identifier=" ITEM2"']]);
mut("xsd-id-unicode-letter", [['<item identifier="ITEM2"', '<item identifier="\u00c9TAPE2"']]);
mut("xsd-default-missing-target", [['default="ORG1"', 'default="NOPE"']]);
mut("xsd-default-empty", [['default="ORG1"', 'default=""']]);
mut("xsd-default-to-item", [['default="ORG1"', 'default="ITEM1"']]);
mut("xsd-default-not-ncname", [['default="ORG1"', 'default="1 2"']]);
for (const [label, v] of [["false", "false"], ["1", "1"], ["0", "0"], ["TRUE", "TRUE"], ["yes", "yes"], ["leading-space", " true"], ["empty", ""]]) {
  mut(`xsd-isvisible-${label}`, [['isvisible="true"', `isvisible="${v}"`]]);
}
mut("xsd-version-20", [['version="1.2"', `version="${"9".repeat(20)}"`]]);
mut("xsd-version-21", [['version="1.2"', `version="${"9".repeat(21)}"`]]);
mut("xsd-no-version", [[' version="1.2"', ""]]);
mut("xsd-title-200", [["<title>Lesson Two</title>", `<title>${"t".repeat(200)}</title>`]]);
mut("xsd-title-201", [["<title>Lesson Two</title>", `<title>${"t".repeat(201)}</title>`]]);
mut("xsd-parameters-1000", [['identifierref="RES2"', `identifierref="RES2" parameters="?${"p".repeat(999)}"`]]);
mut("xsd-parameters-1001", [['identifierref="RES2"', `identifierref="RES2" parameters="?${"p".repeat(1000)}"`]]);
mut("xsd-structure-201", [['<organization identifier="ORG1">', `<organization identifier="ORG1" structure="${"s".repeat(201)}">`]]);
mut("xsd-type-1001", [['identifier="RES2" type="webcontent"', `identifier="RES2" type="${"w".repeat(1001)}"`]]);
mut("xsd-href-2001", [['<file href="sco2.htm"/>', `<file href="${"h".repeat(2001)}"/>`]]);
mut("xsd-identifierref-2001", [['identifierref="RES2"', `identifierref="${"R".repeat(2001)}"`]]);
mut("xsd-schema-101", [["<schema>ADL SCORM</schema>", `<schema>${"S".repeat(101)}</schema>`]]);
mut("xsd-schemaversion-21", [["<schemaversion>1.2</schemaversion>", `<schemaversion>${"1".repeat(21)}</schemaversion>`]]);
mut("xsd-unknown-unqualified-attribute", [['<item identifier="ITEM2"', '<item color="red" identifier="ITEM2"']]);
mut("xsd-unknown-cp-qualified-attribute", [['<manifest identifier="MANIFEST1" ', '<manifest xmlns:cp="' + NS_CP + '" cp:extra="1" identifier="MANIFEST1" ']]);
mut("xsd-xml-lang-on-title", [["<title>Lesson Two</title>", '<title xml:lang="en">Lesson Two</title>']]);
mut("xsd-xml-base-on-manifest", [['<manifest identifier="MANIFEST1" ', '<manifest xml:base="content/" identifier="MANIFEST1" ']]);
mut("xsd-xml-base-on-file", [['<file href="sco2.htm"/>', '<file xml:base="x/" href="sco2.htm"/>']]);
mut("xsd-xml-unknown-attribute", [["<resources>", '<resources xml:space="preserve">']]);
mut("xsd-href-with-space", [['<file href="sco2.htm"/>', '<file href="my file.htm"/>']], { files: { "my file.htm": "x\n" } });
mut("xsd-href-percent", [['<file href="sco2.htm"/>', '<file href="100%.htm"/>']]);

// ---------------------------------------------------------------- schema: the adlcp namespace
mut("adlcp-scormtype-uppercase", [['adlcp:scormtype="sco" href="sco2.htm"', 'adlcp:scormtype="SCO" href="sco2.htm"']]);
mut("adlcp-scormtype-other", [['adlcp:scormtype="sco" href="sco2.htm"', 'adlcp:scormtype="lesson" href="sco2.htm"']]);
both("adlcp-scormtype-missing", [[' adlcp:scormtype="sco" href="sco2.htm"', ' href="sco2.htm"']]);
mut("adlcp-scormtype-empty", [['adlcp:scormtype="sco" href="sco2.htm"', 'adlcp:scormtype="" href="sco2.htm"']]);
mut("adlcp-scormtype-unqualified", [['adlcp:scormtype="sco" href="sco2.htm"', 'scormtype="sco" href="sco2.htm"']]);
mut("adlcp-unknown-element", [[ITEM1_MASTERY, ITEM1_MASTERY + "            <adlcp:bogus>1</adlcp:bogus>\n"]]);
mut("adlcp-unknown-attribute", [['<item identifier="ITEM2"', '<item adlcp:bogus="1" identifier="ITEM2"']]);
const ADLCP_ALL = (o: { pre?: string; max?: string; tla?: string; dfl?: string; ms?: string; preType?: string | null }) =>
  [
    o.pre !== undefined ? `            <adlcp:prerequisites${o.preType === null ? "" : ` type="${o.preType ?? "aicc_script"}"`}>${o.pre}</adlcp:prerequisites>\n` : "",
    o.max !== undefined ? `            <adlcp:maxtimeallowed>${o.max}</adlcp:maxtimeallowed>\n` : "",
    o.tla !== undefined ? `            <adlcp:timelimitaction>${o.tla}</adlcp:timelimitaction>\n` : "",
    o.dfl !== undefined ? `            <adlcp:datafromlms>${o.dfl}</adlcp:datafromlms>\n` : "",
    o.ms !== undefined ? `            <adlcp:masteryscore>${o.ms}</adlcp:masteryscore>\n` : "",
  ].join("");
const adlcp = (id: string, o: Parameters<typeof ADLCP_ALL>[0], opts: Opts = {}) => mut(id, [[ITEM1_MASTERY, ADLCP_ALL(o)]], opts);
adlcp("adlcp-all-elements", { pre: "ITEM2", max: "00:30:00", tla: "exit,message", dfl: "some data", ms: "90" });
adlcp("adlcp-wrong-order", { pre: "ITEM2", ms: "90" });
mut("adlcp-masteryscore-before-prerequisites", [[ITEM1_MASTERY, ITEM1_MASTERY + '            <adlcp:prerequisites type="aicc_script">ITEM2</adlcp:prerequisites>\n']]);
mut("adlcp-two-masteryscores", [[ITEM1_MASTERY, ITEM1_MASTERY + ITEM1_MASTERY]]);
adlcp("adlcp-prerequisites-no-type", { pre: "ITEM2", preType: null });
adlcp("adlcp-prerequisites-other-type", { pre: "ITEM2", preType: "aicc" });
adlcp("adlcp-prerequisites-200", { pre: "p".repeat(200) });
adlcp("adlcp-prerequisites-201", { pre: "p".repeat(201) });
adlcp("adlcp-prerequisites-empty", { pre: "" });
for (const v of ["exit,no message", "exit,message", "continue,no message", "continue,message"]) adlcp(`adlcp-timelimitaction-${v.replace(/[ ,]/g, "_")}`, { tla: v });
adlcp("adlcp-timelimitaction-case", { tla: "Exit,Message" });
adlcp("adlcp-timelimitaction-space", { tla: "exit, message" });
adlcp("adlcp-timelimitaction-empty", { tla: "" });
adlcp("adlcp-datafromlms-255", { dfl: "d".repeat(255) });
adlcp("adlcp-datafromlms-256", { dfl: "d".repeat(256) });
adlcp("adlcp-masteryscore-200", { ms: "9".repeat(200) });
adlcp("adlcp-masteryscore-201", { ms: "9".repeat(201) });
adlcp("adlcp-masteryscore-text", { ms: "high" });
adlcp("adlcp-maxtimeallowed-14", { max: "00000:00:00.00" });
mut("adlcp-element-with-attribute", [[ITEM1_MASTERY, '            <adlcp:masteryscore extra="1">80</adlcp:masteryscore>\n']]);
mut("adlcp-element-with-child", [[ITEM1_MASTERY, "            <adlcp:masteryscore><b>80</b></adlcp:masteryscore>\n"]]);
mut("adlcp-element-in-resource", [['<file href="sco2.htm"/>', '<file href="sco2.htm"/>\n         <adlcp:masteryscore>80</adlcp:masteryscore>']]);
mut("adlcp-element-in-organization", [["         <title>Course One</title>\n", "         <title>Course One</title>\n         <adlcp:masteryscore>80</adlcp:masteryscore>\n"]]);
mut("adlcp-location-in-metadata", [["      <schemaversion>1.2</schemaversion>\n", "      <schemaversion>1.2</schemaversion>\n      <adlcp:location>md.xml</adlcp:location>\n"]], { files: { "md.xml": `<?xml version="1.0"?>\n${LOM_OK}\n` } });
// <location> is URL-decoded when the manifest is read (locationType is a plain string, so the schema lets a
// bad escape through to URLDecoder, which throws)
for (const loc of ["md%2Exml", "md%zz.xml", "md.xml%", "md%-1.xml"]) {
  mut(`adlcp-location-${safeId(loc)}`, [["      <schemaversion>1.2</schemaversion>\n", `      <schemaversion>1.2</schemaversion>\n      <adlcp:location>${loc}</adlcp:location>\n`]], { files: { "md.xml": `<?xml version="1.0"?>\n${LOM_OK}\n` } });
}
mut("adlcp-schema-element", [["<schema>ADL SCORM</schema>", "<adlcp:schema>ADL SCORM</adlcp:schema>"]]);
mut("adlcp-wrong-namespace-uri", [[`xmlns:adlcp="${NS_ADL}"`, 'xmlns:adlcp="http://www.adlnet.org/xsd/adl_cp_rootv1p1"']]);

// ---------------------------------------------------------------- schema: namespaces and schemaLocation
mut("ns-no-default-namespace", [[` xmlns="${NS_CP}"`, ""]]);
mut("ns-old-cp-namespace", [[` xmlns="${NS_CP}"`, ' xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1"']]);
mut("ns-prefixed-cp", [[ROOT_OPEN, ROOT_OPEN.replace(`xmlns="${NS_CP}"`, `xmlns:imscp="${NS_CP}"`).replace("<manifest ", "<imscp:manifest ")], ["</manifest>", "</imscp:manifest>"]]);
mut("sl-missing", [[` xsi:schemaLocation="${SCHEMA_LOCATION}"`, ""]]);
mut("sl-cp-only", [[SCHEMA_LOCATION, `${NS_CP} imscp_rootv1p1p2.xsd`]]);
mut("sl-no-adlcp", [[SCHEMA_LOCATION, `${NS_CP} imscp_rootv1p1p2.xsd ${NS_MD} imsmd_rootv1p2p1.xsd`]]);
mut("sl-adlcp-first", [[SCHEMA_LOCATION, `${NS_ADL} adlcp_rootv1p2.xsd ${NS_CP} imscp_rootv1p1p2.xsd ${NS_MD} imsmd_rootv1p2p1.xsd`]]);
mut("sl-wrong-file", [["imscp_rootv1p1p2.xsd", "imscp_v1p1.xsd"]]);
mut("sl-http-url", [[" imscp_rootv1p1p2.xsd", " http://www.imsglobal.org/xsd/imscp_rootv1p1p2.xsd"]]);
mut("sl-odd-tokens", [[SCHEMA_LOCATION, `${NS_CP} imscp_rootv1p1p2.xsd ${NS_ADL}`]]);
mut("sl-extra-whitespace", [[SCHEMA_LOCATION, `  ${NS_CP}\n imscp_rootv1p1p2.xsd   ${NS_MD} imsmd_rootv1p2p1.xsd ${NS_ADL}\tadlcp_rootv1p2.xsd `]]);
mut("sl-no-namespace-location", [[` xsi:schemaLocation="${SCHEMA_LOCATION}"`, ' xsi:noNamespaceSchemaLocation="imscp_rootv1p1p2.xsd"']]);
mut("sl-relative-path", [["imscp_rootv1p1p2.xsd", "../imscp_rootv1p1p2.xsd"]]);
mut("sl-uppercase-filename", [["imscp_rootv1p1p2.xsd", "IMSCP_ROOTV1P1P2.XSD"]]);
mut("sl-package-xsd-modified", [], {
  // the package's own copy of the CP schema, with titles limited to 5 characters: the original must ignore it
  files: { "imscp_rootv1p1p2.xsd": titleLimitedXsd() },
});
mut("xsi-type-on-item", [['<item identifier="ITEM2"', '<item xsi:type="itemType" identifier="ITEM2"']]);
mut("xsi-nil-on-title", [["<title>Lesson Two</title>", '<title xsi:nil="true">Lesson Two</title>']]);

// ---------------------------------------------------------------- extensions (pruned before validation)
const EXT = 'xmlns:ext="urn:example:ext"';
mut("ext-element", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ["   <resources>", "   <ext:note>hello</ext:note>\n   <resources>"]]);
mut("ext-element-inline-ns", [["   <resources>", '   <note xmlns="urn:example:ext">hello</note>\n   <resources>']]);
mut("ext-two-elements-adjacent", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ["   </resources>\n", "   </resources>\n<ext:a/><ext:b/>"]]);
mut("ext-two-elements-spaced", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ["   </resources>\n", "   </resources>\n   <ext:a/>\n   <ext:b/>\n"]]);
mut("ext-element-then-cp-element", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], [MD_BLOCK, `   <ext:a/>${MD_BLOCK.trimStart()}`]]);
mut("ext-element-in-item", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ["<title>Lesson Two</title>", "<title>Lesson Two</title>\n            <ext:x>1</ext:x>"]]);
mut("ext-element-before-title", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ["<title>Lesson Two</title>", "<ext:x>1</ext:x><title>Lesson Two</title>"]]);
mut("ext-attribute", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ['<item identifier="ITEM2"', '<item ext:flag="1" identifier="ITEM2"']]);
mut("ext-two-attributes", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ['<item identifier="ITEM2"', '<item ext:a="1" ext:b="2" identifier="ITEM2"']]);
mut("ext-three-attributes", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ['<item identifier="ITEM2"', '<item ext:a="1" ext:b="2" ext:c="3" identifier="ITEM2"']]);
mut("ext-attributes-two-namespaces", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} xmlns:zz="urn:example:zz" `)], ['<item identifier="ITEM2"', '<item zz:a="1" ext:b="2" identifier="ITEM2"']]);
mut("ext-attribute-on-root", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} ext:a="1" `)]]);
mut("ext-element-nested-cp", [[ROOT_OPEN, ROOT_OPEN.replace("<manifest ", `<manifest ${EXT} `)], ["   <resources>", "   <ext:wrap><organizations/></ext:wrap>\n   <resources>"]]);
mut("ext-in-lom", [[MD_BLOCK, `   <metadata>\n      <schema>ADL SCORM</schema>\n      <schemaversion>1.2</schemaversion>\n      <lom xmlns="${NS_MD}"><general><title><langstring xml:lang="en">A</langstring></title><ext:x xmlns:ext="urn:example:ext"/></general></lom>\n   </metadata>\n`]]);
mut("ext-xml-namespace-attribute", [['<item identifier="ITEM2"', '<item xml:lang="en" identifier="ITEM2"']]);
mut("ext-xsi-attribute-unknown", [['<item identifier="ITEM2"', '<item xsi:foo="1" identifier="ITEM2"']]);

// ---------------------------------------------------------------- in-line meta-data (imsmd)
const md = (lom: string) => [[MD_BLOCK, `   <metadata>\n      <schema>ADL SCORM</schema>\n      <schemaversion>1.2</schemaversion>\n      ${lom}\n   </metadata>\n`]] as Edit[];
mut("md-inline-lom", md(LOM_OK));
mut("md-inline-lom-prefixed", md(`<imsmd:lom xmlns:imsmd="${NS_MD}"><imsmd:general><imsmd:title><imsmd:langstring xml:lang="en">A</imsmd:langstring></imsmd:title></imsmd:general></imsmd:lom>`));
mut("md-inline-lom-unknown-element", md(`<lom xmlns="${NS_MD}"><general><bogus/></general></lom>`));
mut("md-inline-lom-wrong-order", md(`<lom xmlns="${NS_MD}"><lifecycle/><general/></lom>`));
mut("md-inline-lom-empty", md(`<lom xmlns="${NS_MD}"/>`));
mut("md-inline-lom-text", md(`<lom xmlns="${NS_MD}">text</lom>`));
mut("md-inline-lom-bad-lang", md(`<lom xmlns="${NS_MD}"><general><title><langstring xml:lang="not a language">A</langstring></title></general></lom>`));
mut("md-inline-lom-no-schemalocation", [[SCHEMA_LOCATION, `${NS_CP} imscp_rootv1p1p2.xsd ${NS_ADL} adlcp_rootv1p2.xsd`], ...md(LOM_OK)]);
mut("md-inline-lom-and-location", md(`${LOM_OK}\n      <adlcp:location>md.xml</adlcp:location>`), { files: { "md.xml": `<?xml version="1.0"?>\n${LOM_OK}\n` } });
mut("md-location-before-lom", md(`<adlcp:location>md.xml</adlcp:location>\n      ${LOM_OK}`), { files: { "md.xml": `<?xml version="1.0"?>\n${LOM_OK}\n` } });
mut("md-inline-lom-in-item", [["<title>Lesson Two</title>", `<title>Lesson Two</title>\n            <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion>${LOM_OK}</metadata>`]]);
mut("md-inline-lom-in-resource", [['<file href="sco2.htm"/>', `<metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion>${LOM_OK}</metadata>\n         <file href="sco2.htm"/>`]]);

// ---------------------------------------------------------------- ADL rules: references
mut("adl-identifierref-missing-resource", [['identifierref="RES2"', 'identifierref="NORES"']]);
mut("adl-identifierref-case", [['identifierref="RES2"', 'identifierref="res2"']]);
mut("adl-identifierref-empty", [['identifierref="RES2"', 'identifierref=""']]);
mut("adl-identifierref-absent", [[' identifierref="RES2"', ""]]);
mut("adl-identifierref-to-item", [['identifierref="RES2"', 'identifierref="ITEM1"']]);
mut("adl-identifierref-to-asset", [['identifierref="RES2"', 'identifierref="RES3"']]);
mut("adl-identifierref-to-submanifest", [['identifierref="RES2"', 'identifierref="SUB1"'], ["   </resources>\n", `   </resources>\n   <manifest identifier="SUB1">\n      <organizations/>\n      <resources/>\n   </manifest>\n`]]);
mut("adl-identifierref-to-subresource", [['identifierref="RES2"', 'identifierref="SUBRES1"'], ["   </resources>\n", `   </resources>\n   <manifest identifier="SUB1">\n      <organizations/>\n      <resources>\n         <resource identifier="SUBRES1" type="webcontent" adlcp:scormtype="sco" href="sco2.htm"/>\n      </resources>\n   </manifest>\n`]]);
mut("adl-dependency-missing", [['<dependency identifierref="RES3"/>', '<dependency identifierref="NORES"/>']]);
mut("adl-dependency-case", [['<dependency identifierref="RES3"/>', '<dependency identifierref="res3"/>']]);
mut("adl-dependency-two-first-ok", [['<dependency identifierref="RES3"/>', '<dependency identifierref="RES3"/>\n         <dependency identifierref="NORES"/>']]);
mut("adl-dependency-two-first-missing", [['<dependency identifierref="RES3"/>', '<dependency identifierref="NORES"/>\n         <dependency identifierref="RES3"/>']]);
mut("adl-dependency-self", [['<dependency identifierref="RES3"/>', '<dependency identifierref="RES1"/>']]);
mut("adl-dependency-to-item", [['<dependency identifierref="RES3"/>', '<dependency identifierref="ITEM1"/>']]);
mut("adl-default-case", [['default="ORG1"', 'default="org1"']]);
mut("adl-no-default-one-org", [[' default="ORG1"', ""]]);
const ORG2 = `      <organization identifier="ORG2">\n         <title>Course Two</title>\n         <item identifier="ITEM9" identifierref="RES1">\n            <title>Nine</title>\n         </item>\n      </organization>\n`;
mut("adl-two-orgs-default-second", [['default="ORG1"', 'default="ORG2"'], ["   </organizations>", ORG2 + "   </organizations>"]]);
mut("adl-two-orgs-no-default", [[' default="ORG1"', ""], ["   </organizations>", ORG2 + "   </organizations>"]]);
mut("adl-two-orgs-empty-default", [['default="ORG1"', 'default=""'], ["   </organizations>", ORG2 + "   </organizations>"]]);
both("adl-org-no-title", [["         <title>Course One</title>\n", ""]]);
both("adl-item-no-title", [["            <title>Lesson Two</title>\n", ""]]);
both("adl-item-empty-title", [["<title>Lesson Two</title>", "<title></title>"]]);
both("adl-item-whitespace-title", [["<title>Lesson Two</title>", "<title>   </title>"]]);
mut("adl-org-with-no-items", [["         <item identifier=\"ITEM1\" identifierref=\"RES1\" isvisible=\"true\">\n            <title>Lesson One</title>\n" + ITEM1_MASTERY + "         </item>\n         <item identifier=\"ITEM2\" identifierref=\"RES2\">\n            <title>Lesson Two</title>\n         </item>\n", ""]]);
mut("adl-identifier-2000", [['<item identifier="ITEM2"', `<item identifier="I${"d".repeat(1999)}"`]]);
mut("adl-identifier-2001", [['<item identifier="ITEM2"', `<item identifier="I${"d".repeat(2000)}"`]]);
mut("adl-manifest-identifier-2001", [['<manifest identifier="MANIFEST1"', `<manifest identifier="M${"d".repeat(2000)}"`]]);
mut("adl-parameters", [['identifierref="RES2"', 'identifierref="RES2" parameters="?a=1&amp;b=2"']]);
mut("adl-structure-other", [['<organization identifier="ORG1">', '<organization identifier="ORG1" structure="linear">']]);
mut("adl-item-isvisible-false", [['isvisible="true"', 'isvisible="false"']]);
mut("adl-resource-type-other", [['identifier="RES2" type="webcontent"', 'identifier="RES2" type="WebContent"']]);
mut("adl-resource-type-unknown", [['identifier="RES2" type="webcontent"', 'identifier="RES2" type="text/html"']]);
mut("adl-sco-no-href", [[' adlcp:scormtype="sco" href="sco2.htm"', ' adlcp:scormtype="sco"']]);
mut("adl-no-scormtype-no-href", [[' adlcp:scormtype="sco" href="sco2.htm"', ""]]);
mut("adl-metadata-schema-other", [["<schema>ADL SCORM</schema>", "<schema>IMS Content</schema>"]]);
mut("adl-metadata-schema-case", [["<schema>ADL SCORM</schema>", "<schema>adl scorm</schema>"]]);
mut("adl-metadata-schemaversion-other", [["<schemaversion>1.2</schemaversion>", "<schemaversion>1.3</schemaversion>"]]);
mut("adl-metadata-no-schema", [["      <schema>ADL SCORM</schema>\n", ""]]);
mut("adl-metadata-no-schemaversion", [["      <schemaversion>1.2</schemaversion>\n", ""]]);
mut("adl-metadata-schema-whitespace", [["<schema>ADL SCORM</schema>", "<schema>  ADL SCORM  </schema>"]]);

// ---------------------------------------------------------------- ADL rules: href, xml:base and files
const fileHref = (id: string, href: string, o: Opts = {}) => mut(id, [['<file href="sco2.htm"/>', `<file href="${href}"/>`]], o);
const resHref = (id: string, href: string, o: Opts = {}) => mut(id, [['adlcp:scormtype="sco" href="sco2.htm"', `adlcp:scormtype="sco" href="${href}"`]], o);
fileHref("href-file-missing", "nothere.htm");
fileHref("href-file-case", "SCO2.HTM");
fileHref("href-file-trailing-dot", "sco2.htm.");
fileHref("href-file-trailing-space", "sco2.htm ");
fileHref("href-file-backslash", "shared\\api.js");
fileHref("href-file-dot-segment", "./sco2.htm");
fileHref("href-file-dotdot-inside", "shared/../sco2.htm");
fileHref("href-file-dotdot-missing-dir", "nodir/../sco2.htm");
fileHref("href-file-outside", "../outside.htm");
fileHref("href-file-absolute", "/sco2.htm");
fileHref("href-file-query", "sco2.htm?a=1");
fileHref("href-file-fragment", "sco2.htm#top");
fileHref("href-file-query-first", "?a=1");
fileHref("href-file-encoded-space", "my%20file.htm", { files: { "my file.htm": "x\n" } });
fileHref("href-file-plus", "my+file.htm", { files: { "my file.htm": "x\n" } });
fileHref("href-file-literal-plus", "a+b.htm", { files: { "a+b.htm": "x\n" } });
fileHref("href-file-bad-escape", "bad%zz.htm");
fileHref("href-file-truncated-escape", "bad%2.htm");
fileHref("href-file-encoded-nonascii", "caf%C3%A9.htm", { files: { "caf\u00e9.htm": "x\n" } });
fileHref("href-file-nonascii", "caf\u00e9.htm", { files: { "caf\u00e9.htm": "x\n" } });
fileHref("href-file-directory", "shared");
fileHref("href-file-directory-slash", "shared/");
fileHref("href-file-drive", "C:\\Windows\\win.ini");
fileHref("href-url-http", "http://example.com/page.htm");
fileHref("href-url-https", "https://example.com/page.htm");
fileHref("href-url-ftp", "ftp://example.com/file");
fileHref("href-url-mailto", "mailto:someone@example.com");
fileHref("href-url-file", "file:///C:/x.htm");
fileHref("href-url-jar", "jar:file:/x.jar!/a");
fileHref("href-url-javascript", "javascript:void(0)");
fileHref("href-url-unknown-scheme", "foo://bar");
fileHref("href-url-http-no-slashes", "http:page.htm");
fileHref("href-url-http-bad-ipv6", "http://[::1/x");
fileHref("href-url-uppercase-scheme", "HTTP://EXAMPLE.COM/");
fileHref("href-url-colon-first", ":nothing");
resHref("rhref-missing", "nothere.htm");
resHref("rhref-case", "SCO2.htm");
resHref("rhref-query", "sco2.htm?x=1");
resHref("rhref-fragment", "sco2.htm#a");
resHref("rhref-absolute", "/sco2.htm");
resHref("rhref-http", "http://example.com/sco.htm");
resHref("rhref-file-url", "file:///C:/sco.htm");
resHref("rhref-javascript", "javascript:alert(1)");
resHref("rhref-bad-escape", "sco%zz.htm");
resHref("rhref-encoded-space", "my%20file.htm", { files: { "my file.htm": "x\n" } });
mut("base-resources", [["   <resources>", '   <resources xml:base="content/">']], { files: { "content/sco1.htm": "1\n", "content/sco2.htm": "2\n", "content/shared/api.js": "3\n" }, dropFiles: ["sco1.htm", "sco2.htm", "shared/api.js"] });
mut("base-resources-no-slash", [["   <resources>", '   <resources xml:base="content">']], { files: { "content/sco1.htm": "1\n", "content/sco2.htm": "2\n", "content/shared/api.js": "3\n" }, dropFiles: ["sco1.htm", "sco2.htm", "shared/api.js"] });
mut("base-resources-backslash", [["   <resources>", '   <resources xml:base="content\\">']], { files: { "content/sco1.htm": "1\n", "content/sco2.htm": "2\n", "content/shared/api.js": "3\n" }, dropFiles: ["sco1.htm", "sco2.htm", "shared/api.js"] });
mut("base-resource", [['<resource identifier="RES2" ', '<resource xml:base="two/" identifier="RES2" ']], { files: { "two/sco2.htm": "2\n" } });
mut("base-both-levels", [["   <resources>", '   <resources xml:base="a/">'], ['<resource identifier="RES2" ', '<resource xml:base="b/" identifier="RES2" ']], { files: { "a/sco1.htm": "1\n", "a/b/sco2.htm": "2\n", "a/shared/api.js": "3\n" } });
mut("base-resources-wrong", [["   <resources>", '   <resources xml:base="nowhere/">']]);
mut("base-resources-http", [["   <resources>", '   <resources xml:base="http://example.com/course/">']]);
mut("base-resources-http-short", [["   <resources>", '   <resources xml:base="http:/">']]);
mut("base-resources-case", [["   <resources>", '   <resources xml:base="CONTENT/">']], { files: { "content/sco1.htm": "1\n", "content/sco2.htm": "2\n", "content/shared/api.js": "3\n" } });
mut("base-manifest-level", [['<manifest identifier="MANIFEST1" ', '<manifest xml:base="content/" identifier="MANIFEST1" ']], { files: { "content/sco1.htm": "1\n" } });
mut("base-resources-absolute", [["   <resources>", '   <resources xml:base="/">']]);
both("files-missing-all", [], { dropFiles: ["sco1.htm", "sco2.htm", "shared/api.js"] });
mut("files-in-subfolder-manifest", [], { manifest: "course/imsmanifest.xml", files: { "course/sco1.htm": "1\n", "course/sco2.htm": "2\n", "course/shared/api.js": "3\n", "course/imsmanifest.xml": BASE_MANIFEST } });
add("manifest-missing", null, { manifest: "imsmanifest.xml" });
add("manifest-is-directory", null, { manifest: "shared" });
add("manifest-other-name", null, { manifest: "course.xml", files: { "course.xml": BASE_MANIFEST } });

// ---------------------------------------------------------------- ADL rules: maxtimeallowed (checkTimespan)
for (const v of [
  "00:30:00", "0000:30:00", "9999:59:59.99", "00:30:00.5", "00:30:00.55", "00:30:0.5", "0:30:00", "00000:30:00",
  "00:3:00", "00:30:00.555", "+1:30:00", "-1:30:00", "00:-1:00", "00:99:00", "99:00:00", "00:30:1d", "00:30:1f",
  "00:30:.5", "00:30:5.", "00:30:-1", "00:30:+1", "aa:30:00", "00:bb:00", "00:30:cc", "00::30:00", ":00:30:00",
  "00:30:00:", "00:30", "00:30:00:00", "", " 00:30:00", "00:30:00 ", "00:30:0x", "00:30:1e", "00:30:00.x", "00:30:00.1.2",
  "00:30:00.123", "00:30:NaN", "\u0661\u0662:30:00", "PT30M",
  // the seconds token is all dots: StringTokenizer(".") has no token and checkTimespan does not catch that
  "00:30:.", "00:30:..",
]) adlcp(`max-${v === "" ? "empty" : safeId(v)}`, { max: v });

// ---------------------------------------------------------------- the resource package type
mut("res-type-no-orgs@res", [[ORG_BLOCK, "   <organizations/>\n"]], { pifType: "resource" });
mut("res-type-org-with-default@res", [[ORG_BLOCK, '   <organizations default="X"/>\n']], { pifType: "resource" });
mut("res-type-adlcp-on-item@res", [[ITEM1_MASTERY, ADLCP_ALL({ pre: "x", max: "00:30:00", tla: "exit,message", dfl: "d", ms: "1" })]], { pifType: "resource" });

// ---------------------------------------------------------------- the serialize-and-reparse step
// The ADL layer reads a DOM that was pruned, written out by Xerces' XMLSerializer and parsed again, so
// what it echoes (titles, attribute values) shows how whitespace, character references, CDATA,
// entity references and comments survive that round trip. Two kinds never reach the ADL layer:
//   - xml:space: ims_xml.xsd declares only xml:lang, xml:base and xml:link, and the CP types take
//     other-namespace attributes strictly, so the original reports "Attribute "ANY---xml:space" must be
//     declared"; so xml:space="preserve" cannot sit on a CP element of a manifest that passes validation
//   - rt-title-cdata-gt: the serializer merges the two CDATA sections into <![CDATA[a]]>b]]>, which the
//     second parse rejects ("]]>" in content); the original reports that under validity

const TITLE2 = "<title>Lesson Two</title>";
const title2 = (id: string, inner: string, o: Opts = {}) => mut(id, [[TITLE2, `<title>${inner}</title>`]], o);
title2("rt-title-wrapped", "Lesson\n               Two");
title2("rt-title-tab", "Lesson\tTwo");
title2("rt-title-charref-lf", "Lesson&#10;Two");
title2("rt-title-charref-cr", "Lesson&#13;Two");
title2("rt-title-charref-crlf", "Lesson&#13;&#10;Two");
title2("rt-title-charref-tab", "Lesson&#9;Two");
title2("rt-title-crlf-literal", "Lesson\r\nTwo");
title2("rt-title-comment-spaces", "Lesson <!-- a comment --> Two");
title2("rt-title-comment-only-spaces", "  <!-- c -->  ");
title2("rt-title-pi", "Lesson<?pi data?>Two");
title2("rt-title-cdata-adjacent", "<![CDATA[Lesson]]><![CDATA[ Two]]>");
title2("rt-title-text-then-cdata", "Lesson <![CDATA[Two]]>");
title2("rt-title-cdata-spaces", "<![CDATA[  Lesson\n Two  ]]>");
title2("rt-title-cdata-gt", "<![CDATA[a]]]]><![CDATA[>b]]>");
title2("rt-title-nbsp-ends", "&#160;Lesson Two&#160;");
title2("rt-title-predefined", "Lesson &amp; &lt;Two&gt; &quot;&apos;");
title2("rt-title-foreign-inside", '<ext:x xmlns:ext="urn:example:ext">junk</ext:x>Lesson <ext:y xmlns:ext="urn:example:ext"/>Two');
title2("rt-title-non-ascii", "Leçon ÷ Two €");
mut("rt-entity-title", [
  ['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [\n<!ENTITY t " Lesson\n   Two ">\n]>\n'],
  [TITLE2, "<title>&t;</title>"],
]);
mut("rt-entity-title-mixed", [
  ['<?xml version = "1.0"?>\n', '<?xml version = "1.0"?>\n<!DOCTYPE manifest [\n<!ENTITY t "Two">\n]>\n'],
  [TITLE2, "<title>Lesson &t;</title>"],
]);
mut("rt-parameters-charref-lf", [['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES2" parameters="?a=1&#10;b=2"']]);
mut("rt-parameters-literal-newline", [['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES2" parameters="?a=1\n   b=2"']]);
mut("rt-parameters-charref-tab-cr", [['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES2" parameters="&#9;a&#13;b&#9;"']]);
mut("rt-preserve-on-organization", [['<organization identifier="ORG1">', '<organization identifier="ORG1" xml:space="preserve">'], [TITLE2, "<title>Lesson\n   Two</title>"]]);
mut("rt-preserve-on-manifest", [['<manifest identifier="MANIFEST1"', '<manifest xml:space="preserve" identifier="MANIFEST1"'], [TITLE2, "<title>Lesson&#13;&#10;\tTwo</title>"]]);
mut("rt-preserve-default-inside", [
  ['<manifest identifier="MANIFEST1"', '<manifest xml:space="preserve" identifier="MANIFEST1"'],
  ['<organization identifier="ORG1">', '<organization identifier="ORG1" xml:space="default">'],
  [TITLE2, "<title>Lesson\n   Two</title>"],
]);

// ---------------------------------------------------------------- seeds (ADL's sample courses)
async function seeds(): Promise<void> {
  for (const name of ["LMSTestCourse01", "LMSTestCourse02"]) {
    const zip = await readZip(new Uint8Array(readFileSync(join(here, "cp", "seeds", `${name}.zip`))).buffer as ArrayBuffer);
    const b64: Record<string, string> = {};
    for (const [p, bytes] of [...zip.files.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) b64[p] = Buffer.from(bytes).toString("base64");
    const manifest = Object.keys(b64).find((p) => p.toLowerCase().endsWith("imsmanifest.xml"));
    if (!manifest) throw new Error(`${name}: no imsmanifest.xml`);
    for (const pifType of ["aggregation", "resource"] as const) {
      cases.push({ id: `seed-${name}@${pifType === "aggregation" ? "agg" : "res"}`, manifest, testType: "manifest", pifType, files: {}, filesB64: b64 });
    }
    // one launch file removed: the href checks must notice
    const launch = Object.keys(b64).filter((p) => /\.html?$/i.test(p)).sort()[0];
    if (!launch) throw new Error(`${name}: no html file`);
    const fewer = { ...b64 };
    delete fewer[launch];
    cases.push({ id: `seed-${name}-missing-${launch.replace(/[^A-Za-z0-9.]/g, "_")}`, manifest, testType: "manifest", pifType: "aggregation", files: {}, filesB64: fewer });
  }
}

export async function buildCorpus(): Promise<CpCase[]> {
  if (!cases.some((c) => c.id.startsWith("seed-"))) await seeds();
  return cases;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === (await import("node:path")).resolve(process.argv[1])) {
  const [flag, out] = process.argv.slice(2);
  if (flag === "--golden" && out) {
    const { runOracle } = await import("./cp-oracle-run.ts");
    runOracle(await buildCorpus(), out);
  } else if (flag === "--corpus" && out) {
    const all = await buildCorpus();
    writeFileSync(out, JSON.stringify(all), "utf8");
    console.log(`cp-corpus: ${all.length} cases`);
  } else {
    console.error("usage: cp-corpus.ts --golden <golden-out.json> | --corpus <corpus-out.json>");
    process.exit(2);
  }
}
