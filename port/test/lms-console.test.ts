/**
 * The test console's log (src/lms/console-log.ts) and the rebuilt LMS test courses (scripts/build-lms-courses.ts).
 *
 * The log: the wizard's lines and the SCOs' lines merge in the order they were written; the SCOs' lines are
 * routed as the original's reader routed them, including where it stopped; the log file holds what the
 * reader wrote to it, up to the stop.
 *
 * The courses: rebuilt from ADL's originals, every file is ADL's bytes, ADL's bytes with the named patches,
 * an added port file, or the removed jar, nothing else; and the port's Content Package test reports the same
 * of each rebuilt course as of the original apart from the meta-data log numbers the longer manifest moves.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import vm from "node:vm";
import { createStandIn, readLog, LOG_KEY, LOG_LOST_KEY, type StorageLike } from "../src/lms/standin.ts";
import {
  screenItems, readWizardLines, appendWizardLine, startLogFile, logFileDate, logFileText, commentText, savedLogName, savedLogPage, CONSOLE_LOG_KEY,
  type ScreenItem,
} from "../src/lms/console-log.ts";
import { LOG_FILE_HEADER, transformMessage } from "../src/lms/log-reader.ts";
import { applyPatches, SCO_PATCHES, MANIFEST_PATCHES, WIZARD_PATCHES, PORT_FILES, PORT_FOLDER, REMOVED_FILE, PatchError } from "../src/lms/course-patches.ts";
import { buildCourse, portFiles, COURSES } from "../scripts/build-lms-courses.ts";
import { readZip } from "../web/zip.ts";
import { runPifTest } from "../src/cp/manifest-test.ts";

class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  quota = Infinity;
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    let size = k.length + v.length;
    for (const [key, val] of this.map) if (key !== k) size += key.length + val.length;
    if (size > this.quota) throw new Error("quota");
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const short = (items: ScreenItem[]): string[] =>
  items.map((i) =>
    i.kind === "entry" || i.kind === "not-shown"
      ? `${i.kind === "entry" ? "" : "NOT-SHOWN "}${i.source} ${i.type} ${i.text}${i.lost ? " (lost)" : ""}`
      : i.kind === "stop"
        ? `STOP ${i.reason}`
        : `FULL ${i.lost}`,
  );

test("wizard and SCO lines merge in the order written; only SCO types 4, 5 and 6 reach the screen", () => {
  const s = new MemoryStorage();
  const log = (line: string): void => {
    const lines = JSON.parse(s.getItem(LOG_KEY) ?? "[]") as string[];
    lines.push(line);
    s.setItem(LOG_KEY, JSON.stringify(lines));
  };
  startLogFile(s, "2026121213");
  appendWizardLine(s, "0", "wizard first");
  log("6sco info");
  log("1file only");
  appendWizardLine(s, "1", "wizard after two SCO lines");
  log("5passed");
  log("4failed");
  appendWizardLine(s, "_OTHER", "wizard last");
  const w = readWizardLines(s);
  assert.deepEqual(w.map((l) => l.stamp), [0, 2, 4]);
  assert.deepEqual(short(screenItems(w, JSON.parse(s.getItem(LOG_KEY)!))), [
    "wizard 0 wizard first",
    "sco 0 sco info", // type 6 is shown as 0 (summaryEval)
    "wizard 1 wizard after two SCO lines",
    "sco 5 passed",
    "sco 4 failed",
    "wizard _OTHER wizard last",
  ]);
  assert.equal(logFileDate(s), "2026121213");
});

test("a wizard line written before any SCO line comes first; one written after all comes last", () => {
  const items = screenItems([{ stamp: 0, type: "0", text: "a" }, { stamp: 1, type: "0", text: "b" }, { stamp: 9, type: "0", text: "z" }], ["6one", "6two"]);
  assert.deepEqual(short(items), ["wizard 0 a", "sco 0 one", "wizard 0 b", "sco 0 two", "wizard 0 z"]);
});

test("an empty line stops the original's reader: later SCO lines are marked lost, the wizard's are not, the file ends there", () => {
  const sent = ["6before", "1to the file", "6has a blank\r\n\r\nline", "5after", "1also after"];
  const items = screenItems([{ stamp: 4, type: "0", text: "wizard late" }], sent);
  assert.deepEqual(short(items), [
    "sco 0 before",
    "sco 0 has a blank",
    "STOP empty line",
    "sco 5 after (lost)",
    "wizard 0 wizard late",
  ]);
  // the part after the blank line ("line") has no screen type of its own: "l" routes to the file, unread
  assert.equal(logFileText(sent), LOG_FILE_HEADER + transformMessage("1", "to the file"));
});

test("a line ending in a carriage return also stops it; ENDTHREAD stops it too, marked once", () => {
  assert.deepEqual(short(screenItems([], ["6a\r", "6b"])), ["sco 0 a", "STOP empty line", "sco 0 b (lost)"]);
  assert.deepEqual(short(screenItems([], ["6a", "ENDTHREAD", "6b", ""])), ["sco 0 a", "STOP ENDTHREAD", "sco 0 b (lost)"]);
});

test("text whose script would not run is reported as not shown, with its text", () => {
  const items = screenItems([{ stamp: 0, type: "1", text: 'product "X"' }], ['6say "hi"']);
  assert.deepEqual(short(items), ['NOT-SHOWN wizard 1 product "X"', 'NOT-SHOWN sco 6 say "hi"']);
});

test("lines the storage could not hold are reported after the log", () => {
  assert.deepEqual(short(screenItems([], ["6a"], 3)), ["sco 0 a", "FULL 3"]);
});

test("the stand-in's own log and lost count feed the console as written", () => {
  const s = new MemoryStorage();
  const { applet } = createStandIn(s);
  startLogFile(s, "x");
  appendWizardLine(s, "0", "start");
  s.quota = (s.getItem(LOG_KEY) ?? "").length + 400_000; // room for a few lines only
  applet.writeLogEntry!(5, "a check passed");
  assert.deepEqual(short(screenItems(readWizardLines(s), JSON.parse(s.getItem(LOG_KEY)!), Number(s.getItem(LOG_LOST_KEY) ?? "0"))), [
    "wizard 0 start",
    "sco 5 a check passed",
  ]);
});

test("a second test in the same browser starts clean: the wizard's Continue leaves nothing of the last run", () => {
  const s = new MemoryStorage();
  const { applet } = createStandIn(s);
  // the last run: a session, SCO lines including one that stopped the reader, a lost count, wizard lines
  applet.initializeSession!();
  s.setItem(LOG_KEY, JSON.stringify(["6old screen line", "1old file line", "6stopped here\r", "5old verdict"]));
  s.setItem(LOG_LOST_KEY, "2");
  startLogFile(s, "old");
  appendWizardLine(s, "0", "old wizard line");
  // Continue in step 0, as LMSRTEInstructions.htm:160-161 and the log frame's setLogFileName do it
  applet.deleteSession!();
  applet.initializeSession!();
  startLogFile(s, "new");
  appendWizardLine(s, "0", "new wizard line");
  const log = readLog(s);
  assert.deepEqual(log, { lines: [], lost: 0 });
  assert.deepEqual(short(screenItems(readWizardLines(s), log.lines, log.lost)), ["wizard 0 new wizard line"]);
  assert.equal(readWizardLines(s)[0]!.stamp, 0);
  assert.equal(logFileText(log.lines), LOG_FILE_HEADER);
  assert.equal(logFileDate(s), "new");
});

test("a new log file clears the wizard's lines; a damaged record reads as none; a full storage is reported", () => {
  const s = new MemoryStorage();
  appendWizardLine(s, "0", "old");
  startLogFile(s, "d");
  assert.deepEqual(readWizardLines(s), []);
  s.setItem(CONSOLE_LOG_KEY, "{not json");
  assert.deepEqual(readWizardLines(s), []);
  s.setItem(CONSOLE_LOG_KEY, JSON.stringify([{ stamp: 0, type: "0", text: "ok" }, { stamp: "x", type: "0", text: "bad" }, null]));
  assert.deepEqual(readWizardLines(s), [{ stamp: 0, type: "0", text: "ok" }]);
  s.quota = s.getItem(CONSOLE_LOG_KEY)!.length + CONSOLE_LOG_KEY.length + 20;
  assert.equal(appendWizardLine(s, "0", "a line too long to fit in the little room left"), false);
});

test("a comment is shown as typed, type 6, never evaluated: quotes and all, at the point it was added", () => {
  const s = new MemoryStorage();
  s.setItem(LOG_KEY, JSON.stringify(["6one"]));
  appendWizardLine(s, "6", commentText('the LMS said "no"'), true);
  s.setItem(LOG_KEY, JSON.stringify(["6one", "6two"]));
  const w = readWizardLines(s);
  assert.deepEqual(w, [{ stamp: 1, type: "6", text: commentText('the LMS said "no"'), comment: true }]);
  assert.deepEqual(short(screenItems(w, ["6one", "6two"])), [
    "sco 0 one",
    `comment 6 ${commentText('the LMS said "no"')}`,
    "sco 0 two",
  ]);
  // a stored record with a comment flag other than true is damaged
  s.setItem(CONSOLE_LOG_KEY, JSON.stringify([{ stamp: 0, type: "6", text: "x", comment: "yes" }]));
  assert.deepEqual(readWizardLines(s), []);
});

test("commentText is LogEditor.htm's sendToLog, run as written", () => {
  const page = readFileSync(new URL("../../legacy/TestSuite/LogEditor.htm", import.meta.url), "latin1");
  const src = /function sendToLog\(\)[\s\S]*?\n {9}\}/.exec(page)![0];
  for (const typed of ["", "plain", 'quote " and <b>bold</b>', "two\nlines"]) {
    const sent: [string, string][] = [];
    const ctx = {
      navigator: { appVersion: "4.0 (compatible; MSIE 6.0)" },
      document: { textinput: { logInput: { value: typed } } },
      window: { opener: { writeLogEntry: (t: string, d: string) => sent.push([t, d]) }, close: () => {} },
    };
    vm.runInNewContext(src + "\nsendToLog();", ctx);
    assert.deepEqual(sent, [["6", commentText(typed)]], JSON.stringify(typed));
  }
});

test("Save Log's name and page are the log page's", () => {
  assert.equal(savedLogName(new Date(2026, 0, 5, 9, 7)), "TestLog_1_5_97.htm"); // unpadded, as saveLog built it
  assert.equal(savedLogName(new Date(2026, 11, 25, 23, 59)), "TestLog_12_25_2359.htm");
  const page = savedLogPage("<b>x</b>");
  assert.ok(page.startsWith("<html>\n   <head>\n"));
  assert.ok(page.endsWith("   <body>\n <b>x</b>   </body>\n</html>"));
});

// ---- the courses -----------------------------------------------------------------------------------------

const seeds = new URL("../oracle/cp/seeds/", import.meta.url);
const ab = (b: Uint8Array): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const latin1 = (b: Uint8Array): string => Buffer.from(b).toString("latin1");

test("a patch that does not match exactly as written stops the build", () => {
  assert.throws(() => applyPatches("<body onload=\"performTest();\">", SCO_PATCHES, "x"), PatchError);
  assert.throws(() => applyPatches("", WIZARD_PATCHES, "x"), PatchError);
});

type Built = Map<string, { files: Map<string, Uint8Array>; seed: Map<string, Uint8Array>; zip: Buffer; seedZip: Uint8Array }>;
let built: Built | null = null;
async function courses(): Promise<Built> {
  if (built !== null) return built;
  const added = portFiles();
  const m: Built = new Map();
  for (const c of COURSES) {
    const seedZip = new Uint8Array(readFileSync(new URL(`${c}.zip`, seeds)));
    const { zip } = await buildCourse(seedZip, added, c);
    m.set(c, { files: (await readZip(ab(zip))).files, seed: (await readZip(ab(seedZip))).files, zip, seedZip });
  }
  built = m;
  return m;
}

test("every file of a rebuilt course is ADL's, ADL's patched, a port file, or gone (the jar)", async () => {
  for (const [c, { files, seed }] of await courses()) {
    for (const [name, data] of seed) {
      if (name === REMOVED_FILE) {
        assert.equal(files.has(name), false, `${c}: the jar is gone`);
        continue;
      }
      const now = files.get(name);
      assert.ok(now !== undefined, `${c}: ${name} kept`);
      if (/^Lesson01\/Resources\/[^/]+\.htm$/.test(name)) assert.equal(latin1(now), applyPatches(latin1(data), SCO_PATCHES, name), `${c}: ${name}`);
      else if (name === "imsmanifest.xml") assert.equal(latin1(now), applyPatches(latin1(data), MANIFEST_PATCHES, name), `${c}: ${name}`);
      else assert.deepEqual(Buffer.from(now), Buffer.from(data), `${c}: ${name} is ADL's bytes`);
    }
    const extra = [...files.keys()].filter((n) => !seed.has(n)).sort();
    assert.deepEqual(extra, [...PORT_FILES].map((f) => `${PORT_FOLDER}/${f}`).sort(), `${c}: only the port's files are added`);
  }
});

test("no SCO page still embeds the applet; every one loads the stand-in and gates its checks", async () => {
  let pages = 0;
  for (const [c, { files }] of await courses()) {
    for (const [name, data] of files) {
      if (!/^Lesson01\/Resources\/[^/]+\.htm$/.test(name)) continue;
      pages++;
      const t = latin1(data);
      assert.doesNotMatch(t, /<object|<applet|\.jar/i, `${c}: ${name}`);
      assert.match(t, /<script src="\.\.\/\.\.\/lmsrte\/standin\.js" data-page="sco"><\/script>/, `${c}: ${name}`);
      assert.match(t, /<body onload="lmsRTEStandIn\.run\((performTest|loadThisPage|startTest)\);">/, `${c}: ${name}`);
    }
  }
  assert.equal(pages, 12);
});

test("the manifest lists every added file under the jar's old resource and names nothing that is not in the zip", async () => {
  for (const [c, { files }] of await courses()) {
    const manifest = latin1(files.get("imsmanifest.xml")!);
    const hrefs = [...manifest.matchAll(/<file\s+href="([^"]+)"/g)].map((m) => decodeURIComponent(m[1]!));
    for (const h of hrefs) assert.ok(files.has(h), `${c}: ${h} listed and present`);
    for (const f of PORT_FILES) assert.ok(hrefs.includes(`${PORT_FOLDER}/${f}`), `${c}: ${f} listed`);
    assert.equal(hrefs.includes(REMOVED_FILE), false);
  }
});

test("the wizard ships patched: no applet, no frames.item, the log reader is the console's, the course links are the site's", async () => {
  const { files } = (await courses()).get("LMSTestCourse01")!;
  const w = latin1(files.get(`${PORT_FOLDER}/LMSRTE/LMSRTEInstructions.htm`)!);
  // (the patch's own comment names what it replaced, so the frames.item check is for the call only)
  assert.doesNotMatch(w, /<object|=\s*parent\.frames\.item\(|parent\.log\.logReader|\.getYear\(\)|\.\\courses\\/);
  assert.match(w, /parent\.lmsConsole\.logReader/);
  assert.match(w, /lmsRTEStandIn\.ieGetYear\(cDate\)/);
  assert.match(w, /https:\/\/actyra\.github\.io\/scorm12-conformance-port\/lms\/LMSTestCourse01\.zip/);
});

test("the Content Package test reports each rebuilt course as it reports ADL's, but for the meta-data log numbers", async () => {
  const run = (zip: Uint8Array): [number, string][] =>
    runPifTest({ zip, zipName: "c.zip", inflate: (b) => new Uint8Array(inflateRawSync(b)), pifType: "aggregation", time: "20261202000000", scoVerdict: null }).applet;
  for (const [c, { zip, seedZip }] of await courses()) {
    const a = run(seedZip);
    const b = run(new Uint8Array(zip));
    assert.equal(b.length, a.length, c);
    const differ = a.flatMap((l, i) => (JSON.stringify(l) === JSON.stringify(b[i]) ? [] : [[l, b[i]!] as const]));
    // the manifest's jar resource now lists 10 files, not 1: the meta-data after it is counted 9 further on
    assert.equal(differ.length, 2, c);
    for (const [x, y] of differ) {
      const n = (s: string): number => Number(/MD_(\d+)_Log/.exec(s)![1]);
      assert.equal(n(y[1]) - n(x[1]), 9, c);
      assert.equal(x[1].replace(/MD_\d+_/, ""), y[1].replace(/MD_\d+_/, ""), c);
    }
    // mcp/package-report.ts TYPE_NAMES: 1 warning, 3 failed, 4 terminate
    assert.equal(b.some(([t]) => t === 1 || t === 3 || t === 4), false, `${c}: no warning, failure or termination`);
    assert.equal(a.some(([t]) => t === 1 || t === 3 || t === 4), false, `${c}: ADL's course has none either`);
  }
});
