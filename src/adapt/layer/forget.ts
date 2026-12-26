// `forget project` for the reader (the recorder's part is in collect/cli.ts). `read` takes prompts from Claude Code's own session files, so a project has to be noted as forgotten
// whether or not the recorder ever had a record of it.

import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { full, same } from "../collect/store.ts";
import { projects } from "./turns.ts";

/** The repository that a worktree belongs to, if this folder lies in one; null: it does not. */
function main(folder: string): string | null {
  for (let here = folder; ; here = dirname(here)) {
    const git = join(here, ".git");
    const st = statSync(git, { throwIfNoEntry: false });
    if (st !== undefined) {
      if (!st.isFile() || st.size >= 5000) return null;
      const dir = /^gitdir: (.*[\\/]worktrees[\\/][^\\/]+?)[\\/]?\s*$/m.exec(readFileSync(git, "utf8"))?.[1];
      if (dir === undefined) return null;
      // a bare repository is its own folder; what holds it is not part of it
      const common = resolve(here, dir, "..", "..");
      return full(basename(common) === ".git" ? dirname(common) : common);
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

/** Records that stay after this `forget`, and that may hold words of the project: of folders inside it, and of folders that are gone and may be its old name. */
export function staying(noted: readonly string[], recorded: readonly string[]): string {
  const left = [...new Set(recorded)].filter((p) => noted.some((n) => under(n, p)) || !existsSync(p));
  return left.length === 0 ? "" : `\nRecords of these folders are still kept (inside this one, or gone and perhaps its old name). \`adapt forget project --project\` with a folder removes them:${left.map((p) => `\n  ${p}`).join("")}`;
}
