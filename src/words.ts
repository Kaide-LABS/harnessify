// The plain text behind "none found": which files hold a word. No parser and no language: every run of letters and digits in the bytes of a file counts, in code, strings,
// comments and prose alike. The words of each file are kept in the index as 32-bit hashes, but only from the first question that needs them, so a build takes no longer.
// Whatever is unclear makes a file a candidate, never the other way round.

import { lstatSync, readdirSync, realpathSync } from "node:fs";
import type { Stats } from "node:fs";
import { relative } from "node:path";
import { gitIgnores, inRepository, looksSecret } from "./files.ts";
import type { HfyIndex } from "./index.ts";
import { decode } from "./safe-read.ts";
import { nameKey } from "./tokenize.ts";

/** What a byte is: its lowercase letter or digit, 0 if it ends a word, 1 for "_", which does not count, 2 for anything outside ASCII, which ends a word too. */
const KIND = Uint8Array.from({ length: 256 }, (_, c) => (c > 127 ? 2 : c === 95 ? 1 : /[a-z0-9]/i.test(String.fromCharCode(c)) ? String.fromCharCode(c).toLowerCase().charCodeAt(0) : 0));
/** Stands for "something outside ASCII": names in other scripts are looked for in every file that has it. */
const WIDE = 1;

/** The hashes that a file has so far: a table, of which a part is used that suits its size, and the same as a list. */
const table = new Uint32Array(1 << 21);
const list = new Uint32Array(table.length);
const MOST = table.length * 0.75;

/** Adds the hash of every word of two or more characters to the list of `n`. After a backslash a word also counts without its first letter: "\ntarget" holds "target". */
function eachWord(buf: Uint8Array, n: number, mask: number): number {
  let h = 0;
  let len = 0;
  let escaped = -1;
  let wide = false;
  const end = buf.length;
  for (let i = 0; i <= end + 1; i++) {
    let c = 0;
    while (i < end && (c = KIND[buf[i] as number] as number) > 2) {
      h = Math.imul(h ^ c, 0x01000193) ^ (h >>> 15);
      len++;
      i++;
    }
    if (i >= end) c = 0;
    if (c === 1) continue;
    if (c === 2) wide = true;
    if (i > end && wide) (h = WIDE), (len = 2);
    if (len > 1 && n < MOST) {
      const x = h >>> 0 > WIDE || i > end ? h >>> 0 : 2;
      let s = x & mask;
      while (table[s] !== 0 && table[s] !== x) s = (s + 1) & mask;
      if (table[s] === 0) list[n++] = table[s] = x;
    }
    h = len = 0;
    if (escaped >= 0 && i > escaped) {
      i = escaped;
      escaped = -1;
    } else escaped = buf[i] === 92 ? i + 1 : -1;
  }
  return n;
}

/** The words of a file, each once. `text` is what the bytes say. Null if there are too many, which no indexed file has. */
export function wordsOf(buf: Buffer, text: string): Uint8Array | null {
  const other = unfold(text);
  const more = other === text ? null : Buffer.from(other);
  const mask = Math.min(table.length, 1 << (31 - Math.clz32(buf.length + (more?.length ?? 0) + 64))) - 1; // more places than there can be words
  let n = eachWord(buf, 0, mask);
  if (more !== null) n = eachWord(more, n, mask);
  table.fill(0, 0, mask + 1);
  return n >= MOST ? null : new Uint8Array(list.slice(0, n).buffer);
}

/** Other ways to write the same letters, undone: "\u005f" in the middle of a name, wide letters, characters that can not be seen. Line breaks stay where they are. */
function unfold(text: string): string {
  const t = text.includes("\\u") ? text.replace(/\\u(?:\{([0-9a-f]{1,6})\}|([0-9a-f]{4}))/gi, (all, a: string | undefined, b: string | undefined) => {
    const c = parseInt(a ?? (b as string), 16);
    return c <= 0x10ffff && /[\p{L}\p{N}_$]/u.test(String.fromCodePoint(c)) ? String.fromCodePoint(c) : all;
  }) : text;
  return /[^\x00-\x7f]/.test(t) ? t.replace(/\p{M}{32,}/gu, " ").normalize("NFKC").replace(/\p{Cf}/gu, "") : t; // sorting a very long run of accents takes time that grows with its square
}

