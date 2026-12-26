// `hfy scout on | off | status`, for one work folder of Claude Code. `on` adds two helper files, four hooks in the person's own settings file of the project and a
// block in git's private ignore list. What was there before is kept in a record outside the project, so that `off` puts it back byte for byte. A file of the
// person is never overwritten and never deleted.

import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { sha256 } from "../hash.ts";
import { layer } from "./state.ts";
import type { Project } from "./state.ts";
import { CLI, HOOK, NODE, checker, reader } from "./texts.ts";

export interface Settings { model: string; minFiles: number; minTokens: number }
export const DEFAULTS: Settings = { model: "haiku", minFiles: 3, minTokens: 6000 };
export const HELPERS = ["reader", "checker"] as const;
const TAG = "hfy-scout";

interface Change { path: string; kind: "own" | "settings" | "exclude"; before: string | null; written: string }
export interface Record_ { v: 1; settings: Settings; changes: Change[]; folders: string[] }

export function record(p: Project): Record_ | null {
  try {
    return JSON.parse(readFileSync(p.record, "utf8")) as Record_;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error(`the record ${p.record} can not be read: ${(e as Error).message}`);
  }
}

function checkSettings(s: Settings): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:\/@\[\]-]{0,120}$/.test(s.model) || s.model === "inherit") throw new Error(`not a model for a helper: ${JSON.stringify(s.model)} (give an alias such as haiku, or a full model id)`);
  for (const k of ["minFiles", "minTokens"] as const) if (!Number.isInteger(s[k]) || s[k] < 0 || s[k] > 10_000_000) throw new Error(`${k} must be a whole number from 0 up`);
}

const bytes = (path: string): Buffer | null => (lstatSync(path, { throwIfNoEntry: false }) === undefined ? null : readFileSync(path));

/** A part of the path below `base` that is a link: the project must not decide where this command writes. */
function linkIn(base: string, path: string): string | null {
  const parts = relative(base, path).split(sep);
  let at = base;
  for (const part of parts) {
    at = join(at, part);
    if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() === true) return at;
  }
  return null;
}

function replace(path: string, data: Buffer): void {
  const temporary = `${path}.${process.pid}.hfy-tmp`;
  const mode = lstatSync(path, { throwIfNoEntry: false })?.mode;
  try {
    writeFileSync(temporary, data, { flag: "wx", ...(mode === undefined ? {} : { mode: mode & 0o777 }) });
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** Makes the folders that are missing and says which, the outermost first. */
function folders(path: string): string[] {
  const missing: string[] = [];
  for (let at = dirname(path); !existsSync(at); at = dirname(at)) missing.unshift(at);
  return missing;
}

/** Every `.md` file below the agents folder of the project that calls itself by one of our names. */
function sameNames(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".md"))
    .map((f) => join(folder, f))
    .filter((f) => {
      try {
        const head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(f, "utf8"))?.[1] ?? "";
        return HELPERS.some((n) => new RegExp(`^name:\\s*["']?${n}["']?\\s*$`, "m").test(head));
      } catch {
        return false;
      }
    });
}

const hook = { type: "command", command: NODE, args: ["--no-warnings", HOOK, TAG], timeout: 30 };
const HOOKS: Record<string, { matcher?: string }> = { SessionStart: {}, PreToolUse: { matcher: "Agent|Task|Bash" }, PostToolUse: { matcher: "Agent|Task|Bash" }, PostToolUseFailure: { matcher: "Bash" } };
const table = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function parse(data: Buffer, path: string): Record<string, unknown> {
  const text = data.toString("utf8").replace(/^\uFEFF/, "");
  let all: unknown;
  try {
    all = text.trim() === "" ? {} : JSON.parse(text);
  } catch (e) {
    throw new Error(`${path} is not readable JSON (${(e as Error).message}); nothing was changed`);
  }
  const hooks = table(all) ? all.hooks : null;
  if (!table(all) || (hooks !== undefined && (!table(hooks) || !Object.values(hooks).every(Array.isArray)))) throw new Error(`${path} does not have the shape of a settings file; nothing was changed`);
  return all;
}
/** JSON with the line ends and the mark at the start of the file it replaces. */
function shaped(all: object, like: Buffer | null): Buffer {
  const old = like?.toString("utf8") ?? "";
  const text = `${JSON.stringify(all, null, 2)}\n`;
  return Buffer.from((old.startsWith("\uFEFF") ? "\uFEFF" : "") + (old.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text));
}

