// The scorer for docs/TEST_PLAN.md section 3.1. Works on any question file in the kstack / evals-v1 format. No model calls.
//
//   node --no-warnings bench/score.ts --questions evals/v1/practice.json --root express=/repos/express --root mizan=/repos/mizan ... \
//        [--kstack /path/to/kstack] [--engines hfy,grep,lexical] [--negatives bench/negatives.json] [--detail] [--json out.json]
//
// Definitions, all taken from the plan's text:
//   found        at least half the lines of a required range are in the pack
//   recall       found required ranges / all required ranges, over all questions
//   precision    pack tokens inside a required range or within 10 lines of one / all pack tokens, over all questions
//   file recall  a question counts at k if one of its required files is among the first k HITS (not k distinct files)
//   code only    kinds "spec-artifact" (answer is prose) and "not-in-repo" (no answer) are left out
// Every engine is asked for the same number of hits (--k, default 100). Baselines (grep, lexical) are KStack's own engines; their hits are packed
// in rank order until the budget is full, and the cost of a range is counted by the same function for every engine.
// Questions with an empty "expect" are the not-found questions: they only count for the "no strong match" flag of
// older versions (--src). This version gives no such verdict, so the measure is reported as removed, never as passed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export interface Expect { path: string; startLine: number; endLine: number }
export interface Question { id: string; repo: string; kind: string; query: string; expect: Expect[] }
export interface Range { path: string; start: number; end: number }
export interface Packed { ranges: Range[]; used: number; weak?: boolean }
export const BUDGETS = [2000, 4000, 8000, 16000];
export const KS = [5, 10, 20];

/** Lines as every engine counts them. */
export function toLines(text: string): string[] {
  const l = text.split(/\r?\n/);
  if (l[l.length - 1] === "") l.pop();
  return l;
}
/** Tokens of one line as the plan's estimate counts them: characters / 4, with its newline. */
export const lineTokens = (s: string): number => (s.length + 1) / 4;

export function isFound(e: Expect, pack: readonly Range[]): boolean {
  let n = 0;
  for (let l = e.startLine; l <= e.endLine; l++) if (pack.some((r) => r.path === e.path && r.start <= l && l <= r.end)) n++;
  return n * 2 >= e.endLine - e.startLine + 1;
}

export function precisionOf(expect: readonly Expect[], pack: readonly Range[], linesOf: (path: string) => string[]): { good: number; all: number } {
  let good = 0;
  let all = 0;
  const seen = new Set<string>();
  for (const r of pack) {
    const lines = linesOf(r.path);
    for (let l = r.start; l <= r.end; l++) {
      if (seen.has(`${r.path}:${l}`)) continue;
      seen.add(`${r.path}:${l}`);
      const t = lineTokens(lines[l - 1] ?? "");
      all += t;
      if (expect.some((e) => e.path === r.path && l >= e.startLine - 10 && l <= e.endLine + 10)) good += t;
    }
  }
  return { good, all };
}

/** Plan 3.1: is a required file among the first k HITS? */
export function fileHitAt(expect: readonly Expect[], hits: readonly Range[], k: number): boolean {
  const files = new Set(hits.slice(0, k).map((h) => h.path));
  return expect.some((e) => files.has(e.path));
}

/** Rank order, whole hits, until the budget is full. How the baselines become packs. */
export function packRanked(hits: readonly Range[], budget: number, linesOf: (path: string) => string[]): Range[] {
  const out: Range[] = [];
  let used = 0;
  for (const h of hits) {
    const lines = linesOf(h.path);
    const end = Math.min(h.end, lines.length);
    if (h.start < 1 || end < h.start) continue;
    let cost = 24;
    for (let l = h.start; l <= end; l++) cost += lineTokens(lines[l - 1] as string) + (String(l).length + 2) / 4; // header and gutters, as rendered
    if (used + cost > budget) continue;
    used += cost;
    out.push({ path: h.path, start: h.start, end });
  }
  return out;
}

export interface Row { n: number; ranges: number; found: number[]; any: number[]; good: number[]; all: number[]; file: number[]; fileShare: number[]; /** Null: this version gives no verdict. */ weak: number | null; usedMedian: number[]; usedMean: number[]; perQuery: Record<string, unknown>[] }

