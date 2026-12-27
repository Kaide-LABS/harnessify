// What a session of Claude Code loads before the first word, read from its own session files (tried with 2.1.356). Only here are its names known. It reads and never writes.
// The person's words are never kept: of a prompt only its length is used, of a call only the name of the skill.

import { closeSync, fstatSync, lstatSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { full } from "../../collect/store.ts";
import { inside, readSmall } from "../read.ts";

export interface Places { readonly project: string; readonly claude: string }
export const claudeHome = (env: NodeJS.ProcessEnv = process.env): string => resolve(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"));
/** An organisation that manages the agent decides what may be changed. */
export const managedFile = (): string => (process.platform === "win32" ? "C:\\Program Files\\ClaudeCode\\managed-settings.json" : process.platform === "darwin" ? "/Library/Application Support/ClaudeCode/managed-settings.json" : "/etc/claude-code/managed-settings.json");

export interface Skill { readonly name: string; /** The name in its header, when the folder has another one: it can be called by either. */ readonly other: string | null; /** Characters of its entry in the list. */ readonly chars: number; readonly about: string }
export type PartName = "rules" | "hooks" | "skills" | "agents" | "mcp";
export interface Session {
  /** When it began, and when it was last written. */
  readonly at: number;
  readonly last: number;
  /** A resume or fork that repeats an earlier session: not one more session, but skills can have been called in it. */
  readonly copy: boolean;
  /** A run of a program (`claude -p`, the SDK), which can load other things than the person's window. */
  readonly headless: boolean;
  /** Tokens of the first request without what was typed; null if the file does not say. */
  readonly start: number | null;
  /** The same if the text of a kind that is not known was there before the first word; equal to `start` when there is none. */
  readonly high: number | null;
  /** Characters a token in that request, if all that was sent is in the file. */
  readonly ratio: number | null;
  /** Characters of each part that the file shows. */
  readonly parts: Partial<Record<PartName, number>>;
  readonly listing: readonly Skill[] | null;
  /** Of the part `mcp`: characters by server, under the name its tools carry (`serverKey`). */
  readonly servers: Readonly<Record<string, number>>;
  /** Skills called: `key` is the same for a call that a copy of the session repeats. */
  readonly calls: readonly { key: string; name: string }[];
}

type Obj = Record<string, any>;
const LONGEST = 16_000_000;
export function* lines(file: string): Generator<string> {
  const fd = openSync(file, "r");
  try {
    const chunk = Buffer.allocUnsafe(1 << 20);
    let parts: Buffer[] = [];
    let held = 0;
    for (let at = 0, size = fstatSync(fd).size; at < size; ) {
      const n = readSync(fd, chunk, 0, Math.min(chunk.length, size - at), at);
      if (n === 0) break;
      at += n;
      let from = 0;
      for (let end = chunk.subarray(0, n).indexOf(10); end !== -1; end = chunk.subarray(0, n).indexOf(10, from)) {
        if (held + end - from <= LONGEST) yield Buffer.concat([...parts, chunk.subarray(from, end)]).toString("utf8");
        parts = [];
        held = 0;
        from = end + 1;
      }
      held += n - from;
      if (held <= LONGEST) parts.push(Buffer.from(chunk.subarray(from, n)));
      else parts = [];
    }
    if (held > 0 && held <= LONGEST) yield Buffer.concat(parts).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

/** The name of a server as it can be read back from the names of its tools, `mcp__<this>__<tool>` (tried with 2.1.358). Where the name itself holds or ends in what divides the two
 * (`a__b`, `fern_`, a name in another script), only the part before it can be: so both sides go through `ofTool`. */
export const serverKey = (name: string): string => {
  const plain = name.replace(/[^A-Za-z0-9_-]/g, "_");
  const written = name.startsWith("claude.ai ") ? plain.replace(/_+/g, "_").replace(/_$/, "") : plain;
  return ofTool(`mcp__${written}__`) ?? written;
};
export const ofTool = (name: string): string | null => /^mcp__(.+?)__/.exec(name)?.[1] ?? null;

const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const textOf = (content: unknown): string => (typeof content === "string" ? content : list(content).map((c) => str(c?.text)).join(""));
const sum = (all: readonly unknown[]): number => all.reduce<number>((n, t) => n + str(t).length, 0);
/** Kinds of text that are there before the first word, whatever is typed. */
const START = new Set([
  "environment", "model", "deferred_tools_delta", "agent_listing_delta", "mcp_instructions_delta", "skill_listing", "instructions", "date", "session_context", "remote_session_change", "prompt_snapshot",
  "output_style", "output_style_instructions", "plan_mode", "auto_mode",
]);
/** Kinds that come with what was typed. A kind in neither list is not known: it makes the start a range. */
const PROMPT = new Set([
  "file", "directory", "pdf_reference", "agent_mention", "mcp_resource", "edited_text_file", "already_read_file", "compact_file_reference", "selected_lines_in_ide", "opened_file_in_ide",
  "queued_command", "nested_memory", "relevant_memories", "diagnostics", "command_permissions", "ultrathink_effort",
]);
/** A hook says at which event it spoke: at the start of a session, with a prompt, or at another time. */
function when(a: Obj): "start" | "prompt" | "unknown" {
  const event = str(a.hookEvent);
  if (event === "SessionStart" || event === "Setup") return "start";
  if (event.startsWith("UserPrompt")) return "prompt";
  if (event !== "" || str(a.type).startsWith("hook_")) return "unknown";
  return START.has(str(a.type)) ? "start" : PROMPT.has(str(a.type)) ? "prompt" : "unknown";
}
/** A picture or a document costs tokens that its characters do not tell. */
const unreadable = (content: unknown): boolean => Array.isArray(content) && content.some((c) => c?.type !== "text");

/** The entries of the list that the model is shown: `- name`, `- name: what it does` or `- folder (other name): …`, which may run over several lines. */
export function entries(content: string, names: readonly string[]): Skill[] {
  const known = names.length > 0 ? names : [...content.matchAll(/^- ([\w.:/-]+?)(?=: |$)/gm)].map((m) => m[1] as string);
  const starts: [string, number][] = [];
  let from = 0;
  for (const name of known) {
    let at = content.indexOf(`- ${name}`, from);
    while (at > 0 && (content[at - 1] !== "\n" || !/^(?: \([^)\n]*\))?(?::|\n|$)/.test(content.slice(at + name.length + 2)))) at = content.indexOf(`- ${name}`, at + 1);
    if (at >= 0) starts.push([name, at]), (from = at + name.length);
  }
  return starts.map(([name, at], i) => {
    const entry = content.slice(at, starts[i + 1]?.[1] ?? content.length).replace(/\n$/, "");
    const [, other, about] = /^(?: \(([^)\n]*)\))?(?:: )?([^]*)$/.exec(entry.slice(name.length + 2)) as RegExpExecArray;
    return { name, other: other ?? null, chars: entry.length, about: about as string };
  });
}

/** Folders in which Claude Code keeps sessions of this folder or of one below it. Which one it really was is said inside the file. */
export function folders(p: Places): string[] {
  const root = join(p.claude, "projects");
  const name = p.project.replace(/[^A-Za-z0-9]/g, "-").slice(0, 180).toLowerCase();
  return names(root).filter((f) => f.toLowerCase().startsWith(name)).map((f) => join(root, f));
}
export const names = (folder: string): string[] => (statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder).sort() : []);
const isFile = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false })?.isFile() === true;