function withHooks(before: Buffer | null, path: string): Buffer {
  const all = before === null ? {} : parse(before, path);
  const hooks = { ...((all.hooks ?? {}) as Record<string, unknown[]>) };
  for (const [event, more] of Object.entries(HOOKS)) hooks[event] = [...(hooks[event] ?? []), { ...more, hooks: [hook] }];
  return shaped({ ...all, hooks }, before);
}
const isOurs = (h: unknown): boolean => table(h) && Array.isArray(h.args) && h.args.includes(TAG);
/** The settings without our hooks; what the person added since stays. */
function withoutHooks(now: Buffer, before: Buffer | null, path: string): Buffer | null {
  const all = parse(now, path);
  const had = before === null ? {} : parse(before, path);
  const hooks: Record<string, unknown[]> = {};
  for (const [event, groups] of Object.entries((all.hooks ?? {}) as Record<string, unknown[]>)) {
    const left = groups.map((g) => (table(g) && Array.isArray(g.hooks) && g.hooks.some(isOurs) ? { ...g, hooks: g.hooks.filter((h) => !isOurs(h)) } : g)).filter((g) => !(table(g) && Array.isArray(g.hooks) && g.hooks.length === 0));
    if (left.length > 0 || (had.hooks as Record<string, unknown> | undefined)?.[event] !== undefined) hooks[event] = left;
  }
  const rest = { ...all };
  if (Object.keys(hooks).length > 0 || had.hooks !== undefined) rest.hooks = hooks;
  else delete rest.hooks;
  if (before === null && Object.keys(rest).length === 0) return null;
  return JSON.stringify(rest) === JSON.stringify(had) && before !== null ? before : shaped(rest, now);
}

const fence = (p: Project): [string, string] => [`# ${TAG} ${p.record.slice(-21, -5)} begin`, `# ${TAG} ${p.record.slice(-21, -5)} end`];
function withBlock(p: Project, before: Buffer | null, names: readonly string[]): Buffer {
  const old = before ?? Buffer.alloc(0);
  const eol = old.includes("\r\n") ? "\r\n" : "\n";
  const [begin, end] = fence(p);
  const gap = old.length === 0 || old.at(-1) === 10 ? "" : eol;
  return Buffer.concat([old, Buffer.from(`${gap}${[begin, ...names, end].join(eol)}${eol}`)]);
}
function withoutBlock(p: Project, now: Buffer, before: Buffer | null): Buffer | null {
  const [begin, end] = fence(p);
  const text = now.toString("latin1"); // byte for byte
  const lines = text.split(/(?<=\n)/);
  const from = lines.findIndex((l) => l.trimEnd() === begin);
  const to = lines.findIndex((l, i) => i > from && l.trimEnd() === end);
  if (from < 0 || to < 0) return now;
  lines.splice(from, to - from + 1);
  const left = lines.join("");
  return before === null && left === "" ? null : Buffer.from(left, "latin1");
}

/** Puts back what the record says was there. Says what it had to leave. */
function restore(p: Project, r: Record_): string[] {
  const left: string[] = [];
  for (const c of r.changes) {
    const base = c.kind === "exclude" ? dirname(dirname(c.path)) : p.root;
    const link = linkIn(base, c.path);
    if (link !== null) {
      left.push(`${c.path} was left as it is: ${link} is now a link, and nothing is written through one.`);
      continue;
    }
    const before = c.before === null ? null : Buffer.from(c.before, "base64");
    const now = bytes(c.path);
    if (now === null || (before !== null && now.equals(before))) continue; // gone by the person's hand, or never written
    let back: Buffer | null = before;
    if (sha256(now) !== c.written) {
      if (c.kind === "own") {
        left.push(`${c.path} was changed since \`on\`, so it was left. Remove it yourself if you do not want it.`);
        continue;
      }
      try {
        back = c.kind === "settings" ? withoutHooks(now, before, c.path) : withoutBlock(p, now, before);
      } catch (e) {
        left.push(`${c.path} was left as it is: ${(e as Error).message}. Remove the hooks that name "${TAG}" yourself.`);
        continue;
      }
    }
    if (back === null) rmSync(c.path, { force: true });
    else if (!back.equals(now)) replace(c.path, back);
  }
  for (const f of [...r.folders].reverse()) if (lstatSync(f, { throwIfNoEntry: false })?.isDirectory() === true && readdirSync(f).length === 0) rmdirSync(f);
  rmSync(p.record, { force: true });
  return left;
}