/** One way to write a name: the words that a file must hold, and the pattern that finds its letters. Whether they are a whole word is looked at afterwards, which is far faster.
 * `sure`: a file with these words holds the name, even if its text can not be read well enough to say where. */
export interface Spelling { readonly words: readonly number[]; readonly pattern: RegExp; readonly sure: boolean }
/** "_", "$" and "-" inside a name do not count, and nor does "?", "!" or "=" after it. "$" also ends a word: "$a$name" in a string holds "name". */
export function spelling(key: string, parts: readonly string[] = [key]): Spelling {
  const text = parts.join(" ");
  const ascii = [...asWords(wordsOf(Buffer.from(text), text) as Uint8Array)].filter((h) => h !== WIDE);
  const plain = /^[a-z0-9]*$/.test(key);
  return { sure: plain && parts.length === 1, words: ascii.length > 0 ? ascii : [WIDE], pattern: new RegExp((parts.length > 1 ? parts : [...key]).join(parts.length > 1 ? "-" : "[_$-]*"), plain ? "gi" : "giu") };
}

const IN_WORD = /[\p{L}\p{N}_]/u;
/** Where the next whole word with this spelling starts, from `from`, or -1. A letter after a backslash ("\n") does not belong to the word. */
function nextWord(t: string, { pattern }: Spelling, from: number): number {
  pattern.lastIndex = from;
  for (let m = pattern.exec(t); m !== null; m = pattern.exec(t)) {
    let a = m.index - 1;
    let b = m.index + m[0].length;
    while (t[a] === "_") a--;
    while (t[b] === "_") b++;
    if (!IN_WORD.test(t[b] ?? "") && (!IN_WORD.test(t[a] ?? "") || t[a - 1] === "\\")) return m.index;
    pattern.lastIndex = m.index + 1;
  }
  return -1;
}

/** The first of these names in a line, as it is written there. Null if there is none. */
export function asWritten(line: string, name: Spelling): string | null {
  const at = nextWord(line, name, 0);
  name.pattern.lastIndex = Math.max(at, 0);
  return at < 0 ? null : (name.pattern.exec(line)?.[0] ?? null);
}

/** The other names under which the thing `name`, defined in `path`, can be called: "my-box" for MyBox in a template, name for getName, Box for BoxAttribute. */
export function otherSpellings(name: string, path: string): Spelling[] {
  const key = nameKey(name).replaceAll("$", "");
  const parts = name.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((p) => p !== "");
  const out = parts.length > 1 ? [spelling(key, parts)] : [];
  const more: string[] = [];
  if (/\.(?:java|kts?|scala|swift)$/i.test(path)) {
    const base = key.replace(/^(?:get|set|is)(?=..)/, "");
    more.push(base, `get${base}`, `set${base}`, `is${base}`);
  }
  if (/\.cs$/i.test(path)) more.push(/.attribute$/.test(key) ? key.slice(0, -9) : `${key}attribute`);
  return [...out, ...more.filter((k) => k !== key).map((k) => spelling(k))];
}

const asWords = (u8: Uint8Array): Uint32Array => (u8.byteOffset % 4 === 0 ? new Uint32Array(u8.buffer, u8.byteOffset, u8.length >> 2) : new Uint32Array(u8.slice().buffer));
const holds = (words: Uint32Array, spellings: readonly Spelling[]): boolean => spellings.some((s) => s.words.every((w) => words.includes(w)));

/** What is known of a file: its words, or `why` they can not be told. It holds as long as size and times are the same. */
interface Known { path: string; size: number; mtime: number; ctime: number; words: Uint8Array | null; why: string | null }

/** Keeps them for the next question. Not for names that look like secrets: the words could be guessed from their hashes. */
function keep(ix: HfyIndex, all: readonly Known[]): void {
  const read = all.filter((o) => !looksSecret(o.path));
  if (read.length === 0) return;
  try {
    const put = ix.db.prepare("INSERT OR REPLACE INTO words(path, size, mtime, ctime, words, why) VALUES(?,?,?,?,?,?)");
    for (const o of read) put.run(o.path, o.size, o.mtime, o.ctime, o.words, o.why);
  } catch {
    // another process is writing: they are read again next time
  }
}

