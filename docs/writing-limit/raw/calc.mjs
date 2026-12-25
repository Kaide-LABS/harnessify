// Arithmetic behind docs/writing-limit/SPEC.md. Plain Node, no dependencies, no network, no model.
// usage: node docs/writing-limit/raw/calc.mjs > docs/writing-limit/raw/calc.txt
// Measured inputs come from docs/writing-limit/EVIDENCE.md. Every other input is a GUESS and is named as one.

import { SET, budgetOf, capOf, refuseLine, endLine } from "./rule.mjs";

const M = 1e6;
const PRICE = { output: 20, cacheWrite: 8, cacheRead: 0.2 }; // $ per million tokens, EVIDENCE.md (Opus-class, one-hour cache)
const SHARE = { pooled: 6.3, t5: 23.5, t6: 15.0 }; // percent of session cost that is written code, EVIDENCE.md
const READING = 35.0; // percent of session cost that is reading code, EVIDENCE.md
const GUESS = {
  laterRequests: 20, // requests that still carry a written token after it is written
  laterReads: 25, // requests of a later session that carry a token it has read
  context: 80000, // tokens re-read from the cache by one extra request
  tokensPerUnit: 1, // provider tokens per unit (guessed range 0.8 to 1.2)
  w1Tokens: 110, w2Tokens: 110, w3Tokens: 120, planCallTokens: 40,
  sendBackRequests: 6,
  session: { low: 1.0, mid: 1.5, high: 3.0 }, // $ per feature session, Opus-class
  retry: 1.1,
};
const usd = (x, d = 3) => `$${x.toFixed(d)}`;
const pct = (x, d = 1) => `${x.toFixed(d)}%`;
const n = (x) => Math.round(x).toLocaleString("en-US");
const row = (...c) => console.log(`| ${c.join(" | ")} |`);
const head = (...c) => { row(...c); row(...c.map(() => "---")); };

const written = PRICE.output + PRICE.cacheWrite + GUESS.laterRequests * PRICE.cacheRead; // $ per million written tokens
const carried = PRICE.cacheWrite + GUESS.laterRequests * PRICE.cacheRead; // text put into context, not generated
const read = PRICE.cacheWrite + GUESS.laterReads * PRICE.cacheRead;
const request = (GUESS.context * PRICE.cacheRead) / M;
console.log("## 1. Prices per token\n");
console.log(`One written token: ${written} dollars per million (output ${PRICE.output} + cache write ${PRICE.cacheWrite} + ${GUESS.laterRequests} later cache reads, a guess).`);
console.log(`One token of message text added to the context: ${carried} dollars per million.`);
console.log(`One token read by a later session: ${read} dollars per million (cache write ${PRICE.cacheWrite} + ${GUESS.laterReads} cache reads, a guess).`);
console.log(`One extra request re-reading a context of ${n(GUESS.context)} tokens (a guess): ${usd(request)}.`);

// ---------- the budget rule (rule.mjs) ----------
console.log("\n## 2. The budget rule, worked\n");
console.log("cap = clamp(estimate x calibration factor, 300, ceiling of the kind). budget = max(300, max(0.50 x cap, min(0.75 x cap, 1125))).");
console.log("refuse line = budget + max(150, 0.30 x budget). end line = max(refuse line, min(cap, budget + 1500 + 0.20 x budget)).\n");
head("stated estimate", "kind", "cap", "budget (told)", "budget / estimate", "refuse line", "refuse line / estimate", "end line", "end line / estimate", "exception limit");
for (const [e, kind] of [[100, "fix"], [299, "fix"], [300, "feature"], [600, "feature"], [1000, "feature"], [1499, "feature"], [1500, "feature"], [2000, "feature"], [2250, "feature"], [3000, "feature"], [6000, "feature"], [9000, "feature"], [5000, "fix"], [12000, "new"], [40000, "new"]]) {
  const cap = capOf(e, kind), b = budgetOf(cap), l = refuseLine(b), end = endLine(cap, b);
  row(n(e), kind, n(cap), n(b), (b / e).toFixed(2), n(l), (l / e).toFixed(2), n(end), (end / e).toFixed(2), n(Math.max(cap, l)));
}
let mono = true;
for (let c = 300; c < 12000; c++) if (budgetOf(c + 1) < budgetOf(c) || refuseLine(budgetOf(c + 1)) < refuseLine(budgetOf(c))) mono = false;
console.log(`\nBudget and refuse line never fall when the cap rises by one unit, for every cap from 300 to 12,000: ${mono}.`);

