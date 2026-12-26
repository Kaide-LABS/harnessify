// The form of everything that the recorder writes: numbers, yes or no, moments, random numbers, and labels from the closed lists below. No word of a message, no name of a file, a branch, a person
// or a tool of the person's own fits into it. `line` is the only way into the record and `memo` the only way into what a source remembers; both refuse a value that is not of this form.

import { createHash } from "node:crypto";

/** What a message asks for. */
export const TASKS = ["fix", "build", "change", "explain", "search", "review", "test", "document", "write", "data", "design", "setup", "git", "release", "plan"] as const;
export const STAGES = ["plan", "make", "check", "finish"] as const;
/** How a message takes the answer before it. */
export const REACTIONS = ["corrected", "agreed", "none", "unclear"] as const;
/** The rule that said so (judge.ts). */
export const REASONS = [
  "begins with no", "says it is wrong", "says it does not work", "says it is still wrong", "refers to what was asked before", "asks to undo", "asks to stop", "names a mistake", "rejects the result",
  "a command", "a friendly no", "begins with no, but agrees", "asks the same again", "much like the prompt before", "could be a correction or a new wish", "not recognised as English", "no sign of a correction",
] as const;
export const SIZES = ["short", "medium", "long"] as const;
/** Languages, programs and services that everybody can look up. A name that is not here leaves no trace. */
export const NAMES = [
  "python", "javascript", "typescript", "java", "go", "rust", "c++", "c#", "php", "ruby", "swift", "kotlin", "scala", "sql", "html", "css", "bash", "powershell", "markdown", "json", "yaml", "csv", "regex", "latex", "svg",
  "git", "github", "github actions", "gitlab", "docker", "kubernetes", "terraform", "ansible", "nginx", "linux", "windows", "macos", "aws", "azure", "google cloud", "vercel", "netlify", "cloudflare",
  "react", "vue", "angular", "svelte", "next.js", "node", "deno", "bun", "express", "django", "flask", "fastapi", "rails", "laravel", "spring", "tailwind", "bootstrap", "electron", "flutter",
  "npm", "pnpm", "yarn", "pip", "poetry", "uv", "cargo", "maven", "gradle", "make", "cmake", "webpack", "vite", "eslint", "prettier", "ruff", "black", "mypy",
  "pytest", "jest", "vitest", "mocha", "playwright", "cypress", "selenium", "junit",
  "postgres", "mysql", "sqlite", "mongodb", "redis", "elasticsearch", "graphql", "pandas", "numpy", "pytorch", "tensorflow", "jupyter",
  "excel", "word", "powerpoint", "google sheets", "google docs", "figma", "notion", "slack", "jira", "vscode", "wordpress", "shopify",
] as const;
/** Commands that Claude Code brings itself; one of the person's own is "other". */
export const COMMANDS = ["/add-dir", "/agents", "/clear", "/compact", "/config", "/context", "/cost", "/doctor", "/exit", "/export", "/help", "/hooks", "/init", "/login", "/logout", "/loop", "/mcp", "/memory", "/model", "/permissions", "/plan", "/plugin", "/pr-comments", "/resume", "/review", "/rewind", "/security-review", "/skills", "/status", "/tasks", "/usage", "/vim", "other"] as const;
export const TOOLS = [..."Agent AskUserQuestion Bash BashOutput Edit EnterPlanMode EnterWorktree ExitPlanMode ExitWorktree Glob Grep KillShell LSP Monitor MultiEdit NotebookEdit NotebookRead PowerShell Read SendMessage Skill Task TaskCreate TaskGet TaskList TaskOutput TaskStop TaskUpdate TodoWrite ToolSearch WebFetch WebSearch Workflow Write".split(" "), "connected server", "other"] as readonly string[];
export const MODELS = ["opus", "sonnet", "haiku", "fable", "other"] as const;
export const EFFORTS = ["low", "medium", "high", "xhigh", "max", "other"] as const;
export const MODES = ["default", "plan", "acceptEdits", "auto", "dontAsk", "bypassPermissions", "other"] as const;
export const STOPS = ["stop", "other"] as const;
/** The answers that `adapt ask` offers. */
export const ROLES = ["developer", "designer", "data analyst", "researcher", "writer", "teacher", "student", "manager", "administrator of systems", "founder", "other"] as const;
export const WISHES = ["short answers", "detailed answers", "plain words, no jargon", "ask before large changes", "make a plan first", "run the tests before saying it is done", "no comments in the code unless asked", "do not add packages without asking", "never commit or push by itself", "change only what was asked", "say when something is not certain", "show the changes before making them"] as const;
export const SOURCES = ["hooks", "history", "git", "about"] as const;
export const AUTHORS = ["person", "host", "agent", "automation"] as const;