/** The files whose words are kept though they are not listed any more (deleted, or ignored by now), or have a name that looks like a secret. */
export function outdated(ix: HfyIndex, listed: ReadonlySet<string>): string[] {
  return (ix.db.prepare("SELECT path FROM words").all() as { path: string }[]).map((r) => r.path).filter((p) => !listed.has(p) || looksSecret(p));
}

/** For each group of spellings, the indexed files that can hold one of them. */
export function filesWith(ix: HfyIndex, groups: readonly (readonly Spelling[])[]): string[][] {
  const out = groups.map((): string[] => []);
  const sort = ({ path, words, why }: Known): void => {
    const all = words === null ? null : asWords(words);
    groups.forEach((g, i) => (why !== null || (all !== null && holds(all, g))) && (out[i] as string[]).push(path));
  };
  const files = new Map((ix.db.prepare("SELECT path, size, mtime, ctime FROM files").all() as unknown as Known[]).map((f) => [f.path, f]));
  for (const w of ix.db.prepare("SELECT path, size, mtime, ctime, words, why FROM words").iterate() as Iterable<Known>) {
    const f = files.get(w.path);
    if (f === undefined || f.size !== w.size || f.mtime !== w.mtime || f.ctime !== w.ctime) continue;
    sort(w);
    files.delete(w.path);
  }
  const read = [...files.values()].map((f): Known => ({ ...f, ...examine(ix, f.path, f.size) }));
  read.forEach(sort);
  keep(ix, read);
  return out;
}

/** The column of the first of the spellings in a line, 0 if there is none. */
export const columnOf = (line: string, spellings: readonly Spelling[]): number => spellings.map((s) => nextWord(line, s, 0)).find((c) => c >= 0) ?? 0;

/** How often each line (from 1) holds one of the spellings. */
export function linesWith(text: string, spellings: readonly Spelling[]): Map<number, number> {
  const out = new Map<number, number>();
  const count = (t: string): Map<number, number> => {
    const found = new Map<number, number>();
    for (const s of spellings) {
      let line = 1;
      let end = t.indexOf("\n");
      for (let w = nextWord(t, s, 0); w >= 0; w = nextWord(t, s, w + 1)) {
        for (; end >= 0 && end < w; end = t.indexOf("\n", end + 1)) line++;
        found.set(line, (found.get(line) ?? 0) + 1);
      }
    }
    return found;
  };
  const other = unfold(text);
  for (const found of other === text ? [count(text)] : [count(text), count(other)]) for (const [l, n] of found) out.set(l, Math.max(n, out.get(l) ?? 0));
  return out;
}

/** The largest file outside the index that is looked at. */
const LARGEST = 5_000_000;
/** How many bytes of text outside the index are looked at in all, the smallest files first. What is kept of them is at most about as large. */
export const OUTSIDE = { most: 100_000_000 };
/** zip (also jar, docx), PDF, gzip, compress, bzip2, xz, 7z, zstd, lz4, rar, cab: what is inside can not be seen. */
const PACKED = /^(?:PK\x03\x04|\x1f[\x8b\x9d]|BZh[1-9]1AY|\xfd7zXZ|7z\xbc\xaf|\x28\xb5\x2f\xfd|\x04\x22\x4d\x18|Rar!|MSCF\0|%PDF)/;
/** Packed files that do not say so in their first bytes. */
const PACKED_NAME = /\.(?:br|lzma|deb|rpm|dmg)$/i;
/** Pictures, sound, film and fonts hold no code. */
const MEDIA = /^(?:\x89PNG|\xff\xd8\xff|GIF8|RIFF|OggS|ID3|\xff\xfb|wOF[F2]|\0\x01\0\0\0|OTTO|....ftyp)/s;

export const UNCLEAR = "holds its letters, in text that is not clear";