console.log("\nThe most counted units an agent can land with no person involved, as a multiple of its first accepted estimate E (first cap):\n");
head("first cap E", "plain (refuse line)", "one replan at 1.5 x", "exception", "replan and exception", "unprojected shell batch, no send-back up to", "all 3 refusals used, mode accept");
for (const e of [1000, 1500, 3000, 6000]) {
  const b = budgetOf(e), l = refuseLine(b);
  const cap2 = Math.min(Math.round(e * SET.replanFactor), SET.ceilings.feature), l2 = Math.min(refuseLine(Math.min(budgetOf(cap2), e)), e);
  row(n(e), (l / e).toFixed(2), (l2 / e).toFixed(2), "1.00", "1.00", (endLine(e, b) / e).toFixed(2), "no bound (recorded)");
}

// ---------- direct saving ----------
console.log("\n## 3. Direct saving in the session that writes the code (percent of session cost)\n");
console.log("saving = written-code share x fraction of written code that the budget applies to x cut. The fraction 0.5 is a guess (half of written code is non-test code).\n");
head("work", "written-code share", "fraction limited", "cut 15% (mark M1)", "cut 35% (every task at the refuse line)", "cut 50% (every task at the told budget)");
for (const [name, s] of Object.entries(SHARE)) for (const f of [1, 0.5]) row(name, pct(s), f, pct(s * f * 0.15, 2), pct(s * f * 0.35, 2), pct(s * f * 0.5, 2));
console.log(`\nAt a cut of 10% (mark M4), half of written code limited: t6 ${pct(SHARE.t6 * 0.5 * 0.1, 2)}, t5 ${pct(SHARE.t5 * 0.5 * 0.1, 2)}, pooled ${pct(SHARE.pooled * 0.5 * 0.1, 2)}.`);
console.log("\nCut needed for a direct saving of 5 percent of session cost:\n");
head("work", "fraction limited", "cut needed");
for (const [name, s] of Object.entries(SHARE)) for (const f of [1, 0.5]) { const c = (5 / (s * f)) * 100; row(name, f, c > 100 ? "not reachable (above 100%)" : pct(c)); }
console.log("\nLater sessions (a guess on a guess): saving = reading share 35.0 x share of what is read that is limited code x cut.\n");
head("share of reads that is limited code (guess)", "cut 15%", "cut 35%", "cut 50%");
for (const f of [0.2, 0.5]) row(f, pct(READING * f * 0.15, 2), pct(READING * f * 0.35, 2), pct(READING * f * 0.5, 2));

// ---------- cost of the feature itself ----------
const w1 = (GUESS.w1Tokens * carried) / M;
const planChained = (GUESS.planCallTokens * written + GUESS.w2Tokens * carried) / M;
const planSeparate = planChained + request;
const refusal = (units) => (units * GUESS.tokensPerUnit * written) / M + request + (GUESS.w3Tokens * carried) / M;
const sendBack = (unitsRewritten) => GUESS.sendBackRequests * request + (unitsRewritten * written) / M;
console.log("\n## 4. What the feature itself costs per task (all token counts are guesses)\n");
head("step", "what is paid", "cost");
row("telling (W1)", `${GUESS.w1Tokens} tokens of context`, usd(w1, 4));
row("plan, chained to another command", `${GUESS.planCallTokens} written tokens + ${GUESS.w2Tokens} tokens of reply`, usd(planChained, 4));
row("plan, as a request of its own", "the same + one extra request", usd(planSeparate, 4));
for (const u of [500, 1000, 3000, 6000]) row(`one refused write of ${n(u)} units`, "the write is generated and stays in the conversation + one extra request + W3", usd(refusal(u), 3));
for (const u of [1500, 3000]) row(`one send-back, ${n(u)} units rewritten`, `${GUESS.sendBackRequests} extra requests + the rewrite`, usd(sendBack(u), 3));

console.log("\nSmallest estimate at which an obeyed budget repays the plan step and W1 (saving = cut x estimate x written price):\n");
head("cut actually achieved", "plan chained", "plan as its own request");
for (const cut of [0.15, 0.25, 0.35, 0.5]) row(pct(cut * 100, 0), n((planChained + w1) / ((cut * written) / M)), n((planSeparate + w1) / ((cut * written) / M)));

