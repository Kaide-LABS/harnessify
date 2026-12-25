// The two sides of a change, read from git, and the files as they were when a task began (SPEC.md 5.6). The repository is untrusted: no filter, hook, monitor,
// alias, diff driver or remote helper it configures may run, nothing outside its root is read, nothing is written to it, and what is read has a fixed ceiling.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, posix, relative, resolve, sep, win32 } from "node:path";
import { MAX_TEXT_BYTES, isBinary, textBehindZeros } from "./classify.ts";

/** One side of a changed file. `text` is null for a binary file, and `behindZeros` then holds what it says if it is text but for its zero bytes. */
export interface Side { readonly text: string | null; readonly bytes: number; readonly behindZeros?: string | null }
export interface Change { readonly path: string; readonly old: Side | null; readonly now: Side | null }
export interface Changes { readonly changes: Change[]; readonly notes: string[] }

/** Most text read in one run: bytes, and 32 more for each line. A larger change is refused with a clear error rather than left to run out of memory. */
const MAX_TOTAL = 200_000_000;
const cost = (s: Side): number => {
  const text = s.text ?? s.behindZeros;
  return typeof text === "string" ? s.bytes + 32 * text.split("\n").length : 0;
};
/** Longest list of paths taken from git: over a million files. */
const MAX_LIST_BYTES = 1 << 27;
const BATCH_BYTES = 1 << 26;
const SMALL_BYTES = 1 << 23;
const TOO_LARGE = "the change is too large to measure";

const within = (dir: string, path: string): boolean => path === dir || path.startsWith(dir.endsWith(sep) ? dir : dir + sep);

