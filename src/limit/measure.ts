// The size of a change in units of added code (SPEC.md 5.3 to 5.5). Lines are compared as sets with counts, not by a diff, so no diff setting can move the number.

import { CLASSES, MAX_TEXT_BYTES, MEDIA, classOf, commentLines, isSource } from "./classify.ts";
import type { Class, PathFacts } from "./classify.ts";
import { newDependencies } from "./deps.ts";
import type { Dependency } from "./deps.ts";
import { codeInData, evidence, findings, isBlob, keyBlocks, testImports } from "./findings.ts";
import type { Evidence, Finding } from "./findings.ts";
import type { Change, Changes, Side } from "./tree.ts";
import { points, units } from "./units.ts";

export const DEPENDENCY_CHARGE = 500;
export const COMMENT_ALLOWANCE = 0.15;
const BLOB_CHARS = 1000;
const INLINE_MIN = 100;

export interface Line { readonly path: string; readonly n: number; readonly text: string; readonly units: number; readonly comment: boolean }
export interface FileSize { readonly path: string; readonly class: Class; readonly added: number; readonly removed: number }
export type Classed = Change & { readonly cls: Class };
export type Lines = Record<Class, { added: Line[]; removed: Line[] }>;
export interface Charges { dependencies: number; code_in_data: number; code_in_tests: number; outside_writes: number; inline_scripts: number; blobs: number }
type Tally = { added: number; removed: number; files: number };
export type Size = Record<Class, Tally> & { binary: { files: number; bytes: number } };
export interface Measure {
  readonly v: 1;
  readonly size: Size;
  readonly counted: number;
  readonly code_nc: number;
  readonly comments: number;
  readonly charges: Charges;
  readonly files: readonly FileSize[];
  readonly findings: readonly Finding[];
  readonly new_dependencies: readonly Dependency[];
  readonly notes: readonly string[];
}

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

const SPACE = /\s+/g;
const keyOf = (line: string): string => line.replace(SPACE, "");
const split = (c: Change, side: "old" | "now"): string[] => c[side]?.text?.split("\n") ?? [];
export const sum = (lines: readonly Line[]): number => lines.reduce((n, l) => n + l.units, 0);

