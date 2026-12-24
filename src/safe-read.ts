// The only way hfy reads repository files. A path must stay inside the repository after symlinks are resolved, and git's own directory is off limits
// (it can hold credentials). Used by the index, the pack builder and fetch, so an untrusted repo or a misled agent cannot pull other local files in.

import { isUtf8 } from "node:buffer";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, sep } from "node:path";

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

  /** The bytes of a repo-relative path, or null if it is missing, unreadable, or resolves to somewhere outside the repo. */
  read(path: string): Buffer | null {
    if (path === "" || path.includes("\0") || isAbsolute(path) || path.split(/[\\/]/).includes("..")) return null;
    try {
      const real = realpathSync(`${this.repoDir}/${path}`);
      return this.inside(real) ? readFileSync(real) : null;
    } catch {
      return null;
    }
  }
}
