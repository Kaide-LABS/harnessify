// Query side of index v2: four channels over the index (BM25 text, BM25 on symbol names, exact symbol table, concept expansion) plus an optional
// literal-text channel (git grep), fused by reciprocal-rank fusion. No channel scans every chunk and nothing sorts more than k rows:
//   BM25 channels:  SQLite FTS5 reads only the postings of the (<= MAX_TERMS) rarest query terms, and keeps the best k in a bounded sorter (ORDER BY..LIMIT).
//   symbol channel: b-tree lookups, O(log n) each.
//   grep channel:   linear in repository bytes by nature (a literal scan); it can be switched off, and latency is reported with and without it.

import { execFileSync } from "node:child_process";
import { DF_CAP } from "./index.ts";
import type { HfyIndex } from "./index.ts";
import { queryTerms } from "./query-terms.ts";
import { expandConcepts, stem, tokenize } from "./tokenize.ts";
import { splitLines } from "./hash.ts";
import { decode } from "./safe-read.ts";

export type Channel = "bm25" | "name" | "symbol" | "grep" | "concept" | "file";

export interface Weights {
  readonly bm25: number;
  readonly name: number;
  readonly symbol: number;
  readonly grep: number;
  readonly concept: number;
  /** Within-file channel: BM25 restricted to the chunks of the best-scoring files, so a file that wins surfaces its other relevant chunks. */
  readonly file: number;
  readonly fileTop: number;
  readonly rrfK: number;
  readonly testPenalty: number;
  /** Score multiplier for prose files (md, rst, txt, yaml) unless the question asks why / which rule. */
  readonly docPenalty: number;
  /** Score multiplier for prose files when it does. */
  readonly docBoost: number;
  /** BM25 column weights: chunk text, symbol name, path. */
  readonly colSym: number;
  readonly colPath: number;
}

export const DEFAULT_WEIGHTS: Weights = { bm25: 4, name: 1.5, symbol: 3, grep: 2, concept: 0.4, file: 2, fileTop: 5, rrfK: 60, testPenalty: 0.35, docPenalty: 0.3, docBoost: 1, colSym: 5, colPath: 3 };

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
  /** Idf-weighted share of the query terms that occur nowhere in the index (0..1); a missing term counts as the rarest possible term. */
  readonly missingShare: number;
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
const DOC_FILE = /\.(?:md|mdx|rst|txt|yaml|yml)$/i;
/** Does the question ask for rationale or rules (where the answer is probably prose)? Reused from KStack fusion.ts. */
export const isSpecQuestion = (q: string): boolean => /\b(?:why|reason|rationale|decision|decided|requirement|requirements|rule|rules|policy|spec|specification|prd|contract|documented|criteria|invariant|convention)\b/i.test(q);
export const wantsTests = (q: string): boolean => /\b(?:tests?|testing|spec files?|fixtures?|assertions?|coverage)\b/i.test(q);

interface Scored {
  term: string;
  df: number;
  idf: number;
}

function idfOf(n: number, df: number): number {
  return Math.log(1 + (n - df + 0.5) / (df + 0.5));
}

/**
 * The best k chunks of one FTS query. Equal scores are ordered by path and line, never by row id: row ids depend on the order in which files were edited.
 * If a run of equal scores crosses the cut, more rows are read until the run ends (or 4,000 rows).
 */
export function topChunks(ix: HfyIndex, match: string, weights: readonly [number, number, number], k: number): { id: number; s: number }[] {
  const stmt = ix.db.prepare("SELECT rowid AS id, bm25(fts, ?, ?, ?) AS s FROM fts WHERE fts MATCH ? ORDER BY s LIMIT ?");
  let rows: { id: number; s: number }[] = [];
  for (let n = k + 20; ; n *= 4) {
    rows = stmt.all(...weights, match, n) as { id: number; s: number }[];
    if (rows.length < n || n > 4000 || (rows[n - 1] as { s: number }).s !== (rows[k - 1] as { s: number }).s) break;
  }
  const place = ix.db.prepare("SELECT f.path AS path, c.start AS start FROM chunks c JOIN files f ON f.id = c.file_id WHERE c.id = ?");
  const cut = rows[k - 1]?.s ?? Infinity;
  const at = new Map<number, { path: string; start: number }>();
  const tied = new Map<number, number>();
  for (const r of rows) tied.set(r.s, (tied.get(r.s) ?? 0) + 1);
  for (const r of rows) if (r.s <= cut && (tied.get(r.s) as number) > 1) at.set(r.id, place.get(r.id) as { path: string; start: number });
  return rows
    .filter((r) => r.s <= cut)
    .sort((a, b) => {
      if (a.s !== b.s) return a.s - b.s;
      const p = at.get(a.id) as { path: string; start: number };
      const q = at.get(b.id) as { path: string; start: number };
      return p.path < q.path ? -1 : p.path > q.path ? 1 : p.start - q.start;
    })
    .slice(0, k);
}

