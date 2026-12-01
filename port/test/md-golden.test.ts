/**
 * The Meta-data test, end to end: every case of oracle/md-corpus.ts through the port's
 * MetaDataDriver.startValidateTest, compared with what the original suite produced for it
 * (oracle/md-golden.json, recorded by oracle/md-oracle-run.ts from legacy/testsuite.jar).
 *
 * Compared per case: the return value, every on-screen (type, message) pair in order, and the full text
 * of the _MD_Log.htm file. The golden normalizes the per-case folders to <dir> and <ts>; the port runs
 * with stand-in folders and its output is normalized the same way (oracle/md-oracle.js normalize).
 *
 * The file system the port sees is the one md-oracle-run.ts builds: the case folder holds the case's
 * files (text written as UTF-8, or exact bytes), and the working directory (the Desktop of the
 * original's install) holds only the four XSDs. A relative name resolves against the working directory.
 * http: and https: names reach no server (the oracle sends both to a dead proxy).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMdCorpus } from "../oracle/md-corpus.ts";
import { mdCaseHash, type MdCase, type MdGolden } from "../oracle/md-oracle-run.ts";
import { XSD_FILES } from "../oracle/cp-oracle-run.ts";
import { startValidateTest } from "../src/md/driver.ts";
import type { MdHost } from "../src/md/parser.ts";
import { setJavaProfile } from "../src/java/runtime.ts";

setJavaProfile("8");

const here = dirname(fileURLToPath(import.meta.url));
const golden: MdGolden[] = JSON.parse(readFileSync(join(here, "..", "oracle", "md-golden.json"), "utf8"));
const corpus: MdCase[] = await buildMdCorpus();
const byId = new Map(corpus.map((k) => [k.id, k]));

const ROOT = "C:\\scorm12-md-port";
const DESKTOP = ROOT + "\\desktop";

/** java.io.File on Windows: "/" becomes "\", repeated separators collapse, a relative name joins user.dir */
function absolute(p: string): string {
  let s = p.replace(/\//g, "\\").replace(/\\{2,}/g, "\\");
  if (s.length > 1 && s.endsWith("\\")) s = s.slice(0, -1);
  if (/^[A-Za-z]:\\/.test(s)) return s;
  return s === "" ? DESKTOP : DESKTOP + "\\" + s;
}

function hostFor(k: MdCase, caseDir: string): MdHost {
  const files = new Map<string, Uint8Array>();
  for (const [p, text] of Object.entries(k.files)) files.set(absolute(caseDir + "\\" + p).toLowerCase(), new Uint8Array(Buffer.from(text, "utf8")));
  for (const [p, b64] of Object.entries(k.filesB64 ?? {})) files.set(absolute(caseDir + "\\" + p).toLowerCase(), new Uint8Array(Buffer.from(b64, "base64")));
  for (const f of XSD_FILES) files.set(absolute(DESKTOP + "\\" + f).toLowerCase(), new Uint8Array(readFileSync(join(here, "..", "cp", "xsd", f))));
  return {
    // NTFS names are not case-sensitive
    isFile: (p) => /^https?:/.test(p) ? false : files.has(absolute(p).toLowerCase()),
    readFile: (p) => {
      const b = files.get(absolute(p).toLowerCase());
      if (b === undefined) throw new Error(`no file ${p}`);
      return b;
    },
  };
}

/** oracle/md-oracle.js normalizeDir / normalize */
function normalizeDir(t: string, dir: string, name: string): string {
  t = t.split(dir.replace(/\\/g, "\\\\")).join(name);
  t = t.split(dir).join(name);
  return t.split(dir.replace(/\\/g, "/")).join(name);
}
const normalize = (s: string, tsDir: string, caseDir: string) => normalizeDir(normalizeDir(s, tsDir, "<ts>"), caseDir, "<dir>");

function firstDiff(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

test("every Meta-data corpus case matches the original: return value, on-screen messages, log file", () => {
  assert.equal(golden.length, corpus.length, "golden and corpus differ in size");
  const wrong: string[] = [];
  let compared = 0;
  for (const g of golden) {
    const k = byId.get(g.id);
    assert.ok(k !== undefined, `${g.id} is in the golden but not in the corpus`);
    assert.equal(mdCaseHash(k), g.input, `${g.id}: the corpus case changed since the golden was recorded`);
    const caseDir = ROOT + "\\cases\\" + k.id;
    const tsDir = ROOT + "\\ts\\" + k.id + "\\tempdir";
    const fileArg = k.fileArg === undefined ? caseDir + "\\" + k.file.replace(/\//g, "\\") : k.fileArg.split("<dir>").join(caseDir);
    let r: ReturnType<typeof startValidateTest>;
    try {
      r = startValidateTest({ testType: k.testType, fileArg, timestamp: "20030101000000", tsPath: tsDir + "\\", host: hostFor(k, caseDir) });
    } catch (e) {
      // a refusal (XercesNotModeled) or a crash in the port: a difference, reported with the rest
      wrong.push(`${g.id}: the port threw ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
      compared++;
      continue;
    }
    const ret = r.hang ? null : r.ret;
    const thr = r.hang ? "TIMEOUT" : null;
    if (ret !== g.ret || thr !== g.thr) wrong.push(`${g.id}: ret/thr jar ${g.ret}/${g.thr}, port ${ret}/${thr}`);
    const applet = r.applet.map(([t, m]) => [t, normalize(m, tsDir, caseDir)] as [number, string]);
    for (let i = 0; i < Math.max(applet.length, g.applet.length); i++) {
      if (JSON.stringify(applet[i]) !== JSON.stringify(g.applet[i])) {
        wrong.push(`${g.id} applet[${i}]: jar ${JSON.stringify(g.applet[i])}, port ${JSON.stringify(applet[i])}`);
        break;
      }
    }
    const mdLog = normalize(r.mdLog, tsDir, caseDir);
    if (mdLog !== g.mdLog) {
      const at = firstDiff(mdLog, g.mdLog ?? "");
      wrong.push(`${g.id} mdLog at ${at}: jar ${JSON.stringify((g.mdLog ?? "<none>").slice(Math.max(0, at - 60), at + 120))}, port ${JSON.stringify(mdLog.slice(Math.max(0, at - 60), at + 120))}`);
    }
    compared++;
  }
  if (process.env.MD_GOLDEN_ALL) for (const w of wrong) console.log(w);
  assert.deepEqual(wrong.slice(0, 30), [], `${wrong.length} differences`);
  assert.equal(compared, golden.length);
  assert.ok(compared >= 408, "the golden lost cases");
});
