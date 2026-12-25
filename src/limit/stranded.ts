// Finds the folder of a task that is to be closed when git can no longer tell which one it is.

import { existsSync, lstatSync, readlinkSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { allTasks, folderOf, locked } from "./state.ts";
import { placeOf } from "./tree.ts";

/** The real path, also of what is no longer there. */
function real(path: string): string {
  try {
    return realpathSync.native(path);
  } catch (e) {
    if (!["ENOENT", "ENOTDIR"].includes((e as NodeJS.ErrnoException).code ?? "") || dirname(path) === path) throw e;
    const link = lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true;
    return link ? real(resolve(dirname(path), readlinkSync(path))) : join(real(dirname(path)), basename(path));
  }
}
/** Is a task of this folder open, or is it the one that is named? */
export const isOpen = (root: string, id: string | undefined): boolean =>
  existsSync(join(folderOf(root), "tasks")) && locked(folderOf(root), (box) => allTasks(box).tasks.some((t) => !t.closed || t.task === id));
/** The folder of a task that git no longer knows as one: it was deleted, its repository is gone or damaged, or another one was made around it. */
export function stranded(repo: string, id: string | undefined): string | null {
  for (let at = real(resolve(repo)); ; at = dirname(at)) {
    if (isOpen(at, id)) {
      try {
        return placeOf(at).root === at ? null : at;
      } catch {
        return at;
      }
    }
    if (existsSync(join(at, ".git")) || dirname(at) === at) return null;
  }
}
