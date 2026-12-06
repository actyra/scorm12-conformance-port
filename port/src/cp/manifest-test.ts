/**
 * The Content Package test's "manifest" option, end to end: ContentPackageDriver.startValidateTest ->
 * PrivilegedCPTest.run -> validateManifest, with ContentPackageTester.validate / CPDOMParser.checkManifest
 * underneath. It produces the two outputs the original does: the on-screen log (the applet's messages)
 * and the CP_Log.htm file (as lines).
 *
 * Ported: reading the manifest as Cp1252, the first parse with every message Xerces 1.4.4 raises
 * (src/cp/xerces, a translation of it), pruneTree, the serializer, the second parse on the same parser
 * with schema validation against the four controlling XSDs, the whole ADL application-profile layer and
 * both message streams. Input the original never finishes parsing, and XML or schema constructs the
 * translation does not model, throw CpNotPorted.
 *
 * The "media" option (runMediaTest) runs the same manifest test, then, on a valid manifest,
 * CPDOMParser.checkMetadata: each meta-data record (inline <lom> or a <location> file, read through the
 * Meta-data test's own parser and rules) with its MD_<n>_Log.htm; then the SCO list (Java 8 HashSet order),
 * and what the page does when startValidateTest returns. The "pif" option is not ported.
 */
import { decodeCp1252, throughCp1252 } from "./cp1252.ts";
import type { Element } from "./dom.ts";
import { MD_LOG_HEAD, renderCpLog, type LogLine } from "./log.ts";
import { MessageClassification, MessageHandler, MessageType, type Message } from "./messages.ts";
import { ADLManifest } from "./adl/manifest.ts";
import { PackageFiles } from "./platform.ts";
import { pruneTree } from "./prune.ts";
import { serializerOutput } from "./reparse.ts";
import { AdlParser, validateLikeAdl, XercesHang, XercesNotModeled, type XercesResult } from "./xerces/index.ts";
import { eqIgnoreCase } from "../datamodel/errors.ts";
import { JavaOrderNotModeled, javaHashSetOrder } from "../java/hash-set.ts";
import { JavaException } from "../java/runtime.ts";
import { MetaDataTester, type MdHost } from "../md/parser.ts";
import { ImportFolder, extractLikeContentPackageHandler, type Inflate } from "./pif.ts";
import { NameFoldNotModeled } from "./win-names.ts";

/** A part of the original the port does not reproduce yet; the caller must not present a result. */
export class CpNotPorted extends Error {}

export interface ManifestTestInput {
  /** Every file of the package, by its path inside the package ("/" separators). */
  files: ReadonlyMap<string, Uint8Array>;
  /** Path inside the package of the manifest being tested. */
  manifest: string;
  /** "aggregation" or "resource", as the original page passes it. */
  pifType: string;
  /** Windows folder the package is taken to sit in (default C:\pkg); it appears in the log. */
  rootDir?: string;
  /** The original's tempdir (default C:\ts); it appears in the log link. */
  tsDir?: string;
  /** yyyyMMddhhmmss for the log folder name (default 20000101000000). */
  time?: string;
  /**
   * Keep the folders and the log time in the messages and logs as the original wrote them. Default false:
   * they are shown as <pkg>, <ts> and Log_<time> (normalizePaths), as the golden records keep them.
   */
  rawPaths?: boolean;
}

export interface ManifestTestResult {
  /** startValidateTest's return value: always false for the manifest option */
  ret: boolean;
  applet: LogLine[];
  /** CP_Log.htm as lines, after the Cp1252 round trip of FileWriter; null when the run was aborted */
  log: LogLine[] | null;
  /** whether "</body>" was written; null when the run was aborted */
  logFinished: boolean | null;
  /** an aborted run's CP_Log.htm as it is left on disk (see runManifestTest); null otherwise */
  logRaw: string | null;
  /** the exception the original's run() catches and swallows, ending the run; null when it finished */
  exception: string | null;
}

/** java.io.FileWriter's encoder buffer (sun.nio.cs.StreamEncoder): nothing reaches the file until it fills. */
const FILE_WRITER_BUFFER = 8192;

/** ContentPackageDriver.makeReadyForPrint (its replace() is a plain replace-all). */
export function makeReadyForPrint(s: string): string {
  return s
    .split("&").join("&amp;")
    .split('"').join("&quot;")
    .split("<").join("&lt;")
    .split(">").join("&gt;")
    .split("[").join("&#91;")
    .split("]").join("&#93;")
    .split("'").join("&#39;")
    .split("\\").join("\\\\");
}

const STARS_39 = "***************************************";
const STARS_41 = "*****************************************";
const STARS_43 = "*******************************************";
const STARS_51 = "***************************************************";
const CERT_STMT = "Successful outcome of this test does not constitute ADL Certification unless the test was conducted by an ADL Certified Auditor.";
/** CPDOMParser.startValidateTest's own statement (not VersionHandler's): "Accredited", not "Certified" */
const MD_CERT_STMT = "Successful outcome of this test does not constitute ADL Certification unless the test was conducted by an ADL Accredited Auditor.";

