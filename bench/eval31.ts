// Plan 3.1: pack quality against the labelled answer key. No model calls.
//   node --no-warnings bench/eval31.ts --set dev|heldout [--cfg '{"ratio":0.3}'] [--json out.json]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { HfyIndex } from "../src/index.ts";
import { buildPack, PACK_DEFAULTS } from "../src/pack.ts";
import { searchIndex } from "../src/search.ts";
import { estimateTokens } from "../src/pack.ts";
import { splitLines } from "../src/hash.ts";

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
export const KSTACK = arg("kstack", "/home/user/kstack");
const WORK = arg("work", "/home/user/work");
const SNAPS = `${WORK}/snaps`;
const REPOS: Record<string, string> = { osa: `${SNAPS}/osa`, hms: `${SNAPS}/hms`, "osa-clean": `${SNAPS}/osa-clean` };
export const BUDGETS = [2000, 4000, 8000, 16000];

interface Expect { path: string; startLine: number; endLine: number }
interface Q { id: string; repo: string; kind: string; query: string; expect: Expect[] }
type R = { path: string; start: number; end: number };

export function loadQueries(set: string): Q[] {
  const dev = (JSON.parse(readFileSync(`${KSTACK}/evals/code-search/queries.json`, "utf8")) as { queries: Q[] }).queries.filter((q) => REPOS[q.repo] !== undefined);
  const held = (JSON.parse(readFileSync(`${KSTACK}/evals/code-search/queries-heldout.json`, "utf8")) as { queries: Q[] }).queries;
  return set === "dev" ? dev : held;
}
export function loadNegatives(): { id: string; repo: string; query: string }[] {
  return (JSON.parse(readFileSync(new URL("./negatives.json", import.meta.url), "utf8")) as { queries: { id: string; repo: string; query: string }[] }).queries;
}

const indexes = new Map<string, HfyIndex>();
export function indexFor(repo: string): HfyIndex {
  let ix = indexes.get(repo);
  if (ix === undefined) {
    mkdirSync(`${WORK}/db`, { recursive: true });
    ix = new HfyIndex(REPOS[repo] as string, `${WORK}/db/${repo}.db`);
    ix.update();
    indexes.set(repo, ix);
  }
  return ix;
}

const lineCache = new Map<string, string[]>();
function liveLines(repo: string, path: string): string[] {
  const k = `${repo}:${path}`;
  let l = lineCache.get(k);
  if (l === undefined) {
    try { l = splitLines(readFileSync(`${REPOS[repo]}/${path}`, "utf8")); } catch { l = []; }
    lineCache.set(k, l);
  }
  return l;
}

/** A required range is found if at least half its lines are inside the pack's ranges. */
function found(e: Expect, pack: R[]): boolean {
  let n = 0;
  for (let l = e.startLine; l <= e.endLine; l++) if (pack.some((r) => r.path === e.path && r.start <= l && l <= r.end)) n++;
  return n * 2 >= e.endLine - e.startLine + 1;
}

/** Share of pack tokens inside a required range or within 10 lines of one. */
function precision(repo: string, q: Q, pack: R[]): { good: number; all: number } {
  let good = 0;
  let all = 0;
  for (const r of pack) {
    const lines = liveLines(repo, r.path);
    for (let l = r.start; l <= r.end; l++) {
      const t = estimateTokens(lines[l - 1] ?? "") + 0.25;
      all += t;
      if (q.expect.some((e) => e.path === r.path && l >= e.startLine - 10 && l <= e.endLine + 10)) good += t;
    }
  }
  return { good, all };
}

function distinctFiles(paths: string[], k: number): string[] {
  const out: string[] = [];
  for (const p of paths) { if (!out.includes(p)) out.push(p); if (out.length >= k) break; }
  return out;
}

interface Row { rangeAll: number[]; rangeAny: number[]; prec: { good: number; all: number }[]; fileK: Record<number, number>; fileAll: Record<number, number> }

