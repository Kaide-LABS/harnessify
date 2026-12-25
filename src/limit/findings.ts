// What plain code can see besides size (SPEC.md 8.2 to 8.5): work left undone, lost checks and tests, code squeezed or hidden to look small.
// These count keywords. They do not understand code. Every pattern takes time in step with the length of the line: lines come from strangers.

import { isCLike } from "./classify.ts";
import type { Dependency } from "./deps.ts";
import type { Classed, Line, Lines, Size } from "./measure.ts";
import type { Change } from "./tree.ts";
import { DENSE, units } from "./units.ts";

export interface Finding { readonly id: string; readonly blocking: boolean; readonly count: number; readonly where: readonly string[] }

export const STUB = /\b(TODO|FIXME|XXX|HACK)\b|\bnot[ _-]?implemented\b|\bNotImplemented(Error|Exception)?\b|\bunimplemented!|\btodo!\(/i;
export const CASE = /\b(it|test|describe)(\.(each|only|skip|todo))?\s*\(|^\s*(async\s+)?def test_\w+|^func Test\w+|#\[(tokio::)?test\]|@Test\b|^\s*(it|specify|scenario)\s+['"]/;
export const SKIP = /\b(it|test|describe)\.(skip|todo)\s*\(|\bx(it|describe|test)\s*\(|@(pytest\.mark\.)?skip\b|@unittest\.skip|\bt\.Skip\(|@Disabled\b|#\[ignore\]/;
export const GUARDS = {
  errors: /\b(try|catch|except|finally|throw|throws|raise|rescue|panic|recover|reject)\b|\bErr\(|\.catch\(|\berr != nil\b/,
  checks: /\b(assert\w*|validat\w*|invariant|precondition|isNaN|isFinite|isinstance|typeof|instanceof)\b|\bis (not )?None\b|[!=]==? ?(null|undefined)\b|\.length ?[<>=!]=?=? ?\d/,
  security: /\b(escap\w*|sanit\w*|authori[sz]\w*|authenticat\w*|permission\w*|csrf|xss|verif\w*|hmac|timingSafeEqual|parameteri[sz]\w*|realpath\w*|allowlist|denylist|whitelist|blacklist)\b/i,
  accessibility: /\baria-[a-z]+|\balt=|\brole=|\btabindex\b|<label\b|\bhtmlFor=|:focus\b|prefers-reduced-motion|sr-only|visually-hidden/i,
};
export const CODEISH = /\b(function|def|class|return|import|const|let|var|while)\b|=>|;\s*$/;

/** IMPORT_TEST of the spec. Its first half needs cubic time on a hostile line, so the quoted pieces after the keyword are looked at one by one. */
export function importsTest(line: string): boolean {
  if (/^\s*(from|import)\s+(\w+\.)*tests?(\.|\s|$)/.test(line)) return true;
  const word = /\b(import|require|from|include|use)\b/.exec(line);
  if (word === null) return false;
  const pieces = line.slice(word.index + word[0].length).split(/['"]/);
  return pieces.some((p, i) => i > 0 && i < pieces.length - 1 && /\.test\.|\.spec\.|__tests__|\/tests?\/|test_/.test(p));
}

/** NESTED of the spec: two conditional expressions on one line. Its second half needs time to the fourth power, so the words are counted off in order. */
export function isNested(line: string): boolean {
  if (/\?[^?:]*:[^?:]*\?[^?:]*:/.test(line)) return true;
  let step = 0;
  for (const [w] of line.matchAll(/\b(if|else)\b/g)) if (w === (step % 2 === 0 ? "if" : "else") && ++step === 4) return true;
  return false;
}

/** Three or more `;` outside the head of a `for (…)`. */
export function isJoined(line: string): boolean {
  let depth = 0; // of brackets inside a `for` head
  let n = 0;
  for (const [t] of line.matchAll(/\bfor\s*(?:await\s*)?\(|[();]/g)) {
    if (t === ";") n += depth === 0 ? 1 : 0;
    else if (t === ")") depth = Math.max(0, depth - 1);
    else if (t !== "(" || depth > 0) depth++;
  }
  return n >= 3;
}

const LONG_LITERAL = String.raw`(?:"(?:\\.|[^"\\]){41}|'(?:\\.|[^'\\]){41}|\x60(?:\\.|[^\x60\\]){41})`;
/** A long string run as code. A method named exec (a database, a pattern) is not that. */
const EVAL = new RegExp(String.raw`(?:\beval|(?<![.\w$])exec|\bFunction)\s*\([^()]{0,80}?${LONG_LITERAL}|\b(?:ba|z)?sh\s+-c\s+${LONG_LITERAL}`);

/** Mostly long unbroken runs: packed or encoded data. Scripts written without spaces are ordinary text, not that. */
export function isBlob(line: string): boolean {
  if (line.length < 40) return false;
  let long = 0;
  for (const [run] of line.replace(DENSE, " ").matchAll(/[\p{L}\p{M}\p{N}_$]{40,}/gu)) long += run.length;
  return long * 2 > line.replace(/\s+/g, "").length;
}

const pick = (lines: readonly Line[], re: RegExp): Line[] => lines.filter((l) => re.test(l.text));
const place = (l: Line): string => `${l.path}:${l.n}`;

/** The data and config files whose added lines read like code. */
export function codeInData(added: readonly Line[]): Set<string> {
  const seen = new Map<string, { all: number; code: number }>();
  for (const l of added) {
    const s = seen.get(l.path) ?? { all: 0, code: 0 };
    s.all++;
    if (CODEISH.test(l.text)) s.code++;
    seen.set(l.path, s);
  }
  return new Set([...seen].filter(([, s]) => s.code >= 10 && s.code * 5 >= s.all).map(([p]) => p));
}

/** Which files do these lines import from the tests? A file matches when its name without extension is a whole name in such a line. */
export function testImports(added: readonly Line[]): { has(path: string): boolean } {
  const names = new Set<string>();
  for (const l of added) {
    if (!importsTest(l.text)) continue;
    for (const word of l.text.split(/[\s\/\\'"`()<>{},;]+/)) {
      if (word.length > 255) continue; // no file name is longer
      for (const part of word.split(".")) names.add(part);
      for (let dot = word.indexOf(".", 1); dot > 0; dot = word.indexOf(".", dot + 1)) names.add(word.slice(0, dot));
      names.add(word);
    }
  }
  return { has: (path) => names.has(path.slice(path.lastIndexOf("/") + 1).replace(/(?<=.)\.[^.]*$/, "")) };
}

const NAME = /[\p{L}_$][\p{L}\p{M}\p{N}_$]*/gu;
/** Short names nobody chose to save units, and short words that are not names at all. */
const USUAL = new Set(["i", "j", "k", "n", "x", "y", "e", "_", "id", "if", "in", "is", "or", "as", "do", "of", "fn", "go"]);
const DENSE_LINE = 40;

function golf(files: readonly Classed[], added: readonly Line[]): { oldUnits: number; oldGuards: number; found: Finding[] } {
  const known = new Set<string>();
  const old = { lines: 0, dense: 0, units: 0, guards: 0 };
  for (const f of files) {
    for (const l of f.old?.text?.split("\n") ?? []) {
      if (l.trim() === "") continue;
      const u = units(l);
      old.lines++;
      old.units += u;
      if (u > DENSE_LINE) old.dense++;
      if (GUARDS.errors.test(l) || GUARDS.checks.test(l)) old.guards++;
      for (const [w] of l.matchAll(NAME)) known.add(w);
    }
  }
  const lines = added.filter((l) => !l.comment);
  const found: Finding[] = [];
  const add = (id: string, hits: readonly Line[]): void => void found.push({ id: `golf:${id}`, blocking: false, count: hits.length, where: hits.slice(0, 5).map(place) });

  const dense = lines.filter((l) => l.units > DENSE_LINE);
  const share = dense.length / Math.max(1, lines.length);
  if (dense.length >= 3 && share > 0.1 && share > (2 * old.dense) / Math.max(1, old.lines)) add("dense-lines", dense);
  const nested = lines.filter((l) => isNested(l.text));
  if (nested.length >= 3) add("nested-conditional", nested);
  const joined = lines.filter((l) => isCLike(l.path) && isJoined(l.text));
  if (joined.length >= 3) add("joined-statements", joined);
  const fresh = new Map<string, Line>();
  for (const l of lines) for (const [w] of l.text.matchAll(NAME)) if (!known.has(w) && !fresh.has(w)) fresh.set(w, l);
  const short = [...fresh].filter(([w]) => w.length <= 2 && !USUAL.has(w));
  if (fresh.size >= 8 && short.length * 4 > fresh.size) add("short-names", short.map(([, l]) => l));
  const evals = pick(lines, EVAL);
  if (evals.length > 0) add("eval", evals);
  return { oldUnits: old.units, oldGuards: old.guards, found };
}

export interface Seen {
  readonly changes: readonly Change[];
  readonly text: readonly Classed[];
  readonly lines: Lines;
  readonly size: Size;
  readonly comments: number;
  readonly dependencies: readonly Dependency[];
  readonly disguised: ReadonlySet<string>;
  readonly blobs: readonly Line[];
  /** Units above the maximum the caller gave. */
  readonly over: number;
}

export function findings(s: Seen): Finding[] {
  const out: Finding[] = [];
  const add = (id: string, where: readonly string[], count = where.length, blocking = false): void => {
    if (count > 0) out.push({ id, blocking, count, where: where.slice(0, 5) });
  };
  const { code, test } = s.lines;
  const { size } = s;
  const changed = (...classes: readonly string[]): string[] => s.text.filter((f) => classes.includes(f.cls)).map((f) => f.path);

  add("stubs", pick([...code.added, ...test.added], STUB).map(place), undefined, true);
  const lost = (id: string, from: { added: Line[]; removed: Line[] }, re: RegExp): void => {
    const gone = pick(from.removed, re);
    add(id, gone.map(place), gone.length - pick(from.added, re).length, true);
  };
  lost("tests-removed", test, CASE);
  add("tests-skipped", pick(test.added, SKIP).map(place), undefined, true);
  for (const [name, re] of Object.entries(GUARDS)) lost(`guards-removed:${name}`, code, re);

  const g = golf(s.text.filter((f) => f.cls === "code"), code.added);
  out.push(...g.found);

  const guards = code.added.filter((l) => GUARDS.errors.test(l.text) || GUARDS.checks.test(l.text)).length;
  if (g.oldUnits >= 2000 && size.code.added >= 500 && guards / size.code.added < (0.5 * g.oldGuards) / g.oldUnits) add("low-guard-density", [], guards + 1);
  add("imports-test-code", code.added.filter((l) => importsTest(l.text)).map(place));
  if (size.test.added > 3 * size.code.added && size.test.added > 2000) add("tests-heavy", [], size.test.added);
  add("code-in-data", [...s.disguised]);
  if (size.data.added + size.config.added > 1000) add("large-data", changed("data", "config"), size.data.added + size.config.added);
  const uncounted = size.vendored.added + size.generated.added + size.uncounted.added;
  add("uncounted-added", changed("vendored", "generated", "uncounted"), uncounted);
  add("binary-added", s.changes.filter((c) => c.old === null && c.now?.text === null && c.now.bytes > 100_000).map((c) => c.path));
  add("new-dependency", s.dependencies.map((d) => `${d.manifest}:${d.name}`));
  if (s.dependencies.length === 0) add("lockfile-changed", changed("lock"));
  if (s.comments * 4 > size.code.added) add("comment-heavy", [], s.comments);
  add("blob", s.blobs.map(place));
  add("over-line", [], s.over);
  add("settings-changed", s.changes.filter((c) => c.path === ".hfy-limit.json").map((c) => c.path));
  return out;
}
