// The only way hfy reads repository files. A path must stay inside the repository after symlinks are resolved, and git's own directory is off limits
// (it can hold credentials). Used by the index, the pack builder and fetch, so an untrusted repo or a misled agent cannot pull other local files in.

import { isUtf8 } from "node:buffer";
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import type { Stats } from "node:fs";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

/** Bytes to text. Files that are not valid UTF-8 are read as Latin-1, where every byte is one character, so no byte is lost as U+FFFD. */
export const decode = (buf: Buffer): string => buf.toString(isUtf8(buf) ? "utf8" : "latin1");

export class RepoReader {
  readonly repoDir: string;
  private root: string | null = null;
  private readonly dirs = new Map<string, boolean>();
  private folders: Map<string, string> | null = null;

  constructor(repoDir: string) {
    this.repoDir = repoDir;
  }

  private inside(real: string): boolean {
    this.root ??= realpathSync(this.repoDir);
    const base = this.root.endsWith(sep) ? this.root : this.root + sep;
    return real.startsWith(base) && !real.slice(base.length).split(sep).some((p) => p.toLowerCase() === ".git"); // ".GIT" is the same folder where the file system ignores case
  }

  /** Is the directory of `path` really inside the repo? Resolved once per directory, so checking every file costs one call per directory. */
  dirOk(path: string): boolean {
    const d = dirname(`${this.repoDir}/${path}`);
    let ok = this.dirs.get(d);
    if (ok === undefined) {
      try {
        ok = this.inside(realpathSync(d) + sep);
      } catch {
        ok = false;
      }
      this.dirs.set(d, ok);
    }
    return ok;
  }

  /** Forget resolved directories (they may have been replaced by symlinks since). Called at the start of every scan. */
  reset(): void {
    this.dirs.clear();
  }

  /** Runs `f`, a single search. Where a folder really is, is looked up once in it and not for each file: a search reads hundreds of files from a few folders. */
  once<T>(f: () => T): T {
    if (this.folders !== null) return f();
    this.folders = new Map();
    try {
      return f();
    } finally {
      this.folders = null;
    }
  }

  private really(path: string): string {
    const full = resolve(`${this.repoDir}/${path}`);
    if (this.folders === null || lstatSync(full).isSymbolicLink()) return realpathSync(full);
    const folder = dirname(full);
    let real = this.folders.get(folder);
    if (real === undefined) this.folders.set(folder, (real = realpathSync(folder)));
    return join(real, basename(full));
  }

  /** Where a repo-relative path really is, relative to the repo, or null if it is missing or resolves to somewhere outside. */
  realPath(path: string): string | null {
    if (path === "" || path.includes("\0") || isAbsolute(path) || path.split(/[\\/]/).includes("..")) return null;
    try {
      const real = this.really(path);
      return this.inside(real) ? relative(this.root as string, real) : null;
    } catch {
      return null;
    }
  }

  /** The bytes of a repo-relative path, or null if it is missing, unreadable, not a regular file, or resolves to somewhere outside the repo. */
  read(path: string): Buffer | null {
    const real = this.realPath(path);
    if (real === null) return null;
    let fd = -1;
    try {
      fd = openSync(join(this.root as string, real), constants.O_RDONLY | (constants.O_NONBLOCK ?? 0)); // without O_NONBLOCK, opening a named pipe waits for a writer
      return fstatSync(fd).isFile() ? readFileSync(fd) : null;
    } catch {
      return null;
    } finally {
      if (fd >= 0) closeSync(fd);
    }
  }
}

/**
 * The index is written, so a repository must not decide where: it can ship ".hfy" or ".hfy/index.db" as a symlink to a file of the user. Throws if a part of the path
 * that lies inside the repository is a symlink, before anything is opened or made. Parts outside the repository are the user's own choice and are followed (on macOS
 * /tmp and /var are symlinks); if they lead into the repository, the check starts there. The index file itself must never be a symlink. Returns the real path to open.
 */
export function checkedIndexPath(repoDir: string, dbPath: string): string {
  const full = resolve(dbPath);
  let repo = resolve(repoDir);
  try {
    repo = realpathSync(repo);
  } catch {
    // no such folder: nothing in it can lead elsewhere
  }
  const base = repo.endsWith(sep) ? repo : repo + sep;
  const lstat = (p: string): Stats | null => {
    try {
      return lstatSync(p);
    } catch (e) {
      if ((e as { code?: string }).code === "ENOENT" || (e as { code?: string }).code === "ENOTDIR") return null;
      throw e;
    }
  };
  const refuse = (p: string, is: boolean): never => {
    throw new Error(`refused: the index path ${full} ${is ? "is" : "passes through"} a symlink (${p}). Nothing was opened or written. Remove the symlink, or give the real path with --db or HFY_DB.`);
  };
  let at = parse(full).root;
  const todo = relative(at, full).split(sep);
  for (let links = 0; todo.length > 0; ) {
    const part = todo.shift() as string;
    if (part === "" || part === ".") continue;
    if (part === "..") {
      at = dirname(at);
      continue;
    }
    const next = join(at, part);
    if (lstat(next)?.isSymbolicLink() !== true) {
      at = next;
      continue;
    }
    if (todo.length === 0 || at === repo || at.startsWith(base) || ++links > 40) refuse(next, todo.length === 0);
    const to = readlinkSync(next); // one step at a time, so that a link outside can not carry the path past a link inside
    if (isAbsolute(to)) at = parse(to).root;
    todo.unshift(...(isAbsolute(to) ? relative(at, to) : to).split(/[\\/]/));
  }
  for (const p of [`${at}-wal`, `${at}-shm`, `${at}-journal`]) if (lstat(p)?.isSymbolicLink() === true) refuse(p, false);
  const st = lstat(at);
  if (st !== null && !st.isFile()) throw new Error(`refused: the index path ${full} is not a regular file`);
  return at;
}
