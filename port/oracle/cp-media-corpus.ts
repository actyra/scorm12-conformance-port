/**
 * Deterministic corpus for the Content Package test's "media" option, run through the ORIGINAL
 * ContentPackageDriver by oracle/cp-oracle-run.ts (with what ContentPackageInstructions.htm's validate()
 * does after startValidateTest: getSCOCount, then setSCOConformance) and replayed against the port.
 *
 * The "media" option tests the manifest the user picks, in place, as the "manifest" option does, and then
 * (only for a manifest valid against the controlling documents) tests every meta-data record in it, lists
 * the SCOs the page should run (jsroot.call("addTestSCO", ...)) and, once the page reports the SCO test's
 * outcome, states whether the package conforms.
 *
 * Two parts:
 *   - "m:" every case of the "manifest" corpus (oracle/cp-corpus.ts), run as "media" with the SCO test
 *     passed; "mf:" a selection run again with it failed
 *   - "mx:" cases written for what only "media" does: meta-data inline and by <adlcp:location> at every
 *     level the manifest allows, the location's path handling, several records in one manifest, and the
 *     SCO list (the order of a java.util.HashSet, duplicates, parameters, the resources fallback)
 *
 * Usage (npm run oracle:cp-media writes oracle/cp-media-golden.json; needs Windows and a Java 8 jjs):
 *   node --experimental-strip-types --no-warnings oracle/cp-media-corpus.ts --golden <golden-out.json>
 *   node --experimental-strip-types --no-warnings oracle/cp-media-corpus.ts --corpus <corpus-out.json>
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BASE_FILES, BASE_MANIFEST, buildCorpus, edit } from "./cp-corpus.ts";
import { ASSET_BASE, BASE as MD_BASE } from "./md-corpus.ts";
import type { CpCase } from "./cp-oracle-run.ts";

const NS_MD = "http://www.imsglobal.org/xsd/imsmd_rootv1p2p1";

type Edit = [from: string, to: string];

/** a LOM document from the Meta-data corpus as an element to put inside a manifest (no XML declaration) */
function inline(doc: string): string {
  const at = doc.indexOf("<lom");
  if (at < 0) throw new Error("no <lom in the document");
  return doc.slice(at).trimEnd();
}

const LOM_FULL = inline(MD_BASE);
const LOM_ASSET = inline(ASSET_BASE);
const LOM_TITLE_ONLY = `<lom xmlns="${NS_MD}"><general><title><langstring xml:lang="en">A title</langstring></title></general></lom>`;

const ADL_HEAD = "<schema>ADL SCORM</schema><schemaversion>1.2</schemaversion>";
const mdInline = (lom: string): string => `<metadata>${ADL_HEAD}${lom}</metadata>`;
const mdAt = (loc: string): string => `<metadata>${ADL_HEAD}<adlcp:location>${loc}</adlcp:location></metadata>`;

// where a <metadata> element can go, as an edit of BASE_MANIFEST
const AT = {
  /** the manifest's own record (it already has one, without lom or location) */
  manifest: (md: string): Edit => ["   <metadata>\n      <schema>ADL SCORM</schema>\n      <schemaversion>1.2</schemaversion>\n   </metadata>\n", `   ${md}\n`],
  organization: (md: string): Edit => ["            <title>Lesson Two</title>\n         </item>\n", `            <title>Lesson Two</title>\n         </item>\n         ${md}\n`],
  item: (md: string): Edit => ["            <title>Lesson Two</title>\n", `            <title>Lesson Two</title>\n            ${md}\n`],
  sco: (md: string): Edit => ['adlcp:scormtype="sco" href="sco1.htm">\n', `adlcp:scormtype="sco" href="sco1.htm">\n         ${md}\n`],
  asset: (md: string): Edit => ['adlcp:scormtype="asset">\n', `adlcp:scormtype="asset">\n         ${md}\n`],
  file: (md: string): Edit => ['<file href="sco2.htm"/>', `<file href="sco2.htm">${md}</file>`],
};

