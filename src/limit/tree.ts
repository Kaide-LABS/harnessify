// The two sides of a change, read from git (SPEC.md 5.6, the part `measure` needs). The repository is untrusted: no filter, hook, monitor, alias, diff driver or
// remote helper it configures may run, nothing outside its root is read, nothing is written to it, and what is read has a fixed ceiling.

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, posix, resolve, sep, win32 } from "node:path";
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

const within = (dir: string, path: string): boolean => path === dir || path.startsWith(dir.endsWith(sep) ? dir : dir + sep);

const programs = new Map<string, string>();
/** Where git is. Left to itself the system may look in the measured folder first (Windows) or in one the project put on the PATH; a program that lies in the project must never be started. */
function program(dir: string): string {
  const known = programs.get(dir);
  if (known !== undefined) return known;
  let top = dir;
  while (!existsSync(join(top, ".git")) && dirname(top) !== top) top = dirname(top);
  if (dirname(top) === top) top = dir; // no repository: the folder itself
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

type Settings = readonly (readonly [string, string])[];
/** Runs git without a shell. Settings go through the environment, where a name may hold any character. */
function git(dir: string, args: readonly string[], input = "", settings: Settings = [], maxBuffer = MAX_LIST_BYTES): Buffer {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.toUpperCase().startsWith("GIT_")));
  const all: Settings = [["core.fsmonitor", "false"], ["core.quotePath", "false"], ["core.attributesFile", ""], ...settings];
  all.forEach(([k, v], i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: k, [`GIT_CONFIG_VALUE_${i}`]: v }));
  // No protocol is allowed, so a partial clone cannot fetch: a missing object is an error, not a connection.
  Object.assign(env, { GIT_CONFIG_COUNT: String(all.length), GIT_ALLOW_PROTOCOL: "none", GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" });
  try {
    return execFileSync(program(dir), ["--no-pager", "--no-replace-objects", ...args], { cwd: dir, env, input, maxBuffer, timeout: GIT_TIME.ms, stdio: ["pipe", "pipe", "pipe"] });
  } catch (e) {
    const { code, status = null, stderr } = e as { code?: string; status?: number | null; stderr?: Buffer };
    if (stderr === undefined) throw e; // git was not found
    if (code === "ENOBUFS") throw new GitError(null, "the change is too large to measure");
    if (code === "ETIMEDOUT") throw new GitError(null, `git ${args[0]} did not finish within ${GIT_TIME.ms / 1000} seconds and was stopped (is there a pipe where git expects a file?)`);
    const why = String(stderr ?? "").trim().split("\n")[0];
    throw new GitError(status, `git ${args[0]} failed: ${why !== "" ? why : (code ?? "no message")}`);
  }
}

/** Git paths are bytes: kept as Latin-1 while they are keys, turned into UTF-8 to be shown. */
const records = (out: Buffer): string[] => out.toString("latin1").split("\0").slice(0, -1);
const shown = (raw: string): string => Buffer.from(raw, "latin1").toString("utf8");
const one = (out: Buffer): string => out.toString("utf8").replace(/\r?\n$/, "");

function treeOf(dir: string, rev: string): string {
  let tree: string;
  try {
    tree = one(git(dir, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${rev}^{tree}`]));
  } catch (e) {
    if ((e as GitError).status == null) throw e;
    // Before the first commit HEAD names nothing; everything is new.
    if (rev === "HEAD" && one(git(dir, ["rev-list", "-n", "1", "--all"])) === "") return one(git(dir, ["hash-object", "-t", "tree", "--stdin"]));
    throw new Error(`no such revision: ${JSON.stringify(rev)}`);
  }
  // A few small trees that name each other can unfold into billions of paths. Comparing them would fill the memory; listing one stops at the ceiling.
  git(dir, ["ls-tree", "-r", "-z", "--name-only", tree]);
  return tree;
}

/** The top folder of the work tree around `dir`. A setting that points the work tree somewhere else is refused. */
function rootOf(dir: string): string {
  const root = realpathSync.native(one(git(dir, ["rev-parse", "--show-toplevel"])));
  const at = realpathSync.native(dir);
  if (lstatSync(`${root}/.git`, { throwIfNoEntry: false }) === undefined || !within(root, at)) throw new Error("the work tree lies outside the repository folder");
  return root;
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

/** The working tree against a tree: what git sees as changed, untracked files, and files git was told not to look at. */
function workEntries(root: string, base: string, notes: string[]): Map<string, Entry> {
  // Comparing may run a clean filter named in .gitattributes. Every filter known to git is switched off.
  let names: string[] = [];
  try {
    names = git(root, ["config", "-z", "--name-only", "--get-regexp", "^filter\\."]).toString("utf8").split("\0").slice(0, -1);
  } catch (e) {
    if ((e as GitError).status !== 1) throw e; // 1: none is set
  }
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
  return entries;
}

const bytesPath = (root: string, raw: string): Buffer => Buffer.concat([Buffer.from(`${root}/`), Buffer.from(raw, "latin1")]);
const side = (bytes: Buffer): Side => (isBinary(bytes) ? { text: null, bytes: bytes.length, behindZeros: textBehindZeros(bytes) } : { text: bytes.toString("utf8"), bytes: bytes.length });

/** Reads the objects a change names. Sizes come first, so a huge object is never unpacked. */
function readObjects(dir: string, oids: readonly string[], spend: (amount: number) => void): Map<string, Side> {
  const got = new Map<string, Side>();
  const uses = new Map<string, number>();
  for (const o of oids) uses.set(o, (uses.get(o) ?? 0) + 1);
  const batches: string[][] = [];
  let room = 0;
  const all = [...uses.keys()];
  if (all.length === 0) return got;
  const sizes = one(git(dir, ["cat-file", "--batch-check"], `${all.join("\n")}\n`)).split(/\r?\n/);
  all.forEach((oid, i) => {
    const [, type, size] = (sizes[i] ?? "").split(" ");
    const bytes = Number(size);
    if (type !== "blob") throw new Error(`object ${oid} is not here (a partial or shallow clone?)`);
    if (bytes > MAX_TEXT_BYTES) return void got.set(oid, { text: null, bytes });
    if (batches.length === 0 || bytes > room) {
      batches.push([]);
      room = BATCH_BYTES;
    }
    room -= bytes;
    (batches[batches.length - 1] as string[]).push(oid);
  });
  for (const batch of batches) {
    const out = git(dir, ["cat-file", "--batch"], `${batch.join("\n")}\n`, [], 2 * BATCH_BYTES + batch.length * 100);
    let at = 0;
    for (const oid of batch) {
      const head = out.indexOf(10, at);
      const size = Number(out.toString("latin1", at, head).split(" ")[2]);
      const s = side(out.subarray(head + 1, head + 1 + size));
      spend(cost(s) * (uses.get(oid) as number));
      got.set(oid, s);
      at = head + size + 2;
    }
  }
  return got;
}

/** What changed between `base` and `head`, or the working tree when `head` is absent. Sorted by path. */
export function readChanges(repo: string, base: string, head?: string): Changes {
  const notes: string[] = [];
  let dir = realpathSync.native(repo);
  let entries: Map<string, Entry>;
  if (head === undefined) {
    dir = rootOf(dir);
    entries = workEntries(dir, treeOf(dir, base), notes);
  } else entries = rawEntries(git(dir, ["diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", "--ignore-submodules=dirty", treeOf(dir, base), treeOf(dir, head)]), notes);

  let left = MAX_TOTAL;
  const spend = (amount: number): void => {
    left -= amount;
    if (left < 0) throw new Error("the change is too large to measure");
  };
  const oids = [...entries.values()].flatMap((e) => [e.old, e.now]).flatMap((s) => (s !== null && typeof s === "object" ? [s.oid] : []));
  const objects = readObjects(dir, oids, spend);
  const follow = (raw: string, to: string): void => {
    const target = posix.normalize(posix.join(posix.dirname(raw), sep === "/" ? to : to.replaceAll("\\", "/")));
    if (win32.isAbsolute(to) || /^\.\.(\/|$)/.test(target)) notes.push(`link-outside:${shown(raw)}`);
  };
  const inside = new Map<string, boolean>();
  const read = (raw: string): Side | null => {
    const path = bytesPath(dir, raw);
    try {
      const st = lstatSync(path);
      if (st.isSymbolicLink()) follow(raw, readlinkSync(path, "latin1"));
      if (!st.isFile()) return null;
      const folder = raw.slice(0, raw.lastIndexOf("/") + 1);
      // A folder swapped for a symbolic link must not lead out of the repository.
      if (!inside.has(folder)) inside.set(folder, within(dir, realpathSync.native(bytesPath(dir, folder))));
      if (inside.get(folder) !== true) {
        notes.push(`link-outside:${shown(folder)}`);
        return null;
      }
      if (st.size > MAX_TEXT_BYTES) return { text: null, bytes: st.size };
      const s = side(readFileSync(path));
      spend(cost(s));
      return s;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === undefined) throw e;
      if (code !== "ENOENT") notes.push(`unreadable:${shown(raw)}`);
      return null;
    }
  };
  const load = (raw: string, s: Source): Side | null => {
    if (s === null) return null;
    if (typeof s === "string") return s === "file" ? read(raw) : (read(raw), null);
    const found = objects.get(s.oid) as Side;
    if (s.link !== true) return found;
    follow(raw, found.text ?? "");
    return null;
  };
  const changes = [...entries].map(([raw, e]) => ({ path: shown(raw), old: load(raw, e.old), now: load(raw, e.now) }));
  // A binary file with the same size on both sides is kept: it was listed because it differs.
  const differs = (c: Change): boolean => (c.old ?? c.now) !== null && !(c.old !== null && c.now !== null && c.old.text !== null && c.old.text === c.now.text);
  return { changes: changes.filter(differs).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)), notes: notes.sort() };
}
