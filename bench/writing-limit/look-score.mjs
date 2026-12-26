// The verdict of the look, by the fixed rules of LOOK.md and nothing else. `node bench/writing-limit/look-score.mjs [FOLDER] [--json]`
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { HERE } from "./tasks.mjs";
import { JOBS, WAYS } from "./look.mjs";

const folder = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : join(HERE, "results/look");
const load = (dir) => readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
const all = load(folder);
const old = load(join(HERE, "results/paid")).filter((r) => r.phase === "run" && r.arm === "S" && r.valid);
const sum = (list) => list.reduce((a, b) => a + b, 0);
const geo = (list) => Math.exp(sum(list.map(Math.log)) / list.length);
const pick = (phase, task, arm) => all.filter((r) => r.phase === phase && r.task === task && r.arm === arm && !r.limited && r.valid).at(-1);
const MARK = { O: 0.85, W: 0.9, X: 0.9 };

// Section 2: what the three calls say.
const call = (n) => all.find((r) => r.id === `call-${n}-again` && r.valid) ?? all.find((r) => r.id === `call-${n}`);
const startOf = (r) => r.requests[0].input + r.requests[0].cache_write + r.requests[0].cache_read;
const ways = Object.keys(WAYS).filter((w) => w !== "O" || all.some((r) => r.arm === "O"));
const jobs = Object.keys(JOBS).filter((t) => ways.every((w) => pick("look", t, w)));
const decided = jobs.length === 6;

const cold = (r) => r.cost_usd + (r.requests[0].cache_read * (4 - 0.1)) / 1e6;
const VALUE = {
  cost: (r) => r.cost_usd, cost_cold: cold, output: (r) => r.tokens.output, thinking: (r) => r.tokens.thinking, output_without_thinking: (r) => r.tokens.output - r.tokens.thinking,
  cache_write: (r) => r.tokens.cache_write, cache_read: (r) => r.tokens.cache_read, requests: (r) => r.requests.length, code: (r) => r.measure.code_nc, test_units: (r) => r.measure.size.test.added, cases: (r) => r.tests?.cases ?? null, seconds: (r) => r.seconds,
};
const passes = (r) => r.checks.filter((c) => c.pass).map((c) => c.name);
const out = { jobs: jobs.length, decided, ways: {}, by_job: {} };
for (const w of ways) {
  const rows = jobs.map((t) => [t, pick("look", t, w), pick("look", t, "S")]);
  const o = (out.ways[w] = {});
  for (const [k, f] of Object.entries(VALUE)) {
    const pairs = rows.map(([, r, s]) => [f(r), f(s)]);
    o[k] = { sum: pairs.some(([a]) => a === null) ? null : sum(pairs.map(([a]) => a)), against_S: pairs.every(([a, b]) => a > 0 && b > 0) ? geo(pairs.map(([a, b]) => a / b)) : null };
  }
  if (w === "O") o.cost_with_start = { against_S: geo(rows.map(([t, r, s]) => (r.cost_usd + (pick("warm", t, "O").tokens.cache_write * 4) / 1e6) / s.cost_usd)) };
  o.failed_checks = rows.flatMap(([t, r]) => r.checks.filter((c) => !c.pass).map((c) => `${t}: ${c.label} ${c.name}`));
  o.new_failures = rows.flatMap(([t, r, s]) => {
    const good = new Set([s, ...old.filter((x) => x.task === t)].flatMap(passes));
    return r.checks.filter((c) => !c.pass && good.has(c.name)).map((c) => `${t}: ${c.label} ${c.name}`);
  });
  o.tests_removed_or_skipped = rows.flatMap(([t, r]) => {
    const why = [...r.measure.findings.filter((f) => /^tests-(removed|skipped)$/.test(f.id)).map((f) => f.id), ...(r.tests?.skipped > 0 ? [`${r.tests.skipped} skipped when run`] : [])];
    return why.map((x) => `${t}: ${x}`);
  });
  const has = (r) => r.measure.size.test.added > 0;
  o.without_tests = rows.filter(([, r, s]) => has(s) && !has(r)).map(([t]) => t);
  if (w !== "S") {
    o.money = o.cost.against_S <= MARK[w];
    o.quality = o.new_failures.length + o.tests_removed_or_skipped.length + o.without_tests.length === 0;
    o.passed = decided && o.money && o.quality;
    o.few_cases = o.cases.sum !== null && out.ways.S.cases.sum !== null && o.cases.sum < out.ways.S.cases.sum / 2;
  }
  for (const [t, r, s] of rows) (out.by_job[t] ??= {})[w] = { cost: r.cost_usd, against_S: r.cost_usd / s.cost_usd, cold: cold(r), output: r.tokens.output, thinking: r.tokens.thinking, cache_write: r.tokens.cache_write, cache_read: r.tokens.cache_read, first_read: r.requests[0].cache_read, first_write: r.requests[0].cache_write, requests: r.requests.length, code: r.measure.code_nc, test_units: r.measure.size.test.added, cases: r.tests?.cases ?? null, cases_failed: r.tests?.failed ?? null, checks: `${passes(r).length}/${r.checks.length}`, seconds: r.seconds, end: r.end };
}
const follows = [];
const { O, W, X } = out.ways;
if (!decided) follows.push("Fewer than six whole blocks: no verdict.");
else {
  if (!O) follows.push("Way O was not run: the number stays open.");
  else if (!O.passed) follows.push("O fails: number, countdown, guard and section 4 are dropped for good.");
  else follows.push("O passes: section 4 is opened, not yet proven.");
  const c3 = call(3);
  if (O?.passed && c3 && c3.requests[0].cache_read < startOf(c3) / 2 && O.cost_with_start.against_S > 0.85) follows.push("O with its start is above 0.85: section 4 only with few fixed steps of the number.");
  if (W.passed || X.passed) follows.push(`Low effort may be used for new code (section 5): way ${W.passed && X.passed ? (X.cost.against_S <= 0.95 * W.cost.against_S ? "X" : "W") : W.passed ? "W" : "X"}.`);
  if (O?.passed && (W.passed || X.passed)) follows.push(`The cheaper one goes first: ${["O", "W", "X"].filter((w) => out.ways[w].passed).sort((a, b) => out.ways[a].cost.against_S - out.ways[b].cost.against_S)[0]}.`);
  if (!X.quality || (W.passed && !X.passed)) follows.push("Text A in the command is replaced by the plain sentence.");
  if (!O?.passed && !W.passed && !X.passed) follows.push("None passes: medium effort with the plain sentence stays for new code.");
}
out.follows = follows;
out.calls = [1, 2, 3].map(call).filter(Boolean).map((r) => ({ id: r.id, total: r.total, start: startOf(r), first_read: r.requests[0].cache_read, first_write: r.requests[0].cache_write, dollars: r.cost_usd, said: r.last_message }));
out.money = Object.fromEntries(["call", "warm", "look"].map((p) => [p, sum(all.filter((r) => r.phase === p).map((r) => r.cost_usd))]));
out.money.all = sum(all.map((r) => r.cost_usd));
out.repeated = all.filter((r) => /-again|\.limited/.test(r.id) || !r.valid).map((r) => `${r.id}: ${r.valid ? "valid" : (r.canary?.why.join("; ") || r.said || r.end)}`);