const XML_DECL = '<?xml version="1.0"?>\n';
const cases: CpCase[] = [];
const ids = new Set<string>();

function push(k: CpCase): void {
  if (ids.has(k.id)) throw new Error(`duplicate case id ${k.id}`);
  if (!/^[A-Za-z0-9@_.-]+$/.test(k.id) || /[.]$/.test(k.id)) throw new Error(`case id ${k.id} is not a safe folder name`);
  ids.add(k.id);
  cases.push(k);
}

/** A "media" case from BASE_MANIFEST with edits applied and extra files. */
function mx(id: string, edits: Edit[], o: { files?: Record<string, string>; scoVerdict?: boolean; pifType?: "aggregation" | "resource" } = {}): void {
  const files: Record<string, string> = { ...BASE_FILES, ...(o.files ?? {}) };
  files["imsmanifest.xml"] = edits.length === 0 ? BASE_MANIFEST : edit(BASE_MANIFEST, edits, id);
  push({ id: `mx-${id}`, manifest: "imsmanifest.xml", testType: "media", pifType: o.pifType ?? "aggregation", files, scoVerdict: o.scoVerdict ?? true });
}

function written(): void {
  // ---------------------------------------------------------------- the base, both SCO outcomes
  mx("base", []);
  mx("base-sco-failed", [], { scoVerdict: false });
  mx("base-resource", [], { pifType: "resource" });

  // ---------------------------------------------------------------- inline meta-data, every level
  for (const [lvl, lom] of [["manifest", LOM_FULL], ["organization", LOM_FULL], ["item", LOM_FULL], ["sco", LOM_FULL], ["asset", LOM_ASSET], ["file", LOM_ASSET]] as const) {
    mx(`inline-${lvl}`, [AT[lvl](mdInline(lom))]);
    mx(`inline-${lvl}-title-only`, [AT[lvl](mdInline(LOM_TITLE_ONLY))]);
  }
  mx("inline-sco-and-asset", [AT.sco(mdInline(LOM_FULL)), AT.asset(mdInline(LOM_ASSET))]);
  mx("inline-all-levels", [AT.manifest(mdInline(LOM_FULL)), AT.organization(mdInline(LOM_FULL)), AT.item(mdInline(LOM_FULL)), AT.sco(mdInline(LOM_FULL)), AT.asset(mdInline(LOM_ASSET)), AT.file(mdInline(LOM_ASSET))]);
  mx("inline-sco-failed-sco-test", [AT.sco(mdInline(LOM_FULL))], { scoVerdict: false });

  // ---------------------------------------------------------------- meta-data files, every level
  const MD = { "md/full.xml": MD_BASE, "md/asset.xml": ASSET_BASE };
  for (const [lvl, f] of [["manifest", "md/full.xml"], ["organization", "md/full.xml"], ["item", "md/full.xml"], ["sco", "md/full.xml"], ["asset", "md/asset.xml"], ["file", "md/asset.xml"]] as const) {
    mx(`file-${lvl}`, [AT[lvl](mdAt(f))], { files: MD });
  }
  mx("file-sco-title-only", [AT.sco(mdAt("md/t.xml"))], { files: { "md/t.xml": XML_DECL + LOM_TITLE_ONLY + "\n" } });
  mx("file-sco-missing", [AT.sco(mdAt("md/none.xml"))], { files: MD });
  mx("file-sco-not-well-formed", [AT.sco(mdAt("md/bad.xml"))], { files: { "md/bad.xml": XML_DECL + `<lom xmlns="${NS_MD}"><general>\n` } });
  mx("file-sco-schema-invalid", [AT.sco(mdAt("md/inv.xml"))], { files: { "md/inv.xml": XML_DECL + `<lom xmlns="${NS_MD}"><general><bogus/></general></lom>\n` } });
  mx("file-sco-empty-file", [AT.sco(mdAt("md/empty.xml"))], { files: { "md/empty.xml": "" } });
  mx("file-and-inline", [AT.sco(`<metadata>${ADL_HEAD}${LOM_TITLE_ONLY}<adlcp:location>md/full.xml</adlcp:location></metadata>`)], { files: MD });
  mx("file-and-inline-missing-file", [AT.sco(`<metadata>${ADL_HEAD}${LOM_FULL}<adlcp:location>md/none.xml</adlcp:location></metadata>`)], { files: MD });

  // ---------------------------------------------------------------- the location's path
  const loc = (id: string, l: string, files: Record<string, string> = MD): void => mx(`loc-${id}`, [AT.sco(mdAt(l))], { files });
  loc("backslash", "md\\full.xml");
  loc("dot-dot", "md/../md/full.xml");
  loc("upper-case", "MD/FULL.XML");
  loc("leading-slash", "/md/full.xml");
  loc("escaped-space", "md/my%20file.xml", { "md/my file.xml": MD_BASE });
  loc("plus", "md/my+file.xml", { "md/my file.xml": MD_BASE });
  loc("surrounding-spaces", "  md/full.xml  ");
  loc("folder", "md");
  loc("folder-slash", "md/");
  loc("http", "http://example.invalid/md.xml");
  loc("https", "https://example.invalid/md.xml");
  loc("http-short", "http:/x");
  loc("https-exactly", "https:");
  loc("http-upper", "HTTP://example.invalid/md.xml");
  loc("file-url", "file:///C:/md.xml");
  // an empty location: with a lom beside it, the path tested is the package folder itself
  mx("loc-empty", [AT.sco(`<metadata>${ADL_HEAD}<adlcp:location></adlcp:location></metadata>`)], { files: MD });
  mx("loc-empty-with-lom", [AT.sco(`<metadata>${ADL_HEAD}${LOM_FULL}<adlcp:location></adlcp:location></metadata>`)], { files: MD });
  mx("loc-blank-with-lom", [AT.sco(`<metadata>${ADL_HEAD}${LOM_FULL}<adlcp:location>   </adlcp:location></metadata>`)], { files: MD });

  // ---------------------------------------------------------------- several records: MD_<n>_Log.htm numbering
  mx("records-file-then-inline", [AT.sco(mdAt("md/full.xml")), AT.asset(mdInline(LOM_ASSET))], { files: MD });
  mx("records-manifest-skipped", [AT.organization(mdInline(LOM_FULL)), AT.file(mdAt("md/asset.xml"))], { files: MD });

  // ---------------------------------------------------------------- the SCO list
  // many SCOs (the HashSet resizes past 12), a duplicate, parameters, an asset and a missing reference
  const N = 14;
  let items = "";
  let res = "";
  for (let i = 1; i <= N; i++) {
    items += `         <item identifier="I${i}" identifierref="R${i}"><title>T${i}</title></item>\n`;
    res += `      <resource identifier="R${i}" type="webcontent" adlcp:scormtype="sco" href="lesson${i}/index.htm"><file href="lesson${i}/index.htm"/></resource>\n`;
  }
  const many: Record<string, string> = {};
  for (let i = 1; i <= N; i++) many[`lesson${i}/index.htm`] = `<html><body>${i}</body></html>\n`;
  mx("scos-many", [
    ["         <item identifier=\"ITEM2\" identifierref=\"RES2\">\n            <title>Lesson Two</title>\n         </item>\n", `         <item identifier="ITEM2" identifierref="RES2">\n            <title>Lesson Two</title>\n         </item>\n${items}`],
    ["   </resources>", `${res}   </resources>`],
  ], { files: many });
  mx("scos-duplicate", [["            <title>Lesson Two</title>\n         </item>\n", "            <title>Lesson Two</title>\n         </item>\n         <item identifier=\"ITEM3\" identifierref=\"RES1\"><title>Again</title></item>\n"]]);
  mx("scos-parameters", [['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES2" parameters="?a=1&amp;b=2"']]);
  mx("scos-parameters-differ", [
    ['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES1" parameters="#x"'],
  ]);
  mx("scos-item-to-asset", [['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES3"']]);
  mx("scos-item-no-ref", [['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2"']]);
  mx("scos-none", [
    ['identifier="ITEM1" identifierref="RES1" isvisible="true"', 'identifier="ITEM1" identifierref="RES3" isvisible="true"'],
    ['identifier="ITEM2" identifierref="RES2"', 'identifier="ITEM2" identifierref="RES3"'],
  ], { scoVerdict: false });
  mx("scos-href-with-backslash", [['adlcp:scormtype="sco" href="sco2.htm">\n         <file href="sco2.htm"/>', 'adlcp:scormtype="sco" href="sub\\sco2.htm">\n         <file href="sub\\sco2.htm"/>']], { files: { "sub/sco2.htm": "<html></html>\n" } });
  mx("scos-href-escaped", [['adlcp:scormtype="sco" href="sco2.htm">\n         <file href="sco2.htm"/>', 'adlcp:scormtype="sco" href="my%20sco.htm">\n         <file href="my%20sco.htm"/>']], { files: { "my sco.htm": "<html></html>\n" } });
  mx("scos-xml-base", [['<resources>', '<resources xml:base="content/">'], ['href="sco1.htm">\n         <file href="sco1.htm"/>', 'href="sco1.htm" xml:base="a/">\n         <file href="sco1.htm"/>']], { files: { "content/a/sco1.htm": "<html></html>\n", "content/sco2.htm": "<html></html>\n", "content/shared/api.js": "//\n" } });
  // no items at all: the SCOs come from the resources
  mx("scos-from-resources", [[BASE_MANIFEST.slice(BASE_MANIFEST.indexOf("   <organizations"), BASE_MANIFEST.indexOf("   <resources>")), "   <organizations/>\n"]], { pifType: "resource" });
}