/** The nearest folder from here upwards that holds a repository. */
function enclosing(dir: string): string | null {
  for (let at = dir; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}

const programs = new Map<string, string>();
/** Where git is. Left to itself the system may look in the measured folder first (Windows) or in one the project put on the PATH; a program that lies in the project must never be started. */
function program(dir: string): string {
  const known = programs.get(dir);
  if (known !== undefined) return known;
  const around = enclosing(dir);
  const top = around === null || dirname(around) === around ? dir : around; // the root of the disk holds git too
  for (const entry of (process.env.PATH ?? "").replaceAll('"', "").split(delimiter)) {
    const folder = resolve(dir, entry);
    const file = join(folder, process.platform === "win32" ? "git.exe" : "git");
    if (!isAbsolute(entry) || lstatSync(file, { throwIfNoEntry: false }) === undefined) continue;
    try {
      if (within(top, realpathSync.native(dirname(file))) || within(top, realpathSync.native(file))) continue;
    } catch {
      continue; // a link to nothing
    }
    // Git for Windows puts a small starter on the PATH. Stopping that would leave the git it started running, so the real one is started.
    const starter = process.platform === "win32" && /[\\/](cmd|bin)$/i.test(folder);
    const real = (starter ? readdirSync(dirname(folder)) : []).filter((d) => /(64|32)$/.test(d)).map((d) => join(dirname(folder), d, "bin", "git.exe")).find((f) => !within(top, f) && existsSync(f));
    programs.set(dir, real ?? file);
    return real ?? file;
  }
  throw new Error("git was not found on the PATH outside the measured project");
}

/** The longest one call of git may take. A pipe or an endless file in place of one of git's own files would hold it for ever. */
export const GIT_TIME = { ms: 60_000 };
/** `status` is null when git was stopped before it could answer. */
class GitError extends Error {
  readonly status: number | null;
  constructor(status: number | null, message: string) {
    super(message);
    this.status = status;
  }
}
/** Git gave more than there was room for. */
class TooLarge extends GitError {
  constructor() {
    super(null, TOO_LARGE);
  }
}

type Settings = readonly (readonly [string, string])[];
/** Runs git without a shell. Settings go through the environment, where a name may hold any character. */
function git(dir: string, args: readonly string[], input = "", settings: Settings = [], maxBuffer = MAX_LIST_BYTES): Buffer {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.toUpperCase().startsWith("GIT_")));
  const all: Settings = [["core.fsmonitor", "false"], ["core.quotePath", "false"], ["core.trustctime", "true"], ["core.checkStat", "default"], ["core.attributesFile", ""], ...settings];
  all.forEach(([k, v], i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: k, [`GIT_CONFIG_VALUE_${i}`]: v }));
  // No protocol is allowed, so a partial clone cannot fetch: a missing object is an error, not a connection.
  Object.assign(env, { GIT_CONFIG_COUNT: String(all.length), GIT_ALLOW_PROTOCOL: "none", GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" });
  try {
    return execFileSync(program(dir), ["--no-pager", "--no-replace-objects", ...args], { cwd: dir, env, input, maxBuffer, timeout: GIT_TIME.ms, stdio: ["pipe", "pipe", "pipe"] });
  } catch (e) {
    const { code, status = null, stderr } = e as { code?: string; status?: number | null; stderr?: Buffer };
    if (stderr === undefined) throw e; // git was not found
    if (code === "ENOBUFS") throw new TooLarge();
    if (code === "ETIMEDOUT") throw new GitError(null, `git ${args[0]} did not finish within ${GIT_TIME.ms / 1000} seconds and was stopped (is there a pipe where git expects a file?)`);
    const why = String(stderr ?? "").trim().split("\n")[0];
    throw new GitError(status, `git ${args[0]} failed: ${why !== "" ? why : (code ?? "no message")}`);
  }
}

/** Git paths are bytes: kept as Latin-1 while they are keys, turned into UTF-8 to be shown. */
const records = (out: Buffer): string[] => out.toString("latin1").split("\0").slice(0, -1);
const shown = (raw: string): string => Buffer.from(raw, "latin1").toString("utf8");
const one = (out: Buffer): string => out.toString("utf8").replace(/\r?\n$/, "");

/** The tree a revision names, in words git takes. A few small trees that name each other can unfold into billions of paths. Comparing them would fill the memory; listing one stops at the ceiling. */
function treeOf(dir: string, rev: string): string {
  const tree = `${rev}^{tree}`;
  try {
    if (rev.startsWith("-")) throw new GitError(1, "it would be taken for an option");
    namesIn(dir, tree);
    return tree;
  } catch (e) {
    if ((e as GitError).status == null) throw e;
    // Before the first commit HEAD names nothing; everything is new.
    if (rev === "HEAD" && one(git(dir, ["rev-list", "-n", "1", "--all"])) === "") return emptyTree(dir);
    throw new Error(`no such revision: ${JSON.stringify(rev)}`);
  }
}
const emptyTree = (dir: string): string => one(git(dir, ["hash-object", "-t", "tree", "--stdin"]));
const namesIn = (dir: string, tree: string): string[] => records(git(dir, ["ls-tree", "-r", "-z", "--name-only", tree]));

/** A work tree, or a plain folder. `head` and `tree` are null before the first commit. */
export interface Place { readonly root: string; readonly git: { readonly common: string; readonly head: string | null; readonly tree: string | null } | null }

/** The top folder of the work tree around `dir`, and where it stands. A setting that points the work tree somewhere else is refused. */
export function placeOf(dir: string): Place {
  const at = realpathSync.native(dir);
  let out: string[];
  try {
    out = one(git(at, ["rev-parse", "--show-toplevel", "--git-common-dir", "--revs-only", "HEAD", "HEAD^{tree}"])).split(/\r?\n/);
  } catch (e) {
    // Only git's own word that there is none, or no sign of one. A git that was stopped or failed for another reason says nothing about the folder.
    if (enclosing(at) !== null && !/not a git repository \(or any/.test((e as Error).message)) throw e;
    return { root: at, git: null };
  }
  const root = realpathSync.native(out[0] as string);
  if (lstatSync(`${root}/.git`, { throwIfNoEntry: false }) === undefined || !within(root, at)) throw new Error("the work tree lies outside the repository folder");
  return { root, git: { common: resolve(at, out[1] as string), head: out[2] ?? null, tree: out[3] ?? null } };
}

/** Where a side's content is: a git object, the working file, or nowhere. A symbolic link holds no code and counts as nothing; it is only looked at to see where it leads. */
type Source = { readonly oid: string; readonly link?: true } | "file" | "link" | null;
interface Entry { old: Source; now: Source }
const FILE_MODE = /^100/;
const SYMLINK = "120000";
const LINK = "160000";

/** Reads `git diff-tree` or `git diff-index` output in raw form. */
function rawEntries(out: Buffer, notes: string[]): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  const r = records(out);
  for (let i = 0; i + 1 < r.length; i += 2) {
    const [oldMode, newMode, oldOid, newOid] = (r[i] as string).slice(1).split(" ") as [string, string, string, string];
    const path = r[i + 1] as string;
    if (oldMode === LINK || newMode === LINK) notes.push(`submodule:${shown(path)}`);
    const side = (mode: string, oid: string): Source => (!FILE_MODE.test(mode) ? null : /^0+$/.test(oid) ? "file" : { oid });
    const before = entries.get(path)?.old ?? null; // an unmerged path is listed twice
    const now = newMode !== SYMLINK ? side(newMode, newOid) : /^0+$/.test(newOid) ? "link" : ({ oid: newOid, link: true } as const);
    entries.set(path, { old: side(oldMode, oldOid) ?? before, now });
  }
  return entries;
}

/** The working tree against a tree: what git sees as changed, untracked files, and files git was told not to look at. `ignore` is the setting that names a list of ignored files. */
function workEntries(root: string, base: string, notes: string[]): { entries: Map<string, Entry>; ignore: string } {
  // Comparing may run a clean filter named in .gitattributes. Every filter known to git is switched off.
  let set: string[] = [];
  try {
    set = git(root, ["config", "-z", "--get-regexp", "^(filter\\..*|core\\.excludesfile)$"]).toString("utf8").split("\0").slice(0, -1);
  } catch (e) {
    if ((e as GitError).status !== 1) throw e; // 1: none is set
  }
  const names = set.map((n) => n.split("\n", 1)[0] as string).filter((n) => n.startsWith("filter."));
  const drivers = new Set(names.map((n) => n.slice(0, n.lastIndexOf("."))));
  const off = [...drivers].flatMap((d) => [[`${d}.clean`, ""], [`${d}.process`, ""], [`${d}.required`, "false"]] as const);
  const entries = rawEntries(git(root, ["diff-index", "-z", "--raw", "--no-abbrev", "--no-renames", "--ignore-submodules=dirty", base], "", off), notes);
  for (const r of records(git(root, ["ls-files", "-z", "-s", "-v", "--cached", "--others", "--exclude-standard"], "", off))) {
    const tag = r[0] as string;
    if (tag === "?") {
      const path = r.slice(2);
      if (path.endsWith("/")) notes.push(`nested-repository:${shown(path)}`);
      else entries.set(path, { old: entries.get(path)?.old ?? null, now: "file" });
    } else if (tag === "S" || tag !== tag.toUpperCase()) {
      // Marked "skip-worktree" or "assume-unchanged": git does not look, so this does. A file that is not there was left out on purpose.
      const [mode, oid] = r.slice(2).split(" ") as [string, string];
      const path = r.slice(r.indexOf("\t") + 1);
      if (FILE_MODE.test(mode) && lstatSync(bytesPath(root, path), { throwIfNoEntry: false }) !== undefined) entries.set(path, { old: entries.has(path) ? (entries.get(path) as Entry).old : { oid }, now: "file" });
    }
  }
  // Taken out of the index is not gone: a file that is still there is still looked at, also when it is ignored from then on.
  for (const e of entries.values()) if (e.old !== null && e.now === null) e.now = "file";
  return { entries, ignore: set.filter((n) => n.startsWith("core.")).join("\n") };
}

const bytesPath = (root: string, raw: string): Buffer => Buffer.concat([Buffer.from(`${root}/`), Buffer.from(raw, "latin1")]);
const side = (bytes: Buffer): Side => (isBinary(bytes) ? { text: null, bytes: bytes.length, behindZeros: textBehindZeros(bytes) } : { text: bytes.toString("utf8"), bytes: bytes.length });

/** Reads the objects a change names. Most changes are small and take one start of git. For the others sizes come first, so that no huge object is read. */
function readObjects(dir: string, oids: readonly string[], spend: (amount: number) => void): Map<string, Side> {
  const got = new Map<string, Side>();
  const uses = new Map<string, number>();
  for (const o of oids) uses.set(o, (uses.get(o) ?? 0) + 1);
  const all = [...uses.keys()];
  if (all.length === 0) return got;
  const missing = (oid: string): Error => new Error(`object ${oid} is not here (a partial or shallow clone?)`);
  const read = (batch: readonly string[], room: number): void => {
    const out = git(dir, ["cat-file", "--batch"], `${batch.join("\n")}\n`, [], room);
    let at = 0;
    for (const oid of batch) {
      const head = out.indexOf(10, at);
      const [, type, size] = out.toString("latin1", at, head).split(" ");
      if (type !== "blob") throw missing(oid);
      const s = side(out.subarray(head + 1, head + 1 + Number(size)));
      spend(cost(s) * (uses.get(oid) as number));
      got.set(oid, s);
      at = head + Number(size) + 2;
    }
  };
  try {
    read(all, SMALL_BYTES);
    return got;
  } catch (e) {
    if (!(e instanceof TooLarge)) throw e;
  }
  const batches: string[][] = [];
  let room = 0;
  const sizes = one(git(dir, ["cat-file", "--batch-check"], `${all.join("\n")}\n`)).split(/\r?\n/);
  all.forEach((oid, i) => {
    const [, type, size] = (sizes[i] ?? "").split(" ");
    const bytes = Number(size);
    if (type !== "blob") throw missing(oid);
    if (bytes > MAX_TEXT_BYTES) return void got.set(oid, { text: null, bytes });
    if (batches.length === 0 || bytes > room) {
      batches.push([]);
      room = BATCH_BYTES;
    }
    room -= bytes;
    (batches[batches.length - 1] as string[]).push(oid);
  });
  for (const batch of batches) read(batch, 2 * BATCH_BYTES + batch.length * 100);
  return got;
}

/** Notes a link that leads out of the folder. */
function follow(raw: string, to: string, notes: string[]): void {
  const target = posix.normalize(posix.join(posix.dirname(raw), sep === "/" ? to : to.replaceAll("\\", "/")));
  if (win32.isAbsolute(to) || /^\.\.(\/|$)/.test(target)) notes.push(`link-outside:${shown(raw)}`);
}

/** Reads files under `dir`: their bytes, their size alone when they are too large, or null when there is no such file. */
function opener(dir: string, notes: string[]): (raw: string) => Buffer | number | null {
  const inside = new Map<string, boolean>();
  return (raw) => {
    const path = bytesPath(dir, raw);
    try {
      const st = lstatSync(path);
      if (st.isSymbolicLink()) follow(raw, readlinkSync(path, "latin1"), notes);
      if (!st.isFile()) return null;
      const folder = raw.slice(0, raw.lastIndexOf("/") + 1);
      // A folder swapped for a symbolic link must not lead out of the repository.
      if (!inside.has(folder)) inside.set(folder, within(dir, realpathSync.native(bytesPath(dir, folder))));
      if (inside.get(folder) !== true) {
        notes.push(`link-outside:${shown(folder)}`);
        return null;
      }
      return st.size > MAX_TEXT_BYTES ? st.size : readFileSync(path);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === undefined) throw e;
      if (code !== "ENOENT" && code !== "ENOTDIR") notes.push(`unreadable:${shown(raw)}`);
      return null;
    }
  };
}

