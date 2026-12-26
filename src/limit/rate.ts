// How many units make a line in this project (RATE_FIX.md). Plans are made in lines and counted in units, so this turns the one into the other. It is taken
// from the product files the project has when a job starts, and stays for that job: what the job writes cannot move it. No parser, no model.

import { classOf, commentLines } from "./classify.ts";
import type { PathFacts } from "./classify.ts";
import type { Settings } from "./state.ts";
import { UNITS_PER_LINE, units } from "./units.ts";

/** The starting value of each language: the upper quartile of what several open source projects have (RATE_FIX.md). It holds where a project has too little to tell, and no project gets less. */
const LANGUAGES: readonly (readonly [string, RegExp, number])[] = [
  ["TypeScript", /\.(ts|tsx|mts|cts)$/, 10], ["JavaScript", /\.(js|jsx|mjs|cjs|vue|svelte)$/, 9], ["Python", /\.pyi?$/, 10], ["Go", /\.go$/, 8], ["Rust", /\.rs$/, 9],
  ["Java", /\.java$/, 9], ["C", /\.(c|h)$/, 9], ["C++", /\.(cc|cpp|cxx|hpp|hh)$/, 10], ["C#", /\.cs$/, 8], ["Ruby", /\.rb$/, 8], ["PHP", /\.php$/, 8], ["Kotlin", /\.kts?$/, 8],
  ["Swift", /\.swift$/, 9], ["shell", /\.(sh|bash|zsh)$/, 11],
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
/** A mean line length above this is packed code, not code a person or an agent writes. */
const PACKED = 200;

/** `measured` is what the sample itself says, before the bounds; 0 where there is none. */
export interface Rate { readonly rate: number; readonly language: string | null; readonly files: number; readonly lines: number; readonly measured: number }
export const PLAIN: Rate = { rate: UNITS_PER_LINE, language: null, files: 0, lines: 0, measured: 0 };

/** The rate of the language that has the most product files. `read` gives null for what cannot be read as a file of the project. */
export function rateOf(paths: readonly string[], read: (path: string) => string | null, facts: PathFacts = {}): Rate {
  const of = LANGUAGES.map(() => [] as string[]);
  for (const path of paths) {
    const i = LANGUAGES.findIndex(([, re]) => re.test(path));
    if (i >= 0 && classOf(path, { ...facts, existed: true }) === "code") of[i]?.push(path);
  }
  const most = Math.max(...of.map((list) => list.length));
  if (most === 0) return PLAIN;
  const i = of.findIndex((list) => list.length === most);
  const [language, , start] = LANGUAGES[i] as (typeof LANGUAGES)[number];
  const list = (of[i] as string[]).sort();
  const every = Math.ceil(list.length / SAMPLE.files);
  let files = 0;
  let lines = 0;
  let total = 0;
  for (let at = 0; at < list.length && lines < SAMPLE.lines; at += every) {
    const path = list[at] as string;
    const text = read(path);
    if (text === null || text.length > SAMPLE.chars || text.includes("\0") || MADE.test(text.slice(0, 500))) continue;
    const all = text.split("\n");
    const comment = commentLines(path, all);
    const code = all.filter((line, k) => !comment[k] && line.trim() !== "");
    if (code.length === 0 || code.reduce((n, line) => n + line.length, 0) > PACKED * code.length) continue;
    files++;
    lines += code.length;
    for (const line of code) total += Math.min(units(line), LINE_UNITS);
  }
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
