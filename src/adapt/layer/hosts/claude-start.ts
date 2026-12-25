// What a session of Claude Code loads before the first word, read from its own session files (tried with 2.1.356). Only here are its names known. It reads and never writes.
// The person's words are never kept: of a prompt only its length is used, of a call only the name of the skill.

import { closeSync, fstatSync, lstatSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { full, same } from "../../collect/store.ts";

export interface Places { readonly project: string; readonly claude: string }
export const claudeHome = (env: NodeJS.ProcessEnv = process.env): string => resolve(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"));
/** An organisation that manages the agent decides what may be changed. */
export const managedFile = (): string => (process.platform === "win32" ? "C:\\Program Files\\ClaudeCode\\managed-settings.json" : process.platform === "darwin" ? "/Library/Application Support/ClaudeCode/managed-settings.json" : "/etc/claude-code/managed-settings.json");

export interface Skill { readonly name: string; /** The name in its header, when the folder has another one: it can be called by either. */ readonly other: string | null; /** Characters of its entry in the list. */ readonly chars: number; readonly about: string }
export type PartName = "rules" | "skills" | "agents" | "mcp";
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
  /** Characters a token in that request, if all that was sent is in the file. */
  readonly ratio: number | null;
  /** Characters of each part that the file shows. */
  readonly parts: Partial<Record<PartName, number>>;
  readonly listing: readonly Skill[] | null;
  readonly calls: readonly string[];
}

type Obj = Record<string, any>;
const LONGEST = 16_000_000;
function* lines(file: string): Generator<string> {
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

const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const textOf = (content: unknown): string => (typeof content === "string" ? content : list(content).map((c) => str(c?.text)).join(""));
const sum = (all: readonly unknown[]): number => all.reduce<number>((n, t) => n + str(t).length, 0);
/** Kinds of text that are there before the first word, whatever is typed. All others come with the prompt. */
const START = new Set(["environment", "model", "deferred_tools_delta", "agent_listing_delta", "mcp_instructions_delta", "skill_listing", "instructions", "date", "session_context", "remote_session_change", "prompt_snapshot"]);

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
function folders(p: Places): string[] {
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
  let start: number | null = null;
  let ratio: number | null = null;
  let listing: Skill[] | null = null;
  let answered = false;
  let copy = false;
  let inside: boolean | null = null;
  let compacted = false;
  let typed = 0;
  let rendered = 0;
  let snapshot = 0;
  const parts: Session["parts"] = {};
  const calls: string[] = [];
  const add = (part: PartName, n: number): void => void (parts[part] = (parts[part] ?? 0) + n);
  const helpers = join(file.slice(0, -".jsonl".length), "subagents");
  for (const [path, main] of [[file, true], ...names(helpers).filter((f) => f.endsWith(".jsonl")).map((f) => [join(helpers, f), false])] as [string, boolean][]) {
    if (!isFile(path)) continue;
    for (const line of lines(path)) {
      // after the first answer only calls of skills matter
      if ((answered || !main) && !line.includes('"Skill"') && !line.includes("<command-name>")) continue;
      let e: Obj;
      try {
        e = JSON.parse(line) as Obj;
        if (e === null || typeof e !== "object") continue;
      } catch {
        continue;
      }
      if (inside === null && typeof e.cwd === "string") {
        const cwd = same(full(e.cwd));
        inside = cwd === same(p.project) || cwd.startsWith(same(p.project + sep));
        if (!inside) return null;
      }
      if (main && str(e.entrypoint).startsWith("sdk")) headless = true;
      const content = e.message?.content;
      if (e.type === "user") {
        if (e.isCompactSummary === true) compacted = true;
        const text = textOf(content);
        if (!answered && main) typed += text.length;
        const command = /^\s*(?:<command-message>[^<]{0,200}<\/command-message>\s*)?<command-name>\s*\/?([\w.:/-]{1,100})\s*<\/command-name>/.exec(text)?.[1];
        if (command !== undefined) calls.push(command);
      }
      if (e.type === "assistant") {
        for (const b of list(content)) if (b?.type === "tool_use" && b.name === "Skill" && typeof b.input?.skill === "string") calls.push(b.input.skill.replace(/^\//, ""));
        const u = e.message?.usage;
        const total = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"].reduce((n, k) => n + (Number.isFinite(u?.[k]) ? (u[k] as number) : 0), 0);
        if (!main || answered || e.isSidechain === true || e.message?.model === "<synthetic>" || total === 0) continue;
        answered = true;
        at = Date.parse(str(e.timestamp)) || 0;
        // a copy of a session (resume, fork) begins with the same answer
        const id = str(e.message?.id);
        copy = id !== "" && seen.has(id);
        seen.add(id);
        if (compacted || copy) continue;
        const measured = snapshot === 0 ? NaN : (snapshot + rendered + typed) / total;
        ratio = measured >= 2 && measured <= 6 ? measured : null;
        start = Math.max(0, Math.round(total - typed / (ratio ?? 4)));
      }
      if (e.type !== "attachment" || answered || !main) continue;
      const a: Obj = e.attachment ?? {};
      const shown = sum(list(e.rendered).map((r) => r?.content));
      if (!START.has(str(a.type))) typed += shown;
      else if (a.type !== "prompt_snapshot") rendered += shown;
      else if (snapshot === 0) snapshot = sum(list(a.systemPrompt)) + (Array.isArray(a.tools) && a.tools.length > 0 ? JSON.stringify(a.tools).length : 0);
      if (a.type === "instructions") add("rules", sum(list(a.files).map((f) => f?.content)));
      if (a.type === "agent_listing_delta") add("agents", sum(list(a.addedLines)));
      if (a.type === "mcp_instructions_delta") add("mcp", sum(list(a.addedBlocks)));
      if (a.type === "deferred_tools_delta") add("mcp", sum(list(a.addedLines)));
      if (a.type === "skill_listing") {
        listing = entries(str(a.content), list(a.names).map(str).filter((n) => n !== ""));
        add("skills", str(a.content).length);
      }
    }
  }
  return answered ? { at, last: statSync(file).mtimeMs, copy, headless, start, ratio, parts: copy ? {} : parts, listing: copy ? null : listing, calls } : null;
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

export const json = (file: string): Obj | null => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")) as Obj | null;
  } catch {
    return null;
  }
};
/** What the person or the project has set for each skill; the later file counts. */
export function overrides(p: Places): Map<string, string> {
  const all = new Map<string, string>();
  for (const file of [join(p.claude, "settings.json"), join(p.project, ".claude", "settings.json"), join(p.project, ".claude", "settings.local.json"), managedFile()])
    for (const [k, v] of Object.entries(json(file)?.skillOverrides ?? {})) all.set(k, String(v));
  return all;
}
/** Where a skill or command of the person lies, with its description. Null: none of the person's files, so it came with Claude Code. */
export function ownFile(p: Places, name: string): string | null {
  const roots = [p.claude];
  for (let at = p.project; dirname(at) !== at; at = dirname(at)) roots.push(join(at, ".claude"));
  for (const root of roots) for (const file of [join(root, "skills", name, "SKILL.md"), join(root, "commands", `${name}.md`)]) if (statSync(file, { throwIfNoEntry: false })?.isFile() === true) return file;
  return null;
}
/** Characters that Claude Code would list for this file, as far as its header says. */
export function described(file: string): number {
  const head = /^\uFEFF?---\r?\n([^]*?)\r?\n---/.exec(readFileSync(file, "utf8").slice(0, 8000))?.[1] ?? "";
  return Math.min(1536, /^description:[ \t]*(.*)$/m.exec(head)?.[1]?.trim().length ?? 0);
}
/** The files with standing instructions: the person's own and the project's. */
export function ruleFiles(p: Places): string[] {
  const below = (folder: string): string[] => (statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".md")).sort().slice(0, 200).map((f) => join(folder, f)) : []);
  const all = [join(p.claude, "CLAUDE.md"), ...below(join(p.claude, "rules")), join(p.project, "CLAUDE.md"), join(p.project, "CLAUDE.local.md"), join(p.project, ".claude", "CLAUDE.md"), ...below(join(p.project, ".claude", "rules"))];
  return [...new Set(all)].filter((f) => (statSync(f, { throwIfNoEntry: false })?.size ?? Infinity) < 1_000_000);
}
