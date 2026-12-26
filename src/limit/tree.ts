// The two sides of a change, read from git, and the files as they were when a task began (SPEC.md 5.6). The repository is untrusted: no filter, hook, monitor,
// alias, diff driver or remote helper it configures may run, nothing outside its root is read, nothing is written to it, and what is read has a fixed ceiling.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, resolve, sep, win32 } from "node:path";
import { GIT_TIME, program, within } from "../git.ts";
import { MAX_TEXT_BYTES, isBinary, textBehindZeros, vendoredIn } from "./classify.ts";

/** One side of a changed file. `text` is null for a binary file, and `behindZeros` then holds what it says if it is text but for its zero bytes. */
export interface Side {
  readonly text: string | null;
  readonly bytes: number;
  readonly behindZeros?: string | null;
  /** Of an old side put together from several: the whole file at the start and in each commit merged since. */
  readonly versions?: readonly (Side | null)[];
}
export interface Change {
  readonly path: string;
  readonly old: Side | null;
  readonly now: Side | null;
  /** Neither there at the start nor now: `old` is what merged commits did to it. If it was renamed that is in another file; if not, nobody removed it. */
  readonly elsewhere?: true;
}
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

/** The nearest folder from here upwards that holds a repository. */
export function enclosing(dir: string): string | null {
  for (let at = dir; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}

/** The main folder of the repository, if this is the top folder of a separate worktree of it. */
export function mainOf(root: string): string | null {
  const file = join(root, ".git");
  if (lstatSync(file, { throwIfNoEntry: false })?.isFile() !== true) return null;
  const at = /^gitdir: (.+)[\\/]\.git[\\/]worktrees[\\/][^\\/]+\s*$/.exec(readFileSync(file, "utf8"))?.[1];
  return at !== undefined && existsSync(resolve(root, at)) ? realpathSync.native(resolve(root, at)) : null;
}

/** Set by a hook: everything it does ends by then, all calls of git together. `ms` is what it was given. */
export const DEADLINE = { at: Infinity, ms: 0 };
/** An error with its reason as the cause: the exit code of git, `stopped`, or `full` when git gave more than there was room for; `baseline-…` when the files at the start can no longer be read. */
export const failed = (why: number | "stopped" | "full" | "baseline-lost" | "baseline-damaged", message: string): Error => new Error(message, { cause: why });
export const causeOf = (e: unknown): unknown => (e as Error).cause;

type Settings = readonly (readonly [string, string])[];
/** Runs git without a shell. Settings go through the environment, where a name may hold any character. */
function git(dir: string, args: readonly string[], input = "", settings: Settings = [], maxBuffer = MAX_LIST_BYTES): Buffer {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.toUpperCase().startsWith("GIT_")));
  const all: Settings = [["core.fsmonitor", "false"], ["core.quotePath", "false"], ["core.trustctime", "true"], ["core.checkStat", "default"], ["core.attributesFile", ""], ...settings];
  all.forEach(([k, v], i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: k, [`GIT_CONFIG_VALUE_${i}`]: v }));
  // No protocol is allowed, so a partial clone cannot fetch: a missing object is an error, not a connection.
  Object.assign(env, { GIT_CONFIG_COUNT: String(all.length), GIT_ALLOW_PROTOCOL: "none", GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" });
  const left = DEADLINE.at - Date.now();
  const late = (): Error => failed("stopped", `git ${args[0]} did not finish within ${left < GIT_TIME.ms ? `the ${DEADLINE.ms / 1000} seconds that all calls of git have together` : `${GIT_TIME.ms / 1000} seconds`} and was stopped (is there a pipe where git expects a file?)`);
  if (left <= 0) throw late();
  try {
    return execFileSync(program(dir), ["--no-pager", "--no-replace-objects", ...args], { cwd: dir, env, input, maxBuffer, timeout: Math.min(GIT_TIME.ms, left), stdio: ["pipe", "pipe", "pipe"] });
  } catch (e) {
    const { code, status, stderr } = e as { code?: string; status?: number | null; stderr?: Buffer };
    if (stderr === undefined) throw e; // git was not found
    if (code === "ENOBUFS") throw failed("full", TOO_LARGE);
    if (code === "ETIMEDOUT") throw late();
    throw failed(status ?? "stopped", `git ${args[0]} failed: ${stderr.toString().trim().split("\n")[0] || (code ?? "no message")}`);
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
    if (rev.startsWith("-")) throw failed(1, "it would be taken for an option");
    namesIn(dir, tree);
    return tree;
  } catch (e) {
    if (typeof causeOf(e) !== "number") throw e;
    // Before the first commit HEAD names nothing; everything is new.
    if (rev === "HEAD" && one(git(dir, ["rev-list", "-n", "1", "--all"])) === "") return emptyTree(dir);
    throw new Error(`no such revision: ${JSON.stringify(rev)}`);
  }
}
const emptyTree = (dir: string): string => one(git(dir, ["hash-object", "-t", "tree", "--stdin"]));
const namesIn = (dir: string, tree: string): string[] => records(git(dir, ["ls-tree", "-r", "-z", "--name-only", tree]));

/** A work tree, or a plain folder. Before the first commit `head` is null and `tree` the empty one. */
export interface Place { readonly root: string; readonly git: { readonly common: string; readonly head: string | null; readonly tree: string; readonly merging: string | null } | null }

/** The top folder of the work tree around `dir`, and where it stands. A setting that points the work tree somewhere else is refused. */
export function placeOf(dir: string): Place {
  const at = realpathSync.native(dir);
  let out: string[];
  try {
    out = one(git(at, ["rev-parse", "--show-toplevel", "--git-common-dir", "--revs-only", "HEAD", "HEAD^{tree}", "MERGE_HEAD"])).split(/\r?\n/);
  } catch (e) {
    // Only git's own word that there is none, or no sign of one. A git that was stopped or failed for another reason says nothing about the folder.
    if (enclosing(at) !== null && !/not a git repository \(or any/.test((e as Error).message)) throw e;
    return { root: at, git: null };
  }
  const root = realpathSync.native(out[0] as string);
  if (lstatSync(`${root}/.git`, { throwIfNoEntry: false }) === undefined || !within(root, at)) throw new Error("the work tree lies outside the repository folder");
  return { root, git: { common: resolve(at, out[1] as string), head: out[2] ?? null, tree: out[3] ?? emptyTree(at), merging: out[4] ?? null } };
}

/** Where a side's content is: in a git object, in the working file when there is no `oid`, or here already. A symbolic link holds no code and counts as nothing; it is only looked at to see where it leads. */
type Source = { readonly oid: string | null; readonly link: boolean } | Side | null;
interface Entry { old: Source; now: Source }
const FILE: Source = { oid: null, link: false };
const FILE_MODE = /^100/;
const SYMLINK = "120000";
const LINK = "160000";

function rawEntries(out: Buffer, notes: string[]): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  const r = records(out);
  for (let i = 0; i + 1 < r.length; i += 2) {
    const [oldMode, newMode, oldOid, newOid] = (r[i] as string).slice(1).split(" ") as [string, string, string, string];
    const path = r[i + 1] as string;
    if (oldMode === LINK || newMode === LINK) notes.push(`submodule:${shown(path)}`);
    const now = FILE_MODE.test(newMode) || newMode === SYMLINK ? { oid: /^0+$/.test(newOid) ? null : newOid, link: newMode === SYMLINK } : null;
    const before = entries.get(path)?.old ?? null; // an unmerged path is listed twice
    entries.set(path, { old: FILE_MODE.test(oldMode) ? { oid: oldOid, link: false } : before, now });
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
    if (causeOf(e) !== 1) throw e; // 1: none is set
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
      else entries.set(path, { old: entries.get(path)?.old ?? null, now: FILE });
    } else if (tag === "S" || tag !== tag.toUpperCase()) {
      // Marked "skip-worktree" or "assume-unchanged": git does not look, so this does. A file that is not there was left out on purpose.
      const [mode, oid] = r.slice(2).split(" ") as [string, string];
      const path = r.slice(r.indexOf("\t") + 1);
      if (FILE_MODE.test(mode) && lstatSync(bytesPath(root, path), { throwIfNoEntry: false }) !== undefined) entries.set(path, { old: entries.has(path) ? (entries.get(path) as Entry).old : { oid, link: false }, now: FILE });
    }
  }
  // Taken out of the index is not gone: a file that is still there is still looked at, also when it is ignored from then on.
  for (const e of entries.values()) if (e.old !== null) e.now ??= FILE;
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
  const sizeIn = (oid: string, header: string): number => {
    const [, type, size] = header.split(" ");
    if (type !== "blob") throw new Error(`object ${oid} is not here (a partial or shallow clone?)`);
    return Number(size);
  };
  const read = (batch: readonly string[], room: number): void => {
    const out = git(dir, ["cat-file", "--batch"], `${batch.join("\n")}\n`, [], room);
    let at = 0;
    for (const oid of batch) {
      const from = out.indexOf(10, at) + 1;
      const to = from + sizeIn(oid, out.toString("latin1", at, from - 1));
      const s = side(out.subarray(from, to));
      spend(cost(s) * (uses.get(oid) as number));
      got.set(oid, s);
      at = to + 1;
    }
  };
  try {
    if (all.length > 0) read(all, SMALL_BYTES);
    return got;
  } catch (e) {
    if (causeOf(e) !== "full") throw e;
  }
  const sizes = one(git(dir, ["cat-file", "--batch-check"], `${all.join("\n")}\n`)).split(/\r?\n/);
  let batch: string[] = [];
  let bytes = 0;
  const flush = (): void => {
    if (batch.length > 0) read(batch, BATCH_BYTES + batch.length * 100);
    batch = [];
    bytes = 0;
  };
  all.forEach((oid, i) => {
    const size = sizeIn(oid, sizes[i] ?? "");
    if (size > MAX_TEXT_BYTES) return void got.set(oid, { text: null, bytes: size });
    if (bytes + size > BATCH_BYTES) flush();
    batch.push(oid);
    bytes += size;
  });
  flush();
  return got;
}

