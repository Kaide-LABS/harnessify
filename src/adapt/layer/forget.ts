// `forget project` for the reader (the recorder's part is in collect/cli.ts). `read` takes prompts from Claude Code's own session files, so a project has to be noted as forgotten
// whether or not the recorder ever had a record of it.

import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { full, same } from "../collect/store.ts";
import { projects } from "./turns.ts";

const gitdir = (file: string): string | undefined => /^gitdir: (.+?)[\\/]?\s*$/m.exec(readFileSync(file, "utf8"))?.[1];
/** Does the `.git` file of this folder lead to that repository? */
function leads(folder: string, repository: string): boolean {
  const git = join(folder, ".git");
  const st = statSync(git, { throwIfNoEntry: false });
  return st?.isFile() === true && st.size < 5000 && same(full(resolve(folder, gitdir(git) ?? ""))) === same(full(repository));
}
/** The repository that a worktree belongs to, if this folder lies in one; null: it does not. */
function main(folder: string): string | null {
  for (let here = folder; ; here = dirname(here)) {
    const git = join(here, ".git");
    const st = statSync(git, { throwIfNoEntry: false });
    if (st !== undefined) {
      if (!st.isFile() || st.size >= 5000) return null;
      const dir = gitdir(git);
      if (dir === undefined || !/[\\/]worktrees[\\/][^\\/]+$/.test(dir)) return null;
      // a bare repository is its own folder; what holds it is not part of it, unless its `.git` leads there
      const common = resolve(here, dir, "..", "..");
      const top = dirname(common);
      return full(basename(common) === ".git" || leads(top, common) ? top : common);
    }
    if (dirname(here) === here) return null;
  }
}

const under = (folder: string, path: string): boolean => same(path + sep).startsWith(same(folder.endsWith(sep) ? folder : folder + sep));
/** The repository that would hold a folder that is not there; null: none, or only one that holds the home folder too. */
function holder(folder: string, known: readonly string[]): string | null {
  if (existsSync(folder)) return null;
  let here = dirname(folder);
  while (!existsSync(here) && dirname(here) !== here) here = dirname(here);
  const top = projects(known)(here);
  return top !== null && existsSync(join(top, ".git")) && !under(top, full(homedir())) ? top : null;
}

/** The folders to note for a project of which the recorder has nothing: the one `read` would tie a prompt typed here to, the repository behind a worktree, and the one around a folder that is gone. */
export function foldersOf(folder: string, known: readonly string[]): string[] {
  return [...new Set([projects(known)(folder) ?? folder, main(folder), holder(folder, known)].filter((p) => p !== null))];
}
