// `hfy on | off lean`, for one folder. The person's settings file is only ever changed in place, entry by entry, checked again right before it is replaced as a whole;
// what it was before is kept outside the project, so that `off` gives back the same bytes.

import { randomBytes } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { askGit } from "../git.ts";
import { sha256 } from "../hash.ts";
import type { Changes } from "../limit/switch.ts";
import { patient } from "../patient.ts";
import { find as scoutOf } from "../scout/install.ts";
import { logFolder, project, tooWide } from "../scout/state.ts";
import type { Project } from "../scout/state.ts";
import { NODE } from "../scout/texts.ts";
import { add, prune, table, take } from "./json.ts";
import { HELD, LEAN, TAG, family } from "./list.mjs";
import { DAYS, claudeFolder, seen, used, version } from "./records.ts";

const HOOK = fileURLToPath(new URL("../../bin/lean-hook.mjs", import.meta.url)).replaceAll("\\", "/");
const EVENTS = ["SessionStart", "UserPromptSubmit"];
/** The versions of Claude Code this was tried with. */
const TRIED = ["2.1.356", "2.1.358"];

/** What `on` keeps. `before`: the file as it was; `origin`: as it was before the scout too, if that was on first. In base64; null: no file. */
interface Record_ { v: 1; root: string; tools: string[]; allowed: string[]; before: string | null; origin: string | null; written: string; folder: boolean }
/** "copy": made for another folder that still uses it. "lost": the record is gone or damaged; then our own hook says what is ours. */
interface Found { readonly id: string; readonly record: Record_; readonly how: "here" | "moved" | "copy" | "lost" }

export const leanFolder = (): string => join(dirname(logFolder()), "lean");
const recordFile = (id: string): string => join(leanFolder(), `${id}.json`);
const settingsOf = (root: string): string => join(root, ".claude", "settings.local.json");
const pack = (b: Buffer | null): string | null => b?.toString("base64") ?? null;
const unpack = (s: string | null): Buffer | null => (s === null ? null : Buffer.from(s, "base64"));

/** The bytes of the settings file, or null. Nothing is read or written through a link: the project must not decide where this command writes. */
function read(root: string): Buffer | null {
  for (const path of [join(root, ".claude"), settingsOf(root)]) if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true) throw new Error(`${path} is a link; nothing is written through a link, and nothing was changed`);
  return lstatSync(settingsOf(root), { throwIfNoEntry: false }) === undefined ? null : readFileSync(settingsOf(root));
}

const BOM = "\uFEFF";
/** The text without its mark, and what is in it. Throws on anything Claude Code would not take as settings. */
function parse(data: Buffer, path: string): { text: string; all: Record<string, unknown> } {
  const whole = data.toString("utf8");
  if (!Buffer.from(whole).equals(data)) throw new Error(`${path} is not UTF-8 text; nothing was changed`);
  const text = whole.startsWith(BOM) ? whole.slice(1) : whole;
  let all: unknown;
  try {
    all = text.trim() === "" ? {} : JSON.parse(text);
  } catch (e) {
    throw new Error(`${path} is not readable JSON (${(e as Error).message.split("\n")[0]}); nothing was changed`);
  }
  const of = (v: unknown, inner: (v: unknown) => boolean): boolean => v === undefined || (table(v) && inner(v));
  const lists = (v: unknown): boolean => Object.values(v as object).every(Array.isArray);
  if (!table(all) || !of(all.hooks, lists) || !of(all.permissions, (p) => ["allow", "deny", "ask"].every((k) => (p as Record<string, unknown>)[k] === undefined || Array.isArray((p as Record<string, unknown>)[k])))) throw new Error(`${path} does not have the shape of a settings file; nothing was changed`);
  return { text, all };
}
const same = (a: Buffer, b: Buffer, path: string): boolean => JSON.stringify(parse(a, path).all) === JSON.stringify(parse(b, path).all);

