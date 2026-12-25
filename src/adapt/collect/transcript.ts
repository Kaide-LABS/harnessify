// Reads the session files that Claude Code writes (tried with 2.1.250, 2.1.328 and 2.1.358). It never writes to them. Only here is known how they look.
//
// Who wrote a prompt is taken from Claude Code's own mark on it, `origin: {kind: "human"}`, and from nothing else. The input of a hook does not have that mark: a prompt that the
// assistant scheduled for later arrives there exactly like a typed one.

import { closeSync, fstatSync, lstatSync, openSync, readSync } from "node:fs";

export interface Typed { readonly text: string | null; readonly chars: number; readonly pasted: number; readonly pasted_chars: number; readonly quoted_chars: number; readonly left_out: string | null; readonly command: string | null }
export type Fact = { readonly at: string; readonly session: string; /** Claude Code's number of the turn. */ readonly turn: string; /** The same in every copy of the entry. */ readonly key: string } & (
  | { readonly type: "prompt"; readonly author: "person" | "automation"; readonly typed: Typed; /** Sent while the assistant was still at work. */ readonly during: boolean }
  | { readonly type: "replied" }
  | { readonly type: "interrupted" }
  | { readonly type: "tool"; readonly tool: string; readonly ok: boolean; readonly refused: boolean; readonly skill: string | null }
  | { readonly type: "edit"; readonly path: string; readonly added: readonly string[]; readonly removed: readonly string[]; /** The file before the edit, if it is known. */ readonly before: string | null }
  /** Files changed by a command of the assistant; null: it can not be told which. */
  | { readonly type: "changed"; readonly paths: readonly string[] | null }
);

/** Where reading goes on the next time. */
export interface Cursor { offset: number; turn: string; replied: string; /** The assistant is not at work. */ idle: boolean; tools: Record<string, { name: string; skill: string | null; command: boolean }> }
export const start = (offset = 0): Cursor => ({ offset, turn: "", replied: "", idle: true, tools: {} });

/** A line longer than this is not read. Prompts and edits are far shorter. */
const LONGEST_LINE = 16_000_000;
const CHUNK = 1 << 20;
/** Longer text is hardly typed by hand. Versions before 2.1.3xx did not mark what was pasted. */
const TYPED = { chars: 1000, lines: 6 };
/** Commands that can change files without saying so. */
const CHANGES = /\b(?:git\s+(?:\S+\s+)*?(?:checkout|restore|reset|stash|revert|apply|am|pull|merge|rebase|switch|clean|cherry-pick)|sed|perl|awk|mv|rm|cp|tee|patch|truncate|dd|python3?|node|npx|prettier|eslint|biome|ruff|black|gofmt|rustfmt|(?:\S*\s)?(?:format|fmt|fix))\b|>/;

type Entry = Record<string, any>;
const HOST = /<(system-reminder|ide_[a-z_]+|task-notification|local-command-[a-z]+|bash-[a-z]+|command-message|user-prompt-submit-hook)\b[^>]*>[^]*?(?:<\/\1>|$)/g;