export type Value = string | number | boolean | null | readonly string[];
/** A list: one of these or null. `many`: some of these, each once. */
type Rule = "number" | "boolean" | readonly string[] | { readonly many: readonly string[] };
export interface Kind { readonly days: number; readonly authors: readonly (typeof AUTHORS)[number][]; readonly body: Readonly<Record<string, Rule>> }
const outcome: Kind = { days: 90, authors: ["host"], body: { lines: "number", surviving: "number", minutes: "number", back_to_commit: "boolean", unsure: "boolean" } };
/** Every kind of event and every field of its body. There is no other. */
export const KINDS: Readonly<Record<string, Kind>> = {
  "prompt.submitted": { days: 90, authors: ["person", "automation"], body: { labelled: "boolean", reaction: REACTIONS, why: REASONS, task: TASKS, stage: STAGES, names: { many: NAMES }, size: SIZES, pasted: "boolean", quoted: "boolean", command: COMMANDS, while_working: "boolean", repeated: "boolean" } },
  "action.replied": { days: 90, authors: ["agent"], body: {} },
  "action.interrupted": { days: 90, authors: ["person", "host"], body: { reason: STOPS } },
  "action.tool": { days: 90, authors: ["agent"], body: { tool: TOOLS, ok: "boolean", refused_by_person: "boolean", skill: "boolean" } },
  "action.turn": { days: 90, authors: ["agent"], body: { model: MODELS, effort: EFFORTS, permission_mode: MODES, input: "number", output: "number", cache_read: "number", cache_write: "number", asked: "boolean" } },
  "session.setup": { days: 90, authors: ["host"], body: { instructions: "boolean", changed: "boolean" } },
  "outcome.edit_reverted": outcome,
  "outcome.edit_rewritten": outcome,
  "identity.role": { days: 365, authors: ["person"], body: { choice: ROLES } },
  "identity.work": { days: 365, authors: ["person"], body: { choice: TASKS } },
  "statement.wish": { days: 365, authors: ["person"], body: { choice: WISHES } },
};

export interface Envelope {
  readonly v: 2;
  /** Made from Claude Code's random number of the entry with a key of this computer; for an answer of `ask`, from the chosen label. */
  readonly id: string;
  readonly kind: string;
  readonly at: string;
  readonly expires_at: string;
  /** The source that wrote it. */
  readonly by: string;
  readonly author: string;
  /** Fingerprints of Claude Code's random numbers. */
  readonly session: string | null;
  readonly turn: string | null;
  readonly body: Readonly<Record<string, Value>>;
}

