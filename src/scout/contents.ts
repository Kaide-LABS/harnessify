// The two settings of the scout for what it is shown (docs/FIND.md, "Two settings on trial"), both off by default. `contents`: less code, and beside it one line for each of
// up to 250 further places, of which the scout may open 8. `list` 2: the usual list twice as long. Plain code decides what stands in the contents; no line of it holds code.

import type { HfyIndex } from "../index.ts";
import { digestOf, fitting, ranked } from "./layer.ts";
import type { Piece, Place } from "./layer.ts";

/** What the scout is shown. */
export interface View { readonly contents: boolean; readonly list: 1 | 2 }
export const USUAL: View = { contents: false, list: 1 };

/** What is left for code beside the contents, and what the contents take: together the same as the usual list. */
export const CODE_BYTES = 50_000;
export const ENTRY_BYTES = 20_000;
export const MOST_ENTRIES = 250;
export const MOST_OPENED = 8;
/** What the opened places may take together. One that is longer by itself can not be opened, so it is not listed. */
export const OPENED_BYTES = 20_000;
const NAME_CHARS = 80;
const NUMBER = 6; // "e123 " and the end of the line

/** One line of the contents: a place that is not shown as code. */
export interface Entry extends Piece { readonly kind: string; /** "" for lines without a name. */ readonly name: string; readonly bytes: number }
export interface Look { readonly list: Piece[]; /** Those of one file together, the file with the best one first; numbered in this order. */ readonly entries: Entry[]; /** By content: see `digestOf`. */ readonly digest: string }

/** The scout's material for a question. What `digest` begins with names the view, so an answer that is kept can be checked against what was shown for it, whatever is set by now. */
export function look(ix: HfyIndex, view: View, question: string, names: readonly string[], guesses: readonly string[]): Look {
  const all = ranked(ix, question, names, guesses);
  const list = view.contents ? fitting(all, CODE_BYTES) : fitting(all, undefined, view.list);
  const entries = view.contents ? listed(ix, all, list) : [];
  return { list, entries, digest: `${view.contents ? "c:" : view.list === 2 ? "2:" : ""}${digestOf([...list, ...entries])}` };
}
export const viewOf = (digest: string): View => ({ contents: digest.startsWith("c:"), list: digest.startsWith("2:") ? 2 : 1 });
export const same = (a: View, b: View): boolean => a.contents === b.contents && a.list === b.list;

/** The next best places after those that are shown as code, without the lines that are. */
function listed(ix: HfyIndex, all: readonly Place[], shown: readonly Piece[]): Entry[] {
  const of = ix.db.prepare("SELECT symbol, kind, around FROM chunks WHERE id = ?");
  const seen = new Map<string, Set<number>>();
  const mark = (p: Piece): void => {
    let lines = seen.get(p.path);
    if (lines === undefined) seen.set(p.path, (lines = new Set()));
    for (let l = p.start; l <= p.end; l++) lines.add(l);
  };
  shown.forEach(mark);
  const files = new Map<string, Entry[]>();
  let room = ENTRY_BYTES;
  let n = 0;
  for (const { id, path, start, end, file, bytes } of all) {
    if (n === MOST_ENTRIES) break;
    if (bytes > OPENED_BYTES) continue;
    const c = of.get(id) as { symbol: string | null; kind: string; around: string } | undefined;
    if (c === undefined || c.kind === "imports") continue; // lines that only bring in other code answer nothing
    let [from, to] = [start, end];
    while (from <= to && seen.get(path)?.has(from) === true) from++;
    while (to >= from && seen.get(path)?.has(to) === true) to--;
    if (from > to) continue;
    const { kind, name } = called(c);
    const cost = NUMBER + `${from}-${to} ${kind} ${name}`.length + (Buffer.byteLength(name) - name.length) + (files.has(path) ? 0 : FILE.length + Buffer.byteLength(path) + 1);
    if (cost > room) continue;
    room -= cost;
    n++;
    const e: Entry = { path, start: from, end: to, file, kind, name, bytes };
    mark(e);
    files.set(path, [...(files.get(path) ?? []), e]);
  }
  return [...files.values()].flatMap((f) => f.sort((x, y) => x.start - y.start));
}

