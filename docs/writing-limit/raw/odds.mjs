// Odds of the first test of docs/writing-limit/SPEC.md: made-up results with a known truth are put through the planned analysis and the verdicts counted.
// Every spread below is a GUESS, the same guesses as review/writing-limit/power.mjs. No model is called.
// usage: node docs/writing-limit/raw/odds.mjs > docs/writing-limit/raw/odds.txt
import { random } from "../../../review/writing-limit/lib.mjs";

const GUESS = { sizeRun: 0.25, sizeTask: 0.1, scoreRun: 0.12, scoreTask: 0.04 };
const TRIALS = 20000;
const pct = (x) => `${(100 * x).toFixed(0)}%`;
const row = (...c) => console.log(`| ${c.join(" | ")} |`);
const head = (...c) => { row(...c); row(...c.map(() => "---:")); };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** One made-up test. `truth` gives each arm's true effect: log size ratio against arm S, and score difference against arm S. Returns per-arm, per-task means over repeats. */
function trial(next, tasks, repeats, truth) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const out = {};
  for (const arm of Object.keys(truth)) out[arm] = { size: [], score: [] };
  for (let t = 0; t < tasks; t++) {
    for (const [arm, { size, score }] of Object.entries(truth)) {
      const es = size === 0 ? 0 : size + GUESS.sizeTask * normal();
      const eq = score === 0 ? 0 : score + GUESS.scoreTask * normal();
      let a = 0, b = 0;
      for (let r = 0; r < repeats; r++) { a += es + GUESS.sizeRun * normal(); b += eq + GUESS.scoreRun * normal(); }
      out[arm].size.push(a / repeats); out[arm].score.push(b / repeats);
    }
  }
  return out;
}
/** R of arm a against arm b: geometric mean over tasks of the ratio. */
const R = (res, a, b) => Math.exp(mean(res[a].size.map((x, i) => x - res[b].size[i])));
const Q = (res, a, b) => mean(res[a].score.map((x, i) => x - res[b].score[i]));

function odds(tasks, repeats, truth, verdict, seed) {
  const next = random(seed);
  let n = 0;
  for (let i = 0; i < TRIALS; i++) if (verdict(trial(next, tasks, repeats, truth))) n += 1;
  return n / TRIALS;
}
const arm = (ratio, score = 0) => ({ size: Math.log(ratio), score });

console.log("All spreads are guesses:", JSON.stringify(GUESS), `Trials per cell: ${TRIALS}.\n`);

console.log("## 1. One size comparison: chance that the point estimate of R is at or under the mark\n");
head("tasks x repeats", "mark", "true ratio 1.00", "0.95", "0.90", "0.85", "0.80", "0.70", "0.60");
for (const [t, r] of [[6, 2], [8, 2], [6, 3]]) for (const mark of [0.85, 0.9, 0.95])
  row(`${t} x ${r}`, mark.toFixed(2), ...[1, 0.95, 0.9, 0.85, 0.8, 0.7, 0.6].map((x) => pct(odds(t, r, { S: arm(1), L: arm(x) }, (res) => R(res, "L", "S") <= mark, t * 100 + r))));

console.log("\n## 2. One quality comparison: chance that the point estimate of the difference in hidden checks passed is no lower than -0.05\n");
head("tasks x repeats", "truly equal", "truly 5 points worse", "10 points worse", "15 points worse", "20 points worse");
for (const [t, r] of [[6, 2], [8, 2], [6, 3]])
  row(`${t} x ${r}`, ...[0, -0.05, -0.1, -0.15, -0.2].map((d) => pct(odds(t, r, { S: arm(1), L: arm(1, d) }, (res) => Q(res, "L", "S") >= -0.05, t * 200 + r))));

console.log("\n## 3. The whole five-arm test (6 tasks x 2 repeats), by what is true\n");
console.log("Arms: S sentence, P Ponytail, L limit, LS limit + sentence, LP limit + Ponytail. Better free arm B = P if R(P/S) <= 0.95, else S. LB = LP if B is P, else LS.");
console.log("C1: R(L/S) <= 0.85. C3: R(L/P) <= 1.00. C4: R(LB/B) <= 0.90. Quality marks are left out here (see table 2); with them every chance is lower.\n");
const scenarios = [
  ["nothing helps: every arm writes what S writes", { S: 1, P: 1, L: 1, LS: 1, LP: 1 }],
  ["only Ponytail helps (30% less); the limit adds nothing", { S: 1, P: 0.7, L: 1, LS: 1, LP: 0.7 }],
  ["the limit cuts 20% alone and 20% on top of either free arm; Ponytail cuts 30%", { S: 1, P: 0.7, L: 0.8, LS: 0.8, LP: 0.56 }],
  ["the limit cuts 20% alone but nothing on top of a free arm; Ponytail cuts 30%", { S: 1, P: 0.7, L: 0.8, LS: 1, LP: 0.7 }],
  ["the limit cuts 35% alone (every task at the refuse line) and 15% on top; Ponytail cuts 30%", { S: 1, P: 0.7, L: 0.65, LS: 0.65, LP: 0.595 }],
  ["the limit cuts 35% alone and on top; Ponytail does nothing", { S: 1, P: 1, L: 0.65, LS: 0.65, LP: 0.65 }],
];
head("what is true", "P chosen as the better free arm", "C1 passes", "C3 passes", "C4 passes", "C1 or C4 passes");
scenarios.forEach(([name, t], i) => {
  const truth = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, arm(v)]));
  const next = random(9000 + i);
  const c = { p: 0, c1: 0, c3: 0, c4: 0, any: 0 };
  for (let j = 0; j < TRIALS; j++) {
    const res = trial(next, 6, 2, truth);
    const better = R(res, "P", "S") <= 0.95 ? "P" : "S";
    const c1 = R(res, "L", "S") <= 0.85, c3 = R(res, "L", "P") <= 1.0, c4 = R(res, better === "P" ? "LP" : "LS", better) <= 0.9;
    c.p += better === "P"; c.c1 += c1; c.c3 += c3; c.c4 += c4; c.any += c1 || c4;
  }
  row(name, ...["p", "c1", "c3", "c4", "any"].map((k) => pct(c[k] / TRIALS)));
});

console.log("\n## 4. The refusal mark: chance that at most 7 of the 36 limited sessions (L, LS, LP) meet a refusal, by the true rate (exact binomial)\n");
const choose = (n, k) => { let x = 1; for (let i = 1; i <= k; i++) x = (x * (n - k + i)) / i; return x; };
const atMost = (n, k, p) => { let s = 0; for (let i = 0; i <= k; i++) s += choose(n, i) * p ** i * (1 - p) ** (n - i); return s; };
head("true share of sessions with a refusal", "10%", "15%", "20%", "25%", "30%", "38%", "50%");
row("chance to pass (at most 7 of 36, which is 19.4%)", ...[0.1, 0.15, 0.2, 0.25, 0.3, 0.38, 0.5].map((p) => pct(atMost(36, 7, p))));
row("chance to pass a mark of at most 2 of 36 with the refusal cap used up (5.6%)", ...[0.1, 0.15, 0.2, 0.25, 0.3, 0.38, 0.5].map((p) => pct(atMost(36, 2, p))));
console.log("\nRule of three: 0 events in 36 sessions still allows a true rate of about " + pct(3 / 36) + " at 95% confidence; 0 in 12 allows about " + pct(3 / 12) + ".");
