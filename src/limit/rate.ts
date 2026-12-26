// How many units make a line in this project (RATE_FIX.md). Plans are made in lines and counted in units, so this turns the one into the other. It is taken
// from the product files the project has when a job starts, and stays for that job: what the job writes cannot move it. No parser, no model.

import { classOf, commentLines } from "./classify.ts";
import type { PathFacts } from "./classify.ts";
import type { Settings } from "./state.ts";
import { UNITS_PER_LINE, units } from "./units.ts";

/**
 * The starting value of each language: the upper quartile of what several open source projects have (RATE_FIX.md). It holds where a project has too little to tell, and no project gets less.
 * The last four were not taken from projects; they start at the plain 10.
 */
const LANGUAGES: readonly (readonly [string, RegExp, number])[] = [
  ["TypeScript", /\.(ts|tsx|mts|cts)$/, 10], ["JavaScript", /\.(js|jsx|mjs|cjs|vue|svelte)$/, 9], ["Python", /\.pyi?$/, 10], ["Go", /\.go$/, 8], ["Rust", /\.rs$/, 9],
  ["Java", /\.java$/, 9], ["C", /\.(c|h)$/, 9], ["C++", /\.(cc|cpp|cxx|hpp|hh)$/, 10], ["C#", /\.cs$/, 8], ["Ruby", /\.rb$/, 8], ["PHP", /\.php$/, 8], ["Kotlin", /\.kts?$/, 8],
  ["Swift", /\.swift$/, 9], ["shell", /\.(sh|bash|zsh)$/, 11],
  ["Scala", /\.scala$/, 10], ["Dart", /\.dart$/, 10], ["Lua", /\.lua$/, 10], ["Elixir", /\.exs?$/, 10],
];
/** A project can raise its rate to this many times the starting value, and no further, however densely it is written. */
const MOST = 3;
/** What one line adds at the most, so that a few packed lines say little. */
const LINE_UNITS = 60;
/** Below this the sample says too little: with 500 lines in 5 files, nine of ten samples lie within a fifth of the whole project. */
const FEWEST = { files: 5, lines: 500 };
const SAMPLE = { files: 150, lines: 20_000, chars: 200_000 };
/** A file that says it was made by a program. */
const MADE = /DO NOT EDIT|@generated|auto-?generated|automatically generated/i;
/** Folders that hold other people's code, or what a build made, beside those the count knows. Only the rate passes them over: what a task writes there is counted as before. */
const OTHERS = /(^|\/)(external|extern|deps|Pods|3rdparty|third-party|thirdparty|bower_components|dist|vendored|submodules|contrib|static\/js|public\/assets|wwwroot\/lib)\//;
const STRINGS = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
/** What a row of a table does not hold: a call, an assignment, a statement. In Python a bracket can also open a row, so only one right after a name or a closing bracket is a call. */
const NOT_ROW = /[(=;]/;
const NOT_ROW_PYTHON = /[\w)\]}]\(|[=;]/;
/** A row of a table: strings, numbers and names with a comma after them. A file that is mostly such rows is data. */
const isRow = (line: string, not: RegExp): boolean => {
  const bare = line.replace(STRINGS, "").trimEnd();
  return bare.endsWith(",") && !not.test(bare);
};
/** A mean line length above this is packed code, not code a person or an agent writes. */
const PACKED = 200;

/** `measured` is what the sample itself says, before the bounds; 0 where there is none. */
export interface Rate { readonly rate: number; readonly language: string | null; readonly files: number; readonly lines: number; readonly measured: number }
export const PLAIN: Rate = { rate: UNITS_PER_LINE, language: null, files: 0, lines: 0, measured: 0 };

/** The numbers from 0 to `n` in an order of which every beginning is spread over all of them: by their bits read backwards. `n` is at most 256. */
const spread = (n: number): number[] => {
  const back = (i: number): number => Array.from({ length: 8 }, (_, bit) => (i >> bit) & 1).reduce((all, bit) => all * 2 + bit, 0);
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => back(a) - back(b));
};

/** Up to `SAMPLE.files` files at even distances through the whole list. `all` is what the lines of the whole list come to, going by those that were read. */
function sampled(list: readonly string[], read: (path: string) => string | null) {
  const count = Math.min(list.length, SAMPLE.files);
  let tried = 0;
  let files = 0;
  let lines = 0;
  let total = 0;
  for (const k of spread(count)) {
    if (lines >= SAMPLE.lines) break;
    tried++;
    const path = list[Math.floor((k * list.length) / count)] as string;
    const text = read(path);
    if (text === null || text.length > SAMPLE.chars || text.includes("\0") || MADE.test(text.slice(0, 500))) continue;
    const all = text.split("\n");
    const comment = commentLines(path, all);
    const code = all.filter((line, k) => !comment[k] && line.trim() !== "");
    if (code.length === 0 || code.reduce((n, line) => n + line.length, 0) > PACKED * code.length || code.filter((line) => isRow(line, /\.pyi?$/.test(path) ? NOT_ROW_PYTHON : NOT_ROW)).length * 2 > code.length) continue;
    files++;
    lines += code.length;
    for (const line of code) total += Math.min(units(line), LINE_UNITS);
  }
  return { files, lines, total, all: tried === 0 ? 0 : (lines * list.length) / tried };
}

/** The rate of the language that has the most lines of product code. `read` gives null for what cannot be read as a file of the project. */
export function rateOf(paths: readonly string[], read: (path: string) => string | null, facts: PathFacts = {}): Rate {
  const of = LANGUAGES.map(() => [] as string[]);
  for (const path of paths) {
    const i = LANGUAGES.findIndex(([, re]) => re.test(path));
    if (i >= 0 && !OTHERS.test(path) && classOf(path, { ...facts, existed: true }) === "code") of[i]?.push(path);
  }
  const found = of.flatMap((list, i) => (list.length === 0 ? [] : [{ i, ...sampled(list.sort(), read) }]));
  if (found.length === 0) return PLAIN;
  const { i, files, lines, total } = found.reduce((a, b) => (b.all > a.all ? b : a));
  const [language, , start] = LANGUAGES[i] as (typeof LANGUAGES)[number];
  const enough = files >= FEWEST.files && lines >= FEWEST.lines;
  const measured = lines === 0 ? 0 : total / lines;
  return { rate: enough ? Math.min(Math.max(Math.round(measured), start), MOST * start) : start, language, files, lines, measured };
}

/** The settings that stand for a number of lines are written as units at 10 a line; here they are brought to the rate of the project. */
export function scaled(s: Settings, rate: number): Settings {
  const of = (n: number): number => Math.round((n * rate) / UNITS_PER_LINE);
  const { fix, feature, refactor, new: fresh } = s.ceilings;
  return {
    ...s, min_units: of(s.min_units), plan_above: of(s.plan_above), slack_units: of(s.slack_units), small_up_to: of(s.small_up_to), end_units: of(s.end_units),
    default_estimate: of(s.default_estimate), dependency_charge: of(s.dependency_charge), ceilings: { fix: of(fix), feature: of(feature), refactor: of(refactor), new: of(fresh) },
  };
}