const LARGE = { files: 500, bytes: 20_000_000 };
/** Takes large folders of other people's code out of the list and names them: they are never limited, and reading them would take the room the count needs. `known` were left out at the start. */
function leaveOut(root: string, entries: Map<string, Entry>, notes: string[], known: readonly string[] = []): void {
  const folders = new Map<string, { files: number; bytes: number }>();
  const folderOf = (raw: string): string => vendoredIn(shown(raw)) ?? "";
  for (const raw of entries.keys()) {
    const s = folders.get(folderOf(raw)) ?? { files: 0, bytes: 0 };
    if (folderOf(raw) !== "" && ++s.files <= LARGE.files) s.bytes += lstatSync(bytesPath(root, raw), { throwIfNoEntry: false })?.size ?? 0;
    folders.set(folderOf(raw), s);
  }
  const large = [...folders].filter(([f, s]) => known.includes(`folder-not-read:${f}`) || s.files > LARGE.files || s.bytes > LARGE.bytes).map(([f]) => f);
  for (const raw of entries.keys()) if (large.includes(folderOf(raw))) entries.delete(raw);
  notes.push(...large.map((f) => `folder-not-read:${f}`));
}

function noteOutside(raw: string, to: string, notes: string[]): void {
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
      if (st.isSymbolicLink()) noteOutside(raw, readlinkSync(path, "latin1"), notes);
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

/** A binary file with the same size on both sides is kept: it was listed because it differs. */
const differs = ({ old, now }: Change): boolean => (old ?? now) !== null && (old === null || old.text === null || old.text !== now?.text);
/** Reads both sides of every entry. Sorted by path. */
function load(dir: string, entries: ReadonlyMap<string, Entry>, notes: string[]): Changes {
  let left = MAX_TOTAL;
  const spend = (amount: number): void => {
    left -= amount;
    if (left < 0) throw new Error(TOO_LARGE);
  };
  const charged = (s: Side): Side => {
    spend(cost(s));
    return s;
  };
  const objects = readObjects(dir, [...entries.values()].flatMap((e) => [e.old, e.now]).flatMap((s) => (s !== null && "oid" in s ? (s.oid ?? []) : [])), spend);
  const open = opener(dir, notes);
  const get = (raw: string, s: Source): Side | null => {
    if (s === null) return null;
    if ("bytes" in s) return charged(s);
    if (s.oid !== null) {
      const found = objects.get(s.oid) as Side;
      if (s.link) noteOutside(raw, found.text ?? "", notes);
      return s.link ? null : found;
    }
    const b = open(raw);
    if (b === null || s.link) return null;
    return typeof b === "number" ? { text: null, bytes: b } : charged(side(b));
  };
  const changes = [...entries].map(([raw, e]) => ({ path: shown(raw), old: get(raw, e.old), now: get(raw, e.now) }));
  return { changes: changes.filter(differs).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)), notes: notes.sort() };
}

