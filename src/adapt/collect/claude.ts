// What `hooks` and `history` have in common: both take the same facts from the same files, so that the same event gets the same number and is never counted twice.

import { lstatSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { filter } from "./filter.ts";
import { coarse, COMMANDS, pick, SESSION_FILE } from "./form.ts";
import { labels, UNLABELLED } from "./label.ts";
import { close, facts, start, wordsAt } from "./transcript.ts";
import type { Cursor, Fact, Skipped } from "./transcript.ts";
import type { Desk, Draft, HookEvent } from "./types.ts";

export const EMITS = ["prompt.submitted", "action.replied", "action.interrupted", "action.tool", "action.turn"] as const;

/** Is a word of the person's own list in it? */
const listed = (names: readonly string[]) => (text: string): boolean => names.length > 0 && filter(text, names).text.includes("[[LISTED_");
/** What is kept of a fact. The words of a message are looked at here, in memory, and only labels come out. */
export function draft(f: Fact, names: readonly string[]): Draft | null {
  const d = { at: f.at, session: f.session, turn: f.turn, key: f.key };
  switch (f.type) {
    case "prompt": {
      const { text, chars, pasted, quoted_chars, command } = f.typed;
      const said = f.author === "person" ? labels({ text, chars, pasted, quoted: quoted_chars, command: pick(COMMANDS, command), before: f.before ?? null, hidden: listed(names) }) : UNLABELLED;
      return { ...d, kind: "prompt.submitted", author: f.author, body: { ...said, while_working: f.during, repeated: false } };
    }
    case "replied":
      return { ...d, kind: "action.replied", author: "agent", body: {} };
    case "interrupted":
      return { ...d, kind: "action.interrupted", author: "person", body: { reason: null } };
    case "turn": {
      const { model, effort, permission_mode, input, output, cache_read, cache_write, asked } = f;
      return { ...d, kind: "action.turn", author: "agent", body: { model, effort, permission_mode, input: coarse(input), output: coarse(output), cache_read: coarse(cache_read), cache_write: coarse(cache_write), asked } };
    }
    case "tool":
      return { ...d, kind: "action.tool", author: "agent", body: { tool: f.tool, ok: f.ok, refused_by_person: f.refused, skill: f.skill } };
    default:
      return null;
  }
}

const sessions = (claude: string): string => join(claude, "projects");
export const inside = (folder: string, path: string): boolean => resolve(path).startsWith(resolve(folder) + sep);

/** Where an edit stands in Claude Code's own files, to find its path again: we remember no name of a file. */
export interface Place { readonly file: string; readonly at: number }
export type Local = Fact & { readonly place?: Place };
/**
 * Only what happened in this project. An edit that was made from elsewhere is known as a change of that file, so that nobody is taken for its author. A message gets the one before it for comparing; what
 * is remembered of that is its place in the file.
 */
export function* here(desk: Desk, file: string, c: Cursor, all: Iterable<Fact>): Generator<Local> {
  let before = c.last === undefined ? null : wordsAt(file, c.last);
  for (const f of all)
    if (desk.owns(f.cwd)) {
      if (f.type === "prompt") {
        yield { ...f, before };
        before = f.author === "person" ? f.typed.text : null;
        c.last = c.offset;
      } else yield f.type === "edit" ? { ...f, place: { file: basename(file), at: c.offset } } : f;
    } else if (f.type === "edit" || f.type === "changed") yield { type: "changed", paths: f.type === "edit" ? [f.path] : f.paths, cwd: "", at: f.at, session: "", turn: "", key: "" };
}
export const reader = (desk: Desk) => ({ go: () => desk.go() });

/** The files that Claude Code reads its standing instructions from: how many, how large together, and when one was changed last. They are not opened. */
export function instructions(desk: Desk): [files: number, bytes: number, changed: number] {
  const files = [join(desk.claude, "CLAUDE.md"), ...rules(join(desk.claude, "rules"))];
  for (let at = desk.project; ; at = dirname(at)) {
    files.push(join(at, "CLAUDE.md"), join(at, "CLAUDE.local.md"), join(at, ".claude", "CLAUDE.md"), ...rules(join(at, ".claude", "rules")));
    if (dirname(at) === at) break;
  }
  const found = files.map((f) => statSync(f, { throwIfNoEntry: false })).filter((st) => st?.isFile() === true && st.size > 0);
  return [found.length, found.reduce((n, st) => n + (st?.size ?? 0), 0), Math.round(Math.max(0, ...found.map((st) => st?.mtimeMs ?? 0)))];
}
const rules = (folder: string): string[] => (statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".md")).sort().slice(0, 200).map((f) => join(folder, f)) : []);