/** One MD_<n>_Log.htm the "media" option writes. */
export interface MdLogFile {
  name: string;
  /** its lines after the head, after the Cp1252 round trip; null when the record's test was aborted */
  log: LogLine[] | null;
  /** whether "</body>" was written; null when aborted */
  logFinished: boolean | null;
  /** an aborted record's file as left on disk (see checkMetadata); null otherwise */
  logRaw: string | null;
}

/** CPDOMParser + ContentPackageTester state for one run. */
class Tester {
  readonly handler = new MessageHandler();
  wellFormed = true;
  valid = true;
  extensionFound = false;
  minimum = true;
  extensionsNotUsed = true;
  baseDir = "";
  /** CPDOMParser.manifest: filled only when the manifest is valid (an unfilled one has no items or resources) */
  readonly manifest: ADLManifest;
  /** CPDOMParser.tsPath / filePath / testType / dateTime, as ContentPackageDriver sets them */
  tsPath = "";
  filePath = "";
  testType = "";
  dateTime = "";
  /** ContentPackageTester.scosConformant / metadataConformant (both start false) */
  scosConformant = false;
  metadataConformant = false;
  readonly mdLogs: MdLogFile[] = [];
  private root: Element | null = null;

  private readonly files: PackageFiles;
  private readonly read: (path: string) => Uint8Array;
  /** the ADLDOMParser both parses run on */
  private readonly parser = new AdlParser();

  constructor(files: PackageFiles, read: (path: string) => Uint8Array) {
    this.files = files;
    this.read = read;
    this.manifest = new ADLManifest(files);
  }

  /** Xerces' refusals become CpNotPorted */
  private xerces(run: () => XercesResult): XercesResult {
    try {
      return run();
    } catch (e) {
      if (e instanceof XercesHang) throw new CpNotPorted(`a manifest the original never finishes parsing (${e.message})`);
      if (e instanceof XercesNotModeled) throw new CpNotPorted(`XML construct not modeled: ${e.message}`);
      throw e;
    }
  }

  private add(cls: number, type: number, text: string): void {
    this.handler.addMessage(cls, type, text);
  }

  /**
   * ADLDOMParser.parseFile with getFileSource. A file is read through FileReader: its bytes decoded as
   * Cp1252, whatever the declaration says. A path that is not a file gives an InputSource with no stream
   * (getFileSource adds no message for that; Xerces reports it). Every message Xerces raises goes to the
   * error handler, which records it as a well-formedness failure; with continue-after-fatal-error on the
   * parse goes on, so a not well-formed manifest can still leave a document behind.
   */
  private parseFile(path: string): boolean {
    let text: string | null = null;
    if (this.files.isFile(path)) {
      const parts = path.split("\\");
      this.baseDir = parts.slice(0, -1).join("\\").replace(/\\/g, "/") + "/";
      text = decodeCp1252(this.read(path));
    }
    const r = this.xerces(() => this.parser.parseFile(text));
    // warning(), error() and fatalError() alike, with validation off
    for (const err of r.errors) {
      this.add(MessageClassification.WELLFORMED, MessageType.FAILED, err.message);
      this.wellFormed = false;
    }
    if (r.threw !== null) {
      const what = r.threw === "SAXException" ? "SAX Exception!" : "IO Exception!";
      this.add(MessageClassification.WELLFORMED, MessageType.FAILED, "Error in parsing new input source.  " + what);
      this.wellFormed = false;
      this.valid = false;
    }
    // document.hasChildNodes(): a document element is a child, so with a root this is always true; without
    // one the return value only gates pruneTree, which also needs the root
    this.root = r.root;
    return r.root !== null;
  }

  /**
   * ADLDOMParser.setValidationOn + parseDocumentNode. The document element is serialized (XMLSerializer,
   * UTF-8: the output format's default encoding) and parsed again by the same parser with schema
   * validation. With validation on, every message goes to VALID and clears valid; a SAXException adds
   * one VALID line, an IOException that line under VALID and again under WELLFORMED (it also clears
   * wellFormed). Afterwards ADL reads super.getDocument().getDocumentElement(): a parse that never
   * started a document leaves getDocument() null, and that NullPointerException ends the run.
   */
  private parseDocumentNode(): void {
    const VALID = MessageClassification.VALID;
    const bytes = serializerOutput(this.root!);
    const r = this.xerces(() => validateLikeAdl(bytes, this.parser));
    for (const err of r.errors) {
      this.add(VALID, MessageType.FAILED, err.message);
      this.valid = false;
    }
    if (r.threw === "SAXException") {
      this.add(VALID, MessageType.FAILED, "Error in parsing new input source.  SAX Exception!");
      this.valid = false;
    } else if (r.threw === "IOException") {
      this.add(VALID, MessageType.FAILED, "Error in parsing new input source.  IO Exception!");
      this.valid = false;
      this.add(MessageClassification.WELLFORMED, MessageType.FAILED, "Error in parsing new input source.  IO Exception!");
      this.wellFormed = false;
    }
    if (r.root === null) throw new CpNotPorted("the second parse left no document (ADL dereferences getDocument(): a NullPointerException)");
    this.root = r.root;
  }

