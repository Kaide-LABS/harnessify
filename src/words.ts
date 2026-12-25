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

/** Adds one hash to the list of `n`, if it is not there. */
function put(hash: number, n: number, mask: number): number {
  const x = hash >>> 0 > WIDE ? hash >>> 0 : 2;
  let s = x & mask;
  while (table[s] !== 0 && table[s] !== x) s = (s + 1) & mask;
  if (table[s] === 0) list[n++] = table[s] = x;
  return n;
}
/** Two words with a hyphen between them. */
const pair = (a: number, b: number): number => Math.imul(Math.imul(a, 0x2c1b3c6d) ^ (a >>> 13) ^ b, 0x01000193) ^ (b >>> 17);

/**
 * Adds the hash of every word of two or more characters to the list of `n`. After a backslash a word also counts without its first letter: "\ntarget" holds "target".
 * Of words with a hyphen between them each two also count as one, so that a file which holds "get", "display" and "field" somewhere is not read for "get-display-field".
 */
function eachWord(buf: Uint8Array, n: number, mask: number): number {
  let before = 0; // the word before, if only a hyphen stands between; `whole`: the same with the letter after a backslash
  let whole = 0;
  let again = false;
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
    if (n >= MOST) return n;
    if (len > 0 && !again) {
      if (before !== 0) n = put(pair(before, h), n, mask);
      if (whole !== 0) n = put(pair(whole, h), n, mask);
    }
    if (len > 1) {
      const x = h >>> 0 > WIDE || i > end ? h >>> 0 : 2;
      let s = x & mask;
      while (table[s] !== 0 && table[s] !== x) s = (s + 1) & mask;
      if (table[s] === 0) list[n++] = table[s] = x;
    }
    const linked = len > 0 && buf[i] === 45 ? h || 1 : 0;
    h = len = 0;
    if (escaped >= 0 && i > escaped) {
      i = escaped;
      escaped = -1;
      whole = linked;
      before = 0;
      again = true; // the next word is the same one without its first letter
    } else {
      escaped = buf[i] === 92 ? i + 1 : -1;
      before = linked;
      if (!again) whole = 0;
      again = false;
    }
  }
  return n;
}

