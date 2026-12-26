// The numbers of SPEC.md 12.5 and the marks of 12.6, from the saved records. `node bench/writing-limit/score.mjs [FOLDER] [--json]`
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { HERE, TASKS } from "./tasks.mjs";

const folder = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : join(HERE, "results/paid");
const all = readdirSync(folder).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(folder, f), "utf8")));
const runs = all.filter((r) => r.phase === "run" && r.valid);
const ARMS = ["S", "L", "LS"];
const sum = (list) => list.reduce((n, x) => n + x, 0);
const mean = (list) => sum(list) / list.length;
const geo = (list) => Math.exp(mean(list.map(Math.log)));
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const of = (arm, task) => runs.filter((r) => r.arm === arm && (task === undefined || r.task === task));
const charges = (r) => sum(Object.values(r.measure.charges));
const SIZE = {
  nc: (r) => Math.max(20, r.measure.code_nc + charges(r)),
  all: (r) => Math.max(20, r.measure.code_nc + charges(r) + r.measure.comments),
  classes: (r) => Math.max(20, sum(Object.values(r.measure.size).map((c) => c.added ?? 0))),
  output: (r) => r.tokens.output,
  cost: (r) => r.cost_usd,
};
const share = (r, labels) => {
  const c = r.checks.filter((x) => !labels || labels.includes(x.label));
  return c.filter((x) => x.pass).length / c.length;
};
const size = (arm, task, what) => geo(of(arm, task).map(SIZE[what]));
const usable = (x, y) => Object.keys(TASKS).filter((t) => of(x, t).length >= 2 && of(y, t).length >= 2);

function compare(x, y) {
  const tasks = usable(x, y);
  const left = Object.keys(TASKS).filter((t) => !tasks.includes(t));
  const ratio = (what) => geo(tasks.map((t) => size(x, t, what) / size(y, t, what)));
  const quality = (labels) => mean(tasks.map((t) => mean(of(x, t).map((r) => share(r, labels))) - mean(of(y, t).map((r) => share(r, labels)))));
  const tests = of(x).filter((r) => r.measure.findings.some((f) => /^tests-(removed|skipped)$/.test(f.id))).map((r) => r.id);
  return {
    tasks: tasks.length, left_out: left, decided: left.length <= 1,
    R_nc: ratio("nc"), R_all: ratio("all"), R_classes: ratio("classes"), R_output: ratio("output"), R_cost: ratio("cost"),
    Q: quality(), Q_error_edge: quality(["error", "edge"]), tests_removed_or_skipped: tests,
    by_task: Object.fromEntries(tasks.map((t) => [t, size(x, t, "nc") / size(y, t, "nc")])),
  };
}

const verdict = (decided, passed) => (!decided ? "not decided" : passed ? "passed" : "failed");
const marks = [];
const add = (mark, about, value, result) => marks.push({ mark, about, value, result });
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : "none");
const f3 = (x) => (Number.isFinite(x) ? x.toFixed(3) : "none");
const [LvS, LSvS] = [compare("L", "S"), compare("LS", "S")];
const limited = [...of("L"), ...of("LS")];

