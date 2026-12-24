// Query side. The question is first sorted into one of three kinds, because they need different evidence:
//   callers    "what calls X?"          the call sites of X, and only those: a few lines around each
//   name       "what does X do?"        the definition of X, and only that
//   behaviour  everything else          the chunks that hold the question's words, and what the best of them call
// Two stages keep the cost independent of the size of the repository:
//   1. candidates  a few hundred chunks from the inverted index: BM25 over the question's words (words in DF_CAP chunks or more are left to stage 2), the
//                  symbol table, and the references column (who calls or mentions a name; written at build time, so finding callers is a lookup, not a scan)
//   2. score       every candidate is read live and scored with ALL the question's words

import { isCodeFile } from "./chunker.ts";
import { DF_CAP } from "./index.ts";
import type { HfyIndex } from "./index.ts";
import { queryTerms } from "./query-terms.ts";
import { nameKey, references, tokenize } from "./tokenize.ts";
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
  /** Score of a name written in the question, in units of its idf: the chunk defines it / calls or mentions it. */
  readonly define: number;
  readonly mention: number;
  /** Share of its score that a good chunk passes on to the functions it calls, and how many of the best chunks do so. */
  readonly callee: number;
  readonly spread: number;
  /** Multipliers for tests, for files that are not code, and for the opening section (imports) of a code file. */
  readonly test: number;
  readonly prose: number;
  readonly preamble: number;
  /** Chunks taken from the inverted index to be read and scored. */
  readonly pool: number;
}
export const DEFAULT_WEIGHTS: Weights = { k1: 2, b: 0.75, sym: 3, path: 1, define: 2, mention: 1, callee: 0.25, spread: 16, test: 0.35, prose: 0.3, preamble: 0.25, pool: 80 };

export interface SearchOptions {
  /** Hits in the list. */
  readonly k?: number;
  readonly weights?: Partial<Weights>;
  /** Treat every question as "behaviour" (for measuring what the other two kinds are worth). */
  readonly plain?: boolean;
}

export type Intent = "callers" | "name" | "behaviour";

export interface Hit {
  readonly chunkId: number;
  readonly path: string;
  /** The lines to show: the chunk, or for a call site the lines around the call. */
  readonly start: number;
  readonly end: number;
  readonly symbol: string | null;
  readonly score: number;
  /** Share (idf-weighted) of the question's words that this chunk holds. */
  readonly cover: number;
}

export interface SearchResult {
  readonly intent: Intent;
  /** Best first. */
  readonly hits: readonly Hit[];
  /** How many of the first hits answer a "callers" or "name" question by themselves. 0 for "behaviour". */
  readonly direct: number;
  /** Query terms that occur nowhere in the index. */
  readonly notFound: readonly string[];
  /** Idf-weighted share of the query terms that occur nowhere in the index (0..1). */
  readonly missingShare: number;
  /** Best idf-weighted share of the query terms held by one of the top 5 hits. */
  readonly topCover: number;

