// What is still held, and where: for the whole computer, or for one folder. Every sentence that says something is empty, gone, not recorded or not switched on takes its answer from
// `held` here, and says which of the two it speaks about. What is said goes to the person's screen only: it names folders.

import { accessSync, constants, lstatSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { full, same, Store, WHERE } from "../collect/store.ts";
import type { Config } from "../collect/store.ts";
import { listOfChanges, moved } from "./ledger.ts";
import type { Listed } from "./ledger.ts";
import { readSmall } from "./read.ts";
import { readRecord } from "../record.ts";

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
        const to = resolve(at, /^gitdir: (.+?)\r?$/m.exec(readSmall(dot) || "")?.[1] ?? ".git");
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
    // a pipe or an endless file in the place of `gitdir` is not opened
    return readdirSync(join(repo, "worktrees")).some((name) => {
      const to = readSmall(join(repo, "worktrees", name, "gitdir"));
      return typeof to === "string" && under(path, dirname(to.trim()));
    });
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

/** `blind`: something is there, or may be, and it can not be looked at (no permission, a loop of links). */
export function look(path: string): "there" | "gone" | "blind" {
  try {
    if (!statSync(path).isDirectory()) return "gone";
    accessSync(path, constants.R_OK | constants.X_OK);
    return "there";
  } catch (e) {
    return ["ENOENT", "ENOTDIR"].includes((e as NodeJS.ErrnoException).code ?? "") ? "gone" : "blind";
  }
}

export interface Held {
  /** null: the whole computer. */
  readonly folder: string | null;
  /** False: our settings are there and can not be read. */
  readonly settings: boolean;
  /** False: our own folder can not be looked into, so nothing is known about what the sources recorded or what is on. */
  readonly open: boolean;
  /** Folders of this scope for which a source is switched on. */
  readonly on: readonly string[];
  /** Folders of this scope that have records; then those that are not there any more, and can be this one under its old name. */
  readonly records: readonly string[];
  readonly gone: readonly string[];
  /** Folders of records of which nobody knows the project: in every scope. */
  readonly unmatched: readonly string[];
  /** Changes by `adapt start` of this scope; then those of folders that are elsewhere now, or can not be looked at. */
  readonly changes: Listed["changes"];
  readonly lost: Listed["changes"];
  readonly ledger: Listed;
  /** Folders of this scope that `adapt check-skills` looked at. */
  readonly looks: readonly string[];
  /** It also noted something that names no project, or its record can not be read. For a folder this counts only in the second case. */
  readonly looksUnsure: boolean;
  readonly blind: readonly string[];
}

/** `home`: the .adapt folder. It reads and never writes, and nothing that can not be looked at stops the rest. */
export function held(home: string, folder: string | null): Held {
  const store = new Store(join(home, "collect"));
  let c: Config | null = null;
  let settings = true;
  try {
    c = store.config();
  } catch {
    settings = false;
  }
  const blind = new Set<string>();
  let ids: string[] = [];
  let open = look(store.home) !== "blind";
  try {
    if (open) ids = store.projects();
  } catch {
    open = false;
  }
  if (!open) blind.add(store.home);
  const state = (path: string): ReturnType<typeof look> => {
    const s = look(path);
    if (s === "blind") blind.add(path);
    return s;
  };
  if (folder !== null) state(folder);
  const inScope = (path: string): boolean => folder === null || related(path, folder);

  const records = new Set<string>();
  const gone = new Set<string>();
  const unmatched: string[] = [];
  for (const id of ids) {
    if (state(store.dir(id)) === "gone") continue;
    const path = c?.projects[id]?.path ?? (readSmall(join(store.dir(id), WHERE)) || null);
    if (path === null) unmatched.push(store.dir(id));
    else {
      const is = state(path);
      if (inScope(path)) records.add(path);
      else if (is === "gone") gone.add(path);
    }
  }
  const on = Object.values(c?.projects ?? {}).filter((p) => Object.keys(p.on).length > 0 && inScope(p.path)).map((p) => p.path);

  const ledger = listOfChanges(home);
  const changes: Listed["changes"] = [];
  const lost: Listed["changes"] = [];
  for (const change of ledger.changes) {
    const is = state(change.project);
    if (inScope(change.project)) changes.push(change);
    else if (is !== "there" || moved(change) || (folder !== null && look(folder) !== "there")) lost.push(change);
  }
  // the words of the person, "user" and "given", stand where a folder can stand
  const seen = readRecord(join(home, "check-skills.json"));
  const looks = Object.keys(seen.record.looks).filter((root) => isAbsolute(root) && inScope(root));
  const looksUnsure = seen.problem !== undefined || (folder === null && Object.keys(seen.record.looks).length > looks.length);
  return { looks, looksUnsure, folder, settings, open, on, records: [...records], gone: [...gone], unmatched, changes, lost, ledger, blind: [...blind] };
}

/** Nothing of ours is held in this scope, and all of it could be looked at. Only then may a command say that nothing is there. */
export const clear = (h: Held): boolean => [h.on, h.records, h.gone, h.unmatched, h.changes, h.lost, h.looks, h.blind].every((a) => a.length === 0) && !h.ledger.unsure && !h.looksUnsure;

/** The sentence that nothing is on, or that this can not be seen. `where`: "on this computer" or "for <folder>". */
export const off = (h: Held, where: string): string => (h.settings && h.open ? `No source is switched on${where.startsWith("on ") ? "," : ""} ${where}.` : `Whether a source is switched on ${where} can not be seen.`);

const lines = (all: readonly string[]): string => all.map((p) => `\n  ${p}`).join("");
/** What is held, as sentences that each begin with a new line; "" if there is nothing to add. `records` false: they are spoken of already. */
export function told(h: Held, records = true): string {
  let said = "";
  if (records && h.folder === null && h.records.length > 0) said += `\nThere are records of ${h.records.length} ${h.records.length === 1 ? "project" : "projects"} on this computer (\`adapt forget project\` works for one, \`adapt forget everything\` for all):${lines(h.records)}`;
  if (records && h.folder !== null && h.records.length > 0) said += `\nThere are records for folders that belong together with this one; --project with one of them reaches them:${lines(h.records)}`;
  if (records && h.gone.length > 0) said += `\nThese folders are not there any more, but have records. If one of them was renamed to this, give its old path with --project:${lines(h.gone)}`;
  if (h.unmatched.length > 0) said += "\nThere are records that can not be matched to a folder: `adapt forget everything` removes them.";
  const named = (all: Listed["changes"]): string => lines([...new Set(all.map((c) => c.project))].map((p) => `${p} (${all.filter((c) => c.project === p).map((c) => c.id).join(", ")})`));
  if (h.changes.length > 0) said += `\nledger.jsonl in your .adapt folder holds what \`adapt start\` changed (and \`adapt servers\`), with copies of the settings file from before and after:${named(h.changes)}\nIt stays so that \`adapt undo\` can put these back; \`adapt forget everything\` removes it.`;
  if (h.lost.length > 0) said += `\nledger.jsonl in your .adapt folder also holds copies of settings files for these folders:${named(h.lost)}\nIf one of them is this project under an old name or place, its copy is still there; \`adapt forget everything\` removes it.`;
  if (h.ledger.unsure) said += "\nledger.jsonl in your .adapt folder can not be read in full, so it may name any project and hold a copy of its settings. `adapt forget everything` removes it.";
  if (h.looks.length > 0) said += `\ncheck-skills.json in your .adapt folder holds what \`adapt check-skills\` noted about the skills and settings of:${lines(h.looks)}\n\`adapt forget project\` removes it for one, \`adapt forget everything\` for all.`;
  else if (h.looksUnsure) said += "\ncheck-skills.json in your .adapt folder holds what `adapt check-skills` noted. `adapt forget everything` removes it.";
  if (h.blind.length > 0) said += `\nThese can not be looked at, so it is not known what they hold:${lines(h.blind)}`;
  return said;
}
