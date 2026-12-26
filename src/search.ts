// Query side. The question is first sorted into one of three kinds, because they need different evidence:
//   callers    "what calls X?"          the call sites of X, and only those: a few lines around each
//   name       "what does X do?"        the definition of X, and only that
//   behaviour  everything else          the chunks that hold the question's words, and what the best of them call
// Two stages keep the cost independent of the size of the repository:
//   1. candidates  a few hundred chunks from the inverted index: BM25 over the question's words (words in DF_CAP chunks or more are left to stage 2), the
//                  symbol table, and the references column (who calls or mentions a name; written at build time, so finding callers is a lookup, not a scan)
//   2. score       every candidate is read live and scored with ALL the question's words

import { findCallers, type CallSite, type Callers } from "./callers.ts";
import { isCodeFile, keyOf } from "./chunker.ts";
import { DF_CAP } from "./index.ts";
import type { HfyIndex } from "./index.ts";
import { queryTerms } from "./query-terms.ts";
import { lex, type Lexed, type TextKind } from "./lexer.ts";
import { asksDefinition, callerTargets, fileNameIn, isSpecQuestion, wantsTests } from "./question.ts";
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
  /** The same for a word in the name of a class or function that the chunk lies in. */
  readonly around: number;
  /** Score of a name written in the question, in units of its idf: the chunk defines it / calls or mentions it. */
  readonly define: number;
  readonly mention: number;
  /** Share of its score that a good chunk passes on to the functions it calls, and how many of the best chunks do so. */
  readonly callee: number;
  readonly spread: number;
  /** Multipliers for tests, for files that are not code, and for imports. */
  readonly test: number;
  readonly prose: number;
  readonly imports: number;
  /** Chunks taken from the inverted index to be read and scored. */
  readonly pool: number;
}
export const DEFAULT_WEIGHTS: Weights = { k1: 2, b: 0.75, sym: 3, path: 1, around: 1, define: 2, mention: 1, callee: 0.25, spread: 16, test: 0.35, prose: 0.3, imports: 0.1, pool: 80 };

export interface SearchOptions {
  /** Hits in the list. */
  readonly k?: number;
  readonly weights?: Partial<Weights>;
  /** Treat every question as "behaviour" (for measuring what the other two kinds are worth). */
  readonly plain?: boolean;
  /** The person's question, if `query` is something made from it: it alone says whether tests and documents are wanted. */
  readonly asked?: string;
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
  /** For a definition: the functions and classes directly inside it. */
  readonly members?: readonly Member[];
  /** For a definition: its end is a guess. */
  readonly unsure?: boolean;
}

export interface Member { readonly name: string; readonly line: number; readonly end: number }

/** How many definitions of a name there are, and how many of them are among the hits. */
export interface Definitions { readonly name: string; readonly found: number; readonly inTests: number; readonly listed: number }

export interface SearchResult {
  readonly intent: Intent;
  /** Best first. */
  readonly hits: readonly Hit[];
  /** How many of the first hits answer a "callers" or "name" question by themselves. 0 for "behaviour". */
  readonly direct: number;
  /** Words of the question, as written, that occur nowhere in the index. A fact about words: the thing may still be there under another name. */
  readonly notFound: readonly string[];
  /** Names written in the question (camelCase or snake_case) that occur nowhere in the index as a name, though their parts may. */
  readonly unknownNames: readonly string[];
  /** One entry for each name whose callers the question asks for. */
  readonly callers: readonly Callers[];
  /** One entry for each name whose definition the question asks for. */
  readonly definitions: readonly Definitions[];
  readonly terms: readonly string[];
  /** The parts of words that the search went by: of a long question only the rarest `MAX_TERMS`. */
  readonly used: readonly string[];
  readonly files: LiveFiles;
  readonly ms: number;
}