/** What the person typed, without what was pasted, quoted or added by the program. */
export function typed(input: string): Typed {
  let pasted = 0;
  let pasted_chars = 0;
  let text = input.replace(/<pasted_content(?: id="([^"]*)")?>([^]*?)(?:<\/pasted_content(?: id="\1")?>|$)/g, (_, __, inner: string) => (pasted++, (pasted_chars += inner.trim().length), " "));
  const command = /<command-name>\s*(\/[^\s<]{1,100})\s*<\/command-name>/.exec(text)?.[1] ?? /^\s*(\/[\w:-]{1,100})(?=\s|$)/.exec(text)?.[1] ?? null;
  if (command !== null) text = /<command-args>([^]*?)<\/command-args>/.exec(text)?.[1] ?? text.replace(/<command-name>[^]*?<\/command-name>/, "").replace(command, "");
  text = text.replace(HOST, " ");
  const all = text.length;
  text = text.replace(/```[^]*?(?:```|$)/g, " ").replace(/^[ \t]*>.*$/gm, "").replace(/\[Image #\d+\]|\[Pasted text #\d+[^\]]*\]/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  const long = text.length > TYPED.chars || text.split("\n").length > TYPED.lines;
  return { text: long || text === "" ? null : text, chars: text.length, pasted, pasted_chars, quoted_chars: Math.max(0, all - text.length), left_out: long ? "long" : null, command };
}

const textOf = (content: unknown): string | null => (typeof content === "string" ? content : Array.isArray(content) && content.every((c) => ["text", "image", "document"].includes(c?.type)) ? content.map((c) => (typeof c.text === "string" ? c.text : "")).join("\n") : null);
const lines = (t: unknown): string[] => (typeof t === "string" ? t.split(/\r?\n/) : []);

function* entry(e: Entry, c: Cursor): Generator<Fact> {
  if (e.isSidechain === true || typeof e.timestamp !== "string") return;
  const base = { at: e.timestamp, session: String(e.sessionId ?? ""), key: String(e.uuid ?? "") };
  if (e.type === "attachment") {
    const a = e.attachment ?? {};
    if (a.type !== "queued_command" || a.commandMode !== "prompt") return;
    const text = textOf(a.prompt);
    const person = a.origin?.kind === "human" && a.isMeta !== true;
    if (text !== null) yield { ...base, key: String(a.source_uuid ?? e.uuid), turn: c.turn, type: "prompt", author: person ? "person" : "automation", typed: typed(text), during: true };
    return;
  }
  if (e.type === "assistant") {
    if (e.isApiErrorMessage === true || c.turn === "") return;
    c.idle = e.message?.stop_reason === "end_turn";
    if (c.replied !== c.turn) {
      c.replied = c.turn;
      yield { ...base, key: `${c.turn}:replied`, turn: c.turn, type: "replied" };
    }
    for (const b of Array.isArray(e.message?.content) ? e.message.content : [])
      if (b?.type === "tool_use" && typeof b.id === "string") c.tools[b.id] = { name: String(b.name), skill: b.name === "Skill" && typeof b.input?.skill === "string" ? b.input.skill : null, command: typeof b.input?.command === "string" && CHANGES.test(b.input.command) };
    return;
  }
  if (e.type !== "user" || e.isCompactSummary === true) return;
  const content = e.message?.content;
  if (typeof e.promptId === "string") c.turn = e.promptId;
  if (Array.isArray(content) && content.some((b) => b?.type === "tool_result")) {
    for (const b of content) if (b?.type === "tool_result") yield* result(e, b, c, base);
    return;
  }
  const text = textOf(content);
  if (text === null) return;
  if (/^\[Request interrupted by user(?: for tool use)?\]$/.test(text.trim()) && e.origin === undefined) {
    c.idle = true;
    yield { ...base, key: `${c.turn}:interrupted`, turn: c.turn, type: "interrupted" };
    return;
  }
  const person = e.origin?.kind === "human" && e.isMeta !== true && !["system", "sdk"].includes(e.promptSource);
  // what the program adds beside a prompt: the text of a skill, the output of a command
  if (!person && (e.turnCompanion === true || (e.origin === undefined && e.promptSource === undefined))) return;
  yield { ...base, turn: c.turn, type: "prompt", author: person ? "person" : "automation", typed: typed(text), during: false };
}

function* result(e: Entry, b: Entry, c: Cursor, base: { at: string; session: string; key: string }): Generator<Fact> {
  const call = c.tools[b.tool_use_id];
  delete c.tools[b.tool_use_id];
  const name = call?.name ?? "unknown";
  const r = e.toolUseResult;
  yield { ...base, key: `${b.tool_use_id}:tool`, turn: c.turn, type: "tool", tool: name, ok: b.is_error !== true, refused: e.toolDenialKind === "user-rejected" || r === "User rejected tool use", skill: call?.skill ?? null };
  if (b.is_error === true && !call?.command) return;
  if (["Write", "Edit", "MultiEdit"].includes(name) && typeof r?.filePath === "string") {
    const patch = (Array.isArray(r.structuredPatch) ? r.structuredPatch : []).flatMap((h: Entry) => (Array.isArray(h?.lines) ? h.lines : [])).filter((l: unknown) => typeof l === "string") as string[];
    const added = patch.filter((l) => l.startsWith("+")).map((l) => l.slice(1));
    yield { ...base, key: `${b.tool_use_id}:edit`, turn: c.turn, type: "edit", path: r.filePath, added: r.type === "create" ? lines(r.content) : added, removed: patch.filter((l) => l.startsWith("-")).map((l) => l.slice(1)), before: typeof r.originalFile === "string" ? r.originalFile : null };
  } else if (["Bash", "PowerShell"].includes(name)) {
    const files = r?.bashEditDiff?.files;
    if (Array.isArray(files)) yield { ...base, key: "", turn: c.turn, type: "changed", paths: files.map((f: Entry) => String(f?.filePath)) };
    else if (call?.command) yield { ...base, key: "", turn: c.turn, type: "changed", paths: null };
  } else if (/^Notebook/.test(name)) yield { ...base, key: "", turn: c.turn, type: "changed", paths: null };
}

export interface Skipped { damaged: number; long: number }
/** The facts after the cursor, which moves on. A last line without an end is still being written: it is left for the next time. */
export function* facts(file: string, c: Cursor, skipped: Skipped): Generator<Fact> {
  if (lstatSync(file, { throwIfNoEntry: false })?.isFile() !== true) return; // a pipe would hold us for ever
  const fd = openSync(file, "r");
  try {
    if (fstatSync(fd).size < c.offset) Object.assign(c, start());
    const chunk = Buffer.allocUnsafe(CHUNK);
    let parts: Buffer[] = [];
    let held = 0;
    for (let at = c.offset; ; ) {
      const n = readSync(fd, chunk, 0, CHUNK, at);
      if (n === 0) return;
      at += n;
      let from = 0;
      for (let end = chunk.subarray(0, n).indexOf(10); end !== -1; end = chunk.subarray(0, n).indexOf(10, from)) {
        const tail = chunk.subarray(from, end);
        const length = held + tail.length;
        const line = parts.length === 0 ? tail : Buffer.concat([...parts, tail]);
        parts = [];
        held = 0;
        from = end + 1;
        if (length > LONGEST_LINE) skipped.long++;
        else yield* one(line, c, skipped);
        c.offset += length + 1;
      }
      held += n - from;
      // of a line that is too long only the length is kept
      if (held > LONGEST_LINE) parts = [];
      else if (n > from) parts.push(Buffer.from(chunk.subarray(from, n)));
    }
  } finally {
    closeSync(fd);
  }
}
const WANTED = ['"type":"user"', '"type":"assistant"', '"queued_command"'];
function* one(line: Buffer, c: Cursor, skipped: Skipped): Generator<Fact> {
  if (line.length === 0) return;
  // most of a session file is not for us, and some of its lines are megabytes long
  if (!WANTED.some((w) => line.includes(w))) {
    if (line[0] !== 123 || line[line.length - 1] !== 125) skipped.damaged += line.toString("utf8").trim() === "" ? 0 : 1;
    return;
  }
  let found: Fact[];
  try {
    const e = JSON.parse(line.toString("utf8")) as Entry;
    found = e !== null && typeof e === "object" ? [...entry(e, c)] : [];
  } catch {
    skipped.damaged++;
    return;
  }
  yield* found;
}

/** The folder in which a session began, as its file says. */
export function folderOf(file: string): string | null {
  if (lstatSync(file, { throwIfNoEntry: false })?.isFile() !== true) return null;
  const fd = openSync(file, "r");
  try {
    const head = Buffer.alloc(CHUNK);
    for (const line of head.toString("utf8", 0, readSync(fd, head, 0, CHUNK, 0)).split("\n"))
      try {
        const e = JSON.parse(line) as Entry | null;
        if (typeof e?.cwd === "string") return e.cwd;
      } catch {
        // damaged, or cut off at the end of what was read
      }
    return null;
  } finally {
    closeSync(fd);
  }
}
