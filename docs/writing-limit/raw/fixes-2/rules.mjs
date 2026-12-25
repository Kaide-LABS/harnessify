// How often would a finished change be refused at least once, or sent back for its size, if the agent had estimated it so well? Works on the output of dump.mjs
// (single commits) and tasks.mjs (eight commits in a row) of raw/review-2. No model is asked. The real size stands in for what the agent would write.
//   node --no-warnings rules.mjs REPO_OF_THE_TOOL FOLDER_WITH_JSONL
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const [tool, folder] = process.argv.slice(2);
const { capOf, rule } = await import(join(tool, "src/limit/budget.ts"));
const { DEFAULTS } = await import(join(tool, "src/limit/state.ts"));
const sizes = (tasks) => readdirSync(folder).filter((f) => f.endsWith(".jsonl") && f.includes(".tasks.") === tasks).flatMap((f) => readFileSync(join(folder, f), "utf8").trim().split("\n").map((l) => JSON.parse(l).counted)).filter((n) => n > DEFAULTS.min_units);
const shares = (small, large) => (cap) => rule(cap, { ...DEFAULTS, share_small: small, share_large: large });
const RULES = {
  "Present: budget 75 % falling to 50 %": shares(0.75, 0.5),
  "A: budget 80 % at every size": shares(0.8, 0.8),
  "B: present budget, refused only above the estimate": (cap) => { const r = shares(0.75, 0.5)(cap); const line = Math.max(r.refuse_above, cap); return { ...r, refuse_above: line, send_back_above: Math.max(line, r.send_back_above) }; },
  "C: budget = the estimate": shares(1, 1),
};
for (const tasks of [false, true]) {
  const all = sizes(tasks);
  console.log(`${tasks ? "eight commits in a row" : "single commits"} above 300 units: ${all.length}, of these above the ceiling of 6,000: ${all.filter((n) => n > 6000).length}`);
  for (const [name, lines] of Object.entries(RULES)) {
    const cells = [1, 0.8, 1.5].map((k) => {
      const hit = (line) => { const n = all.filter((real) => real > lines(capOf(Math.max(1, Math.round(real * k)), "feature", DEFAULTS))[line]).length; return `${n} (${Math.round((100 * n) / all.length)} %)`; };
      return `${hit("refuse_above")} | ${hit("send_back_above")}`;
    });
    console.log(`| ${name} | ${cells.join(" | ")} |`);
  }
}