/** Does git pass this path over? A file that git already holds is never ignored. */
export function isIgnored({ root, git: repository }: Place, path: string): boolean {
  if (repository === null) return false;
  try {
    git(root, ["check-ignore", "-q", "--", path]);
    return true;
  } catch (e) {
    if (causeOf(e) !== 1) throw e;
    return false;
  }
}

/** What differs between two trees. */
const between = (dir: string, from: string, to: string, notes: string[]): Map<string, Entry> =>
  rawEntries(git(dir, ["diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", "--ignore-submodules=dirty", from, to]), notes);

export function readChanges(repo: string, base: string, head?: string): Changes {
  const notes: string[] = [];
  if (head !== undefined) {
    const dir = realpathSync.native(repo);
    return load(dir, between(dir, treeOf(dir, base), treeOf(dir, head), notes), notes);
  }
  const { root, git: repository } = placeOf(repo);
  if (repository === null) throw new Error("this is not a git repository");
  const { entries } = workEntries(root, treeOf(root, base), notes);
  leaveOut(root, entries, notes);
  return load(root, entries, notes);
}

/** A file that was not as in the commit, or not in git, when the task began. `path` is in bytes, as git gives it. `sha256` names its copy; without one it was not copied. `bytes` is null when no such file was there. */
export interface Kept { readonly path: string; readonly sha256: string | null; readonly bytes: number | null }
/** The files as they were when a task began. `refs` names the stored list of commits that existed then, `ignore` is a hash of the rules by which git ignores files. Outside git all four are null. */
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
/** Keeps copies by the hash of their content. `get` fails when a copy is gone or not what it was. */
export interface Store { put(bytes: Buffer): string; get(sha256: string): Buffer }