const MOMENT = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const PRINT = /^[0-9a-f]{12}$/;
const is = (list: readonly string[], v: unknown): boolean => typeof v === "string" && list.includes(v);
const moment = (v: unknown): boolean => typeof v === "string" && MOMENT.test(v) && !Number.isNaN(Date.parse(v));
function allowed(rule: Rule | undefined, v: unknown): boolean {
  if (rule === undefined) return false;
  if (v === null) return true;
  if (rule === "boolean") return typeof v === "boolean";
  if (rule === "number") return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1e12;
  if ("many" in rule) return Array.isArray(v) && v.length <= 8 && new Set(v).size === v.length && v.every((x) => is(rule.many, x));
  return is(rule, v);
}
const ENVELOPE = ["v", "id", "kind", "at", "expires_at", "by", "author", "session", "turn", "body"];
/** The first field that does not fit, by its place and never by its value; null: all of it fits. */
export function misfit(r: unknown): string | null {
  if (typeof r !== "object" || r === null) return "the record";
  const e = r as Record<string, unknown>;
  if (Object.keys(e).length !== ENVELOPE.length || !ENVELOPE.every((k) => k in e)) return "the fields";
  if (e.v !== 2) return "v";
  if (typeof e.id !== "string" || !/^sig_[0-9a-f]{20}$/.test(e.id)) return "id";
  const kind = typeof e.kind === "string" && Object.hasOwn(KINDS, e.kind) ? KINDS[e.kind] : undefined;
  if (kind === undefined) return "kind";
  if (!moment(e.at)) return "at";
  if (!moment(e.expires_at)) return "expires_at";
  if (!is(SOURCES, e.by)) return "by";
  if (!is(kind.authors, e.author)) return "author";
  for (const k of ["session", "turn"]) if (e[k] !== null && !(typeof e[k] === "string" && PRINT.test(e[k]))) return k;
  if (typeof e.body !== "object" || e.body === null || Array.isArray(e.body)) return "body";
  for (const [k, v] of Object.entries(e.body)) if (!Object.hasOwn(kind.body, k) || !allowed(kind.body[k], v)) return Object.hasOwn(kind.body, k) ? k : "a field of the body";
  return null;
}
/** A value that is not of the form. Its words name the field only. */
export class Misfit extends Error {
  constructor(where: string) {
    super(`a value that is on none of our lists was refused: ${where}`);
  }
}
/** The one way into the record. */
export function line(r: Envelope): string {
  const wrong = misfit(r);
  if (wrong !== null) throw new Misfit(wrong);
  return `${JSON.stringify(r)}\n`;
}

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const NUMBER = new RegExp(`^(?:${UUID}|[0-9a-f]{12}|[0-9a-f]{32})$`);
/** The name of a session file, as Claude Code gives it. */
export const SESSION_FILE = new RegExp(`^${UUID}\\.jsonl$`);
/** A random number of Claude Code as it is; anything else that stands in its place only as a fingerprint, so that no word can stand there. */
export const numberOf = (id: unknown): string => (typeof id === "string" && NUMBER.test(id) ? id : id === undefined || id === "" ? "" : createHash("sha256").update(String(id)).digest("hex").slice(0, 32));
const LABELS: ReadonlySet<string> = new Set([...TASKS, ...TOOLS, ...MODELS, ...EFFORTS, ...MODES, ...ROLES, ...WISHES, "yes", "no", "unclear", ".", ""]);
/** The words of our own programs for the parts of what they remember. */
const PARTS: ReadonlySet<string> = new Set("cursor at offset skip going turn replied idle tools last name skill command end cwd session used model effort permission_mode seconds input output cache_read cache_write asked file place whole lines branch unsure identity.role identity.work statement.wish".split(" "));
/** What a source remembers from one time to the next, and every other small file beside the record. */
export function memo(value: unknown): string {
  const look = (v: unknown): void => {
    if (v === null || v === undefined || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) return;
    if (typeof v === "string") {
      if (!(NUMBER.test(v) || LABELS.has(v) || SESSION_FILE.test(v) || MOMENT.test(v) || /^sig_[0-9a-f]{20}$/.test(v) || /^\d{1,16} \d{1,16}(?:\.\d{1,8})?$/.test(v))) throw new Misfit("what a source remembers");
    } else if (Array.isArray(v)) v.forEach(look);
    else for (const [k, x] of Object.entries(v as object)) {
      if (!PARTS.has(k)) look(k);
      look(x);
    }
  };
  look(value);
  return JSON.stringify(value);
}

/** The label for a name that somebody else chose. */
export const pick = <T extends string>(list: readonly T[], v: unknown): T | null => (typeof v !== "string" || v === "" ? null : list.includes(v as T) ? (v as T) : (list.at(-1) as T));
export const toolOf = (name: unknown): string => (typeof name === "string" && name.startsWith("mcp__") ? "connected server" : (pick(TOOLS, name) ?? "other"));
export const modelOf = (name: unknown): string | null => (typeof name !== "string" || name === "" ? null : (MODELS.find((m) => m !== "other" && new RegExp(`^(?:[a-z.]+[./])?claude-(?:[\\d-]+-)?${m}\\b`).test(name)) ?? "other"));
/** Two digits say how large it was. */
export const coarse = (n: number): number => {
  if (!Number.isFinite(n) || n <= 0) return 0;
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.min(1e12, Math.round(n / unit) * unit);
};