/** Packs a ranked hit list the plain way: in rank order, each hit's own range, until the budget is full. */
function packRanked(repo: string, hits: R[], budget: number): R[] {
  const out: R[] = [];
  let used = 0;
  for (const h of hits) {
    const lines = liveLines(repo, h.path);
    const end = Math.min(h.end, lines.length);
    if (h.start < 1 || end < h.start) continue;
    const cost = 14 + estimateTokens(lines.slice(h.start - 1, end).join("\n"));
    if (used + cost > budget) continue;
    used += cost;
    out.push({ path: h.path, start: h.start, end });
  }
  return out;
}

function scoreEngine(qs: Q[], getHits: (q: Q) => R[], getPack: (q: Q, budget: number) => R[]): Row {
  const row: Row = { rangeAll: [], rangeAny: [], prec: [], fileK: { 5: 0, 10: 0, 20: 0 }, fileAll: { 5: 0, 10: 0, 20: 0 } };
  let nExpected = 0;
  const foundAtB = BUDGETS.map(() => 0);
  const anyAtB = BUDGETS.map(() => 0);
  const precAtB = BUDGETS.map(() => ({ good: 0, all: 0 }));
  for (const q of qs) {
    const hits = getHits(q);
    for (const k of [5, 10, 20]) {
      const files = distinctFiles(hits.map((h) => h.path), k);
      const exp = [...new Set(q.expect.map((e) => e.path))];
      if (exp.some((p) => files.includes(p))) row.fileK[k]!++;
      row.fileAll[k]! += exp.filter((p) => files.includes(p)).length / exp.length;
    }
    nExpected += q.expect.length;
    BUDGETS.forEach((b, i) => {
      const pk = getPack(q, b);
      const f = q.expect.filter((e) => found(e, pk)).length;
      foundAtB[i]! += f;
      if (f > 0) anyAtB[i]!++;
      const p = precision(q.repo, q, pk);
      precAtB[i]!.good += p.good;
      precAtB[i]!.all += p.all;
    });
  }
  row.rangeAll = foundAtB.map((f) => f / nExpected);
  row.rangeAny = anyAtB.map((f) => f / qs.length);
  row.prec = precAtB;
  for (const k of [5, 10, 20]) { row.fileK[k] = row.fileK[k]! / qs.length; row.fileAll[k] = row.fileAll[k]! / qs.length; }
  return row;
}

export function evalMine(qs: Q[], cfg: Record<string, unknown>): Row & { packs: Map<string, number> } {
  const hitCache = new Map<string, R[]>();
  const packCache = new Map<string, R[]>();
  const search = (q: Q): R[] => {
    if (!hitCache.has(q.id)) {
      const r = searchIndex(indexFor(q.repo), q.query, { k: 60, grep: cfg.grep !== false, ...(cfg.weights !== undefined ? { weights: cfg.weights as object } : {}) });
      hitCache.set(q.id, r.hits.map((h) => ({ path: h.path, start: h.start, end: h.end })));
    }
    return hitCache.get(q.id) as R[];
  };
  const row = scoreEngine(qs, search, (q, b) => {
    const key = `${q.id}:${b}`;
    if (!packCache.has(key)) {
      const p = buildPack(indexFor(q.repo), q.query, { budget: b, grep: cfg.grep !== false, save: false, ...(cfg.weights !== undefined ? { weights: cfg.weights as object } : {}), ...(cfg.ratio !== undefined ? { ratio: cfg.ratio as number } : {}), ...(cfg.maxRanges !== undefined ? { maxRanges: cfg.maxRanges as number } : {}), ...(cfg.maxLines !== undefined ? { maxLines: cfg.maxLines as number } : {}) });
      packCache.set(key, p.items.map((i) => ({ path: i.path, start: i.start, end: i.end })));
    }
    return packCache.get(key) as R[];
  });
  const sizes = new Map<string, number>();
  return { ...row, packs: sizes };
}

export function evalBaseline(qs: Q[], hitsById: Record<string, { path: string; startLine: number; endLine: number }[]>): Row {
  const hits = (q: Q): R[] => (hitsById[q.id] ?? []).map((h) => ({ path: h.path, start: h.startLine, end: h.endLine }));
  return scoreEngine(qs, hits, (q, b) => packRanked(q.repo, hits(q), b));
}