/** What a place is called: by its own name, else by the definition that it lies in. */
function called({ symbol, kind, around }: { symbol: string | null; kind: string; around: string }): { kind: string; name: string } {
  const outer = around.split(" ").filter((w) => w !== "").at(-1) ?? "";
  const name = symbol === null ? outer : outer === "" || outer === symbol ? symbol : `${symbol} in ${outer}`;
  return { kind: symbol === null ? (outer === "" ? "lines" : "lines in") : kind === "symbol" ? "definition" : "part of", name: name.slice(0, NAME_CHARS) };
}

const FILE = "file ";
/** The contents as they are sent. `clean` takes out secrets and what reads like an order: each name by itself, because a name behind "token.js:" is not a password. */
export const contentsText = (entries: readonly Entry[], clean: (s: string) => string): string =>
  entries.map((e, i) => `${entries[i - 1]?.path === e.path ? "" : `${FILE}${clean(e.path)}\n`}e${i + 1} ${e.start}-${e.end} ${e.kind}${e.name === "" ? "" : ` ${clean(e.name)}`}`).join("\n");

/** The entries that an answer wants to see, in its order: "e12" or 12. What is no number of an entry is left out. */
export function wanted(said: unknown, entries: readonly Entry[]): Entry[] {
  const out: Entry[] = [];
  let room = OPENED_BYTES;
  for (const s of Array.isArray(said) ? said : []) {
    const no = typeof s === "number" ? s : typeof s === "string" ? Number(/^\s*e?(\d{1,4})\s*$/i.exec(s)?.[1]) : NaN;
    const e = Number.isInteger(no) ? entries[no - 1] : undefined;
    if (e === undefined || out.includes(e) || e.bytes > room) continue;
    room -= e.bytes;
    if (out.push(e) === MOST_OPENED) break;
  }
  return out;
}

/** The question for picks, with the contents beside the code. `data`: its last line, which stays the last. */
export const askingToOpen = (ask: string, data: string): string => ask.replace('"none": false}\n', `"none": false, ${OPEN_FORM}}\n`).replace(`\n${data}`, () => `\n${OPENING}\n${data}`);
export const OPEN_FORM = '"open": ["e7", "e31"]';
const OPENING = `- Before the pieces stands a table of contents: further places of the same code base, one line each with number, lines, kind and name, under the path of their file. Their code is not shown, so never pick from them. The pieces are only a part of what was found; the place that settles a part is often only in the contents.
- "open": the numbers of at most ${MOST_OPENED} entries whose code you want to see before the answer is final, the best first. Go part by part: if no piece decides or does it, or a piece only passes it on to something that has an entry, name the entries that by path and name most likely hold it. Copy each number from its line. If the pieces settle every part, "open": []. Give the picks from the pieces all the same.`;

/** The question after the opened places. It stands by itself: not every back end keeps the conversation. */
export const askOpened = (lines: number, data: string): string => `You chose lines that answer a question about a code base, and asked to see further places before the answer is final. First stand the lines you chose, as numbered picks. Then follow the places you asked for, as numbered pieces; their numbers begin anew.
Now settle the final answer. Answer with only this JSON: {"keep": [1, 2], "add": [{"piece": 2, "from": 10, "to": 24, "anchor": "name"}]}
- "keep": the numbers of the picks that belong to the answer. Leave one out only if a piece shows that it is the wrong place.
- "add": the lines of the pieces that decide or do what the question asks. Leave out pieces that are only related, and add nothing that a pick settles already: "add": [].
- Added lines lie inside one piece and can be understood by themselves: the whole function if it has up to 40 lines, otherwise the whole block that does it. At most ${lines} lines. "anchor" is a name copied exactly from inside them.
${data}`;