const isOurs = (h: unknown): h is { command: string; args: string[] } => table(h) && Array.isArray(h.args) && h.args.includes(TAG);
const oursIn = (group: unknown): { command: string; args: string[] } | undefined => (table(group) && Array.isArray(group.hooks) ? group.hooks.find(isOurs) : undefined);
/** Our hooks in a settings file, by event. */
function hooksIn(all: Record<string, unknown>): Map<string, { command: string; args: string[] }> {
  const found = Object.entries((all.hooks ?? {}) as Record<string, unknown[]>).flatMap(([event, groups]) => groups.flatMap((g) => oursIn(g) ?? []).map((h) => [event, h] as const));
  return new Map(found);
}
/** `id-`, not `on-`: that the scout takes for a mark of its own. */
const hookOf = (id: string, tools: readonly string[]) => ({ type: "command", command: NODE, args: ["--no-warnings", HOOK, TAG, `id-${id}`, tools.join(",")], timeout: 10 });
/** What a hook of ours says: whose it is, and which tools went off with it. */
function said(h: { args: string[] } | undefined): { id: string; tools: string[] } | null {
  const [, , , own = "", tools = ""] = h?.args ?? [];
  const id = /^id-([0-9a-f]{16})$/.exec(String(own))?.[1];
  return id === undefined ? null : { id, tools: String(tools).split(",").filter((t) => LEAN.includes(t)) };
}
const saidIn = (data: Buffer | null, path: string): ReturnType<typeof said> => (data === null ? null : [...hooksIn(parse(data, path).all).values()].map(said).find((s) => s !== null) ?? null);

/** The file with our entries. */
function put(before: Buffer | null, id: string, tools: readonly string[], path: string): Buffer {
  const strange = tools.filter((t) => !LEAN.includes(t));
  if (strange.length > 0) throw new Error(`lean never switches off ${strange.join(", ")}; nothing was changed`);
  const old = before === null ? "" : before.toString("utf8");
  let text = before === null ? "{}\n" : parse(before, path).text;
  if (text.trim() === "") text = "{}\n";
  for (const tool of tools) text = add(text, ["permissions", "deny"], tool);
  for (const event of EVENTS) text = add(text, ["hooks", event], { hooks: [hookOf(id, tools)] });
  return Buffer.from((old.startsWith(BOM) ? BOM : "") + text);
}

/** The file without our entries, or null where nothing is left of a file that was not there before. What the person or the scout added stays. */
function strip(now: Buffer, record: Record_, path: string): Buffer | null {
  if (sha256(now) === record.written) return unpack(record.before);
  let { text } = parse(now, path);
  const hooks = hooksIn(parse(now, path).all);
  const tools = saidIn(now, path)?.tools ?? record.tools;
  const origin = unpack(record.origin);
  const had = origin === null ? {} : parse(origin, path).all;
  const empty = (...at: string[]): void => {
    if (at.reduce<unknown>((v, k) => (table(v) ? v[k] : undefined), had) === undefined) text = prune(text, at);
  };
  for (const tool of tools.filter((t) => LEAN.includes(t))) text = take(text, ["permissions", "deny"], (v) => v === tool) ?? text;
  for (const event of hooks.keys())
    for (let next: string | null = text; next !== null; next = take(text, ["hooks", event], (g) => oursIn(g) !== undefined)) text = next;
  empty("permissions", "deny");
  empty("permissions");
  for (const event of hooks.keys()) empty("hooks", event);
  empty("hooks");
  const left = Buffer.from((now.toString("utf8").startsWith(BOM) ? BOM : "") + text);
  // Something else wrote the file anew in between (the scout, Claude Code): if it says the same as before, it is the file from before.
  for (const form of [record.before, record.origin]) if (form !== null && same(left, unpack(form) as Buffer, path)) return unpack(form);
  return record.origin === null && Object.keys(parse(left, path).all).length === 0 ? null : left;
}

