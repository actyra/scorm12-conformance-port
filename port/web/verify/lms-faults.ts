/**
 * Runs web/verify/lms-e2e.ts once clean, once per fault switch of the stand-in LMS, once with the content on
 * another site and once each with the session cleared and damaged mid-course, each in its own browser, and
 * fails if any run fails its own expectations (lms-e2e.ts EXPECT and its mode checks).
 *
 * Usage: node --experimental-strip-types --no-warnings web/verify/lms-faults.ts
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FAULTS } from "./lms/runtime.ts";

const e2e = join(dirname(fileURLToPath(import.meta.url)), "lms-e2e.ts");
const runs: { name: string; args: string[] }[] = [
  { name: "clean", args: [] },
  ...Object.keys(FAULTS).map((f) => ({ name: f, args: ["--faults", f] })),
  // the content on another site, and a session lost mid-course (lms-e2e.ts --cross-site, --interrupt)
  { name: "cross-site", args: ["--cross-site"] },
  { name: "session cleared", args: ["--interrupt", "cleared"] },
  { name: "session damaged", args: ["--interrupt", "damaged"] },
];
const failed: string[] = [];
for (const r of runs) {
  const t = Date.now();
  const p = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", e2e, ...r.args], { encoding: "utf8", timeout: 300000 });
  const ok = p.status === 0;
  if (!ok) failed.push(r.name);
  const verdict = /^verdict shown: (.*)$/m.exec(p.stdout ?? "")?.[1] ?? "(none)";
  console.log(`${ok ? "ok  " : "FAIL"} ${r.name.padEnd(28)} ${String(Math.round((Date.now() - t) / 1000)).padStart(3)} s  ${verdict}`);
  if (!ok) console.log((p.stdout ?? "") + (p.stderr ?? ""));
}
console.log(failed.length ? `\nFAILED: ${failed.join(", ")}` : `\nALL ${runs.length} RUNS PASSED`);
process.exit(failed.length ? 1 : 0);
