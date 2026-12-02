/**
 * Inventory of every call the LMS Run-Time Environment test's pages make on the LMS test applet
 * (org.adl.testsuite.rte.lms.LMSRTEApplet): which method, where, with what argument expressions, and whether
 * the page uses the value it returns. The stand-in that replaces the applet must provide exactly this surface.
 *
 *   node --experimental-strip-types --no-warnings oracle/lms/applet-calls.ts <folder>... [--tsv]
 *
 * <folder>: the extracted test courses (LMSTestCourse01/, LMSTestCourse02/) and the suite's own pages (the
 * installer's cabinet: LMSRTE*.htm, About.js, ...). Every .htm, .html and .js file under them is read.
 * Deterministic: files in sorted order, calls in file order.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** LMSRTEApplet's public methods, from javap on legacy/testsuite.jar (Applet's own methods aside) */
export const APPLET_METHODS: ReadonlyMap<string, { params: string[]; returns: string }> = new Map([
  ["init", { params: [], returns: "void" }],
  ["initializeSession", { params: [], returns: "void" }],
  ["deleteSession", { params: [], returns: "void" }],
  ["reportConformance", { params: [], returns: "void" }],
  ["getCourseOneStatus", { params: [], returns: "String" }],
  ["writeLogEntry", { params: ["String", "String"], returns: "void" }],
  ["writeSummaryLogInfo", { params: ["String", "String"], returns: "void" }],
  ["verifyElementType", { params: ["String", "String"], returns: "String" }],
  ["getJarVersion", { params: [], returns: "String" }],
  ["getSessionCompleted", { params: [], returns: "boolean" }],
  ["setSessionCompleted", { params: ["boolean"], returns: "void" }],
  ["getStudentId", { params: ["int"], returns: "String" }],
  ["setStudentId", { params: ["int", "String"], returns: "void" }],
  ["getStudentName", { params: ["int"], returns: "String" }],
  ["getIsStudentRegistered", { params: ["int"], returns: "boolean" }],
  ["setIsStudentRegistered", { params: ["int", "boolean"], returns: "void" }],
  ["getCourseOneCPImport", { params: [], returns: "boolean" }],
  ["setCourseOneCPImport", { params: ["boolean"], returns: "void" }],
  ["getCourseTwoCPImport", { params: [], returns: "boolean" }],
  ["setCourseTwoCPImport", { params: ["boolean"], returns: "void" }],
  ["getClaimCreditSupport", { params: [], returns: "boolean" }],
  ["setClaimCreditSupport", { params: ["boolean"], returns: "void" }],
  ["getClaimModeSupport", { params: [], returns: "boolean" }],
  ["setClaimModeSupport", { params: ["boolean"], returns: "void" }],
  ["getApiConformant", { params: [], returns: "boolean" }],
  ["setApiConformant", { params: ["boolean"], returns: "void" }],
  ["getLaunchConformant", { params: [], returns: "boolean" }],
  ["setLaunchConformant", { params: ["boolean"], returns: "void" }],
  ["getDMSomeOptional", { params: [], returns: "boolean" }],
  ["setDMSomeOptional", { params: ["boolean"], returns: "void" }],
  ["getDMAllOptional", { params: [], returns: "boolean" }],
  ["setDMAllOptional", { params: ["boolean"], returns: "void" }],
  ["getDMMandatory", { params: [], returns: "boolean" }],
  ["setDMMandatory", { params: ["boolean"], returns: "void" }],
  ["getCourseOneCurrentSCOIndex", { params: [], returns: "int" }],
  ["setCourseOneCurrentSCOIndex", { params: ["int"], returns: "void" }],
  ["getCourseTwoCurrentSCOIndex", { params: [], returns: "int" }],
  ["setCourseTwoCurrentSCOIndex", { params: ["int"], returns: "void" }],
  ["getLMSRTESco", { params: ["int", "int"], returns: "LMSRTESco" }],
  ["getSCOCPLaunchData", { params: ["int", "int"], returns: "String" }],
  ["getSCOCPMasteryScore", { params: ["int", "int"], returns: "String" }],
  ["getSCOCPMaxTimeAllowed", { params: ["int", "int"], returns: "String" }],
  ["getSCOCPTimeLimitAction", { params: ["int", "int"], returns: "String" }],
  ["setCurrentSCO", { params: ["int", "int"], returns: "void" }],
  ["setCurrentSCOStatus", { params: ["String"], returns: "void" }],
  ["getCurrentSCOLaunchCount", { params: [], returns: "int" }],
  ["setCurrentSCOLaunchCount", { params: ["int"], returns: "void" }],
  ["getSessionStatus", { params: [], returns: "String" }],
]);

