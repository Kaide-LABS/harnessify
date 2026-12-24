// The money side of docs/WRITING_LIMIT_SPEC.md, as arithmetic that can be rerun. A MODEL OF COST, not a measurement of a real session.
// usage: node cost.mjs
// Prices: list prices of claude-sonnet-5-5 in USD per million tokens as kstack bench/versus/lib/sessions.ts records them (price list of 2026-12-10).
const P = { input: 2, output: 10, cache_write: 2.5, cache_read: 0.1 };
const M = 1e6;
const usd = (x) => `$${x.toFixed(x < 0.1 ? 3 : 2)}`;
const pct = (x) => `${(100 * x).toFixed(1)}%`;

/** What one token of code costs when the agent writes it: produced as output, written to the cache on the next request, then read from the cache on each of `later` requests. */
const perWritten = (later) => P.output + P.cache_write + later * P.cache_read;
/** What one token of code costs when a later session reads it: written to the cache once, then read from the cache on each of `later` requests. */
const perRead = (later) => P.cache_write + later * P.cache_read;

// Sessions of plain Claude Code as kstack bench/versus/lib/estimate.ts guesses them (million tokens: cache write, output, cache read). GUESSES, not measured.
const SESSION = { small: [0.06, 0.015, 0.8], medium: [0.15, 0.045, 3], large: [0.3, 0.1, 9] };
const sessionCost = ([cw, out, cr]) => cw * P.cache_write + out * P.output + cr * P.cache_read;
// Reference solutions of the six bench/versus tasks, in units of counted code (raw/measures.txt).
const TASKS = [
  ["evjson", "change", "small", 388],
  ["perf", "change", "medium", 1363],
  ["paper", "change", "large", 5760],
  ["split", "new", "small", 1694],
  ["rooms", "new", "medium", 2956],
  ["sheet", "new", "large", 8988],
];
const G = {
  tokensPerUnit: 1.0, // provider tokens per unit: a guess (bytes / 4 gives 0.7 to 0.95; real tokenizers split code finer than that)
  agentOverReference: 1.3, // an agent's first version against a tidy reference: a guess
  churn: 1.3, // tokens produced per token that stays, because of rewrites and the old text an edit must quote: a guess
  testsPerCode: 1.0, // test code per unit of counted code (kstack history: median 1.27 in commits that have both)
  laterRequests: 20, // requests that follow the writing in the same session: a guess
};

console.log("## 1. What share of a session's cost is writing code? (model; every input is a guess)\n");
console.log(`Inputs: ${JSON.stringify(G)}`);
console.log(`One token of code written costs ${perWritten(G.laterRequests).toFixed(1)} dollars per million (output ${P.output} + cache write ${P.cache_write} + ${G.laterRequests} cache reads).\n`);
console.log("| task | kind | size | reference, units | session cost (guess) | output share of the cost | writing code + tests | counted code only | the most a 50% cut of counted code saves | a 25% cut |");
console.log("|---|---|---|---:|---:|---:|---:|---:|---:|---:|");
for (const [id, kind, size, ref] of TASKS) {
  const s = sessionCost(SESSION[size]);
  const code = (ref * G.tokensPerUnit * G.agentOverReference * G.churn * perWritten(G.laterRequests)) / M;
  const all = code * (1 + G.testsPerCode);
  console.log(`| ${id} | ${kind} | ${size} | ${ref} | ${usd(s)} | ${pct((SESSION[size][1] * P.output) / s)} | ${pct(all / s)} | ${pct(code / s)} | ${pct((0.5 * code) / s)} | ${pct((0.25 * code) / s)} |`);
}

