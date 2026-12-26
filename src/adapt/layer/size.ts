// `adapt sizes` (phase 1b, SPEC_ADDITION 23.4 and 27): how big the jobs of the last 30 days were, and what the two word lists of `way.hint` would have said before each. Code only.
// It prints numbers, writes nothing, sends nothing and calls nobody. The hint itself is not built.

import { lstatSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { full, homeOf, same, Store } from "../collect/store.ts";
import { changes, facts, start, typed } from "../collect/transcript.ts";
import { forgotten } from "./forgotten.ts";
import { Refused } from "./ledger.ts";
import { layerHome, numbers, safe } from "./screens.ts";
import type { Desk } from "./screens.ts";
import { DAYS, projects as projectsBy } from "./turns.ts";

/** A job is large from this many files or lines. The first has one measurement behind it, the second is a guess. */
export const FILES = 6;
export const LINES = 200;
export interface Lists { readonly small: readonly string[]; readonly large: readonly string[] }
export const LISTS: Lists = { small: ["typo", "rename", "bump", "small", "quick", "one line"], large: ["new feature", "redesign", "migrate", "everywhere", "all files", "from scratch", "support for"] };
/** The person has said which way: no line is due. */
const SETTLED = ["just do it", "no plan", "first a plan"];
export type Call = "small" | "large" | "unsure";

const NAMED = /(?:[\p{L}\p{N}_.-]+[\\/])*[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*\.(?:[cm]?[jt]sx?|jsonl?|md|py|rb|go|rs|java|kt|swift|[ch]|cpp|hpp|cs|php|html?|s?css|vue|svelte|ya?ml|toml|sql|sh|ps1|txt|xml|ini|env|cfg|conf|proto|exs?|dart|scala|lua|gradle|tf)(?![\p{L}\p{N}_])/giu;
const wordsOf = (text: string): string[] => text.toLowerCase().replaceAll("’", "'").match(/[\p{L}\p{N}_']+/gu) ?? [];
function said(words: readonly string[], phrase: string): boolean {
  const p = phrase.split(" ");
  return words.some((_, i) => p.every((w, k) => words[i + k] === w) && !words.slice(Math.max(0, i - 3), i).some((w) => w === "not" || w === "no" || w === "don't"));
}
/** `text`: what the person typed, without what was pasted, in a code block or quoted with `>` (`typed`); null: too long to have been typed. */
export function hint(text: string | null, lists: Lists = LISTS): Call {
  if (text === null) return "unsure";
  const files = new Set((text.replace(/\bhttps?:\/\/\S+/g, " ").match(NAMED) ?? []).map((f) => f.toLowerCase().replaceAll("\\", "/"))).size;
  // a word inside `code` or "quotes" is not the person's own wish; a file named there is still named
  const words = wordsOf(text.replace(/`[^`\n]*`|"[^"\n]*"|“[^”\n]*”|«[^»\n]*»|„[^“\n]*“|(?<![\p{L}\p{N}])'[^'\n]*'(?![\p{L}\p{N}])/gu, " , "));
  if (SETTLED.some((s) => said(words, s))) return "unsure";
  const small = lists.small.some((w) => said(words, w));
  const large = lists.large.some((w) => said(words, w));
  if (small && !large && files <= 2) return "small";
  return !small && (large || files >= 3) ? "large" : "unsure";
}

/** One thing that happened in a session, without any of its words. `key` is the same in every copy of it. */
type Event = { readonly at: string; readonly key: string; /** Null: the folder is not certain. */ project: string | null; readonly side: boolean } & (
  | { readonly type: "ask"; readonly call: Call }
  | { readonly type: "edit"; readonly file: string; readonly lines: number }
  | { readonly type: "commit" }
  /** A command of the shell that changed these files, or may have changed files and does not say which (null). */
  | { readonly type: "shell"; readonly files: readonly string[] | null }
);
export interface History {
  /** Session by session, each in the order of time. */
  readonly sessions: readonly (readonly Event[])[];
  readonly damaged: number;
  readonly long: number;
}

const linesOf = (text: unknown): string[] => (typeof text === "string" && text !== "" ? text.replace(/\r?\n$/, "").split(/\r?\n/) : []);
/** Lines that one edit changed: the added or the removed ones, whichever are more, so that a changed line counts once. */
function changed(before: unknown, after: unknown): number {
  const left = new Map<string, number>();
  for (const l of linesOf(before)) left.set(l, (left.get(l) ?? 0) + 1);
  let added = 0;
  for (const l of linesOf(after)) {
    const n = left.get(l) ?? 0;
    if (n > 0) left.set(l, n - 1);
    else added++;
  }
  return Math.max(added, [...left.values()].reduce((a, b) => a + b, 0));
}
const COMMIT = /(?:^|[;&|({\n])[^\S\n]*(?:[A-Za-z_]\w*=\S*\s+)*git(?:\.exe)?(?:\s+-[cC]\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--?[\w-]+(?:=\S+)?)*\s+commit(?![\w-])(?![^;&|\n]*--dry-run)/;
/**
 * The message of a commit can hold anything, so quoted text is not looked at; `git -C "a folder" commit` keeps its folder. A comment goes in the same pass: an apostrophe in it opens
 * no quote, and a `#` in quotes begins no comment.
 */
const commits = (command: string): boolean => COMMIT.test(command.replace(/(?<=-[cC] )(?:"(?:[^"\\]|\\.)*"|'[^']*')|("(?:[^"\\]|\\.)*"|'[^']*')|(?<![^\s;&|()])#[^\n]*/g, (all, quoted?: string) => (quoted !== undefined ? '""' : all.startsWith("#") ? "" : all)));

type Raw = Record<string, any>;
interface Asked { name: string; file: string; lines: number; command: string }
function called(b: Raw): Asked {
  const i = b.input ?? {};
  const name = String(b.name);
  const lines = name === "Write" ? linesOf(i.content).length : name === "Edit" ? changed(i.old_string, i.new_string) : name === "MultiEdit" && Array.isArray(i.edits) ? i.edits.reduce((n: number, e: Raw) => n + changed(e?.old_string, e?.new_string), 0) : 0;
  return { name, file: typeof i.file_path === "string" ? i.file_path : "", lines, command: typeof i.command === "string" ? i.command : "" };
}

/** Files of Claude Code's own: its notes, plans and scratch folder are no part of a job. */
const ownFile = (claude: string): ((file: string) => boolean) => {
  const own = ["projects", "plans"].map((f) => same(join(claude, f) + sep));
  return (file) => own.some((o) => same(file).startsWith(o)) || /[\\/]claude(?:-[\w-]+)?[\\/].*[\\/]scratchpad[\\/]/i.test(file);
};

/** The session files of the last 30 days, with those of sub-agents. They are read in pieces and only read. */
export function readHistory(claude: string, projectOf: (folder: string) => string | null, lists: Lists = LISTS, now = Date.now()): History {
  const since = now - DAYS * 86_400_000;
  const top = join(claude, "projects");
  const list = (folder: string): { name: string; dir: boolean }[] => (statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder, { withFileTypes: true }).map((e) => ({ name: e.name, dir: e.isDirectory() })) : []);
  const files: { file: string; session: string | null; changed: number }[] = [];
  /** `session`: the folder says it; null: the entries have to. */
  const add = (file: string, session: string | null): void => {
    const st = lstatSync(file, { throwIfNoEntry: false });
    if (st?.isFile() === true && st.mtimeMs >= since) files.push({ file, session, changed: st.mtimeMs });
  };
  const below = (folder: string, session: string): void => {
    for (const e of list(folder)) if (e.dir) below(join(folder, e.name), session);
    else if (e.name.endsWith(".jsonl")) add(join(folder, e.name), session);
  };
  for (const project of list(top).filter((e) => e.dir))
    for (const e of list(join(top, project.name))) {
      const here = join(top, project.name, e.name);
      if (e.dir) below(join(here, "subagents"), e.name);
      else if (e.name.endsWith(".jsonl")) add(here, e.name.startsWith("agent-") ? null : basename(e.name, ".jsonl"));
    }
  files.sort((a, b) => a.changed - b.changed); // a copy of a session comes after what it was copied from

  const own = ownFile(claude);
  const sessions = new Map<string, Event[]>();
  const skipped = { damaged: 0, long: 0 };
  for (const { file, session } of files) {
    const open = new Map<string, Asked>();
    const raw = (e: Raw): void => {
      if (typeof e.timestamp !== "string") return;
      const cwd = String(e.cwd ?? "");
      const id = session ?? String(e.sessionId ?? file);
      const push = (event: Event): void => {
        const all = sessions.get(id);
        if (all === undefined) sessions.set(id, [event]);
        else all.push(event);
      };
      const at = e.timestamp;
      const project = (): string | null => (cwd === "" ? null : projectOf(cwd));
      const side = e.isSidechain === true;
      const content = e.type === "attachment" ? e.attachment?.prompt : e.message?.content;
      const blocks: Raw[] = Array.isArray(content) ? content : [];
      if (e.type === "assistant") {
        for (const b of blocks) if (b?.type === "tool_use" && typeof b.id === "string") open.set(b.id, called(b));
        return;
      }
      const results = e.type === "user" ? blocks.filter((b) => b?.type === "tool_result") : [];
      if (results.length === 0) {
        // a prompt that the person typed: the marks are those the reader goes by
        const queued = e.type === "attachment" && e.attachment?.type === "queued_command" && e.attachment.commandMode === "prompt";
        const origin = queued ? e.attachment.origin : e.origin;
        if (side || (e.type !== "user" && !queued) || origin?.kind !== "human" || e.isMeta === true || e.attachment?.isMeta === true || e.isCompactSummary === true || ["system", "sdk"].includes(e.promptSource)) return;
        const text = typeof content === "string" ? content : blocks.map((b) => (b?.type === "text" ? String(b.text) : "")).join("\n");
        const t = typed(text);
        push({ type: "ask", at, key: String((queued ? e.attachment.source_uuid : null) ?? e.uuid ?? ""), project: project(), side, call: hint(t.text, lists) });
        return;
      }
      for (const b of results) {
        const call = open.get(b.tool_use_id);
        if (call === undefined) continue;
        open.delete(b.tool_use_id);
        const key = String(b.tool_use_id);
        const r = e.toolUseResult;
        const ok = b.is_error !== true;
        if (["Write", "Edit", "MultiEdit"].includes(call.name)) {
          if (!ok || call.file === "") continue; // it failed or was refused: nothing was changed
          const path = resolve(cwd || ".", call.file);
          if (own(path)) continue;
          // where the result says what changed, that is better than what the call asked for
          const patch: unknown[] = Array.isArray(r?.structuredPatch) ? r.structuredPatch.flatMap((h: Raw) => (Array.isArray(h?.lines) ? h.lines : [])) : [];
          const marked = (sign: string): number => patch.filter((l) => typeof l === "string" && l.startsWith(sign)).length;
          push({ type: "edit", at, key, project: project(), side, file: same(path), lines: patch.length > 0 ? Math.max(marked("+"), marked("-")) : call.lines });
        } else if (call.name === "Bash" || call.name === "PowerShell") {
          if (e.toolDenialKind === "user-rejected" || r === "User rejected tool use") continue;
          const named = r?.bashEditDiff?.files;
          if (Array.isArray(named)) push({ type: "shell", at, key, project: project(), side, files: named.map((f: Raw) => same(resolve(cwd || ".", String(f?.filePath)))).filter((f: string) => !own(f)) });
          else if (changes(call.command.replace(/\d?>&\d|\d?>\s*(?:\/dev\/null|\$null|NUL\b)/g, " "))) push({ type: "shell", at, key, project: project(), side, files: null });
          if (ok && commits(call.command)) push({ type: "commit", at, key: `${key}:commit`, project: project(), side });
        }
      }
    };
    try {
      for (const _ of facts(file, start(), skipped, { go: () => true, print: () => "", raw }));
    } catch {
      // a file that can not be read gives nothing more
      skipped.damaged++;
    }
  }
  for (const all of sessions.values()) {
    // a sub-agent may work in a folder of its own, such as a worktree: its work belongs to the session's project
    const home = all.find((e) => !e.side && e.project !== null)?.project ?? null;
    for (const e of all) if (e.side) e.project ??= home;
    all.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }
  return { sessions: [...sessions.values()], ...skipped };
}

export interface Job { readonly files: number; readonly lines: number; readonly large: boolean; readonly call: Call }
export interface Counted { readonly jobs: readonly Job[]; readonly shellFiles: number; readonly shellUnnamed: number; readonly untied: number }
interface Span { readonly edits: Map<string, { file: string; lines: number }>; readonly at: string; call: Call }

/**
 * A job: the edits of a session from its start, or from a commit of the agent, to the next commit. Its call is the last line that the lists would have shown before its first edit.
 * A resumed or forked session holds copies of the earlier one: jobs that share an edit are one job.
 */
export function count(history: History, chosen: ReadonlySet<string>, forgot: (key: string, project: string, at: string) => boolean = () => false, now = Date.now()): Counted {
  const since = new Date(now - DAYS * 86_400_000).toISOString();
  const owner = new Map<string, Span>();
  const spans = new Set<Span>();
  const shell = new Set<string>();
  const unnamed = new Set<string>();
  const edited = new Set<string>();
  const untied = new Set<string>();
  const close = (span: Span): void => {
    const earlier = [...new Set([...span.edits.keys()].flatMap((k) => owner.get(k) ?? []))];
    const [into = span, ...others] = earlier;
    for (const other of earlier.length === 0 ? [] : [...others, span]) {
      for (const [k, e] of other.edits) into.edits.set(k, e);
      if (into.call === "unsure") into.call = other.call;
      spans.delete(other);
    }
    spans.add(into);
    for (const k of into.edits.keys()) owner.set(k, into);
  };
  for (const session of history.sessions) {
    let span: Span | null = null;
    let asked: Call = "unsure";
    for (const e of session) {
      const taken = e.project !== null && chosen.has(e.project) && !forgot(e.type === "ask" ? e.key : "", e.project, e.at);
      if (e.type === "commit") {
        if (span !== null) close(span);
        span = null;
      } else if (e.type === "edit" && e.project === null && e.at >= since) untied.add(e.key);
      else if (!taken) continue;
      else if (e.type === "ask") {
        if (e.call !== "unsure") asked = e.call;
      } else if (e.type === "edit") {
        span ??= { edits: new Map(), at: e.at, call: asked };
        span.edits.set(e.key, { file: e.file, lines: e.lines });
        edited.add(e.file);
        asked = "unsure";
      } else if (e.at >= since) {
        if (e.files === null) unnamed.add(e.key);
        else for (const f of e.files) shell.add(f);
      }
    }
    if (span !== null) close(span);
  }
  const jobs = [...spans].filter((s) => s.at >= since).map((s): Job => {
    const all = [...s.edits.values()];
    const files = new Set(all.map((e) => e.file)).size;
    const lines = all.reduce((n, e) => n + e.lines, 0);
    return { files, lines, large: files >= FILES || lines >= LINES, call: s.call };
  });
  return { jobs, shellFiles: [...shell].filter((f) => !edited.has(f)).length, shellUnnamed: unnamed.size, untied: untied.size };
}

export type Verdict = "too little data" | "stop" | "pass" | "between";
/** SPEC_ADDITION 27, phase 1b. `called`: jobs called large; `right`: those of them that were. Whole numbers only, so that a mark that is just met is met. */
export function verdict(jobs: number, large: number, called: number, right: number): Verdict {
  if (jobs < 40 || large < 15) return "too little data";
  // under 5 in 10, or no better than the share of large jobs in all
  if (called === 0 || right * 10 < called * 5 || right * jobs <= large * called) return "stop";
  return right * 10 >= called * 7 && right * jobs >= 2 * large * called ? "pass" : "between";
}
const MEANS: Record<Verdict, string> = {
  "too little data": "fewer than 40 jobs or 15 large ones; repeat once with a second person",
  stop: "no hint before the work, ever; the line after the work stays",
  pass: "the lists are good enough for a hint",
  between: "one repair and one new measurement on the same jobs; if that is no pass, it is a stop",
};

/** Numbers only. */
export function measurement(c: Counted, projects: number, history: Pick<History, "damaged" | "long">): string {
  const n = (test: (j: Job) => boolean): number => c.jobs.filter(test).length;
  const large = n((j) => j.large);
  const called = n((j) => j.call === "large");
  const right = n((j) => j.call === "large" && j.large);
  const v = verdict(c.jobs.length, large, called, right);
  return [
    "Measurement of phase 1b (numbers only, no content; it can be shared)",
    `days: ${DAYS}; large: from ${FILES} files or ${LINES} lines`,
    `projects chosen: ${projects}`,
    `jobs: ${c.jobs.length}`,
    `large jobs: ${large}`,
    `share of large jobs in all: ${c.jobs.length === 0 ? "no jobs" : `${Math.round((100 * large) / c.jobs.length)}%`}`,
    `called large and right: ${right}`,
    `called large and wrong: ${called - right}`,
    `called small and right: ${n((j) => j.call === "small" && !j.large)}`,
    `called small and wrong: ${n((j) => j.call === "small" && j.large)}`,
    `unsure: ${n((j) => j.call === "unsure")} (of them large: ${n((j) => j.call === "unsure" && j.large)})`,
    `verdict: ${v} (${MEANS[v]})`,
    `files changed through the shell and not counted: ${c.shellFiles}, where the session files name them`,
    `shell commands that may have changed files without naming them: ${c.shellUnnamed}`,
    `edits left out, folder not certain (all projects): ${c.untied}`,
    `not read: ${history.long} lines over 16 MB, ${history.damaged} damaged lines or files`,
  ].join("\n");
}

export async function sizes(word: string | undefined, d: Desk): Promise<void> {
  const { say, env } = d;
  if (word !== undefined) throw new Refused("Too many words. adapt --help shows what there is.");
  // the list of projects shows paths, and a session of an agent would take them to its model
  if (!d.keyboard) throw new Refused("`adapt sizes` asks you which projects take part. Run it yourself in a terminal (on Windows: PowerShell or Windows Terminal), not through a pipe and not inside Claude Code.");
  const store = new Store(homeOf(env));
  let settings: ReturnType<Store["config"]> = null;
  try {
    settings = store.config();
  } catch {
    // then the usual place, and every repository is a project of its own
  }
  const claude = full(resolve(env.CLAUDE_CONFIG_DIR || settings?.claude || join(homedir(), ".claude")));
  say(`Reading the session files of the last ${DAYS} days that Claude Code keeps on this computer. Nothing is sent, and nothing is written.`);
  const forgot = forgotten(store, layerHome(env));
  const history = readHistory(claude, projectsBy(Object.values(settings?.projects ?? {}).map((p) => p.path)));
  const all = new Set(history.sessions.flatMap((s) => s.flatMap((e) => (e.type === "edit" && e.project !== null ? [e.project] : []))));
  const listed = [...all].map((p) => [p, count(history, new Set([p]), forgot).jobs.length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const untied = count(history, new Set(), forgot).untied;
  if (untied > 0) say(`\n${untied} edits are in folders that can not be tied to a project for certain (gone or moved, a link, a worktree). They are left out, whatever you choose.`);
  if (listed.length === 0) return say("No job was found: no edit by Claude Code in a folder that can be tied to a project.");
  say("\nYour projects with jobs:");
  listed.forEach(([p, n], i) => say(`${String(i + 1).padStart(3)}  ${n} jobs  ${safe(p)}`));
  const picked = numbers((await d.question('Which take part? Numbers such as 1,3-5 (or "all"; empty: none): ')) ?? "", listed.length);
  if (picked.length === 0) return say("No project chosen.");
  const chosen = new Set(picked.map((i) => (listed[i - 1] as (typeof listed)[number])[0]));
  say(`\n${measurement(count(history, chosen, forgot), chosen.size, history)}`);
}