export function scoreSet(qs: readonly Question[], hitsOf: (q: Question) => Range[], packOf: (q: Question, b: number) => { ranges: Range[]; weak?: boolean | undefined }, linesOf: (repo: string, path: string) => string[]): Row {
  const z = (): number[] => BUDGETS.map(() => 0);
  const r: Row = { n: qs.length, ranges: 0, found: z(), any: z(), good: z(), all: z(), file: KS.map(() => 0), fileShare: KS.map(() => 0), weak: 0, usedMedian: z(), usedMean: z(), perQuery: [] };
  const used: number[][] = BUDGETS.map(() => []);
  for (const q of qs) {
    const hits = hitsOf(q);
    const lo = (p: string): string[] => linesOf(q.repo, p);
    const files = [...new Set(q.expect.map((e) => e.path))];
    KS.forEach((k, i) => {
      if (fileHitAt(q.expect, hits, k)) r.file[i]!++;
      const have = new Set(hits.slice(0, k).map((h) => h.path));
      r.fileShare[i]! += files.filter((f) => have.has(f)).length / files.length;
    });
    r.ranges += q.expect.length;
    const row: Record<string, unknown> = { id: q.id, repo: q.repo, kind: q.kind, ranges: q.expect.length, file10: fileHitAt(q.expect, hits, 10) };
    BUDGETS.forEach((b, i) => {
      const p = packOf(q, b);
      const ok = q.expect.map((e) => isFound(e, p.ranges));
      const f = ok.filter(Boolean).length;
      r.found[i]! += f;
      if (f > 0) r.any[i]!++;
      const pr = precisionOf(q.expect, p.ranges, lo);
      r.good[i]! += pr.good;
      r.all[i]! += pr.all;
      used[i]!.push(pr.all);
      if (b === 8000) {
        if (p.weak === undefined) r.weak = null;
        else if (p.weak && r.weak !== null) r.weak++;
        Object.assign(row, { intent: (p as { intent?: string }).intent, found8k: f, missed8k: q.expect.filter((_, j) => !ok[j]).map((e) => `${e.path}:${e.startLine}-${e.endLine}`), good8k: Math.round(pr.good), tokens8k: Math.round(pr.all), weak: p.weak });
      }
    });
    r.perQuery.push(row);
  }
  used.forEach((u, i) => { u.sort((a, b) => a - b); r.usedMedian[i] = u.length === 0 ? 0 : (u[Math.floor(u.length / 2)] as number); r.usedMean[i] = u.reduce((a, b) => a + b, 0) / Math.max(1, u.length); });
  return r;
}

const pct = (x: number): string => (100 * x).toFixed(1);
export const HEAD = "| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|";
export const renderRow = (name: string, r: Row): string =>
  `| ${name} | ${r.found.map((f) => pct(f / Math.max(1, r.ranges))).join(" | ")} | ${pct(r.good[2]! / (r.all[2]! || 1))} | ${r.file.map((f) => pct(f / Math.max(1, r.n))).join(" | ")} | ${Math.round(r.usedMedian[2]!)} (${Math.round(r.usedMean[2]!)}) | ${name === "hfy" ? r.weak === null ? "removed" : `${r.weak}/${r.n}` : "-"} |`;

// ---- loading and engines ----------------------------------------------------------------------------------------------------------

