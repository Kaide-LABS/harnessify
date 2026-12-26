// What the list of changes by `adapt start` still holds about a folder. Every command that would otherwise say that nothing is there asks here first. What is said goes to the person's
// screen only: it names folders.

import { lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { full, same } from "../collect/store.ts";
import { listOfChanges } from "./ledger.ts";

/** One folder under two names: a link, or letters that the disk does not tell apart. */
function one(a: string, b: string): boolean {
  if (same(full(a)) === same(full(b))) return true;
  const is = (p: string): string | null => {
    try {
      const st = statSync(p, { bigint: true });
      return st.ino === 0n ? null : `${st.dev}:${st.ino}`;
    } catch {
      return null;
    }
  };
  const x = is(a);
  return x !== null && x === is(b);
}
function under(path: string, folder: string): boolean {
  for (let at = full(path); ; at = dirname(at)) {
    if (one(at, folder)) return true;
    if (dirname(at) === at) return false;
  }
}
/** The folder of git that all worktrees of a repository share. A home folder that is in git as a whole is not one project. */
function repository(path: string): string | null {
  const home = full(homedir());
  try {
    for (let at = full(path); !under(home, at); at = dirname(at)) {
      const dot = join(at, ".git");
      const st = lstatSync(dot, { throwIfNoEntry: false });
      if (st?.isDirectory() === true) return full(dot);
      if (st?.isFile() === true && st.size < 5000) {
        const to = resolve(at, /^gitdir: (.+?)\r?$/m.exec(readFileSync(dot, "utf8"))?.[1] ?? ".git");
        return full(basename(dirname(to)) === "worktrees" ? dirname(dirname(to)) : to);
      }
      if (dirname(at) === at) break;
    }
  } catch {
    // a folder that can not be looked into says nothing
  }
  return null;
}
/** Is `path` one of the worktrees of this repository, also one that was deleted? */
function treeOf(repo: string, path: string): boolean {
  if (basename(repo) === ".git" && one(dirname(repo), path)) return true;
  try {
    return readdirSync(join(repo, "worktrees")).some((name) => under(path, dirname(readFileSync(join(repo, "worktrees", name, "gitdir"), "utf8").trim())));
  } catch {
    return false;
  }
}
/** The same folder, one inside the other, or the same repository. */
export function related(a: string, b: string): boolean {
  if (under(a, b) || under(b, a)) return true;
  const [x, y] = [repository(a), repository(b)];
  return (x !== null && ((y !== null && same(x) === same(y)) || treeOf(x, b))) || (y !== null && treeOf(y, a));
}

const isThere = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
/**
 * The sentences about the list, each beginning with a space; empty only if the list was read in full and holds nothing that can be this folder's. `folder` null: all of it.
 * A change of a folder that is not there any more can be this one's under an old name, and nothing tells: so it is named too.
 */
export function holds(home: string, folder: string | null): string {
  const { changes, unsure } = listOfChanges(home);
  const named = (all: typeof changes): string => [...new Set(all.map((c) => c.project))].map((p) => `\n  ${p} (${all.filter((c) => c.project === p).map((c) => c.id).join(", ")})`).join("");
  const here = changes.filter((c) => folder === null || related(c.project, folder));
  const lost = changes.filter((c) => !here.includes(c) && (!isThere(c.project) || (folder !== null && !isThere(folder))));
  let said = "";
  if (here.length > 0) said += `\nledger.jsonl in your .adapt folder holds what \`adapt start\` changed, with copies of the settings file from before and after:${named(here)}\nIt stays so that \`adapt undo\` can put these back; \`adapt forget everything\` removes it.`;
  if (lost.length > 0) said += `\nledger.jsonl in your .adapt folder also holds copies of settings files for these folders:${named(lost)}\nIf one of them is this project under an old name or place, its copy is still there; \`adapt forget everything\` removes it.`;
  if (unsure) said += "\nledger.jsonl in your .adapt folder can not be read in full, so it may name this project and hold a copy of its settings. `adapt forget everything` removes it.";
  return said;
}
