// What the counter says of many commits, one JSON line each, with a replay of each commit as a task.
//   node --no-warnings dump.mjs REPO_OF_THE_TOOL PROJECT COUNT
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const [tool, project, count] = process.argv.slice(2);
const at = (f) => import(join(tool, "src/limit", f));
const { readChanges } = await at("tree.ts"), { weigh, measure } = await at("measure.ts"), B = await at("budget.ts"), { newTask, DEFAULTS } = await at("state.ts");
const git = (...a) => execFileSync("git", ["-C", project, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const all = git("log", "--no-merges", "--min-parents=1", "--format=%H%x09%s").split("\n").map((l) => l.split("\t"));
const step = Math.max(1, Math.floor(all.length / Number(count)));
for (let i = 0, n = 0; i < all.length && n < Number(count); i += step) {
  const [sha, title] = all[i];
  let changes;
  try { changes = readChanges(project, `${sha}^`, sha); } catch (e) { continue; } // the edge of a shallow clone
  n++;
  const m = measure(changes);
  const play = (estimate, kind) => {
    const t = newTask("t", DEFAULTS); t.starting = null;
    if (estimate !== null) B.plan(t, estimate, kind, "agent");
    const w = weigh(changes, { max: t.refuse_above ?? Infinity });
    const c = { measure: w.measure, evidence: w.evidence, notes: w.measure.notes, at: "", fetched: 0 };
    const first = B.judge(t, c, false);
    const last = first.verdict === "send_back" ? B.judge(t, c, true) : first;
    return { first: first.verdict, reasons: first.reasons, message: first.message, last: last.summary, over: m.counted > (t.refuse_above ?? Infinity) };
  };
  const real = Math.max(1, m.counted), at = (k) => play(Math.max(1, Math.round(real * k)), "feature");
  console.log(JSON.stringify({ sha, title, counted: m.counted, code_nc: m.code_nc, comments: m.comments, size: m.size, charges: m.charges, files: m.files, findings: m.findings, notes: m.notes, exact: at(1), low: at(0.6), high: at(1.5) }));
}