  /** CPDOMParser.checkManifest; returns its `bl && wellFormed && valid && minimum` */
  checkManifest(path: string, pif: string): boolean {
    const WF = MessageClassification.WELLFORMED;
    const VALID = MessageClassification.VALID;
    this.add(WF, MessageType.INFO, STARS_41);
    this.add(WF, MessageType.INFO, "Testing the manifest for Well-Formedness");
    this.add(WF, MessageType.INFO, STARS_41);
    let bl = this.parseFile(path);
    if (bl && this.root !== null) this.extensionFound = pruneTree(this.root, true);
    this.add(VALID, MessageType.INFO, STARS_41);
    this.add(VALID, MessageType.INFO, "Testing the manifest for validity against the controlling documents");
    this.add(VALID, MessageType.INFO, STARS_41);
    if (this.wellFormed) {
      this.parseDocumentNode();
      // parseDocumentNode's document.hasChildNodes(): a document with an element (a parse that leaves
      // none is refused inside)
      bl = true;
    } else {
      this.add(VALID, MessageType.FAILED, "The manifest is NOT valid!");
      this.valid = false;
    }
    if (this.valid) {
      const manifest = this.manifest;
      manifest.fillManifest(this.root!);
      const MIN = MessageClassification.MINIMUM;
      this.add(MIN, MessageType.INFO, STARS_41);
      this.add(MIN, MessageType.INFO, "Testing the manifest for minimum conformance");
      this.add(MIN, MessageType.INFO, STARS_41);
      const conformant = manifest.checkConformance(pif, this.baseDir);
      this.handler.appendMessage(MIN, manifest.getMessage(MIN));
      this.minimum = conformant && this.minimum;
      this.extensionsNotUsed = !this.extensionFound;
    } else {
      this.extensionsNotUsed = !this.extensionFound;
      this.minimum = false;
    }
    return bl && this.wellFormed && this.valid && this.minimum;
  }

  /** ContentPackageTester.validate (system errors never arise here: the XSDs are built in); returns checkManifest's value */
  validate(path: string, pif: string): boolean {
    const bl = this.checkManifest(path, pif);
    const add = (cls: number, pass: boolean, yes: string, no: string): void => this.add(cls, pass ? MessageType.PASSED : MessageType.FAILED, pass ? yes : no);
    add(MessageClassification.WELLFORMED, this.wellFormed, "The manifest instance is well-formed", "The manifest instance is NOT well-formed");
    add(MessageClassification.VALID, this.valid, "The manifest instance is valid", "The manifest instance is NOT valid");
    add(MessageClassification.MINIMUM, this.minimum, "The manifest instance is minimum conformant", "The manifest instance is NOT minimum conformant");
    this.add(
      MessageClassification.EXTENTION,
      MessageType.PASSED,
      this.isExtention() ? "The manifest instance contains extentions" : "The manifest instance does NOT contain extentions",
    );
    return bl;
  }

  isExtention(): boolean {
    return !this.extensionsNotUsed;
  }

  /**
   * ContentPackageTester.determinePackageConformance(testType); AuditorIndicator.OFF is true in the
   * release. isMinimum() here includes checkMetadata's verdict (it folds it into minimum).
   */
  determinePackageConformance(testType: string): boolean {
    const C = MessageClassification.CONFORMANCE;
    const conformant = this.minimum && this.scosConformant && this.metadataConformant;
    let bl = false;
    this.add(C, MessageType.OTHER, "");
    if (eqIgnoreCase(testType, "manifest")) {
      this.add(C, MessageType.WARNING, "Manifest test option was chosen which does not test for SCO or Meta-data conformance.  Therefore, conformance could not be achieved.");
    } else if (conformant) {
      // with or without extensions, the same statement
      this.add(C, MessageType.CONFORMANT, "Package is SCORM Version 1.2 ADLCP-PIF1 Conformant");
      bl = true;
    } else {
      this.add(C, MessageType.TERMINATE, "The Package is Non-Conformant.");
    }
    this.add(C, MessageType.OTHER, "");
    this.add(C, MessageType.INFO, CERT_STMT);
    return bl;
  }

