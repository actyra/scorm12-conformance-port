/**
 * Deterministic corpus for the Meta-data test (MetaDataDriver.startValidateTest), run through the ORIGINAL
 * driver by oracle/md-oracle-run.ts and replayed against the TS port by the tests.
 *
 * Every case starts from one of three sources and changes exactly what its id says:
 *   - BASE: one <lom> written in the style of ADL's own sample meta-data, holding every element the SCO
 *     and content aggregation mandatory checks ask for and nothing optional for those types, so it is
 *     "MD-XML1 Conformant" for sco and contentaggregation (and "+ Optional" for asset, which counts
 *     lifecycle, classification, catalogentry and keyword as optional)
 *   - ASSET_BASE: BASE without lifecycle, classification, catalogentry and keyword, i.e. exactly what the
 *     asset mandatory checks ask for, so it is "MD-XML1 Conformant" for asset
 *   - the seeds: the meta-data documents inside ADL's sample courses LMSTestCourse01/02 (oracle/cp/seeds)
 * Mutations are text replacements that must match exactly once (or the generator stops), so a case can
 * never silently test the unchanged base.
 *
 * Case ids are <family>-<what>@<type>, type one of asset, sco, ca (contentaggregation), pkg (package).
 * A case is tagged asset as well as sco only where the asset path runs different code (GeneralRules,
 * LifecycleRules, ClassificationRules, LomRules, MetaDataDriver's verdict); content aggregation runs the
 * SCO mandatory checks and differs only in which optional checks run, so it appears where that matters.
 *
 * Several faults of one kind are put into one document when the rules check them independently: every
 * category container except <lom>, <taxonpath> and <taxon> ends in the schema's grp.any wildcard
 * (xsd:any ##any strict), which Xerces 1.4.4 lets any declared MD element match, so repeated and
 * out-of-order MD elements stay schema-valid and reach the rules. That is also how the rules' "More than
 * 1 ..." checks for 0..1 elements are reached. Faults that would mask each other (a repeated element is
 * not content-checked) are kept in separate cases.
 *
 * Families:
 *   base    baselines and every verdict line, for all four test types
 *   tok     every vocabulary token the rules list, spread over a few documents (one token per 0..1 element)
 *   lom     the top-level categories (LomRules): missing, counts at and over the limits, schema order
 *   ls      langstring checks (MetadataUtil.verifyLangstring): count, xml:lang, empty, CDATA, whitespace
 *   voc     vocabulary checks (MetadataUtil.verifyVocabulary, restricted and best practice), including the
 *           best-practice state one element leaves for the next inside one rules object
 *   gen lc con dt mmd tech req edu rights rel ann cls tax ce
 *           the per-category rules. Per category, where it applies: missing mandatory elements, counts
 *           over the limit (-over-count), every limit exactly met (-at-limits), text over the length
 *           limit (-over-length), empty text (-empty), text split by CDATA (-split, "Too many text
 *           strings"), and whitespace-only text (-entity-ws): pruneTree removes whitespace-only text
 *           nodes, but not ones inside an entity reference, so "&sp;" (an internal entity of three spaces)
 *           is the only way to reach the rules' "No text was found" branches
 *   drv     driver and parser paths: missing file, folder, empty name, short name, http URL, not
 *           well-formed, the two inputs that make Xerces loop forever (recorded as TIMEOUT), the
 *           50-message cap, schema errors, warning candidates, unreachable resources
 *   prune   MetaDataDOMParser.pruneTree: extension elements and attributes, comments, whitespace,
 *           processing instructions, entity references
 *   enc     bytes: the first parse reads the file through java.io.FileReader (Cp1252) whatever it declares
 *   seed    ADL's sample meta-data, whole
 *
 * Usage (npm run oracle:md writes oracle/md-golden.json; needs Windows and a Java 8 jjs, see md-oracle-run.ts):
 *   node --experimental-strip-types --no-warnings oracle/md-corpus.ts --golden <golden-out.json>
 *   node --experimental-strip-types --no-warnings oracle/md-corpus.ts --corpus <corpus-out.json>
 * Coverage of the golden output against the original's message texts: oracle/md-coverage.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readZip } from "../web/zip.ts";
import type { MdCase, MdTestType } from "./md-oracle-run.ts";

const here = dirname(fileURLToPath(import.meta.url));

const NS_MD = "http://www.imsglobal.org/xsd/imsmd_rootv1p2p1";
const NS_XSI = "http://www.w3.org/2001/XMLSchema-instance";
const EXT = "urn:example:ext";

// ---------------------------------------------------------------- building blocks of BASE
const sp = (n: number) => " ".repeat(n);
/** A vocabulary element (source + value), ADL layout, ending in a newline. */
function vocab(ind: number, name: string, src: string, val: string, o: { srcLs?: string; valLs?: string } = {}): string {
  const i = sp(ind);
  const srcLs = o.srcLs ?? `<langstring xml:lang="x-none">${src}</langstring>`;
  const valLs = o.valLs ?? `<langstring xml:lang="x-none">${val}</langstring>`;
  return `${i}<${name}>\n${i}   <source>\n${i}      ${srcLs}\n${i}   </source>\n${i}   <value>\n${i}      ${valLs}\n${i}   </value>\n${i}</${name}>\n`;
}
/** An element holding one langstring. */
function ls(ind: number, name: string, text: string, lang = "en-US"): string {
  return `${sp(ind)}<${name}>\n${sp(ind + 3)}<langstring xml:lang="${lang}">${text}</langstring>\n${sp(ind)}</${name}>\n`;
}
/** An element holding the given raw langstring markup. */
function lsRaw(ind: number, name: string, inner: string): string {
  return `${sp(ind)}<${name}>\n${sp(ind + 3)}${inner}\n${sp(ind)}</${name}>\n`;
}

const TITLE = ls(6, "title", "Base Title");
const CATALOG = "         <catalog>Base Catalog</catalog>\n";
const ENTRY = ls(9, "entry", "BASE-ENTRY-1", "x-none");
const CATENTRY_END = "      </catalogentry>\n";
const CATENTRY = `      <catalogentry>\n${CATALOG}${ENTRY}${CATENTRY_END}`;
const GEN_DESC = ls(6, "description", "General description");
const GEN_KW = ls(6, "keyword", "General keyword");
const VERSION = ls(6, "version", "1.0");
const STATUS = vocab(6, "status", "LOMv1.0", "Final");
const MDS = "      <metadatascheme>ADL SCORM 1.2</metadatascheme>\n";
const FORMAT = "      <format>text/html</format>\n";
const LOCATION = '      <location type="URI">sco01.htm</location>\n';
const COST = vocab(6, "cost", "LOMv1.0", "no");
const COPY = vocab(6, "copyrightandotherrestrictions", "LOMv1.0", "yes");
const PURPOSE = vocab(6, "purpose", "LOMv1.0", "Discipline");
const CLS_DESC = ls(6, "description", "Classification description");
const CLS_KW = ls(6, "keyword", "Classification keyword");

const GEN_END = "   </general>\n";
const LC_END = "   </lifecycle>\n";
const MMD_END = "   </metametadata>\n";
const TECH_END = "   </technical>\n";
const RIGHTS_START = "   <rights>\n";
const RIGHTS_END = "   </rights>\n";
const CLS_START = "   <classification>\n";
const CLS_END = "   </classification>\n";
const LOM_END = "</lom>\n";

const GENERAL = `   <general>\n${TITLE}${CATENTRY}${GEN_DESC}${GEN_KW}${GEN_END}`;
const LIFECYCLE = `   <lifecycle>\n${VERSION}${STATUS}${LC_END}`;
const METAMETADATA = `   <metametadata>\n${MDS}${MMD_END}`;
const TECHNICAL = `   <technical>\n${FORMAT}${LOCATION}${TECH_END}`;
const RIGHTS = `${RIGHTS_START}${COST}${COPY}${RIGHTS_END}`;
const CLASSIFICATION = `${CLS_START}${PURPOSE}${CLS_DESC}${CLS_KW}${CLS_END}`;
const XML_DECL = '<?xml version="1.0"?>\n';
const ROOT_OPEN = `<lom xmlns="${NS_MD}" xmlns:xsi="${NS_XSI}" xsi:schemaLocation="${NS_MD} imsmd_rootv1p2p1.xsd">\n`;

export const BASE = `${XML_DECL}${ROOT_OPEN}${GENERAL}${LIFECYCLE}${METAMETADATA}${TECHNICAL}${RIGHTS}${CLASSIFICATION}${LOM_END}`;

type Edit = [from: string, to: string];

/** Applies each edit in order; each `from` must occur exactly once in the text at the time it is applied. */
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

const rm = (block: string): Edit => [block, ""];
const before = (anchor: string, text: string): Edit => [anchor, text + anchor];
const after = (anchor: string, text: string): Edit => [anchor, anchor + text];

export const ASSET_BASE = edit(BASE, [rm(LIFECYCLE), rm(CLASSIFICATION), rm(CATENTRY), rm(GEN_KW)], "ASSET_BASE");
const ASSET_GENERAL = edit(GENERAL, [rm(CATENTRY), rm(GEN_KW)], "ASSET_GENERAL");

