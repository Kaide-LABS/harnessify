// Every change is one line in the ledger, written with its price before the change is made, and is undone in one step. What can be changed, all in the project's
// `.claude/settings.local.json`: `skillOverrides` (form 6), and one entry of `deniedMcpServers` or `disabledMcpjsonServers` (form 9).

import { createHash, randomUUID } from "node:crypto";
import { chmodSync, closeSync, fsyncSync, lstatSync, openSync, readFileSync, readdirSync, readlinkSync, rmSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { program } from "../../git.ts";
import { onlyMine } from "../collect/access.ts";
import { git } from "../collect/gitrun.ts";
import { flush, homeOf, replaceFile, Store } from "../collect/store.ts";
import { maskSecrets, visible } from "../text.ts";

export class Refused extends Error {}
/** `~/.adapt`, or `ADAPT_HOME`. */
export const adaptHome = (env: NodeJS.ProcessEnv = process.env): string => dirname(homeOf(env));
const ledgerFile = (home: string): string => join(home, "ledger.jsonl");
const hash = (b: Buffer | null): string | null => (b === null ? null : createHash("sha256").update(b).digest("hex"));

export interface Change {
  readonly id: string;
  readonly form: 6 | 9;
  readonly host: "claude-code";
  readonly project: string;
  readonly what: "skills to name-only" | "server taken away";
  /** Form 9: the one entry that was added; `skills` is then empty. */
  readonly server?: Server;
  readonly skills: readonly { name: string; tokens: number; why: string }[];
  /** Tokens saved at each start. */
  readonly saves: number;
  /** The whole file before, so that undo gives back the same bytes; null: there was none. */
  readonly before: string | null;
  readonly wrote: string;
  readonly made_folder: boolean;
  readonly accepted_at: string;
  /** The other fields of the plan's section 8. Phase 0 has no rules, and takes away, so it adds nothing. */
  readonly rule: null;
  readonly where: string;
  readonly wrote_hash: string;
  readonly why: string;
  readonly in_effect_from: "the next session";
  readonly undone_at: string | null;
  readonly by: "person";
  readonly adds_chars: 0;
  /** The disk's own number of the project folder: a folder of the same name that stands there later is another one. */
  readonly folder?: string | null;
}
/** null: there is no folder to ask, or the disk gives no numbers. */
function numberOf(folder: string): string | null {
  try {
    const { ino } = statSync(folder, { bigint: true });
    return ino === 0n ? null : String(ino);
  } catch {
    return null;
  }
}
/** Is the folder that stands there now another one than the one that was changed? False when that can not be told. */
export function moved(c: Change): boolean {
  const now = typeof c.folder === "string" ? numberOf(c.project) : null;
  return now !== null && now !== c.folder;
}
export interface Server { readonly name: string; readonly list: "deniedMcpServers" | "disabledMcpjsonServers" }
/** What the person said of a server, or was told once. `entry` is a salted hash of the entry that was spoken of: a changed entry is another server. */
export type Said = { readonly server: string; readonly say: "tool" | "suggested"; readonly salt: string; readonly entry: string; readonly at: string };
export type Line = Change | Said | { readonly id: string; readonly event: "undone" | "not-written"; readonly at: string };

export function ledger(home: string): { changes: (Change & { ended: "undone" | "not-written" | null })[]; said: Said[]; damaged: number } {
  let text = "";
  try {
    // a pipe would never end
    if (statSync(ledgerFile(home), { throwIfNoEntry: false })?.isFile() === false) throw Object.assign(new Error("not a file"), { code: "EISDIR" });
    text = readFileSync(ledgerFile(home), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  const changes = new Map<string, Change & { ended: "undone" | "not-written" | null }>();
  let damaged = 0;
  const said: Said[] = [];
  for (const raw of text.split("\n").filter((l) => l !== "")) {
    try {
      const l = JSON.parse(raw) as Line;
      if ("say" in l) said.push(l);
      else if ("event" in l) {
        const c = changes.get(l.id);
        if (c !== undefined) changes.set(l.id, { ...c, ended: l.event, undone_at: l.event === "undone" ? l.at : null });
      } else if (/^chg_\d{4,}$/.test(l.id) && typeof l.wrote === "string" && typeof l.project === "string" && Array.isArray(l.skills)) changes.set(l.id, { ...l, ended: null });
      else damaged++;
    } catch {
      damaged++;
    }
  }
  return { changes: [...changes.values()], said, damaged };
}
/** One more line, on the disk before this returns. */
function note(home: string, line: Line): void {
  const fd = openSync(ledgerFile(home), "a", 0o600);
  try {
    writeFileSync(fd, `\n${JSON.stringify(line)}\n`);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  flush(home, true);
  flush(dirname(home), true); // the folder itself can be new
}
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
  if (!st.isFile() || st.size > 2_000_000) throw new Refused(`${SHOWN} is not an ordinary file, or too large.`);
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
export const remember = (home: string, said: Said): void => alone(home, () => note(home, said));

type Settings = Record<string, unknown>;
/** The new text after `edit`; every other key keeps its value and its place. */
function rewrite(before: Buffer | null, edit: (all: Settings) => Settings): string {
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
  const next = edit(all);
  const indent = /\n([ \t]+)"/.exec(old)?.[1] ?? (before !== null && !old.trim().includes("\n") && old.trim() !== "{}" ? "" : "  ");
  const text = JSON.stringify(next, null, indent);
  return bom + (old.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text) + (/\r?\n$/.exec(old)?.[0] ?? "");
}

export const withOverrides = (before: Buffer | null, names: readonly string[]): string =>
  rewrite(before, (all) => ({ ...all, skillOverrides: { ...(all.skillOverrides as object | undefined), ...Object.fromEntries(names.map((n) => [n, "name-only"])) } }));

const listed = (all: Settings, s: Server): unknown[] => {
  const list = all[s.list] ?? [];
  if (!Array.isArray(list)) throw new Refused(`${SHOWN} does not have the shape of a settings file.`);
  return list;
};
const isEntry = (s: Server) => (e: unknown): boolean => (s.list === "disabledMcpjsonServers" ? e === s.name : (e as { serverName?: unknown } | null)?.serverName === s.name);
export function planServer(project: string, s: Server): Plan {
  const before = read(project);
  unseenByGit(project);
  return { project, before, after: rewrite(before, (all) => {
    if (listed(all, s).some(isEntry(s))) throw new Refused(`That server is already listed under "${s.list}" in ${SHOWN}.`);
    return { ...all, [s.list]: [...listed(all, s), s.list === "disabledMcpjsonServers" ? s.name : { serverName: s.name }] };
  }) };
}
/** The file without this one entry; a list that only Adapt made goes with it, whichever of its entries goes last. `all`: every change on record of this project. */
function without(now: Buffer, s: Server, all: readonly Change[]): string {
  const had = !all.some((c) => c.server?.list === s.list && (c.before === null || (JSON.parse(c.before.replace(/^\uFEFF/, "")) as Settings)[s.list] === undefined));
  return rewrite(now, (all) => {
    if (!listed(all, s).some(isEntry(s))) return all; // taken out by hand already
    const rest = listed(all, s).filter((e) => !isEntry(s)(e));
    const next = { ...all, [s.list]: rest };
    if (rest.length === 0 && !had) delete next[s.list];
    return next;
  });
}

export interface Plan { readonly project: string; readonly before: Buffer | null; readonly after: string }
/** Everything that can forbid the write, before the person is asked. */
export function plan(project: string, names: readonly string[]): Plan {
  const before = read(project);
  unseenByGit(project);
  return { project, before, after: withOverrides(before, names) };
}

/** The repository's own folder for git, which git never shows; null: there is no repository. */
function gitFolder(project: string): string | null {
  for (let at = project; ; at = dirname(at)) {
    const dot = join(at, ".git");
    const st = lstatSync(dot, { throwIfNoEntry: false });
    if (st?.isDirectory() === true) return dot;
    if (st?.isFile() === true) {
      const to = /^gitdir: (.+?)\r?$/m.exec(readFileSync(dot, "utf8").slice(0, 4000))?.[1];
      return to === undefined ? null : resolve(at, to);
    }
    if (dirname(at) === at) return null;
  }
}
const OURS = /^(?:settings\.local\.json\.|adapt-settings-)[0-9a-f-]{36}\.tmp$/;
/** Copies that a killed command left behind. They can hold what is private in the settings file. */
function leftovers(project: string): void {
  for (const folder of [join(project, ".claude"), gitFolder(project)])
    if (folder !== null && statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true) for (const f of readdirSync(folder)) if (OURS.test(f)) rmSync(join(folder, f), { force: true });
}
function put(project: string, data: string | Buffer): void {
  const file = settingsOf(project);
  const mode = lstatSync(file, { throwIfNoEntry: false })?.mode;
  const aside = gitFolder(project);
  const made = lstatSync(dirname(file), { throwIfNoEntry: false }) === undefined;
  try {
    // the new file is made where git does not look: a kill before the rename must leave nothing that could be committed
    replaceFile(file, data as string, aside === null ? undefined : join(aside, `adapt-settings-${randomUUID()}.tmp`), true);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EXDEV") throw e;
    replaceFile(file, data as string, undefined, true); // the folder of git is on another disk
  }
  if (made) flush(project, true);
  if (mode !== undefined) chmodSync(file, mode & 0o777);
}

export function apply(home: string, p: Plan, skills: Change["skills"], saves: number, server?: Server): Change {
  return alone(home, () => {
    unseenByGit(p.project);
    if (hash(read(p.project)) !== hash(p.before)) throw new Refused(`${SHOWN} changed since it was read. Run the command again.`);
    leftovers(p.project);
    const last = ledger(home).changes.reduce((n, c) => Math.max(n, Number(c.id.slice(4))), 0);
    const change: Change = {
      id: `chg_${String(last + 1).padStart(4, "0")}`, ...(server === undefined ? { form: 6, what: "skills to name-only" } as const : { form: 9, what: "server taken away", server } as const), host: "claude-code", project: p.project, skills, saves,
      before: p.before === null ? null : p.before.toString("utf8"), wrote: p.after, made_folder: lstatSync(join(p.project, ".claude"), { throwIfNoEntry: false }) === undefined, accepted_at: new Date().toISOString(),
      rule: null, where: SHOWN, wrote_hash: hash(Buffer.from(p.after)) as string, why: server === undefined ? skills.map((s) => `${s.name}: ${s.why}`).join("; ") : "chosen by the person", in_effect_from: "the next session", undone_at: null, by: "person", adds_chars: 0, folder: numberOf(p.project),
    };
    note(home, change);
    try {
      put(p.project, p.after);
    } catch (e) {
      // it can have failed after the file took its place: then the change is there, and stays on record as one that is
      if (hash(read(p.project)) !== hash(Buffer.from(p.after))) note(home, { id: change.id, event: "not-written", at: new Date().toISOString() });
      throw e;
    }
    return change;
  });
}

/** The name of a server comes from files that others can write: this is how it is said on a screen. */
export const spoken = (name: string): string => visible(maskSecrets(name.slice(0, 120)));
/** What a change left in the file, in words. */
const leftBy = (c: Change): string => (c.server === undefined ? `the "name-only" lines of ${c.skills.map((s) => `"${s.name}"`).join(", ")} under "skillOverrides"` : `the entry "${spoken(c.server.name)}" under "${c.server.list}"`);
const byHand = (c: Change): string => `If ${c.server === undefined ? 'it was moved, remove the "name-only" lines from "skillOverrides"' : `it was moved, remove ${leftBy(c)}`} in its settings file by hand.`;

export interface Undone {
  readonly done: boolean;
  /** Form 9, the file was changed since: only Adapt's entry was taken out. */
  readonly entryOnly?: boolean;
  /** Form 9, the settings file is not there any more: there was nothing to take out. */
  readonly gone?: boolean;
  /** When not done: what is different from what Adapt wrote. Names of keys only; other values are not ours to show. */
  readonly differs: readonly string[];
}
export function undo(home: string, id: string): Undone {
  return alone(home, () => {
    const { changes } = ledger(home);
    const c = changes.find((c) => c.id === id);
    if (c === undefined) throw new Refused("There is no such change. `adapt undo` lists them.");
    if (c.ended !== null) throw new Refused(c.ended === "undone" ? "That change was undone already." : "That change was never written.");
    // a folder that was moved keeps what was set in it: nothing may then count as put back
    let there = false;
    try {
      there = statSync(c.project, { throwIfNoEntry: false })?.isDirectory() === true;
    } catch {
      throw new Refused("The folder of that change can not be looked at, so nothing was changed. The change stays on record.");
    }
    if (!there) throw new Refused('The folder of that change is not there any more, so nothing was changed. ' + byHand(c));
    leftovers(c.project);
    const now = read(c.project);
    const before = c.before === null ? null : Buffer.from(c.before);
    // another folder under the old name, without what Adapt wrote: the one that was changed is somewhere else and keeps it
    if (hash(now) !== hash(Buffer.from(c.wrote)) && moved(c)) throw new Refused('Another folder stands where that change was made, so nothing was changed. ' + byHand(c).replace("it was moved", "the changed one was moved"));
    if (hash(now) === hash(Buffer.from(c.wrote))) {
      if (before !== null) put(c.project, before);
      else {
        rmSync(settingsOf(c.project), { force: true });
        flush(join(c.project, ".claude"), true);
      }
    } else if (hash(now) !== hash(before)) {
      const here = changes.filter((x) => x.project === c.project);
      if (c.server === undefined) {
        const later = here.filter((x) => x.ended === null && x.server !== undefined && x.accepted_at > c.accepted_at).map((x) => x.id);
        return { done: false, differs: [...differences(c, now), ...(later.length === 0 ? [] : [`changed later by Adapt itself: put back ${later.reverse().join(", then ")} first, then this one`])] };
      }
      // Claude Code writes into this file too: then only the one entry goes, and everything else stays
      if (now !== null) {
        const text = without(now, c.server, here);
        // undone in another order than made: the last one gives back the first file, byte for byte, or none
        const first = here.find((x) => x.before !== null && rewrite(Buffer.from(x.before), (all) => all) === text);
        if (first === undefined && text.trim() === "{}" && here.some((x) => x.before === null)) {
          rmSync(settingsOf(c.project), { force: true });
          flush(join(c.project, ".claude"), true);
          removeFolder(c.project, here);
        } else put(c.project, first === undefined ? text : Buffer.from(first.before as string));
      }
      note(home, { id, event: "undone", at: new Date().toISOString() });
      return { done: true, differs: [], ...(now === null ? { gone: true } : { entryOnly: true }) };
    }
    // the folder that was made for the file goes too, also when the file was deleted by hand
    if (before === null) removeFolder(c.project, [c]);
    note(home, { id, event: "undone", at: new Date().toISOString() });
    return { done: true, differs: [] };
  });
}
/** The folder that Adapt made for the file, when nothing else is in it. */
function removeFolder(project: string, by: readonly Change[]): void {
  const folder = join(project, ".claude");
  if (!by.some((c) => c.made_folder) || lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() !== true || readdirSync(folder).length > 0) return;
  rmdirSync(folder);
  flush(project, true);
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

export interface Listed {
  /** Every change on record, also those that were undone: each holds its copies. */
  readonly changes: ReturnType<typeof ledger>["changes"];
  /** The list is there and can not be read in full: it can hold more than `changes`. */
  readonly unsure: boolean;
  /** ledger.jsonl is a link to this file. */
  readonly link: string | null;
}
export function listOfChanges(home: string): Listed {
  let link: string | null = null;
  try {
    const st = lstatSync(ledgerFile(home), { throwIfNoEntry: false });
    if (st === undefined) return { changes: [], unsure: false, link };
    if (st.isSymbolicLink()) link = resolve(home, readlinkSync(ledgerFile(home)));
    // a pipe would never end, and a link can lead to one
    if (statSync(ledgerFile(home), { throwIfNoEntry: false })?.isFile() !== true) return { changes: [], unsure: true, link };
    const { changes, damaged } = ledger(home);
    return { changes, unsure: damaged > 0, link };
  } catch {
    return { changes: [], unsure: true, link };
  }
}
const inEffect = (l: Listed): Change[] => l.changes.filter((c) => c.ended === null);
const stays = (l: Listed): string => (l.link === null ? "" : ` ledger.jsonl is a link: only the link goes, and the file it leads to stays, with its copies of settings files: ${l.link}`);
/** What `adapt forget everything` says before it asks. Paths and names go to the screen of the person only. */
export function beforeForgetting(l: Listed): string {
  const open = inEffect(l);
  const unknown = l.unsure ? " The list of changes by `adapt start` can not be read in full: undo ends also for changes that can not be named here, and what they set stays in the .claude/settings.local.json of those projects." : "";
  const known = open.length === 0 ? "" : ` With the list of changes by \`adapt start\` and \`adapt servers\` and its copies of settings files goes undo: \`adapt undo\` can not put back ${open.map((c) => `${c.id} (in ${c.project})`).join(", ")} any more.`;
  return `${known}${unknown}${stays(l)}${known === "" && unknown === "" ? "" : " To undo first, answer no."}`;
}
/** And after: what stays in the settings files, which are the person's and not ours. */
export function staying(l: Listed): string {
  const named = inEffect(l).map((c) => ` What ${c.id} set stays in ${settingsOf(c.project)} if that file is still there; to take it out, remove ${leftBy(c)}.`).join("");
  return `${named}${l.unsure ? ' The list of changes could not be read in full: what else `adapt start` set stays in .claude/settings.local.json of those projects; look for "name-only" under "skillOverrides", and for entries under "deniedMcpServers" and "disabledMcpjsonServers". Copies that a stopped command left in their .git or .claude folders could not be looked for.' : ""}`;
}
/** Removes the ledger (of a link, only the link) and copies that a killed command left. `left`: projects where such a copy could not be removed. */
export function forgetLedger(home: string): { removed: boolean; left: string[] } {
  const there = (): boolean => lstatSync(ledgerFile(home), { throwIfNoEntry: false }) !== undefined;
  const left: string[] = [];
  if (!there()) return { removed: true, left };
  const { changes } = listOfChanges(home);
  try {
    alone(home, () => {
      for (const project of new Set(changes.map((c) => c.project)))
        try {
          leftovers(project);
        } catch {
          left.push(project);
        }
    });
  } catch {
    left.push(...new Set(changes.map((c) => c.project))); // the others are at work: none was looked at
  }
  try {
    rmSync(ledgerFile(home), { recursive: true, force: true });
    rmSync(join(home, "mirror.lock"), { recursive: true, force: true });
    if (readdirSync(home).length === 0) rmdirSync(home);
  } catch {
    // said by the caller
  }
  return { removed: !there(), left };
}