  /**
   * CPDOMParser.checkMetadata, for "media" and "pif": every meta-data record of the manifest (getMetadata,
   * nulls included in the numbering) that has a <lom> or a non-empty location is tested, each with its own
   * MD_<n>_Log.htm. The record's lines go to the METADATA messages, to that file, or both, exactly as the
   * original writes them.
   */
  checkMetadata(host: MdHost): boolean {
    const M = MessageClassification.METADATA;
    const { OTHER, INFO } = MessageType;
    let bl = true;
    this.add(M, OTHER, "");
    this.add(M, OTHER, "=============== Meta-data Testing ==============");
    this.add(M, OTHER, "Testing meta-data found within the package");
    this.add(M, OTHER, "=============== Meta-data Testing ==============");
    this.add(M, OTHER, "");
    const records = this.manifest.getMetadata();
    for (let i = 0; i < records.length; i++) {
      const md = records[i];
      if (md === null || md === undefined) continue;
      const node = md.metadataRoot;
      if (node === null && eqIgnoreCase(md.adlcpLocation, "")) continue;
      const name = "MD_" + i + "_Log.htm";
      const logPath = this.tsPath + "Log_" + this.dateTime + "\\" + name;
      const file: LogLine[] = [];
      const fw = (type: number, text: string): void => void file.push([type, throughCp1252(text)]);
      const both = (type: number, text: string): void => {
        this.add(M, type, text);
        fw(type, text);
      };
      let closed = false;
      try {
        // prepareMDFile writes the head (MD_LOG_HEAD)
        both(OTHER, "<br><br>" + STARS_51);
        both(INFO, "Testing next meta-data file:");
        both(INFO, "---for parent element: " + md.parentElementName);
        both(INFO, "---with ID: " + md.parentElementID + "<br><br>");
        const type = md.metadataType;
        // `location != ""` compares references: true exactly when a <location> element was read
        let path: string | null = null;
        if (md.adlcpLocationRead) {
          path = md.adlcpLocation;
          const external = path.length > 6 && (path.substring(0, 5) === "http:" || path.substring(0, 6) === "https:");
          if (this.testType === "pif" && !external) path = this.tsPath + "PackageImport\\" + path;
          else if (this.testType === "media" && !external) path = this.filePath + path;
        }
        if (path !== null || node !== null) {
          const ok = this.startValidateMetadata(type, path, node, host, fw, both);
          if (!ok && bl) bl = false;
        }
        // "</body>\n", then close()
        closed = true;
      } catch (e) {
        if (e instanceof XercesHang) throw new CpNotPorted(`meta-data the original never finishes parsing (${e.message})`);
        if (e instanceof XercesNotModeled) throw new CpNotPorted(`XML construct not modeled in meta-data: ${e.message}`);
        // the catch (Exception) around each record: the file is neither finished nor closed
        if (!(e instanceof JavaException)) throw e;
      }
      this.add(M, OTHER, '<a href=\\"' + logPath.split("\\").join("/") + '\\" target=\\"_blank\\">Click here to view complete meta-data test log</a><br>');
      if (closed) {
        this.mdLogs.push({ name, log: file, logFinished: true, logRaw: null });
      } else {
        // FileWriter's encoder writes nothing until its 8192-byte buffer fills, and the file is never
        // closed: below that the file stays empty; past it, the port does not guess at a partial file
        const written = renderCpLog(file, false, MD_LOG_HEAD).length;
        if (written >= FILE_WRITER_BUFFER) throw new CpNotPorted(`an aborted meta-data record whose log filled FileWriter's buffer (${written} bytes)`);
        this.mdLogs.push({ name, log: null, logFinished: null, logRaw: "" });
      }
    }
    this.minimum = bl && this.minimum;
    return bl;
  }