/** An internal subset declaring &sp; as three spaces (see the family notes). */
const SP_DTD: Edit = [XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ENTITY sp "   "> ]>\n`];

// ---------------------------------------------------------------- case registry
const TYPE: Record<string, MdTestType> = { asset: "asset", sco: "sco", ca: "contentaggregation", pkg: "package" };
type Tag = "asset" | "sco" | "ca" | "pkg";
const MD = "md.xml";

const cases: MdCase[] = [];
const ids = new Set<string>();

interface Opts {
  file?: string;
  fileArg?: string;
  files?: Record<string, string>;
  b64?: Record<string, string>;
}

function add(id: string, tag: Tag, text: string | null, o: Opts = {}): void {
  const full = `${id}@${tag}`;
  if (ids.has(full)) throw new Error(`duplicate case id ${full}`);
  if (!/^[A-Za-z0-9@_.-]+$/.test(full) || /[.]$/.test(full)) throw new Error(`case id ${full} is not a safe folder name`);
  ids.add(full);
  const files: Record<string, string> = { ...(o.files ?? {}) };
  if (text !== null) files[o.file ?? MD] = text;
  const k: MdCase = { id: full, testType: TYPE[tag]!, file: o.file ?? MD, files };
  if (o.fileArg !== undefined) k.fileArg = o.fileArg;
  if (o.b64) k.filesB64 = o.b64;
  cases.push(k);
}

/** BASE (or another source) with edits, for each listed type. */
function on(tags: Tag[], id: string, edits: Edit[], src = BASE): void {
  const text = edit(src, edits, id);
  for (const t of tags) add(id, t, text);
}
/** sco, on BASE. */
const S = (id: string, edits: Edit[]) => on(["sco"], id, edits);
/** asset and sco, both on BASE: for checks whose code differs between the asset and the sco paths. */
const AS = (id: string, edits: Edit[]) => on(["asset", "sco"], id, edits);
/** asset, on ASSET_BASE. */
const A = (id: string, edits: Edit[]) => on(["asset"], id, edits, ASSET_BASE);

function bytesCase(id: string, tag: Tag, bytes: Uint8Array): void {
  add(id, tag, null, { b64: { [MD]: Buffer.from(bytes).toString("base64") } });
}
const utf8 = (s: string) => new TextEncoder().encode(s);

// ---------------------------------------------------------------- markup helpers
const extEl = (ind: number, name = "note", inner = "extension") => `${sp(ind)}<ext:${name} xmlns:ext="${EXT}">${inner}</ext:${name}>\n`;
const EXTNS = `xmlns:ext="${EXT}"`;
const lang = (ind: number, v: string) => `${sp(ind)}<language>${v}</language>\n`;
const vcard = (v: string) => `<vcard>${v}</vcard>`;
const centity = (ind: number, v: string) => `${sp(ind)}<centity>\n${sp(ind + 3)}${vcard(v)}\n${sp(ind)}</centity>\n`;
const VC = "BEGIN:vCard END:vCard";
const datetime = (ind: number, v: string) => `${sp(ind)}<datetime>${v}</datetime>\n`;
const wrap = (ind: number, name: string, inner: string) => `${sp(ind)}<${name}>\n${inner}${sp(ind)}</${name}>\n`;
const L = (t: string, l?: string) => (l === undefined ? `<langstring>${t}</langstring>` : `<langstring xml:lang="${l}">${t}</langstring>`);
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");
const long = (n: number, c = "x") => c.repeat(n);
const LANGS = ["en", "fr", "de", "es", "it", "nl", "pt", "sv", "da", "fi", "no", "pl"];

/** A contribute (lifecycle role Author unless given, one centity, a date), parts replaceable. */
function contribute(ind: number, o: { role?: string; centities?: string; date?: string; extra?: string } = {}): string {
  const role = o.role ?? vocab(ind + 3, "role", "LOMv1.0", "Author");
  const cent = o.centities ?? centity(ind + 3, VC);
  const date = o.date ?? wrap(ind + 3, "date", datetime(ind + 6, "2001-04-13"));
  return `${sp(ind)}<contribute>\n${role}${cent}${date}${o.extra ?? ""}${sp(ind)}</contribute>\n`;
}
/** A metametadata contribute (role Creator unless given). */
const mmdContribute = (o: Parameters<typeof contribute>[1] = {}) => contribute(6, { role: vocab(9, "role", "LOMv1.0", "Creator"), ...o });
const dateWith = (v: string) => ({ date: wrap(9, "date", datetime(12, v)) });

const titleWith = (inner: string): Edit => [TITLE, lsRaw(6, "title", inner)];
const structure = (v: string, src = "LOMv1.0") => vocab(6, "structure", src, v);
const aggr = (v: string, src = "LOMv1.0") => vocab(6, "aggregationlevel", src, v);
const coverage = (t: string) => ls(6, "coverage", t);
const catalog = (v: string) => `         <catalog>${v}</catalog>\n`;
const ceWith = (o: { catalog?: string; entry?: string; extra?: string } = {}) =>
  `      <catalogentry>\n${o.catalog ?? CATALOG}${o.entry ?? ENTRY}${o.extra ?? ""}${CATENTRY_END}`;
const IDENT = "      <identifier>ID-1</identifier>\n";

const size = (v: string) => before(LOCATION, `      <size>${v}</size>\n`);
const location = (v: string) => `      <location type="URI">${v}</location>\n`;
const format = (v: string) => `      <format>${v}</format>\n`;
const IREM = ls(6, "installationremarks", "Unzip it");
const OPR = ls(6, "otherplatformrequirements", "A mouse");
const duration = (inner: string) => wrap(6, "duration", inner);
const req = (inner: string) => `      <requirement>\n${inner}      </requirement>\n`;
const rtype = (v: string, src = "LOMv1.0") => vocab(9, "type", src, v);
const rname = (v: string, src = "LOMv1.0") => vocab(9, "name", src, v);
const MINV = (v: string) => `         <minimumversion>${v}</minimumversion>\n`;
const MAXV = (v: string) => `         <maximumversion>${v}</maximumversion>\n`;

const edu = (inner: string) => before(RIGHTS_START, `   <educational>\n${inner}   </educational>\n`);
const ev = (name: string, v: string, src = "LOMv1.0") => vocab(6, name, src, v);
const TLT = (inner: string) => wrap(6, "typicallearningtime", inner);
const relation = (inner: string) => `   <relation>\n${inner}   </relation>\n`;
const kind = (v: string, src = "LOMv1.0") => vocab(6, "kind", src, v);
const resource = (inner: string) => wrap(6, "resource", inner);
const RCE = (cat: string) => `         <catalogentry>\n            <catalog>${cat}</catalog>\n${ls(12, "entry", "R-ENTRY", "x-none")}         </catalogentry>\n`;
const annotation = (inner: string) => `   <annotation>\n${inner}   </annotation>\n`;
const person = (v: string) => `      <person>\n         ${vcard(v)}\n      </person>\n`;
const taxonpath = (inner: string) => `      <taxonpath>\n${inner}      </taxonpath>\n`;
const TSRC = (t: string) => lsRaw(9, "source", L(t, "en"));
function taxon(ind: number, o: { id?: string; entry?: string; child?: string } = {}): string {
  const i = sp(ind);
  const id = o.id === undefined ? `${i}   <id>T1</id>\n` : o.id;
  const entry = o.entry === undefined ? ls(ind + 3, "entry", "Topic", "en") : o.entry;
  return `${i}<taxon>\n${id}${entry}${o.child ?? ""}${i}</taxon>\n`;
}
/** `depth` taxons nested in each other, the outermost at indent `ind`. */
function nested(depth: number, ind = 9): string {
  let t = "";
  for (let d = depth - 1; d >= 0; d--) t = taxon(ind + 3 * d, { child: t });
  return t;
}

// ================================================================ base: baselines and verdicts
for (const t of ["asset", "sco", "ca", "pkg"] as Tag[]) add("base", t, BASE);
for (const t of ["asset", "sco", "pkg"] as Tag[]) add("base-asset-minimal", t, ASSET_BASE);
// MD-XML1 Conformant: base@sco, base@ca, base-asset-minimal@asset; + Optional:
on(["asset", "sco", "ca"], "base-optional-language", [before(GEN_DESC, lang(6, "en-US"))]);
// + Extensions (optional not used)
on(["sco", "ca", "pkg"], "base-extension", [before(GEN_END, extEl(6))]);
on(["asset"], "base-extension", [before(GEN_END, extEl(6))], ASSET_BASE);
// + Optional + Extensions
on(["asset", "sco", "ca", "pkg"], "base-optional-extension", [before(GEN_DESC, lang(6, "en-US")), before(GEN_END, extEl(6))]);
// optional element used wrongly: Non-Conformant although every mandatory check passes
AS("base-optional-wrong", [before(GEN_DESC, lang(6, ""))]);
S("base-optional-wrong-extension", [before(GEN_DESC, lang(6, "")), before(GEN_END, extEl(6))]);
// a mandatory element missing
on(["asset", "sco", "pkg"], "base-mandatory-wrong", [rm(TITLE)]);
// lifecycle is optional for asset
A("base-asset-plus-lifecycle", [before("   <metametadata>\n", LIFECYCLE)]);

// ================================================================ tok: every vocabulary token
// Row k of the table uses token k (wrapping) of each vocabulary; where an element may repeat, a row
// holds `per` tokens so eight rows reach every token. All rows are valid "+ Optional" documents.
const TOK = {
  status: ["Final", "Draft", "Revised", "Unavailable"],
  structure: ["Collection", "Mixed", "Linear", "Hierarchical", "Networked", "Branched", "Parceled", "Atomic"],
  aggregationlevel: ["1", "2", "3", "4"],
  lcRole: ["Author", "Publisher", "Unknown", "Initiator", "Terminator", "Validator", "Editor", "Graphical Designer", "Technical Implementer", "Content Provider", "Technical Validator", "Educational Validator", "Script Writer", "Instructional Designer"],
  mmdRole: ["Creator", "Validator"],
  requirement: [["Operating System", "PC-DOS"], ["Operating System", "MS-Windows"], ["Operating System", "MacOS"], ["Operating System", "Unix"], ["Operating System", "Multi-OS"], ["Operating System", "Other"], ["Operating System", "None"], ["Browser", "Any"], ["Browser", "Netscape Communicator"], ["Browser", "Microsoft Internet Explorer"], ["Browser", "Opera"]] as [string, string][],
  interactivitytype: ["Active", "Expositive", "Mixed", "Undefined"],
  learningresourcetype: ["Exercise", "Simulation", "Questionnaire", "Diagram", "Figure", "Graph", "Index", "Slide", "Table", "Narrative Text", "Exam", "Experiment", "Problem Statement", "Self Assesment"],
  interactivitylevel: ["very low", "low", "medium", "high", "very high"],
  semanticdensity: ["very low", "low", "medium", "high", "very high"],
  intendedenduserrole: ["Teacher", "Author", "Learner", "Manager"],
  context: ["Primary Education", "Secondary Education", "Higher Education", "University First Cycle", "University Second Cycle", "University Postgrade", "Technical School First Cycle", "Technical School Second Cycle", "Professional Formation", "Continuous Formation", "Vocational Training"],
  difficulty: ["very easy", "easy", "medium", "difficult", "very difficult"],
  yesno: ["yes", "no"],
  kind: ["IsPartOf", "HasPart", "IsVersionOf", "HasVersion", "IsFormatOf", "HasFormat", "References", "IsReferencedBy", "IsBasedOn", "IsBasisFor", "Requires", "IsRequiredBy"],
  purpose: ["Discipline", "Idea", "Prerequisite", "Educational Objective", "Accessibility Restrictions", "Educational Level", "Skill Level", "Security Level"],
};
const ROWS = 8;
function pick<T>(list: T[], row: number, per = 1): T[] {
  return Array.from({ length: per }, (_, j) => list[(row * per + j) % list.length]!);
}
for (let k = 0; k < ROWS; k++) {
  const one = (list: string[]) => pick(list, k)[0]!;
  const eduInner =
    ev("interactivitytype", one(TOK.interactivitytype)) +
    pick(TOK.learningresourcetype, k, 2).map((v) => ev("learningresourcetype", v)).join("") +
    ev("interactivitylevel", one(TOK.interactivitylevel)) +
    ev("semanticdensity", one(TOK.semanticdensity)) +
    ev("intendedenduserrole", one(TOK.intendedenduserrole)) +
    pick(TOK.context, k, 2).map((v) => ev("context", v)).join("") +
    ev("difficulty", one(TOK.difficulty));
  S(`tok-vocabulary-row-${k}`, [
    [STATUS, vocab(6, "status", "LOMv1.0", one(TOK.status))],
    before(GEN_END, structure(one(TOK.structure)) + aggr(one(TOK.aggregationlevel))),
    before(LC_END, pick(TOK.lcRole, k, 2).map((r) => contribute(6, { role: vocab(9, "role", "LOMv1.0", r) })).join("")),
    before(MDS, mmdContribute({ role: vocab(9, "role", "LOMv1.0", one(TOK.mmdRole)) })),
    before(TECH_END, pick(TOK.requirement, k, 2).map(([t, n]) => req(rtype(t) + rname(n))).join("")),
    edu(eduInner),
    [COST, vocab(6, "cost", "LOMv1.0", one(TOK.yesno))],
    [COPY, vocab(6, "copyrightandotherrestrictions", "LOMv1.0", pick(TOK.yesno, k + 1)[0]!)],
    before(CLS_START, pick(TOK.kind, k, 2).map((v) => relation(kind(v))).join("")),
    [PURPOSE, vocab(6, "purpose", "LOMv1.0", one(TOK.purpose))],
  ]);
}

// ================================================================ lom: LomRules
on(["asset", "sco", "pkg"], "lom-empty", [[BASE.slice(BASE.indexOf(ROOT_OPEN)), ROOT_OPEN.replace(">\n", "/>\n")]]);
for (const [name, block] of [["general", GENERAL], ["lifecycle", LIFECYCLE], ["metametadata", METAMETADATA], ["technical", TECHNICAL], ["rights", RIGHTS], ["classification", CLASSIFICATION]] as const) {
  S(`lom-no-${name}`, [rm(block)]);
}
for (const [name, block] of [["general", ASSET_GENERAL], ["metametadata", METAMETADATA], ["technical", TECHNICAL], ["rights", RIGHTS]] as const) {
  A(`lom-no-${name}`, [rm(block)]);
}
const relKind = relation(kind("IsPartOf"));
const annDesc = annotation(ls(6, "description", "note"));
AS("lom-over-count", [before(CLS_START, relKind.repeat(101) + annDesc.repeat(31)), [CLASSIFICATION, CLASSIFICATION.repeat(41)]]);
AS("lom-at-limits", [before(CLS_START, relKind.repeat(100) + annDesc.repeat(30)), [CLASSIFICATION, CLASSIFICATION.repeat(40)]]);
S("lom-two-generals", [[GENERAL, GENERAL + GENERAL]]);
S("lom-wrong-order", [[GENERAL + LIFECYCLE, LIFECYCLE + GENERAL]]);
S("lom-root-general", [[BASE.slice(BASE.indexOf(ROOT_OPEN)), GENERAL.replace("   <general>", `<general xmlns="${NS_MD}">`).replace(/\n {3}/g, "\n")]]);
S("lom-unknown-md-element", [before(CLS_START, "   <bogus/>\n")]);
S("lom-text-in-lom", [before(CLS_START, "   stray text\n")]);

// ================================================================ ls: MetadataUtil.verifyLangstring (subject: general/title)
S("ls-title-11-langstrings", [titleWith(many(11, (i) => L(`Title ${i}`, LANGS[i])))]);
S("ls-title-11-langstrings-one-duplicate-lang", [titleWith(many(11, (i) => L(`T${i}`, i === 10 ? "en" : LANGS[i])))]);
S("ls-title-two-same-lang", [titleWith(L("One", "en") + L("Two", "en"))]);
S("ls-title-two-one-lang", [titleWith(L("One", "en") + L("Two"))]);
S("ls-title-two-no-lang", [titleWith(L("One") + L("Two"))]);
S("ls-title-two-lang-differ-by-case", [titleWith(L("One", "en") + L("Two", "EN"))]);
S("ls-title-two-same-text", [titleWith(L("Same", "en") + L("Same", "fr"))]);
S("ls-title-no-lang", [titleWith(L("Base Title"))]);
S("ls-title-bad-lang", [titleWith(L("Base Title", "not a language"))]);
S("ls-title-two-split-and-empty", [titleWith(L("a<![CDATA[b]]>", "en") + L("", "fr"))]);
S("ls-title-whitespace", [titleWith(L("   ", "en"))]);
S("ls-title-cdata-whitespace", [titleWith(L("<![CDATA[   ]]>", "en"))]);
S("ls-title-cdata-only", [titleWith(L("<![CDATA[Base Title]]>", "en"))]);
S("ls-title-padded", [titleWith(L("   Base Title   ", "en"))]);

// ================================================================ voc: MetadataUtil.verifyVocabulary
// restricted vocabulary (subject: lifecycle/status)
const status = (src: string, val: string, o: { srcLs?: string; valLs?: string } = {}): Edit => [STATUS, vocab(6, "status", src, val, o)];
const X = (t: string) => `<langstring xml:lang="x-none">${t}</langstring>`;
S("voc-status-value-invalid", [status("LOMv1.0", "Finished")]);
S("voc-status-value-case", [status("LOMv1.0", "final")]);
S("voc-status-value-padded", [status("LOMv1.0", "  Final  ")]);
S("voc-status-value-markup-chars", [status("LOMv1.0", "a &amp; &lt;b&gt; [c] 'd' \"e\" \\f")]);
S("voc-status-source-other", [status("LOMv2.0", "Final")]);
S("voc-status-source-other-value-invalid", [status("Mine", "Finished")]);
S("voc-status-source-empty", [status("", "Final")]);
S("voc-status-value-empty", [status("LOMv1.0", "")]);
S("voc-status-source-no-lang", [status("", "", { srcLs: "<langstring>LOMv1.0</langstring>", valLs: X("Final") })]);
S("voc-status-value-no-lang", [status("", "", { srcLs: X("LOMv1.0"), valLs: "<langstring>Final</langstring>" })]);
S("voc-status-source-lang-en", [status("", "", { srcLs: '<langstring xml:lang="en">LOMv1.0</langstring>', valLs: X("Final") })]);
S("voc-status-value-lang-en", [status("", "", { srcLs: X("LOMv1.0"), valLs: '<langstring xml:lang="en">Final</langstring>' })]);
S("voc-status-source-split", [status("", "", { srcLs: X("LOM<![CDATA[v1.0]]>"), valLs: X("Final") })]);
S("voc-status-value-split", [status("", "", { srcLs: X("LOMv1.0"), valLs: X("Fi<![CDATA[nal]]>") })]);
S("voc-status-source-entity-ws", [SP_DTD, status("&sp;", "Final")]);
S("voc-status-value-entity-ws", [SP_DTD, status("LOMv1.0", "&sp;")]);
// best-practice vocabulary (subject: classification/purpose)
const purpose = (src: string, val: string, o: { srcLs?: string; valLs?: string } = {}): Edit => [PURPOSE, vocab(6, "purpose", src, val, o)];
S("voc-purpose-value-invalid", [purpose("LOMv1.0", "Disciplines")]);
S("voc-purpose-source-other", [purpose("MyVocabulary", "Anything")]);
S("voc-purpose-source-other-1000", [purpose(long(1000, "s"), "Anything")]);
S("voc-purpose-source-other-1001", [purpose(long(1001, "s"), "Anything")]);
S("voc-purpose-source-other-value-1001", [purpose("MyVocabulary", long(1001, "v"))]);
S("voc-purpose-source-other-value-empty", [purpose("MyVocabulary", "")]);
S("voc-purpose-source-other-value-split", [purpose("", "", { srcLs: X("MyVocabulary"), valLs: X("a<![CDATA[b]]>") })]);
S("voc-purpose-source-empty", [purpose("", "Discipline")]);
S("voc-purpose-value-empty", [purpose("LOMv1.0", "")]);
S("voc-purpose-source-split", [purpose("", "", { srcLs: X("LOM<![CDATA[v1.0]]>"), valLs: X("Discipline") })]);
S("voc-purpose-value-split", [purpose("", "", { srcLs: X("LOMv1.0"), valLs: X("Disci<![CDATA[pline]]>") })]);
S("voc-purpose-source-no-lang", [purpose("", "", { srcLs: "<langstring>LOMv1.0</langstring>", valLs: X("Discipline") })]);
S("voc-purpose-value-lang-en", [purpose("", "", { srcLs: X("LOMv1.0"), valLs: '<langstring xml:lang="en">Discipline</langstring>' })]);
S("voc-purpose-source-entity-ws", [SP_DTD, purpose("&sp;", "Discipline")]);
// a value is length-checked only when the source is not LOMv1.0
S("voc-purpose-source-other-value-entity-ws", [SP_DTD, purpose("MyVocabulary", "&sp;")]);
// the best-practice flags (notBest, validTypeValue) live on the rules object, so one element's result
// changes how the next one in the same category is checked (subject: educational)
const lrt = (src: string, val: string) => vocab(6, "learningresourcetype", src, val);
const ctx = (src: string, val: string) => vocab(6, "context", src, val);
S("voc-state-other-then-lom-valid", [edu(lrt("Mine", "Whatever") + ctx("LOMv1.0", "Higher Education"))]);
S("voc-state-other-then-lom-invalid", [edu(lrt("Mine", "Whatever") + ctx("LOMv1.0", "College"))]);
S("voc-state-lom-invalid-then-other", [edu(lrt("LOMv1.0", "Lecture") + ctx("Mine", "College"))]);
S("voc-state-lom-valid-then-lom-invalid", [edu(lrt("LOMv1.0", "Exercise") + lrt("LOMv1.0", "Lecture"))]);

// ================================================================ gen: GeneralRules
A("gen-no-title", [rm(TITLE)]);
S("gen-no-title", [rm(TITLE)]);
A("gen-no-description", [rm(GEN_DESC)]);
S("gen-no-description", [rm(GEN_DESC)]);
S("gen-title-only", [rm(CATENTRY), rm(GEN_DESC), rm(GEN_KW)]);
A("gen-identifier", [before(TITLE, IDENT)]);
S("gen-identifier", [before(TITLE, IDENT)]);
AS("gen-over-count", [before(GEN_END,
  TITLE + CATENTRY.repeat(10) + lang(6, "en").repeat(11) + GEN_DESC.repeat(10) + GEN_KW.repeat(10) +
  coverage("Worldwide").repeat(11) + structure("Atomic") + structure("Linear") + aggr("1") + aggr("2"))]);
AS("gen-at-limits", [
  titleWith(many(10, (i) => L(long(1000, String.fromCharCode(97 + i)), LANGS[i]))),
  [CATALOG, catalog(long(1000, "c"))],
  [ENTRY, ls(9, "entry", long(1000, "e"), "x-none")],
  before(GEN_END,
    CATENTRY.repeat(9) + lang(6, long(100, "l")) + lang(6, "en").repeat(9) +
    GEN_DESC.repeat(8) + ls(6, "description", long(2000, "d")) + GEN_KW.repeat(8) + ls(6, "keyword", long(1000, "k")) +
    coverage(long(1000, "v")) + coverage("Worldwide").repeat(9)),
]);
AS("gen-over-length", [
  titleWith(L(long(1001), "en")),
  [GEN_DESC, ls(6, "description", long(2001))],
  [GEN_KW, ls(6, "keyword", long(1001))],
  [CATALOG, catalog(long(1001, "c"))],
  [ENTRY, ls(9, "entry", long(1001, "e"), "x-none")],
  before(GEN_END, lang(6, long(101, "l")) + coverage(long(1001))),
]);
AS("gen-empty", [
  titleWith(L("", "en")),
  [GEN_DESC, lsRaw(6, "description", L("", "en"))],
  [GEN_KW, lsRaw(6, "keyword", L("", "en"))],
  [CATALOG, catalog("")],
  [ENTRY, lsRaw(9, "entry", L("", "x-none"))],
  before(GEN_END, lang(6, "") + lsRaw(6, "coverage", L("", "en"))),
]);
AS("gen-split", [
  titleWith(L("Base<![CDATA[ Title]]>", "en")),
  [GEN_DESC, lsRaw(6, "description", L("a<![CDATA[b]]>", "en"))],
  [GEN_KW, lsRaw(6, "keyword", L("a<![CDATA[b]]>", "en"))],
  [CATALOG, catalog("Base<![CDATA[ Catalog]]>")],
  before(GEN_END, lang(6, "en<![CDATA[-US]]>") + lsRaw(6, "coverage", L("a<![CDATA[b]]>", "en"))),
]);
S("gen-entity-ws", [
  SP_DTD,
  titleWith(L("&sp;", "en")),
  [CATALOG, catalog("&sp;")],
  [ENTRY, lsRaw(9, "entry", L("&sp;", "x-none"))],
  [GEN_DESC, lsRaw(6, "description", L("&sp;", "en"))],
  before(GEN_END, lang(6, "&sp;")),
]);
AS("gen-vocab-invalid", [before(GEN_END, structure("Tree") + aggr("5"))]);
AS("gen-vocab-source-other", [before(GEN_END, structure("Tree", "Mine") + aggr("7", "Mine"))]);
AS("gen-optional-all", [before(GEN_DESC, lang(6, "en-US")), before(GEN_END, coverage("Worldwide") + structure("Atomic") + aggr("1"))]);

// ================================================================ ce: CatalogentryRules (subject: general/catalogentry)
S("ce-over-count", [before(GEN_DESC, ceWith({ extra: catalog("Second Catalog") }) + ceWith({ extra: ls(9, "entry", "BASE-ENTRY-2", "x-none") }))]);
S("ce-no-catalog", [rm(CATALOG)]);

// ================================================================ lc: LifecycleRules
S("lc-no-version", [rm(VERSION)]);
S("lc-no-status", [rm(STATUS)]);
S("lc-empty", [[LIFECYCLE, "   <lifecycle/>\n"]]);
AS("lc-over-count", [before(LC_END, VERSION + STATUS + contribute(6).repeat(31))]);
AS("lc-at-limits", [
  [VERSION, ls(6, "version", long(50, "9"))],
  before(LC_END,
    contribute(6, { centities: centity(9, long(1000, "v")) + centity(9, VC).repeat(39), ...dateWith("2003-01-15" + long(190, "x")) }) +
    contribute(6).repeat(29)),
]);
S("lc-over-length", [
  [VERSION, ls(6, "version", long(51, "9"))],
  before(LC_END, contribute(6, { centities: centity(9, long(1001, "v")), ...dateWith("2003-01-15" + long(191, "x")) })),
]);
S("lc-empty-values", [
  [VERSION, lsRaw(6, "version", L("", "en"))],
  before(LC_END, contribute(6, { centities: centity(9, ""), date: wrap(9, "date", datetime(12, "") + lsRaw(12, "description", L("", "en"))) })),
]);
S("lc-split", [
  [VERSION, lsRaw(6, "version", L("1<![CDATA[.0]]>", "en"))],
  before(LC_END, contribute(6, { centities: centity(9, "BEGIN<![CDATA[:vCard]]>"), ...dateWith("2003-01<![CDATA[-15]]>") })),
]);
S("lc-entity-ws", [
  SP_DTD,
  [VERSION, lsRaw(6, "version", L("&sp;", "en"))],
  before(LC_END, contribute(6, { centities: centity(9, "&sp;"), ...dateWith("&sp;") })),
]);

// ================================================================ con: ContributeRules (lifecycle and metametadata)
const role = (v: string, src = "LOMv1.0") => vocab(9, "role", src, v);
S("con-lc-structure", [before(LC_END,
  contribute(6, { extra: role("Editor") }) +
  contribute(6, { centities: centity(9, VC).repeat(41) }) +
  contribute(6, { extra: wrap(9, "date", datetime(12, "2002-01-01")) }) +
  contribute(6, { date: "" }) +
  contribute(6, { centities: "" }) +
  contribute(6, { date: wrap(9, "date", ls(12, "description", "When")) }) +
  contribute(6, { date: "         <date/>\n" }) +
  contribute(6, { date: wrap(9, "date", datetime(12, "2001-04-13") + ls(12, "description", "When")) }))]);
S("con-lc-role-invalid", [before(LC_END, contribute(6, { role: role("Creator") }))]);
S("con-lc-role-source-other", [before(LC_END, contribute(6, { role: role("Creator", "Mine") }))]);
S("con-lc-two-vcards-in-centity", [before(LC_END, contribute(6, { centities: `         <centity>\n            ${vcard("A")}${vcard("B")}\n         </centity>\n` }))]);
S("con-mmd-structure", [before(MMD_END,
  mmdContribute({ extra: role("Validator") }) +
  mmdContribute({ centities: centity(9, VC).repeat(11) }) +
  mmdContribute({ extra: wrap(9, "date", datetime(12, "2002-01-01")) }) +
  mmdContribute({ date: wrap(9, "date", ls(12, "description", "When")) }) +
  mmdContribute(dateWith("someday")))]);
S("con-mmd-role-invalid", [before(MDS, mmdContribute({ role: role("Author") }))]);
S("con-mmd-role-source-other", [before(MDS, mmdContribute({ role: role("Author", "Mine") }))]);

// ================================================================ dt: DatetypeRules (one lifecycle contribute per value)
// grouped as a run with one value per case sorted them: values the date/time check accepts, and values it warns about
const dtDoc = (id: string, values: string[]) => S(`dt-${id}`, [before(LC_END, values.map((v) => contribute(6, dateWith(v))).join(""))]);
dtDoc("forms-accepted", ["2003-01-15", "12:30:00", "1:00:00", "2003-13-45", "25:61:61", "12:30:00 PM", "  2003-01-15  "]);
dtDoc("forms-rejected", ["2003-1-15", "2003-01-15T10:00:00", "15/01/2003", "abcd-ef-gh", "03-01-15", "PT1H30M", "yesterday", "2003-01-15-01", "2003-01-15 &amp; &lt;x&gt; [y]"]);
// SimpleDateFormat leniency probes, in this order; &#160; is a no-break space (Java's trim() keeps it),
// written as a character reference because the first parse reads the file as Cp1252
dtDoc("leniency-probes", ["2003-05-01", "2003-5-01x", "2003-05-01x", "abcd-ef-gh", "12:30:00", "12:30:00Z", "2003-05-01T10:00:00", "-123-45-67", "+003-05-01", " 2003-05-01", "&#160;"]);

// ================================================================ mmd: MetametadataRules
on(["asset", "sco"], "mmd-no-metadatascheme", [[METAMETADATA, "   <metametadata/>\n"]]);
// the reserved-identifier check runs twice, in the mandatory pass and in the optional one; the optional
// pass runs only when the document uses an optional element, hence the language
AS("mmd-identifier", [before(MDS, "      <identifier>MD-1</identifier>\n"), after(MDS, lang(6, "en"))]);
S("mmd-over-count", [before(MMD_END, CATENTRY.repeat(11) + mmdContribute().repeat(11) + MDS.repeat(10) + lang(6, "en") + lang(6, "fr"))]);
S("mmd-at-limits", [
  [MDS, `      <metadatascheme>${long(30, "m")}</metadatascheme>\n`],
  before(MMD_END, CATENTRY.repeat(10) + mmdContribute({ centities: centity(9, VC).repeat(10) }) + mmdContribute().repeat(9) + MDS.repeat(9) + lang(6, long(100, "l"))),
]);
S("mmd-over-length", [
  [MDS, `      <metadatascheme>${long(31, "m")}</metadatascheme>\n`],
  before(MMD_END, mmdContribute({ centities: centity(9, long(1001, "v")) }) + lang(6, long(101, "l"))),
]);
S("mmd-empty", [
  [MDS, MDS + "      <metadatascheme></metadatascheme>\n"],
  before(MMD_END, mmdContribute({ centities: centity(9, "") }) + lang(6, "")),
]);
S("mmd-split", [[MDS, "      <metadatascheme>ADL<![CDATA[ SCORM 1.2]]></metadatascheme>\n"], before(MMD_END, lang(6, "en<![CDATA[-US]]>"))]);
S("mmd-entity-ws", [SP_DTD, [MDS, "      <metadatascheme>&sp;</metadatascheme>\n"], before(MMD_END, lang(6, "&sp;"))]);
S("mmd-catalogentry-two-catalogs", [before(MDS, ceWith({ extra: catalog("Second Catalog") }))]);
S("mmd-optional-all", [before(MDS, CATENTRY + mmdContribute()), after(MDS, lang(6, "en"))]);

// ================================================================ tech: TechnicalRules
on(["asset", "sco"], "tech-no-format", [rm(FORMAT)]);
on(["asset", "sco"], "tech-no-location", [rm(LOCATION)]);
S("tech-empty", [[TECHNICAL, "   <technical/>\n"]]);
const reqOk = req(rtype("Browser") + rname("Any"));
S("tech-over-count", [before(TECH_END,
  FORMAT.repeat(40) + LOCATION.repeat(10) + "      <size>1</size>\n      <size>2</size>\n" +
  IREM + IREM + OPR + OPR + duration(datetime(9, "00:30:00")).repeat(2) + reqOk.repeat(41))]);
S("tech-at-limits", [
  size("0".repeat(29) + "5"),
  [FORMAT, format(long(500, "f"))],
  [LOCATION, location(long(1000, "l"))],
  before(TECH_END, FORMAT.repeat(39) + LOCATION.repeat(9) + req(rtype("Browser") + rname("Any") + MINV(long(30, "1")) + MAXV(long(30, "2"))) + reqOk.repeat(39)),
]);
S("tech-over-length", [
  size("0".repeat(30) + "5"),
  [FORMAT, format(long(501, "f"))],
  [LOCATION, location(long(1001, "l"))],
  before(TECH_END, req(MINV(long(31, "1")) + MAXV(long(31, "2"))) + ls(6, "installationremarks", long(1001)) + ls(6, "otherplatformrequirements", long(1001))),
]);
// only the first <format> is content-checked, so the empty one comes first
S("tech-empty-values", [
  [FORMAT, format("") + FORMAT],
  [LOCATION, location("")],
  before(TECH_END, req(MINV("") + MAXV("")) + lsRaw(6, "installationremarks", L("", "en")) + duration(datetime(9, "00:30:00") + lsRaw(9, "description", L("", "en")))),
]);
S("tech-split", [
  size("267<![CDATA[37]]>"),
  [FORMAT, format("text<![CDATA[/html]]>")],
  [LOCATION, location("sco<![CDATA[01.htm]]>")],
  before(TECH_END, req(MINV("5<![CDATA[.0]]>") + MAXV("6<![CDATA[.0]]>")) + lsRaw(6, "otherplatformrequirements", L("a<![CDATA[b]]>", "en"))),
]);
S("tech-entity-ws", [SP_DTD, [FORMAT, format("&sp;")], [LOCATION, location("&sp;")], before(TECH_END, req(MINV("&sp;") + MAXV("&sp;")))]);
S("tech-size-entity-ws", [SP_DTD, size("&sp;")]);
on(["asset", "sco"], "tech-size", [size("26737")]);
S("tech-size-zero", [size("0")]);
S("tech-size-negative", [size("-5")]);
S("tech-size-plus-sign", [size("+5")]);
S("tech-size-over-int", [size("2147483648")]);
S("tech-size-empty", [size("")]);
S("tech-location-no-type", [[LOCATION, "      <location>sco01.htm</location>\n"]]);
S("tech-location-type-not-in-schema", [[LOCATION, '      <location type="URL">sco01.htm</location>\n']]);
S("tech-duration-description", [before(TECH_END, duration(datetime(9, "00:30:00") + ls(9, "description", "Half an hour")))]);
S("tech-duration-no-datetime", [before(TECH_END, duration(ls(9, "description", "Half an hour")))]);
S("tech-duration-empty", [before(TECH_END, "      <duration/>\n")]);
S("tech-duration-unparsable", [before(TECH_END, duration(datetime(9, "half an hour")))]);
S("tech-optional-all", [size("100"), before(TECH_END, reqOk + IREM + OPR + duration(datetime(9, "00:30:00")))]);

// ================================================================ req: RequirementRules (one requirement per case unless said)
const rq = (id: string, inner: string) => S(`req-${id}`, [before(TECH_END, req(inner))]);
rq("versions", rtype("Browser") + rname("Microsoft Internet Explorer") + MINV("5.0") + MAXV("6.0"));
rq("os-type-browser-name", rtype("Operating System") + rname("Opera"));
rq("browser-type-os-name", rtype("Browser") + rname("Unix"));
rq("browser-name-invalid", rtype("Browser") + rname("Mosaic"));
rq("browser-name-source-other", rtype("Browser") + rname("Mosaic", "Mine"));
rq("type-only", rtype("Browser"));
rq("name-only", rname("Opera"));
rq("type-invalid-then-name", rtype("Phone") + rname("Opera"));
rq("type-source-other", rtype("Phone", "Mine") + rname("Opera"));
rq("type-source-other-value-1001", rtype(long(1001, "t"), "Mine") + rname("Opera"));
rq("type-value-empty", rtype("") + rname("Opera"));
rq("name-value-empty", rtype("Browser") + rname(""));
rq("type-then-extension", rtype("Browser") + `         <ext:x ${EXTNS}/>\n`);
rq("two-types", rtype("Browser") + rname("Opera") + rtype("Browser"));
rq("two-names", rtype("Browser") + rname("Opera") + MINV("1") + rname("Any"));
rq("two-minimumversions", rtype("Browser") + rname("Opera") + MINV("1") + MINV("2"));
rq("two-maximumversions", rtype("Browser") + rname("Opera") + MAXV("1") + MAXV("2"));
rq("versions-only", MINV("1.0") + MAXV("9.0"));
rq("empty", "");
S("req-state-across-requirements", [before(TECH_END, req(rtype("Phone") + rname("Opera")) + req(rtype("Browser") + rname("Opera")))]);

// ================================================================ edu: EducationalRules
const EDU_VOCABS: [string, string, number][] = [
  ["interactivitytype", "Active", 1], ["learningresourcetype", "Exercise", 10], ["interactivitylevel", "low", 1],
  ["semanticdensity", "low", 1], ["intendedenduserrole", "Learner", 10], ["context", "Higher Education", 10], ["difficulty", "easy", 1],
];
S("edu-vocab-invalid", [edu(EDU_VOCABS.map(([n]) => ev(n, "Bogus Token")).join(""))]);
S("edu-vocab-source-other", [edu(EDU_VOCABS.map(([n]) => ev(n, "Bogus Token", "Mine")).join(""))]);
S("edu-over-count", [edu(
  EDU_VOCABS.map(([n, v, max]) => ev(n, v).repeat(max + 1)).join("") +
  ls(6, "typicalagerange", "18-99").repeat(6) + TLT(datetime(9, "00:02:00")).repeat(2) +
  ls(6, "description", "One") + ls(6, "description", "Two") + lang(6, "en").repeat(11))]);
S("edu-at-limits", [edu(
  EDU_VOCABS.map(([n, v, max]) => ev(n, v).repeat(max)).join("") +
  ls(6, "typicalagerange", long(1000, "a")) + ls(6, "typicalagerange", "18-99").repeat(4) +
  TLT(datetime(9, "00:02:00")) + ls(6, "description", long(2000, "d")) + lang(6, long(100, "l")) + lang(6, "en").repeat(9))]);
S("edu-over-length", [edu(ls(6, "typicalagerange", long(1001, "a")) + ls(6, "description", long(2001, "d")) + lang(6, long(101, "l")))]);
S("edu-empty-values", [edu(lsRaw(6, "typicalagerange", L("", "en")) + TLT(datetime(9, "00:02:00") + lsRaw(9, "description", L("", "en"))) + lsRaw(6, "description", L("", "en")) + lang(6, ""))]);
S("edu-split", [edu(lsRaw(6, "typicalagerange", L("1<![CDATA[8]]>", "en")) + lang(6, "e<![CDATA[n]]>"))]);
S("edu-entity-ws", [SP_DTD, edu(lsRaw(6, "typicalagerange", L("&sp;", "en")) + lang(6, "&sp;"))]);
S("edu-typicallearningtime-description", [edu(TLT(datetime(9, "00:02:00") + ls(9, "description", "Two minutes")))]);
S("edu-typicallearningtime-no-datetime", [edu(TLT(ls(9, "description", "Two minutes")))]);
S("edu-typicallearningtime-empty", [edu("      <typicallearningtime/>\n")]);
S("edu-typicallearningtime-unparsable", [edu(TLT(datetime(9, "two minutes")))]);
S("edu-empty", [edu("")]);
AS("edu-optional-all", [edu(EDU_VOCABS.map(([n, v]) => ev(n, v)).join("") + ls(6, "typicalagerange", "18-99") + TLT(datetime(9, "00:02:00")) + ls(6, "description", "D") + lang(6, "en"))]);
S("edu-two-educationals", [edu(ev("interactivitytype", "Active")), before(RIGHTS_START, `   <educational>\n${ev("difficulty", "easy")}   </educational>\n`)]);

// ================================================================ rights: RightsRules
on(["asset", "sco"], "rights-no-cost", [rm(COST)]);
on(["asset", "sco"], "rights-no-copyright", [rm(COPY)]);
S("rights-empty", [[RIGHTS, "   <rights/>\n"]]);
S("rights-over-count", [before(RIGHTS_END, COST + COPY + ls(6, "description", "One") + ls(6, "description", "Two"))]);
S("rights-vocab-invalid", [[COST, vocab(6, "cost", "LOMv1.0", "free")], [COPY, vocab(6, "copyrightandotherrestrictions", "LOMv1.0", "maybe")]]);
S("rights-vocab-source-other", [[COST, vocab(6, "cost", "Mine", "free")], [COPY, vocab(6, "copyrightandotherrestrictions", "Mine", "maybe")]]);
S("rights-description", [before(RIGHTS_END, ls(6, "description", "Rights description"))]);
S("rights-description-over-length", [before(RIGHTS_END, ls(6, "description", long(1001)))]);
S("rights-description-empty", [before(RIGHTS_END, lsRaw(6, "description", L("", "en")))]);

// ================================================================ rel: RelationRules (one relation per fault)
S("rel-kind-invalid", [before(CLS_START, relation(kind("PartOf")))]);
S("rel-kind-source-other", [before(CLS_START, relation(kind("PartOf", "Mine")))]);
S("rel-structure", [before(CLS_START,
  relation(kind("IsPartOf") + kind("HasPart")) +
  relation(resource(ls(9, "description", "One")) + resource(ls(9, "description", "Two"))) +
  relation("      <resource/>\n") +
  relation("") +
  relation(resource("         <identifier>R-1</identifier>\n" + ls(9, "description", "Other"))))]);
S("rel-resource-faults", [before(CLS_START,
  relation(resource(ls(9, "description", "One") + ls(9, "description", "Two"))) +
  relation(resource(lsRaw(9, "description", L("", "en")))) +
  relation(resource(RCE("Other Catalog").repeat(11))) +
  relation(resource(RCE(""))))]);
S("rel-optional-all", [before(CLS_START, relation(kind("IsPartOf") + resource(ls(9, "description", "The other one") + RCE("Other Catalog"))))]);

// ================================================================ ann: AnnotationRules (one annotation per fault)
AS("ann-optional-all", [before(CLS_START, annotation(person(VC) + wrap(6, "date", datetime(9, "2003-01-15")) + ls(6, "description", "Annotation")))]);
S("ann-person-faults", [before(CLS_START,
  annotation(person("")) + annotation(person(long(1001, "v"))) + annotation(person("BEGIN<![CDATA[:vCard]]>")) +
  annotation(person("A") + ls(6, "description", "Annotation") + person("B")))]);
S("ann-date-and-description-faults", [before(CLS_START,
  annotation(wrap(6, "date", ls(9, "description", "When"))) +
  annotation(wrap(6, "date", datetime(9, "2003-01-15") + ls(9, "description", "When"))) +
  annotation(wrap(6, "date", datetime(9, "Jan 15"))) +
  annotation("      <date/>\n") +
  annotation(wrap(6, "date", datetime(9, "2003-01-15")) + ls(6, "description", "A") + wrap(6, "date", datetime(9, "2003-01-16"))) +
  annotation(ls(6, "description", "One") + ls(6, "description", "Two")) +
  annotation(lsRaw(6, "description", L("", "en"))) +
  annotation(""))]);
S("ann-entity-ws", [SP_DTD, before(CLS_START, annotation(person("&sp;")))]);

// ================================================================ cls: ClassificationRules (mandatory for sco, optional for asset)
on(["sco", "ca"], "cls-no-purpose", [rm(PURPOSE)]);
S("cls-no-description", [rm(CLS_DESC)]);
S("cls-no-keyword", [rm(CLS_KW)]);
S("cls-empty", [[CLASSIFICATION, "   <classification/>\n"]]);
AS("cls-over-count", [[CLS_KW, CLS_KW.repeat(41)], before(CLS_END, PURPOSE + CLS_DESC)]);
AS("cls-at-limits", [[CLS_DESC, ls(6, "description", long(2000))], [CLS_KW, ls(6, "keyword", long(1000)) + CLS_KW.repeat(39)]]);
AS("cls-over-length", [[CLS_DESC, ls(6, "description", long(2001))], [CLS_KW, ls(6, "keyword", long(1001))]]);
S("cls-keyword-empty", [[CLS_KW, lsRaw(6, "keyword", L("", "en"))]]);
S("cls-second-classification-incomplete", [after(CLS_END, `${CLS_START}${PURPOSE}${CLS_END}`)]);
S("cls-mandatory-spread-over-two", [[CLASSIFICATION, `${CLS_START}${PURPOSE}${CLS_KW}${CLS_END}${CLS_START}${CLS_DESC}${CLS_END}`]]);

// ================================================================ tax: TaxonpathRules (in classification; optional for every type)
const tp = (inner: string) => before(CLS_DESC, inner);
on(["asset", "sco", "ca"], "tax-source-taxon", [tp(taxonpath(TSRC("ACM") + taxon(9)))]);
S("tax-at-limits", [tp(
  taxonpath(TSRC(long(1000)) + taxon(9, { id: `            <id>${long(100, "i")}</id>\n`, entry: ls(12, "entry", long(500), "en"), child: nested(14, 12) })) +
  taxonpath(TSRC("ACM") + taxon(9)).repeat(14))]);
S("tax-16-taxonpaths", [tp(taxonpath(TSRC("ACM") + taxon(9)).repeat(16))]);
S("tax-nested-16", [tp(taxonpath(nested(16)))]);
S("tax-over-length", [tp(taxonpath(TSRC(long(1001)) + taxon(9, { id: `            <id>${long(101, "i")}</id>\n`, entry: ls(12, "entry", long(501), "en") })))]);
S("tax-empty-values", [tp(
  taxonpath(lsRaw(9, "source", L("", "en")) + taxon(9, { id: "            <id></id>\n", entry: lsRaw(12, "entry", L("", "en")) })) +
  taxonpath("") + taxonpath("         <taxon/>\n") + taxonpath(TSRC("ACM")))]);
S("tax-split", [tp(taxonpath(taxon(9, { id: "            <id>T<![CDATA[1]]></id>\n", entry: lsRaw(12, "entry", L("To<![CDATA[pic]]>", "en")) })))]);
S("tax-entity-ws", [SP_DTD, tp(taxonpath(taxon(9, { id: "            <id>&sp;</id>\n" })))]);
S("tax-source-two-langstrings-same-lang", [tp(taxonpath(lsRaw(9, "source", L("A", "en") + L("B", "en"))))]);
S("tax-nested-3-inner-empty-id", [tp(taxonpath(taxon(9, { child: taxon(12, { child: taxon(15, { id: "               <id></id>\n" }) }) })))]);
S("tax-two-taxonpaths-8-deep", [tp(taxonpath(nested(8)) + taxonpath(nested(8)))]);

// ================================================================ drv: driver and parser paths
add("drv-missing-file", "sco", null, { fileArg: "<dir>\\nothere.xml" });
add("drv-missing-file", "pkg", null, { fileArg: "<dir>\\nothere.xml" });
add("drv-directory", "sco", null, { fileArg: "<dir>", files: { "keep.txt": "x\n" } });
add("drv-empty-name", "sco", null, { fileArg: "" });
add("drv-short-name", "sco", null, { fileArg: "md.xml" });
add("drv-short-name-http", "sco", null, { fileArg: "http:x" });
add("drv-http-url", "sco", null, { fileArg: "http://127.0.0.1:9/x.xml" });
add("drv-https-url", "sco", null, { fileArg: "https://127.0.0.1:9/x.xml" });
add("drv-name-with-markup-chars", "sco", BASE, { file: "a&b [c] 'd'.xml" });
add("drv-forward-slashes", "sco", BASE, { fileArg: "<dir>/md.xml" });
add("drv-empty-file", "sco", "");
// the two inputs that make Xerces 1.4.4 (continue-after-fatal-error) loop forever; the oracle stops them
add("drv-hang-whitespace-only", "sco", "   \n\n");
S("drv-hang-subset-unterminated-entity-value", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ENTITY t "x> ]>\n`]]);
on(["sco", "pkg"], "drv-wf-missing-end-tag", [[GEN_END, ""]]);
S("drv-wf-mismatched-end-tag", [["</lifecycle>", "</lifecyle>"]]);
S("drv-wf-undefined-entity", [["Base Title", "Base&nbsp;Title"]]);
S("drv-wf-raw-ampersand", [["Base Title", "Base & Title"]]);
S("drv-wf-two-roots", [[LOM_END, LOM_END + "<lom/>\n"]]);
S("drv-wf-text-before-root", [[XML_DECL, XML_DECL + "stray\n"]]);
S("drv-wf-truncated", [[LOM_END, ""]]);
S("drv-wf-unquoted-attribute", [['type="URI"', "type=URI"]]);
S("drv-wf-xml-decl-not-first", [[XML_DECL, "\n" + XML_DECL]]);
S("drv-wf-no-xml-decl", [[XML_DECL, ""]]);
add("drv-wf-text-only", "sco", "just text\n");
add("drv-wf-only-declaration", "sco", XML_DECL);
// the parser message cap: each undefined entity is one parser message; the handlers log the first 50
// and add "Message limit reached" once
for (const n of [49, 50, 51, 60]) S(`drv-wf-${n}-undefined-entities`, [["Base Title", many(n, (i) => `&u${i};`)]]);
S("drv-xsd-60-unknown-elements", [before(GEN_END, many(60, (i) => `      <bogus${i}/>\n`))]);
S("drv-xsd-unknown-element-in-general", [before(GEN_END, "      <bogus/>\n")]);
S("drv-xsd-unknown-element-in-vocab", [[STATUS, STATUS.replace("   </value>\n", "   </value>\n         <bogus/>\n")]]);
S("drv-xsd-wrong-order-in-general", [[CATENTRY + GEN_DESC, GEN_DESC + CATENTRY]]);
S("drv-xsd-wrong-order-in-vocab", [[STATUS, STATUS.replace(/(\s*<source>[\s\S]*<\/source>\n)(\s*<value>[\s\S]*<\/value>\n)/, "$2$1")]]);
S("drv-xsd-two-sources", [[STATUS, STATUS.replace("      <value>", '         <source>\n            <langstring xml:lang="x-none">LOMv1.0</langstring>\n         </source>\n         <value>')]]);
S("drv-xsd-unknown-attribute", [["<general>", '<general color="red">']]);
S("drv-xsd-location-type-lowercase", [['type="URI"', 'type="uri"']]);
S("drv-xsd-size-not-int", [size("1.5")]);
S("drv-xsd-text-in-title", [[TITLE, TITLE.replace("      </title>", "         text\n      </title>")]]);
S("drv-xsd-lang-empty", [['<langstring xml:lang="en-US">Base Title', '<langstring xml:lang="">Base Title']]);
S("drv-xsd-no-namespace", [[` xmlns="${NS_MD}"`, ""]]);
S("drv-xsd-other-namespace", [[` xmlns="${NS_MD}"`, ' xmlns="http://www.imsglobal.org/xsd/imsmd_rootv1p2"']]);
S("drv-xsd-no-schemalocation", [[` xsi:schemaLocation="${NS_MD} imsmd_rootv1p2p1.xsd"`, ""]]);
S("drv-xsd-schemalocation-missing-file", [["imsmd_rootv1p2p1.xsd", "nothere.xsd"]]);
S("drv-xsd-schemalocation-directory", [["imsmd_rootv1p2p1.xsd", "."]]);
S("drv-xsd-schemalocation-http", [["imsmd_rootv1p2p1.xsd", "http://127.0.0.1:9/imsmd_rootv1p2p1.xsd"]]);
S("drv-xsd-prefixed", [[ROOT_OPEN, ROOT_OPEN.replace(`xmlns="${NS_MD}"`, `xmlns:md="${NS_MD}"`).replace("<lom ", "<md:lom ")], [LOM_END, "</md:lom>\n"], ["<general>", "<md:general>"], ["</general>", "</md:general>"], [TITLE, TITLE.replace(/<(\/?)(title|langstring)/g, "<$1md:$2")]]);
// warning candidates: the only warning Xerces 1.4.4 reports to the handler is a schema location for the
// empty namespace while a DTD grammar is active (XMLValidator.resolveSchemaGrammar)
const NONS = ` xsi:schemaLocation="${NS_MD} imsmd_rootv1p2p1.xsd" xsi:noNamespaceSchemaLocation="ims_xml.xsd"`;
S("drv-warn-doctype-and-nonamespace-location", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ELEMENT lom ANY> ]>\n`], [` xsi:schemaLocation="${NS_MD} imsmd_rootv1p2p1.xsd"`, NONS]]);
S("drv-warn-nonamespace-location", [[` xsi:schemaLocation="${NS_MD} imsmd_rootv1p2p1.xsd"`, NONS]]);
// <!ELEMENT> in the internal subset (XMLDTDScanner.scanElementDecl): EMPTY and ANY content, a second
// declaration of the same element, a declared child element, and each way the declaration can be cut short
const dtdSubset = (subset: string): Edit => [XML_DECL, `${XML_DECL}<!DOCTYPE lom [ ${subset} ]>\n`];
S("dtd-element-empty", [dtdSubset("<!ELEMENT lom EMPTY>")]);
S("dtd-element-declared-twice", [dtdSubset("<!ELEMENT lom ANY> <!ELEMENT lom EMPTY>")]);
S("dtd-element-child-declared", [dtdSubset("<!ELEMENT general ANY>\n<!ELEMENT  title\tANY  >")]);
S("dtd-element-no-space-before-name", [dtdSubset("<!ELEMENTlom ANY>")]);
S("dtd-element-no-space-before-contentspec", [dtdSubset("<!ELEMENT lom>")]);
S("dtd-element-contentspec-missing", [dtdSubset("<!ELEMENT lom MIXED>")]);
// skippedString compares characters only, with no check that the keyword ends there
S("dtd-element-any-prefix", [dtdSubset("<!ELEMENT lom ANYTHING>")]);
S("dtd-element-unterminated", [dtdSubset("<!ELEMENT lom ANY <!ELEMENT general ANY>")]);
S("drv-warn-doctype-internal-subset", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ENTITY t "Base Title"> ]>\n`]]);
S("drv-warn-empty-namespace-binding", [["<general>", '<general xmlns:e="">']]);
// external DTDs the first parse cannot read
S("drv-doctype-external-missing", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom SYSTEM "missing.dtd">\n`]]);
S("drv-doctype-external-directory", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom SYSTEM ".">\n`]]);
S("drv-doctype-external-http", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom SYSTEM "http://127.0.0.1:9/lom.dtd">\n`]]);

// ================================================================ prune: MetaDataDOMParser.pruneTree
on(["sco", "pkg"], "prune-ext-element-in-general", [before(GEN_END, extEl(6))]);
S("prune-ext-element-child-of-lom", [before(CLS_START, extEl(3))]);
// pruneTree does not step back after removing an extension element, so the node after it is skipped
on(["sco", "pkg"], "prune-two-ext-elements-adjacent", [before(GEN_END, `      <ext:a ${EXTNS}/><ext:b ${EXTNS}/>\n`)]);
S("prune-two-ext-elements-adjacent-in-lom", [before(CLS_START, `   <ext:a ${EXTNS}/><ext:b ${EXTNS}/>\n`)]);
S("prune-three-ext-elements-adjacent", [before(GEN_END, `      <ext:a ${EXTNS}/><ext:b ${EXTNS}/><ext:c ${EXTNS}/>\n`)]);
S("prune-two-ext-elements-spaced", [before(GEN_END, extEl(6, "a") + extEl(6, "b"))]);
S("prune-ext-then-comment", [before(GEN_END, `      <ext:a ${EXTNS}/><!-- after the extension -->\n`)]);
S("prune-ext-then-whitespace-comment", [before(GEN_END, `      <ext:a ${EXTNS}/>\n      <!-- after the extension -->\n`)]);
S("prune-ext-then-md-element", [[TITLE, `      <ext:a ${EXTNS}/>` + TITLE.trimStart()]]);
S("prune-ext-then-md-element-in-lom", [[ROOT_OPEN + GENERAL, ROOT_OPEN + `   <ext:a ${EXTNS}/>` + GENERAL.trimStart()]]);
S("prune-ext-nested", [before(GEN_END, `      <ext:a ${EXTNS}><ext:b>deep</ext:b><title/></ext:a>\n`)]);
S("prune-ext-inside-langstring", [["Base Title</langstring>", `Base <ext:b ${EXTNS}>x</ext:b>Title</langstring>`]]);
S("prune-ext-inside-vocab-value", [[STATUS, STATUS.replace("   </value>\n", `   <ext:b ${EXTNS}/>\n         </value>\n`)]]);
S("prune-ext-in-each-category", [before(GEN_END, extEl(6)), before(LC_END, extEl(6)), before(MMD_END, extEl(6)), before(TECH_END, extEl(6)), before(RIGHTS_END, extEl(6)), before(CLS_END, extEl(6))]);
S("prune-ext-root", [[ROOT_OPEN, ROOT_OPEN.replace("<lom ", `<ext:lom ${EXTNS} `)], [LOM_END, "</ext:lom>\n"]]);
S("prune-ext-default-namespace", [before(GEN_END, `      <note xmlns="${EXT}">x</note>\n`)]);
S("prune-no-namespace-element", [before(GEN_END, '      <note xmlns="">x</note>\n')]);
S("prune-xml-namespace-element", [before(GEN_END, "      <xml:note>x</xml:note>\n")]);
S("prune-xsi-namespace-element", [before(GEN_END, "      <xsi:note>x</xsi:note>\n")]);
// pruneTree removes a foreign attribute with node.removeChild(attr), which throws (an attribute is not a child)
S("prune-ext-attribute-on-general", [["<general>", `<general ${EXTNS} ext:flag="1">`]]);
S("prune-ext-attribute-on-root", [[ROOT_OPEN, ROOT_OPEN.replace("<lom ", `<lom ${EXTNS} ext:flag="1" `)]]);
S("prune-xml-attribute-on-general", [["<general>", '<general xml:lang="en">']]);
S("prune-xsi-attribute-on-general", [["<general>", '<general xsi:type="generalType">']]);
S("prune-md-prefixed-attribute", [[ROOT_OPEN, ROOT_OPEN.replace("<lom ", `<lom xmlns:md="${NS_MD}" `)], ["<general>", '<general md:flag="1">']]);
S("prune-comments-everywhere", [
  [ROOT_OPEN, ROOT_OPEN + "   <!-- before general -->\n"],
  [TITLE, "      <!-- before title -->\n" + TITLE],
  ["Base Title</langstring>", "Base <!-- inside --> Title</langstring>"],
  [STATUS, vocab(6, "status", "LOMv1.0", "Fi<!-- v -->nal").replace("<source>", "<source><!-- s -->")],
]);
S("prune-comments-outside-root", [[XML_DECL, `${XML_DECL}<!-- before the root -->\n`], [LOM_END, `${LOM_END}<!-- after the root -->\n`]]);
S("prune-pi-in-general", [before(GEN_END, "      <?app hint?>\n")]);
S("prune-pi-in-langstring", [["Base Title</langstring>", "Base<?app hint?> Title</langstring>"]]);
S("prune-whitespace-everywhere", [["<general>", "<general>\n\n\t  \n"], ["Base Title", "\n   Base Title\n   "]]);
S("prune-entity-reference-in-langstring", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ENTITY t "Base Title"> ]>\n`], ["Base Title</langstring>", "&t;</langstring>"]]);
S("prune-entity-reference-in-vocab-value", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ENTITY v "Final"> ]>\n`], [STATUS, vocab(6, "status", "LOMv1.0", "&v;")]]);
S("prune-entity-reference-whitespace", [SP_DTD, ["Base Title</langstring>", "&sp;</langstring>"]]);
S("prune-entity-reference-element", [[XML_DECL, `${XML_DECL}<!DOCTYPE lom [ <!ENTITY kw '<keyword><langstring xml:lang="en">From entity</langstring></keyword>'> ]>\n`], before(GEN_END, "      &kw;\n")]);
S("prune-charrefs", [["Base Title", "Base&#32;&#x54;itle &#233;"]]);
S("prune-cdata-section", [["Base Title", "<![CDATA[Base <Title>]]>"]]);

// ================================================================ enc: bytes
const statusVal = (v: string) => edit(BASE, [status("LOMv1.0", v)], "enc");
bytesCase("enc-utf8-nonascii-value", "sco", utf8(statusVal("Fïnal – été")));
bytesCase("enc-utf8-declared-nonascii-value", "sco", utf8(statusVal("Fïnal").replace(XML_DECL, '<?xml version="1.0" encoding="UTF-8"?>\n')));
bytesCase("enc-utf8-nonascii-title", "sco", utf8(edit(BASE, [["Base Title", "Leçon été €"]], "enc")));
bytesCase("enc-latin1-declared", "sco", Buffer.from(statusVal("Fïnal").replace(XML_DECL, '<?xml version="1.0" encoding="ISO-8859-1"?>\n'), "latin1"));
bytesCase("enc-cp1252-bytes", "sco", Buffer.from(statusVal("Final\u0001").replace("\u0001", "\u0080\u0099"), "latin1"));
{
  const raw = Buffer.from(statusVal("Final\u0001"), "latin1");
  const at = raw.indexOf(0x01);
  // 0x81 0x8d 0x8f 0x90 0x9d have no Cp1252 mapping
  bytesCase("enc-cp1252-undefined-bytes", "sco", Buffer.concat([raw.subarray(0, at), Buffer.from([0x81, 0x8d, 0x8f, 0x90, 0x9d]), raw.subarray(at + 1)]));
}
bytesCase("enc-utf8-bom", "sco", new Uint8Array([0xef, 0xbb, 0xbf, ...utf8(BASE)]));
bytesCase("enc-utf8-bom", "pkg", new Uint8Array([0xef, 0xbb, 0xbf, ...utf8(BASE)]));
bytesCase("enc-utf8-bom-no-decl", "sco", new Uint8Array([0xef, 0xbb, 0xbf, ...utf8(BASE.replace(XML_DECL, ""))]));
bytesCase("enc-utf16le-bom", "sco", Buffer.from("﻿" + BASE.replace(XML_DECL, '<?xml version="1.0" encoding="UTF-16"?>\n'), "utf16le"));
bytesCase("enc-declared-unknown", "sco", utf8(BASE.replace(XML_DECL, '<?xml version="1.0" encoding="no-such-encoding"?>\n')));
bytesCase("enc-crlf", "sco", utf8(BASE.replace(/\n/g, "\r\n")));
bytesCase("enc-cr-only", "sco", utf8(BASE.replace(/\n/g, "\r")));
bytesCase("enc-nbsp-value", "sco", utf8(statusVal("Final ")));
bytesCase("enc-nonascii-lang", "sco", utf8(edit(BASE, [['xml:lang="en-US">Base Title', 'xml:lang="én">Base Title']], "enc")));

// ================================================================ seed: ADL's sample meta-data
async function seeds(): Promise<void> {
  for (const name of ["LMSTestCourse01", "LMSTestCourse02"]) {
    const zip = await readZip(new Uint8Array(readFileSync(join(here, "cp", "seeds", `${name}.zip`))).buffer as ArrayBuffer);
    const md = [...zip.files.keys()].filter((p) => p.toLowerCase().endsWith(".xml") && !p.toLowerCase().endsWith("imsmanifest.xml")).sort();
    if (md.length === 0) throw new Error(`${name}: no meta-data documents`);
    for (const p of md) {
      const bytes = zip.files.get(p)!;
      const base = p.split("/").pop()!.replace(/\.xml$/i, "");
      // sco<NN>.xml describe SCOs; the course and lesson documents describe aggregations
      const tags: Tag[] = /^sco/i.test(base) ? ["sco"] : ["ca"];
      if (name === "LMSTestCourse01" && p === "Lesson01/Meta-data/sco01.xml") tags.push("asset", "ca", "pkg");
      if (name === "LMSTestCourse01" && p === "LMSTestCourse01.xml") tags.push("pkg");
      const id = `seed-${name}-${base.replace(/[^A-Za-z0-9]/g, "_")}`;
      for (const t of tags) add(id, t, null, { file: p, b64: { [p]: Buffer.from(bytes).toString("base64") } });
    }
  }
}

let seeded = false;
export async function buildMdCorpus(): Promise<MdCase[]> {
  if (!seeded) { await seeds(); seeded = true; }
  return cases;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, out] = process.argv.slice(2);
  if (flag === "--golden" && out) {
    const { runMdOracle } = await import("./md-oracle-run.ts");
    runMdOracle(await buildMdCorpus(), out);
  } else if (flag === "--corpus" && out) {
    const all = await buildMdCorpus();
    writeFileSync(out, JSON.stringify(all), "utf8");
    console.log(`md-corpus: ${all.length} cases`);
  } else {
    console.error("usage: md-corpus.ts --golden <golden-out.json> | --corpus <corpus-out.json>");
    process.exit(2);
  }
}
