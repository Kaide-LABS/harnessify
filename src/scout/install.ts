// `hfy scout on | off | status`, for one work folder of Claude Code. `on` adds two helper files, four hooks in the person's own settings file of the project and a
// block in git's private ignore list. What was there before is kept in a record outside the project, so that `off` puts it back byte for byte. A file of the
// person is never overwritten and never deleted.

import { randomBytes } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { askGit, within } from "../git.ts";
import { sha256 } from "../hash.ts";
import { patient } from "../limit/state.ts";
import { layer, project, stateHome } from "./state.ts";
import type { Project } from "./state.ts";
import { CLI, HOOK, NODE, checker, reader } from "./texts.ts";

/** `find`: where the scout of `hfy find` may send code, in the words the person was shown; "" for nowhere. */
export interface Settings { model: string; minFiles: number; minTokens: number; find: string }
export const DEFAULTS: Settings = { model: "haiku", minFiles: 3, minTokens: 6000, find: "" };
/** Which of our helpers a name means. Claude Code starts `reader` for "Reader", " READER", "read_er" and the like too, so only letters and digits count, in any case. */
export function helperOf(name: unknown): "reader" | "checker" | null {
  const plain = typeof name === "string" ? name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") : "";
  return plain === "reader" || plain === "checker" ? plain : null;
}
const TAG = "hfy-scout";

interface Change { path: string; kind: "own" | "settings" | "exclude"; before: string | null; written: string }
interface Record_ { v: 1; settings: Settings; changes: Change[]; folders: string[] }

export interface Found {
  readonly record: Record_;
  readonly id: string;
  readonly file: string;
  /** "moved": the folder it was made for is not this one, and does not use it. "copy": it does, so the record stays. "lost": the record is gone or damaged. */
  readonly how: "here" | "moved" | "copy" | "lost";
}

