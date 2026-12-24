// Query side of index v2: four channels over the index (BM25 text, BM25 on symbol names, exact symbol table, concept expansion) plus an optional
// literal-text channel (git grep), fused by reciprocal-rank fusion. No channel scans every chunk and nothing sorts more than k rows:
//   BM25 channels:  SQLite FTS5 reads only the postings of the (<= MAX_TERMS) rarest query terms, and keeps the best k in a bounded sorter (ORDER BY..LIMIT).
//   symbol channel: b-tree lookups, O(log n) each.
//   grep channel:   linear in repository bytes by nature (a literal scan); it can be switched off, and latency is reported with and without it.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { HfyIndex } from "./index.ts";
import { queryTerms } from "./query-terms.ts";
import { expandConcepts, stem, tokenize } from "./tokenize.ts";
import { splitLines } from "./hash.ts";

export type Channel = "bm25" | "name" | "symbol" | "grep" | "concept";

export interface Weights {
  readonly bm25: number;
  readonly name: number;
  readonly symbol: number;
  readonly grep: number;
  readonly concept: number;
  readonly rrfK: number;
  readonly testPenalty: number;
}

export const DEFAULT_WEIGHTS: Weights = { bm25: 2, name: 1.5, symbol: 3, grep: 2, concept: 0.4, rrfK: 60, testPenalty: 0.35 };

export interface SearchOptions {
  /** Hits per channel and in the fused list. */
  readonly k?: number;
  readonly grep?: boolean;
  readonly weights?: Partial<Weights>;
}

export interface Hit {
  readonly chunkId: number;
  readonly path: string;
  readonly start: number;
  readonly end: number;
  readonly symbol: string | null;
  readonly fused: number;
  readonly ranks: Readonly<Partial<Record<Channel, number>>>;
}

export interface SearchResult {
  readonly hits: readonly Hit[];
  /** Query terms that occur nowhere in the index. */
  readonly notFound: readonly string[];
  /** Share of query terms that occur somewhere in the index (0..1). */
  readonly coverage: number;
  /** Idf-weighted share of query terms found in the best of the top 3 hits. */
  readonly topCover: number;
  /** An identifier in the query is defined exactly in the symbol table, or appears literally in the code (grep). */
  readonly exactIdentifier: boolean;
  readonly terms: readonly string[];
  readonly ms: number;
}

const MAX_TERMS = 12;
const COMMON_SHARE = 0.3;

const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|spec|specs|fixtures?|e2e|testdata)\/|\.(?:test|spec)\.[a-z0-9]+$|(?:^|\/)test_[^/]+$|_test\.[a-z0-9]+$/i;
export const isTestFile = (file: string): boolean => TEST_FILE.test(file);
export const wantsTests = (q: string): boolean => /\b(?:tests?|testing|spec files?|fixtures?|assertions?|coverage)\b/i.test(q);

interface Scored {
  term: string;
  df: number;
  idf: number;
}

function idfOf(n: number, df: number): number {
  return Math.log(1 + (n - df + 0.5) / (df + 0.5));
}

const q1 = (t: string): string => `"${t}"`;