/** One session file and those of its helpers. Null: not a session of this project, or nothing was answered in it. */
function session(p: Places, file: string, seen: Set<string>): Session | null {
  let at = 0;
  let headless = false;
  let total = 0;
  let listing: Skill[] | null = null;
  let answered = false;
  let copy = false;
  let here: boolean | null = null;
  let compacted = false;
  let picture = false;
  // characters: of the messages; typed or come with them; of a kind not known; of all attachments
  let said = 0;
  let typed = 0;
  let unsure = 0;
  let rendered = 0;
  let system = 0;
  let tools: number | null = null;
  let server = 0;
  const parts: Session["parts"] = {};
  const servers: Record<string, number> = Object.create(null); // a server may be called `constructor`
  const upfront: (readonly [string, number])[] = [];
  const of = (key: string | null, n: number): void => void (key !== null && n > 0 && (servers[key] = (servers[key] ?? 0) + n));
  const calls: { key: string; name: string }[] = [];
  const add = (part: PartName, n: number): void => void (n > 0 && (parts[part] = (parts[part] ?? 0) + n));
  const helpers = join(file.slice(0, -".jsonl".length), "subagents");
  for (const [path, main] of [[file, true], ...names(helpers).filter((f) => f.endsWith(".jsonl")).map((f) => [join(helpers, f), false])] as [string, boolean][]) {
    if (!isFile(path)) continue;
    let row = 0;
    for (const line of lines(path)) {
      row++;
      // after the first answer only calls of skills matter, and the tools, which are written down then
      if ((answered || !main) && !line.includes('"Skill"') && !line.includes("<command-name>") && !(main && tools === null && line.includes('"prompt_snapshot"'))) continue;
      let e: Obj;
      try {
        e = JSON.parse(line) as Obj;
        if (e === null || typeof e !== "object") continue;
      } catch {
        continue;
      }
      if (here === null && typeof e.cwd === "string") {
        here = inside(full(e.cwd), p.project);
        if (!here) return null;
      }
      if (main && str(e.entrypoint).startsWith("sdk")) headless = true;
      const content = e.message?.content;
      const key = str(e.uuid) || `${path}:${row}`;
      if (e.type === "user") {
        if (e.isCompactSummary === true) compacted = true;
        const text = textOf(content);
        if (!answered && main) (said += text.length), (typed += text.length), (picture ||= unreadable(content));
        const command = /^\s*(?:<command-message>[^<]{0,200}<\/command-message>\s*)?<command-name>\s*\/?([\w.:/-]{1,100})\s*<\/command-name>/.exec(text)?.[1];
        if (command !== undefined) calls.push({ key, name: command });
      }
      if (e.type === "assistant") {
        for (const b of list(content)) if (b?.type === "tool_use" && b.name === "Skill" && typeof b.input?.skill === "string") calls.push({ key: str(b.id) || key, name: b.input.skill.replace(/^\//, "") });
        const u = e.message?.usage;
        const used = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"].reduce((n, k) => n + (Number.isFinite(u?.[k]) ? (u[k] as number) : 0), 0);
        if (!main || answered || e.isSidechain === true || e.message?.model === "<synthetic>" || used === 0) continue;
        answered = true;
        total = used;
        at = Date.parse(str(e.timestamp)) || 0;
        // a copy of a session (resume, fork) begins with the same answer
        const id = str(e.message?.id);
        copy = id !== "" && seen.has(id);
        seen.add(id);
      }
      if (e.type !== "attachment" || !main) continue;
      const a: Obj = e.attachment ?? {};
      if (a.type === "prompt_snapshot") {
        system ||= sum(list(a.systemPrompt)) + str(a.cliPrefix).length;
        if (tools === null && Array.isArray(a.tools) && a.tools.length > 0) {
          // each tool is written with its description twice; what is sent is the part under `schema`
          const sizes = (a.tools as Obj[]).map((t) => [str(t?.name), JSON.stringify(t?.schema ?? t).length] as const);
          tools = sizes.reduce((n, [, size]) => n + size, 0);
          system = sum(list(a.systemPrompt)) + str(a.cliPrefix).length;
          server = sizes.reduce((n, [name, size]) => n + (name.startsWith("mcp__") ? size : 0), 0);
          upfront.splice(0, upfront.length, ...sizes.filter(([name]) => name.startsWith("mcp__")));
        }
        continue;
      }
      if (answered) continue;
      const shown = list(e.rendered).reduce<number>((n, r) => n + textOf(r?.content).length, 0);
      picture ||= list(e.rendered).some((r) => unreadable(r?.content));
      rendered += shown;
      const came = when(a);
      if (came === "prompt") typed += shown;
      else if (came === "unknown") unsure += shown;
      else if (str(a.type).startsWith("hook_")) add("hooks", shown);
      if (a.type === "instructions") add("rules", sum(list(a.files).map((f) => f?.content)));
      if (a.type === "agent_listing_delta") add("agents", sum(list(a.addedLines)));
      if (a.type === "mcp_instructions_delta") add("mcp", sum(list(a.addedBlocks))), list(a.addedBlocks).forEach((b, i) => of(serverKey(str(list(a.addedNames)[i])), str(b).length));
      // the tools that are only named: Claude Code's own are among them
      if (a.type === "deferred_tools_delta") add("mcp", sum(list(a.addedLines).filter((l) => str(l).startsWith("mcp__")))), list(a.addedLines).forEach((l) => of(ofTool(str(l)), str(l).length));
      if (a.type === "skill_listing") {
        const more = entries(str(a.content), list(a.names).map(str).filter((n) => n !== ""));
        listing = a.isInitial === false && listing !== null ? [...listing.filter((s) => !more.some((m) => m.name === s.name)), ...more] : more;
        add("skills", str(a.content).length);
      }
    }
  }
  if (!answered) return null;
  let ratio: number | null = null;
  let start: number | null = null;
  let high: number | null = null;
  if (!compacted && !copy && !picture) {
    add("mcp", server);
    for (const [name, size] of upfront) of(ofTool(name), size);
    // only if all that was sent is in the file does it say how many characters a token are
    const measured = tools === null || system === 0 ? NaN : (system + tools + rendered + said) / total;
    ratio = measured >= 2 && measured <= 6 ? measured : null;
    start = Math.max(0, Math.round(total - (typed + unsure) / (ratio ?? 4)));
    high = Math.max(0, Math.round(total - typed / (ratio ?? 4)));
  }
  return { at, last: statSync(file).mtimeMs, copy, headless, start, high, ratio, parts: copy ? {} : parts, listing: copy ? null : listing, calls, servers: copy ? Object.create(null) : servers };
}

/** All sessions of this project that Claude Code still has, the newest first. `unread`: files that could not be read. */
export function sessions(p: Places): { sessions: Session[]; unread: number } {
  const all: Session[] = [];
  const seen = new Set<string>();
  let unread = 0;
  const files = folders(p).flatMap((f) => names(f).filter((n) => n.endsWith(".jsonl")).map((n) => join(f, n))).filter(isFile);
  for (const file of files.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs))
    try {
      const s = session(p, file, seen);
      if (s !== null) all.push(s);
    } catch {
      unread++;
    }
  return { sessions: all.sort((a, b) => b.at - a.at), unread };
}

/** A file that lies in the project must not lead out of it; the person's own files may lie anywhere. */
export const bound = (p: Places, path: string): string | undefined => (inside(path, p.project) && !inside(path, p.claude) ? p.project : undefined);
const settingsFiles = (p: Places): string[] => [join(p.claude, "settings.json"), join(p.project, ".claude", "settings.json"), join(p.project, ".claude", "settings.local.json"), managedFile()];
/** What the person or the project has set for each skill; the later file counts. */
export function overrides(p: Places): Map<string, string> {
  const all = new Map<string, string>();
  for (const file of settingsFiles(p)) {
    let set: unknown;
    try {
      set = (JSON.parse((readSmall(file, bound(p, file)) || "{}").replace(/^\uFEFF/, "")) as Obj | null)?.skillOverrides;
    } catch {
      continue;
    }
    // a value that is no word is still set by somebody: that skill is left alone
    for (const [k, v] of Object.entries(set ?? {})) all.set(k, typeof v === "string" ? v : "?");
  }
  return all;
}
/** Where a skill or command of the person lies, with its description. Null: none of the person's files, so it came with Claude Code. */
export function ownFile(p: Places, name: string): string | null {
  const roots = [p.claude];
  for (let at = p.project; dirname(at) !== at; at = dirname(at)) roots.push(join(at, ".claude"));
  for (const root of roots) for (const file of [join(root, "skills", name, "SKILL.md"), join(root, "commands", `${name}.md`)]) if (statSync(file, { throwIfNoEntry: false })?.isFile() === true) return file;
  return null;
}

/**
 * One value of a header, whichever way it is written: on the line, on the lines below, as a block or in quotes; the key in quotes or with a space before the colon. Of a key that stands
 * twice the longest value counts: too long claims less.
 */
function field(head: string, key: string): string {
  const rows = head.split(/\r?\n/);
  const begins = new RegExp(`^(?:${key}|"${key}"|'${key}')[ \\t]*:(?=[ \\t]|$)`);
  let longest = "";
  for (const [at, row] of rows.entries()) {
    const found = begins.exec(row);
    if (found === null) continue;
    const value = valueAt(rows, at, found[0].length);
    if (value.length > longest.length) longest = value;
  }
  return longest;
}
function valueAt(rows: readonly string[], at: number, from: number): string {
  const first = (rows[at] as string).slice(from).trim();
  const more: string[] = [];
  for (const row of rows.slice(at + 1)) {
    if (row !== "" && !/^[ \t]/.test(row)) break;
    more.push(row.trim());
  }
  const all = [first, ...more].join(" ").trim();
  let value: string;
  if (/^[|>][+-]?\d*[+-]?(?:\s+#.*)?$/.test(first)) value = more.join(" ");
  else if (all.startsWith('"')) value = (/^"((?:[^"\\]|\\.)*)"/.exec(all)?.[1] ?? all).replace(/\\(.)/g, "$1");
  else if (all.startsWith("'")) value = (/^'((?:[^']|'')*)'/.exec(all)?.[1] ?? all).replaceAll("''", "'");
  else value = [first, ...more].map((r) => r.replace(/(^|\s)#.*$/, "")).join(" ");
  return value.replace(/\s+/g, " ").trim();
}
/** Characters that Claude Code (2.1.356) lists as the description of this file: that of its header with `when_to_use`, else the first line of its text. Null: the file is not read. */
export function described(file: string, within?: string): number | null {
  const text = readSmall(file, within);
  if (typeof text !== "string") return null;
  const whole = /^\uFEFF?---\r?\n(?:([^]*?)\r?\n)??---[ \t]*(?:\r?\n|$)/.exec(text);
  const head = whole?.[1] ?? "";
  const body = text.slice(whole?.[0].length ?? 0).replace(/^\uFEFF/, "");
  const about = field(head, "description") || (body.split(/\r?\n/).find((r) => r.trim() !== "") ?? "").replace(/^\s*#+\s*/, "").trim();
  const use = field(head, "when_to_use");
  return Math.min(1536, (use === "" ? about : `${about} - ${use}`).length);
}

/** The .md files below a folder of rules, a bounded number of them. A link to a folder is followed only where its files would be read. */
function below(folder: string, within: string | undefined): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  let left = 2000;
  const walk = (at: string, depth: number): void => {
    if (statSync(at, { throwIfNoEntry: false })?.isDirectory() !== true) return;
    const real = full(at);
    if (seen.has(real) || (within !== undefined && !inside(real, full(within)))) return;
    seen.add(real);
    for (const name of readdirSync(at).sort()) {
      if (left-- <= 0 || found.length >= 200) return;
      const path = join(at, name);
      if (name.endsWith(".md")) found.push(path);
      else if (depth < 5) walk(path, depth + 1);
    }
  };
  try {
    walk(folder, 0);
  } catch {
    // a folder that can not be listed holds nothing that can be read
  }
  return found;
}
/** The files with standing instructions: the person's own and the project's. Each is read through `readSmall` with its `bound`. */
export function ruleFiles(p: Places): string[] {
  const rules = join(p.project, ".claude", "rules");
  const all = [join(p.claude, "CLAUDE.md"), ...below(join(p.claude, "rules"), undefined), join(p.project, "CLAUDE.md"), join(p.project, "CLAUDE.local.md"), join(p.project, ".claude", "CLAUDE.md"), ...below(rules, p.project)];
  return [...new Set(all)];
}
/** Settings and rule files that are there and were not read, and a folder of rules that leads out of the project. */
export function notRead(p: Places): number {
  const rules = join(p.project, ".claude", "rules");
  const away = statSync(rules, { throwIfNoEntry: false }) !== undefined && !inside(full(rules), full(p.project)) ? 1 : 0;
  return away + [...settingsFiles(p), ...ruleFiles(p)].filter((f) => readSmall(f, bound(p, f)) === false).length;
}
