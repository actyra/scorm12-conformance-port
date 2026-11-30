/**
 * Prints the first divergence per scenario between the TS port and the jar oracle.
 *   node --experimental-strip-types oracle/diff.ts [nameFilter]
 */
import { readFileSync } from "node:fs";
import { replayScenario, type CallRecord, type ScenarioRecord } from "../test/replay.ts";
import type { Scenario } from "./scenarios.ts";

const root = new URL("./", import.meta.url);
const scenarios = JSON.parse(readFileSync(new URL("sco-scenarios.json", root), "utf8")) as Scenario[];
const golden = JSON.parse(readFileSync(new URL("sco-golden.json", root), "utf8")) as { scenarios: ScenarioRecord[] };
const filter = process.argv[2] ?? "";

function show(label: string, r: CallRecord | undefined): void {
  if (!r) return console.log(`  ${label}: <missing>`);
  console.log(`  ${label}: ret=${JSON.stringify(r.ret)} thr=${r.thr} err=${r.err}`);
  for (const [t, m] of r.log) console.log(`      ${t} ${m.length > 140 ? m.slice(0, 140) + "..." : m}`);
}

let bad = 0;
scenarios.forEach((sc, i) => {
  if (!sc.name.includes(filter)) return;
  let mine: ScenarioRecord;
  try {
    mine = replayScenario(sc, "8");
  } catch (e) {
    bad++;
    console.log(`\n== ${sc.name}: PORT CRASHED ${(e as Error).stack}`);
    return;
  }
  const ref = golden.scenarios[i];
  for (let c = 0; c < sc.calls.length; c++) {
    if (JSON.stringify(mine.results[c]) !== JSON.stringify(ref.results[c])) {
      bad++;
      const args = JSON.stringify(sc.calls[c]);
      console.log(`\n== ${sc.name} call #${c} ${args.length > 160 ? args.slice(0, 160) + "..." : args}`);
      show("jar ", ref.results[c]);
      show("port", mine.results[c]);
      return;
    }
  }
});
console.log(`\n${bad} divergent scenario(s)`);