const MAX_TERMS = 24;
const TEST_FILE = /(?:^|\/)(?:tests?|__tests__|spec|specs|fixtures?|e2e|testdata)\/|\.(?:test|spec)\.[a-z0-9]+$|(?:^|\/)test_[^/]+$|_test\.[a-z0-9]+$/i;
export const isTestFile = (file: string): boolean => TEST_FILE.test(file);
export const idfOf = (n: number, df: number): number => Math.log(1 + (n - df + 0.5) / (df + 0.5));
/** The columns of the full text that hold words; `refs` holds names. */
export const WORDS = "{body sym path around}";
export const quote = (t: string): string => `"${t}"`;

class LiveFile {
  readonly path: string;
  readonly text: string;
  readonly lines: string[];
  private readonly buf: Buffer;
  private _sha: string | null = null;
  constructor(path: string, buf: Buffer) {
    this.path = path;
    this.buf = buf;
    this.text = decode(buf);
    this.lines = splitLines(this.text);
  }
  private _lexed: Lexed | null = null;
  private get lexed(): Lexed {
    return (this._lexed ??= lex(this.path, this.text));
  }
  private _code: string[] | null = null;
  /** The lines with comments and strings blanked out, for telling a call from a mention. */
  get code(): string[] {
    return (this._code ??= splitLines(this.lexed.code));
  }
  get limited(): boolean {
    return this.lexed.limited;
  }
  private starts: number[] | null = null;
  /** What was blanked out at this place (line from 1, column from 0), or null if it is code. */
  kindAt(line: number, column: number): TextKind | null {
    if (this.starts === null) {
      this.starts = [0];
      for (let n = this.text.indexOf("\n"); n >= 0; n = this.text.indexOf("\n", n + 1)) this.starts.push(n + 1);
    }
    const at = (this.starts[line - 1] ?? 0) + column;
    const s = this.lexed.segments;
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((s[mid] as readonly [number, number, TextKind])[1] <= at) lo = mid + 1;
      else hi = mid;
    }
    const seg = s[lo];
    return seg !== undefined && seg[0] <= at ? seg[2] : null;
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
      f = buf === null ? null : new LiveFile(path, buf);
      this.cache.set(path, f);
    }
    return f;
  }
}

/**
 * The best k chunks of one FTS query. Equal scores are ordered by path and line, never by row id: row ids depend on the order in which files were edited.
 * If a run of equal scores crosses the cut, more rows are read until the run ends (or 4,000 rows).
 */
export function topChunks(ix: HfyIndex, match: string, weights: readonly [number, number, number, number, number], k: number): { id: number; s: number }[] {
  const stmt = ix.db.prepare("SELECT rowid AS id, bm25(fts, ?, ?, ?, ?, ?) AS s FROM fts WHERE fts MATCH ? ORDER BY s LIMIT ?");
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
export type Place = { path: string; start: number };
export const byPlace = (a: Place, b: Place): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.start - b.start);

interface Term { term: string; idf: number; df: number }
interface Name { text: string; key: string; idf: number; defs: number[]; parts: string[] }
interface Cand { id: number; path: string; start: number; end: number; symbol: string | null; score: number; text: string }

/** Most definitions of one name that are listed. */
const MAX_DEFINITIONS = 20;
/** Lines shown on each side of a call. */
const CALL_CONTEXT = 6;
/** More words than this beside the name, and the question is about more than the name. */
const NAME_ONLY_WORDS = 2;

export function searchIndex(ix: HfyIndex, query: string, opts: SearchOptions = {}): SearchResult {
  return ix.read(() => search(ix, query, opts));
}