const PACKED_AWAY = "packed";
const NO_CODE = "a picture, sound or font";
/** Reads a file: its words, or why they can not be told. */
function examine(ix: HfyIndex, path: string, size: number): { words: Uint8Array | null; why: string | null } {
  if (size > LARGEST) return { words: null, why: "too large" };
  const buf = ix.reader.read(path);
  if (buf === null) return { words: null, why: "not readable" };
  const start = buf.toString("latin1", 0, 16);
  if (PACKED.test(start) || PACKED_NAME.test(path)) return { words: null, why: PACKED_AWAY };
  if (buf.includes(0) && MEDIA.test(start)) return { words: null, why: NO_CODE };
  const all = buf.includes(0) ? Buffer.concat([buf, Buffer.from("\n"), Buffer.from(buf.toString("latin1").replaceAll("\0", ""), "latin1")]) : buf; // in UTF-16 there is a zero byte beside every letter
  const words = wordsOf(all, decode(all));
  return words === null ? { words, why: "too large" } : { words, why: null };
}

/** What "none found" covers: the number of files, whether git told which, and what among them or beside them was not looked at. */
export interface Scope { readonly files: number; readonly git: boolean; readonly not: readonly string[] }
/** At most three names, and how many there are. */
const named = (paths: readonly string[]): string => paths.slice(0, 3).map((p) => p.replace(/\p{Cc}/gu, "?")).join(", ") + (paths.length > 3 ? ` and ${paths.length - 3} more` : "");
const several = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** The files that are not indexed, as the last update found them: those that can hold a name, what was not looked at, and, once it is asked for, the scope. */
interface Rest { readonly texts: readonly Known[]; readonly unseen: readonly string[]; readonly scope: () => Scope | null }
/** By the list of the update, so that many questions in one process look at the files once. */
const rests = new WeakMap<readonly string[], Rest>();

