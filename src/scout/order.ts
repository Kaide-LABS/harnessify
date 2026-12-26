// The order of the candidates for the scout: five views of the same pieces, their ranks added (docs/results/FIND_ORDER.md). The question, the guessed words and the chosen names
// each rank the pieces; so do all words together with the best score in the same file, and all words with none of them counting for more than it is worth in its middle piece.
// The full text finds the candidates of each view, whatever the size of the project; plain code then scores their live text with the exact rule.

import { isCodeFile } from "../chunker.ts";
import type { HfyIndex } from "../index.ts";
import { queryTerms } from "../query-terms.ts";
import { wantsTests } from "../question.ts";
import { DEFAULT_WEIGHTS, LiveFiles, WORDS, byPlace, idfOf, isTestFile, quote } from "../search.ts";
import type { Hit } from "../search.ts";
import { tokenize } from "../tokenize.ts";

/** Pieces that each view takes from the full text. */
const DEEP = 400;
/** What a rank is worth: 1 / (60 + rank). */
const RANK = 60;
const MOST_TERMS = 64;

interface Piece { readonly path: string; readonly start: number; readonly end: number; readonly symbol: string | null; readonly id: number; readonly weight: number; readonly counts: ReadonlyMap<string, number>; readonly norm: number }

const terms = (all: readonly string[]): string[] => [...new Set(all.flatMap((w) => tokenize(w)))].slice(0, MOST_TERMS);
/** The parts of a question's words that the order goes by. */
export function askedTerms(question: string): string[] {
  const qt = queryTerms(question);
  return terms([...qt.words, qt.identifiers.join(" ")]);
}

/** The pieces for a question, the best first. `names`: what the scout chose; `guesses`: words that are not in the question. */
export function ordered(ix: HfyIndex, question: string, names: readonly string[], guesses: readonly string[], files = new LiveFiles(ix)): { hits: Hit[]; files: LiveFiles } {
  return ix.read(() => views(ix, question, names, guesses, files));
}

function views(ix: HfyIndex, question: string, names: readonly string[], guesses: readonly string[], files: LiveFiles): { hits: Hit[]; files: LiveFiles } {
  const { k1, b, sym, path: inPath, around, test, prose, imports } = DEFAULT_WEIGHTS;
  const asked = askedTerms(question);
  const guessed = terms(guesses);
  const named = terms(names);
  const said = [...new Set([...asked, ...guessed])];
  const every = [...new Set([...said, ...named])];
  const total = Math.max(1, ix.totalChunks());
  const idf = new Map<string, number>();
  const holds = new Map<string, number>(); // how many pieces hold a word
  const count = ix.db.prepare("SELECT count(*) AS n FROM fts WHERE fts MATCH ?");
  for (const t of every) {
    const { n } = count.get(`${WORDS} : ${quote(t)}`) as { n: number };
    if (n === 0) continue;
    holds.set(t, n);
    idf.set(t, idfOf(total, n));
  }

  const testsToo = wantsTests(question);
  const inPaths = new Map<string, ReadonlySet<string>>();
  const pieces = new Map<number, Piece | null>();
  const top = ix.db.prepare('SELECT c.id AS id, f.path AS path, c.start AS start, c."end" AS "end", c.symbol AS symbol, c.kind AS kind, c.around AS around FROM (SELECT rowid AS id FROM fts WHERE fts MATCH ? ORDER BY bm25(fts, 1, 3, 1, 0, 1), rowid LIMIT ? OFFSET ?) t JOIN chunks c ON c.id = t.id JOIN files f ON f.id = c.file_id');
  type Row = { id: number; path: string; start: number; end: number; symbol: string | null; kind: string; around: string };
  /** The best pieces of the full text for these words, from the `from`-th on. */
  const best = (list: readonly string[], limit: number, from = 0): (Piece | null)[] => {
    const there = list.filter((t) => idf.has(t));
    return there.length === 0 ? [] : (top.all(`${WORDS} : (${there.map(quote).join(" OR ")})`, limit, from) as unknown as Row[]).map((c) => {
      let p = pieces.get(c.id);
      if (p === undefined) pieces.set(c.id, (p = read(c)));
      return p;
    });
  };
  const read = (c: Row): Piece | null => {
    const file = files.get(c.path);
    if (file === null) return null;
    const counts = new Map<string, number>();
    const add = (list: Iterable<string>, worth: number): void => {
      for (const t of list) if (idf.has(t)) counts.set(t, (counts.get(t) ?? 0) + worth);
    };
    const words = tokenize(file.lines.slice(c.start - 1, c.end).join("\n"));
    add(words, 1);
    if (c.symbol !== null) add(new Set(tokenize(c.symbol)), sym);
    let ofPath = inPaths.get(c.path);
    if (ofPath === undefined) inPaths.set(c.path, (ofPath = new Set(tokenize(c.path))));
    add(ofPath, inPath);
    if (c.around !== "") add(new Set(tokenize(c.around)), around);
    return { id: c.id, path: c.path, start: c.start, end: c.end, symbol: c.symbol, counts, norm: k1 * (1 - b + (b * words.length) / 150), weight: (isTestFile(c.path) && !testsToo ? test : 1) * (isCodeFile(c.path) ? 1 : prose) * (c.kind === "imports" ? imports : 1) };
  };
  const worth = (p: Piece, t: string): number => {
    const n = p.counts.get(t);
    return n === undefined ? 0 : ((idf.get(t) as number) * n * (k1 + 1)) / (n + p.norm);
  };

  for (const view of [asked, guessed, named, every]) best(view, DEEP);
  /** What a word is worth in its middle piece. */
  const middle = new Map<string, number>();
  for (const t of said) {
    const [p] = best([t], 1, (holds.get(t) ?? 0) >> 1);
    if (p) middle.set(t, worth(p, t));
  }
  const all = [...pieces.values()].filter((p) => p !== null);
  const sum = (p: Piece, of: readonly string[]): number => of.reduce((n, t) => n + worth(p, t), 0) * p.weight;
  const together = new Map(all.map((p) => [p, sum(p, every)]));
  const inFile = new Map<string, number>();
  for (const [p, s] of together) inFile.set(p.path, Math.max(inFile.get(p.path) ?? 0, s));
  const points = new Map<Piece, number>();
  for (const score of [
    (p: Piece) => sum(p, asked),
    (p: Piece) => sum(p, guessed),
    (p: Piece) => sum(p, named),
    (p: Piece) => (inFile.get(p.path) as number) * p.weight + (together.get(p) as number),
    (p: Piece) => said.reduce((n, t) => n + Math.min(worth(p, t), middle.get(t) ?? 0), 0) * p.weight,
  ]) {
    const ranked = all.map((p) => ({ p, s: score(p) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s || byPlace(x.p, y.p));
    ranked.forEach(({ p }, i) => points.set(p, (points.get(p) ?? 0) + 1 / (RANK + 1 + i)));
  }
  const hits = [...points].sort(([p, x], [q, y]) => y - x || byPlace(p, q)).map(([p, score]): Hit => ({ chunkId: p.id, path: p.path, start: p.start, end: p.end, symbol: p.symbol, score }));
  return { hits, files };
}