export class Bench {
  readonly roots: Record<string, string>;
  readonly k: number;
  readonly dbDir: string;
  private readonly lines = new Map<string, string[]>();
  private readonly ixs = new Map<string, any>();
  private mod: any;
  readonly src: string;
  constructor(roots: Record<string, string>, k: number, dbDir: string, src: string) {
    this.roots = roots; this.k = k; this.dbDir = dbDir; this.src = src;
    mkdirSync(dbDir, { recursive: true });
  }
  async init(): Promise<void> {
    const at = (f: string): string => pathToFileURL(`${this.src}/${f}`).href;
    this.mod = { ...(await import(at("index.ts"))), ...(await import(at("search.ts"))), ...(await import(at("pack.ts"))) };
  }
  linesOf = (repo: string, path: string): string[] => {
    const key = `${repo}:${path}`;
    let l = this.lines.get(key);
    if (l === undefined) {
      try { l = toLines(readFileSync(`${this.roots[repo]}/${path}`, "utf8")); } catch { l = []; }
      this.lines.set(key, l);
    }
    return l;
  };
  index(repo: string): any {
    let ix = this.ixs.get(repo);
    if (ix === undefined) {
      ix = new this.mod.HfyIndex(this.roots[repo], `${this.dbDir}/${repo}.db`);
      ix.update();
      this.ixs.set(repo, ix);
    }
    return ix;
  }
  private last: { key: string; r: any } = { key: "", r: null };
  /** One search per question and weights; packs of several budgets are cut from it. */
  private search(q: { repo: string; query: string }, cfg: Record<string, unknown>): any {
    const key = `${q.repo}|${q.query}|${JSON.stringify([cfg.weights, cfg.plain, cfg.grep])}`;
    if (this.last.key !== key) this.last = { key, r: this.mod.searchIndex(this.index(q.repo), q.query, { ...cfg, k: this.k }) };
    return this.last.r;
  }
  result(q: { repo: string; query: string }, cfg: Record<string, unknown> = {}): any {
    return this.search(q, cfg);
  }
  hits(q: Question, cfg: Record<string, unknown> = {}): Range[] {
    return this.search(q, cfg).hits.map((h: any) => ({ path: h.path, start: h.start, end: h.end }));
  }
  pack(q: { repo: string; query: string }, budget: number, cfg: Record<string, unknown> = {}): { ranges: Range[]; weak: boolean | undefined; raw: any; intent: string } {
    const p = this.mod.buildPack(this.index(q.repo), q.query, { ...cfg, budget, save: false, search: this.search(q, cfg) });
    return { ranges: p.items.map((i: any) => ({ path: i.path, start: i.start, end: i.end })), weak: p.weak, raw: p, intent: p.search?.intent ?? "" };
  }
  score(qs: readonly Question[], cfg: Record<string, unknown> = {}): Row {
    return scoreSet(qs, (q) => this.hits(q, cfg), (q, b) => this.pack(q, b, cfg), this.linesOf);
  }
  scoreHits(qs: readonly Question[], hits: Record<string, Range[]>): Row {
    return scoreSet(qs, (q) => hits[q.id] ?? [], (q, b) => ({ ranges: packRanked(hits[q.id] ?? [], b, (p) => this.linesOf(q.repo, p)), weak: false }), this.linesOf);
  }
}

/** KStack's own engines, `k` hits each, four questions at a time. Cached by engine, repo directory, k and question text. */
export async function baselineHits(kstack: string, engines: readonly string[], qs: readonly Question[], roots: Record<string, string>, k: number, cacheFile: string): Promise<Record<string, Record<string, Range[]>>> {
  const cache: Record<string, Range[]> = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
  const key = (e: string, q: Question): string => `${e}|${roots[q.repo]}|${k}|${q.query}`;
  const jobs = engines.flatMap((e) => qs.filter((q) => cache[key(e, q)] === undefined).map((q) => ({ e, q })));
  if (jobs.length > 0) {
    const { GrepEngine, LexicalEngine } = await import(pathToFileURL(`${kstack}/src/code-index/engine.ts`).href);
    const lex: Record<string, any> = {};
    for (const r of new Set(jobs.filter((j) => j.e === "lexical").map((j) => j.q.repo))) { lex[r] = new LexicalEngine(roots[r], { refreshOnSearch: false }); await lex[r].refresh(); }
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let j = jobs.shift(); j !== undefined; j = jobs.shift()) {
        const en = j.e === "grep" ? new GrepEngine(roots[j.q.repo]) : lex[j.q.repo];
        cache[key(j.e, j.q)] = (await en.search(j.q.query, { k })).hits.map((h: any) => ({ path: h.path, start: h.startLine, end: h.endLine }));
      }
    }));
    writeFileSync(cacheFile, JSON.stringify(cache));
  }
  return Object.fromEntries(engines.map((e) => [e, Object.fromEntries(qs.map((q) => [q.id, cache[key(e, q)] as Range[]]))]));
}

export function loadQuestions(files: readonly string[], roots: Record<string, string>): { qs: Question[]; skipped: string[] } {
  const all = files.flatMap((f) => (JSON.parse(readFileSync(f, "utf8")) as { queries: Question[] }).queries.map((q) => ({ ...q, kind: q.kind ?? "not-in-repo", expect: q.expect ?? [] })));
  return { qs: all.filter((q) => roots[q.repo] !== undefined), skipped: all.filter((q) => roots[q.repo] === undefined).map((q) => q.id) };
}
export const isCode = (q: Question): boolean => q.expect.length > 0 && q.kind !== "spec-artifact";

