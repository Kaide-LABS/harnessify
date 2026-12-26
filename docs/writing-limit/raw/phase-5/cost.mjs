// What the texts of the limit cost and from which size of task they can pay for themselves. Prices and guesses are those of SPEC.md 2.1; tokens are ESTIMATED as
// characters / 4, because no tokenizer may be asked (for a dearer one: `node --no-warnings cost.mjs 3.3`). No model is called.
import { DEFAULTS, newTask } from "../../../../src/limit/state.ts";
import { capOf, judge, plan, rule } from "../../../../src/limit/budget.ts";
import { weigh } from "../../../../src/limit/measure.ts";
import * as text from "../../../../src/limit/text.ts";

const PER = Number(process.argv[2] ?? 4);
const READ = 12e-6; // dollars for a token put into the conversation
const WRITTEN = 32e-6; // for a token the model writes
const REQUEST = 0.016; // for one more request
const tokens = (s) => Math.ceil(s.length / PER);
const t = newTask("t", DEFAULTS);
plan(t, 3000, "feature", "agent");
t.refusals = 1;
const code = Array.from({ length: 1000 }, (_, i) => `let v${i} = ${i};\n`).join("");
const w = weigh({ changes: [{ path: "src/one.ts", old: null, now: { text: code, bytes: 1 } }], notes: [] });
const back = judge(newTask("u", DEFAULTS), { measure: w.measure, evidence: w.evidence, notes: [], at: "", fetched: 0 }, false).message;
const CALL = 'Bash {"command":"hfy-limit plan --units 3000 --kind feature","description":"State the size plan"}';
const T = {
  "first text (W1), once in a session": tokens(text.w1(DEFAULTS)),
  "the plan, written by the agent": tokens(CALL) + 20,
  "reply to the plan (W2)": tokens(text.w2(t, true)),
  "refused write (W3)": tokens(text.w3(t, 2500, 900)),
  "request for a plan (W4)": tokens(text.w4(DEFAULTS)),
  "send-back (W6s)": tokens(back),
  "after compaction (W1c and W1)": tokens(text.w1c(t)) + tokens(text.w1(DEFAULTS)),
};
for (const [k, n] of Object.entries(T)) console.log(`${String(n).padStart(4)} tokens  ${k}`);
const [w1, call, w2] = Object.values(T);
const small = w1 * READ;
const beside = small + call * WRITTEN + w2 * READ;
const alone = beside + REQUEST;
console.log(`\nsmall task: ${w1} tokens, $${small.toFixed(4)}; task with a plan: ${w1 + call + w2} tokens, $${beside.toFixed(4)} beside another call, $${alone.toFixed(4)} as a request of its own`);

/** The most a budget can save: what lies between the estimate and the budget, if the agent keeps to it and would else have written its estimate. */
const saves = (n) => (n - rule(capOf(n, "feature", DEFAULTS), DEFAULTS).budget) * WRITTEN;
const from = (cost, part) => Array.from({ length: 11_700 }, (_, i) => i + 300).find((n) => saves(n) * part >= cost);
console.log("\nsize of task from which the texts can pay (units):");
for (const part of [1, 0.5, 0.25]) console.log(`  if ${part * 100} % of the possible cut is reached: ${from(beside, part)} beside another call, ${from((beside + alone) / 2, part)} half and half, ${from(alone, part)} as its own request`);
console.log("\n size   budget   can save   plan alone costs");
for (const n of [300, 700, 1000, 1500, 2000, 3000, 6000]) console.log(`${String(n).padStart(5)} ${String(rule(capOf(n, "feature", DEFAULTS), DEFAULTS).budget).padStart(7)}    $${saves(n).toFixed(4)}    $${alone.toFixed(4)}`);
console.log(`\nthe first text pays if one session in ${Math.floor((saves(3000) - alone) / small)} builds something of 3,000 units and keeps to its budget`);
