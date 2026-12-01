// Runs probe-bytes.js on the jar for one corpus manifest's bytes (args: case id) and prints the jar's answer.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
// Run from port/: node --experimental-strip-types --no-warnings oracle/xerces-probes/readers/probe-corpus-case.mjs <case id>
const JJS = process.env.JJS ?? "jjs";
const here = import.meta.dirname.replace(/\\/g, "/");
const PORT = here + "/../../..";
const JAR = PORT + "/../legacy/testsuite.jar";
const { buildCorpus } = await import(pathToFileURL(PORT + "/oracle/cp-corpus.ts").href);
const id = process.argv[2];
const c = (await buildCorpus()).find((x) => x.id === id);
const bytes = c.filesB64?.[c.manifest] !== undefined ? Buffer.from(c.filesB64[c.manifest], "base64") : Buffer.from(c.files[c.manifest], "utf8");
const hex = bytes.toString("hex");
let r;
try {
  r = execFileSync(JJS, ["-J-Dfile.encoding=Cp1252", "-cp", JAR, here + "/probe-bytes.js", "--", hex], { encoding: "latin1" });
} catch (e) {
  r = "PROBE FAILED: " + (e.stdout ?? "") + (e.stderr ?? "");
}
console.log("== jar byte path " + id + " (" + bytes.length + " bytes)\n" + r.replace(/\r\n/g, "\n"));
