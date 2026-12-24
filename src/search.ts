// Query side. Two stages, so the cost does not grow with the repository:
//   1. candidates  a few hundred chunks from the inverted index: BM25 over the query's words (words in DF_CAP chunks or more are left to stage 2), the exact
//                  symbol table, and the references column (who calls or mentions a name; written at build time, so finding callers is a lookup and not a scan)
//   2. score       every candidate is read live and scored with ALL the query's words. Evidence then flows along structure: a chunk gains from the rest of
//                  its file, from being called by a good chunk, and from calling one.

import { isCodeFile } from "./chunker.ts";
import { DF_CAP } from "./index.ts";
import type { HfyIndex } from "./index.ts";
import { queryTerms } from "./query-terms.ts";
import { expandConcepts, isAscii, nameKey, references, tokenize } from "./tokenize.ts";
import { stem } from "./stem.ts";
import { sha256, splitLines } from "./hash.ts";
import { decode } from "./safe-read.ts";

export interface Weights {
  /** BM25: how fast repeated words saturate, and how much length counts. */
  readonly k1: number;
  readonly b: number;
  /** A word in the symbol's name / in the path counts as this many occurrences in the text. */
  readonly sym: number;
  readonly path: number;
  /** Weight of related words (concept groups). */
  readonly concept: number;
  /** Score of a name from the question: defined here / called or mentioned here. In units of that name's idf. */
  readonly define: number;
  readonly mention: number;
  /** Shares of evidence passed on: from the file's other chunks, from a caller to what it calls, from a function to its callers. */
  readonly file: number;
  readonly callee: number;
  readonly caller: number;
  /** How many of the best chunks pass evidence along calls. */
  readonly spread: number;
  /** Multipliers for test files, and for files that are not code. */
  readonly test: number;
  readonly prose: number;
  /** Multiplier for the opening section of a code file (imports). */
  readonly preamble: number;
}
export const DEFAULT_WEIGHTS: Weights = { k1: 1.2, b: 0.5, sym: 3, path: 1, concept: 0, define: 2, mention: 1, file: 0, callee: 0.3, caller: 0.1, spread: 8, test: 0.35, prose: 0.3, preamble: 0.25 };

export interface SearchOptions {
  /** Hits in the list. */
  readonly k?: number;
  readonly weights?: Partial<Weights>;
}

export interface Hit {
  readonly chunkId: number;
  readonly path: string;
  readonly start: number;
  readonly end: number;
  readonly symbol: string | null;
  readonly score: number;
  /** Share (idf-weighted) of the question's words that this chunk holds. */
  readonly cover: number;
}

export interface SearchResult {
  readonly hits: readonly Hit[];
  /** Query terms that occur nowhere in the index. */
  readonly notFound: readonly string[];
  /** Idf-weighted share of the query terms that occur nowhere in the index (0..1). */
  readonly missingShare: number;
  /** Best idf-weighted share of the query terms held by one of the top hits. */
  readonly topCover: number;
  /** A name in the question is defined, called or mentioned in the indexed code. */
  readonly exactIdentifier: boolean;
  readonly terms: readonly string[];
  readonly files: LiveFiles;
  readonly ms: number;
}

const MAX_TERMS = 24;
const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|spec|specs|fixtures?|e2e|testdata)\/|\.(?:test|spec)\.[a-z0-9]+$|(?:^|\/)test_[^/]+$|_test\.[a-z0-9]+$/i;
export const isTestFile = (file: string): boolean => TEST_FILE.test(file);
/** Does the question ask for rationale or rules (where the answer is probably prose)? Reused from KStack fusion.ts. */
export const isSpecQuestion = (q: string): boolean => /\b(?:why|reason|rationale|decision|decided|requirement|requirements|rule|rules|policy|spec|specification|prd|contract|documented|criteria|invariant|convention)\b/i.test(q);
export const wantsTests = (q: string): boolean => !/\b(?:outside|except|excluding|not|without|ignoring)\b[^.?!]{0,20}\btests?\b/i.test(q) && /\b(?:tests?|testing|spec files?|fixtures?|assertions?|coverage)\b/i.test(q);

const idfOf = (n: number, df: number): number => Math.log(1 + (n - df + 0.5) / (df + 0.5));
const quote = (t: string): string => `"${t}"`;

class LiveFile {
  readonly lines: string[];
  private readonly buf: Buffer;
  private _sha: string | null = null;
  constructor(buf: Buffer) {
    this.buf = buf;
    this.lines = splitLines(decode(buf));
  }
  get sha(): string {
    return (this._sha ??= sha256(this.buf));
  }
}

/** Files read once per question, as they are on disk now. */
export class LiveFiles {
  private readonly ix: HfyIndex;
  private readonly cache = new Map<string, LiveFile | null>();
  constructor(ix: HfyIndex) {
    this.ix = ix;
  }
  get(path: string): LiveFile | null {
    let f = this.cache.get(path);
    if (f === undefined) {
      const buf = this.ix.reader.read(path);
      f = buf === null ? null : new LiveFile(buf);
      this.cache.set(path, f);
    }
    return f;
  }
}