const MAX_COPIES = { files: 2000, bytes: 50_000_000 };
const SECRET = /(^|\/)(\.env[^\/]*|[^\/]*\.(env|pem|key|ppk|p8|p12|pfx|jks|keystore|kdbx|ovpn|tfvars(\.json)?|tfstate(\.backup)?)|id_(rsa|dsa|ecdsa|ed25519)[^\/]*|[._]netrc|\.(npmrc|pypirc|pgpass|htpasswd|git-credentials|dockercfg|vault-token|s3cfg|boto|my\.cnf)|\.docker\/config\.json|\.kube\/config|kubeconfig|(auth|token|client[-_]secrets?[^\/]*|[^\/]*[-_]credentials)\.json|(credentials|secrets?|service[-_]?account[^\/]*)(\.(json|ya?ml|toml|ini|cfg|xml))?)$/i;
/** Outside git these folders are not looked at. */
const PASSED_OVER = new Set([".git", "node_modules", ".venv", "venv", "__pycache__", "dist", "build", "target", ".next", ".cache", "coverage", ".tox"]);

/** Every regular file and link under a plain folder. */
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

/** The files the project has now, those git ignores left out, and a way to read one. Null where there are too many to name. */
export function projectFiles({ root, git: repository }: Place): { paths: string[]; read: (path: string) => string | null } | null {
  const raw = new Map<string, string>();
  try {
    const names = repository === null ? walk(root, MOST_NAMED, []) : records(git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]));
    for (const name of names) raw.set(shown(name), name);
  } catch (e) {
    if (causeOf(e) === "stopped") throw e;
    return null;
  }
  const open = opener(root, []);
  return {
    paths: [...raw.keys()],
    read: (path) => {
      const found = open(raw.get(path) as string);
      return found === null || typeof found === "number" ? null : found.toString("utf8");
    },
  };
}
const MOST_NAMED = 100_000;