export interface AppletCall {
  file: string;
  line: number;
  object: string;
  method: string;
  args: string[];
  /** the page reads the value (assigned, compared, tested, passed on, returned) */
  usesReturn: boolean;
  /** LMSRTEApplet has a public method of this name taking this many arguments */
  known: boolean;
  /** the source line, trimmed */
  text: string;
}

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.(html?|js)$/i.test(name)) out.push(p);
  }
  return out;
}

/** the argument list from the "(" at `open` to its matching ")", split on top-level commas; strings and comments skipped */
function argsAt(src: string, open: number): { args: string[]; end: number } {
  let depth = 0;
  let cur = "";
  const args: string[] = [];
  for (let i = open; i < src.length; i++) {
    const ch = src[i]!;
    if (ch === "\"" || ch === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== ch) j += src[j] === "\\" ? 2 : 1;
      cur += src.slice(i, j + 1);
      i = j;
      continue;
    }
    if (ch === "(") {
      depth++;
      if (depth === 1) continue;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        if (cur.trim() !== "" || args.length > 0) args.push(cur.trim());
        return { args, end: i };
      }
    } else if (ch === "," && depth === 1) {
      args.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  throw new Error(`unbalanced parentheses at ${open}`);
}

/** is the value used? Looks at the code before the call on its statement, and right after it */
function usesReturn(src: string, start: number, end: number): boolean {
  let s = start - 1;
  while (s >= 0 && /[ \t]/.test(src[s]!)) s--;
  const before = s >= 0 ? src[s]! : ";";
  const after = src.slice(end + 1).match(/^\s*(\S)/)?.[1] ?? ";";
  if (/[=(!,?:&|+\-<>]/.test(before) || /return$/.test(src.slice(Math.max(0, s - 5), s + 1))) return true;
  if (/[=!<>&|?+.)\]]/.test(after) && after !== ")") return true;
  return false;
}

export function inventory(dirs: readonly string[]): AppletCall[] {
  const calls: AppletCall[] = [];
  const re = /\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*?[Aa]pplet[\w$]*)\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/g;
  for (const dir of dirs) {
    for (const f of files(dir)) {
      const src = readFileSync(f, "latin1");
      const lineAt = (i: number): number => src.slice(0, i).split("\n").length;
      for (const m of src.matchAll(re)) {
        const open = m.index! + m[0].length - 1;
        const { args, end } = argsAt(src, open);
        const ln = lineAt(m.index!);
        const sig = APPLET_METHODS.get(m[2]!);
        calls.push({
          file: relative(dir, f).replace(/\\/g, "/"),
          line: ln,
          object: m[1]!,
          method: m[2]!,
          args,
          usesReturn: usesReturn(src, m.index!, end),
          known: sig !== undefined && sig.params.length === args.length,
          text: src.split("\n")[ln - 1]!.trim(),
        });
      }
    }
  }
  return calls;
}

if (import.meta.url === `file:///${process.argv[1]!.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("applet-calls.ts")) {
  const dirs = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const calls = inventory(dirs);
  if (process.argv.includes("--tsv")) {
    console.log(["file", "line", "object", "method", "args", "usesReturn", "known", "text"].join("\t"));
    for (const c of calls) console.log([c.file, c.line, c.object, c.method, c.args.join(" | "), c.usesReturn, c.known, c.text].join("\t"));
  } else {
    const byMethod = new Map<string, AppletCall[]>();
    for (const c of calls) byMethod.set(c.method, [...(byMethod.get(c.method) ?? []), c]);
    console.log(`${calls.length} calls, ${byMethod.size} methods, objects: ${[...new Set(calls.map((c) => c.object))].join(", ")}`);
    for (const [m, cs] of [...byMethod].sort()) {
      const sig = APPLET_METHODS.get(m);
      const where = [...new Set(cs.map((c) => c.file.replace(/^.*\//, "")))].join(" ");
      const argForms = [...new Set(cs.map((c) => c.args.join(", ")))].slice(0, 4).join(" ; ");
      console.log(`${sig ? "" : "NOT ON THE APPLET: "}${m}(${sig?.params.join(", ") ?? "?"}) -> ${sig?.returns ?? "?"}  x${cs.length}  return used ${cs.filter((c) => c.usesReturn).length}  [${where}]  args: ${argForms}`);
    }
    const unknown = calls.filter((c) => !c.known);
    if (unknown.length) {
      console.log(`\n${unknown.length} call(s) with no matching applet method (name or argument count):`);
      for (const c of unknown) console.log(`  ${c.file}:${c.line}  ${c.text}`);
    }
  }
}