function search(ix: HfyIndex, query: string, opts: SearchOptions): SearchResult {
  const t0 = performance.now();
  const k = opts.k ?? 60;
  const w: Weights = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
  const qt = queryTerms(query);
  const N = Math.max(1, ix.totalChunks());
  const files = new LiveFiles(ix);
  const db = ix.db;
  const askTests = wantsTests(opts.asked ?? query);
  const specQ = isSpecQuestion(opts.asked ?? query);
  const skipTest = (path: string): boolean => !askTests && isTestFile(path);

  // the question's words
  const tokens = [...new Set([...qt.words.flatMap((x) => tokenize(x)), ...tokenize(qt.identifiers.join(" "))])];
  const all: Term[] = tokens.slice(0, 64).map((term) => {
    const d = ix.dfOf(quote(term));
    return { term, df: d.seen, idf: idfOf(N, d.estimate) };
  });
  // words that occur nowhere, named as the question writes them; a word made of several terms counts if none of them occurs
  const absent = (x: string): boolean => {
    const parts = tokenize(x);
    return parts.length > 0 && parts.every((t) => ix.dfOf(quote(t), 1).seen === 0);
  };
  const notFound = [...new Set(qt.inOrder)].filter(absent);
  const present = all.filter((t) => t.df > 0).sort((a, b) => b.idf - a.idf || (a.term < b.term ? -1 : 1)).slice(0, MAX_TERMS);

  // the question's names, as written in code: identifiers, and words followed by "()"
  const symStmt = db.prepare("SELECT s.chunk_id AS id FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? ORDER BY f.path, s.start LIMIT ?");
  const definitions = (key: string, max: number): number[] => (symStmt.all(key, max) as { id: number }[]).map((r) => r.id);
  const fileExists = (name: string): boolean => db.prepare("SELECT 1 FROM files WHERE path = ?1 OR substr(path, -length(?1) - 1) = '/' || ?1 LIMIT 1").get(name) !== undefined;
  const nameOf = (text: string): Name | null => {
    const key = nameKey(text.split(/[./]/).pop() as string).replaceAll("$", "");
    if (key.length < 2 || !/^[\p{L}\p{N}]+$/u.test(key)) return null;
    const d = ix.dfOf(`refs : ${quote(key)}`);
    const defs = definitions(key, 20);
    return d.seen === 0 && defs.length === 0 ? null : { text, key, idf: idfOf(N, d.estimate), defs, parts: tokenize(text) };
  };
  const names = new Map<string, Name>();
  const unknownNames: string[] = [];
  const written = new Set([...query.matchAll(/([\p{L}_$][\p{L}\p{N}_$.]{0,200})\(\)/gu)].map((m) => m[1] as string));
  const targets = opts.plain === true ? [] : callerTargets(query);
  for (const i of new Set([...qt.identifiers, ...written, ...targets.filter((t) => t.coded).map((t) => t.text)])) {
    const file = written.has(i) ? null : fileNameIn(i);
    if (file !== null && (file.certain || fileExists(i))) continue; // "server.ts" is a file, not the symbol "ts"
    if (i.includes("/") && !/[^_]_+[^_]|[a-z][A-Z]/.test(i.slice(i.lastIndexOf("/") + 1))) continue; // "read/write"
    const n = nameOf(i);
    if (n !== null) names.set(n.key, n);
    else {
      // only compound names: every mention of one is indexed. Of "load()" all that is known is that nothing defines or calls it; the word may well occur.
      // A name with a word that is missing altogether is in the other list.
      const last = i.split(/[./]/).pop() as string;
      if (/^\w+$/.test(last) && /[^_]_[^_]|[a-z][A-Z]/.test(last) && !tokenize(last).some(absent)) unknownNames.push(last);
    }
  }

  // stage 1: candidates
  const ids = new Set<number>();
  const walk = present.filter((t) => t.df < DF_CAP);
  // if every word is common, the two rarest are walked anyway (that case is linear in the length of those two lists)
  const use = walk.length > 0 || names.size > 0 ? walk : present.slice(0, 2);
  if (use.length > 0) {
    const m = use.map((t) => quote(t.term)).join(" OR ");
    for (const r of topChunks(ix, `${WORDS} : (${m})`, [1, w.sym, w.path, 0, w.around], w.pool)) ids.add(r.id);
  }
  for (const n of names.values()) {
    for (const id of n.defs) ids.add(id);
    for (const r of topChunks(ix, `refs : ${quote(n.key)}`, [0, 0, 0, 1, 0], 40)) ids.add(r.id);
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
    for (const t of new Set(tokenize(c.path))) if (idfBy.has(t)) tf.set(t, (tf.get(t) ?? 0) + w.path);
    for (const t of c.around === "" ? [] : new Set(tokenize(c.around))) if (idfBy.has(t)) tf.set(t, (tf.get(t) ?? 0) + w.around);
    const norm = w.k1 * (1 - w.b + (w.b * toks.length) / 150);
    let score = 0;
    for (const [t, n] of tf) score += ((idfBy.get(t) as number) * n * (w.k1 + 1)) / (n + norm);
    const code = isCodeFile(c.path);
    score *= (skipTest(c.path) ? w.test : 1) * (!code && !specQ ? w.prose : 1) * (code && c.kind === "imports" ? w.imports : 1);
    const refs = names.size === 0 ? null : new Set(references(text, c.symbol));
    const key = c.symbol === null ? "" : keyOf(c.path, c.symbol);
    for (const n of names.values()) score += n.idf * (n.key === key ? w.define : refs?.has(n.key) === true ? w.mention : 0) * (skipTest(c.path) ? w.test : 1) * (c.kind === "imports" ? w.imports : 1);
    const cand: Cand = { id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, score, text };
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
  const ranked: Hit[] = [...cands.values()].filter((c) => c.score > 0).sort(order).map((c) => ({ chunkId: c.id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, score: c.score }));

  // questions about one name are answered from the symbol table and the references, not by ranking
  let intent: Intent = "behaviour";
  const direct: Hit[] = [];
  const callers: Callers[] = [];
  const defined: Definitions[] = [];
  if (opts.plain !== true) {
    const asked = new Map<string, Name>();
    for (const { text, coded } of targets) {
      const t = { text: text.split(/::|#|->/).pop() as string, coded }; // "Tag#allowed" and "Tag::allowed": the method, as "tag.allowed" is looked up
      const n = nameOf(t.text);
      if (n !== null && (t.coded || n.defs.length > 0)) asked.set(n.key, { ...n, text: t.text });
    }
    // "JSON" or "URL" is a word of the language, not the function json(), unless a symbol is spelled that way
    const spelled = db.prepare("SELECT 1 FROM symbols WHERE lname = ? AND name = ? LIMIT 1");
    const own = [...names.values()].filter((n) => n.defs.length > 0 && (!/^[A-Z][A-Z0-9]+$/.test(n.text) || spelled.get(n.key, n.text) !== undefined));
    if (asked.size > 0) {
      for (const n of asked.values()) {
        const found = findCallers(ix, (path) => files.get(path), n.text, n.key, skipTest);
        callers.push(found);
        const { calls, values, imports } = found.sites;
        for (const h of around(calls.length > 0 ? calls : values.length > 0 ? values : imports, load)) direct.push(h);
      }
      if (direct.length > 0) intent = "callers";
    } else if (own.length > 0 && asksDefinition(query)) {
      const inNames = new Set(own.flatMap((n) => n.parts));
      const beside = new Set(qt.inOrder.map((x) => stem(x)).filter((t) => !inNames.has(t)));
      if (beside.size <= NAME_ONLY_WORDS) {
        for (const n of own) {
          const d = definitionHits(ix, n, skipTest);
          defined.push(d.count);
          direct.push(...d.hits);
        }
        if (direct.length > 0) intent = "name";
      }
    }
  }
  const covered = (h: Hit): boolean => direct.some((d) => d.path === h.path && d.start <= h.end && h.start <= d.end);
  // the answer to a "callers" or "name" question is never cut to k: what a pack leaves out of it is counted there
  const hits = [...direct, ...ranked.filter((h) => !covered(h))].slice(0, Math.max(k, direct.length));
  return {
    intent, hits, notFound, files, unknownNames, callers,
    definitions: defined,
    direct: direct.length,
    terms: use.map((t) => t.term),
    used: present.map((t) => t.term),
    ms: performance.now() - t0,
  };
}

/** Most definitions a name may have to answer a question that asks for more than what the name is. */
const FEW = 3;
/**
 * A question that holds names of this code but asks for more than what they are: the definitions of these names, and not the places that only share words with the
 * question. Null if none of the names has one to three definitions.
 */
export function onlyNamed(ix: HfyIndex, s: SearchResult, names: readonly string[]): SearchResult | null {
  const hits: Hit[] = [];
  const definitions: Definitions[] = [];
  for (const text of names) {
    const d = definitionHits(ix, { text, key: nameKey(text).replaceAll("$", ""), idf: 1, defs: [], parts: [] }, isTestFile, true);
    if (d.hits.length === 0 || d.count.found > FEW) continue;
    definitions.push(d.count);
    hits.push(...d.hits);
  }
  return hits.length === 0 ? null : { ...s, intent: "name", hits, definitions, direct: hits.length };
}

/** The definitions of a name, whole, with the functions directly inside each. Tests only if there is nothing else. */
function definitionHits(ix: HfyIndex, n: Name, skipTest: (path: string) => boolean, asWritten = false): { hits: Hit[]; count: Definitions } {
  const rows = (ix.db.prepare('SELECT s.chunk_id AS chunkId, s.file_id AS fileId, f.path AS path, s.start AS start, s."end" AS "end", s.name AS symbol, s.unsure AS unsure FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.lname = ? ORDER BY f.path, s.start').all(n.key) as { chunkId: number; fileId: number; path: string; start: number; end: number; symbol: string; unsure: number }[]).filter((r) => !asWritten || r.symbol === n.text);
  const code = rows.filter((r) => isCodeFile(r.path));
  const real = code.filter((r) => !skipTest(r.path));
  const all = real.length > 0 ? real : code.length > 0 ? code : rows;
  const inside = ix.db.prepare('SELECT name, start AS line, "end" AS "end" FROM symbols WHERE file_id = ? AND start > ? AND start <= ? ORDER BY start, "end" DESC');
  const hits = all.slice(0, MAX_DEFINITIONS).map(({ fileId, unsure, ...r }): Hit => {
    const members: Member[] = [];
    let last = 0;
    for (const m of inside.all(fileId, r.start, r.end) as unknown as Member[]) {
      if (m.line <= last) continue; // inside the member before it
      members.push(m);
      last = m.end;
    }
    return { ...r, score: n.idf, ...(isCodeFile(r.path) ? { members } : {}), ...(unsure === 1 ? { unsure: true } : {}) };
  });
  return { hits, count: { name: n.text, found: all.length, inTests: real.length > 0 ? code.length - real.length : 0, listed: hits.length } };
}

/** The lines around each call, best chunk first. Calls close to each other in one chunk share a range. */
function around(sites: readonly CallSite[], load: (id: number) => { score: number } | null): Hit[] {
  const score = new Map<number, number>();
  for (const { row } of sites) if (!score.has(row.id) && score.size < 100) score.set(row.id, load(row.id)?.score ?? 0);
  const out: Hit[] = [];
  for (const { path, line, row } of sites) {
    const h: Hit = { chunkId: row.id, path, start: Math.max(row.start, line - CALL_CONTEXT), end: Math.min(row.end, line + CALL_CONTEXT), symbol: row.symbol, score: score.get(row.id) ?? 0 };
    const last = out[out.length - 1];
    if (last !== undefined && last.path === path && last.chunkId === row.id && h.start <= last.end + 1) out[out.length - 1] = { ...last, end: Math.max(last.end, h.end) };
    else out.push(h);
  }
  return out.sort((a, b) => b.score - a.score || byPlace(a, b));
}
