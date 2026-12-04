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
 */
import { decodeCp1252, throughCp1252 } from "./cp1252.ts";
import type { Element } from "./dom.ts";
import { renderCpLog, type LogLine } from "./log.ts";
import { MessageClassification, MessageHandler, MessageType, type Message } from "./messages.ts";
import { ADLManifest } from "./adl/manifest.ts";
import { PackageFiles } from "./platform.ts";
import { pruneTree } from "./prune.ts";
import { serializerOutput } from "./reparse.ts";
import { AdlParser, validateLikeAdl, XercesHang, XercesNotModeled, type XercesResult } from "./xerces/index.ts";
import { JavaException } from "../java/runtime.ts";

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

const STARS_41 = "*****************************************";
const STARS_51 = "***************************************************";
const CERT_STMT = "Successful outcome of this test does not constitute ADL Certification unless the test was conducted by an ADL Certified Auditor.";

/** CPDOMParser + ContentPackageTester state for one run. */
class Tester {
  readonly handler = new MessageHandler();
  wellFormed = true;
  valid = true;
  extensionFound = false;
  minimum = true;
  extensionsNotUsed = true;
  baseDir = "";
  private root: Element | null = null;

  private readonly files: PackageFiles;
  private readonly read: (path: string) => Uint8Array;
  /** the ADLDOMParser both parses run on */
  private readonly parser = new AdlParser();

