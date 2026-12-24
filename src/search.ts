// Query side. Two stages, so the cost does not grow with the repository:
//   1. candidates  a few hundred chunks from the inverted index: BM25 over the query's words (words in DF_CAP chunks or more are left to stage 2), the exact
//                  symbol table, and the references column (who calls or mentions a name; written at build time, so finding callers is a lookup and not a scan)
//   2. score       every candidate is read live and scored with ALL the query's words. Evidence then flows along structure: a chunk gains from the rest of
//                  its file, from being called by a good chunk, and from calling one.

import { isCodeFile } from "./chunker.ts";
import { DF_CAP } from "./index.ts";
import type { HfyIndex } from "./index.ts";
import { queryTerms } from "./query-terms.ts";
import { isAscii, nameKey, references, tokenize } from "./tokenize.ts";
import { stem } from "./stem.ts";
import { sha256, splitLines } from "./hash.ts";
import { decode } from "./safe-read.ts";

/** BM25: how fast repeated words saturate, how much length counts, and what a word in the symbol's name or in the path is worth in occurrences. */
export const BM25 = { k1: 1.2, b: 0.5, sym: 3, path: 1 };
/** How many files are opened up in full, how many top chunks pass evidence along calls. */
export const REACH = { files: 6, spread: 8 };

