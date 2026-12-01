/**
 * Turns a JaCoCo XML report of the Content Package oracle run into the list of Xerces 1.4.4 methods the
 * original actually executed: the translation's scope. Deterministic; no network, no LLM.
 *
 * How the report is made (see port/oracle/cp-xerces-coverage.txt for the recorded result):
 *   1. Run the oracle with the JaCoCo agent on the JVM jjs starts:
 *        JAVA_TOOL_OPTIONS="-javaagent:<jacoco>/lib/jacocoagent.jar=destfile=cp.exec,includes=org.apache.xerces.*:org.adl.*" \
 *          node --experimental-strip-types --no-warnings oracle/cp-corpus.ts --golden <scratch>/golden.json
 *      (the golden file written this way must equal oracle/cp-golden.json: the agent does not change behavior)
 *   2. java -jar <jacoco>/lib/jacococli.jar report cp.exec --classfiles ../legacy/testsuite.jar --xml cov.xml
 *   3. node --experimental-strip-types --no-warnings scripts/xerces-coverage.ts cov.xml > oracle/cp-xerces-coverage.txt
 * The Meta-data corpus is measured the same way (oracle/md-corpus.ts --golden in step 1, the golden
 * equal to oracle/md-golden.json) and written with a second argument:
 *        scripts/xerces-coverage.ts cov.xml Meta-data > oracle/md-xerces-coverage.txt
 *
 * Output: per package, per class, each method with at least one executed line, as
 * "name(descriptor) line <first source line>  executed <covered>/<total> lines". Methods never executed
 * are counted per class but not listed. Line counts are summed per method, so a source line that belongs
 * to several methods (a field initializer run by each constructor) counts once per method: class and
 * grand totals can exceed JaCoCo's per-class LINE counter by a few lines.
 */
import { readFileSync } from "node:fs";

const file = process.argv[2];
/** which corpus the report is of, for the first line ("Content Package" or "Meta-data") */
const corpus = process.argv[3] ?? "Content Package";
if (file === undefined) throw new Error("usage: xerces-coverage.ts <jacoco report.xml> [corpus name]");
// A class without code (an interface) is a self-closing <class .../>; drop those first, or the
// non-greedy class pattern below would run on into the next class's body.
const xml = readFileSync(file, "utf8").replace(/<class [^>]*\/>/g, "");

interface Method { name: string; desc: string; line: number; covered: number; total: number }
const out: string[] = [];
let grand = 0;
const pkgRe = /<package name="([^"]+)">([\s\S]*?)<\/package>/g;
for (const [, pkg, body] of [...xml.matchAll(pkgRe)].sort((a, b) => a[1]!.localeCompare(b[1]!))) {
  if (!pkg!.startsWith("org/apache/xerces")) continue;
  const classRe = /<class name="([^"]+)"[^>]*>([\s\S]*?)<\/class>/g;
  const lines: string[] = [];
  let pkgCovered = 0;
  for (const [, cls, cbody] of [...body!.matchAll(classRe)].sort((a, b) => a[1]!.localeCompare(b[1]!))) {
    const methods: Method[] = [];
    let unexecuted = 0;
    const methodRe = /<method name="([^"]+)" desc="([^"]+)"(?: line="(\d+)")?>([\s\S]*?)<\/method>/g;
    for (const [, name, desc, line, mbody] of cbody!.matchAll(methodRe)) {
      const c = /<counter type="LINE" missed="(\d+)" covered="(\d+)"\/>/.exec(mbody!);
      const covered = c ? Number(c[2]) : 0;
      const total = c ? Number(c[1]) + covered : 0;
      if (covered > 0) methods.push({ name: name!.replace(/&lt;/g, "<").replace(/&gt;/g, ">"), desc: desc!, line: Number(line ?? 0), covered, total });
      else unexecuted++;
    }
    if (methods.length === 0) continue;
    const sum = methods.reduce((s, m) => s + m.covered, 0);
    pkgCovered += sum;
    lines.push(`  ${cls!.slice(pkg!.length + 1)}  (${sum} lines executed; ${methods.length} methods run, ${unexecuted} never run)`);
    for (const m of methods.sort((a, b) => a.line - b.line)) lines.push(`    ${m.name}${m.desc}  line ${m.line}  executed ${m.covered}/${m.total} lines`);
  }
  if (lines.length === 0) continue;
  grand += pkgCovered;
  out.push(`${pkg!.replace(/\//g, ".")}  (${pkgCovered} lines executed)`, ...lines, "");
}
out.unshift(`Xerces 1.4.4 code the original executed on the ${corpus} corpus: ${grand} lines`, "");
process.stdout.write(out.join("\n") + "\n");