/** Replaces or deletes a file as a whole, if it still is what was read. */
function replace(path: string, was: Buffer | null, data: Buffer | null): void {
  const temporary = `${path}.${randomBytes(6).toString("hex")}.hfy-tmp`;
  const st = lstatSync(path, { throwIfNoEntry: false });
  try {
    if (data !== null) {
      const fd = openSync(temporary, "wx", st === undefined ? 0o666 : st.mode & 0o777);
      try {
        writeFileSync(fd, data);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
    }
    const now = lstatSync(path, { throwIfNoEntry: false });
    if (now?.isSymbolicLink() === true || (now === undefined ? was !== null : was === null || !readFileSync(path).equals(was))) throw new Error(`${path} was changed by something else meanwhile; nothing was written. Type the command again`);
    if (data === null) patient(() => rmSync(path));
    else patient(() => renameSync(temporary, path));
  } finally {
    rmSync(temporary, { force: true });
  }
}

const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const whole = (r: unknown): r is Record_ => table(r) && r.v === 1 && typeof r.root === "string" && texts(r.tools) && texts(r.allowed) && [r.before, r.origin].every((b) => b === null || typeof b === "string") && typeof r.written === "string" && typeof r.folder === "boolean";
function load(id: string): Record_ | null {
  try {
    const r: unknown = JSON.parse(readFileSync(recordFile(id), "utf8"));
    return whole(r) ? r : null;
  } catch {
    return null;
  }
}
const ids = (): string[] => (existsSync(leanFolder()) ? readdirSync(leanFolder()).flatMap((f) => /^([0-9a-f]{16})\.json$/.exec(f)?.[1] ?? []) : []);
function keep(id: string, record: Record_): void {
  mkdirSync(leanFolder(), { recursive: true, mode: 0o700 });
  const file = recordFile(id);
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(record), { mode: 0o600 });
  patient(() => renameSync(temporary, file));
}
function forget(id: string): void {
  rmSync(recordFile(id), { force: true });
  for (const folder of [leanFolder(), dirname(leanFolder())]) if (existsSync(folder) && readdirSync(folder).length === 0) rmdirSync(folder);
}

/** Our record for this folder: by the hook in its settings, or, if somebody took the hook out, by the folder's name and an entry that is still there. */
function find(root: string, now: Buffer | null): Found | null {
  const path = settingsOf(root);
  if (now === null) return null;
  const mine = saidIn(now, path);
  if (mine !== null) {
    const record = load(mine.id);
    // without the record nothing is known of the file before: only our entries go, and the file stays
    if (record === null) return { id: mine.id, how: "lost", record: { v: 1, root, tools: mine.tools, allowed: [], before: null, origin: pack(Buffer.from("{}")), written: "", folder: false } };
    if (record.root === root) return { id: mine.id, record, how: "here" };
    let copy = false;
    try {
      copy = saidIn(readFileSync(settingsOf(record.root)), path)?.id === mine.id;
    } catch {
      // the first folder is gone, or its settings are
    }
    return { id: mine.id, record, how: copy ? "copy" : "moved" };
  }
  const deny = (parse(now, path).all.permissions as { deny?: unknown[] } | undefined)?.deny ?? [];
  for (const id of ids()) {
    const record = load(id);
    if (record?.root === root && record.tools.some((t) => deny.includes(t))) return { id, record, how: "here" };
  }
  return null;
}

interface Choice { readonly off: string[]; readonly notes: string[] }
/** Which tools go off here, and why the others stay. `base`: the settings file without our entries. */
function choose(p: Project, base: Buffer | null, allowed: readonly string[]): Choice {
  const files = [join(claudeFolder(), "settings.json"), join(p.root, ".claude", "settings.json")].flatMap((f) => (existsSync(f) ? [parse(readFileSync(f), f).all] : []));
  if (base !== null) files.push(parse(base, settingsOf(p.root)).all);
  const search = [process.env, ...files.map((s) => (table(s.env) ? s.env : {}))].findLast((e) => e.ENABLE_TOOL_SEARCH !== undefined)?.ENABLE_TOOL_SEARCH;
  const all = /^(?:0|false|no|off)$/i.test(String(search ?? ""));
  const named = new Set(files.flatMap((s) => (["allow", "deny", "ask"] as const).flatMap((k) => ((s.permissions as Record<string, unknown[]> | undefined)?.[k] ?? []).map((rule) => /^\w+/.exec(String(rule))?.[0]))));
  const calls = used(all ? LEAN : LEAN.filter((t) => !HELD.includes(t)));
  const books = (): boolean => {
    const r = p.exclude === null ? null : askGit(p.root, ["ls-files", "-co", "--exclude-standard", "--", "*.ipynb"]);
    return r === null || r.status !== 0 || r.out.trim() !== "";
  };
  const why = (t: string): string | null =>
    !all && HELD.includes(t) ? "held" : allowed.includes(t) ? "you allowed it" : named.has(t) ? "your own settings name it" : calls.has(t) ? `used in the last ${DAYS} days` : t === "NotebookEdit" && books() ? "there are notebooks here, or git can not say" : null;
  const reasons = LEAN.map((t) => [t, why(t)] as const);
  const off = reasons.flatMap(([t, w]) => (w === null ? [t] : []));
  const list = (held: boolean): string => reasons.filter(([, w]) => w !== null && (w === "held") === held).map(([t, w]) => (held ? t : `${t} (${w})`)).join(", ");
  const notes = [off.length === 0 ? "No tool would go off here." : `These tools go off for Claude in ${p.root}: ${off.join(", ")}.`];
  if (list(false) !== "") notes.push(`These stay on: ${list(false)}.`);
  if (list(true) !== "") notes.push(`These stay on too, because Claude Code itself holds their descriptions back until they are needed: ${list(true)}.`);
  return { off, notes };
}