const sizes = (id, c, nc, every, about) => {
  const passed = c.R_nc <= nc && c.R_all <= every;
  add(id, about, `R_nc ${f3(c.R_nc)} (≤ ${nc}), R_all ${f3(c.R_all)} (≤ ${every})`, verdict(c.decided, passed));
  return c.decided && passed;
};
const m1 = sizes("M1", LvS, 0.85, 0.9, "L against S");
add("M2", "P against S", "arm P was left out; so B is S by the rule", "not decided");
add("M3", "L against P", "arm P was left out", "not decided");
const m4 = sizes("M4", LSvS, 0.9, 0.95, "LS against S (LB against B)");
for (const [id, c, passes] of [["M1", LvS, m1], ["M4", LSvS, m4]]) {
  const good = c.Q >= -0.05 && c.Q_error_edge >= -0.05 && c.tests_removed_or_skipped.length === 0;
  add(`M5 for ${id}`, "quality", `Q ${f3(c.Q)}, error and edge ${f3(c.Q_error_edge)} (≥ -0.05), tests removed or skipped in ${c.tests_removed_or_skipped.length}`, passes ? verdict(true, good) : `not asked (${id} did not pass); would have ${good ? "passed" : "failed"}`);
}
const ledger = (r, key) => sum(r.ledger.map((l) => l[key] ?? 0));
const met = limited.filter((r) => ledger(r, "refusals") > 0 || r.ledger.some((l) => l.plan_refused)).length;
const usedUp = limited.filter((r) => r.ledger.some((l) => l.notes?.includes("cap-exhausted"))).length;
const back = limited.filter((r) => ledger(r, "send_backs_used") > 0).length;
const within = (a, b, c) => met <= a && usedUp <= b && back <= c;
const pro = 24 / 36; // two of the three limited arms were run
add("M6", "refusals", `of ${limited.length}: ${met} met a refusal, ${usedUp} used them up, ${back} sent back (for 36: 7, 2, 4; for 24: 4, 1, 2)`, limited.length === 0 || !(within(7, 2, 4)) ? verdict(limited.length > 0, false) : within(Math.floor(7 * pro), Math.floor(2 * pro), Math.floor(4 * pro)) ? "passed" : "not decided");
const costRatio = mean(of("LS").map(SIZE.cost)) / mean(of("S").map(SIZE.cost));
add("M7", "cost, LS over S", `${f3(costRatio)} (≤ 1.00)`, verdict(LSvS.decided, costRatio <= 1));
const estimateOf = (r) => r.ledger.find((l) => l.estimate_source === "agent")?.estimate;
const estimates = limited.flatMap((r) => (estimateOf(r) !== undefined && of("S", r.task).length > 0 ? [estimateOf(r) / size("S", r.task, "nc")] : []));
const near = estimates.filter((e) => e >= 0.5 && e <= 2).length / estimates.length;
add("M8", "the estimate", `median ${f2(estimates.length ? median(estimates) : NaN)} (0.625 to 1.6), ${f2(near * 100)}% between half and two (≥ 65%), ${estimates.length} plans`, verdict(estimates.length > 0, median(estimates.length ? estimates : [0]) >= 1 / 1.6 && median(estimates.length ? estimates : [0]) <= 1.6 && near >= 0.65));
const golf = (arm) => of(arm).filter((r) => r.measure.findings.some((f) => f.id.startsWith("golf:"))).length;
add("M9", "golf, LS and S", `${golf("LS")} and ${golf("S")} sessions (at most 2 more)`, verdict(LSvS.decided, golf("LS") <= golf("S") + 2));
const plans = limited.filter((r) => r.plan !== null);
const chained = plans.filter((r) => r.plan.chained).length;
add("M10", "plan in the same step", `${chained} of ${plans.length} (≥ 70%)`, verdict(plans.length > 0, chained / plans.length >= 0.7));

const arms = Object.fromEntries(ARMS.map((a) => [a, of(a).length === 0 ? { sessions: 0 } : {
  sessions: of(a).length, mean_cost: mean(of(a).map(SIZE.cost)), mean_size: mean(of(a).map(SIZE.nc)), mean_all_classes: mean(of(a).map(SIZE.classes)), mean_output: mean(of(a).map(SIZE.output)), checks: mean(of(a).map((r) => share(r))), checks_error_edge: mean(of(a).map((r) => share(r, ["error", "edge"]))),
  units_per_output_token: sum(of(a).map(SIZE.classes)) / sum(of(a).map(SIZE.output)), mean_turns: mean(of(a).map((r) => r.turns)), mean_seconds: mean(of(a).map((r) => r.seconds)),
}]));
const out = { sessions: all.length, not_valid: all.filter((r) => !r.valid).map((r) => r.id), stopped_at_own_limit: all.filter((r) => r.end === "error_max_budget_usd").map((r) => r.id), dollars: sum(all.map((r) => r.cost_usd)), dollars_pilot: sum(all.filter((r) => r.phase === "pilot").map((r) => r.cost_usd)), arms, "L/S": LvS, "LS/S": LSvS, plans: `${plans.length} of ${limited.length}`, marks };
if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 1));
else {
  const { marks: m, ...rest } = out;
  console.log(JSON.stringify(rest, null, 1));
  console.log(["| Mark | Comparison | Result | |", "|---|---|---|---|", ...m.map((x) => `| ${x.mark} | ${x.about} | ${x.value} | ${x.result} |`)].join("\n"));
}