/**
 * The best k chunks of one FTS query. Equal scores are ordered by path and line, never by row id: row ids depend on the order in which files were edited.
 * If a run of equal scores crosses the cut, more rows are read until the run ends (or 4,000 rows).
 */
export function topChunks(ix: HfyIndex, match: string, weights: readonly [number, number, number, number], k: number): { id: number; s: number }[] {
  const stmt = ix.db.prepare("SELECT rowid AS id, bm25(fts, ?, ?, ?, ?) AS s FROM fts WHERE fts MATCH ? ORDER BY s LIMIT ?");
  let rows: { id: number; s: number }[] = [];
  for (let n = k + 20; ; n *= 4) {
    rows = stmt.all(...weights, match, n) as { id: number; s: number }[];
    if (rows.length < n || n > 4000 || (rows[n - 1] as { s: number }).s !== (rows[k - 1] as { s: number }).s) break;
  }
  const cut = rows[k - 1]?.s ?? Infinity;
  const tied = new Map<number, number>();
  for (const r of rows) tied.set(r.s, (tied.get(r.s) ?? 0) + 1);
  const at = new Map<number, { path: string; start: number }>();
  for (const r of rows) if (r.s <= cut && (tied.get(r.s) as number) > 1) at.set(r.id, ix.place(r.id) as { path: string; start: number });
  return rows
    .filter((r) => r.s <= cut)
    .sort((a, b) => a.s - b.s || byPlace(at.get(a.id) as Place, at.get(b.id) as Place))
    .slice(0, k);
}
type Place = { path: string; start: number };
const byPlace = (a: Place, b: Place): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.start - b.start);

interface Term { term: string; idf: number; df: number; weight: number }
interface Name { key: string; idf: number }
interface Cand { id: number; path: string; fileId: number; start: number; end: number; symbol: string | null; own: number; score: number; cover: number; refs: Set<string> }

