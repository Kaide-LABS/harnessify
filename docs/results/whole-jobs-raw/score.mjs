// node score.mjs   the figures of all counted runs, from runs/*.json. No model, no chance but the draw of jobs (fixed seed).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const DIR = process.env.RUNS ?? join(import.meta.dirname, "runs");
const all = readdirSync(DIR).filter((f) => /^run-.*\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")));
// only jobs that both sides did twice count; EARLY=1 shows all
const rows = all.filter((r) => ["with", "without"].every((s) => all.filter((x) => x.job === r.job && x.side === s).length === 2) || process.env.EARLY === "1");
const jobs = [...new Set(rows.map((r) => r.job))], SIDES = ["without", "with"];
const sum = (l, f) => l.reduce((n, x) => n + f(x), 0), mean = (l, f) => (l.length ? sum(l, f) / l.length : NaN);
const of = (side, job) => rows.filter((r) => r.side === side && (job === undefined || r.job === job));
const perRight = (l, f = (r) => r.cold) => sum(l, f) / sum(l, (r) => Number(r.right));
const change = (pick, f) => { const [a, b] = SIDES.map((s) => perRight(pick.flatMap((j) => of(s, j)), f)); return (b / a - 1) * 100; };
let seed = 20261227;
const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 2 ** 24;
const range = (f) => { const d = Array.from({ length: 10000 }, () => change(jobs.map(() => jobs[Math.floor(random() * jobs.length)]), f)).filter(Number.isFinite).sort((x, y) => x - y); return [d[Math.floor(d.length * 0.025)], d[Math.floor(d.length * 0.975)]]; };
const p = (n) => n === undefined || Number.isNaN(n) ? "n/a" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
console.log(`runs ${rows.length}, jobs ${jobs.length}`);
console.log("job          dollars without / with (change)      right   seconds without / with");
for (const j of jobs) { const [a, b] = SIDES.map((s) => of(s, j)); console.log(j.padEnd(12), mean(a, (r) => r.cold).toFixed(3), mean(b, (r) => r.cold).toFixed(3), p((mean(b, (r) => r.cold) / mean(a, (r) => r.cold) - 1) * 100).padStart(8), `  ${sum(a, (r) => +r.right)}/${a.length} ${sum(b, (r) => +r.right)}/${b.length}`, `  ${mean(a, (r) => r.seconds).toFixed(0)} ${mean(b, (r) => r.seconds).toFixed(0)}`); }
const right = SIDES.map((s) => sum(of(s), (r) => +r.right));
console.log(`right: ${right.join(" / ")} of ${of("with").length}`);
for (const [name, f] of [["MAIN: every first request priced as if nothing was stored", (r) => r.cold], ["as paid", (r) => r.usd], ["the same as MAIN, stored for an hour", (r) => r.cold + r.hour + r.warm * (3 / 4.8)]]) {
  const [lo, hi] = range(f);
  console.log(`${name}: dollars per job done right ${SIDES.map((s) => perRight(of(s), f).toFixed(4)).join(" -> ")}, change ${p(change(jobs, f))} (${p(lo)} to ${p(hi)})`);
}
const main = change(jobs, (r) => r.cold);
console.log(`RESULT: ${main <= -15 && right[1] >= right[0] ? "SAVES" : main >= 5 ? "COSTS MORE" : "UNCLEAR"}`);
console.log("\nmean of a run".padEnd(34), "without", "with");
const show = (name, f, d = 1) => console.log(name.padEnd(34), ...SIDES.map((s) => mean(of(s), f).toFixed(d).padStart(9)));
const opus = (k) => (r) => sum(Object.entries(r.tokens), ([m, t]) => (/opus/.test(m) ? t[k] : 0));
show("dollars, Claude Code (Opus)", (r) => sum(Object.entries(r.models), ([m, u]) => (/haiku/.test(m) ? 0 : u)), 4);
show("dollars, Haiku in Claude Code", (r) => sum(Object.entries(r.models), ([m, u]) => (/haiku/.test(m) ? u : 0)), 4);
show("dollars, Haiku in the search", (r) => r.scout.usd, 4);
show("dollars, first request made cold", (r) => r.warm, 4);
for (const k of ["input", "written", "read", "output", "thinking"]) show(`tokens ${k}`, opus(k), 0);
show("requests", (r) => r.requests); show("seconds", (r) => r.seconds); show("find", (r) => r.finds); show("get", (r) => r.gets);
show("own searches, before an answer", (r) => r.searchesBefore); show("own searches, after an answer", (r) => r.searchesAfter); show("reading calls after an answer", (r) => r.readsAfter); show("files read after an answer", (r) => r.filesAfter); show("helpers", (r) => r.helpers);
const w = of("with");
console.log(`used the search at all: ${w.filter((r) => r.finds > 0).length} of ${w.length}; at most three own searches after an answer: ${w.filter((r) => r.finds > 0 && r.searchesAfter <= 3).length} of ${w.filter((r) => r.finds > 0).length}`);
console.log("\nwhere the money goes, cents a run".padEnd(34), "without", "with", "difference");
const kinds = [...new Set(rows.flatMap((r) => Object.keys(r.money)))];
const groups = { "fixed start (prompt, tools, project)": ["store start", "carry start"], "answers of the search": ["store find", "carry find", "write find"], "own searching": ["store search", "carry search", "write search"], "reading files": ["store read", "carry read", "write read"], "running tests and commands": ["store run", "carry run", "write run"], "writing changes": ["store edit", "carry edit", "write edit"], thinking: ["write thinking"], "text to the person": ["write text"] };
const rest = kinds.filter((k) => !Object.values(groups).flat().includes(k));
groups["its own words, kept and read again"] = rest.filter((k) => /own/.test(k)); groups.other = rest.filter((k) => !/own/.test(k));
for (const [g, ks] of Object.entries(groups)) { const [a, b] = SIDES.map((s) => 100 * mean(of(s), (r) => sum(ks, (k) => r.money[k] ?? 0))); console.log(g.padEnd(38), a.toFixed(2).padStart(7), b.toFixed(2).padStart(7), (b - a).toFixed(2).padStart(7)); }
console.log("Haiku in the search".padEnd(38), "   0.00", (100 * mean(w, (r) => r.scout.usd)).toFixed(2).padStart(7));
const first = (s) => mean(of(s), (r) => { const q = r.perRequest.find((x) => x.chain === "main"); return q.input + q.w5 + q.w1 + q.read; });
console.log(`\nfirst request, tokens: ${SIDES.map((s) => first(s).toFixed(0)).join(" / ")}; index built before, seconds: ${jobs.map((j) => `${j} ${mean(of("with", j), (r) => r.index?.seconds ?? 0).toFixed(1)}`).join(", ")}`);
console.log("\nrun".padEnd(28), "paid", "cold", "right", "sec", "req", "find", "before", "after", "reads");
for (const r of rows.sort((x, y) => x.id.localeCompare(y.id))) console.log(r.id.padEnd(27), r.usd.toFixed(3), r.cold.toFixed(3), r.right ? "yes" : "NO ", String(r.seconds).padStart(6), String(r.requests).padStart(3), String(r.finds).padStart(3), String(r.searchesBefore).padStart(4), String(r.searchesAfter).padStart(5), String(r.readsAfter).padStart(5), r.failed.join("; ").slice(0, 80));
