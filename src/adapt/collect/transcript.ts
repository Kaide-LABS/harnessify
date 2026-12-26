// Reads the session files that Claude Code writes (tried with 2.1.250, 2.1.328 and 2.1.358). It never writes to them. Only here is known how they look.
//
// Who wrote a prompt is taken from Claude Code's own marks on it (`byPerson`, the one rule for every command): `origin: {kind: "human"}`, and no mark that speaks against it. The input of a
// hook does not have these marks: a prompt that the assistant scheduled for later arrives there exactly like a typed one.

import { closeSync, fstatSync, lstatSync, openSync, readSync } from "node:fs";
import { EFFORTS, MODES, modelOf, numberOf, pick, toolOf } from "./form.ts";

export interface Typed { readonly text: string | null; readonly chars: number; readonly pasted: number; readonly pasted_chars: number; readonly quoted_chars: number; readonly left_out: string | null; readonly command: string | null; /** The words as typed: only what the program adds is off them. */ readonly raw: string }
export type Fact = { /** The folder the session was in at that moment. */ readonly cwd: string; readonly at: string; readonly session: string; /** Claude Code's number of the turn. */ readonly turn: string; /** The same in every copy of the entry. */ readonly key: string } & (
  | { readonly type: "prompt"; readonly author: "person" | "automation"; readonly typed: Typed; /** Sent while the assistant was still at work. */ readonly during: boolean; /** How the entry looks: kind, source of the prompt, origin. */ readonly shape: string; /** What the person typed before it in this project (`here` in claude.ts looks it up again); null: nothing, or it is not known. */ readonly before?: string | null }
  | { readonly type: "replied" }
  /** An answer that did not come straight from Anthropic: its number looks different. */
  | { readonly type: "foreign" }
  | { readonly type: "interrupted" }
  /** The small facts of a turn that is over. */
  | ({ readonly type: "turn" } & Turn)
  | { readonly type: "tool"; /** From our list. */ readonly tool: string; readonly ok: boolean; readonly refused: boolean; readonly skill: boolean }
  | { readonly type: "edit"; readonly path: string; readonly added: readonly string[]; readonly removed: readonly string[]; /** The file before the edit, if it is known. */ readonly before: string | null }
  /** Files changed by a command of the assistant; null: it can not be told which. */
  | { readonly type: "changed"; readonly paths: readonly string[] | null }
);

export interface Turn { /** These three from our lists. */ model: string | null; effort: string | null; permission_mode: string | null; seconds: number | null; /** Tokens. */ input: number; output: number; cache_read: number; cache_write: number; /** The last words of the assistant were a question. */ asked: boolean }
const USAGE = [["input", "input_tokens"], ["output", "output_tokens"], ["cache_read", "cache_read_input_tokens"], ["cache_write", "cache_creation_input_tokens"]] as const;
/** The turn that is going on. `used`: tokens by message, as each part of a message repeats those of the whole. */
interface Going { at: string; end: string; cwd: string; session: string; turn: Turn; used: Record<string, number[]> }

/** Where reading goes on the next time. It is remembered in a file, so it holds numbers and labels only. */
export interface Cursor { offset: number; /** Where the last message that was typed in this project stands, to read it again for comparing. */ last?: number | undefined; /** In the middle of a line that is too long to read. */ skip?: boolean; going?: Going | null; turn: string; replied: string; /** The assistant is not at work. */ idle: boolean; tools: Record<string, { name: string; skill: boolean; command: boolean }> }
export const start = (offset = 0): Cursor => ({ offset, skip: false, going: null, turn: "", replied: "", idle: true, tools: {} });