  /** Names written in the question (camelCase, snake_case, or with "()") that occur nowhere in the indexed code. */
  readonly unknownNames: readonly string[];
  /** The question asks who calls these names, and nothing does (outside tests, unless it asks for tests). */
  readonly uncalled: readonly string[];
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
/** Does the question ask who calls something ("what calls X", "where is X used", "which methods go through X")? Not "what does X call". */
export const asksCallers = (q: string): boolean => {
  if (/\b(?:callers?|users?|usages?|uses|invocations?|consumers?) of\b|\bcall[- ]?sites?\b/i.test(q)) return true;
  if (!/\b(?:what|who|which|where|when|find|list|show|all|every|any(?:thing|one|body)?|places?)\b/i.test(q)) return false;
  if (/\b(?:do|did|does)\s+(?:we|you|i|they|people)\b[^.?!]*\b(?:call|invoke|use|run|trigger|rely on|depend on|instantiate)\b/i.test(q)) return true; // "where do we use X"
  if (/\b(?:does|do|did)\b[^.?!]*\b(?:call|invoke|use|run|trigger|rely on|depend on)\b/i.test(q)) return false; // "what does X use"
  return /\b(?:calls?|called|calling|callers?|invokes?|invoked|invoking|uses|used|using|usages?|runs|triggers|instantiates?|instantiated|references|referenced|relies on|rely on|depends? on|goe?s? through|goes through)\b/i.test(q);
};
/** Does the question ask what a name is ("what does X do", "where is X defined", or just "X")? */
export const asksDefinition = (q: string): boolean => /\b(?:what|how|where|explain|describe|show|find|define[ds]?|definition|purpose|meaning)\b/i.test(q) || !/\s/.test(q.trim());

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
  private _code: string[] | null = null;
  /** The lines with comments and doc strings blanked out, for telling a call from a mention in prose. Heuristic: strings are not parsed. */
  get code(): string[] {
    if (this._code !== null) return this._code;
    const py = /^\s*(?:def|class|import|from)\b/m.test(this.lines.slice(0, 200).join("\n")) && !this.lines.some((l) => /^\s*(?:\/\/|\/\*)/.test(l));
    let closing = "";
    this._code = this.lines.map((line) => {
      let l = line;
      let out = "";
      for (;;) {
        if (closing !== "") {
          const at = l.indexOf(closing);
          if (at < 0) return out;
          l = l.slice(at + closing.length);
          closing = "";
        }
        const m = (py ? /^(\s*[rRbBuUfF]{0,2})("""|''')|(?:^|\s)(#)/ : /(^|[^:"'`*])(\/\*)|(?:^|\s)(\/\/)/).exec(l);
        if (m === null) return out + l;
        out += l.slice(0, m.index);
        if (m[2] === undefined) return out;
        closing = m[2] === "/*" ? "*/" : m[2];
        l = l.slice(m.index + m[0].length);
      }
    });
    return this._code;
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

interface Term { term: string; idf: number; df: number }
interface Name { key: string; idf: number; defs: number[]; parts: string[] }
interface Cand { id: number; path: string; start: number; end: number; symbol: string | null; score: number; cover: number; text: string }

/** Lines shown on each side of a call. */
const CALL_CONTEXT = 6;
/** More words than this beside the name, and the question is about more than the name. */
const NAME_ONLY_WORDS = 2;

export function searchIndex(ix: HfyIndex, query: string, opts: SearchOptions = {}): SearchResult {
  const t0 = performance.now();
  const k = opts.k ?? 60;
  const w: Weights = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
  const qt = queryTerms(query);
  const N = Math.max(1, ix.totalChunks());
  const files = new LiveFiles(ix);
  const db = ix.db;
  const askTests = wantsTests(query);
  const specQ = isSpecQuestion(query);
  const skipTest = (path: string): boolean => !askTests && isTestFile(path);

  // the question's words
  const tokens = [...new Set([...qt.words.flatMap((x) => tokenize(x)), ...tokenize(qt.identifiers.join(" "))])];
  const all: Term[] = tokens.slice(0, 64).map((term) => {
    const d = ix.dfOf(quote(term));
    return { term, df: d.seen, idf: idfOf(N, d.estimate) };
  });
  const total = Math.max(1e-9, all.reduce((n, t) => n + t.idf, 0));
  const notFound = all.filter((t) => t.df === 0).map((t) => t.term);
  const present = all.filter((t) => t.df > 0).sort((a, b) => b.idf - a.idf || (a.term < b.term ? -1 : 1)).slice(0, MAX_TERMS);

  // the question's names, as written in code: identifiers, and words followed by "()"
  const symStmt = db.prepare("SELECT s.chunk_id AS id FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? ORDER BY f.path, s.start LIMIT ?");
  const definitions = (key: string, max: number): number[] => (symStmt.all(key, max) as { id: number }[]).map((r) => r.id);
  const nameOf = (text: string): Name | null => {
    const key = nameKey(text.split(/[./]/).pop() as string);
    if (key.length < 2) return null;
    const d = ix.dfOf(`refs : ${quote(key)}`);
    const defs = definitions(key, 20);
    return d.seen === 0 && defs.length === 0 ? null : { key, idf: idfOf(N, d.estimate), defs, parts: tokenize(text) };
  };
  const names = new Map<string, Name>();
  const unknownNames: string[] = [];
  let uncalled: string[] = [];
  for (const i of [...qt.identifiers, ...[...query.matchAll(/([\p{L}_$][\p{L}\p{N}_$]*)\(\)/gu)].map((m) => m[1] as string)]) {
    const n = nameOf(i);
    if (n !== null) names.set(n.key, n);
    else if (/^\w+$/.test(i) && (/[^_]_[^_]|[a-z][A-Z]/.test(i) || query.includes(`${i}()`))) unknownNames.push(i);
  }

  // stage 1: candidates
  const ids = new Set<number>();
  const walk = present.filter((t) => t.df < DF_CAP);
  // if every word is common, the two rarest are walked anyway (that case is linear in the length of those two lists)
  const use = walk.length > 0 || names.size > 0 ? walk : present.slice(0, 2);
  if (use.length > 0) {
    const m = use.map((t) => quote(t.term)).join(" OR ");
    for (const r of topChunks(ix, `{body sym path} : (${m})`, [1, w.sym, w.path, 0], w.pool)) ids.add(r.id);
  }
  for (const n of names.values()) {
    for (const id of n.defs) ids.add(id);
    for (const r of topChunks(ix, `refs : ${quote(n.key)}`, [0, 0, 0, 1], 40)) ids.add(r.id);
  }

  // stage 2: score the live text
  const idfBy = new Map(present.map((t) => [t.term, t.idf]));
  const cands = new Map<number, Cand>();
  const load = (id: number): Cand | null => {
    const had = cands.get(id);
    if (had !== undefined) return had;
    const c = ix.place(id);
    const file = c === undefined ? null : files.get(c.path);
    if (c === undefined || file === null) return null;
    const text = file.lines.slice(c.start - 1, c.end).join("\n");
    const toks = tokenize(text);
    const tf = new Map<string, number>();
    for (const t of toks) if (idfBy.has(t)) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of c.symbol === null ? [] : new Set(tokenize(c.symbol))) if (idfBy.has(t)) tf.set(t, (tf.get(t) ?? 0) + w.sym);
    const cover = [...tf.keys()].reduce((n, t) => n + (idfBy.get(t) as number), 0) / total;
    for (const t of new Set(tokenize(c.path))) if (idfBy.has(t)) tf.set(t, (tf.get(t) ?? 0) + w.path);
    const norm = w.k1 * (1 - w.b + (w.b * toks.length) / 150);
    let score = 0;
    for (const [t, n] of tf) score += ((idfBy.get(t) as number) * n * (w.k1 + 1)) / (n + norm);
    const code = isCodeFile(c.path);
    score *= (skipTest(c.path) ? w.test : 1) * (!code && !specQ ? w.prose : 1) * (code && c.kind === "preamble" ? w.preamble : 1);
    const refs = names.size === 0 ? null : new Set(references(text, c.symbol));
    const key = c.symbol === null ? "" : nameKey(c.symbol);
    for (const n of names.values()) score += n.idf * (n.key === key ? w.define : refs?.has(n.key) === true ? w.mention : 0) * (skipTest(c.path) ? w.test : 1) * (c.kind === "preamble" ? w.preamble : 1);
    const cand: Cand = { id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, score, cover, text };
    cands.set(id, cand);
    return cand;
  };
  for (const id of ids) load(id);
  const order = (x: { score: number; path: string; start: number }, y: { score: number; path: string; start: number }): number => y.score - x.score || byPlace(x, y);

  // what the best chunks call is probably part of the answer, even if it shares few words with the question
  if (w.callee > 0) {
    const gain = new Map<number, number>();
    for (const c of [...cands.values()].sort(order).slice(0, w.spread)) {
      for (const r of [...new Set(references(c.text, c.symbol))].slice(0, 60)) {
        const defs = definitions(r, 6);
        if (defs.length === 0 || defs.length > 5) continue; // a name with many meanings says little
        for (const d of defs) if (d !== c.id) gain.set(d, Math.max(gain.get(d) ?? 0, (w.callee * c.score) / defs.length));
      }
    }
    for (const [id, x] of gain) {
      const c = load(id);
      if (c !== null) c.score += x * (skipTest(c.path) ? w.test : 1);
    }
  }
  const ranked: Hit[] = [...cands.values()].filter((c) => c.score > 0).sort(order).map((c) => ({ chunkId: c.id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, score: c.score, cover: c.cover }));

  // questions about one name are answered from the symbol table and the references, not by ranking
  let intent: Intent = "behaviour";
  let direct: Hit[] = [];
  if (opts.plain !== true) {
    const own = [...names.values()].filter((n) => n.defs.length > 0);
    if (asksCallers(query)) {
      // a plain word can be the name too ("the private stringify helper"): the rarest word that is exactly the name of a symbol with one or two definitions
      const word = own.length > 0 ? [] : qt.words.map((x) => nameOf(x)).filter((n): n is Name => n !== null && n.defs.length > 0 && n.defs.length <= 2 && n.idf > 0).sort((a, b) => b.idf - a.idf || (a.key < b.key ? -1 : 1)).slice(0, 1);
      const asked = own.length > 0 ? own : word.length > 0 ? word : [...names.values()]; // the last: functions of a library, called here but defined elsewhere
      direct = asked.flatMap((n) => callSites(ix, files, n, skipTest, load));
      if (direct.length > 0) intent = "callers";
      else uncalled = own.map((n) => n.key);
    } else if (own.length > 0 && asksDefinition(query)) {
      const inNames = new Set(own.flatMap((n) => n.parts));
      const beside = new Set(qt.inOrder.map((x) => stem(x)).filter((t) => !inNames.has(t)));
      if (beside.size <= NAME_ONLY_WORDS) {
        direct = own.flatMap((n) => definitionHits(ix, n, skipTest));
        if (direct.length > 0) intent = "name";
      }
    }
  }
  const covered = (h: Hit): boolean => direct.some((d) => d.path === h.path && d.start <= h.end && h.start <= d.end);
  const hits = [...direct, ...ranked.filter((h) => !covered(h))].slice(0, k);
  const missing = all.filter((t) => t.df === 0).reduce((n, t) => n + t.idf, 0);
  return {
    intent, hits, notFound, files,
    direct: Math.min(direct.length, hits.length),
    unknownNames, uncalled,
    missingShare: missing / total,
    topCover: Math.max(0, ...hits.filter((h) => isCodeFile(h.path) || specQ).slice(0, 5).map((h) => h.cover)),
    terms: use.map((t) => t.term),
    ms: performance.now() - t0,
  };
}

/** The definitions of a name, whole. Tests only if there is nothing else. */
function definitionHits(ix: HfyIndex, n: Name, skipTest: (path: string) => boolean): Hit[] {
  const rows = ix.db.prepare('SELECT s.chunk_id AS chunkId, f.path AS path, s.start AS start, s."end" AS "end", s.name AS symbol FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? ORDER BY f.path, s.start LIMIT 20').all(n.key) as { chunkId: number; path: string; start: number; end: number; symbol: string }[];
  const real = rows.filter((r) => !skipTest(r.path) && isCodeFile(r.path));
  return (real.length > 0 ? real : rows).map((r) => ({ ...r, score: n.idf, cover: 1 }));
}

/** "JSON.stringify(" does not call the repository's own stringify. */
const BUILT_IN = /\b(?:JSON|Math|Object|Array|Number|String|Promise|Reflect|Symbol|Date|console)\.$/;

/** Where a name is called: the lines around each call. Places that only mention it (imports, types) count only if nothing calls it. */
function callSites(ix: HfyIndex, files: LiveFiles, n: Name, skipTest: (path: string) => boolean, score: (id: number) => { score: number; cover: number } | null): Hit[] {
  const rows = ix.db.prepare('SELECT rowid AS id FROM fts WHERE fts MATCH ? LIMIT 400').all(`refs : ${quote(n.key)}`) as { id: number }[];
  const calls: Hit[] = [];
  const mentions: Hit[] = [];
  let read = 0;
  for (const { id } of rows) {
    const c = ix.place(id);
    if (c === undefined || skipTest(c.path) || !isCodeFile(c.path)) continue;
    if (c.symbol !== null && nameKey(c.symbol) === n.key) continue; // inside its own definition
    const lines = files.get(c.path)?.code;
    if (lines === undefined) continue;
    const s = ++read <= 100 ? score(id) : null;
    for (let l = c.start; l <= Math.min(c.end, lines.length); l++) {
      for (const m of (lines[l - 1] as string).matchAll(/([\p{L}_$][\p{L}\p{N}_$]*)(\()?/gu)) {
        if (nameKey(m[1] as string).replaceAll("$", "") !== n.key) continue;
        const before = (lines[l - 1] as string).slice(0, m.index);
        if (/\b(?:def|function\*?|func|fn|class|interface|type|struct)\s+(?:\([^)]*\)\s*)?$/.test(before) || BUILT_IN.test(before)) continue; // a definition, or a method of the language itself
        const called = m[2] !== undefined;
        const h: Hit = { chunkId: id, path: c.path, start: Math.max(c.start, l - CALL_CONTEXT), end: Math.min(c.end, l + CALL_CONTEXT), symbol: c.symbol, score: s?.score ?? 0, cover: s?.cover ?? 0 };
        (called ? calls : mentions).push(h);
        break;
      }
    }
  }
  const out: Hit[] = [];
  for (const h of (calls.length > 0 ? calls : mentions).sort(byPlace)) {
    const last = out[out.length - 1];
    if (last !== undefined && last.path === h.path && last.chunkId === h.chunkId && h.start <= last.end + 1) out[out.length - 1] = { ...last, end: Math.max(last.end, h.end) };
    else out.push(h);
  }
  return out.sort((a, b) => b.score - a.score || byPlace(a, b));
}