console.log("\n## 2. What does one send-back for trimming cost, and when does it pay?\n");
const T = {
  requests: 6, // extra requests in a trimming round (think, edit, run the tests, answer): a guess
  context: 80_000, // tokens of context read from the cache on each of them: a guess
  rewrite: 0.6, // tokens produced, as a share of the code's size, to cut it down: a guess
  talk: 1500, // thinking and explaining in the round: a guess
  laterRequests: 25, // requests that follow a read in a later session: a guess
};
console.log(`Inputs: ${JSON.stringify(T)}`);
const trimCost = (size) => (T.requests * T.context * P.cache_read + (T.rewrite * size + T.talk) * (P.output + P.cache_write)) / M;
const readSaving = (excess) => (excess * perRead(T.laterRequests)) / M;
console.log(`A later session that reads the code in full pays ${perRead(T.laterRequests).toFixed(1)} dollars per million tokens of it.`);
console.log("In the session that does the trimming there is no saving at all: the long version stays in the conversation and is paid for until the end.\n");
console.log("| code as written, units | over the budget by | cost of the round | saved per later full read | full reads needed to break even |");
console.log("|---:|---:|---:|---:|---:|");
for (const [size, excess] of [[1000, 500], [3000, 500], [3000, 1500], [6000, 1000], [6000, 3000], [12000, 2000], [12000, 6000], [24000, 12000]]) {
  console.log(`| ${size} | ${excess} | ${usd(trimCost(size))} | ${usd(readSaving(excess))} | ${(trimCost(size) / readSaving(excess)).toFixed(1)} |`);
}
console.log("\nThe excess above which a send-back pays, as `a + b x budget`, by how many later full reads are expected:\n");
console.log("| later full reads expected | a (units) | b |");
console.log("|---:|---:|---:|");
for (const n of [3, 5, 10, 20, 50]) {
  // n * X * r = fixed + w * (rewrite * (B + X) + talk)  =>  X = (fixed + w * talk + w * rewrite * B) / (n * r - w * rewrite)
  const r = perRead(T.laterRequests);
  const w = P.output + P.cache_write;
  const fixed = T.requests * T.context * P.cache_read;
  const den = n * r - w * T.rewrite;
  console.log(den <= 0 ? `| ${n} | never pays | |` : `| ${n} | ${Math.round((fixed + w * T.talk) / den)} | ${((w * T.rewrite) / den).toFixed(2)} |`);
}

console.log("\n## 3. What the test costs (ESTIMATE, list prices, not a measurement)\n");
const plain = { small: sessionCost(SESSION.small), medium: sessionCost(SESSION.medium), large: sessionCost(SESSION.large) };
const minutes = { small: 5, medium: 12, large: 28 };
const tokens = (k) => SESSION[k].reduce((a, b) => a + b, 0);
function plan(name, mix, arms, repeats, models, followUp, extra) {
  // every arm costs about one plain session; limit arms add a guessed 15% for send-backs; a follow-up is one more small-to-medium session per run
  const perRun = (k) => plain[k] * 1.06 + (followUp ? (plain.small + plain.medium) / 2 : 0);
  const runs = Object.values(mix).reduce((a, b) => a + b, 0) * arms * repeats * models;
  const cost = Object.entries(mix).reduce((a, [k, n]) => a + n * perRun(k), 0) * arms * repeats * models * extra;
  const tok = Object.entries(mix).reduce((a, [k, n]) => a + n * (tokens(k) + (followUp ? (tokens("small") + tokens("medium")) / 2 : 0)), 0) * arms * repeats * models * extra;
  const hrs = (Object.entries(mix).reduce((a, [k, n]) => a + n * (minutes[k] + (followUp ? 8 : 0)), 0) * arms * repeats * models * extra) / 60;
  console.log(`| ${name} | ${runs} | ${tok.toFixed(0)} M | ${usd(cost / 2)} to ${usd(cost * 2)} (middle ${usd(cost)}) | ${hrs.toFixed(0)} | ${(hrs / 3).toFixed(0)} |`);
}
console.log("| test | runs | tokens, cache reads included | list price, half to twice the middle guess | machine hours, one at a time | hours with 3 at once |");
console.log("|---|---:|---:|---|---:|---:|");
plan("first test: 6 tasks (2 small, 2 medium, 2 large), 3 arms, 2 repeats, 1 model, no follow-up", { small: 2, medium: 2, large: 2 }, 3, 2, 1, false, 1.1);
plan("full test, main model: 30 tasks (10, 12, 8), 5 arms, 3 repeats, with follow-up", { small: 10, medium: 12, large: 8 }, 5, 3, 1, true, 1.1);
plan("full test, second model: 12 tasks (4, 5, 3), 3 arms, 2 repeats, with follow-up", { small: 4, medium: 5, large: 3 }, 3, 2, 1, true, 1.1);
console.log("\nThe factor 1.1 is for failed runs that are retried. Blind review and readability judging add a guessed 10 to 15 percent on top for the full test.");
console.log("With a model at Opus-class prices the dollar figures are about 2.5 times these (a guess from the example prices in docs/REDESIGN_PLAN.md on branch plan/redesign).");