/** Added and removed lines of the files of one class. A line that only moved, or only changed its spaces, is neither. */
function compare(files: readonly Classed[]): { added: Line[]; removed: Line[] } {
  const tally = new Map<string, { old: number; now: number }>();
  for (const side of ["old", "now"] as const) {
    for (const f of files) {
      for (const l of split(f, side)) {
        const k = keyOf(l);
        if (k === "") continue;
        const t = tally.get(k);
        if (t === undefined) tally.set(k, { old: side === "old" ? 1 : 0, now: side === "now" ? 1 : 0 });
        else t[side]++;
      }
    }
  }
  // Of each key the first occurrences are matched and the last ones are surplus.
  const matched = { old: new Map<string, number>(), now: new Map<string, number>() };
  for (const [k, t] of tally) for (const side of ["old", "now"] as const) matched[side].set(k, Math.min(t.old, t.now));

  /** Runs of neighbouring surplus lines (blank lines do not part them), as indexes with their joined keys. */
  const runs = (lines: readonly string[], side: "old" | "now"): { at: number[]; joined: string }[] => {
    const out: { at: number[]; keys: string[] }[] = [];
    let open = false;
    lines.forEach((l, i) => {
      const k = keyOf(l);
      if (k === "") return;
      const left = matched[side].get(k) as number;
      if (left > 0) {
        matched[side].set(k, left - 1);
        open = false;
        return;
      }
      if (!open) out.push({ at: [], keys: [] });
      open = true;
      const run = out[out.length - 1] as { at: number[]; keys: string[] };
      run.at.push(i);
      run.keys.push(k);
    });
    return out.map((r) => ({ at: r.at, joined: r.keys.join("").replace(/,(?=[)\]}])/g, "").replace(/'/g, '"') }));
  };

  const added: Line[] = [];
  const removed: Line[] = [];
  for (const f of files) {
    const before = split(f, "old");
    const after = split(f, "now");
    const gone = runs(before, "old");
    const come = runs(after, "now");
    // A run that says the same with other line breaks was only re-wrapped.
    const spare = new Map<string, number>();
    for (const r of gone) spare.set(r.joined, (spare.get(r.joined) ?? 0) + 1);
    const used = new Map<string, number>();
    const take = (from: Map<string, number>, r: { joined: string }): boolean => {
      const n = from.get(r.joined) ?? 0;
      if (n > 0) from.set(r.joined, n - 1);
      return n > 0;
    };
    const keep = (list: readonly { at: number[] }[], lines: readonly string[], to: Line[]): void => {
      if (list.length === 0) return;
      const comment = commentLines(f.path, lines);
      for (const r of list) for (const i of r.at) to.push({ path: f.path, n: i + 1, text: lines[i] as string, units: units(lines[i] as string), comment: comment[i] as boolean });
    };
    keep(
      come.filter((r) => {
        const same = take(spare, r);
        if (same) used.set(r.joined, (used.get(r.joined) ?? 0) + 1);
        return !same;
      }),
      after,
      added,
    );
    keep(gone.filter((r) => !take(used, r)), before, removed);
  }
  return { added, removed };
}

/** A side of a source file that is text but for its zero bytes is read without them: one zero byte must not hide a file. */
const opened = (s: Side | null, path: string): Side | null => (s !== null && s.text === null && typeof s.behindZeros === "string" && isSource(path) ? { text: s.behindZeros, bytes: s.bytes } : s);

/** The file with every whole comment line left blank. */
function uncommented(f: Classed): Classed {
  const blank = (s: Side | null): Side | null => {
    if (typeof s?.text !== "string") return s;
    const lines = s.text.split("\n");
    const comment = commentLines(f.path, lines);
    return { bytes: s.bytes, text: lines.map((l, i) => (comment[i] === true ? "" : l)).join("\n") };
  };
  return { ...f, old: blank(f.old), now: blank(f.now) };
}

export type { Evidence };
export const measure = (changes: Changes, options: Options = {}): Measure => weigh(changes, options).measure;
/** The measure, and what a claim is judged by. */
export function weigh({ changes: read, notes: seen }: Changes, options: Options = {}): { measure: Measure; evidence: () => Evidence } {
  const notes = [...seen];
  const text: Classed[] = [];
  const binary: Change[] = [];
  const unreadable: string[] = [];
  const changes = read.map((c) => ({ path: c.path, old: opened(c.old, c.path), now: opened(c.now, c.path) }));
  for (const [i, c] of changes.entries()) {
    const cls = classOf(c.path, { ...options.facts, existed: c.old !== null });
    if (c.now !== null && c.now.text === null) {
      binary.push(c);
      if ((cls === "code" && (!MEDIA.test(c.path) || typeof c.now.behindZeros === "string")) || (cls === "test" && isSource(c.path))) notes.push(`source-not-counted:${c.path}`);
      // Below the size limit a file is binary only because of a zero byte.
      if (cls === "code" && isSource(c.path) && c.now.bytes <= MAX_TEXT_BYTES) unreadable.push(c.path);
    }
    if (c.now !== read[i]?.now) notes.push(`zero-bytes:${c.path}`);
    if (/(^|\/)\.gitignore$/.test(c.path)) notes.push("ignore-rules-changed");
    if (typeof c.old?.text === "string" || typeof c.now?.text === "string") text.push({ ...c, cls });
  }

  const of = (cls: Class): Classed[] => text.filter((f) => f.cls === cls);
  const lines = Object.fromEntries(CLASSES.map((cls) => [cls, compare(of(cls))])) as Lines;
  const perFile = new Map<string, { added: number; removed: number }>(text.map((f) => [f.path, { added: 0, removed: 0 }]));
  for (const cls of CLASSES) for (const side of ["added", "removed"] as const) for (const l of lines[cls][side]) (perFile.get(l.path) as Tally)[side] += l.units;
  const files = text.map((f) => ({ path: f.path, class: f.cls, ...(perFile.get(f.path) as { added: number; removed: number }) })).sort((a, b) => b.added - a.added || (a.path < b.path ? -1 : 1));
  const size = {
    ...Object.fromEntries(CLASSES.map((cls) => [cls, { added: sum(lines[cls].added), removed: sum(lines[cls].removed), files: of(cls).length }])),
    binary: { files: binary.length, bytes: binary.reduce((n, c) => n + (c.now?.bytes ?? 0), 0) },
  } as Size;

  const live = { code: compare(of("code").map(uncommented)), test: compare(of("test").map(uncommented)) };

  const comments = sum(lines.code.added.filter((l) => l.comment));
  const code_nc = size.code.added - comments;
  const dependencies = newDependencies(text, notes);
  const disguised = codeInData([...lines.data.added, ...lines.config.added]);
  const imports = testImports(lines.code.added);
  const looked = [...lines.code.added, ...lines.data.added, ...lines.config.added];
  const long = looked.filter((l) => isBlob(l.text));
  // Public keys and signatures are not packed code. Only a block of the right form and size is passed over, and it is reported.
  const byPath = new Map(text.map((f) => [f.path, f]));
  const blocks = new Map([...new Set(long.map((l) => l.path))].map((p) => [p, keyBlocks(split(byPath.get(p) as Classed, "now"))]));
  const keys = new Set(looked.filter((l) => blocks.get(l.path)?.has(l.n)));
  const blobs = long.filter((l) => !keys.has(l));
  const blobSizes = blobs.map((l) => points(keyOf(l.text)));
  const packed = blobSizes.reduce((n, c) => n + c, 0) >= BLOB_CHARS;
  // A blob line costs its characters in place of its units, where its units were counted at all.
  const code = new Set(lines.code.added);
  const paid = (l: Line): number => (code.has(l) || disguised.has(l.path) ? l.units : 0);
  const charges: Charges = {
    dependencies: (options.charge ?? DEPENDENCY_CHARGE) * dependencies.filter((d) => d.charged).length,
    code_in_data: files.reduce((n, f) => n + (disguised.has(f.path) ? f.added : 0), 0),
    code_in_tests: files.reduce((n, f) => n + (f.class === "test" && imports.has(f.path) ? f.added : 0), 0),
    outside_writes: (options.outside ?? []).reduce((n, w) => n + (classOf(w.path, { ...options.facts, written: true }) === "code" ? w.units : 0), 0),
    inline_scripts: (options.scripts ?? []).reduce((n, s) => n + (s.units >= INLINE_MIN ? Math.max(0, s.units - s.added) : 0), 0),
    blobs: packed ? blobs.reduce((n, l, i) => n + (blobSizes[i] as number) - paid(l), 0) : 0,
  };
  const counted = code_nc + Math.max(0, comments - Math.round((options.allowance ?? COMMENT_ALLOWANCE) * code_nc)) + Object.values(charges).reduce((a, b) => a + b, 0);
  const measured: Measure = {
    v: 1,
    size,
    counted,
    code_nc,
    comments,
    charges,
    files: files.slice(0, 20),
    findings: findings({ changes, text, lines, live, unreadable, size, comments, dependencies, disguised, blobs: packed ? blobs : [], keys, over: options.max !== undefined && counted > options.max ? counted - options.max : 0 }),
    new_dependencies: dependencies,
    notes: [...new Set(notes)].sort(),
  };
  return { measure: measured, evidence: () => evidence(of("code"), lines.code.added) };
}