/** Reads both sides of every entry. `kept` holds old sides that are not in git. Sorted by path. */
function load(dir: string, entries: ReadonlyMap<string, Entry>, notes: string[], kept: ReadonlyMap<string, Side | null> = new Map()): Changes {
  let left = MAX_TOTAL;
  const spend = (amount: number): void => {
    left -= amount;
    if (left < 0) throw new Error(TOO_LARGE);
  };
  for (const s of kept.values()) if (s !== null) spend(cost(s));
  const oids = [...entries].flatMap(([raw, e]) => (kept.has(raw) ? [e.now] : [e.old, e.now])).flatMap((s) => (s !== null && typeof s === "object" ? [s.oid] : []));
  const objects = readObjects(dir, oids, spend);
  const open = opener(dir, notes);
  const get = (raw: string, s: Source): Side | null => {
    if (s === null) return null;
    if (typeof s === "object") {
      const found = objects.get(s.oid) as Side;
      if (s.link !== true) return found;
      follow(raw, found.text ?? "", notes);
      return null;
    }
    const b = open(raw);
    if (b === null || s === "link") return null;
    if (typeof b === "number") return { text: null, bytes: b };
    const read = side(b);
    spend(cost(read));
    return read;
  };
  const changes = [...entries].map(([raw, e]) => ({ path: shown(raw), old: kept.has(raw) ? (kept.get(raw) as Side | null) : get(raw, e.old), now: get(raw, e.now) }));
  // A binary file with the same size on both sides is kept: it was listed because it differs.
  const differs = (c: Change): boolean => (c.old ?? c.now) !== null && !(c.old !== null && c.now !== null && c.old.text !== null && c.old.text === c.now.text);
  return { changes: changes.filter(differs).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)), notes: notes.sort() };
}