  /**
   * CPDOMParser.startValidateTest(type, location, node, fileWriter): one meta-data record. `path` is the
   * location as checkMetadata built it, or null when the record had no <location> (the interned ""). With
   * a path the record is read from that file, even when a <lom> is there too; but schema validation runs
   * only when there is no <lom> (`node == null ? validate() : true`).
   */
  private startValidateMetadata(
    type: string,
    path: string | null,
    node: Element | null,
    host: MdHost,
    fw: (type: number, text: string) => void,
    both: (type: number, text: string) => void,
  ): boolean {
    const M = MessageClassification.METADATA;
    const { OTHER, INFO, PASSED, FAILED, CONFORMANT, TERMINATE } = MessageType;
    let bl = true;
    let bl2 = true;
    let bl3 = true;
    let bl4 = false;
    let bl5 = true;
    const report = (msgs: readonly Message[]): void => {
      // reportMessages(messages, true, fileWriter): with true, each goes only to the file
      for (const m of msgs) fw(m.type, makeReadyForPrint(m.text));
    };
    if (path !== null) fw(INFO, "Processing Meta-data: " + makeReadyForPrint(path) + "<br>");
    fw(OTHER, STARS_51);
    this.add(M, INFO, "Meta-Data Test Conformance Summary");
    fw(OTHER, STARS_39);
    fw(INFO, "Checking Meta-data for Minimum Conformance");
    fw(INFO, "Checking Meta-data for well-formedness...");
    fw(OTHER, STARS_39);
    const tester = path !== null ? new MetaDataTester(type, path, host) : new MetaDataTester(type, node!, host);
    let msgs = tester.getMessages(false);
    if (msgs.length > 0) {
      both(FAILED, "Meta-data has errors with well-formedness");
      fw(FAILED, "The following errors were encountered:");
      report(msgs);
    } else {
      both(PASSED, "Meta-data is well-formed");
    }
    tester.clearMessages();
    let bl6 = false;
    if (tester.isWellFormed()) {
      fw(OTHER, STARS_39);
      fw(INFO, "Validating Meta-data against Schema...");
      fw(OTHER, STARS_39);
      bl6 = node === null ? tester.validate() : true;
    }
    const isPackage = eqIgnoreCase(type, "package");
    if (bl6) {
      both(PASSED, "Meta-data is valid against the Schema");
      tester.clearMessages();
      if (!isPackage) {
        fw(OTHER, STARS_39);
        fw(INFO, "Checking Meta-data for Mandatory Elements...");
        fw(OTHER, STARS_39);
        bl = tester.verifyMandatory();
        msgs = tester.getMessages(false);
        report(msgs);
        if (bl) both(PASSED, "Meta-data contains all mandatory elements");
        else both(FAILED, "Meta-data contains errors with mandatory elements");
        tester.clearMessages();
        fw(OTHER, STARS_39);
        fw(INFO, "Checking Meta-data for Optional Elements...");
        fw(OTHER, STARS_39);
        bl2 = tester.verifyOptional();
        bl3 = tester.isOptionalNotUsed();
        if (bl3) {
          both(PASSED, "Meta-data did not use optional elements");
        } else if (bl2) {
          report(tester.getMessages(false));
          both(PASSED, "Meta-data used optional elements correctly");
        } else {
          report(tester.getMessages(false));
          both(FAILED, "Meta-data has errors with optional elements");
        }
        tester.clearMessages();
      }
      fw(OTHER, STARS_39);
      fw(INFO, "Checking Meta-data for Extension Elements...");
      fw(OTHER, STARS_39);
      bl4 = tester.isExtensionsUsed();
      both(PASSED, bl4 ? "Extension element(s) have been used" : "Extension element(s) have not been used");
    } else {
      bl = false;
      bl2 = false;
      report(tester.getMessages(false));
      both(FAILED, "Meta-data is not valid against the Schema");
    }
    fw(OTHER, STARS_43);
    fw(OTHER, STARS_43);
    if (!isPackage) {
      if (!bl3 && !bl2) bl = false;
      if (bl3) bl2 = false;
      if (bl && bl2 && bl4) both(CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Optional + Extensions Conformant<br>");
      else if (bl && bl2) both(CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Optional Conformant<br>");
      else if (bl && bl4) both(CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 + Extensions Conformant<br>");
      else if (bl) both(CONFORMANT, "Meta-data is SCORM Version 1.2 MD-XML1 Conformant<br>");
      else {
        both(TERMINATE, "The Meta-data is Non-Conformant<br>");
        bl5 = false;
      }
    } else if (!bl6) {
      both(TERMINATE, "The Meta-data is Non-Conformant<br>");
      bl5 = false;
    }
    // AuditorIndicator.OFF
    fw(OTHER, "");
    fw(INFO, MD_CERT_STMT);
    return bl5;
  }

  /**
   * CPDOMParser.getLaunchLines: the manifest's launch lines in the order Java 8 iterates the HashSet
   * ADLManifest collects them in, each with "\" replaced by "/".
   */
  getLaunchLines(): string[] {
    let ordered: string[];
    try {
      ordered = javaHashSetOrder(this.manifest.getLaunchLines());
    } catch (e) {
      if (e instanceof JavaOrderNotModeled) throw new CpNotPorted(`the SCO list's order: ${e.message}`);
      throw e;
    }
    return ordered.map((s) => s.split("\\").join("/"));
  }

  messages(cls: number): Message[] {
    return this.handler.getMessage(cls);
  }
}

export interface MediaTestInput extends ManifestTestInput {
  /**
   * What the page's SCO test concluded (ContentPackageInstructions.htm passes its overallSCOResult to
   * setSCOConformance). Used only when SCOs were found: with none, the page passes true. Omitted or null:
   * setSCOConformance is not called for a package with SCOs, so no conformance verdict is printed.
   */
  scoVerdict?: boolean | null;
}

export interface MediaTestResult extends ManifestTestResult {
  /** how many applet messages there were when startValidateTest returned (the rest come from the page) */
  returnedAt: number;
  /** getSCOCount() */
  scoCount: number;
  /** every jsroot.call, as [name, ...args] (only addTestSCO(launchLine, "false")) */
  jsCalls: string[][];
  /** the value passed to setSCOConformance, or null when it was not called */
  sco: boolean | null;
  /** every MD_<n>_Log.htm written, in the order written (the original names them by record index) */
  mdLogs: MdLogFile[];
}

/** Runs the "manifest" test option on a package, as startValidateTest(manifestPath, "manifest", pifType) does. */
export function runManifestTest(input: ManifestTestInput): ManifestTestResult {
  const { ret, applet, log, logFinished, logRaw, exception } = runCpOption(input, { kind: "files", files: input.files, manifest: input.manifest }, "manifest", null);
  return { ret, applet, log, logFinished, logRaw, exception };
}

export interface PifTestInput {
  /** the zip's bytes */
  zip: Uint8Array;
  /** its file name in rootDir (default course.zip) */
  zipName?: string;
  /** raw DEFLATE decompression (node:zlib inflateRawSync, or results worked out beforehand in a browser) */
  inflate: Inflate;
  pifType: string;
  /** the folder the zip is in (default C:\pkg) */
  rootDir?: string;
  /** the original's tempdir (default C:\ts): the zip is extracted to <tsDir>\PackageImport\ */
  tsDir?: string;
  time?: string;
  /** as ManifestTestInput.rawPaths */
  rawPaths?: boolean;
  /** as MediaTestInput.scoVerdict */
  scoVerdict?: boolean | null;
}

export interface PifTestResult extends MediaTestResult {
  /**
   * What the extraction left in PackageImport\: [path ("/" separators, a folder ends in "/"), bytes (null
   * for a folder)], sorted by path, with names as Windows keeps them
   */
  extracted: [string, Uint8Array | null][];
  /** whether java.util.zip.ZipFile opened the zip */
  opened: boolean;
  /** the exception extract() caught and printed, ending extraction early; null when it ran to the end */
  stoppedBy: string | null;
}

/**
 * Runs the "pif" test option on a zip: startValidateTest(zipPath, "pif", pifType), which extracts the zip
 * to <tsPath>PackageImport\ (src/cp/pif.ts) and runs the "media" test on PackageImport\imsmanifest.xml,
 * then what the page does when it returns (as runMediaTest). The SCO order depends on tsDir.
 */
export function runPifTest(input: PifTestInput): PifTestResult {
  const r = runCpOption(input, { kind: "zip", zip: input.zip, zipName: input.zipName ?? "course.zip", inflate: input.inflate }, "pif", input.scoVerdict ?? null);
  const { extraction, ...rest } = r;
  const ex = extraction ?? { listing: [], opened: false, stoppedBy: null };
  return { ...rest, extracted: ex.listing, opened: ex.opened, stoppedBy: ex.stoppedBy };
}

/**
 * Runs the "media" test option on a package already on disk: startValidateTest(manifestPath, "media",
 * pifType), then what ContentPackageInstructions.htm's validate() does when it returns (getSCOCount, and
 * setSCOConformance when it has a verdict). The SCO tests themselves run in the browser; their outcome is
 * the input's scoVerdict.
 *
 * The order of the SCO list depends on the absolute launch paths (a Java HashSet), so rootDir is part of
 * the input in earnest here, not only a name in the log.
 */
export function runMediaTest(input: MediaTestInput): MediaTestResult {
  const { extraction: _none, ...r } = runCpOption(input, { kind: "files", files: input.files, manifest: input.manifest }, "media", input.scoVerdict ?? null);
  return r;
}

/** A package's files on the (virtual) disk, under the folder `root`, as the original reads them. */
interface Disk {
  files: PackageFiles;
  read: (path: string) => Uint8Array;
  mdHost: MdHost;
}

function diskOf(fileMap: ReadonlyMap<string, Uint8Array>, root: string): Disk {
  const files = new PackageFiles(fileMap.keys(), root);
  // the bytes, keyed the way PackageFiles keys the files (Windows' name comparison, src/cp/win-names.ts)
  const byKey = new Map<string, Uint8Array>();
  for (const [p, b] of fileMap) byKey.set(PackageFiles.keyOf(p), b);
  const read = (path: string): Uint8Array => {
    const b = byKey.get(PackageFiles.keyOf(path.slice(root.length + 1).replace(/\\/g, "/")));
    if (b === undefined) throw new Error(`no bytes for ${path}`);
    return b;
  };
  // MetaDataDOMParser's file access: any absolute path, resolved the way new File(path) is on Windows
  const mdHost: MdHost = {
    isFile: (path) => files.isFile(path),
    readFile: (path) => {
      const key = files.resolve(path);
      const b = key === null ? undefined : byKey.get(key);
      if (b === undefined) throw new Error(`no bytes for ${path}`);
      return b;
    },
  };
  return { files, read, mdHost };
}

/** Where the option reads its package from: files in place ("manifest", "media"), or a zip ("pif"). */
type Source =
  | { kind: "files"; files: ReadonlyMap<string, Uint8Array>; manifest: string }
  | { kind: "zip"; zip: Uint8Array; zipName: string; inflate: Inflate };

interface Extracted {
  listing: [string, Uint8Array | null][];
  opened: boolean;
  stoppedBy: string | null;
}

function runCpOption(
  input: { pifType: string; rootDir?: string; tsDir?: string; time?: string; rawPaths?: boolean },
  source: Source,
  testType: "manifest" | "media" | "pif",
  scoVerdict: boolean | null,
): MediaTestResult & { extraction: Extracted | null } {
  const rootDir = input.rootDir ?? "C:\\pkg";
  const tsDir = input.tsDir ?? "C:\\ts";
  const time = input.time ?? "20000101000000";
  // what the user picked (the manifest, or the zip), and the manifest the test reads
  const mFileName = rootDir + "\\" + (source.kind === "files" ? source.manifest : source.zipName).replace(/\//g, "\\");
  const importDir = tsDir + "\\PackageImport";
  const manifestPath = source.kind === "files" ? mFileName : importDir + "\\imsmanifest.xml";

  const applet: LogLine[] = [];
  const log: LogLine[] = [];
  const jsCalls: string[][] = [];
  const toApplet = (type: number, text: string): void => void applet.push([type, text]);
  const toFile = (type: number, text: string): void => void log.push([type, throughCp1252(text)]);
  const logPath = tsDir + "\\" + "Log_" + time + "\\CP_Log.htm";
  const link = `<br><a href=\\"${logPath.split("\\").join("/")}\\" target=\\"_blank\\">Click here to view complete manifest test log</a>`;
  const newTester = (d: Disk): Tester => {
    const t = new Tester(d.files, d.read);
    // PrivilegedCPTest.run: setFilePath(new File(mFileName).getParent() + "\"), setTestType, setDateTime;
    // validateManifest: setTSPath(tsPath)
    t.tsPath = tsDir + "\\";
    t.filePath = mFileName.slice(0, mFileName.lastIndexOf("\\")) + "\\";
    t.testType = testType;
    t.dateTime = time;
    return t;
  };
  // "pif": the disk is what the extraction leaves; nothing reads it before then, so the tester is made
  // afresh once it is there (Java's lives on, untouched until validateManifest)
  let disk = source.kind === "files" ? diskOf(source.files, rootDir) : diskOf(new Map(), importDir);
  let tester = newTester(disk);
  let extraction: Extracted | null = null;
  let numSCOsFound = 0;
  let ret = false;
  let exception: string | null = null;
  let finished = false;

  try {
    if (source.kind === "zip") {
      // validatePackage: new ContentPackageHandler(zip, tsPath) extracts before anything is printed
      const folder = new ImportFolder();
      try {
        const ex = extractLikeContentPackageHandler(source.zip, source.inflate, folder);
        extraction = { listing: folder.listing(), opened: ex.opened, stoppedBy: ex.stoppedBy };
      } finally {
        // an IllegalArgumentException leaves what was written before it
        if (extraction === null) extraction = { listing: folder.listing(), opened: true, stoppedBy: null };
      }
      disk = diskOf(folder.files(), importDir);
      tester = newTester(disk);
    }
    const mdHost = disk.mdHost;
    // validateManifest
    toFile(MessageType.OTHER, "");
    toFile(MessageType.INFO, makeReadyForPrint("Testing manifest instance from " + manifestPath));
    toFile(MessageType.OTHER, "");
    toApplet(MessageType.OTHER, "");
    toApplet(MessageType.OTHER, STARS_51);
    toApplet(MessageType.INFO, "Manifest Test Conformance Summary");
    const bl = tester.validate(manifestPath, input.pifType);
    const dump = (cls: number): void => {
      for (const m of tester.messages(cls)) toFile(m.type, makeReadyForPrint(m.text));
    };
    dump(MessageClassification.WELLFORMED);
    toFile(MessageType.OTHER, "");
    if (tester.wellFormed) {
      toApplet(MessageType.PASSED, "The manifest is well-formed");
      dump(MessageClassification.VALID);
      toFile(MessageType.OTHER, "");
    } else {
      toApplet(MessageType.FAILED, "The manifest is NOT well-formed");
    }
    if (tester.valid) {
      toApplet(MessageType.PASSED, "The manifest is valid against the controlling documents");
      if (tester.minimum) toApplet(MessageType.PASSED, "The manifest is valid against the SCORM Application Profiles");
      else toApplet(MessageType.FAILED, "The manifest is NOT valid against the SCORM Application Profiles");
      dump(MessageClassification.MINIMUM);
      toFile(MessageType.OTHER, "");
      toApplet(MessageType.PASSED, tester.isExtention() ? "The manifest contains extensions" : "The manifest does NOT contain extensions");
      dump(MessageClassification.EXTENTION);
      toApplet(MessageType.OTHER, link);
      toApplet(MessageType.OTHER, "<br>***************************************************<br><br>");
      toFile(MessageType.OTHER, "");
      if (testType !== "manifest") {
        // checkMetadata's verdict goes to setMetadataConformance; its messages reach the screen as they are
        tester.metadataConformant = tester.checkMetadata(mdHost);
        for (const m of tester.messages(MessageClassification.METADATA)) toApplet(m.type, m.text);
      }
    } else {
      toApplet(MessageType.FAILED, "The manifest is NOT valid against the controlling documents");
      toApplet(MessageType.OTHER, link);
      toApplet(MessageType.OTHER, "<br>***************************************************<br><br>");
    }
    // back in PrivilegedCPTest.run
    if (testType === "manifest") {
      ret = tester.determinePackageConformance(testType);
      for (const m of tester.messages(MessageClassification.CONFORMANCE)) toApplet(m.type, makeReadyForPrint(m.text));
    } else {
      // validatePackage's value (a "media" package is tested where it is); the SCO list
      ret = bl;
      const lines = tester.getLaunchLines();
      numSCOsFound = lines.length;
      toApplet(MessageType.OTHER, "");
      toApplet(MessageType.OTHER, "=============== SCO Test ==============");
      toApplet(MessageType.OTHER, "Testing SCOs found in Content Package");
      toApplet(MessageType.OTHER, "=============== SCO Test ==============");
      toApplet(MessageType.OTHER, "");
      if (lines.length > 0) {
        toApplet(MessageType.OTHER, "=======================================");
        toApplet(MessageType.INFO, "The following SCOs were found in the package");
        for (const s of lines) toApplet(MessageType.INFO, makeReadyForPrint(s));
        toApplet(MessageType.OTHER, "=======================================");
        toApplet(MessageType.OTHER, "");
        for (const s of lines) jsCalls.push(["addTestSCO", s, "false"]);
      } else {
        toApplet(MessageType.INFO, "Package contains no SCOs - No SCO testing will be conducted");
      }
    }
    finished = true;
  } catch (e) {
    if (e instanceof NameFoldNotModeled) throw new CpNotPorted(`a file name lookup Windows may answer either way: ${e.message}`);
    if (!(e instanceof JavaException)) throw e;
    // run() catches it, prints the stack trace and returns false: nothing more reaches the screen, and the
    // FileWriter is neither flushed nor closed
    ret = false;
    exception = e.message;
  }
  const norm = (s: string): string => (input.rawPaths === true ? s : normalizePaths(s, tsDir, rootDir));

  // the page (ContentPackageInstructions.htm validate()), for every option but "manifest", once
  // startValidateTest has returned, aborted or not
  const returnedAt = applet.length;
  let sco: boolean | null = null;
  if (testType !== "manifest") {
    const verdict = numSCOsFound === 0 ? true : scoVerdict;
    if (verdict !== null) {
      sco = verdict;
      // setSCOConformance: scosConformant, then determinePackageConformance(testType); getMessage returns
      // the live CONFORMANCE Vector, so everything in it so far is printed
      tester.scosConformant = verdict;
      tester.determinePackageConformance(testType);
      for (const m of tester.messages(MessageClassification.CONFORMANCE)) toApplet(m.type, makeReadyForPrint(m.text));
    }
  }
  const page = {
    returnedAt,
    scoCount: numSCOsFound,
    jsCalls: jsCalls.map((row) => row.map(norm)),
    sco,
    mdLogs: tester.mdLogs.map((f) => (f.log === null ? f : { ...f, log: f.log.map(([t, m]): LogLine => [t, norm(m)]) })),
  };
  const screen: LogLine[] = applet.map(([t, m]) => [t, norm(m)]);
  if (finished) return { ret, applet: screen, log: log.map(([t, m]) => [t, norm(m)]), logFinished: true, logRaw: null, exception: null, ...page, extraction };
  // An aborted run leaves on disk only what filled the writer's buffer. Every exception the manifest test
  // can raise comes from inside validate() (or, for "pif", from the extraction before it), before which the file was given its head and three lines, so
  // the buffer is never full and the file is empty (the original's log for every such corpus case is
  // empty). Should that ever not hold, say so rather than guess at a partial file.
  const written = renderCpLog(log, false).length; // Cp1252: one byte per character
  if (written >= FILE_WRITER_BUFFER) throw new CpNotPorted(`an aborted run whose log filled FileWriter's buffer (${written} bytes written)`);
  return { ret, applet: screen, log: null, logFinished: null, logRaw: "", exception, ...page, extraction };
}

/** cp-oracle.js normalize(): the temp folder, the package folder (plain, doubled and forward) and the timestamp. */
export function normalizePaths(s: string, tsDir: string, pkgDir: string): string {
  const swap = (t: string, from: string, to: string): string => t.split(from).join(to);
  let t = s;
  t = swap(swap(t, tsDir, "<ts>\\"), tsDir.replace(/\\/g, "/"), "<ts>/");
  t = swap(t, pkgDir.replace(/\\/g, "\\\\"), "<pkg>");
  t = swap(t, pkgDir, "<pkg>");
  t = swap(t, pkgDir.replace(/\\/g, "/"), "<pkg>");
  return t.replace(/Log_\d{14}/g, "Log_<time>");
}