export interface SearchOptions {
  /** Hits in the list. */
  readonly k?: number;
  /** Model weights, for experiments. */
  readonly weights?: Partial<Record<Feature, number>>;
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
  readonly tokens: number;
  readonly features: Features;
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

/** PLACEHOLDER until fitted. */
export const MODEL: Record<Feature | "bias", number> = { bias: -4, text: 0, rel: 6, cover: 0, near: 0, sym: 0, named: 0, path: 0, file: 0, sibling: 0, callee: 0, caller: 0, define: 0, mention: 0, preamble: 0, prose: 0, test: 0, loose: 0, size: 0, pair: 0, prf: 0, comment: 0 };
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

/**
 * What is known about a candidate. All values lie between 0 and about 1, so the weights can be compared.
 *   text      BM25 of the chunk, as a share of the most it could be for this question
 *   rel       the same, as a share of the best chunk's
 *   cover     share (idf) of the question's words in the chunk          near     the same within its best 12 lines
 *   sym       share of the question's words in the symbol's name        named    share of the symbol's name that the question says
 *   path      share of the question's words in the path                 file     share of the question's words anywhere in the file
 *   sibling   rel of the best other chunk of the file
 *   callee    called by a good chunk (its rel)                          caller   calls a good chunk
 *   define / mention   defines / calls or mentions a name written in the question
 */
export const FEATURES = ["text", "rel", "cover", "near", "sym", "named", "path", "file", "sibling", "callee", "caller", "define", "mention", "preamble", "prose", "test", "loose", "size", "pair", "prf", "comment"] as const;
export type Feature = (typeof FEATURES)[number];
export type Features = Record<Feature, number>;

interface Term { term: string; idf: number; df: number; weight: number }
interface Name { key: string; idf: number }
interface Cand { id: number; path: string; fileId: number; start: number; end: number; symbol: string | null; own: number; score: number; refs: Set<string>; have: Set<string>; tokens: number; f: Features; bag: string[] }

export function searchIndex(ix: HfyIndex, query: string, opts: SearchOptions = {}): SearchResult {
  const t0 = performance.now();
  const k = opts.k ?? 60;
  const w = { ...MODEL, ...(opts.weights ?? {}) };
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
  const cols: [number, number, number, number] = [1, BM25.sym, BM25.path, 0];
  if (use.length > 0) {
    const m = use.map((t) => quote(t.term)).join(" OR ");
    for (const r of topChunks(ix, `{body sym path} : (${m})`, cols, 150)) ids.add(r.id);
    for (const r of topChunks(ix, `sym : (${m})`, [0, 1, 0, 0], 40)) ids.add(r.id);
  }
  for (const n of names) {
    for (const id of definitions(n.key, 20)) ids.add(id);
    for (const r of topChunks(ix, `refs : ${quote(n.key)}`, [0, 0, 0, 1], 40)) ids.add(r.id);
  }

  // stage 2: describe every candidate from the live text
  const askTests = wantsTests(query);
  const specQ = isSpecQuestion(query);
  const total = Math.max(1e-9, all.reduce((n, t) => n + t.idf, 0));
  const nameTotal = Math.max(1e-9, names.reduce((n, x) => n + x.idf, 0));
  const idfBy = new Map(present.map((t) => [t.term, t.idf]));
  const share = (ts: Iterable<string>): number => [...ts].reduce((n, t) => n + (idfBy.get(t) ?? 0), 0) / total;
  const { k1, b } = BM25;
  const cands = new Map<number, Cand>();
  // neighbouring words of the question that are also close together in the code
  const seq = queryTerms(query).inOrder.map(stem).filter((t) => idfBy.has(t));
  const pairs: [string, string, number][] = seq.slice(1).map((t, i) => [seq[i] as string, t, (idfBy.get(t) as number) + (idfBy.get(seq[i] as string) as number)] as [string, string, number]).filter(([x, y]) => x !== y);
  const pairTotal = Math.max(1e-9, pairs.reduce((n, p) => n + p[2], 0));
  const pairShare = (ts: string[]): number => {
    if (pairs.length === 0) return 0;
    const pos = new Map<string, number[]>();
    ts.forEach((t, i) => { if (idfBy.has(t)) (pos.get(t) ?? pos.set(t, []).get(t)!).push(i); });
    return pairs.reduce((n, [x, y, v]) => n + ((pos.get(x) ?? []).some((i) => (pos.get(y) ?? []).some((j) => Math.abs(i - j) <= 4)) ? v : 0), 0) / pairTotal;
  };
  const load = (id: number): Cand | null => {
    const had = cands.get(id);
    if (had !== undefined) return had;
    const c = ix.place(id);
    const file = c === undefined ? null : files.get(c.path);
    if (c === undefined || file === null) return null;
    const lines = file.lines.slice(c.start - 1, c.end);
    const text = lines.join("\n");
    const tf = new Map<string, number>();
    const lineTerms: string[][] = [];
    const allToks: string[] = [];
    let length = 0;
    for (const l of lines) {
      const ts = tokenize(l);
      length += ts.length;
      allToks.push(...ts);
      const hit = ts.filter((t) => idfBy.has(t));
      for (const t of hit) tf.set(t, (tf.get(t) ?? 0) + 1);
      lineTerms.push(hit);
    }
    const symT = new Set(c.symbol === null ? [] : tokenize(c.symbol));
    const pathT = new Set(tokenize(c.path));
    const norm = k1 * (1 - b + (b * length) / 150);
    let own = 0;
    for (const t of present) {
      const n = (tf.get(t.term) ?? 0) + (symT.has(t.term) ? BM25.sym : 0) + (pathT.has(t.term) ? BM25.path : 0);
      if (n > 0) own += (t.idf * n * (k1 + 1)) / (n + norm);
    }
    let near = 0;
    for (let i = 0; i < lines.length; i += 4) near = Math.max(near, share(new Set(lineTerms.slice(i, i + 12).flat())));
    const refs = new Set(references(text, c.symbol));
    const key = c.symbol === null ? "" : nameKey(c.symbol);
    const have = new Set([...tf.keys(), ...symT].filter((t) => idfBy.has(t)));
    const code = isCodeFile(c.path);
    const f: Features = {
      text: own / (total * (k1 + 1)), rel: 0, cover: share(have), near,
      sym: share(symT), named: symT.size === 0 ? 0 : [...symT].filter((t) => idfBy.has(t)).length / symT.size, path: share(pathT),
      file: 0, sibling: 0, callee: 0, caller: 0,
      define: names.filter((n) => n.key === key).reduce((n, x) => n + x.idf, 0) / nameTotal,
      mention: names.filter((n) => n.key !== key && refs.has(n.key)).reduce((n, x) => n + x.idf, 0) / nameTotal,
      preamble: code && c.kind === "preamble" ? 1 : 0, prose: !code && !specQ ? 1 : 0, test: !askTests && isTestFile(c.path) ? 1 : 0,
      loose: code && c.kind === "window" && c.symbol === null ? 1 : 0, size: Math.log(1 + text.length / 4) / 8,
      pair: pairShare(allToks), prf: 0, comment: share(new Set(lines.flatMap((l, i) => (/^\s*(?:\/\/|\/?\*|#|"""|''')|\s(?:\/\/|#)\s/.test(l) ? (lineTerms[i] as string[]) : [])))),
    };
    // evidence for passing on: imports, prose and tests are weak sources
    const good = own * (f.preamble === 1 ? 0.25 : 1) * (f.prose === 1 ? 0.3 : 1) * (f.test === 1 ? 0.35 : 1) + total * (2 * f.define + f.mention);
    const cand: Cand = { ...c, bag: allToks, own: good, score: 0, refs, have, tokens: text.length / 4, f };
    cands.set(id, cand);
    return cand;
  };
  for (const id of ids) load(id);
  const byOwn = (x: Cand, y: Cand): number => y.own - x.own || byPlace(x, y);

  // the files that hold most of the question between them are opened up in full: the second and third place of an answer often share few words with it
  const fileShare = (): Map<number, number> => {
    const m = new Map<number, Set<string>>();
    for (const c of cands.values()) {
      const s = m.get(c.fileId) ?? new Set<string>();
      m.set(c.fileId, s);
      for (const t of c.have) s.add(t);
    }
    return new Map([...m].map(([id, s]) => [id, share(s)]));
  };
  {
    const sh = fileShare();
    const best = new Map<number, { x: number; path: string }>();
    for (const c of cands.values()) {
      const x = (sh.get(c.fileId) as number) * Math.max(c.own, 0);
      if (x > (best.get(c.fileId)?.x ?? 0)) best.set(c.fileId, { x, path: c.path });
    }
    const inFile = db.prepare("SELECT id FROM chunks WHERE file_id = ? ORDER BY start LIMIT 200");
    const top = [...best].sort((x, y) => y[1].x - x[1].x || (x[1].path < y[1].path ? -1 : 1)).slice(0, REACH.files);
    for (const [f] of top) for (const row of inFile.all(f) as { id: number }[]) load(row.id);
  }

  // evidence along calls: from each of the best chunks to the few symbols its names can mean, and to its callers
  const strongest = [...cands.values()].sort(byOwn).slice(0, REACH.spread);
  const topOwn = Math.max(1e-9, strongest[0]?.own ?? 0);
  for (const c of strongest) {
    const give = (id: number, what: "callee" | "caller", x: number): void => {
      const d = id === c.id ? null : load(id);
      if (d !== null) d.f[what] = Math.max(d.f[what], x);
    };
    for (const r of [...c.refs].slice(0, 60)) {
      const defs = definitions(r, 6);
      if (defs.length > 0 && defs.length <= 5) for (const d of defs) give(d, "callee", c.own / topOwn / defs.length); // a name with many meanings says little
    }
    const key = c.symbol === null ? "" : nameKey(c.symbol).replace(/[^\p{L}\p{N}]/gu, "");
    if (key !== "") {
      const rows = db.prepare("SELECT rowid AS id FROM fts WHERE fts MATCH ? LIMIT 9").all(`refs : ${quote(key)}`) as { id: number }[];
      if (rows.length <= 8) for (const row of rows) give(row.id, "caller", c.own / topOwn);
    }
  }

  { // words that set the best chunks apart, as a second question
    const w2 = new Map<string, number>();
    for (const c of [...cands.values()].sort(byOwn).slice(0, 5)) {
      const tf = new Map<string, number>();
      for (const t of c.bag) if (!idfBy.has(t) && t.length > 2) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const [t, n] of tf) w2.set(t, (w2.get(t) ?? 0) + (c.own / topOwn) * (n / (n + 1.5)));
    }
    const pick = [...w2].map(([t, x]) => [t, x * idfOf(N, ix.dfOf(quote(t)).estimate)] as [string, number]).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 12);
    const tot = Math.max(1e-9, pick.reduce((n, p) => n + p[1], 0));
    for (const c of cands.values()) { const b = new Set(c.bag); c.f.prf = pick.reduce((n, [t, x]) => n + (b.has(t) ? x : 0), 0) / tot; }
  }
  const sh = fileShare();
  const firstTwo = new Map<number, [number, number]>();
  for (const c of cands.values()) {
    const t = firstTwo.get(c.fileId) ?? [0, 0];
    firstTwo.set(c.fileId, c.own > t[0] ? [c.own, t[0]] : c.own > t[1] ? [t[0], c.own] : t);
  }
  for (const c of cands.values()) {
    const t = firstTwo.get(c.fileId) as [number, number];
    c.f.rel = c.own / topOwn;
    c.f.sibling = (c.own === t[0] ? t[1] : t[0]) / topOwn;
    c.f.file = sh.get(c.fileId) as number;
    c.score = 1 / (1 + Math.exp(-(w.bias + FEATURES.reduce((n, k) => n + (w[k] ?? 0) * c.f[k], 0))));
  }
  const ranked = [...cands.values()].sort((x, y) => y.score - x.score || byPlace(x, y));
  const hits = ranked.slice(0, k).map((c) => ({ chunkId: c.id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, score: c.score, cover: c.f.cover, tokens: c.tokens, features: c.f }));
  const missing = all.filter((t) => t.df === 0).reduce((n, t) => n + t.idf, 0);
  return {
    hits, notFound, exactIdentifier, files,
    missingShare: total > 0 ? missing / total : 0,
    topCover: Math.max(0, ...hits.slice(0, 5).map((h) => h.cover)),
    terms: use.map((t) => t.term),
    ms: performance.now() - t0,
  };
}
