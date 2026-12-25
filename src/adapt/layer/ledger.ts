// Every change is one line in the ledger, written with its price before the change is made, and is undone in one step. The only thing that can be changed in phase 0 is
// `skillOverrides` in the project's `.claude/settings.local.json`.

import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, lstatSync, readFileSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { program } from "../../git.ts";
import { onlyMine } from "../collect/access.ts";
import { git } from "../collect/gitrun.ts";
import { homeOf, replaceFile, Store } from "../collect/store.ts";

export class Refused extends Error {}
/** `~/.adapt`, or `ADAPT_HOME`. */
export const adaptHome = (env: NodeJS.ProcessEnv = process.env): string => dirname(homeOf(env));
const ledgerFile = (home: string): string => join(home, "ledger.jsonl");
const hash = (b: Buffer | null): string | null => (b === null ? null : createHash("sha256").update(b).digest("hex"));

export interface Change {
  readonly id: string;
  readonly form: 6;
  readonly host: "claude-code";
  readonly project: string;
  readonly what: "skills to name-only";
  readonly skills: readonly { name: string; tokens: number; why: string }[];
  /** Tokens saved at each start. */
  readonly saves: number;
  /** The whole file before, so that undo gives back the same bytes; null: there was none. */
  readonly before: string | null;
  readonly wrote: string;
  readonly made_folder: boolean;
  readonly accepted_at: string;
}
export type Line = Change | { readonly id: string; readonly event: "undone" | "not-written"; readonly at: string };

