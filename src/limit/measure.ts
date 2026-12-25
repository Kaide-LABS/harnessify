// The size of a change in units of added code (SPEC.md 5.3 to 5.5). Lines are compared as sets with counts, not by a diff, so no diff setting can move the number.

import { CLASSES, MAX_TEXT_BYTES, MEDIA, classOf, isSource, rows } from "./classify.ts";
import type { Class, PathFacts, Row } from "./classify.ts";
import { newDependencies } from "./deps.ts";
import { codeInData, evidence, findings, isBlob, keyBlocks, testImports } from "./findings.ts";
import type { Change, Changes, Side } from "./tree.ts";
import { points, sum, units } from "./units.ts";

const DEPENDENCY_CHARGE = 500;
const COMMENT_ALLOWANCE = 0.15;
const BLOB_CHARS = 1000;
const INLINE_MIN = 100;

export type Line = Row & { readonly units: number };
export type Classed = Change & { readonly cls: Class };
export interface Compared { added: Line[]; removed: Line[] }
export type Lines = Record<Class, Compared>;
interface Tally { added: number; removed: number }
export type Size = Record<Class, Tally & { files: number }> & { binary: { files: number; bytes: number } };
export type Measure = ReturnType<typeof measure>;
export type Charges = Measure["charges"];

export interface Options {
  readonly facts?: PathFacts;
  /** The settings `comment_allowance` and `dependency_charge`. */
  readonly allowance?: number;
  readonly charge?: number;
  /** Above this many counted units the finding `over-line` is given. */
  readonly max?: number;
  /** What an agent wrote where git does not look, and the programs it typed into commands. Two revisions cannot show these; a session's write log can. */
  readonly outside?: readonly { readonly path: string; readonly units: number }[];
  readonly scripts?: readonly { readonly units: number; readonly added: number }[];
}

const unitsOf = (lines: readonly Line[]): number => sum(lines, (l) => l.units);

