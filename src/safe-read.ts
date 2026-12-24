// The only way hfy reads repository files. A path must stay inside the repository after symlinks are resolved, and git's own directory is off limits
// (it can hold credentials). Used by the index, the pack builder and fetch, so an untrusted repo or a misled agent cannot pull other local files in.

import { isUtf8 } from "node:buffer";
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import type { Stats } from "node:fs";
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

/** Bytes to text. Files that are not valid UTF-8 are read as Latin-1, where every byte is one character, so no byte is lost as U+FFFD. */
export const decode = (buf: Buffer): string => buf.toString(isUtf8(buf) ? "utf8" : "latin1");

export class RepoReader {
  readonly repoDir: string;
  private root: string | null = null;
  private readonly dirs = new Map<string, boolean>();

  constructor(repoDir: string) {
    this.repoDir = repoDir;
  }

  private inside(real: string): boolean {
    this.root ??= realpathSync(this.repoDir);
    const base = this.root.endsWith(sep) ? this.root : this.root + sep;
    return real.startsWith(base) && !real.slice(base.length).split(sep).includes(".git");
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

  /** Where a repo-relative path really is, relative to the repo, or null if it is missing or resolves to somewhere outside. */
  realPath(path: string): string | null {
    if (path === "" || path.includes("\0") || isAbsolute(path) || path.split(/[\\/]/).includes("..")) return null;
    try {
      const real = realpathSync(`${this.repoDir}/${path}`);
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
 * The index is written, so its path must not lead anywhere else: a repository can ship ".hfy" or ".hfy/index.db" as a symlink to a file of the user. Throws if the
 * path is a symlink or passes through one, before anything is opened or made. Inside the repository every part below its folder is checked; how the user got to that
 * folder is their choice. Elsewhere every part from the root is checked. Returns the path to open.
 */
export function checkedIndexPath(repoDir: string, dbPath: string): string {
  const full = resolve(dbPath);
  const repo = resolve(repoDir);
  const under = full.startsWith(repo.endsWith(sep) ? repo : repo + sep);
  let at = under ? repo : parse(full).root;
  const lstat = (p: string): Stats | null => {
    try {
      return lstatSync(p);
    } catch (e) {
      if ((e as { code?: string }).code === "ENOENT" || (e as { code?: string }).code === "ENOTDIR") return null;
      throw e;
    }
  };
  const refuse = (p: string): never => {
    throw new Error(`refused: the index path ${full} ${p === full ? "is" : "passes through"} a symlink (${p}). Nothing was opened or written. Remove the symlink, or give the real path with --db or HFY_DB.`);
  };
  for (const part of relative(at, full).split(sep)) {
    at = join(at, part);
    if (lstat(at)?.isSymbolicLink() === true) refuse(at);
  }
  for (const p of [`${full}-wal`, `${full}-shm`, `${full}-journal`]) if (lstat(p)?.isSymbolicLink() === true) refuse(p);
  const st = lstat(full);
  if (st !== null && !st.isFile()) throw new Error(`refused: the index path ${full} is not a regular file`);
  return full;
}