/** What changed between `base` and `head`, or the working tree when `head` is absent. */
export function readChanges(repo: string, base: string, head?: string): Changes {
  const notes: string[] = [];
  if (head !== undefined) {
    const dir = realpathSync.native(repo);
    return load(dir, rawEntries(git(dir, ["diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", "--ignore-submodules=dirty", treeOf(dir, base), treeOf(dir, head)]), notes), notes);
  }
  const { root, git: repository } = placeOf(repo);
  if (repository === null) throw new Error("this is not a git repository");
  return load(root, workEntries(root, treeOf(root, base), notes).entries, notes);
}

/** A file that was not as in the commit, or not in git, when the task began. `sha256` names its copy; without one it was not copied. `bytes` is null when no such file was there. */
export interface Kept { readonly path: string; readonly raw?: string; readonly sha256: string | null; readonly bytes: number | null }
/** The files as they were when a task began. `refs` names the stored list of commits that existed then, `ignore` is a hash of the rules by which git ignores files. */
export interface Baseline {
  readonly kind: "git" | "files";
  readonly head: string | null;
  readonly tree: string | null;
  readonly refs: string | null;
  readonly ignore: string | null;
  readonly code_files: number;
  readonly notes: readonly string[];
  readonly dirty: readonly Kept[];
}
/** Keeps copies by the hash of their content. `get` throws `Lost` when a copy is gone or not what it was. */
export interface Store { put(bytes: Buffer): string; get(sha256: string): Buffer }
/** The files at the start can no longer be read; `note` says why. */
export class Lost extends Error {
  readonly note: string;
  constructor(note: string, message: string) {
    super(message);
    this.note = note;
  }
}