export function ledger(home: string): { changes: (Change & { ended: "undone" | "not-written" | null })[]; damaged: number } {
  let text = "";
  try {
    text = readFileSync(ledgerFile(home), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  const changes = new Map<string, Change & { ended: "undone" | "not-written" | null }>();
  let damaged = 0;
  for (const raw of text.split("\n").filter((l) => l !== "")) {
    try {
      const l = JSON.parse(raw) as Line;
      if ("event" in l) {
        const c = changes.get(l.id);
        if (c !== undefined) c.ended = l.event;
      } else if (/^chg_\d{4,}$/.test(l.id) && typeof l.wrote === "string" && typeof l.project === "string" && Array.isArray(l.skills)) changes.set(l.id, { ...l, ended: null });
      else damaged++;
    } catch {
      damaged++;
    }
  }
  return { changes: [...changes.values()], damaged };
}
const note = (home: string, line: Line): void => appendFileSync(ledgerFile(home), `\n${JSON.stringify(line)}\n`, { mode: 0o600 });
function alone<T>(home: string, work: () => T): T {
  onlyMine(home);
  const done = new Store(home).alone("mirror", 5000, () => ({ value: work() }));
  if (done === null) throw new Refused("Another `adapt` command is at work. Try again in ten seconds.");
  return done.value;
}

const settingsOf = (project: string): string => join(project, ".claude", "settings.local.json");
const SHOWN = ".claude/settings.local.json";
/** The bytes of the file, or null if there is none. A link is not followed: it can lead anywhere. */
function read(project: string): Buffer | null {
  for (const path of [join(project, ".claude"), settingsOf(project)]) if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true) throw new Refused(`${SHOWN} is, or lies behind, a link.`);
  const st = lstatSync(settingsOf(project), { throwIfNoEntry: false });
  if (st === undefined) return null;
  if (!st.isFile()) throw new Refused(`${SHOWN} is not an ordinary file.`);
  return readFileSync(settingsOf(project));
}
/** After a write `git status` must show nothing new. */
function unseenByGit(project: string): void {
  let at = project;
  while (lstatSync(join(at, ".git"), { throwIfNoEntry: false }) === undefined) {
    if (dirname(at) === at) return; // no repository
    at = dirname(at);
  }
  let run: (args: string[]) => Buffer | null;
  try {
    const path = program(project);
    run = (args) => git(path, project, args);
    if (run(["rev-parse", "--git-dir"]) === null) throw new Error("no answer");
  } catch {
    throw new Refused("git can not be asked here, so it is not known whether the file would show up in it.");
  }
  if (run(["ls-files", "--error-unmatch", "--", SHOWN]) !== null) throw new Refused(`${SHOWN} is tracked by git.`);
  if (run(["check-ignore", "-q", "--", SHOWN]) === null) throw new Refused(`git does not ignore ${SHOWN}. Add this line to .git/info/exclude, then run the command again:\n  **/${SHOWN}`);
}

const compact = (t: string): string => t.replace(/("(?:\\.|[^"\\])*")|\s+/g, "$1");
/** The new text with the keys set; every other key keeps its value and its place. */
export function withOverrides(before: Buffer | null, names: readonly string[]): string {
  const old = before === null ? "{}\n" : before.toString("utf8");
  const bom = old.startsWith("\uFEFF") ? "\uFEFF" : "";
  let all: Record<string, unknown>;
  try {
    all = JSON.parse(old.slice(bom.length)) as Record<string, unknown>;
  } catch {
    throw new Refused(`${SHOWN} is not valid JSON.`);
  }
  const object = (x: unknown): boolean => typeof x === "object" && x !== null && !Array.isArray(x);
  if (!object(all) || (all.skillOverrides !== undefined && !object(all.skillOverrides))) throw new Refused(`${SHOWN} does not have the shape of a settings file.`);
  // a key that stands twice, or a number that would be written another way, would not survive being written anew
  if (compact(old.slice(bom.length)) !== JSON.stringify(all) || (before !== null && !Buffer.from(old).equals(before))) throw new Refused(`${SHOWN} holds something that would not come out the same if it were written anew.`);
  const next = { ...all, skillOverrides: { ...(all.skillOverrides as object | undefined), ...Object.fromEntries(names.map((n) => [n, "name-only"])) } };
  const indent = /\n([ \t]+)"/.exec(old)?.[1] ?? (before !== null && !old.trim().includes("\n") && old.trim() !== "{}" ? "" : "  ");
  const text = JSON.stringify(next, null, indent);
  return bom + (old.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text) + (/\r?\n$/.exec(old)?.[0] ?? "");
}

export interface Plan { readonly project: string; readonly before: Buffer | null; readonly after: string }
/** Everything that can forbid the write, before the person is asked. */
export function plan(project: string, names: readonly string[]): Plan {
  const before = read(project);
  unseenByGit(project);
  return { project, before, after: withOverrides(before, names) };
}

function put(project: string, data: string | Buffer): void {
  const file = settingsOf(project);
  const mode = lstatSync(file, { throwIfNoEntry: false })?.mode;
  replaceFile(file, data as string);
  if (mode !== undefined) chmodSync(file, mode & 0o777);
}

export function apply(home: string, p: Plan, skills: Change["skills"], saves: number): Change {
  return alone(home, () => {
    unseenByGit(p.project);
    if (hash(read(p.project)) !== hash(p.before)) throw new Refused(`${SHOWN} changed since it was read. Run the command again.`);
    const last = ledger(home).changes.reduce((n, c) => Math.max(n, Number(c.id.slice(4))), 0);
    const change: Change = {
      id: `chg_${String(last + 1).padStart(4, "0")}`, form: 6, host: "claude-code", project: p.project, what: "skills to name-only", skills, saves,
      before: p.before === null ? null : p.before.toString("utf8"), wrote: p.after, made_folder: lstatSync(join(p.project, ".claude"), { throwIfNoEntry: false }) === undefined, accepted_at: new Date().toISOString(),
    };
    note(home, change);
    try {
      put(p.project, p.after);
    } catch (e) {
      note(home, { id: change.id, event: "not-written", at: new Date().toISOString() });
      throw e;
    }
    return change;
  });
}

export interface Undone {
  readonly done: boolean;
  /** When not done: what is different from what Adapt wrote. Names of keys only; other values are not ours to show. */
  readonly differs: readonly string[];
}
export function undo(home: string, id: string): Undone {
  return alone(home, () => {
    const c = ledger(home).changes.find((c) => c.id === id);
    if (c === undefined) throw new Refused("There is no such change. `adapt undo` lists them.");
    if (c.ended !== null) throw new Refused(c.ended === "undone" ? "That change was undone already." : "That change was never written.");
    const now = read(c.project);
    const before = c.before === null ? null : Buffer.from(c.before);
    if (hash(now) === hash(Buffer.from(c.wrote))) {
      if (before !== null) put(c.project, before);
      else {
        rmSync(settingsOf(c.project), { force: true });
        if (c.made_folder && readdirSync(join(c.project, ".claude")).length === 0) rmdirSync(join(c.project, ".claude"));
      }
    } else if (hash(now) !== hash(before)) return { done: false, differs: differences(c, now) };
    note(home, { id, event: "undone", at: new Date().toISOString() });
    return { done: true, differs: [] };
  });
}
function differences(c: Change, now: Buffer | null): string[] {
  if (now === null) return ["the file is not there any more"];
  let is: Record<string, any>;
  try {
    is = JSON.parse(now.toString("utf8").replace(/^\uFEFF/, "")) as Record<string, any>;
  } catch {
    return ["the file is not valid JSON any more"];
  }
  const was = JSON.parse(c.wrote.replace(/^\uFEFF/, "")) as Record<string, any>;
  const out = c.skills.map((s) => (is?.skillOverrides?.[s.name] === "name-only" ? `skillOverrides "${s.name}": still name-only, as Adapt wrote it` : `skillOverrides "${s.name}": no longer as Adapt wrote it`));
  const changed = [...new Set([...Object.keys(was), ...Object.keys(is ?? {})])].filter((k) => JSON.stringify(was[k]) !== JSON.stringify(is?.[k]));
  return [...out, ...(changed.length === 0 ? ["only the layout of the file differs"] : changed.map((k) => `changed since Adapt wrote it: the key "${k}"`))];
}