const q1 = (t: string): string => `"${t}"`;

export function searchIndex(ix: HfyIndex, query: string, opts: SearchOptions = {}): SearchResult {
  const t0 = performance.now();
  const k = opts.k ?? 40;
  const w: Weights = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
  const qt = queryTerms(query);
  const N = Math.max(1, ix.totalChunks());

  // 1. terms: stemmed content words, with their document frequency from the vocabulary (one b-tree probe each)
  const tokens = [...new Set([...qt.words.flatMap((x) => (/^[\x00-\x7f]*$/.test(x) ? [stem(x)] : tokenize(x))), ...tokenize(qt.identifiers.join(" "))])];
  const scored: Scored[] = tokens.map((term) => {
    const df = ix.df(term);
    return { term, df, idf: idfOf(N, df) };
  });
  const present = scored.filter((s) => s.df > 0);
  const notFound = scored.filter((s) => s.df === 0).map((s) => s.term);
  const coverage = scored.length === 0 ? 0 : present.length / scored.length;
  // 2. drop common terms (in over 30% of chunks, or in DF_CAP chunks or more): their posting lists are the long ones and they carry the least signal.
  //    The work of the BM25 channels is therefore at most MAX_TERMS * DF_CAP postings, whatever the repository size. If every term is common, the two
  //    rarest are used anyway (that case is linear in the length of those two lists).
  let use = present.filter((s) => s.df < DF_CAP && s.df / N <= COMMON_SHARE);
  if (use.length === 0) use = present.slice().sort((a, b) => a.df - b.df || (a.term < b.term ? -1 : 1)).slice(0, 2);
  use = use.sort((a, b) => b.idf - a.idf || (a.term < b.term ? -1 : 1)).slice(0, MAX_TERMS);

  const PROF = process.env.HFY_PROF !== undefined;
  let tp = performance.now();
  const lap = (l: string): void => { if (PROF) { const n = performance.now(); console.error(`  ${l} ${(n - tp).toFixed(0)}ms`); tp = n; } };
  lap("terms+df");
  const lists: { channel: Channel; ids: number[] }[] = [];
  const db = ix.db;
  if (use.length > 0) {
    const m = use.map((s) => q1(s.term)).join(" OR ");
    const bm = topChunks(ix, m, [1, w.colSym, w.colPath], k);
    lists.push({ channel: "bm25", ids: bm.map((r) => r.id) });
    const nm = topChunks(ix, `sym : (${m})`, [0, 1, 0], k);
    lists.push({ channel: "name", ids: nm.map((r) => r.id) });
  }

  lap("bm25+name");
  // 2b. file expansion: the files that hold the most BM25-ranked chunks contribute their other relevant chunks too
  if (use.length > 0 && w.file > 0) {
    const m = use.map((s) => q1(s.term)).join(" OR ");
    const fileScore = new Map<number, number>();
    const bmIds = lists.find((l) => l.channel === "bm25")?.ids ?? [];
    const fileOf = db.prepare("SELECT file_id AS f FROM chunks WHERE id = ?");
    bmIds.forEach((id, i) => {
      const f = (fileOf.get(id) as { f: number } | undefined)?.f;
      if (f !== undefined) fileScore.set(f, (fileScore.get(f) ?? 0) + 1 / (w.rrfK + i + 1));
    });
    const top = [...fileScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, w.fileTop).map(([f]) => f);
    // chunk ids of one file are consecutive, so "this file's chunks" is a rowid range, which FTS5 seeks to instead of walking every posting
    const span = db.prepare("SELECT min(id) AS lo, max(id) AS hi FROM chunks WHERE file_id = ?");
    const inFile = db.prepare("SELECT rowid AS id, bm25(fts, 1.0, ?, ?) AS s FROM fts WHERE fts MATCH ? AND rowid BETWEEN ? AND ? ORDER BY s LIMIT ?");
    const rows: { id: number; s: number }[] = [];
    for (const f of top) {
      const sp = span.get(f) as { lo: number | null; hi: number | null };
      if (sp.lo === null || sp.hi === null) continue;
      rows.push(...(inFile.all(w.colSym, w.colPath, m, sp.lo, sp.hi, 15) as { id: number; s: number }[]));
    }
    rows.sort((a, b) => a.s - b.s || a.id - b.id);
    if (rows.length > 0) lists.push({ channel: "file", ids: rows.slice(0, k).map((x) => x.id) });
  }

  lap("file-expansion");
  // 3. exact symbol table
  let exactIdentifier = false;
  const symIds: number[] = [];
  const seenSym = new Set<number>();
  const symQuery = db.prepare("SELECT s.chunk_id AS id, f.path AS path FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? ORDER BY f.path, s.start LIMIT 25");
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

  lap("symbol");
  // 4. concept expansion (low weight): related words, same BM25 machinery
  if (w.concept > 0 && tokens.length > 0) {
    const have = new Set(tokens);
    const ex = expandConcepts(tokens)
      .filter((t) => !have.has(t))
      .map((term) => ({ term, df: ix.df(term) }))
      .filter((s) => s.df > 0 && s.df < DF_CAP && s.df / N <= COMMON_SHARE)
      .sort((a, b) => a.df - b.df)
      .slice(0, 8);
    if (ex.length > 0) {
      const cm = ex.map((s) => q1(s.term)).join(" OR ");
      const r = topChunks(ix, cm, [1, w.colSym, w.colPath], Math.min(k, 20));
      lists.push({ channel: "concept", ids: r.map((x) => x.id) });
    }
  }

  lap("concept");
  // 5. literal text (git grep): identifiers as written plus the rarest words
  if (opts.grep === true) {
    const g = grepChannel(ix, qt.identifiers, use.slice(0, 4).map((s) => s.term), qt.words, k);
    if (g.ids.length > 0) lists.push({ channel: "grep", ids: g.ids });
    if (g.identifierHit) exactIdentifier = true;
  }

  lap("grep");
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
  const specQ = isSpecQuestion(query);
  const rows: Hit[] = [];
  const chunkStmt = db.prepare('SELECT c.id, f.path, c.start, c."end" AS "end", c.symbol FROM chunks c JOIN files f ON f.id = c.file_id WHERE c.id = ?');
  for (const [id, e] of fused) {
    const c = chunkStmt.get(id) as { id: number; path: string; start: number; end: number; symbol: string | null } | undefined;
    if (c === undefined) continue;
    let score = !askTests && isTestFile(c.path) ? e.score * w.testPenalty : e.score;
    if (DOC_FILE.test(c.path)) score *= specQ ? w.docBoost : w.docPenalty;
    rows.push({ chunkId: id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, fused: score, ranks: e.ranks });
  }
  // bounded selection: the fused set has at most (channels * k) rows, so this sort is O(1) in repository size
  rows.sort((a, b) => b.fused - a.fused || (a.path < b.path ? -1 : a.path > b.path ? 1 : a.start - b.start));
  const hits = rows.slice(0, k);

  lap("fuse");
  // 7. how well do the best hits cover the query? (idf-weighted)
  let topCover = 0;
  const wTotal = scored.reduce((n, s) => n + (s.df === 0 ? idfOf(N, 0) : s.idf), 0);
  if (wTotal > 0) {
    for (const h of hits.slice(0, 3)) {
      const buf = ix.reader.read(h.path);
      if (buf === null) continue;
      const text = splitLines(decode(buf)).slice(h.start - 1, h.end).join("\n");
      const have = new Set(tokenize(`${h.path} ${h.symbol ?? ""} ${text}`));
      const got = scored.filter((s) => have.has(s.term)).reduce((n, s) => n + s.idf, 0);
      topCover = Math.max(topCover, got / wTotal);
    }
  }
  const missIdf = scored.filter((s) => s.df === 0).length * idfOf(N, 0);
  const missingShare = wTotal > 0 ? missIdf / wTotal : 0;
  return { hits, notFound, coverage, missingShare, topCover, exactIdentifier, terms: use.map((s) => s.term), ms: performance.now() - t0 };
}