/** What git and Claude Code make of the file, said before the question. */
function warnings(p: Project, folder: string): string[] {
  const out: string[] = [];
  const v = version();
  if (v !== null && !TRIED.includes(v)) out.push(`WARNING: this was tried with Claude Code ${TRIED.join(" and ")}, and you have ${v}. Look at \`hfy lean status\` after a few sessions.`);
  if (realpathSync.native(folder) !== p.root) out.push(`It counts for the whole project ${p.root}. On Windows Claude Code has to be started in that folder and not in one below it.`);
  if (p.exclude !== null && askGit(p.root, ["check-ignore", "-q", "--", ".claude/settings.local.json"]).status !== 0) out.push(`WARNING: git does not leave out ${settingsOf(p.root)}, and it will hold a path of this computer (often with your user name): do not commit it.`);
  return out;
}

/** What was read when the person was shown the plan: if the file is another one after the yes, nothing is written. `id`: of the record that the plan named. */
const shown = new Map<string, { file: string; id: string }>();
const newId = (): string => randomBytes(8).toString("hex");
const mark = (b: Buffer | null): string => (b === null ? "" : sha256(b));
function unchanged(root: string, now: Buffer | null): string {
  const was = shown.get(root);
  shown.delete(root);
  if (was !== undefined && was.file !== mark(now)) throw new Error(`${settingsOf(root)} was changed by something else meanwhile; nothing was written. Type the command again`);
  return was?.id ?? newId();
}

const intact = (now: Buffer, f: Found, root: string): boolean => {
  const { all } = parse(now, settingsOf(root));
  const hooks = hooksIn(all);
  const deny = (all.permissions as { deny?: unknown[] } | undefined)?.deny ?? [];
  const want = JSON.stringify(hookOf(f.id, f.record.tools));
  return f.how === "here" && existsSync(NODE) && existsSync(HOOK) && EVENTS.every((e) => JSON.stringify(hooks.get(e)) === want) && f.record.tools.every((t) => deny.includes(t));
};

/** What `on` would write, or null where all is as it should be already. */
function wanted(p: Project, now: Buffer | null, had: Found | null): { base: Buffer | null; choice: Choice; nothing: boolean } {
  const base = now === null || had === null ? now : strip(now, had.record, settingsOf(p.root));
  const choice = choose(p, base, had?.record.allowed ?? []);
  const nothing = choice.off.length === 0 ? had === null : had !== null && now !== null && intact(now, had, p.root) && JSON.stringify(choice.off) === JSON.stringify(had.record.tools);
  return { base, choice, nothing };
}

const missing = (path: string): string[] => (existsSync(path) || dirname(path) === path ? [] : [...missing(dirname(path)), path]);
const NONE: Changes = { make: [], change: [], remove: [], stays: [] };

export function isOn(folder: string): boolean {
  try {
    const { root } = project(folder);
    const now = read(root);
    const f = find(root, now);
    return f !== null && now !== null && intact(now, f, root);
  } catch {
    return false; // a link, or settings that can not be read: Claude Code does not run us either
  }
}

export function planOn(folder: string): Changes & { notes: string[] } {
  const p = project(folder);
  if (tooWide(p.root)) throw new Error(`${p.root} is your home folder or a whole disk, not a project. Go into the folder of one project first; nothing was changed`);
  const now = read(p.root);
  const had = find(p.root, now);
  const { choice, nothing } = wanted(p, now, had);
  const id = newId();
  shown.set(p.root, { file: mark(now), id });
  const notes = [...choice.notes, ...warnings(p, folder)];
  if (nothing) return { ...NONE, notes };
  if (choice.off.length === 0) return { ...planOff(folder), notes };
  const file = settingsOf(p.root);
  const kept = had === null || had.how === "copy" || had.how === "lost" ? recordFile(id) : recordFile(had.id);
  return { make: [...missing(file), ...missing(kept)], change: [...(now === null ? [] : [file]), ...(existsSync(kept) ? [kept] : [])], remove: [], stays: [], notes };
}