  constructor(files: PackageFiles, read: (path: string) => Uint8Array) {
    this.files = files;
    this.read = read;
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

  checkManifest(path: string, pif: string): void {
    const WF = MessageClassification.WELLFORMED;
    const VALID = MessageClassification.VALID;
    this.add(WF, MessageType.INFO, STARS_41);
    this.add(WF, MessageType.INFO, "Testing the manifest for Well-Formedness");
    this.add(WF, MessageType.INFO, STARS_41);
    const ok = this.parseFile(path);
    if (ok && this.root !== null) this.extensionFound = pruneTree(this.root, true);
    this.add(VALID, MessageType.INFO, STARS_41);
    this.add(VALID, MessageType.INFO, "Testing the manifest for validity against the controlling documents");
    this.add(VALID, MessageType.INFO, STARS_41);
    if (this.wellFormed) {
      this.parseDocumentNode();
    } else {
      this.add(VALID, MessageType.FAILED, "The manifest is NOT valid!");
      this.valid = false;
    }
    if (this.valid) {
      const manifest = new ADLManifest(this.files);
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
  }

  /** ContentPackageTester.validate (system errors never arise here: the XSDs are built in). */
  validate(path: string, pif: string): void {
    this.checkManifest(path, pif);
    const add = (cls: number, pass: boolean, yes: string, no: string): void => this.add(cls, pass ? MessageType.PASSED : MessageType.FAILED, pass ? yes : no);
    add(MessageClassification.WELLFORMED, this.wellFormed, "The manifest instance is well-formed", "The manifest instance is NOT well-formed");
    add(MessageClassification.VALID, this.valid, "The manifest instance is valid", "The manifest instance is NOT valid");
    add(MessageClassification.MINIMUM, this.minimum, "The manifest instance is minimum conformant", "The manifest instance is NOT minimum conformant");
    this.add(
      MessageClassification.EXTENTION,
      MessageType.PASSED,
      this.isExtention() ? "The manifest instance contains extentions" : "The manifest instance does NOT contain extentions",
    );
  }

  isExtention(): boolean {
    return !this.extensionsNotUsed;
  }

  /** ContentPackageTester.determinePackageConformance("manifest"); AuditorIndicator.OFF is true in the release. */
  determinePackageConformance(): void {
    const C = MessageClassification.CONFORMANCE;
    this.add(C, MessageType.OTHER, "");
    this.add(C, MessageType.WARNING, "Manifest test option was chosen which does not test for SCO or Meta-data conformance.  Therefore, conformance could not be achieved.");
    this.add(C, MessageType.OTHER, "");
    this.add(C, MessageType.INFO, CERT_STMT);
  }

  messages(cls: number): Message[] {
    return this.handler.getMessage(cls);
  }
}

/** Runs the "manifest" test option on a package, as startValidateTest(manifestPath, "manifest", pifType) does. */
export function runManifestTest(input: ManifestTestInput): ManifestTestResult {
  const rootDir = input.rootDir ?? "C:\\pkg";
  const tsDir = input.tsDir ?? "C:\\ts";
  const time = input.time ?? "20000101000000";
  const byLower = new Map<string, Uint8Array>();
  for (const [p, b] of input.files) byLower.set(p.toLowerCase(), b);
  const files = new PackageFiles(input.files.keys(), rootDir);
  const manifestPath = rootDir + "\\" + input.manifest.replace(/\//g, "\\");
  const read = (path: string): Uint8Array => {
    const rel = path.slice(rootDir.length + 1).replace(/\\/g, "/").toLowerCase();
    const b = byLower.get(rel);
    if (b === undefined) throw new Error(`no bytes for ${path}`);
    return b;
  };

  const applet: LogLine[] = [];
  const log: LogLine[] = [];
  const toApplet = (type: number, text: string): void => void applet.push([type, text]);
  const toFile = (type: number, text: string): void => void log.push([type, throughCp1252(text)]);
  const logPath = tsDir + "\\" + "Log_" + time + "\\CP_Log.htm";
  const link = `<br><a href=\\"${logPath.split("\\").join("/")}\\" target=\\"_blank\\">Click here to view complete manifest test log</a>`;
  const tester = new Tester(files, read);
  let exception: string | null = null;
  let finished = false;

  try {
    // validateManifest
    toFile(MessageType.OTHER, "");
    toFile(MessageType.INFO, makeReadyForPrint("Testing manifest instance from " + manifestPath));
    toFile(MessageType.OTHER, "");
    toApplet(MessageType.OTHER, "");
    toApplet(MessageType.OTHER, STARS_51);
    toApplet(MessageType.INFO, "Manifest Test Conformance Summary");
    tester.validate(manifestPath, input.pifType);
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
    } else {
      toApplet(MessageType.FAILED, "The manifest is NOT valid against the controlling documents");
      toApplet(MessageType.OTHER, link);
      toApplet(MessageType.OTHER, "<br>***************************************************<br><br>");
    }
    // back in PrivilegedCPTest.run
    tester.determinePackageConformance();
    for (const m of tester.messages(MessageClassification.CONFORMANCE)) toApplet(m.type, makeReadyForPrint(m.text));
    finished = true;
  } catch (e) {
    if (!(e instanceof JavaException)) throw e;
    // run() catches it, prints the stack trace and returns: nothing more reaches the screen, and the
    // FileWriter is neither flushed nor closed
    exception = e.message;
  }
  const norm = (s: string): string => normalizePaths(s, tsDir, rootDir);
  const screen: LogLine[] = applet.map(([t, m]) => [t, norm(m)]);
  if (finished) return { ret: false, applet: screen, log: log.map(([t, m]) => [t, norm(m)]), logFinished: true, logRaw: null, exception: null };
  // An aborted run leaves on disk only what filled the writer's buffer. Every exception the manifest test
  // can raise comes from inside validate(), before which the file was given its head and three lines, so
  // the buffer is never full and the file is empty (the original's log for every such corpus case is
  // empty). Should that ever not hold, say so rather than guess at a partial file.
  const written = renderCpLog(log, false).length; // Cp1252: one byte per character
  if (written >= FILE_WRITER_BUFFER) throw new CpNotPorted(`an aborted run whose log filled FileWriter's buffer (${written} bytes written)`);
  return { ret: false, applet: screen, log: null, logFinished: null, logRaw: "", exception };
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
