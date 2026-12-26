// What `hooks` and `history` have in common: both take the same facts from the same files, so that the same event gets the same number and is never counted twice.

import { lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { printOf } from "./seal.ts";
import { close, facts, start } from "./transcript.ts";
import type { Cursor, Fact, Skipped } from "./transcript.ts";
import type { Desk, Draft, Emits, HookEvent } from "./types.ts";

const base = { version: 1, basis: "observed", text: false, sensitivity: "low", days: 90, may_leave: "never" } as const;
export const EMITS: readonly Emits[] = [
  { ...base, kind: "prompt.submitted", basis: "stated", authors: ["person", "automation"], text: true, sensitivity: "high", may_leave: "same_route", fields: { chars: "number", pasted_spans: "number", pasted_chars: "number", quoted_chars: "number", text_left_out: "string", command: "string", while_working: "boolean" } },
  { ...base, kind: "action.replied", authors: ["agent"], fields: {} },
  { ...base, kind: "action.interrupted", authors: ["person", "host"], fields: { reason: "string" } },
  { ...base, kind: "action.tool", authors: ["agent"], fields: { tool: "string", ok: "boolean", refused_by_person: "boolean", skill: "string" } },
  { ...base, kind: "action.turn", authors: ["agent"], fields: { model: "string", effort: "string", version: "string", permission_mode: "string", branch: "string", input: "number", output: "number", cache_read: "number", cache_write: "number", asked: "boolean" } },
];
/** What only the moment itself can tell; `history` finds none of it. */
export const SETUP: Emits = { ...base, kind: "session.setup", authors: ["host"], fields: { branch: "string", commit: "string", instructions: "string" } };

export function draft(f: Fact, origin: string): Draft | null {
  const d = { at: f.at, session: f.session, ref: `turn:${f.turn}`, key: f.key, origin };
  switch (f.type) {
    case "prompt": {
      const { text, chars, pasted, pasted_chars, quoted_chars, left_out, command } = f.typed;
      // the words of a program are not kept at all
      const theirs = f.author === "person";
      return { ...d, kind: "prompt.submitted", author: f.author, text: theirs ? text : null, body: { chars, pasted_spans: pasted, pasted_chars, quoted_chars, text_left_out: theirs ? left_out : "not-typed", command: theirs ? command : null, while_working: f.during } };
    }
    case "replied":
      return { ...d, kind: "action.replied", author: "agent", body: {} };
    case "interrupted":
      return { ...d, kind: "action.interrupted", author: "person", body: { reason: null } };
    case "turn": {
      const { model, effort, version, permission_mode, branch, input, output, cache_read, cache_write, asked } = f;
      return { ...d, kind: "action.turn", author: "agent", body: { model, effort, version, permission_mode, branch, input, output, cache_read, cache_write, asked } };
    }
    case "tool":
      return { ...d, kind: "action.tool", author: "agent", body: { tool: f.tool, ok: f.ok, refused_by_person: f.refused, skill: f.skill } };
    default:
      return null;
  }
}

const sessions = (claude: string): string => join(claude, "projects");
export const inside = (folder: string, path: string): boolean => resolve(path).startsWith(resolve(folder) + sep);

/** Only what happened in this project. An edit that was made from elsewhere is known as a change of that file, so that nobody is taken for its author. */
export function* here(desk: Desk, all: Iterable<Fact>): Generator<Fact> {
  for (const f of all)
    if (desk.owns(f.cwd)) yield f;
    else if (f.type === "edit" || f.type === "changed") yield { type: "changed", paths: f.type === "edit" ? [f.path] : f.paths, cwd: "", at: f.at, session: "", turn: "", key: "" };
}
export const reader = (desk: Desk) => ({ go: () => desk.go(), print: (text: string) => printOf(desk.key, text) });

/** The files that Claude Code reads its standing instructions from, as one fingerprint. What they import with @ is not followed. */
export function instructions(desk: Desk): string | null {
  const files = [join(desk.claude, "CLAUDE.md"), ...rules(join(desk.claude, "rules"))];
  for (let at = desk.project; ; at = dirname(at)) {
    files.push(join(at, "CLAUDE.md"), join(at, "CLAUDE.local.md"), join(at, ".claude", "CLAUDE.md"), ...rules(join(at, ".claude", "rules")));
    if (dirname(at) === at) break;
  }
  const texts = files.map((f) => {
    const st = statSync(f, { throwIfNoEntry: false });
    return st?.isFile() === true && st.size < 1_000_000 ? readFileSync(f, "utf8") : "";
  });
  return texts.every((t) => t === "") ? null : printOf(desk.key, JSON.stringify(texts.filter((t) => t !== "")));
}
const rules = (folder: string): string[] => (statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".md")).sort().slice(0, 200).map((f) => join(folder, f)) : []);