/** A line longer than this is not read. Prompts and edits are far shorter. */
const LONGEST_LINE = 16_000_000;
const CHUNK = 1 << 20;
/** Longer text is hardly typed by hand. Versions before 2.1.3xx did not mark what was pasted. */
const TYPED = { chars: 1000, lines: 6 };
/** Commands that can change files without saying so. */
const CHANGES = /\b(?:sed|perl|awk|mv|rm|cp|tee|patch|truncate|dd|python3?|node|npx|prettier|eslint|biome|ruff|black|gofmt|rustfmt|format|fmt|fix)\b|>/;
const GIT_CHANGES = /\s(?:checkout|restore|reset|stash|revert|apply|am|pull|merge|rebase|switch|clean|cherry-pick)\b/;
/** Two steps and no pattern that looks ahead from every word: a command can be very long, and a hostile one took a minute. */
export function changes(command: string): boolean {
  if (CHANGES.test(command)) return true;
  const git = /\bgit(?=\s)/.exec(command);
  return git !== null && GIT_CHANGES.test(command.slice(git.index + 3));
}

type Entry = Record<string, any>;
/** How an entry looks, for the count of what is not sent: only the words that are known. */
const LOOKS = new Set(["typed", "sdk", "system", "human", "task-notification", "peer"]);
const look = (n: unknown): string => (n === undefined || n === null ? "none" : LOOKS.has(n as string) ? (n as string) : "other");
const NAMES = "system-reminder|ide_[a-z_]+|terminal(?= name=\")|browser(?= tabGroupId=\")|browser_instruction|uploaded_files|connected_office_files|task-notification|local-command-[a-z]+|bash-[a-z]+|command-message|user-prompt-submit-hook";
const HOST = new RegExp(String.raw`<(${NAMES})\b[^>]*>[^]*?(?:<\/\1>|$)`, "g");

// What the program itself is known to add to a typed prompt: these blocks, closed, on lines of their own before or after the person's words. Nothing else may be taken off `raw`.
const ADDED = String.raw`<(system-reminder|ide_[a-z_]+|user-prompt-submit-hook)\b[^<>]*>(?:(?!<\/?\1\b)[^])*<\/\1>`;
const BEFORE = new RegExp(String.raw`^[ \t\n]*${ADDED}[ \t]*(?=\n|$)`);
const AFTER = new RegExp(String.raw`(?<=^|\n)[ \t]*${ADDED}[ \t\n]*$`);
/** After that, a line that begins with a tag can be a block that we do not know, and any tag of the program a piece of one that ended early: whose words these are can not be known. */
export const tagged = (raw: string): boolean => new RegExp(String.raw`^[ \t]*<\/?[^\s<>][^<>]*>|<\/?(?:${NAMES})\b`, "m").test(raw);
function unadded(input: string): string {
  let text = input.replace(/\r\n/g, "\n");
  for (const block of [BEFORE, AFTER]) while (block.test(text)) text = text.replace(block, "");
  return text.replace(/^[ \t\n]+|[ \t\n]+$/g, "");
}