export function searchIndex(ix: HfyIndex, query: string, opts: SearchOptions = {}): SearchResult {
  const t0 = performance.now();
  const k = opts.k ?? 40;
  const w: Weights = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
  const qt = queryTerms(query);
  const N = Math.max(1, ix.totalChunks());

  // 1. terms: stemmed content words, with their document frequency from the vocabulary (one b-tree probe each)
  const tokens = [...new Set([...qt.words.map((x) => stem(x)), ...tokenize(qt.identifiers.join(" "))])];
  const scored: Scored[] = tokens.map((term) => {
    const df = ix.df(term);
    return { term, df, idf: idfOf(N, df) };
  });
  const present = scored.filter((s) => s.df > 0);
  const notFound = scored.filter((s) => s.df === 0).map((s) => s.term);
  const coverage = scored.length === 0 ? 0 : present.length / scored.length;
  // 2. drop terms found in over 30% of chunks (their postings are the long ones and they carry almost no signal), keep the rarest MAX_TERMS
  let use = present.filter((s) => s.df / N <= COMMON_SHARE);
  if (use.length === 0) use = present.slice().sort((a, b) => a.df - b.df).slice(0, 2);
  use = use.sort((a, b) => b.idf - a.idf || (a.term < b.term ? -1 : 1)).slice(0, MAX_TERMS);

  const lists: { channel: Channel; ids: number[] }[] = [];
  const db = ix.db;
  if (use.length > 0) {
    const m = use.map((s) => q1(s.term)).join(" OR ");
    const bm = db.prepare("SELECT rowid AS id FROM fts WHERE fts MATCH ? ORDER BY bm25(fts, 1.0, 5.0, 3.0) LIMIT ?").all(m, k) as { id: number }[];
    lists.push({ channel: "bm25", ids: bm.map((r) => r.id) });
    const nm = db.prepare("SELECT rowid AS id FROM fts WHERE fts MATCH ? ORDER BY bm25(fts, 0.0, 1.0, 0.0) LIMIT ?").all(`sym : (${m})`, k) as { id: number }[];
    lists.push({ channel: "name", ids: nm.map((r) => r.id) });
  }

  // 3. exact symbol table
  let exactIdentifier = false;
  const symIds: number[] = [];
  const seenSym = new Set<number>();
  const symQuery = db.prepare("SELECT s.chunk_id AS id, f.path AS path FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? LIMIT 25");
  const symTerms = [...qt.identifiers.map((i) => ({ t: i, ident: true })), ...qt.words.filter((x) => x.length >= 4).map((x) => ({ t: x, ident: false }))];
  const symHits: { id: number; path: string; ident: boolean }[] = [];
  for (const { t, ident } of symTerms) {
    for (const r of symQuery.all(t.toLowerCase()) as { id: number; path: string }[]) symHits.push({ id: r.id, path: r.path, ident });
  }
  // identifiers first, non-test files first, then in order of discovery
  symHits.sort((a, b) => Number(b.ident) - Number(a.ident) || Number(isTestFile(a.path)) - Number(isTestFile(b.path)));
  for (const h of symHits) {
    if (seenSym.has(h.id)) continue;
    seenSym.add(h.id);
    symIds.push(h.id);
    if (h.ident) exactIdentifier = true;
  }
  if (symIds.length > 0) lists.push({ channel: "symbol", ids: symIds.slice(0, k) });

  // 4. concept expansion (low weight): related words, same BM25 machinery
  if (w.concept > 0 && tokens.length > 0) {
    const have = new Set(tokens);
    const ex = expandConcepts(tokens)
      .filter((t) => !have.has(t))
      .map((term) => ({ term, df: ix.df(term) }))
      .filter((s) => s.df > 0 && s.df / N <= COMMON_SHARE)
      .sort((a, b) => a.df - b.df)
      .slice(0, 8);
    if (ex.length > 0) {
      const cm = ex.map((s) => q1(s.term)).join(" OR ");
      const r = db.prepare("SELECT rowid AS id FROM fts WHERE fts MATCH ? ORDER BY bm25(fts, 1.0, 5.0, 3.0) LIMIT ?").all(cm, Math.min(k, 20)) as { id: number }[];
      lists.push({ channel: "concept", ids: r.map((x) => x.id) });
    }
  }

  // 5. literal text (git grep): identifiers as written plus the rarest words
  if (opts.grep === true) {
    const g = grepChannel(ix, qt.identifiers, use.slice(0, 4).map((s) => s.term), qt.words, k);
    if (g.ids.length > 0) lists.push({ channel: "grep", ids: g.ids });
    if (g.identifierHit) exactIdentifier = true;
  }

  // 6. reciprocal-rank fusion + the test-file prior
  const fused = new Map<number, { score: number; ranks: Partial<Record<Channel, number>> }>();
  for (const { channel, ids } of lists) {
    ids.forEach((id, i) => {
      const e = fused.get(id) ?? { score: 0, ranks: {} };
      e.score += w[channel] / (w.rrfK + i + 1);
      e.ranks[channel] = i + 1;
      fused.set(id, e);
    });
  }
  const askTests = wantsTests(query);
  const rows: Hit[] = [];
  const chunkStmt = db.prepare('SELECT c.id, f.path, c.start, c."end" AS "end", c.symbol FROM chunks c JOIN files f ON f.id = c.file_id WHERE c.id = ?');
  for (const [id, e] of fused) {
    const c = chunkStmt.get(id) as { id: number; path: string; start: number; end: number; symbol: string | null } | undefined;
    if (c === undefined) continue;
    const score = !askTests && isTestFile(c.path) ? e.score * w.testPenalty : e.score;
    rows.push({ chunkId: id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, fused: score, ranks: e.ranks });
  }
  // bounded selection: the fused set has at most (channels * k) rows, so this sort is O(1) in repository size
  rows.sort((a, b) => b.fused - a.fused || (a.path < b.path ? -1 : a.path > b.path ? 1 : a.start - b.start));
  const hits = rows.slice(0, k);

  // 7. how well do the best hits cover the query? (idf-weighted)
  let topCover = 0;
  const wTotal = scored.reduce((n, s) => n + (s.df === 0 ? idfOf(N, 0) : s.idf), 0);
  if (wTotal > 0) {
    for (const h of hits.slice(0, 3)) {
      let text = "";
      try {
        const lines = splitLines(readFileSync(`${ix.repoDir}/${h.path}`, "utf8"));
        text = lines.slice(h.start - 1, h.end).join("\n");
      } catch {
        continue;
      }
      const have = new Set(tokenize(`${h.path} ${h.symbol ?? ""} ${text}`));
      const got = scored.filter((s) => have.has(s.term)).reduce((n, s) => n + s.idf, 0);
      topCover = Math.max(topCover, got / wTotal);
    }
  }
  return { hits, notFound, coverage, topCover, exactIdentifier, terms: use.map((s) => s.term), ms: performance.now() - t0 };
}