async function build(): Promise<CpCase[]> {
  if (cases.length > 0) return cases;
  const manifestCases = await buildCorpus();
  for (const k of manifestCases) push({ ...k, id: `m-${k.id}`, testType: "media", scoVerdict: true });
  // the SCO test failed: every seed (ADL's sample courses) and every inline-metadata case
  for (const k of manifestCases) {
    if (k.id.startsWith("seed-") || k.id.startsWith("md-inline")) push({ ...k, id: `mf-${k.id}`, testType: "media", scoVerdict: false });
  }
  written();
  return cases;
}

export { build as buildMediaCorpus };

if (process.argv[1] && fileURLToPath(import.meta.url) === (await import("node:path")).resolve(process.argv[1])) {
  const [flag, out] = process.argv.slice(2);
  if (flag === "--golden" && out) {
    const { runOracle, GOLDEN_WORK, PINNED_WORK } = await import("./cp-oracle-run.ts");
    const { resolve } = await import("node:path");
    // the committed golden data must come from GOLDEN_WORK: test/cp-media.test.ts replays there, and the
    // SCO order of a run anywhere else would not match
    const committed = resolve(fileURLToPath(new URL("./cp-media-golden.json", import.meta.url)));
    if (resolve(out) === committed && PINNED_WORK !== GOLDEN_WORK) {
      console.error(`cp-media-corpus: ${committed} is recorded at ${GOLDEN_WORK}; this run would be at ${PINNED_WORK} (SCORM12_ORACLE_WORK). Write it elsewhere.`);
      process.exit(2);
    }
    runOracle(await build(), out, false, true);
  } else if (flag === "--corpus" && out) {
    const all = await build();
    writeFileSync(out, JSON.stringify(all), "utf8");
    console.log(`cp-media-corpus: ${all.length} cases`);
  } else {
    console.error("usage: cp-media-corpus.ts --golden <golden-out.json> | --corpus <corpus-out.json>");
    process.exit(2);
  }
}