console.log("\nThe 6,000-unit example (unlimited size 6,000, budget 3,000):\n");
const U = 6000, B = 3000, allowed = (U * written) / M;
const routes = [
  ["told and obeyed", (B * written) / M],
  ["no limit (allowed)", allowed],
  ["refused once: 6,000 generated and refused, then 3,000 written", ((U + B) * written) / M + request],
  ["send-back, rewritten: 6,000 written, 3,000 rewritten, 6 requests", ((U + B) * written) / M + GUESS.sendBackRequests * request],
  ["send-back, edited: 6,000 written, 9,000 more of edit text, 6 requests", ((U + 9000) * written) / M + GUESS.sendBackRequests * request],
];
head("route", "cost of the code", "against no limit");
for (const [name, c] of routes) row(name, usd(c), `${c - allowed >= 0 ? "+" : "-"}${usd(Math.abs(c - allowed))}`);
for (const [label, plan] of [["its own request", planSeparate], ["chained", planChained]]) {
  const save = allowed - routes[0][1] - plan - w1, lose = routes[2][1] + plan + w1 - allowed;
  console.log(`\nPlan as ${label}: an obeyed budget saves ${usd(save)}; a task that meets one such refusal loses ${usd(lose)}. The feature breaks even when ${pct((100 * save) / (save + lose))} of tasks meet a refusal and the rest obey.`);
  for (const r of [0.1, 0.2, 0.3]) console.log(`  at a refusal rate of ${pct(r * 100, 0)}: net ${usd((1 - r) * save - r * lose)} per task`);
}
console.log("\nBreak-even share of tasks that meet one refusal, by the size of the refused write (plan chained). 'Complies' means the task still ends at the budget; 'full size' means it ends at its unlimited size, through an exception:\n");
head("refused write, units", "cost of the refusal", "break-even if the task then complies", "break-even if it then writes the full size");
{
  const save = allowed - routes[0][1] - planChained - w1;
  for (const u of [1000, 2000, 3000, 6000]) {
    const a = save / refusal(u), b = save / (save + refusal(u) + planChained + w1);
    row(n(u), usd(refusal(u)), a >= 1 ? "never loses" : pct(100 * a), pct(100 * b));
  }
}
const worst = refusal(1000) + 3 * refusal(3000) + sendBack(3000) + planSeparate + w1;
console.log(`\nWorst case allowed by the rules (one plan-first refusal of a 1,000-unit write, three refusals of 3,000 units each, one send-back with 3,000 units rewritten, plan as its own request): ${usd(worst, 2)} on top of the task, against a best saving of ${usd(allowed - routes[0][1] - planChained - w1)}.`);
console.log(`Full reads by later sessions needed to repay one send-back that removes 3,000 units: ${(sendBack(3000) / ((3000 * read) / M)).toFixed(1)}; to repay one refusal of 3,000 units that leads to 3,000 fewer units: ${(refusal(3000) / ((3000 * read) / M)).toFixed(1)}.`);

// ---------- reference runs ----------
console.log("\n## 5. Reference runs and calibration\n");
head("reference rate", "reference runs needed", "tasks until the factor first acts", "share of tasks with no limit");
for (const [rate, need] of [[5, 8], [10, 8], [10, 20]]) row(`1 in ${rate}`, need, need * rate, pct(100 / rate, 0));

// ---------- first test ----------
console.log("\n## 6. Price of the first test (estimate; list prices; per-session figures are guesses)\n");
const plan = (name, tasks, repeats, arms, pilot) => {
  const s = tasks * repeats * arms + pilot;
  const c = (k) => s * GUESS.session[k] * GUESS.retry;
  row(name, s, usd(c("low"), 2), usd(c("mid"), 2), usd(c("high"), 2), usd(c("low") / 2, 2), usd(c("mid") / 2, 2), usd(c("high") / 2, 2));
  return c;
};
head("design", "sessions", "Opus-class low", "middle", "high", "Sonnet-class low", "middle", "high");
plan("recommended: 6 tasks x 2 repeats x 5 arms + 4 pilot sessions", 6, 2, 5, 4);
plan("smaller: 6 tasks x 2 repeats x 4 arms (S, P, L, LS) + 4 pilot", 6, 2, 4, 4);
plan("larger: 8 tasks x 2 repeats x 5 arms + 4 pilot", 8, 2, 5, 4);
plan("the earlier design: 6 x 2 x 3 arms, no pilot", 6, 2, 3, 0);
console.log(`\nPer session: low ${usd(GUESS.session.low, 2)}, middle ${usd(GUESS.session.mid, 2)}, high ${usd(GUESS.session.high, 2)} (guesses; the measured mean of the eight mixed sessions is ${usd(5.54 / 8, 4)} and half of those were investigations). Retry factor ${GUESS.retry}. Sonnet-class is half because each of its three prices is half on the pricing page.`);
console.log(`Follow-up measurement (section 13 of the spec): 6 tasks x 2 trees x 2 repeats = 24 sessions: Opus-class ${usd(24 * GUESS.session.low * GUESS.retry, 2)} / ${usd(24 * GUESS.session.mid * GUESS.retry, 2)} / ${usd(24 * GUESS.session.high * GUESS.retry, 2)}.`);
console.log("Pairs needed to see a later-session saving, at 80% power, two-sided 5%, guessed spread of paired differences 30%: " + [5, 10, 15].map((e) => `${e}% effect: ${Math.ceil(((2.8 * 30) / e) ** 2)}`).join("; ") + ".");