const settingsOf = (root: string): string => join(root, ".claude", "settings.local.json");
const helpersOf = (root: string, model: string, id: string): [string, Buffer][] => [
  [join(root, ".claude", "agents", "reader.md"), Buffer.from(reader(model, id))],
  [join(root, ".claude", "agents", "checker.md"), Buffer.from(checker(model, id))],
];
/** The folder a record was made for: the first thing `on` writes is <folder>/.claude/agents/reader.md. */
const madeFor = (r: Record_): string => dirname(dirname(dirname((r.changes[0] as Change).path)));
const textOf = (path: string): string => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return ""; // not there, or nothing to read
  }
};
const idsIn = (text: string): string[] => [...new Set([...text.matchAll(/(?:\bon-|^# hfy-scout )([0-9a-f]{16})\b/gm)].map((m) => m[1] as string))];
const idsOf = (root: string): string[] => idsIn([settingsOf(root), ...helpersOf(root, "", "").map(([f]) => f)].map(textOf).join("\n"));

/** Whether a record has all that is read from it; one that is cut or was edited may be good JSON all the same. */
function whole(r: unknown): r is Record_ {
  if (!table(r) || !table(r.settings) || !Array.isArray(r.changes) || !Array.isArray(r.folders)) return false;
  const s = r.settings;
  return typeof s.model === "string" && Number.isInteger(s.minFiles) && Number.isInteger(s.minTokens) && (s.find === undefined || typeof s.find === "string") && r.folders.every((f) => typeof f === "string")
    && r.changes.length > 0 && r.changes.every((c) => table(c) && typeof c.path === "string" && ["own", "settings", "exclude"].includes(c.kind as string) && (c.before === null || typeof c.before === "string") && typeof c.written === "string");
}

/** A record by its id, from the person's own state folder and nowhere else. Null if it is gone or damaged. */
function load(p: Project, id: string): Found | null {
  const states = existsSync(stateHome()) ? readdirSync(stateHome()) : [];
  const file = states.map((repository) => join(stateHome(), repository, `on-${id}.json`)).find((f) => existsSync(f));
  if (file === undefined) return null;
  let record: unknown;
  try {
    record = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    if (e instanceof SyntaxError) return null;
    throw new Error(`the record ${file} can not be read (${(e as { code?: string }).code ?? "error"}). Make it readable for you, or delete it and run \`hfy scout on\` again`);
  }
  if (!whole(record)) return null;
  const first = madeFor(record);
  const how = existsSync(first) && realpathSync.native(first) === p.root ? "here" : idsOf(first).includes(id) ? "copy" : "moved";
  return { record, id, file, how };
}

/** Without its record, what is ours is known by its content. The settings file then comes back without our hooks, not byte for byte. */
function rebuilt(p: Project, id: string): Found | null {
  const settings = settingsOf(p.root);
  const model = helpersOf(p.root, "", id).map(([f]) => /^model: (.+)$/m.exec(textOf(f))?.[1]).find((m) => m !== undefined) ?? DEFAULTS.model;
  const own = helpersOf(p.root, model, id);
  if (!idsIn(textOf(settings)).includes(id) && !own.some(([f, data]) => bytes(f)?.equals(data) === true)) return null; // only a file that the person made theirs
  const changes: Change[] = own.map(([path, data]) => ({ path, kind: "own", before: null, written: sha256(data) }));
  changes.push({ path: settings, kind: "settings", before: null, written: "" });
  if (p.exclude !== null) changes.push({ path: p.exclude, kind: "exclude", before: null, written: "" });
  return { record: { v: 1, settings: { ...DEFAULTS, model }, changes, folders: [join(p.root, ".claude"), join(p.root, ".claude", "agents")] }, id, file: join(p.dir, `on-${id}.json`), how: "lost" };
}

/**
 * Whether the scout is on here, and the way back. It is told only by what `on` left in this folder, never by the folder's place: a folder can be moved, copied, or
 * stand where another one stood. Git's ignore list counts only where it lies inside the folder; work folders of one repository share it.
 */
export function find(p: Project): Found | null {
  const ids = idsOf(p.root);
  for (const id of ids) {
    const found = load(p, id) ?? rebuilt(p, id);
    if (found !== null) return found;
  }
  if (p.exclude === null || !within(p.root, p.exclude)) return null;
  for (const id of idsIn(textOf(p.exclude))) {
    const found = load(p, id);
    if (found !== null && found.record.changes.some((c) => c.kind === "exclude" && within(madeFor(found.record), c.path))) return found;
  }
  return null;
}

/** Every folder where the scout is on, by the records; a folder that is gone or moved away is not among them. */
export function everywhere(): string[] {
  const all = existsSync(stateHome()) ? readdirSync(stateHome(), { recursive: true, encoding: "utf8" }).filter((f) => /^[0-9a-f]{16}[\\/]on-[0-9a-f]{16}\.json$/.test(f)) : [];
  const folders = all.flatMap((f) => {
    try {
      const r: unknown = JSON.parse(textOf(join(stateHome(), f)));
      return whole(r) && existsSync(madeFor(r)) ? [project(madeFor(r))] : [];
    } catch {
      return []; // a damaged record names no folder
    }
  });
  return [...new Set(folders.filter((p) => find(p) !== null).map((p) => p.root))];
}

/** Where a change of the record lies now, or null for one that is not this folder's to undo. */
function here(p: Project, f: Found, c: Change): string | null {
  if (f.how === "here" || f.how === "lost") return c.path;
  const from = madeFor(f.record);
  if (within(from, c.path)) return join(p.root, relative(from, c.path));
  // git's ignore list outside the folder (a linked work folder): after a copy the first folder still needs its block
  return f.how === "copy" ? null : existsSync(dirname(c.path)) ? c.path : p.exclude;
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
    patient(() => renameSync(temporary, path));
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
        return helperOf(/^name:(.*?)(?:\s#.*)?$/m.exec(head)?.[1]) !== null;
      } catch {
        return false;
      }
    });
}

const hookOf = (id: string): object => ({ type: "command", command: NODE, args: ["--no-warnings", HOOK, TAG, `on-${id}`], timeout: 30 });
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

function withHooks(id: string, before: Buffer | null, path: string): Buffer {
  const all = before === null ? {} : parse(before, path);
  const hooks = { ...((all.hooks ?? {}) as Record<string, unknown[]>) };
  for (const [event, more] of Object.entries(HOOKS)) hooks[event] = [...(hooks[event] ?? []), { ...more, hooks: [hookOf(id)] }];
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

const fence = (id: string): [string, string] => [`# ${TAG} ${id} begin`, `# ${TAG} ${id} end`];
function withBlock(id: string, before: Buffer | null, names: readonly string[]): Buffer {
  const old = before ?? Buffer.alloc(0);
  const eol = old.includes("\r\n") ? "\r\n" : "\n";
  const [begin, end] = fence(id);
  const gap = old.length === 0 || old.at(-1) === 10 ? "" : eol;
  return Buffer.concat([old, Buffer.from(`${gap}${[begin, ...names, end].join(eol)}${eol}`)]);
}
function withoutBlock(id: string, now: Buffer, before: Buffer | null): Buffer | null {
  const [begin, end] = fence(id);
  const text = now.toString("latin1"); // byte for byte
  const lines = text.split(/(?<=\n)/);
  const from = lines.findIndex((l) => l.trimEnd() === begin);
  const to = lines.findIndex((l, i) => i > from && l.trimEnd() === end);
  if (from < 0 || to < 0) return now;
  lines.splice(from, to - from + 1);
  const left = lines.join("");
  return before === null && left === "" ? null : Buffer.from(left, "latin1");
}

/** Puts back what the record says was there. Says what it had to leave. The helper files go last: stopped halfway, they still name the record. */
function restore(p: Project, f: Found): string[] {
  const left: string[] = [];
  for (const change of [...f.record.changes].reverse()) {
    const path = here(p, f, change);
    if (path === null) continue;
    const c = { ...change, path };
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
        back = c.kind === "settings" ? withoutHooks(now, before, c.path) : withoutBlock(f.id, now, before);
      } catch (e) {
        left.push(`${c.path} was left as it is: ${(e as Error).message}. Remove the hooks that name "${TAG}" yourself.`);
        continue;
      }
    }
    if (back === null) rmSync(c.path, { force: true });
    else if (!back.equals(now)) replace(c.path, back);
  }
  const made = f.record.folders.flatMap((folder) => (f.how === "here" || f.how === "lost" ? [folder] : within(madeFor(f.record), folder) ? [join(p.root, relative(madeFor(f.record), folder))] : []));
  for (const folder of made.reverse()) if (lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() === true && readdirSync(folder).length === 0) rmdirSync(folder);
  if (f.how !== "copy") rmSync(f.file, { force: true });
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
    const f = find(p);
    if (f === null) return `hfy scout is not on in ${p.root}; nothing was changed.`;
    const left = restore(p, f);
    return [`hfy scout is off in ${p.root}. Sessions that are still open keep the helpers until you start them anew.`, ...(left.length > 0 ? left : [f.how === "lost" ? "Its record was lost: what is the scout's is out, and your settings file may have another layout than before `on`." : "What was there before `on` is back."])].join("\n");
  });
}

/** Throws if `on` would have to write through a link, or over or beside a helper of the person's. */
function inTheWay(p: Project, model: string): void {
  const agents = join(p.root, ".claude", "agents");
  const own = helpersOf(p.root, model, "");
  for (const path of [agents, settingsOf(p.root), ...own.map(([f]) => f)]) {
    const link = linkIn(p.root, path);
    if (link !== null) throw new Error(`${link} is a link; nothing is written through a link, and nothing was changed`);
  }
  const theirs = [...new Set([...own.map(([f]) => f).filter((f) => lstatSync(f, { throwIfNoEntry: false }) !== undefined), ...sameNames(agents)])];
  if (theirs.length > 0) throw new Error(`you have a helper of the same name or a file in the way: ${theirs.join(", ")}. Yours is left as it is and nothing was changed.`);
}

/** What `on` finds in its way is said here, before anything is changed: an earlier record, and the settings it would write. */
function ready(p: Project, wanted: Partial<Settings>): { had: Found | null; settings: Settings } {
  const had = find(p);
  const settings: Settings = { ...DEFAULTS, ...had?.record.settings, ...wanted };
  checkSettings(settings);
  if (had !== null) return { had, settings };
  inTheWay(p, settings.model);
  const local = settingsOf(p.root);
  if (existsSync(local)) parse(readFileSync(local), local);
  return { had, settings };
}

/** Is all that `on` wrote still there, as these settings would write it? */
function unchanged(p: Project, had: Found, settings: Settings): boolean {
  const same = had.how === "here" && had.record.changes.every((c) => bytes(c.path) !== null && sha256(bytes(c.path) as Buffer) === c.written) && helpersOf(p.root, settings.model, had.id).every(([f, data]) => bytes(f)?.equals(data) === true);
  return same && JSON.stringify(settings) === JSON.stringify(had.record.settings);
}

/** The files and folders that `on` would make or change, for the person to see first. Writes nothing into the project. Both lists are empty where it is on as asked. */
export function planOn(p: Project, wanted: Partial<Settings> = {}): { make: string[]; change: string[] } {
  // under the lock: another `on` that is half done must not look like helpers of the person's
  return alone(p, () => {
    const { had, settings } = ready(p, wanted);
    if (had !== null && unchanged(p, had, settings)) return { make: [], change: [] };
    const paths = [...helpersOf(p.root, "", "").map(([f]) => f), settingsOf(p.root), ...(p.exclude === null ? [] : [p.exclude])];
    return { make: [...new Set(paths.filter((f) => !existsSync(f)).flatMap((f) => [...folders(f), f]))], change: paths.filter((f) => existsSync(f)) };
  });
}

export function on(p: Project, wanted: Partial<Settings> = {}): string {
  return alone(p, () => {
    const { had, settings } = ready(p, wanted);
    // Claude Code looks for helpers in the main folder too, and for hooks only in the folder it runs in
    const linked = p.exclude === null || mainFolder(p) !== null ? [] : ["In a linked work folder of this repository (`git worktree add`, `claude --worktree`) Claude Code offers these helpers without the scout's hooks, so nothing holds or checks them there until you run `hfy scout on` in that folder too."];
    const local = settingsOf(p.root);
    if (had !== null) {
      if (unchanged(p, had, settings)) return [`hfy scout is already on in ${p.root}.`, ...linked].join("\n");
      const left = restore(p, had);
      if (left.length > 0) throw new Error(`${left.join("\n")}\nhfy scout is now off; switch it on again when that is settled.`);
    }
    inTheWay(p, settings.model); // looked at again, now that no other `on` or `off` can run
    const id = randomBytes(8).toString("hex");
    const own = helpersOf(p.root, settings.model, id);
    const plan: [Change, Buffer][] = [];
    const add = (path: string, kind: Change["kind"], after: (before: Buffer | null) => Buffer): void => {
      const before = bytes(path);
      const data = after(before);
      plan.push([{ path, kind, before: before?.toString("base64") ?? null, written: sha256(data) }, data]);
    };
    for (const [path, data] of own) add(path, "own", () => data);
    add(local, "settings", (before) => withHooks(id, before, local));
    const notes: string[] = [];
    if (p.exclude !== null) {
      const link = linkIn(dirname(dirname(p.exclude)), p.exclude);
      const names = ["/.claude/agents/reader.md", "/.claude/agents/checker.md", ...(existsSync(local) ? [] : ["/.claude/settings.local.json"])];
      if (link === null) add(p.exclude, "exclude", (before) => withBlock(id, before, names));
      else notes.push(`${link} is a link, so git was not told to leave the new files out. Do not commit them.`);
    }
    const made = [...new Set(plan.flatMap(([c]) => folders(c.path)))];
    const r: Record_ = { v: 1, settings, changes: plan.map(([c]) => c), folders: made };
    const file = join(p.dir, `on-${id}.json`);
    writeFileSync(file, JSON.stringify(r), { mode: 0o600 }); // first: a kill from here on leaves a way back
    try {
      for (const f of made) mkdirSync(f, { recursive: true });
      for (const [c, data] of plan) replace(c.path, data);
    } catch (e) {
      restore(p, { record: r, id, file, how: "here" });
      throw e;
    }
    if (p.exclude !== null && askGit(p.root, ["status", "--porcelain", "--", ".claude/settings.local.json"]).out.trim() !== "")
      notes.push(`${local} is not left out by git and now holds paths of this computer (they often hold your user name): do not commit it while the scout is on. \`off\` puts it back.`);
    const user = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "agents");
    for (const f of sameNames(user)) notes.push(`${f} has the same name: in this project the scout's helper is used instead of it. It was not touched.`);
    return [`hfy scout is on in ${p.root}: helpers \`reader\` and \`checker\` on model ${settings.model}. It works in sessions of Claude Code that start from now on. To undo: hfy scout off.`, ...linked, ...notes].join("\n");
  });
}