/** What differs from a tree, or every file of a plain folder, and a hash of the rules by which git ignores files. `own` is the folder this feature keeps its records in: should it lie inside, it is no part of the task. */
function current({ root, git: repository }: Place, tree: string | null, own: string, most: number, notes: string[]): { entries: Map<string, Entry>; ignore: string | null } {
  let entries: Map<string, Entry>;
  let ignore: string | null = null;
  if (repository === null || tree === null) entries = new Map(walk(root, most, notes).map((raw) => [raw, { old: null, now: FILE }]));
  else {
    const seen = workEntries(root, tree, notes);
    let list = "";
    try {
      const file = resolve(repository.common, "info/exclude");
      const st = statSync(file);
      // A device in its place has no end.
      list = st.isFile() && st.size <= 1_000_000 ? readFileSync(file, "utf8") : `${st.size} bytes`;
    } catch {
      // there is none
    }
    entries = seen.entries;
    ignore = createHash("sha256").update(JSON.stringify([seen.ignore, list])).digest("hex");
  }
  const mine = Buffer.from(relative(root, own).split(sep).join("/")).toString("latin1");
  for (const raw of entries.keys()) if (mine !== "" && raw.startsWith(`${mine}/`)) entries.delete(raw);
  return { entries, ignore };
}

/** Records the files as they are now. Nothing is written into the repository. */
export function takeBaseline(place: Place, store: Store, own: string, isCode: (path: string) => boolean): Baseline {
  const { root, git: repository } = place;
  const notes: string[] = [];
  const tree = repository?.tree ?? null;
  const { entries, ignore } = current(place, tree, own, MAX_COPIES.files, notes);
  leaveOut(root, entries, notes);
  const there = new Set(tree === null ? [] : namesIn(root, tree));
  const open = opener(root, notes);
  let bytes = 0;
  let files = 0;
  const dirty = [...entries.keys()].map((raw): Kept => {
    const path = shown(raw);
    const found = SECRET.test(path) ? (lstatSync(bytesPath(root, raw), { throwIfNoEntry: false })?.size ?? null) : open(raw);
    if (found === null && !notes.includes(`unreadable:${path}`)) {
      there.delete(raw);
      return { path: raw, sha256: null, bytes: null };
    }
    there.add(raw);
    if (found === null || typeof found === "number") {
      notes.push(`skipped:${path}`);
      return { path: raw, sha256: null, bytes: found ?? 0 };
    }
    bytes += found.length;
    if (++files > MAX_COPIES.files || bytes > MAX_COPIES.bytes) throw new Error(`more than ${MAX_COPIES.files} files or ${MAX_COPIES.bytes / 1e6} MB are not committed`);
    return { path: raw, sha256: store.put(found), bytes: found.length };
  });
  const refs = repository === null ? null : store.put(Buffer.from(`${repository.head ?? ""}\n${one(git(root, ["for-each-ref", "--format=%(objectname)"]))}`));
  return { kind: repository === null ? "files" : "git", head: repository?.head ?? null, tree, refs, ignore, code_files: [...there].filter((raw) => isCode(shown(raw))).length, notes, dirty };
}

/** Commits with their parents, newest first, that `from` reaches and `known` does not. */
const newCommits = (root: string, from: string, known: string): string[] =>
  one(git(root, ["rev-list", "--ignore-missing", "--topo-order", "--first-parent", "--parents", "--stdin"], `${from}\n--not\n${known}\n`)).split(/\r?\n/).filter((l) => l !== "");