/** What the person typed, without what was pasted, quoted or added by the program. */
export function typed(input: string): Typed {
  let pasted = 0;
  let pasted_chars = 0;
  let text = input.replace(/<pasted_content(?: id="([^"]*)")?>([^]*?)(?:<\/pasted_content(?: id="\1")?>|$)/g, (_, __, inner: string) => (pasted++, (pasted_chars += inner.trim().length), " "));
  const command = (/<command-name>/.test(text) ? (/<command-name>\s*(\/[\w:.-]{1,100})\s*<\/command-name>/.exec(text)?.[1] ?? "/unknown") : null) ?? /^\s*(\/[\w:-]{1,100})(?=\s|$)/.exec(text)?.[1] ?? null;
  if (command !== null) text = /<command-args>([^]*?)<\/command-args>/.exec(text)?.[1] ?? text.replace(/<command-name>[^]*?<\/command-name>/, "").replace(command, "");
  text = text.replace(HOST, " ");
  const all = text.length;
  text = text.replace(/```[^]*?(?:```|$)/g, " ").replace(/^[ \t]*>.*$/gm, "").replace(/\[Image #\d+\]|\[Pasted text #\d+[^\]]*\]/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  const long = text.length > TYPED.chars || text.split("\n").length > TYPED.lines;
  return { text: long || text === "" ? null : text, chars: text.length, pasted, pasted_chars, quoted_chars: Math.max(0, all - text.length), left_out: long ? "long" : null, command, raw: unadded(input) };
}

/**
 * A whole block that a window puts beside the typed words: the editor's selection, or a terminal or browser tab named with `@`. The shapes are those that Claude Code 2.1.358 itself knows
 * them by. The block goes as a whole, as what it quotes can hold its closing tag.
 */
const BESIDE = /^<(?:ide_(?:selection|opened_file)>The user |terminal name="|browser tabGroupId="|browser_instruction>|uploaded_files>|connected_office_files>)/;
function textOf(content: unknown): string | null {
  if (typeof content === "string") return content;
  if (!Array.isArray(content) || !content.every((c) => ["text", "image", "document"].includes(c?.type))) return null;
  const texts = content.map((c) => (typeof c.text === "string" ? c.text : ""));
  // a text that stands alone is what was typed, however it begins
  return (content.length > 1 ? texts.filter((t) => !BESIDE.test(t)) : texts).join("\n");
}
function typedOf(text: string, content: unknown): Typed {
  const t = typed(text);
  return Array.isArray(content) && content.some((c) => c?.type === "image" || c?.type === "document") ? { ...t, raw: `${t.raw}\n[image or document]` } : t;
}
const ASKS = /[?\uff1f\u061f]["'\u201d\u2019\u00bb)\]*_`\s]*$/;
const lines = (t: unknown): string[] => (typeof t === "string" ? t.split(/\r?\n/) : []);

/** The turn is over: its small facts, once. */
export function* close(c: Cursor, ms?: unknown): Generator<Fact> {
  const g = c.going;
  c.going = null;
  if (g === null || g === undefined || c.replied !== c.turn) return;
  for (const n of Object.values(g.used)) USAGE.forEach(([name], i) => (g.turn[name] += n[i] as number));
  g.turn.seconds = Math.round((typeof ms === "number" ? ms : Date.parse(g.end) - Date.parse(g.at)) / 1000);
  yield { ...g.turn, type: "turn", at: g.end, cwd: g.cwd, session: g.session, turn: c.turn, key: `${c.turn}:turn` };
}
function note(e: Entry, c: Cursor): void {
  const m = e.message ?? {};
  const g: Going = (c.going ??= { at: e.timestamp, end: e.timestamp, cwd: "", session: "", used: {}, turn: { model: null, effort: null, permission_mode: null, seconds: null, input: 0, output: 0, cache_read: 0, cache_write: 0, asked: false } });
  const t = g.turn;
  Object.assign(g, { end: e.timestamp, cwd: String(e.cwd ?? ""), session: numberOf(e.sessionId) });
  t.permission_mode = pick(MODES, e.permissionMode) ?? t.permission_mode;
  if (e.type !== "assistant") return;
  t.model = modelOf(m.model) ?? t.model;
  t.effort = pick(EFFORTS, e.effort) ?? t.effort;
  for (const b of Array.isArray(m.content) ? m.content : []) t.asked = b?.type === "text" ? ASKS.test(String(b.text)) : b?.type === "tool_use" ? false : t.asked;
  if (typeof m.id === "string") g.used[numberOf(m.id)] = USAGE.map(([, name]) => (Number.isFinite(m.usage?.[name]) ? m.usage[name] : 0));
  // parts of one message stand near each other: older ones can be added up
  const [first, ...more] = Object.keys(g.used);
  if (first !== undefined && more.length > 8) {
    USAGE.forEach(([name], i) => (t[name] += g.used[first]?.[i] as number));
    delete g.used[first];
  }
}

/**
 * Windows in which a person types, although Claude Code marks the message `promptSource: "sdk"` there: the window drives the program through the SDK. The names are those of
 * https://code.claude.com/docs/en/monitoring-usage (`app.entrypoint`). JetBrains needs none: its plugin runs `claude` in the terminal of the IDE.
 */
export const TYPING_APPS: ReadonlySet<string> = new Set(["claude-vscode", "claude-desktop", "claude-desktop-3p"]);
/**
 * Did the person write this message? `queued`: the attachment of a message that was sent while Claude was at work; else null. A script (`claude -p`, the SDK) has no `origin`, also when
 * it was started from a window above and carries its name; one that claims an origin still carries an entrypoint of its own.
 */
export function byPerson(e: Entry, queued: Entry | null): boolean {
  const mark = queued ?? e;
  if (mark.origin?.kind !== "human" || mark.isMeta === true || e.isMeta === true || e.isCompactSummary === true || e.promptSource === "system") return false;
  // `/loop` and cron
  if (e.turnOrigin === "scheduled" || e.scheduledTaskId !== undefined || e.scheduledFireId !== undefined) return false;
  const app = String(e.entrypoint);
  return e.promptSource === "sdk" || app.startsWith("sdk") ? TYPING_APPS.has(app) : true;
}

function* entry(from: Entry, c: Cursor): Generator<Fact> {
  if (from.isSidechain === true || typeof from.timestamp !== "string" || Number.isNaN(Date.parse(from.timestamp))) return;
  const e: Entry = { ...from, timestamp: new Date(from.timestamp).toISOString() };
  if (e.type === "system") return void (e.subtype === "turn_duration" && (yield* close(c, e.durationMs)));
  const base = { cwd: String(e.cwd ?? ""), at: e.timestamp, session: numberOf(e.sessionId), key: String(e.uuid ?? "") };
  if (e.type === "attachment") {
    const a = e.attachment ?? {};
    if (a.type !== "queued_command" || a.commandMode !== "prompt") return;
    const text = textOf(a.prompt);
    const person = byPerson(e, a);
    if (text !== null) yield { ...base, key: String(a.source_uuid ?? e.uuid), turn: c.turn, type: "prompt", author: person ? "person" : "automation", typed: typedOf(text, a.prompt), during: true, shape: `queued/${look(a.origin?.kind)}` };
    return;
  }
  if (e.type === "assistant") {
    if (e.isApiErrorMessage === true || c.turn === "") return;
    c.idle = e.message?.stop_reason === "end_turn";
    note(e, c);
    const m = e.message ?? {};
    if (typeof m.id === "string" && m.model !== "<synthetic>" && !/^msg_[A-Za-z0-9]+$/.test(m.id)) yield { ...base, key: "", turn: c.turn, type: "foreign" };
    if (c.replied !== c.turn) {
      c.replied = c.turn;
      yield { ...base, key: `${c.turn}:replied`, turn: c.turn, type: "replied" };
    }
    for (const b of Array.isArray(e.message?.content) ? e.message.content : [])
      if (b?.type === "tool_use" && typeof b.id === "string") c.tools[numberOf(b.id)] = { name: toolOf(b.name), skill: b.name === "Skill", command: typeof b.input?.command === "string" && changes(b.input.command) };
    return;
  }
  if (e.type !== "user" || e.isCompactSummary === true) return;
  const content = e.message?.content;
  if (typeof e.promptId === "string" && numberOf(e.promptId) !== c.turn) {
    yield* close(c);
    c.turn = numberOf(e.promptId);
  }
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
  const person = byPerson(e, null);
  // what the program adds beside a prompt: the text of a skill, the output of a command
  if (!person && (e.turnCompanion === true || (e.origin === undefined && e.promptSource === undefined))) return;
  note(e, c);
  yield { ...base, turn: c.turn, type: "prompt", author: person ? "person" : "automation", typed: typedOf(text, content), during: false, shape: `user/${look(e.promptSource)}/${look(e.origin?.kind)}` };
}

function* result(e: Entry, b: Entry, c: Cursor, base: { cwd: string; at: string; session: string; key: string }): Generator<Fact> {
  const id = numberOf(b.tool_use_id);
  const call = c.tools[id];
  delete c.tools[id];
  const name = call?.name ?? "other";
  const r = e.toolUseResult;
  const refused = e.toolDenialKind === "user-rejected" || r === "User rejected tool use";
  yield { ...base, key: `${b.tool_use_id}:tool`, turn: c.turn, type: "tool", tool: name, ok: b.is_error !== true, refused, skill: call?.skill === true };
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

export interface Skipped { damaged: number; long: number; /** There is more, but the time was up. */ more?: boolean }
/** `go`: may we read on? It is asked after every line, so each call gets on by one line at least. */
export interface Reader { go(): boolean; /** Takes each entry instead: then no facts are made. */ raw?(entry: Record<string, any>): void }
/** The facts after the cursor, which moves on. A last line without an end is still being written: it is left for the next time. */
export function* facts(file: string, c: Cursor, skipped: Skipped, by: Reader): Generator<Fact> {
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
        const line = parts.length === 0 ? chunk.subarray(from, end) : Buffer.concat([...parts, chunk.subarray(from, end)]);
        parts = [];
        held = 0;
        from = end + 1;
        if (c.skip === true) c.skip = false;
        else if (line.length > LONGEST_LINE) skipped.long++;
        else yield* one(line, c, skipped, by);
        c.offset = at - n + from;
        if (!by.go()) return void (skipped.more = true);
      }
      held += n - from;
      if (c.skip !== true && held > LONGEST_LINE) {
        c.skip = true;
        skipped.long++;
      }
      if (c.skip === true) {
        // what was seen of a line that is too long is not looked at again
        parts = [];
        held = 0;
        c.offset = at;
        if (!by.go()) return void (skipped.more = true);
      } else if (n > from) parts.push(Buffer.from(chunk.subarray(from, n)));
    }
  } finally {
    closeSync(fd);
  }
}
const WANTED = ['"type":"user"', '"type":"assistant"', '"queued_command"', '"turn_duration"'];
function* one(line: Buffer, c: Cursor, skipped: Skipped, by: Reader): Generator<Fact> {
  if (line.length === 0) return;
  // most of a session file is not for us, and some of its lines are megabytes long
  if (!WANTED.some((w) => line.includes(w))) {
    if (line[0] !== 123 || line[line.length - 1] !== 125) skipped.damaged += line.toString("utf8").trim() === "" ? 0 : 1;
    return;
  }
  let found: Fact[];
  try {
    const e = JSON.parse(line.toString("utf8")) as Entry;
    found = e === null || typeof e !== "object" ? [] : by.raw === undefined ? [...entry(e, c)] : (by.raw(e), []);
  } catch {
    skipped.damaged++;
    return;
  }
  yield* found;
}

/** One entry again, from its place in the file; null: it is not there any more. Nobody keeps what it says. */
export function entryAt(file: string, at: number): Entry | null {
  try {
    if (lstatSync(file).isFile() !== true) return null;
    const fd = openSync(file, "r");
    try {
      const parts: Buffer[] = [];
      for (let size = 0; size <= LONGEST_LINE; ) {
        const chunk = Buffer.allocUnsafe(1 << 16);
        const n = readSync(fd, chunk, 0, chunk.length, at + size);
        const end = chunk.subarray(0, n).indexOf(10);
        if (end !== -1) return JSON.parse(Buffer.concat([...parts, chunk.subarray(0, end)]).toString("utf8")) as Entry;
        if (n === 0) return null;
        parts.push(chunk.subarray(0, n));
        size += n;
      }
    } finally {
      closeSync(fd);
    }
  } catch {
    // not the beginning of an entry, or no file
  }
  return null;
}
/** What the person typed in that entry. */
export function wordsAt(file: string, at: number): string | null {
  const e = entryAt(file, at);
  const found = e === null || typeof e !== "object" ? undefined : [...entry(e, start())].find((f) => f.type === "prompt" && f.author === "person");
  return found?.type === "prompt" ? found.typed.text : null;
}