/** One `on` or `off` at a time in a repository: a write transaction of the layer is the lock, and a killed process lets it go. */
function alone<T>(p: Project, work: () => T): T {
  const db = layer(p);
  try {
    db.exec("BEGIN IMMEDIATE");
    try {
      return work();
    } finally {
      db.exec("COMMIT");
    }
  } finally {
    db.close();
  }
}

export function off(p: Project): string {
  return alone(p, () => {
    const r = record(p);
    if (r === null) return `hfy scout is not on in ${p.root}; nothing was changed.`;
    const left = restore(p, r);
    return [`hfy scout is off in ${p.root}. Sessions that are still open keep the helpers until you start them anew.`, ...(left.length === 0 ? ["What was there before `on` is back."] : left)].join("\n");
  });
}

export function on(p: Project, wanted: Partial<Settings> = {}): string {
  return alone(p, () => {
    const had = record(p);
    const settings: Settings = { ...DEFAULTS, ...had?.settings, ...wanted };
    checkSettings(settings);
    const agents = join(p.root, ".claude", "agents");
    const local = join(p.root, ".claude", "settings.local.json");
    const own: [string, Buffer][] = [[join(agents, "reader.md"), Buffer.from(reader(settings.model))], [join(agents, "checker.md"), Buffer.from(checker(settings.model))]];
    if (had !== null) {
      const same = had.changes.every((c) => bytes(c.path) !== null && sha256(bytes(c.path) as Buffer) === c.written) && own.every(([f, data]) => bytes(f)?.equals(data) === true);
      if (same && JSON.stringify(settings) === JSON.stringify(had.settings)) return `hfy scout is already on in ${p.root}.`;
      const left = restore(p, had);
      if (left.length > 0) throw new Error(`${left.join("\n")}\nhfy scout is now off; switch it on again when that is settled.`);
    }
    for (const path of [agents, local, ...own.map(([f]) => f)]) {
      const link = linkIn(p.root, path);
      if (link !== null) throw new Error(`${link} is a link; nothing is written through a link, and nothing was changed`);
    }
    const theirs = [...new Set([...own.map(([f]) => f).filter((f) => lstatSync(f, { throwIfNoEntry: false }) !== undefined), ...sameNames(agents)])];
    if (theirs.length > 0) throw new Error(`you have a helper of the same name or a file in the way: ${theirs.join(", ")}. Yours is left as it is and nothing was changed.`);

    const plan: [Change, Buffer][] = [];
    const add = (path: string, kind: Change["kind"], after: (before: Buffer | null) => Buffer): void => {
      const before = bytes(path);
      const data = after(before);
      plan.push([{ path, kind, before: before?.toString("base64") ?? null, written: sha256(data) }, data]);
    };
    for (const [path, data] of own) add(path, "own", () => data);
    add(local, "settings", (before) => withHooks(before, local));
    const notes: string[] = [];
    if (p.exclude !== null) {
      const link = linkIn(dirname(dirname(p.exclude)), p.exclude);
      const names = ["/.claude/agents/reader.md", "/.claude/agents/checker.md", ...(existsSync(local) ? [] : ["/.claude/settings.local.json"])];
      if (link === null) add(p.exclude, "exclude", (before) => withBlock(p, before, names));
      else notes.push(`${link} is a link, so git was not told to leave the new files out. Do not commit them.`);
    }
    const made = [...new Set(plan.flatMap(([c]) => folders(c.path)))];
    const r: Record_ = { v: 1, settings, changes: plan.map(([c]) => c), folders: made };
    writeFileSync(p.record, JSON.stringify(r), { mode: 0o600 }); // first: a kill from here on leaves a way back
    try {
      for (const f of made) mkdirSync(f, { recursive: true });
      for (const [c, data] of plan) replace(c.path, data);
    } catch (e) {
      restore(p, r);
      throw e;
    }
    const user = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "agents");
    for (const f of sameNames(user)) notes.push(`${f} has the same name: in this project the scout's helper is used instead of it. It was not touched.`);
    return [`hfy scout is on in ${p.root}: helpers \`reader\` and \`checker\` on model ${settings.model}. It works in sessions of Claude Code that start from now on. To undo: hfy scout off.`, ...notes].join("\n");
  });
}