const GREP_EXCLUDES = [":(exclude).hfy", ":(exclude).git", ":(exclude)node_modules", ":(exclude)dist", ":(exclude)build", ":(exclude)vendor", ":(exclude).venv", ":(exclude)__pycache__"];

/** Literal case-insensitive text search; chunks are ranked by how many distinct terms they contain, then by match count. */
function grepChannel(ix: HfyIndex, identifiers: readonly string[], rare: readonly string[], words: readonly string[], k: number): { ids: number[]; identifierHit: boolean } {
  const idents = identifiers.filter((i) => /^[\w.$-]+$/.test(i)).slice(0, 4);
  const lit = [...new Set([...idents.map((x) => x.toLowerCase()), ...words.filter((x) => rare.includes(stem(x))).slice(0, 4)])].filter((x) => x.length >= 3);
  if (lit.length === 0) return { ids: [], identifierHit: false };
  const args = ["-c", "core.quotePath=false", "grep", "--no-index", "--exclude-standard", "--color=never", "-z", "-I", "-n", "-i", "-F", ...lit.flatMap((t) => ["-e", t]), "--", ".", ...GREP_EXCLUDES];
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
    const m = /^([^\0]+)\0(\d+)\0(.*)$/.exec(row);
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
  const ids = [...score.entries()].sort((a, b) => b[1].terms.size - a[1].terms.size || b[1].n - a[1].n).slice(0, k).map(([id]) => id);
  return { ids, identifierHit };
}