/** What is left of `list` when each item of `other` with the same key takes one away. The first ones go. */
function surplus<T>(list: readonly T[], other: readonly T[], key: (x: T) => string): Set<T> {
  const spare = new Map<string, number>();
  for (const k of other.map(key)) spare.set(k, (spare.get(k) ?? 0) + 1);
  return new Set(
    list.filter((x) => {
      const k = key(x);
      const n = spare.get(k) ?? 0;
      if (n > 0) spare.set(k, n - 1);
      return n === 0;
    }),
  );
}
/** What a run of lines says, however it is broken into lines. */
const joined = (run: readonly Row[]): string => run.map((r) => r.key).join("").replace(/,(?=[)\]}])/g, "").replace(/'/g, '"');

/** Added and removed lines of the files of one class. A line that only moved, or only changed its spaces, is neither. With `live`, whole comment lines are left out first. */
function compare(files: readonly Classed[], live = false): Compared {
  const read = (side: "old" | "now"): Row[][] => files.map((f) => rows(f, side).filter((r) => r.key !== "" && !(live && r.comment)));
  const old = read("old");
  const now = read("now");
  const [gone, come] = [[old, now], [now, old]].map(([mine, theirs]) => {
    const left = surplus((mine as Row[][]).flat(), (theirs as Row[][]).flat(), (r) => r.key);
    return (mine as Row[][]).map((file) => {
      const runs: Row[][] = [];
      file.forEach((r, i) => {
        if (!left.has(r)) return;
        if (i === 0 || !left.has(file[i - 1] as Row)) runs.push([]);
        runs.at(-1)?.push(r);
      });
      return runs;
    });
  }) as [Row[][][], Row[][][]];
  // A run that says the same with other line breaks was only re-wrapped.
  const rest = (mine: Row[][][], theirs: Row[][][]): Line[] => mine.flatMap((runs, i) => [...surplus(runs, theirs[i] as Row[][], joined)].flat()).map((r) => ({ ...r, units: units(r.text) }));
  return { added: rest(come, gone), removed: rest(gone, come) };
}

/** A side of a source file that is text but for its zero bytes is read without them: one zero byte must not hide a file. */
const opened = (s: Side | null, path: string): Side | null => (typeof s?.behindZeros === "string" && isSource(path) ? { text: s.behindZeros, bytes: s.bytes } : s);

export const measure = (changes: Changes, options: Options = {}) => weigh(changes, options).measure;
/** The measure, and what a claim is judged by. */
export function weigh({ changes: read, notes: seen }: Changes, options: Options = {}) {
  const notes = [...seen];
  const text: Classed[] = [];
  const binary: Change[] = [];
  const unreadable: string[] = [];
  const changes = read.map((c) => ({ path: c.path, old: opened(c.old, c.path), now: opened(c.now, c.path) }));
  for (const [i, c] of changes.entries()) {
    const cls = classOf(c.path, { ...options.facts, existed: c.old !== null });
    if (c.now !== null && c.now.text === null) {
      binary.push(c);
      const source = isSource(c.path);
      if (cls === "code" ? !MEDIA.test(c.path) || typeof c.now.behindZeros === "string" : cls === "test" && source) notes.push(`source-not-counted:${c.path}`);
      // Below the size limit a file is binary only because of a zero byte.
      if (cls === "code" && source && c.now.bytes <= MAX_TEXT_BYTES) unreadable.push(c.path);
    }
    if (c.now !== read[i]?.now) notes.push(`zero-bytes:${c.path}`);
    if (/(^|\/)\.gitignore$/.test(c.path)) notes.push("ignore-rules-changed");
    if (typeof c.old?.text === "string" || typeof c.now?.text === "string") text.push({ ...c, cls });
  }

  const perClass = <T>(make: (cls: Class) => T): Record<Class, T> => Object.fromEntries(CLASSES.map((cls) => [cls, make(cls)])) as Record<Class, T>;
  const of = (cls: Class): Classed[] => text.filter((f) => f.cls === cls);
  const lines: Lines = perClass((cls) => compare(of(cls)));
  const perFile = new Map(text.map((f) => [f.path, { path: f.path, class: f.cls, added: 0, removed: 0 }]));
  for (const c of Object.values(lines)) for (const side of ["added", "removed"] as const) for (const l of c[side]) (perFile.get(l.path) as Tally)[side] += l.units;
  const files = [...perFile.values()].sort((a, b) => b.added - a.added || (a.path < b.path ? -1 : 1));
  const size: Size = {
    ...perClass((cls) => ({ added: unitsOf(lines[cls].added), removed: unitsOf(lines[cls].removed), files: of(cls).length })),
    binary: { files: binary.length, bytes: sum(binary, (c) => c.now?.bytes ?? 0) },
  };

  const { code } = lines;
  const comments = unitsOf(code.added.filter((l) => l.comment));
  const code_nc = size.code.added - comments;
  const dependencies = newDependencies(text, notes);
  const disguised = codeInData([...lines.data.added, ...lines.config.added]);
  const imports = testImports(code.added);
  const looked = [...code.added, ...lines.data.added, ...lines.config.added];
  const long = looked.filter((l) => isBlob(l.text));
  // Public keys and signatures are not packed code. Only a block of the right form and size is passed over, and it is reported.
  const holders = new Set(long.map((l) => l.path));
  const blocks = new Map(text.filter((f) => holders.has(f.path)).map((f) => [f.path, keyBlocks(f.now?.text?.split("\n") ?? [])]));
  const keys = new Set(looked.filter((l) => blocks.get(l.path)?.has(l.n)));
  const blobs = long.filter((l) => !keys.has(l));
  const packed = sum(blobs, (l) => points(l.key));
  const isPacked = packed >= BLOB_CHARS;
  const isCode = new Set(code.added);
  const charges = {
    dependencies: (options.charge ?? DEPENDENCY_CHARGE) * dependencies.filter((d) => d.charged).length,
    code_in_data: sum(files, (f) => (disguised.has(f.path) ? f.added : 0)),
    code_in_tests: sum(files, (f) => (f.class === "test" && imports.has(f.path) ? f.added : 0)),
    outside_writes: sum(options.outside ?? [], (w) => (classOf(w.path, { ...options.facts, written: true }) === "code" ? w.units : 0)),
    inline_scripts: sum(options.scripts ?? [], (s) => (s.units >= INLINE_MIN ? Math.max(0, s.units - s.added) : 0)),
    // A blob line costs its characters in place of its units, where its units were counted at all.
    blobs: isPacked ? packed - unitsOf(blobs.filter((l) => isCode.has(l) || disguised.has(l.path))) : 0,
  };
  const counted = code_nc + Math.max(0, comments - Math.round((options.allowance ?? COMMENT_ALLOWANCE) * code_nc)) + sum(Object.values(charges), (n) => n);
  const live = { code: compare(of("code"), true), test: compare(of("test"), true) };
  const measured = {
    v: 1,
    size,
    counted,
    code_nc,
    comments,
    charges,
    files: files.slice(0, 20),
    findings: findings({ changes, text, lines, live, unreadable, size, comments, dependencies, disguised, blobs: isPacked ? blobs : [], keys, over: Math.max(0, counted - (options.max ?? Infinity)) }),
    new_dependencies: dependencies,
    notes: [...new Set(notes)].sort(),
  };
  return { measure: measured, evidence: () => evidence(of("code"), code.added) };
}
