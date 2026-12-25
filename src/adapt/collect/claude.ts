// What `hooks` and `history` have in common: both take the same facts from the same files, so that the same event gets the same number and is never counted twice.

import { lstatSync, readdirSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { facts, start } from "./transcript.ts";
import type { Cursor, Fact, Skipped } from "./transcript.ts";
import type { Desk, Draft, Emits, HookEvent } from "./types.ts";

const base = { version: 1, basis: "observed", text: false, sensitivity: "low", days: 90, may_leave: "never" } as const;
export const EMITS: readonly Emits[] = [
  { ...base, kind: "prompt.submitted", basis: "stated", authors: ["person", "automation"], text: true, sensitivity: "high", fields: { chars: "number", pasted_spans: "number", pasted_chars: "number", quoted_chars: "number", text_left_out: "string", command: "string", while_working: "boolean" } },
  { ...base, kind: "action.replied", authors: ["agent"], fields: {} },
  { ...base, kind: "action.interrupted", authors: ["person", "host"], fields: { reason: "string" } },
  { ...base, kind: "action.tool", authors: ["agent"], fields: { tool: "string", ok: "boolean", refused_by_person: "boolean", skill: "string" } },
];

export function draft(f: Fact, origin: string): Draft | null {
  const d = { at: f.at, session: f.session, ref: `turn:${f.turn}`, key: f.key, origin };
  switch (f.type) {
    case "prompt": {
      const { text, chars, pasted, pasted_chars, quoted_chars, left_out, command } = f.typed;
      // the words of a program are not kept at all
      const theirs = f.author === "person";
      return { ...d, kind: "prompt.submitted", author: f.author, text: theirs ? text : null, body: { chars, pasted_spans: pasted, pasted_chars, quoted_chars, text_left_out: theirs ? left_out : "not typed by the person", command: theirs ? command : null, while_working: f.during } };
    }
    case "replied":
      return { ...d, kind: "action.replied", author: "agent", body: {} };
    case "interrupted":
      return { ...d, kind: "action.interrupted", author: "person", body: { reason: null } };
    case "tool":
      return { ...d, kind: "action.tool", author: "agent", body: { tool: f.tool, ok: f.ok, refused_by_person: f.refused, skill: f.skill } };
    default:
      return null;
  }
}

const sessions = (claude: string): string => join(claude, "projects");
export const inside = (folder: string, path: string): boolean => resolve(path).startsWith(resolve(folder) + sep);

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
    if (size !== undefined && size !== s.cursor.offset) {
      s.at = now;
      // what is older than the person's yes belongs to `history`
      for (const f of facts(path, s.cursor, skipped)) if (f.at >= desk.since) yield f;
    }
    if (!s.cursor.idle && size !== undefined && now - s.at < 600_000) busy.now = true;
    if (now - s.at > FORGET_AFTER) delete seen[path];
  }
  tell(desk, skipped);
  desk.save("sessions.json", seen);
}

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