/** What the files hold is kept in the index, so each is read once. The reasons that end the search at once are tried first; then the other files are not read. */
function restOf(ix: HfyIndex, all: readonly string[]): Rest {
  const unseen: string[] = [];
  const texts: Known[] = [];
  const listed = new Set(all);
  const db = relative(realpathSync(ix.repoDir), ix.dbPath).replaceAll("\\", "/");
  const ofIndex = (path: string): boolean => path.startsWith(db) || /(?:^|\/)\.hfy\/(?:$|\.gitignore$|index\.db)/.test(path);
  const indexed = new Set((ix.db.prepare("SELECT path FROM files").all() as { path: string }[]).map((r) => r.path));
  const load = (where: string) => new Map((ix.db.prepare(`SELECT path, size, mtime, ctime, words, why FROM words WHERE ${where}`).all() as unknown as Known[]).map((r) => [r.path, r]));
  const read: Known[] = [];
  const packed: string[] = [];
  const media: string[] = [];
  const missing: string[] = [];
  const secret: string[] = [];
  const found: Known[] = [];
  /** What is there. Files are only noted, with what is known of them if they are unchanged. */
  const look = (path: string, known: Known | undefined): void => {
    let st: Stats;
    try {
      st = lstatSync(`${ix.repoDir}/${path}`);
      if (st.isDirectory()) return void (readdirSync(`${ix.repoDir}/${path}`).length > 0 ? unseen.push(`${path} (a folder that is not searched)`) : path.endsWith("/") || missing.push(path));
    } catch {
      return void unseen.push(`${path} (missing or not readable)`);
    }
    if (st.isSymbolicLink()) {
      const to = ix.reader.realPath(path)?.replaceAll("\\", "/");
      if (to === undefined || (!listed.has(to) && !all.some((p) => p.startsWith(`${to}/`)))) unseen.push(`${path} (a link to something that is not searched)`);
      return;
    }
    if (looksSecret(path)) return void secret.push(path);
    found.push(known !== undefined && known.size === st.size && known.mtime === st.mtimeMs && known.ctime === st.ctimeMs ? known : { path, size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs, words: null, why: null });
  };
  let total = 0;
  const sort = (f: Known): void => {
    if (f.why === null && f.size <= LARGEST && total + f.size > OUTSIDE.most) return void unseen.push(`${f.path} (over the limit for all files outside the index)`);
    let o = f;
    if (o.why === null && o.words === null) read.push((o = { ...f, ...examine(ix, f.path, f.size) }));
    if (o.why === null) total += o.size;
    if (o.why === PACKED_AWAY) packed.push(o.path);
    else if (o.why === NO_CODE) media.push(o.path);
    else if (o.why !== null) unseen.push(`${o.path} (${o.why})`);
    else if (o.words !== null) texts.push(o);
  };
  const rest = all.filter((p) => !indexed.has(p) && !ofIndex(p));
  const bad = load("why IS NOT NULL");
  const [first, then] = [rest.filter((p) => p.endsWith("/") || bad.has(p)), rest.filter((p) => !p.endsWith("/") && !bad.has(p))];
  const bySize = (a: Known, b: Known): number => a.size - b.size || (a.path < b.path ? -1 : 1);
  for (const p of first) look(p, bad.get(p));
  found.sort(bySize).forEach(sort);
  if (unseen.length === 0) {
    const others = load("path NOT IN (SELECT path FROM files)");
    found.length = 0;
    for (const p of then) look(p, others.get(p));
    found.sort(bySize).forEach(sort);
  }
  keep(ix, read);
  let scope: Scope | null = null;
  return { texts, unseen, scope: () => (scope ??= scopeOf()) };

  /** Null if git does not say what it ignores. */
  function scopeOf(): Scope | null {
    const git = inRepository(ix.repoDir);
    const ignored = git ? gitIgnores(ix.repoDir)?.filter((p) => !ofIndex(p)) : [];
    if (ignored === undefined) return null;
    const not: string[] = [];
    if (packed.length > 0) not.push(`${several(packed.length, "packed file was", "packed files were")} not opened: ${named([...new Set(packed.map((p) => p.slice(p.lastIndexOf("/") + 1)))])}`);
    if (media.length > 0) not.push(`${several(media.length, "picture, sound or font was", "pictures, sounds or fonts were")} not searched`);
    if (secret.length > 0) not.push(`${several(secret.length, "file whose name looks like a secret was", "files whose names look like secrets were")} not looked at: ${named(secret)}`);
    if (missing.length > 0) not.push(`submodules that are not checked out: ${named(missing)}`);
    if (rest.length + indexed.size < all.length) not.push("the index of hfy itself was not searched");
    if (ignored.length > 0) not.push(`git ignores, so not looked at: ${named([...ignored.filter((p) => p.endsWith("/")), ...ignored.filter((p) => !p.endsWith("/"))])}`);
    return { files: all.length, git, not };
  }
}

/**
 * The files that are not indexed. `places`: where they hold the name. `unseen`: what was not looked at, and why, so that it may hold the name. Asked only when the name stands
 * nowhere in the index but at its definition. Packed files and what git ignores are told in `scope`, which is set if there is neither a place nor anything unseen.
 */
export function elsewhere(ix: HfyIndex, spellings: readonly Spelling[]): { places: { path: string; line: number }[]; unseen: string[]; scope: Scope | null } {
  const places: { path: string; line: number }[] = [];
  if (ix.listed === null) return { places, unseen: ["what changed since the last update"], scope: null };
  if (ix.warning !== "") return { places, unseen: ["files left out because their names look like secrets, or that git does not list"], scope: null };
  let rest = rests.get(ix.listed);
  if (rest === undefined) rests.set(ix.listed, (rest = restOf(ix, ix.listed)));
  const unseen = [...rest.unseen];
  for (const { path, words } of rest.texts) {
    if (!holds(asWords(words as Uint8Array), spellings)) continue;
    const buf = ix.reader.read(path);
    const text = buf === null ? "" : decode(buf);
    const line = [text, text.replaceAll("\0", "")].flatMap((t) => [...linesWith(t, spellings).keys()])[0];
    if (line !== undefined) places.push({ path, line });
    else if (holds(asWords(words as Uint8Array), spellings.filter((s) => s.sure))) unseen.push(`${path} (${UNCLEAR})`);
  }
  if (places.length + unseen.length > 0) return { places, unseen, scope: null };
  const scope = rest.scope();
  return { places, unseen: scope === null ? ["files that git ignores (it did not list them)"] : [], scope };
}