/** After a move to other work that existed when the task began, that work is what the files are compared with. The agent's own commits move nothing. */
function movedTo(root: string, head: string | null, base: Baseline, refs: string): string | null {
  if (head === null || head === base.head) return null;
  const first = newCommits(root, head, refs).at(-1);
  const from = first === undefined ? head : first.split(" ")[1];
  // On what the task began with, or on something older (a commit undone or rewritten): the start stands.
  return from === undefined || (base.head !== null && newCommits(root, from, base.head).length === 0) ? null : from;
}

/** The commits that these name or build on and that `known` holds. */
function foundations(root: string, heads: readonly string[], known: string): Set<string> {
  const fresh = one(git(root, ["rev-list", "--ignore-missing", "--parents", "--stdin"], `${heads.join("\n")}\n--not\n${known}\n`)).split(/\r?\n/).filter((l) => l !== "").map((l) => l.split(" "));
  const news = new Set(fresh.map(([id]) => id));
  return new Set([...heads, ...fresh.flat()].filter((id) => !news.has(id)));
}

/** What the reflog says of a commit that was made here, and did not come from elsewhere. */
const MADE = /^\S+ ((commit|revert|am)\b|(cherry-pick|rebase|pull|merge)\b(?!.*(: fast-forward$|\((start|finish)\))))/i;
/** New commits that a server's branch or the last fetch holds and that were not made in this work tree. Refs and reflog can be edited, so this decides what is said and asked for, never what is counted. */
function fetched(root: string, heads: readonly string[], known: string): string[] {
  const fresh = (of: string): string[] => one(git(root, ["rev-list", "--ignore-missing", "--stdin"], `${of}\n--not\n${known}\n`)).split(/\r?\n/);
  const servers = one(git(root, ["for-each-ref", "--format=%(objectname)", "refs/remotes"])) + "\n" + one(git(root, ["rev-parse", "--revs-only", "FETCH_HEAD"]));
  if (servers === "\n") return [];
  const held = new Set(fresh(servers.trim()));
  const mine = new Set(one(git(root, ["log", "--walk-reflogs", "--no-show-signature", "--no-patch", "--encoding=UTF-8", "--format=%H %gs", "HEAD"])).split(/\r?\n/).filter((l) => MADE.test(l)).map((l) => l.split(" ")[0]));
  return fresh(heads.join("\n")).filter((id) => id !== "" && held.has(id) && !mine.has(id));
}

/** The old side of a file that merged commits changed too, `was` before them and `theirs` with them: what they added was there already, and what they took away the task did not. With `merged`, what the file no longer shows was taken out by the task: it is on the old side too, as after a rebase, so that its new place is found. */
function credited(root: string, old: Side | null, was: Side | null, theirs: Side | null, now: Side | null, merged: boolean): Side | null {
  if (theirs !== null && theirs.text === now?.text) return theirs;
  if ([old, was, theirs, now].some((s) => s?.text === null)) return old;
  const lines = (s: Side | null): string[] => s?.text?.split("\n") ?? [];
  const key = (l: string): string => l.replace(/[\s\0]+/g, "");
  const tally = (more: Side | null, less: Side | null): Map<string, number> => {
    const n = new Map<string, number>();
    for (const [s, by] of [[more, 1], [less, -1]] as const) for (const l of lines(s)) n.set(key(l), (n.get(key(l)) ?? 0) + by);
    return n;
  };
  const brought = tally(theirs, was);
  // What both sides had added stands in the merge once, and the old side has it.
  const both = old === null ? [] : [...tally(old, was)];
  if (both.some(([k, n]) => k !== "" && n > 0 && (brought.get(k) ?? 0) > 0)) {
    const more = tally(united(root, [old, was, theirs].map((s) => lines(s).map(key))), old);
    for (const [k, n] of brought) if (n > 0) brought.set(k, Math.min(n, Math.max(0, more.get(k) ?? 0)));
  }
  const wanted = tally(now, old);
  const lacking = tally(theirs, now);
  const take = (l: string, by: 1 | -1): boolean => {
    const [b, w] = [brought.get(key(l)) ?? 0, wanted.get(key(l)) ?? 0];
    // Both sides may have added the same line. It lacks only if theirs has it more often than now and than the old side by now.
    const moved = merged && by === 1 && (lacking.get(key(l)) ?? 0) + Math.min(w, 0) > 0;
    if (b * by <= 0 || (now !== null && w * by <= 0 && !moved)) return false;
    brought.set(key(l), b - by);
    wanted.set(key(l), w - by);
    return true;
  };
  const text = [...lines(old).filter((l) => !take(l, -1)), ...lines(theirs).filter((l) => take(l, 1))].join("\n");
  return text.trim() === "" && (old === null || now === null) ? null : { text, bytes: text.length };
}