export function args(argv: readonly string[]): { one: (n: string, d: string) => string; many: (n: string) => string[]; has: (n: string) => boolean } {
  const many = (n: string): string[] => argv.flatMap((a, i) => (a === `--${n}` && argv[i + 1] !== undefined ? [argv[i + 1] as string] : []));
  return { many, one: (n, d) => many(n)[0] ?? d, has: (n) => argv.includes(`--${n}`) };
}
export const rootsFrom = (v: readonly string[]): Record<string, string> => Object.fromEntries(v.map((s) => [s.slice(0, s.indexOf("=")), resolve(s.slice(s.indexOf("=") + 1))]));

if (process.argv[1]?.endsWith("score.ts")) {
  const a = args(process.argv);
  const roots = rootsFrom(a.many("root"));
  const files = a.many("questions");
  if (files.length === 0 || Object.keys(roots).length === 0) { console.error("usage: score.ts --questions FILE --root repo=dir [--root ...] [--kstack DIR] [--engines hfy,grep,lexical] [--negatives FILE] [--cfg JSON] [--k 100] [--detail] [--json OUT]"); process.exit(2); }
  const { qs, skipped } = loadQuestions([...files, ...a.many("negatives")], roots);
  const kstack = a.one("kstack", "");
  const engines = a.one("engines", kstack === "" ? "hfy" : "hfy,grep,lexical").split(",");
  const k = Number(a.one("k", "100"));
  const cfg = JSON.parse(a.one("cfg", "{}")) as Record<string, unknown>;
  const dbDir = a.one("db", `${tmpdir()}/hfy-bench`);
  const b = new Bench(roots, k, dbDir, resolve(a.one("src", new URL("../src", import.meta.url).pathname)));
  await b.init();
  const pos = qs.filter((q) => q.expect.length > 0);
  const base = await baselineHits(kstack, engines.filter((e) => e !== "hfy"), pos, roots, k, a.one("cache", `${dbDir}/baselines.json`));
  if (skipped.length > 0) console.log(`skipped ${skipped.length} questions with no --root: ${[...new Set(skipped)].join(", ")}\n`);
  const out: Record<string, unknown> = {};
  const sets: [string, Question[]][] = [["code only", pos.filter(isCode)]];
  if (pos.some((q) => !isCode(q))) sets.push(["all questions with an answer", pos]);
  for (const [name, set] of sets) {
    if (set.length === 0) continue;
    console.log(`### ${files.map((f) => f.split("/").pop()).join(" + ")}, ${name}: ${set.length} questions, ${set.reduce((n, q) => n + q.expect.length, 0)} required ranges, ${k} hits per engine\n\n${HEAD}`);
    for (const e of engines) {
      const r = e === "hfy" ? b.score(set, cfg) : b.scoreHits(set, base[e]!);
      console.log(renderRow(e, r));
      out[`${name}/${e}`] = r;
    }
    console.log("");
  }
  const neg = qs.filter((q) => q.expect.length === 0);
  if (neg.length > 0 && engines.includes("hfy")) {
    const res = neg.map((q) => ({ id: q.id, weak: b.pack(q, 8000, cfg).weak }));
    if (res.every((x) => x.weak === undefined)) {
      console.log(`not-found measure: REMOVED (this version gives no verdict on whether a thing exists). ${neg.length} not-found question${neg.length === 1 ? "" : "s"} not scored; this is not a pass.`);
      out.notFound = "removed";
    } else {
      const f = res.filter((x) => x.weak).length;
      console.log(`not-found questions flagged NO STRONG MATCH: ${f}/${neg.length} (${pct(f / neg.length)}%). Not flagged: ${res.filter((x) => !x.weak).map((x) => x.id).join(", ") || "none"}`);
      out.notFound = res;
    }
  }
  if (a.has("detail")) for (const p of (out["code only/hfy"] as Row).perQuery) console.log(JSON.stringify(p));
  if (a.one("json", "") !== "") writeFileSync(a.one("json", ""), JSON.stringify(out, null, 1));
}