const MAX_COPIES = { files: 2000, bytes: 50_000_000 };
const SECRET = /(^|\/)(\.env[^\/]*|[^\/]*\.(pem|key|p12|pfx)|id_(rsa|ed25519)[^\/]*)$/;
/** Outside git these folders are not looked at. */
const PASSED_OVER = new Set([".git", "node_modules", ".venv", "venv", "__pycache__", "dist", "build", "target", ".next", ".cache"]);

/** `own` is the folder this feature keeps its records in. Should it lie inside the tree, it is not part of the task. */
const ownPart = (root: string, own: string): ((raw: string) => boolean) => {
  const rel = Buffer.from(relative(root, own).split(sep).join("/")).toString("latin1");
  return (raw) => rel !== "" && raw.startsWith(`${rel}/`);
};

/** Every regular file under a plain folder. */
function walk(root: string, most: number, notes: string[]): string[] {
  const files: string[] = [];
  const todo = [""];
  for (let dir = todo.pop(); dir !== undefined; dir = todo.pop()) {
    let list;
    try {
      list = readdirSync(bytesPath(root, dir), { withFileTypes: true, encoding: "buffer" });
    } catch {
      notes.push(`unreadable:${shown(dir)}`);
      continue;
    }
    for (const e of list) {
      const name = e.name.toString("latin1");
      if (e.isDirectory() && !PASSED_OVER.has(name)) todo.push(`${dir}${name}/`);
      else if (e.isFile() || e.isSymbolicLink()) files.push(dir + name);
    }
    if (files.length > most) throw new Error(`more than ${most} files`);
  }
  return files;
}

function ignoreRules(common: string, setting: string): string {
  let list = "";
  try {
    list = readFileSync(resolve(common, "info/exclude"), "utf8");
  } catch {
    // there is none
  }
  return createHash("sha256").update(JSON.stringify([setting, list])).digest("hex");
}

/** Records the files as they are now. Nothing is written into the repository. */
export function takeBaseline({ root, git: repository }: Place, store: Store, own: string, isCode: (path: string) => boolean): Baseline {
  const notes: string[] = [];
  const mine = ownPart(root, own);
  const there = new Set<string>();
  let listed: string[];
  let facts: Pick<Baseline, "head" | "tree" | "refs" | "ignore"> = { head: null, tree: null, refs: null, ignore: null };
  if (repository === null) listed = walk(root, MAX_COPIES.files, notes);
  else {
    const tree = repository.tree ?? emptyTree(root);
    for (const n of repository.tree === null ? [] : namesIn(root, tree)) there.add(n);
    const { entries, ignore } = workEntries(root, tree, notes);
    listed = [...entries.keys()];
    const refs = one(git(root, ["for-each-ref", "--format=%(objectname)"])).split(/\r?\n/);
    facts = { head: repository.head, tree, refs: store.put(Buffer.from([...new Set([repository.head ?? "", ...refs])].filter((r) => r !== "").join("\n"))), ignore: ignoreRules(repository.common, ignore) };
  }
  const open = opener(root, notes);
  let bytes = 0;
  let files = 0;
  const dirty = listed.filter((raw) => !mine(raw)).map((raw): Kept => {
    const path = shown(raw);
    const named = { path, ...(path === raw ? {} : { raw }) };
    const b = SECRET.test(path) ? (lstatSync(bytesPath(root, raw), { throwIfNoEntry: false })?.size ?? null) : open(raw);
    if (b === null && !notes.includes(`unreadable:${path}`)) {
      there.delete(raw);
      return { ...named, sha256: null, bytes: null };
    }
    there.add(raw);
    if (b === null || typeof b === "number") {
      notes.push(`skipped:${path}`);
      return { ...named, sha256: null, bytes: b ?? 0 };
    }
    bytes += b.length;
    if (++files > MAX_COPIES.files || bytes > MAX_COPIES.bytes) throw new Error(`more than ${MAX_COPIES.files} files or ${MAX_COPIES.bytes / 1e6} MB are not committed`);
    return { ...named, sha256: store.put(b), bytes: b.length };
  });
  return { kind: repository === null ? "files" : "git", ...facts, code_files: [...there].filter((raw) => isCode(shown(raw))).length, notes, dirty };
}