/** Writes our entries for these tools into `base`, in place of what is there now. */
function write(p: Project, now: Buffer | null, base: Buffer | null, had: Found | null, tools: string[], allowed: string[], fresh = newId()): void {
  const file = settingsOf(p.root);
  const old = had === null || had.how === "copy" || had.how === "lost" ? null : had;
  const id = old?.id ?? fresh;
  const scout = scoutOf(p);
  const first = scout?.record.changes.find((c) => c.kind === "settings");
  const record: Record_ = {
    v: 1, root: p.root, tools, allowed, before: pack(base),
    origin: old !== null ? old.record.origin : scout !== null && scout.how !== "lost" && first !== undefined ? first.before : pack(base),
    written: "",
    folder: old?.record.folder ?? (!existsSync(dirname(file)) || (scout?.record.folders.includes(dirname(file)) ?? false)),
  };
  const data = put(base, id, tools, file);
  record.written = sha256(data);
  // first, so that a kill from here on leaves a way back; until the settings are written, the old record is the true one
  if (old === null) keep(id, record);
  const made = !existsSync(dirname(file));
  try {
    mkdirSync(dirname(file), { recursive: true });
    replace(file, now, data);
  } catch (e) {
    if (old === null) forget(id);
    if (made && existsSync(dirname(file)) && readdirSync(dirname(file)).length === 0) rmdirSync(dirname(file));
    throw e;
  }
  if (old !== null) keep(id, record);
}

const OPEN = "Sessions of Claude Code that are open already keep the tools they began with; start them anew.";

export function on(folder: string): string {
  const p = project(folder);
  const now = read(p.root);
  const id = unchanged(p.root, now);
  const had = find(p.root, now);
  const { base, choice, nothing } = wanted(p, now, had);
  if (nothing) return "Nothing was changed.";
  if (choice.off.length === 0) return off(folder);
  write(p, now, base, had, choice.off, had?.record.allowed ?? [], id);
  return `Lean is on in ${p.root}: ${choice.off.length} tools are off. ${OPEN} To have one back: hfy lean allow <tool>. To undo: hfy off lean.`;
}

/** The scout was switched on after lean: what it would put back holds our entries, so they are taken out there too. */
function tellScout(p: Project, id: string, record: Record_, now: Buffer, left: Buffer | null): void {
  const s = scoutOf(p);
  const file = settingsOf(p.root);
  const c = s?.record.changes.find((x) => x.kind === "settings");
  const before = unpack(c?.before ?? null);
  if (s === null || c === undefined || before === null || (s.how !== "here" && s.how !== "moved") || saidIn(before, file)?.id !== id) return;
  const clean = strip(before, record, file);
  if (left !== null && sha256(now) === c.written) c.written = sha256(left);
  c.before = pack(clean);
  const claude = dirname(c.path);
  if (record.folder && !s.record.folders.includes(claude)) s.record.folders.unshift(claude);
  const was = readFileSync(s.file);
  replace(s.file, was, Buffer.from(JSON.stringify(s.record)));
}

/** What `off` finds in one folder. */
function here(root: string): { now: Buffer; found: Found; left: Buffer | null } | null {
  if (!existsSync(root)) return null;
  const now = read(root);
  const found = find(root, now);
  return now === null || found === null ? null : { now, found, left: strip(now, found.record, settingsOf(root)) };
}
/** Records that lead to nothing any more: the folder is gone, or our entries are. */
const idle = (root: string | null): string[] => ids().filter((id) => {
  const r = load(id);
  if (r === null) return root === null;
  return (root === null || r.root === root) && here(r.root)?.found.id !== id;
});
const roots = (folder: string | null): string[] => (folder === null ? [...new Set(ids().flatMap((id) => load(id)?.root ?? []))].filter((r) => existsSync(r)) : [project(folder).root]);

export function planOff(folder: string | null): Changes {
  const change: string[] = [];
  const remove: string[] = [];
  const gone = new Set(idle(folder === null ? null : project(folder).root).map(recordFile));
  for (const root of roots(folder)) {
    const h = here(root);
    shown.set(root, { file: mark(existsSync(root) ? read(root) : null), id: newId() });
    if (h === null) continue;
    const file = settingsOf(root);
    (h.left === null ? remove : change).push(file);
    if (h.left === null && h.found.record.folder && readdirSync(dirname(file)).length === 1) remove.push(dirname(file));
    if (h.found.how === "here" || h.found.how === "moved") gone.add(recordFile(h.found.id));
  }
  const kept = [...gone];
  for (const f of [leanFolder(), dirname(leanFolder())]) if (existsSync(f) && kept.length > 0 && readdirSync(f).every((n) => kept.includes(join(f, n)))) kept.push(f);
  return { make: [], change, remove: [...remove, ...kept], stays: [] };
}

