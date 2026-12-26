// `forget project` for the reader (the recorder's part is in collect/cli.ts). `read` takes prompts from Claude Code's own session files, so a project has to be noted as forgotten
// whether or not the recorder ever had a record of it.

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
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
      return dir === undefined ? null : full(resolve(here, dir, "..", "..", ".."));
    }
    if (dirname(here) === here) return null;
  }
}

/** The folders to note for a project of which the recorder has nothing: the one `read` would tie a prompt typed here to, and the repository behind a worktree. */
export function foldersOf(folder: string, known: readonly string[]): string[] {
  const repository = main(folder);
  return [...new Set([projects(known)(folder) ?? folder, ...(repository === null ? [] : [repository])])];
}

const under = (folder: string, path: string): boolean => same(path + sep).startsWith(same(folder.endsWith(sep) ? folder : folder + sep));
/** Records that stay after this `forget`, and that may hold words of the project: of folders inside it, and of folders that are gone and may be its old name. */
export function staying(noted: readonly string[], recorded: readonly string[]): string {
  const left = [...new Set(recorded)].filter((p) => noted.some((n) => under(n, p)) || !existsSync(p));
  return left.length === 0 ? "" : `\nRecords of these folders are still kept (inside this one, or gone and perhaps its old name). \`adapt forget project --project\` with a folder removes them:${left.map((p) => `\n  ${p}`).join("")}`;
}