/** Every message in the session files of this project, from their first line: to compare them, or to show one to the person again. */
export function* messagesAgain(desk: Desk): Generator<Local & { type: "prompt" }> {
  for (const { file } of sessionFiles(desk)) {
    const c = start();
    for (const f of here(desk, file, c, facts(file, c, { damaged: 0, long: 0 }, reader(desk)))) if (f.type === "prompt") yield f;
  }
}

/** The path of a session file by its name alone, which is all that we remember. */
export function locate(desk: Pick<Desk, "claude">, name: string): string | null {
  const root = sessions(desk.claude);
  if (!SESSION_FILE.test(name) || statSync(root, { throwIfNoEntry: false })?.isDirectory() !== true) return null;
  return readdirSync(root).map((d) => join(root, d, name)).find((f) => lstatSync(f, { throwIfNoEntry: false })?.isFile() === true) ?? null;
}

type Seen = Record<string, { cursor: Cursor; at: number }>;
const FORGET_AFTER = 3 * 86_400_000;
/** The facts written since the last time, in every session that was seen at work here. The event may bring a new one. */
export function* fresh(desk: Desk, event?: HookEvent, busy: { now: boolean } = { now: false }): Generator<Local> {
  const seen = desk.load<Seen>("sessions.json", {});
  const now = Date.now();
  const path = event?.transcript_path;
  const named = path !== undefined && inside(sessions(desk.claude), path) && SESSION_FILE.test(basename(path)) ? basename(path) : undefined;
  if (named !== undefined && seen[named] === undefined) seen[named] = { cursor: start(), at: now };
  const skipped: Skipped = { damaged: 0, long: 0 };
  for (const [name, s] of Object.entries(seen)) {
    const file = name === named ? (path as string) : locate(desk, name);
    // the folder of a session is kept as "this project" or not at all
    if (s.cursor.going?.cwd === ".") s.cursor.going.cwd = desk.project;
    const size = file === null ? undefined : statSync(file, { throwIfNoEntry: false })?.size;
    const from = s.cursor.offset;
    skipped.more = false;
    // what is older than the person's yes belongs to `history`
    if (file !== null && size !== undefined && size !== from) for (const f of here(desk, file, s.cursor, facts(file, s.cursor, skipped, reader(desk)))) if (f.at >= desk.since) yield f;
    if (s.cursor.offset !== from) s.at = now;
    // nothing more comes of a turn when the session is over or has long been silent
    else if (s.cursor.idle && now - s.at > 60_000) yield* rest(desk, s.cursor);
    if (s.cursor.idle && !skipped.more && name === named && event?.hook_event_name === "SessionEnd") yield* rest(desk, s.cursor);
    if (size !== undefined && (skipped.more || (!s.cursor.idle && now - s.at < 600_000))) busy.now = true;
    if (s.cursor.going) s.cursor.going.cwd = desk.owns(s.cursor.going.cwd) ? "." : "";
    if (now - s.at > FORGET_AFTER) delete seen[name];
  }
  tell(desk, skipped);
  desk.save("sessions.json", seen);
}

const rest = function* (desk: Desk, c: Cursor): Generator<Fact> {
  for (const f of close(c)) if (desk.owns(f.cwd) && f.at >= desk.since) yield f;
};

export function tell(desk: Desk, s: Skipped): void {
  if (s.damaged > 0) desk.note(`${s.damaged} lines of the session files were damaged and could not be read`);
  if (s.long > 0) desk.note(`${s.long} lines of the session files were longer than 16 MB and were not read`);
}

/** The session files that Claude Code has for this project, by the folder that stands in them: two projects can share a folder there. */
export function* sessionFiles(desk: Pick<Desk, "claude" | "project">): Generator<{ file: string; size: number; changed: number }> {
  const root = sessions(desk.claude);
  // Claude Code makes the name of its folder from the path; very long ones are cut
  const name = desk.project.replace(/[^A-Za-z0-9]/g, "-").slice(0, 180).toLowerCase();
  if (statSync(root, { throwIfNoEntry: false })?.isDirectory() !== true) return;
  for (const folder of readdirSync(root).filter((f) => f.toLowerCase().startsWith(name))) {
    if (statSync(join(root, folder), { throwIfNoEntry: false })?.isDirectory() !== true) continue;
    for (const f of readdirSync(join(root, folder)).filter((f) => f.endsWith(".jsonl"))) {
      const file = join(root, folder, f);
      const st = lstatSync(file, { throwIfNoEntry: false });
      if (st?.isFile() === true) yield { file, size: st.size, changed: Math.round(st.mtimeMs) };
    }
  }
}