/** Every message of the person in the session files of this project, from their first line: to set right what an older rule recorded. */
export function* messagesAgain(desk: Desk): Generator<Draft> {
  for (const { file } of sessionFiles(desk))
    for (const f of here(desk, facts(file, start(), { damaged: 0, long: 0 }, reader(desk)))) {
      const d = f.type === "prompt" && f.author === "person" ? draft(f, "session file") : null;
      if (d !== null) yield d;
    }
}

type Seen = Record<string, { cursor: Cursor; at: number }>;
const FORGET_AFTER = 3 * 86_400_000;
/** The facts written since the last time, in every session that was seen at work here. The event may bring a new one. */
export function* fresh(desk: Desk, event?: HookEvent, busy: { now: boolean } = { now: false }): Generator<Fact> {
  const seen = desk.load<Seen>("sessions.json", {});
  const now = Date.now();
  const file = event?.transcript_path;
  if (file !== undefined && seen[file] === undefined && inside(sessions(desk.claude), file)) seen[file] = { cursor: start(), at: now };
  const skipped: Skipped = { damaged: 0, long: 0 };
  for (const [path, s] of Object.entries(seen)) {
    const size = statSync(path, { throwIfNoEntry: false })?.size;
    const from = s.cursor.offset;
    skipped.more = false;
    // what is older than the person's yes belongs to `history`
    if (size !== undefined && size !== from) for (const f of here(desk, facts(path, s.cursor, skipped, reader(desk)))) if (f.at >= desk.since) yield f;
    if (s.cursor.offset !== from) s.at = now;
    // nothing more comes of a turn when the session is over or has long been silent
    else if (s.cursor.idle && now - s.at > 60_000) yield* rest(desk, s.cursor);
    if (s.cursor.idle && !skipped.more && path === file && event?.hook_event_name === "SessionEnd") yield* rest(desk, s.cursor);
    if (size !== undefined && (skipped.more || (!s.cursor.idle && now - s.at < 600_000))) busy.now = true;
    if (now - s.at > FORGET_AFTER) delete seen[path];
  }
  tell(desk, skipped);
  desk.save("sessions.json", seen);
}

const rest = function* (desk: Desk, c: Cursor): Generator<Fact> {
  for (const f of here(desk, close(c))) if (f.at >= desk.since) yield f;
};

export function tell(desk: Desk, s: Skipped): void {
  if (s.damaged > 0) desk.note(`${s.damaged} lines of the session files were damaged and could not be read`);
  if (s.long > 0) desk.note(`${s.long} lines of the session files were longer than 16 MB and were not read`);
}

/** The session files that Claude Code has for this project, by the folder that stands in them: two projects can share a folder there. */
export function* sessionFiles(desk: Desk): Generator<{ file: string; size: number; changed: number }> {
  const root = sessions(desk.claude);
  // Claude Code makes the name of its folder from the path; very long ones are cut
  const name = desk.project.replace(/[^A-Za-z0-9]/g, "-").slice(0, 180).toLowerCase();
  if (statSync(root, { throwIfNoEntry: false })?.isDirectory() !== true) return;
  for (const folder of readdirSync(root).filter((f) => f.toLowerCase().startsWith(name))) {
    if (statSync(join(root, folder), { throwIfNoEntry: false })?.isDirectory() !== true) continue;
    for (const f of readdirSync(join(root, folder)).filter((f) => f.endsWith(".jsonl"))) {
      const file = join(root, folder, f);
      const st = lstatSync(file, { throwIfNoEntry: false });
      if (st?.isFile() === true) yield { file, size: st.size, changed: st.mtimeMs };
    }
  }
}