export function off(folder: string | null): string {
  const out: string[] = [];
  for (const root of roots(folder)) {
    const h = here(root);
    if (h === null) continue;
    unchanged(root, h.now);
    const { now, found, left } = h;
    const p = project(root);
    tellScout(p, found.id, found.record, now, left);
    replace(settingsOf(root), now, left);
    const claude = dirname(settingsOf(root));
    if (left === null && found.record.folder && readdirSync(claude).length === 0) rmdirSync(claude);
    if (found.how === "here" || found.how === "moved") forget(found.id);
    out.push(`Lean is off in ${root}.${found.how === "lost" ? " Its record was lost, so only its own entries were taken out." : ""}`);
  }
  for (const id of idle(folder === null ? null : project(folder).root)) forget(id);
  return out.length === 0 ? "Lean was not on; nothing in your settings was changed." : `${out.join("\n")}\n${OPEN}`;
}

/** Gives one tool back. */
export function allow(folder: string, name: string): string {
  const p = project(folder);
  const now = read(p.root);
  const had = find(p.root, now);
  const tool = LEAN.find((t) => t.toLowerCase() === name.toLowerCase());
  if (had === null || now === null) throw new Error(`lean is not on in ${p.root}; nothing was changed`);
  if (tool === undefined || !had.record.tools.includes(tool)) throw new Error(`lean has not switched off ${JSON.stringify(name.slice(0, 60))} here; off are: ${had.record.tools.join(", ")}. Nothing was changed`);
  const back = family(tool).filter((t) => had.record.tools.includes(t));
  const tools = had.record.tools.filter((t) => !back.includes(t));
  if (tools.length === 0) return `${tool} was the last tool that was off.\n${off(folder)}`;
  write(p, now, strip(now, had.record, settingsOf(p.root)), had, tools, [...new Set([...had.record.allowed, ...back])]);
  return `${back.join(", ")} ${back.length === 1 ? "is" : "are"} back in ${p.root}. ${OPEN}`;
}

const middle = (all: readonly number[]): number => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] as number;
export function status(folder: string): string {
  const p = project(folder);
  const now = read(p.root);
  const f = find(p.root, now);
  const out: string[] = [];
  if (f === null || now === null) out.push(`Lean is off in ${p.root}.`);
  else {
    out.push(`Lean is on in ${p.root}. Off: ${f.record.tools.join(", ")}.`);
    if (f.record.allowed.length > 0) out.push(`You allowed: ${f.record.allowed.join(", ")}.`);
    if (!intact(now, f, p.root)) out.push("WARNING: its entries are not as `on` wrote them, or Node or Harnessify moved. Type `hfy on lean` to repair it.");
    if (f.how === "lost") out.push("WARNING: the record of your settings before `on` is lost: `off` takes out only what is lean's.");
  }
  const { missed, starts } = seen(p.root);
  out.push(`In your session records of the last ${DAYS} days, all projects, read on this computer only:`);
  if (missed.size === 0) out.push("  Claude never said that it missed a tool.");
  for (const [tool, n] of [...missed].sort((a, b) => b[1] - a[1])) {
    const again = n >= 2 && f?.record.tools.includes(tool) === true ? ` To have it back here: hfy lean allow ${tool}` : "";
    out.push(`  ${tool} was missed ${n === 1 ? "once" : `${n} times`}.${again}`);
  }
  const { lean, plain } = starts;
  const size = (all: readonly number[], word: string): string => `${middle(all).toLocaleString("en-US")} tokens ${word} lean (${all.length} session${all.length === 1 ? "" : "s"})`;
  if (lean.length > 0 && plain.length > 0) out.push(`  First request in this folder, the middle one: ${size(plain, "without")}, ${size(lean, "with")}. Other changes in between count too.`);
  else out.push(`  First request in this folder: ${lean.length > 0 ? size(lean, "with") : plain.length > 0 ? size(plain, "without") : "no session yet"}; to compare, sessions with and without lean are needed.`);
  return out.join("\n");
}