/** Three versions of a file, the middle one the one that both others come from, merged as git does it; where they clash both sides stay. Git runs no driver of the project for this. */
function united(root: string, versions: readonly (readonly string[])[]): Side {
  const dir = mkdtempSync(join(tmpdir(), "hfy-limit-"));
  try {
    const files = versions.map((_, i) => join(dir, String(i)));
    versions.forEach((v, i) => writeFileSync(files[i] as string, `${v.join("\n")}\n`));
    const text = git(root, ["merge-file", "--union", "-p", ...files], "", [["merge.conflictStyle", "merge"]], MAX_TOTAL).toString("utf8");
    return { text, bytes: text.length };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What changed since the task began. `own` is the same without what commits fetched from a server brought in; null when there are none. */
export function changesSince(place: Place, base: Baseline, store: Store, own: string): Changes & { readonly own: Changes | null } {
  const { root, git: repository } = place;
  if (!existsSync(root)) throw new Error("the folder of this task is gone");
  if (base.tree !== null && repository === null) throw new Error(DEADLINE.at < Date.now() ? "an earlier count had failed" : "git no longer works in this folder");
  const refs = base.refs === null ? "" : store.get(base.refs).toString("utf8").trim();
  const heads = base.tree === null ? [] : [repository?.head ?? null, repository?.merging ?? null].filter((h) => h !== null);
  const moved = heads.some((h) => h !== base.head);
  const others = moved ? fetched(root, heads, refs) : [];
  return { ...since(refs), own: others.length === 0 ? null : since([refs, ...others].join("\n")) };

  /** Everything `known` holds was there already. */
  function since(known: string): Changes {
    const notes: string[] = [];
    const head = repository?.head ?? null;
    const to = moved ? movedTo(root, head, base, known) : null;
    if (to !== null) notes.push("head-moved");
    if (base.tree !== null) notes.push(...leftElsewhere(root, head, new Set(refs.split(/\r?\n/))));
    const tree = to === null ? base.tree : treeOf(root, to);
    let now;
    try {
      now = current(place, tree, own, 200_000, notes);
    } catch (e) {
      if (tree !== null && one(git(root, ["cat-file", "--batch-check"], `${tree}\n`)).endsWith("missing")) throw failed("baseline-lost", "the commit this task started from is gone");
      throw e;
    }
    const { entries, ignore } = now;
    if (ignore !== base.ignore) notes.push("ignore-rules-changed");
    for (const { path, sha256, bytes } of base.dirty) {
      if (bytes !== null && sha256 === null) entries.delete(path);
      else if (to === null || entries.has(path)) entries.set(path, { old: sha256 === null ? null : side(store.get(sha256)), now: FILE });
    }
    leaveOut(root, entries, notes, base.notes);
    let { changes } = load(root, entries, notes);
    /** What the commits from one to the other did is no work of the task. Lines are compared over all files, so what they did to a file that is gone finds its new name. */
    const credit = (from: string, tip: string, only?: ReadonlySet<string>): void => {
      const paths = new Set(changes.map((c) => c.path));
      const there = new Set(records(git(root, ["ls-files", "-z"])));
      const open = opener(root, []);
      const linked = (raw: string): boolean => raw.split("/").some((_, i, parts) => lstatSync(bytesPath(root, parts.slice(0, i + 1).join("/")), { throwIfNoEntry: false })?.isSymbolicLink());
      const here = new Map<string, Side | null>();
      const touched = between(root, from, tip, []);
      leaveOut(root, touched, [], notes);
      for (const raw of touched.keys()) {
        // The index still names a file that was renamed without git. A link in its place, or in that of its folder, is not the file.
        const found = paths.has(shown(raw)) || !there.has(raw) || linked(raw) ? null : open(raw);
        if ((only !== undefined && !only.has(raw)) || (to !== null && found !== null) || typeof found === "number") touched.delete(raw);
        else here.set(shown(raw), found === null ? null : side(found));
      }
      const theirs = new Map(load(root, touched, []).changes.map((c) => [c.path, c]));
      // After a move to another branch, files that only the first one had are not renamed: they are not here.
      const lost = [...theirs.values()].filter((t) => !paths.has(t.path) && (to === null || t.old !== null) && here.get(t.path)?.text !== null);
      changes = [...changes, ...lost.map(({ path }): Change => ({ path, old: here.get(path) ?? null, now: here.get(path) ?? null, elsewhere: true }))].map((c) => {
        const t = theirs.get(c.path);
        const old = t === undefined ? null : credited(root, c.old, t.old, t.now, c.now, to === null);
        return t === undefined ? c : { ...c, old: old === null ? null : { ...old, versions: [...(c.old?.versions ?? [c.old]), t.now] } };
      }).filter(differs);
    };
    // A file that was not as in the commit is compared with its copy, and that knows nothing of the commits moved to.
    if (to !== null && base.dirty.length > 0) credit(base.tree as string, tree as string, new Set(base.dirty.map((f) => f.path)));
    // Merged or rebased onto: what was there already is no work of the task.
    const ours = to ?? base.head;
    for (const tip of !moved ? [] : foundations(root, [...heads, ...(to === null || base.head === null ? [] : [base.head])], known)) {
      const shared = ours === null ? "" : meeting(root, tip, ours);
      if (shared === tip) continue;
      credit(shared === "" ? emptyTree(root) : shared, tip);
      if (to === null) notes.push("merged");
    }
    return { changes, notes: notes.filter((n) => !base.notes.includes(n)).sort() };
  }
}

/** The last commit that two share; empty when there is none. */
function meeting(root: string, tip: string, other: string): string {
  try {
    return one(git(root, ["merge-base", tip, other])).split(/\r?\n/)[0] as string;
  } catch (e) {
    if (causeOf(e) !== 1) throw e;
    return "";
  }
}

/** Work that was put aside or committed elsewhere since the start is not in the files. Tags of releases that a server's branch holds are not that. */
function leftElsewhere(root: string, head: string | null, known: ReadonlySet<string>): string[] {
  const refs = one(git(root, ["for-each-ref", ...(head === null ? [] : ["--no-merged", "HEAD"]), "--format=%(objectname) %(*objectname) %(refname)", "refs/heads", "refs/tags", "refs/stash"]));
  let left = refs.split(/\r?\n/).filter((l) => l !== "").map((l) => l.split(" ") as [string, string, string]).filter(([id]) => !known.has(id));
  const commit = ([id, tagged]: readonly string[]): string => tagged || (id as string);
  if (left.some(([, , name]) => name.startsWith("refs/tags/"))) {
    const free = new Set(one(git(root, ["rev-list", "--ignore-missing", "--stdin"], `${left.map(commit).join("\n")}\n--not\n${one(git(root, ["for-each-ref", "--format=%(objectname)", "refs/remotes"]))}\n`)).split(/\r?\n/));
    left = left.filter((l) => !l[2].startsWith("refs/tags/") || free.has(commit(l)));
  }
  return left.map(([, , name]) => `elsewhere:${name.replace(/^refs\/(heads\/)?/, "")}`);
}