if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 1));
else {
  const f = (x, d = 2) => (x === null || x === undefined ? "not known" : x.toFixed(d));
  const of = (o, k, d = 0) => `${o[k].sum === null ? "not known" : Number(o[k].sum.toFixed(d)).toLocaleString("en-US")} (${f(o[k].against_S)})`;
  console.log(`# Sums over ${jobs.length} jobs; in brackets the geometric mean against S\n\n| | ${ways.join(" | ")} |\n|---|${ways.map(() => "---:|").join("")}`);
  for (const [k, name, d] of [["cost", "dollars", 2], ["cost_cold", "dollars, cold start", 2], ["output", "output tokens"], ["thinking", "of it thinking"], ["output_without_thinking", "output without thinking"], ["cache_write", "cache writes"], ["cache_read", "cache reads"], ["requests", "requests"], ["code", "product code, units"], ["test_units", "test code, units"], ["cases", "test cases"], ["seconds", "seconds"]]) console.log(`| ${name} | ${ways.map((w) => of(out.ways[w], k, d)).join(" | ")} |`);
  if (O) console.log(`| O with its start, against S | | ${f(O.cost_with_start.against_S)} | | |`);
  console.log(`| failed checks (new ones) | ${ways.map((w) => `${out.ways[w].failed_checks.length} (${out.ways[w].new_failures.length})`).join(" | ")} |`);
  for (const w of ways) console.log(`\n${w}: ${w === "S" ? "the measure" : `money ${out.ways[w].money ? "passed" : "failed"} (${f(out.ways[w].cost.against_S, 3)}, mark ${MARK[w]}), quality ${out.ways[w].quality ? "passed" : "failed"}, ${!decided ? "NO VERDICT" : out.ways[w].passed ? "PASSED" : "FAILED"}${out.ways[w].few_cases ? "; fewer than half of the test cases of S" : ""}`}\n  failed: ${out.ways[w].failed_checks.join("; ") || "none"}\n  new failures: ${out.ways[w].new_failures.join("; ") || "none"}\n  tests removed or skipped: ${out.ways[w].tests_removed_or_skipped.join("; ") || "none"}; without tests: ${out.ways[w].without_tests.join(", ") || "none"}`);
  console.log("\n| job | way | dollars | against S | cold | output | thinking | writes | first request read / wrote | requests | code | tests | cases (failed) | checks | end |\n|---|---|" + "---:|".repeat(13));
  for (const [t, by] of Object.entries(out.by_job)) for (const [w, r] of Object.entries(by)) console.log(`| ${t} | ${w} | ${f(r.cost, 3)} | ${f(r.against_S)} | ${f(r.cold, 3)} | ${r.output} | ${r.thinking} | ${r.cache_write} | ${r.first_read} / ${r.first_write} | ${r.requests} | ${r.code} | ${r.test_units} | ${r.cases} (${r.cases_failed}) | ${r.checks} | ${r.end} |`);
  console.log(`\nCalls: ${JSON.stringify(out.calls, null, 1)}\nMoney: ${JSON.stringify(out.money)}\nRepeated or not valid: ${out.repeated.join("; ") || "none"}\n\nWhat follows:\n- ${follows.join("\n- ")}`);
}