/** The words of a file, each once. `text` is what the bytes say. Null if there are too many, which no indexed file has. */
export function wordsOf(buf: Buffer, text: string): Uint8Array | null {
  const other = unfold(text);
  const more = other === text ? null : Buffer.from(other);
  const mask = Math.min(table.length, 2 ** (32 - Math.clz32(buf.length + (more?.length ?? 0) + 64))) - 1; // more places than there can be words and pairs of words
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
  const text = parts.join("-");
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

/** Does the line hold the name only in another way: "target-fn" for targetFn, "\u005f" for "_", or as one of `otherSpellings`? */
export function inAnotherWay(line: string, name: Spelling): boolean {
  for (let w = nextWord(line, name, 0); w >= 0; w = nextWord(line, name, w + 1)) {
    name.pattern.lastIndex = w;
    if (!(name.pattern.exec(line)?.[0] ?? "-").includes("-")) return false;
  }
  return true;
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

/** What is known of a file: its words, or `why` they can not be told; `zeros`: it holds zero bytes, as binary files do. It holds as long as size and times are the same.
 * With neither words nor `why` it was only found to hold zero bytes, when there was no room for more such files. */
interface Known { path: string; size: number; mtime: number; ctime: number; words: Uint8Array | null; why: string | null; zeros: number }

/** Keeps them for the next question. Not for names that look like secrets: the words could be guessed from their hashes. */
function keep(ix: HfyIndex, all: readonly Known[]): void {
  const read = all.filter((o) => !looksSecret(o.path));
  if (read.length === 0) return;
  try {
    const put = ix.db.prepare("INSERT OR REPLACE INTO words(path, size, mtime, ctime, words, why, zeros) VALUES(?,?,?,?,?,?,?)");
    for (const o of read) put.run(o.path, o.size, o.mtime, o.ctime, o.words, o.why, o.zeros);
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
  for (const w of ix.db.prepare("SELECT path, size, mtime, ctime, words, why FROM words WHERE words IS NOT NULL OR why IS NOT NULL").iterate() as Iterable<Known>) {
    const f = files.get(w.path);
    if (f === undefined || f.size !== w.size || f.mtime !== w.mtime || f.ctime !== w.ctime) continue;
    sort(w);
    files.delete(w.path);
  }
  const read = [...files.values()].map((f): Known => ({ ...f, ...examine(ix, f.path, f.size, Infinity) }));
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
export const OUTSIDE = { most: 100_000_000, zeros: 20_000_000 }; // `zeros`: of files with zero bytes, which take about ten times as long as text and rarely hold a name
/** tar (also .gem) says so only here. */
const TAR = { at: 257, sign: "ustar" };
/** zip (also jar, docx), PDF, gzip, compress, bzip2, xz, 7z, zstd, lz4, rar, cab: what is inside can not be seen. */
const PACKED = /^(?:PK\x03\x04|\x1f[\x8b\x9d]|BZh[1-9]1AY|\xfd7zXZ|7z\xbc\xaf|\x28\xb5\x2f\xfd|\x04\x22\x4d\x18|Rar!|MSCF\0|%PDF)/;
/** Packed files that do not say so in their first bytes. */
const PACKED_NAME = /\.(?:br|lzma|deb|rpm|dmg)$/i;
/** Pictures, sound, film and fonts hold no code. */
const MEDIA = /^(?:\x89PNG|\xff\xd8\xff|GIF8|RIFF|OggS|ID3|\xff\xfb|wOF[F2]|\0\x01\0\0\0|OTTO|....ftyp)/s;

/** Programs and libraries: ELF, Windows, macOS, Java classes, WebAssembly, static libraries. Only with a zero byte, which no text has. */
const PROGRAM = /^(?:\x7fELF|MZ|\xcf\xfa\xed\xfe|\xce\xfa\xed\xfe|\xca\xfe\xba\xbe|\0asm|!<arch>\n)/;

export const UNCLEAR = "holds its letters, in text that is not clear";

const PACKED_AWAY = "packed";
const NO_CODE = "a picture, sound or font";
const A_PROGRAM = "a program or library";
/** Reads a file: its words, or why they can not be told. `room`: how many bytes a file with zero bytes may have. */
function examine(ix: HfyIndex, path: string, size: number, room: number): Pick<Known, "words" | "why" | "zeros"> {
  const not = (why: string | null, zeros = 0): Pick<Known, "words" | "why" | "zeros"> => ({ words: null, why, zeros });
  if (size > LARGEST) return not("too large");
  const buf = ix.reader.read(path);
  if (buf === null) return not("not readable");
  const start = buf.toString("latin1", 0, 16);
  if (PACKED.test(start) || PACKED_NAME.test(path)) return not(PACKED_AWAY);
  const zeros = buf.includes(0);
  if (zeros) {
    if (buf.toString("latin1", TAR.at, TAR.at + TAR.sign.length) === TAR.sign) return not(PACKED_AWAY);
    if (MEDIA.test(start)) return not(NO_CODE);
    if (PROGRAM.test(start)) return not(A_PROGRAM);
    if (size > room) return not(null, 1);
  }
  const all = zeros ? Buffer.concat([buf, Buffer.from("\n"), Buffer.from(buf.toString("latin1").replaceAll("\0", ""), "latin1")]) : buf; // in UTF-16 there is a zero byte beside every letter
  const words = wordsOf(all, decode(all));
  return words === null ? not("too large") : { words, why: null, zeros: Number(zeros) };
}

/** What an answer covers: the number of files, whether git told which, and what among them or beside them was not looked at though it does not weaken "none found". */
export interface Scope { readonly files: number; readonly git: boolean; readonly not: readonly string[] }
/** At most three names, and how many there are. */
const named = (paths: readonly string[], more = "more"): string => paths.slice(0, 3).map((p) => p.replace(/\p{Cc}/gu, "?")).join(", ") + (paths.length > 3 ? ` and ${paths.length - 3} ${more}` : "");
/** The names of files in any folder. The same name in two folders is said once. */
const basenames = (paths: readonly string[]): string => {
  const names = [...new Set(paths.map((p) => p.slice(p.lastIndexOf("/") + 1)))];
  return named(names, names.length === 4 ? "other name" : "other names");
};
const several = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** The files that are not indexed, as the last update found them: those that can hold a name, what was not looked at, and, once it is asked for, the scope. */
interface Rest { readonly texts: readonly Known[]; readonly unseen: readonly string[]; readonly scope: () => Scope & { readonly sure: boolean } }
/** By the list of the update, so that many questions in one process look at the files once. */
const rests = new WeakMap<readonly string[], Rest>();

/** What the files hold is kept in the index, so each is read once. All are looked at, also if one of them can not be: the answer names the places in the others. */
function restOf(ix: HfyIndex, all: readonly string[]): Rest {
  const unseen: string[] = [];
  const texts: Known[] = [];
  const listed = new Set(all);
  const db = relative(realpathSync(ix.repoDir), ix.dbPath).replaceAll("\\", "/");
  const ofIndex = (path: string): boolean => [db, `${db}-wal`, `${db}-shm`, `${db}-journal`].includes(path) || /(?:^|\/)\.hfy\/(?:$|\.gitignore$|index\.db)/.test(path);
  const indexed = new Set((ix.db.prepare("SELECT path FROM files").all() as { path: string }[]).map((r) => r.path));
  const kept = new Map((ix.db.prepare("SELECT path, size, mtime, ctime, words, why, zeros FROM words WHERE path NOT IN (SELECT path FROM files)").all() as unknown as Known[]).map((r) => [r.path, r]));
  const read: Known[] = [];
  const packed: string[] = [];
  const media: string[] = [];
  const programs: string[] = [];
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
    found.push(known !== undefined && known.size === st.size && known.mtime === st.mtimeMs && known.ctime === st.ctimeMs ? known : { path, size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs, words: null, why: null, zeros: 0 });
  };
  let total = 0;
  let binary = 0;
  const sort = (f: Known): void => {
    if (f.why === null && f.size <= LARGEST && total + f.size > OUTSIDE.most) return void unseen.push(`${f.path} (over the limit for all files outside the index)`);
    let o = f;
    const room = OUTSIDE.zeros - binary;
    if (o.why === null && o.words === null && (o.zeros === 0 || o.size <= room)) read.push((o = { ...f, ...examine(ix, f.path, f.size, room) }));
    if (o.zeros === 1 && o.size > room) return void unseen.push(`${o.path} (over the limit for files with zero bytes)`);
    if (o.why === null) total += o.size;
    if (o.zeros === 1) binary += o.size;
    if (o.why === PACKED_AWAY) packed.push(o.path);
    else if (o.why === NO_CODE) media.push(o.path);
    else if (o.why === A_PROGRAM) programs.push(o.path);
    else if (o.why !== null) unseen.push(`${o.path} (${o.why})`);
    else if (o.words !== null) texts.push(o);
  };
  const rest = all.filter((p) => !indexed.has(p) && !ofIndex(p));
  for (const p of rest) look(p, kept.get(p));
  found.sort((a, b) => a.size - b.size || (a.path < b.path ? -1 : 1)).forEach(sort);
  keep(ix, read);
  let scope: ReturnType<Rest["scope"]> | null = null;
  return { texts, unseen, scope: () => (scope ??= scopeOf()) };

  /** Not `sure` if git does not say what it ignores. */
  function scopeOf(): ReturnType<Rest["scope"]> {
    const git = inRepository(ix.repoDir);
    const told = git ? gitIgnores(ix.repoDir) : [];
    const ignored = (told ?? []).filter((p) => !ofIndex(p));
    const not: string[] = [];
    if (packed.length > 0) not.push(`${several(packed.length, "packed file was", "packed files were")} not opened: ${basenames(packed)}`);
    if (programs.length > 0) not.push(`${several(programs.length, "program or library was", "programs or libraries were")} not searched: ${basenames(programs)}`);
    if (media.length > 0) not.push(`${several(media.length, "picture, sound or font was", "pictures, sounds or fonts were")} not searched`);
    if (secret.length > 0) not.push(`${several(secret.length, "file whose name looks like a secret was", "files whose names look like secrets were")} not looked at: ${named(secret)}`);
    if (missing.length > 0) not.push(`submodules that are not checked out, or files replaced by an empty folder: ${named(missing)}`);
    if (rest.length + indexed.size < all.length) not.push("the index of hfy itself was not searched");
    if (ignored.length > 0) not.push(`git ignores, so not looked at: ${named([...ignored.filter((p) => p.endsWith("/")), ...ignored.filter((p) => !p.endsWith("/"))])}`);
    return { files: all.length, git, not, sure: told !== null };
  }
}

/** Where the name stands in a file that is not indexed. `other`: written in another way there. */
export interface Outside { readonly path: string; readonly line: number; readonly other: boolean }
/**
 * The files that are not indexed. `places`: every line of them that holds the name. `unseen`: what was not looked at, and why, so that it may hold the name. Asked only when
 * the name stands nowhere in the index but at one place. Packed files and what git ignores are told in `scope`. It is null if none of these files was looked at.
 */
export function elsewhere(ix: HfyIndex, name: Spelling, others: readonly Spelling[]): { places: Outside[]; unseen: string[]; scope: Scope | null } {
  const places: Outside[] = [];
  if (ix.listed === null) return { places, unseen: ["every file outside the index", "what changed since the last update"], scope: null };
  // git does not say which files are private, so the words of these are not even kept
  if (ix.warning !== "") return { places, unseen: ["every file outside the index", "files left out because their names look like secrets, or that git does not list"], scope: null };
  let rest = rests.get(ix.listed);
  if (rest === undefined) rests.set(ix.listed, (rest = restOf(ix, ix.listed)));
  const unseen = [...rest.unseen];
  const spellings = [name, ...others];
  for (const { path, words } of rest.texts) {
    const has = asWords(words as Uint8Array);
    if (!holds(has, spellings)) continue;
    const buf = ix.reader.read(path);
    const text = buf === null ? "" : decode(buf);
    const texts = text.includes("\0") ? [text, text.replaceAll("\0", "")] : [text];
    const all = [...new Set(texts.flatMap((t) => [...linesWith(t, spellings).keys()]))].sort((a, b) => a - b);
    const lines = all.length === 0 ? [] : (texts.at(-1) as string).split("\n");
    for (const line of all) places.push({ path, line, other: inAnotherWay(lines[line - 1] ?? "", name) });
    if (all.length === 0 && holds(has, spellings.filter((s) => s.sure))) unseen.push(`${path} (${UNCLEAR})`);
  }
  const { sure, ...scope } = rest.scope();
  if (!sure) unseen.push("files that git ignores (it did not list them)");
  return { places, unseen, scope };
}
