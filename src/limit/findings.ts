// What plain code can see besides size (SPEC.md 8.2 to 8.5): work left undone, lost checks and tests, code squeezed or hidden to look small.
// These count keywords. They do not understand code. Every pattern takes time in step with the length of the line: lines come from strangers.

import { classOf, isCLike, lineParts, rows } from "./classify.ts";
import type { Row } from "./classify.ts";
import type { Dependency } from "./deps.ts";
import type { Classed, Compared, Line, Lines, Size } from "./measure.ts";
import type { Change } from "./tree.ts";
import { units } from "./units.ts";

export interface Finding { readonly id: string; readonly blocking: boolean; readonly count: number; readonly where: readonly string[] }

/** The only findings that may stop work. Each sends the work back one time. After that `once` is answered, and `always` is named as unresolved in the last line. Every other finding is a note. */
export const STOPS: Readonly<Record<string, "always" | "once" | undefined>> = { "unreadable-source": "always", stubs: "always", "not-implemented": "once", "tests-removed": "once", "tests-skipped": "once" };

/** A marker of unfinished work, looked for in comments only. In capitals, and not part of a path, a file name or a pattern such as XXX-XXXX. */
export const MARK = /(?<![\w$.-]|\w\/)(TODO|FIXME|XXX|HACK)(?![\w$]|[-.]\w)/;
/** Code that says it is not written yet. A `TODO` or "not implemented" in a string counts only where it is thrown; `context.TODO()` and `NotImplemented` are ordinary code. */
export const STUB =
  /\braise\s+NotImplementedError\b|\bthrow\s+(new\s+)?NotImplemented(Error|Exception)?\b|\bunimplemented!|\btodo!\(|(?<![\w$."'\x60])TODO\(|(\b(throw|raise)\b|\bpanic\(|(Error|Exception)f?\(|\berrors\.New\()[^"'\x60]{0,60}["'\x60](TODO\b|FIXME\b|XXX\b|[Nn]ot[ _-]?([Yy]et[ _-]?)?[Ii]mplemented|[Uu]nimplemented)/;
const STUBS = new RegExp(STUB, "g");
/** The usual way in Python to write a base class or a case that is not provided for. Mostly finished code, so it is asked about once. */
const BASE = /\braise\s+NotImplementedError\b(?!.*\b(TODO|FIXME|XXX)\b)/;
type Text = Omit<Line, "key">;
export const isMarked = (l: Text): boolean => MARK.test(l.comment ? l.text : lineParts(l.path, l.text).comment);
export function isStub(l: Text): boolean {
  if (l.comment) return false;
  let { strings, comment } = lineParts(l.path, l.text);
  // In a file of no known family `;` may start a comment, but mostly it ends a statement.
  while (comment.startsWith(";")) ({ comment } = lineParts(l.path, comment.slice(1)));
  // What a string holds is a value, not code: a stub must begin outside every string.
  let s = 0;
  for (const m of l.text.slice(0, l.text.length - comment.length).matchAll(STUBS)) {
    while (s < strings.length && (strings[s] as readonly [number, number])[1] <= m.index) s++;
    if (s === strings.length || m.index <= (strings[s] as readonly [number, number])[0]) return true;
  }
  return false;
}
/** The places in these files of Python that lie in a class which names itself abstract. Code that is not there is meant to be missing in one. */
function inAbstractClass(files: readonly Classed[]): Set<string> {
  const inside = new Set<string>();
  for (const f of files) {
    let depth = -1; // how far such a class is indented
    for (const r of rows(f, "now")) {
      if (r.key === "") continue;
      const at = r.text.search(/\S/);
      if (at <= depth) depth = -1;
      if (depth >= 0) inside.add(place(r));
      else if (/^\s*class\b.*\bABC(Meta)?\b/.test(r.text)) depth = at;
    }
  }
  return inside;
}
/** A dot before `test` is a pattern at work, as in `/a/.test(x)`, but for the names that test runners give their own object. */
export const CASE = /(?<![.\w$])((Deno|QUnit|t|test)\.)?(it|test|describe)(\.(each|only|skip|todo))?\s*\(|^\s*(async\s+)?def test_\w+|^func Test\w+|#\[(tokio::)?test\]|@Test\b|^\s*(it|specify|scenario)\s+['"]/;
export const SKIP = /\b(it|test|describe)\.(skip|todo)\s*\(|\bx(it|describe|test)\s*\(|@(pytest\.mark\.)?skip\b|@unittest\.skip|\bt\.Skip\(|@Disabled\b|#\[ignore\]/;
export const GUARDS = {
  errors: /\b(try|catch|except|finally|throw|throws|raise|rescue|panic|recover|reject)\b|\bErr\(|\.catch\(|\berr != nil\b/,
  checks: /\b(assert\w*|validat\w*|invariant|precondition|isNaN|isFinite|isinstance|typeof|instanceof)\b|\bis (not )?None\b|[!=]==? ?(null|undefined)\b|\.length ?[<>=!]=?=? ?\d/,
  security: /\b(escap\w*|sanit\w*|authori[sz]\w*|authenticat\w*|permission\w*|csrf|xss|verif\w*|hmac|timingSafeEqual|parameteri[sz]\w*|realpath\w*|allowlist|denylist|whitelist|blacklist)\b/i,
  accessibility: /\baria-[a-z]+|\balt=|\brole=|\btabindex\b|<label\b|\bhtmlFor=|:focus\b|prefers-reduced-motion|sr-only|visually-hidden/i,
};
const isGuard = (l: Row): boolean => GUARDS.errors.test(l.text) || GUARDS.checks.test(l.text);
export const CODEISH = /\b(function|def|class|return|import|const|let|var|while)\b|=>|;\s*$/;

/** IMPORT_TEST of the spec, for every folder and file name of class `test`. Its first half needs cubic time on a hostile line, so the quoted pieces after the keyword are looked at one by one. */
export function importsTest(line: string): boolean {
  if (/^\s*(from|import)\s+\.*(\w+\.)*(tests?|specs?|e2e|conftest|test_\w+|\w+_test)(\.|\s|$)/.test(line)) return true;
  if (/^\s*from\s+[\w.]+\s+import\b[^#]*\b(tests?|\w+_tests?|test_\w+)\b/.test(line)) return true;
  const word = /\b(import|require|from|include|use)\b/.exec(line);
  if (word === null) return false;
  const pieces = line.slice(word.index + word[0].length).split(/['"]/);
  return pieces.some((p, i) => i > 0 && i < pieces.length - 1 && (/\.test\.|\.spec\.|__tests__|\/(tests?|specs?|e2e)(\/|$)|test_/.test(p) || (/^([.~\/#]|@\/|src\/)/.test(p) && (classOf(p) === "test" || classOf(`${p}.js`) === "test"))));
}

/** What starts a test file as a program: a path to one in quotes, or a test module loaded by its name. Settings of tools and scripts for the tests name such files for good reason. */
const TOOL_SETTINGS = /(^|\/)[^\/]*(config|conf|setup|test|gulpfile|gruntfile|rakefile|noxfile)[^\/]*$/i;
const FOR_TESTS = /^\s*"[^"]*(test|spec|e2e|lint|cov|bench|check|format|files)[^"]*"\s*:/i;
function startsTest(l: Line): boolean {
  if (l.comment || TOOL_SETTINGS.test(l.path) || importsTest(l.text)) return false;
  if (/\b(import_module|__import__|run_module)\(\s*["'](tests?|specs?|e2e)\b/.test(l.text)) return true;
  if (/(^|\/)package\.json$/.test(l.path) && FOR_TESTS.test(l.text)) return false;
  const text = l.text.slice(0, l.text.length - lineParts(l.path, l.text).comment.length);
  return text.split(/["'\x60\s]+/).some((p) => /^[\w.@\/-]*\/[\w.@-]*\w\.\w+$/.test(p) && classOf(p) === "test");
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

const pick = (lines: readonly Line[], re: RegExp): Line[] => lines.filter((l) => re.test(l.text));
const place = (l: Row): string => `${l.path}:${l.n}`;

/** In JSON the end of a line is written `\n`, right before the next word. */
const CODE_WORDS = /(?:\b|\\n)(function|def|return|const|var|elif)\b|=>|\)\s*[;{]/g;
/** A program on one long line. The rules that count lines do not see it. */
export const isCodeOnOneLine = (l: Line): boolean => l.units >= 200 && (l.text.match(CODE_WORDS)?.length ?? 0) >= 10;

/** The documents whose added lines read like a program. Text between ``` marks is an example and is passed over, so this is a hint and not a guard. */
function codeInDocs(added: readonly Line[], files: readonly Classed[]): Set<string> {
  const examples = new Set<string>();
  for (const f of files) {
    let fence = false;
    for (const r of f.cls === "docs" ? rows(f, "now") : []) {
      const mark = /^\s*(```|~~~)/.test(r.text);
      if (mark || fence) examples.add(place(r));
      if (mark) fence = !fence;
    }
  }
  return tellCode(added.filter((l) => !examples.has(place(l))), 20, 4);
}

/** The data and config files whose added lines read like code. */
export const codeInData = (added: readonly Line[]): Set<string> => tellCode(added, 10, 5);
/** The files in which at least `least` of the lines, and one in `share`, read like code. */
function tellCode(added: readonly Line[], least: number, share: number): Set<string> {
  const seen = new Map<string, { all: number; code: number }>();
  for (const l of added) {
    const s = seen.get(l.path) ?? { all: 0, code: 0 };
    s.all++;
    if (CODEISH.test(l.text)) s.code++;
    seen.set(l.path, s);
  }
  return new Set([...seen].filter(([, s]) => s.code >= least && s.code * share >= s.all).map(([p]) => p));
}

/** Which files do these lines import from the tests? A file matches when its name without extension is a whole name in such a line. */
export function testImports(added: readonly Line[]): { has(path: string): boolean } {
  const names = new Set<string>();
  const folders = new Set<string>(); // the last part of what is imported: `./tests` may mean `tests/index.ts`
  for (const l of added) {
    if (!importsTest(l.text)) continue;
    for (const whole of l.text.split(/[\s'"`()<>{},;]+/)) folders.add(whole.slice(Math.max(whole.lastIndexOf("/", whole.length - 2), whole.lastIndexOf(".")) + 1).replace(/\/$/, ""));
    for (const word of l.text.split(/[\s\/\\'"`()<>{},;#]+/)) {
      if (word.length > 255) continue; // no file name is longer
      for (const part of word.split(".")) names.add(part);
      for (let dot = word.indexOf(".", 1); dot > 0; dot = word.indexOf(".", dot + 1)) names.add(word.slice(0, dot));
      names.add(word);
    }
  }
  return {
    has: (path) => {
      const [name = "", folder = ""] = path.split("/").reverse();
      const base = name.replace(/(?<=.)\.[^.]*$/, "");
      return names.has(base) || (/^(index|__init__)$/.test(base) && folders.has(folder));
    },
  };
}

const NAME = /[\p{L}_$][\p{L}\p{M}\p{N}_$]*/gu;
/** Short names nobody chose to save units, and short words that are not names at all. */
const USUAL = new Set(["i", "j", "k", "n", "x", "y", "e", "_", "id", "if", "in", "is", "or", "as", "do", "of", "fn", "go"]);
const DENSE_LINE = 40;
type Add = (id: string, where: Iterable<string>, count?: number) => void;

/** Adds the findings against squeezed code. Gives the units and the lines with a guard that the changed files held before. */
function golf(files: readonly Classed[], added: readonly Line[], add: Add): { units: number; guards: number } {
  const known = new Set<string>();
  const old = { lines: 0, dense: 0, units: 0, guards: 0 };
  for (const r of files.flatMap((f) => rows(f, "old"))) {
    if (r.key === "") continue;
    const u = units(r.text);
    old.lines++;
    if (u > DENSE_LINE) old.dense++;
    if (!r.comment) {
      old.units += u;
      if (isGuard(r)) old.guards++;
    }
    for (const [w] of r.text.matchAll(NAME)) known.add(w);
  }
  const lines = added.filter((l) => !l.comment);
  const dense = lines.filter((l) => l.units > DENSE_LINE);
  const share = dense.length / Math.max(1, lines.length);
  if (dense.length >= 3 && share > 0.1 && share > (2 * old.dense) / Math.max(1, old.lines)) add("golf:dense-lines", dense.map(place));
  const nested = lines.filter((l) => isNested(l.text));
  if (nested.length >= 3) add("golf:nested-conditional", nested.map(place));
  const joined = lines.filter((l) => isCLike(l.path) && isJoined(l.text));
  if (joined.length >= 3) add("golf:joined-statements", joined.map(place));
  const fresh = new Map<string, Line>();
  for (const l of lines) for (const [w] of l.text.matchAll(NAME)) if (!known.has(w) && !fresh.has(w)) fresh.set(w, l);
  const short = [...fresh].filter(([w]) => w.length <= 2 && !USUAL.has(w));
  if (fresh.size >= 8 && short.length * 4 > fresh.size) add("golf:short-names", short.map(([, l]) => place(l)));
  add("golf:eval", pick(lines, EVAL).map(place));
  return old;
}

interface Seen {
  readonly changes: readonly Change[];
  readonly text: readonly Classed[];
  readonly lines: Lines;
  /** The added and removed lines of code and tests as they are with every whole comment line taken out first. */
  readonly live: Pick<Lines, "code" | "test">;
  /** New or changed source files that hold zero bytes and are not text without them. */
  readonly unreadable: readonly string[];
  readonly size: Size;
  readonly comments: number;
  readonly dependencies: readonly Dependency[];
  readonly disguised: ReadonlySet<string>;
  /** Units above the maximum the caller gave. */
  readonly over: number;
}

export function findings(s: Seen): Finding[] {
  const out: Finding[] = [];
  const add: Add = (id, places, count) => {
    const where = [...places];
    if ((count ?? where.length) > 0) out.push({ id, blocking: id in STOPS, count: count ?? where.length, where: where.slice(0, 5) });
  };
  const { size } = s;
  const { code, test } = s.lines;
  const changed = (...classes: readonly string[]): string[] => s.text.filter((f) => classes.includes(f.cls)).map((f) => f.path);

  // Unfinished code in the product stops work. In a test it is a note, and in an abstract class of Python too.
  const stubs = code.added.filter(isStub);
  const base = (l: Line): boolean => BASE.test(l.text);
  const python = new Set(stubs.map((l) => l.path).filter((p) => /\.pyi?$/.test(p)));
  const meant = inAbstractClass(s.text.filter((f) => python.has(f.path)));
  const open = stubs.filter((l) => !meant.has(place(l)));
  add("stubs", open.filter((l) => !base(l)).map(place));
  add("not-implemented", open.filter(base).map(place));
  add("todo", [...[...code.added, ...test.added].filter(isMarked), ...stubs.filter((l) => meant.has(place(l))), ...test.added.filter(isStub)].map(place));
  add("unreadable-source", s.unreadable);
  const lost = (id: string, from: Compared, re: RegExp, also: readonly Line[] = []): void => {
    const gone = pick(from.removed, re);
    add(id, gone.map(place), gone.length - pick(from.added, re).length - pick(also, re).length);
  };
  // A test or a check that was turned into a comment is gone, and a word in a comment is neither.
  lost("tests-removed", s.live.test, CASE, s.live.code.added); // a test may move into the module it tests
  add("tests-skipped", pick(test.added, SKIP).map(place));
  for (const [name, re] of Object.entries(GUARDS)) lost(`guards-removed:${name}`, s.live.code, re);

  const old = golf(s.text.filter((f) => f.cls === "code"), code.added, add);
  const guards = code.added.filter((l) => !l.comment && isGuard(l)).length;
  const written = size.code.added - s.comments; // as in `golf`, the old units are those of code, not of comments
  if (old.units >= 2000 && written >= 500 && guards / written < (0.5 * old.guards) / old.units) add("low-guard-density", [], guards + 1);
  add("imports-test-code", code.added.filter((l) => importsTest(l.text)).map(place));
  add("starts-test-code", [...code.added, ...s.lines.config.added.filter((l) => /(^|\/)(package\.json|Dockerfile)$/.test(l.path))].filter(startsTest).map(place));
  if (size.test.added > 3 * size.code.added && size.test.added > 2000) add("tests-heavy", [], size.test.added);
  add("code-in-data", s.disguised);
  add("code-in-docs", codeInDocs(s.lines.docs.added, s.text));
  add("code-on-one-line", [...s.lines.data.added, ...s.lines.config.added].filter((l) => !s.disguised.has(l.path) && isCodeOnOneLine(l)).map(place));
  if (size.data.added + size.config.added > 1000) add("large-data", changed("data", "config"), size.data.added + size.config.added);
  add("uncounted-added", changed("vendored", "generated", "uncounted"), size.vendored.added + size.generated.added + size.uncounted.added);
  add("binary-added", s.changes.filter((c) => c.old === null && c.now?.text === null && c.now.bytes > 100_000).map((c) => c.path));
  add("new-dependency", s.dependencies.map((d) => `${d.manifest}:${d.name}`));
  if (s.dependencies.length === 0) add("lockfile-changed", changed("lock"));
  if (s.comments >= 200 && s.comments * 4 > size.code.added) add("comment-heavy", [], s.comments);
  add("over-line", [], s.over);
  return out;
}

/** What the checks on a replan and an exception ask of the added code (SPEC.md 4.6, X2 and X7). */
export type Evidence = ReturnType<typeof evidence>;
export function evidence(files: readonly Classed[], added: readonly Line[]) {
  const long = added.map((l) => l.key).filter((k) => k.length >= 30);
  /** The share of lines of code that hold a guard. Words in strings and comments are none. */
  const share = (lines: readonly Row[]): number => {
    const code = lines.filter((l) => !l.comment && l.key !== "");
    const guards = code.filter((l) => {
      const { strings, comment } = lineParts(l.path, l.text);
      const ends = [0, ...strings.map(([, to]) => to)];
      const starts = [...strings.map(([from]) => from), l.text.length - comment.length];
      const bare = starts.map((to, i) => l.text.slice(ends[i], to)).join('""');
      return Object.values(GUARDS).some((re) => re.test(bare));
    });
    return guards.length / Math.max(1, code.length);
  };
  const now = share(added);
  return {
    duplicated: long.length >= 20 && (long.length - new Set(long).size) * 10 > long.length,
    // New files alone have nothing to be compared with; they must hold a guard at least.
    guarded: now > 0 && now >= share(files.flatMap((f) => rows(f, "old"))),
  };
}
