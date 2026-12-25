// Replays ordinary work as tasks: every commit, and runs of eight commits.  node tasks.mjs REPO_OF_THE_TOOL PROJECT EACH_NTH
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const [tool, project, most] = process.argv.slice(2);
const at = (f) => import(join(tool, "src/limit", f));
const { readChanges } = await at("tree.ts"), { weigh } = await at("measure.ts"), B = await at("budget.ts"), { newTask, DEFAULTS } = await at("state.ts"), { STOPS } = await at("findings.ts");
const all = execFileSync("git", ["-C", project, "rev-list", "--first-parent", "HEAD"], { encoding: "utf8" }).trim().split("\n");
const step = Math.max(8, Math.floor(all.length / Number(most)));
for (let i = 0; i + 8 < all.length; i += step) {
  let c; try { c = readChanges(project, all[i + 8], all[i]); } catch { continue; }
  const m = weigh(c).measure; const o = { range: `${all[i + 8].slice(0, 9)}..${all[i].slice(0, 9)}`, counted: m.counted, stops: m.findings.filter((f) => f.blocking).map((f) => [f.id, STOPS[f.id], f.count, f.where[0]]) };
  for (const k of [0.6, 1, 1.5]) { const t = newTask("t", DEFAULTS); B.plan(t, Math.max(1, Math.round(m.counted * k)), "feature", "agent"); const v = B.judge(t, { measure: m, evidence: null, notes: [], at: "", fetched: 0 }, false); o[k] = [v.verdict, m.counted > t.refuse_above]; }
  console.log(JSON.stringify(o));
}