/** Not-found test: how many negatives are flagged weak, and how many positives are flagged weak (false flags). */
export function flagTest(qs: Q[], negs: { id: string; repo: string; query: string }[]): { negFlagged: number; negN: number; posFlagged: number; posN: number; negMissed: string[] } {
  const weak = (repo: string, query: string): boolean => buildPack(indexFor(repo), query, { budget: 8000, save: false }).weak;
  const missed: string[] = [];
  let nf = 0;
  for (const n of negs.filter((x) => REPOS[x.repo] !== undefined)) if (weak(n.repo, n.query)) nf++; else missed.push(n.id);
  let pf = 0;
  for (const q of qs) if (weak(q.repo, q.query)) pf++;
  return { negFlagged: nf, negN: negs.filter((x) => REPOS[x.repo] !== undefined).length, posFlagged: pf, posN: qs.length, negMissed: missed };
}

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
export function tableRow(name: string, r: Row): string {
  return `| ${name} | ${r.rangeAll.map(pct).join(" | ")} | ${pct(r.fileK[5]!)} | ${pct(r.fileK[10]!)} | ${pct(r.fileK[20]!)} | ${pct(r.prec[2]!.good / (r.prec[2]!.all || 1))} |`;
}
export const TABLE_HEAD = "| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|";

if (process.argv[1]?.endsWith("eval31.ts")) {
  const set = arg("set", "dev");
  const cfg = JSON.parse(arg("cfg", "{}")) as Record<string, unknown>;
  const codeOnly = process.argv.includes("--code-only");
  const qs = loadQueries(set).filter((q) => !codeOnly || q.kind !== "spec-artifact");
  const base = JSON.parse(readFileSync(arg("baselines", `${WORK}/out/baselines.json`), "utf8")) as Record<string, Record<string, { path: string; startLine: number; endLine: number }[]>>;
  const mine = evalMine(qs, cfg);
  const grep = evalBaseline(qs, base.grep!);
  const lex = evalBaseline(qs, base.lexical!);
  const lines = [`### ${set} set${codeOnly ? ", code-only (spec-artifact queries removed)" : ""} (${qs.length} queries; repos: ${[...new Set(qs.map((q) => q.repo))].join(", ")}); cfg ${JSON.stringify(cfg)}`, "", TABLE_HEAD, tableRow("plain grep (KStack GrepEngine)", grep), tableRow("old KStack lexical index", lex), tableRow("**hfy index v2 + pack**", mine)];
  const any = (r: Row): string => r.rangeAny.map(pct).join(" | ");
  lines.push("", "Query-level range recall (at least one required range found), 2k/4k/8k/16k:", `- grep: ${any(grep)}`, `- old lexical: ${any(lex)}`, `- hfy: ${any(mine)}`);
  lines.push("", `File recall counted as the share of distinct required files found (not just any one), @5/@10/@20: grep ${[5, 10, 20].map((k) => pct(grep.fileAll[k]!)).join("/")}; lexical ${[5, 10, 20].map((k) => pct(lex.fileAll[k]!)).join("/")}; hfy ${[5, 10, 20].map((k) => pct(mine.fileAll[k]!)).join("/")}`);
  if (set === "dev") {
    const f = flagTest(qs, loadNegatives());
    lines.push("", `Not-found flag: ${f.negFlagged}/${f.negN} negative queries flagged NO STRONG MATCH (${pct(f.negFlagged / f.negN)}); missed: ${f.negMissed.join(", ") || "none"}. False flags on the ${f.posN} positive queries: ${f.posFlagged} (${pct(f.posFlagged / f.posN)}).`);
  } else {
    const f = flagTest(qs, []);
    lines.push("", `False 'no strong match' flags on the ${f.posN} held-out positive queries: ${f.posFlagged} (${pct(f.posFlagged / f.posN)}).`);
  }
  console.log(lines.join("\n"));
  const jp = arg("json", "");
  if (jp !== "") writeFileSync(jp, JSON.stringify({ set, cfg, mine, grep, lex }, null, 1));
}