/** The main folder of the repository if this is a linked work folder of it (`git worktree add`, `claude --worktree`), else null. */
function mainFolder(p: Project): string | null {
  const r = p.exclude === null ? null : askGit(p.root, ["rev-parse", "--git-common-dir"]);
  if (r === null || r.status !== 0) return null;
  const common = resolve(p.root, r.out.replace(/\r?\n$/, ""));
  if (basename(common) !== ".git" || !existsSync(common)) return null; // a bare repository has no main folder
  const main = dirname(realpathSync.native(common));
  return main === p.root ? null : main;
}

/** What in Claude Code's settings would take the choice of the model away. */
function overrides(p: Project, model: string): string[] {
  // an alias such as `haiku` means whatever these settings say it means
  const alias = /^[a-z]+$/.test(model) ? `ANTHROPIC_DEFAULT_${model.toUpperCase()}_MODEL` : "";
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
    if (alias !== "" && env[alias]) out.push(`${alias} is set in ${where}: there the helpers' model \`${model}\` means ${env[alias]}.`);
    if (s.availableModels !== undefined) out.push(`availableModels in ${where} limits the models: a helper model outside the list is replaced without failing.`);
    if (s.disableAllHooks === true) out.push(`disableAllHooks is set in ${where}: nothing of the scout's checks runs, and a model given per call overrides the helper file.`);
    if (s.allowManagedHooksOnly === true) out.push(`allowManagedHooksOnly is set in ${where}: the scout's hooks do not run.`);
  }
  return out;
}