/** Revisions one per line, newest first, that `from` reaches and `known` does not. */
const newCommits = (root: string, from: string, known: string): string[] =>
  one(git(root, ["rev-list", "--ignore-missing", "--topo-order", "--first-parent", "--parents", "--stdin"], `${from}\n--not\n${known}\n`)).split(/\r?\n/).filter((l) => l !== "");

/** After a move to other work that existed when the task began, that work is what the files are compared with. The agent's own commits move nothing. */
function movedTo(root: string, head: string, base: Baseline, refs: string): string | null {
  const own = newCommits(root, head, refs);
  const from = own.length === 0 ? head : (own[own.length - 1] as string).split(" ")[1];
  // On what the task began with, or on something older (a commit undone or rewritten): the start stands.
  return from === undefined || (base.head !== null && newCommits(root, from, base.head).length === 0) ? null : from;
}

/** What differs now from the files at the start. */
export function changesSince({ root, git: repository }: Place, base: Baseline, store: Store, own: string): Changes {
  const notes: string[] = [];
  const mine = ownPart(root, own);
  let entries: Map<string, Entry>;
  let moved = false;
  if (base.kind === "files") entries = new Map(walk(root, 200_000, notes).map((raw) => [raw, { old: null, now: "file" }]));
  else {
    if (repository === null || base.tree === null || base.refs === null) throw new Error("git no longer works in this folder");
    let tree = base.tree;
    const refs = store.get(base.refs).toString("utf8");
    const to = repository.head === null || repository.head === base.head ? null : movedTo(root, repository.head, base, refs);
    if (to !== null) {
      moved = true;
      notes.push("head-moved");
      tree = treeOf(root, to);
    }
    let ignore: string;
    try {
      ({ entries, ignore } = workEntries(root, tree, notes));
    } catch (e) {
      if (one(git(root, ["cat-file", "--batch-check"], `${tree}\n`)).endsWith("missing")) throw new Lost("baseline-lost", "the commit this task started from is gone");
      throw e;
    }
    if (ignoreRules(repository.common, ignore) !== base.ignore) notes.push("ignore-rules-changed");
    // Work that was put aside or committed elsewhere is not in the files.
    const known = new Set(refs.split("\n"));
    const elsewhere = one(git(root, ["for-each-ref", ...(repository.head === null ? [] : ["--no-merged", "HEAD"]), "--format=%(objectname) %(refname)", "refs/heads", "refs/tags", "refs/stash"])).split(/\r?\n/);
    for (const l of elsewhere) if (l !== "" && !known.has(l.split(" ")[0] as string)) notes.push(`elsewhere:${l.slice(l.indexOf(" ") + 1).replace(/^refs\/(heads\/)?/, "")}`);
  }
  const kept = new Map<string, Side | null>();
  for (const k of base.dirty) {
    const raw = k.raw ?? k.path;
    if (k.bytes !== null && k.sha256 === null) entries.delete(raw);
    else if (!moved || entries.has(raw)) {
      entries.set(raw, { old: null, now: "file" });
      kept.set(raw, k.sha256 === null ? null : side(store.get(k.sha256)));
    }
  }
  for (const raw of entries.keys()) if (mine(raw)) entries.delete(raw);
  const seen = load(root, entries, notes, kept);
  if (seen.changes.some((c) => /(^|\/)\.gitignore$/.test(c.path))) seen.notes.push("ignore-rules-changed");
  return { changes: seen.changes, notes: [...new Set(seen.notes)].filter((n) => !base.notes.includes(n)) };
}