const GREP_EXCLUDES = [":(exclude).hfy", ":(exclude).git", ":(exclude)node_modules", ":(exclude)dist", ":(exclude)build", ":(exclude)vendor", ":(exclude).venv", ":(exclude)__pycache__"];

/** Literal case-insensitive text search; chunks are ranked by how many distinct terms they contain, then by match count. */
function grepChannel(ix: HfyIndex, identifiers: readonly string[], rare: readonly string[], words: readonly string[], k: number): { ids: number[]; identifierHit: boolean } {
  const idents = identifiers.filter((i) => /^[\w.$-]+$/.test(i)).slice(0, 4);
  const lit = [...new Set([...idents.map((x) => x.toLowerCase()), ...words.filter((x) => rare.includes(stem(x))).slice(0, 4)])].filter((x) => x.length >= 3);
  if (lit.length === 0) return { ids: [], identifierHit: false };
  const args = ["grep", "--no-index", "--exclude-standard", "-I", "-n", "-i", "-F", ...lit.flatMap((t) => ["-e", t]), "--", ".", ...GREP_EXCLUDES];
  let out = "";
  try {
    out = execFileSync("git", args, { cwd: ix.repoDir, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"], timeout: 20_000 }).toString("utf8");
  } catch (e) {
    const err = e as { status?: number; stdout?: Buffer };
    if (err.status !== 1 && err.stdout === undefined) return { ids: [], identifierHit: false };
    out = err.stdout?.toString("utf8") ?? "";
  }
  const byFile = new Map<string, { line: number; terms: Set<string> }[]>();
  let n = 0;
  for (const row of out.split("\n")) {
    const m = /^(.+?):(\d+):(.*)$/.exec(row);
    if (m === null) continue;
    if (++n > 4000) break;
    const path = (m[1] as string).replace(/^\.\//, "");
    const low = (m[3] as string).toLowerCase();
    const terms = new Set(lit.filter((t) => low.includes(t)));
    if (terms.size === 0) continue;
    const arr = byFile.get(path) ?? [];
    arr.push({ line: Number(m[2]), terms });
    byFile.set(path, arr);
  }
  const chunkOf = ix.db.prepare('SELECT c.id, c.start, c."end" AS "end" FROM chunks c JOIN files f ON f.id = c.file_id WHERE f.path = ? ORDER BY c.start');
  const score = new Map<number, { terms: Set<string>; n: number }>();
  let identifierHit = false;
  for (const [path, ms] of byFile) {
    const cs = chunkOf.all(path) as { id: number; start: number; end: number }[];
    for (const mm of ms) {
      for (const c of cs) {
        if (c.start <= mm.line && mm.line <= c.end) {
          const e = score.get(c.id) ?? { terms: new Set<string>(), n: 0 };
          for (const t of mm.terms) e.terms.add(t);
          e.n++;
          score.set(c.id, e);
        }
      }
      if (idents.some((i) => mm.terms.has(i.toLowerCase()))) identifierHit = true;
    }
  }
  const ids = [...score.entries()].sort((a, b) => b[1].terms.size - a[1].terms.size || b[1].n - a[1].n || a[0] - b[0]).slice(0, k).map(([id]) => id);
  return { ids, identifierHit };
}