export function searchIndex(ix: HfyIndex, query: string, opts: SearchOptions = {}): SearchResult {
  const t0 = performance.now();
  const k = opts.k ?? 60;
  const w: Weights = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
  const qt = queryTerms(query);
  const N = Math.max(1, ix.totalChunks());
  const files = new LiveFiles(ix);
  const db = ix.db;

  // the question's words
  const tokens = [...new Set([...qt.words.flatMap((x) => (isAscii(x) ? [stem(x)] : tokenize(x))), ...tokenize(qt.identifiers.join(" "))])];
  const all: Term[] = tokens.slice(0, 64).map((term) => {
    const d = ix.dfOf(quote(term));
    return { term, df: d.seen, idf: idfOf(N, d.estimate), weight: 1 };
  });
  const notFound = all.filter((t) => t.df === 0).map((t) => t.term);
  const present = all.filter((t) => t.df > 0).sort((a, b) => b.idf - a.idf || (a.term < b.term ? -1 : 1)).slice(0, MAX_TERMS);
  const extra: Term[] = w.concept <= 0 ? [] : expandConcepts(tokens).map((term) => ({ term, d: ix.dfOf(quote(term)) })).filter((x) => x.d.seen > 0 && x.d.seen < DF_CAP).map((x) => ({ term: x.term, df: x.d.seen, idf: idfOf(N, x.d.estimate), weight: w.concept }));

  // the question's names: identifiers as written, and plain words that are exactly the name of one of a few symbols
  const symStmt = db.prepare("SELECT s.chunk_id AS id FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? ORDER BY f.path, s.start LIMIT ?");
  const definitions = (key: string, max: number): number[] => (symStmt.all(key, max) as { id: number }[]).map((r) => r.id);
  const names: Name[] = [];
  let exactIdentifier = false;
  for (const i of [...qt.identifiers, ...[...query.matchAll(/([\p{L}_$][\p{L}\p{N}_$]*)\(\)/gu)].map((m) => m[1] as string)]) {
    const key = nameKey(i.split(/[./]/).pop() as string);
    if (key.length < 2 || names.some((n) => n.key === key)) continue;
    const d = ix.dfOf(`refs : ${quote(key)}`);
    if (d.seen === 0 && definitions(key, 1).length === 0) continue;
    exactIdentifier = true;
    names.push({ key, idf: idfOf(N, d.estimate) });
  }

  // stage 1: candidates
  const ids = new Set<number>();
  const walk = present.filter((t) => t.df < DF_CAP);
  // if every word is common, the two rarest are walked anyway (that case is linear in the length of those two lists)
  const use = walk.length > 0 || names.length > 0 ? walk : present.slice(0, 2);
  const cols: [number, number, number, number] = [1, w.sym, w.path, 0];
  if (use.length > 0) {
    const m = use.map((t) => quote(t.term)).join(" OR ");
    for (const r of topChunks(ix, `{body sym path} : (${m})`, cols, 150)) ids.add(r.id);
    for (const r of topChunks(ix, `sym : (${m})`, [0, 1, 0, 0], 40)) ids.add(r.id);
  }
  if (extra.length > 0) for (const r of topChunks(ix, `{body sym} : (${extra.map((t) => quote(t.term)).join(" OR ")})`, cols, 20)) ids.add(r.id);
  for (const n of names) {
    for (const id of definitions(n.key, 20)) ids.add(id);
    for (const r of topChunks(ix, `refs : ${quote(n.key)}`, [0, 0, 0, 1], 40)) ids.add(r.id);
  }

  // stage 2: score the live text
  const askTests = wantsTests(query);
  const specQ = isSpecQuestion(query);
  const terms = [...present, ...extra];
  const total = all.reduce((n, t) => n + t.idf, 0);
  const cands = new Map<number, Cand>();
  const prior = (path: string): number => (!askTests && isTestFile(path) ? w.test : 1) * (!specQ && !isCodeFile(path) ? w.prose : 1);
  const AVG = 150;
  const load = (id: number): Cand | null => {
    const had = cands.get(id);
    if (had !== undefined) return had;
    const c = ix.place(id);
    const f = c === undefined ? null : files.get(c.path);
    if (c === undefined || f === null) return null;
    const text = f.lines.slice(c.start - 1, c.end).join("\n");
    const tf = new Map<string, number>();
    const toks = tokenize(text);
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    const symT = c.symbol === null ? [] : tokenize(c.symbol);
    const pathT = new Set(tokenize(c.path));
    const norm = w.k1 * (1 - w.b + (w.b * toks.length) / AVG);
    let own = 0;
    let have = 0;
    for (const t of terms) {
      const n = (tf.get(t.term) ?? 0) + (symT.includes(t.term) ? w.sym : 0) + (pathT.has(t.term) ? w.path : 0);
      if (n === 0) continue;
      own += (t.weight * t.idf * n * (w.k1 + 1)) / (n + norm);
      if (t.weight === 1) have += t.idf;
    }
    const refs = new Set(references(text, c.symbol));
    for (const n of names) {
      if (c.symbol !== null && nameKey(c.symbol) === n.key) own += w.define * n.idf;
      else if (refs.has(n.key)) own += w.mention * n.idf;
    }
    own *= prior(c.path) * (c.kind === "preamble" && isCodeFile(c.path) ? w.preamble : 1);
    const cand: Cand = { ...c, own, score: own, cover: total > 0 ? have / total : 0, refs };
    cands.set(id, cand);
    return cand;
  };
  for (const id of ids) load(id);

  // evidence from the file: the best other chunks of the same file
  const spreadFile = (): void => {
    const byFile = new Map<number, Cand[]>();
    for (const c of cands.values()) (byFile.get(c.fileId) ?? byFile.set(c.fileId, []).get(c.fileId)!).push(c);
    for (const cs of byFile.values()) {
      const top = cs.map((c) => c.own).sort((a, b) => b - a).slice(0, 4);
      for (const c of cs) {
        const others = top.slice();
        const i = others.indexOf(c.own);
        if (i >= 0) others.splice(i, 1);
        c.score = c.own + w.file * others.slice(0, 3).reduce((a, b) => a + b, 0);
      }
    }
  };
  if (w.file > 0) spreadFile();
  const order = (a: Cand, b: Cand): number => b.score - a.score || byPlace(a, b);

  // evidence along calls: from each of the best chunks to the few symbols its names can mean, and to its callers
  if (w.callee > 0 || w.caller > 0) {
    const gain = new Map<number, number>();
    const give = (id: number, x: number): void => void gain.set(id, Math.max(gain.get(id) ?? 0, x));
    const best = [...cands.values()].sort(order).slice(0, w.spread);
    for (const c of best) {
      if (w.callee > 0) {
        for (const r of [...c.refs].slice(0, 60)) {
          const defs = definitions(r, 6);
          if (defs.length === 0 || defs.length > 5) continue; // a name with many meanings says little
          for (const d of defs) if (d !== c.id) give(d, (w.callee * c.score) / defs.length);
        }
      }
      if (w.caller > 0 && c.symbol !== null) {
        const rows = db.prepare("SELECT rowid AS id FROM fts WHERE fts MATCH ? LIMIT 9").all(`refs : ${quote(nameKey(c.symbol).replace(/[^\p{L}\p{N}]/gu, "") || "x")}`) as { id: number }[];
        if (rows.length <= 8) for (const r of rows) if (r.id !== c.id) give(r.id, w.caller * c.score);
      }
    }
    for (const [id, x] of [...gain].sort((a, b) => a[0] - b[0])) {
      const c = load(id);
      if (c !== null) c.score += x * prior(c.path);
    }
  }

  const ranked = [...cands.values()].filter((c) => c.score > 0).sort(order);
  const hits = ranked.slice(0, k).map((c) => ({ chunkId: c.id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, score: c.score, cover: c.cover }));
  const missing = all.filter((t) => t.df === 0).reduce((n, t) => n + t.idf, 0);
  return {
    hits, notFound, exactIdentifier, files,
    missingShare: total > 0 ? missing / total : 0,
    topCover: Math.max(0, ...hits.slice(0, 5).map((h) => h.cover)),
    terms: use.map((t) => t.term),
    ms: performance.now() - t0,
  };
}
