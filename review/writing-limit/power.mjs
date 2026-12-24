// How many tasks and repeats does the test of docs/WRITING_LIMIT_SPEC.md need? A simple simulation: results are made up with a known truth,
// put through the planned analysis, and the verdicts are counted. Every input below is a GUESS until the first test replaces it.
// usage: node power.mjs
import { random } from "./lib.mjs";

const GUESS = {
  /** Hidden checks passed (0 to 1): how much two runs of one arm on one task differ (standard deviation), and how much an arm's true effect differs from task to task. */
  scoreRun: 0.12,
  scoreTask: 0.04,
  /** Code size, as a logarithm: runs of the same arm on the same task differ by about a quarter; the effect differs by task. */
  sizeRun: 0.25,
  sizeTask: 0.1,
  /** Total cost of a session, as a logarithm: a fifth to a quarter up or down is common (kstack bench/versus uses 0.25; its Suite 9 measured 8 to 10 percent for a whole pipeline). */
  costRun: 0.25,
  costTask: 0.05,
};
// One-sided 95% points of Student's t.
const T95 = [6.314, 2.92, 2.353, 2.132, 2.015, 1.943, 1.895, 1.86, 1.833, 1.812, 1.796, 1.782, 1.771, 1.761, 1.753, 1.746, 1.74, 1.734, 1.729, 1.725];
const t95 = (df) => T95[df - 1] ?? 1.645 + 1.6 / df;

/** One made-up test: per task, the mean over repeats of (limit arm minus rival arm). Returns the mean difference and its one-sided 95% bounds. */
function trial(next, tasks, repeats, truth, run, task) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const d = [];
  for (let t = 0; t < tasks; t++) {
    const effect = truth + task * normal();
    let a = 0;
    let b = 0;
    for (let r = 0; r < repeats; r++) {
      a += effect + run * normal();
      b += run * normal();
    }
    d.push((a - b) / repeats);
  }
  const mean = d.reduce((x, y) => x + y, 0) / tasks;
  const se = Math.sqrt(d.reduce((x, y) => x + (y - mean) ** 2, 0) / (tasks - 1) / tasks);
  return { mean, low: mean - t95(tasks - 1) * se, high: mean + t95(tasks - 1) * se };
}
function chance(tasks, repeats, truth, run, task, pass, trials = 4000) {
  const next = random(tasks * 1000 + repeats);
  let n = 0;
  for (let i = 0; i < trials; i++) if (pass(trial(next, tasks, repeats, truth, run, task))) n += 1;
  return n / trials;
}
/** The smallest true effect (as a ratio below 1) that is seen in at least 80% of made-up tests. */
function smallestSeen(tasks, repeats, run, task) {
  for (let ratio = 0.99; ratio > 0.3; ratio -= 0.01) if (chance(tasks, repeats, Math.log(ratio), run, task, (r) => r.high < 0, 1500) >= 0.8) return ratio;
  return null;
}
const pct = (x) => `${(100 * x).toFixed(0)}%`;

console.log("All inputs are guesses:", JSON.stringify(GUESS), "\n");
console.log("| tasks | repeats | runs per arm | size: smallest true cut seen 4 times in 5 | cost: smallest true saving seen 4 times in 5 | quality: chance to show 'no worse by 5 points' when truly equal | same, 'by 10 points' | quality: chance to pass the 5-point mark when truly 8 points worse |");
console.log("|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const [tasks, repeats] of [[6, 2], [6, 3], [12, 2], [12, 3], [20, 3], [30, 3], [40, 3], [40, 5]]) {
  const size = smallestSeen(tasks, repeats, GUESS.sizeRun, GUESS.sizeTask);
  const cost = smallestSeen(tasks, repeats, GUESS.costRun, GUESS.costTask);
  const ni = (margin, truth) => chance(tasks, repeats, truth, GUESS.scoreRun, GUESS.scoreTask, (r) => r.low > -margin);
  console.log(`| ${tasks} | ${repeats} | ${tasks * repeats} | ${size === null ? "none" : pct(1 - size)} | ${cost === null ? "none" : pct(1 - cost)} | ${pct(ni(0.05, 0))} | ${pct(ni(0.1, 0))} | ${pct(ni(0.05, -0.08))} |`);
}

console.log("\nThe cheap first test asks a cruder question: is the limit arm's code at least 15 percent smaller than the one-sentence arm's, at all?");
console.log("Chance that the first test says 'stop' (point estimate of the size ratio above 0.85), by the true ratio:\n");
console.log("| tasks | repeats | true ratio 1.00 (limit does nothing more) | 0.90 | 0.80 | 0.70 | 0.60 |");
console.log("|---:|---:|---:|---:|---:|---:|---:|");
for (const [tasks, repeats] of [[4, 2], [6, 2], [6, 3], [8, 2]]) {
  const stop = (ratio) => pct(chance(tasks, repeats, Math.log(ratio), GUESS.sizeRun, GUESS.sizeTask, (r) => r.mean > Math.log(0.85)));
  console.log(`| ${tasks} | ${repeats} | ${[1, 0.9, 0.8, 0.7, 0.6].map(stop).join(" | ")} |`);
}