/** What in Claude Code's settings would take the choice of the model away. */
function overrides(p: Project): string[] {
  const out: string[] = [];
  const config = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  const places: [string, Record<string, unknown>][] = [["the environment of this shell", { env: process.env }]];
  for (const f of [join(config, "settings.json"), join(p.root, ".claude", "settings.json"), join(p.root, ".claude", "settings.local.json")]) {
    try {
      const data = bytes(f);
      if (data !== null) places.push([f, parse(data, f)]);
    } catch {
      out.push(`${f} can not be read.`);
    }
  }
  for (const [where, s] of places) {
    const env = (s.env ?? {}) as Record<string, string | undefined>;
    if (env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE) out.push(`CLAUDE_CODE_SUBAGENT_MODEL_FORCE is set in ${where}: every helper runs on ${env.CLAUDE_CODE_SUBAGENT_MODEL || "the main model"}, not on the model set here.`);
    if (s.availableModels !== undefined) out.push(`availableModels in ${where} limits the models: a helper model outside the list is replaced without failing.`);
    if (s.disableAllHooks === true) out.push(`disableAllHooks is set in ${where}: nothing of the scout's checks runs, and a model given per call overrides the helper file.`);
    if (s.allowManagedHooksOnly === true) out.push(`allowManagedHooksOnly is set in ${where}: the scout's hooks do not run.`);
  }
  return out;
}

export function status(p: Project): string {
  const r = record(p);
  if (r === null) return `hfy scout is off in ${p.root}.`;
  const out = [`hfy scout is on in ${p.root}.`, `helper model set: ${r.settings.model}. reader limits: ${r.settings.minFiles} files, ${r.settings.minTokens} tokens.`];
  const problems: string[] = [];
  for (const c of r.changes) {
    const now = bytes(c.path);
    if (now === null) problems.push(`${c.path} is missing.`);
    else if (c.kind === "own" && sha256(now) !== c.written) problems.push(`${c.path} was changed since \`on\`.`);
    else if (c.kind === "settings" && !now.includes(TAG)) problems.push(`the hooks are no longer in ${c.path}.`);
  }
  for (const f of [NODE, HOOK, CLI]) if (!existsSync(f)) problems.push(`${f} is gone: the hooks can not run.`);
  problems.push(...overrides(p));
  out.push(...problems.map((x) => `WARNING: ${x}`));
  const db = layer(p);
  try {
    const seen = db.prepare("SELECT name, model, at FROM helper WHERE root = ? ORDER BY name").all(p.root) as { name: string; model: string; at: number }[];
    for (const s of seen) out.push(`last ${s.name} run: model ${s.model}, ${new Date(s.at).toISOString().slice(0, 16)}Z`);
    if (seen.length === 0) out.push("no helper has run here yet, so which model it really gets is not yet seen.");
  } finally {
    db.close();
  }
  out.push(
    "can promise: while the hooks run, a model given for one call of `reader` or `checker` is taken out, so the helper file's model is asked for; the model each run reports is shown here.",
    "can not promise: that the provider serves that model (availableModels, a gateway or CLAUDE_CODE_SUBAGENT_MODEL_FORCE replace it, also from managed settings, which are not read here); that the leading model hands work to the helpers at all.",
  );
  return out.join("\n");
}