/** The hooks that are not in the settings file as `on` wrote them. */
function lostHooks(path: string): string[] {
  let hooks: Record<string, unknown[]>;
  try {
    hooks = (parse(readFileSync(path), path).hooks ?? {}) as Record<string, unknown[]>;
  } catch {
    return [`the hooks can not be read from ${path}.`];
  }
  return Object.entries(HOOKS)
    .filter(([event, want]) => !(hooks[event] ?? []).some((g) => table(g) && g.matcher === want.matcher && Array.isArray(g.hooks) && g.hooks.some((h) => isOurs(h) && (h as { command?: unknown }).command === NODE && (h as { args: unknown[] }).args[1] === HOOK)))
    .map(([event]) => `the ${event} hook of the scout is missing or was changed in ${path}.`);
}

export function status(p: Project): string {
  const f = find(p);
  if (f === null) {
    const main = mainFolder(p);
    const unheld = main !== null && find(project(main)) !== null ? [`WARNING: it is on in the main folder ${main}, and Claude Code offers its helpers here too, without the scout's hooks: nothing holds their model or their shell, and no answer is checked. Run \`hfy scout on\` here, in ${p.root}.`] : [];
    return [`hfy scout is off in ${p.root}.`, ...unheld].join("\n");
  }
  const r = f.record;
  const out = [`hfy scout is on in ${p.root}.`, `helper model set: ${r.settings.model}. reader limits: ${r.settings.minFiles} files, ${r.settings.minTokens} tokens.`];
  const problems: string[] = [];
  if (f.how === "lost") problems.push("the record of what was here before `on` is lost: `off` takes out what is the scout's, but your settings file may come back in another layout.");
  else if (f.how !== "here") problems.push(`this folder was moved or renamed since \`on\`${f.how === "copy" ? ", or is a copy of one where it is on" : ""}: run \`hfy scout on\` again, or \`off\`.`);
  for (const change of r.changes) {
    const path = here(p, f, change);
    if (path === null) continue;
    const c = { ...change, path };
    const now = bytes(c.path);
    if (now === null) problems.push(`${c.path} is missing.`);
    else if (c.kind === "own" && sha256(now) !== c.written) problems.push(`${c.path} was changed since \`on\`.`);
  }
  const lost = lostHooks(settingsOf(p.root));
  problems.push(...lost);
  for (const f of [NODE, HOOK, CLI]) if (!existsSync(f)) problems.push(`${f} is gone: the hooks can not run.`);
  const set = overrides(p, r.settings.model);
  const unheld = lost.length > 0 || set.some((x) => /disableAllHooks|allowManagedHooksOnly/.test(x));
  problems.push(...set);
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
    unheld
      ? "can promise: nothing, while a hook is missing or switched off: a model given per call replaces the helper's, and nothing holds its shell. Run `hfy scout off`, then `on`."
      : "can promise: while the hooks run, a model given for one call of `reader` or `checker` with the Agent tool is taken out, so the helper file's model is asked for; the model each run reports is shown here.",
    "can not promise: anything about a helper that is started another way (a script of the Workflow tool, a skill with `context: fork`) or in a linked work folder where the scout is not on; that the provider serves that model (availableModels, a gateway or CLAUDE_CODE_SUBAGENT_MODEL_FORCE replace it, also from managed settings, which are not read here); that the leading model hands work to the helpers at all.",
  );
  return out.join("\n");
}
