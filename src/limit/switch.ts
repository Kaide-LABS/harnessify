// Switches the limit on and off for a folder (SPEC.md 9.5). Claude Code loads every plugin folder below its own `skills` folder, so no settings file of Claude Code
// is opened, let alone changed. Which folders are on stands in the settings of this feature. The plugin lies outside every project and names its programs by their full path.

import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { MARK, NAMES, intact, plain, sign } from "./copy.ts";
import { alone, folderOf, patient, readSettings, settingsFile, unsettled } from "./state.ts";
import type { Settings } from "./state.ts";
import { at, closeAll, permit } from "./task.ts";
import { enclosing } from "./tree.ts";

const NAME = "hfy-limit";
/** `CLAUDE_CONFIG_DIR` if set, else `~/.claude`, joined with `skills`. */
export function skills(): string {
  return join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "skills");
}
const plugin = (): string => join(skills(), NAME);

/** Without its manifest Claude Code does not take a folder for a plugin. So that is written last and removed first, and a kill in between leaves nothing that runs. */
const MANIFEST = join(".claude-plugin", "plugin.json");
function files(): [string, string][] {
  // The hook itself stops waiting after 3 or 5 seconds. These limits are for the case that it hangs.
  const run = { type: "command", command: process.execPath, args: ["--no-warnings", join(plugin(), "lib", "hook.mjs")], timeout: 10, onFailure: "continue" };
  const quick = { ...run, timeout: 6 };
  const hooks = {
    UserPromptSubmit: [{ hooks: [run] }],
    SessionStart: [{ hooks: [run] }],
    PreToolUse: [{ matcher: "Write|Edit", hooks: [quick] }, { matcher: "Bash", hooks: [{ ...quick, if: `Bash(${NAME} *)` }] }],
    Stop: [{ hooks: [run] }],
    SessionEnd: [{ hooks: [run] }],
  };
  // Claude Code puts this folder on the path of the Bash tool.
  const program = [process.execPath, "--no-warnings", join(plugin(), "lib", "cli.mjs")].map((p) => `'${p.replaceAll("\\", "/").replaceAll("'", "'\\''")}'`).join(" ");
  const all: [string, string][] = [
    ...plain().map(([name, text]): [string, string] => [join("lib", name), text]),
    [join("bin", NAME), `#!/bin/sh\n# ${MARK}\nexec ${program} "$@"\n`],
    [join("hooks", "hooks.json"), `${JSON.stringify({ description: MARK, hooks }, null, 2)}\n`],
    [MANIFEST, `${JSON.stringify({ name: NAME, description: `Harnessify: the writing limit. ${MARK}` })}\n`],
  ];
  return all.map(([name, text]) => [name, sign(text, MARK)]);
}

const OURS = [...NAMES.map((n) => join("lib", n)), join("bin", NAME), join("hooks", "hooks.json"), MANIFEST];
const FOLDERS = ["lib", "bin", "hooks", ".claude-plugin", "."];
/** What lies in the folder of the plugin, by who made it. A file of ours has one of our names and says that it is ours, with a fingerprint that still fits, or is a half-written
 * `.tmp` of one that says so or is empty. Everything else is the person's, also a file they changed, a link or another folder. */
function contents(): { ours: string[]; theirs: string[] } {
  const found = { ours: [] as string[], theirs: [] as string[] };
  const look = (path: string): void => {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st?.isDirectory() && FOLDERS.some((f) => join(plugin(), f) === path)) readdirSync(path).forEach((f) => look(join(path, f)));
    else if (st !== undefined) found[st.isFile() && isOurs(path, st.size) ? "ours" : "theirs"].push(path);
  };
  look(join(plugin(), "."));
  return found;
}
function isOurs(path: string, size: number): boolean {
  const name = path.replace(/\.\d+\.tmp$/, "");
  if (!OURS.some((f) => join(plugin(), f) === name)) return false;
  try {
    if (size === 0) return name !== path;
    if (size >= 1_000_000) return false;
    const text = readFileSync(path, "utf8");
    // A half-written file cannot fit its fingerprint.
    return name === path ? intact(text, MARK) : text.includes(MARK);
  } catch {
    return false;
  }
}

/** Takes away what is ours, the manifest first, and says what is left. */
function remove(): string {
  const { ours, theirs } = contents();
  for (const f of ours.sort((a, b) => Number(b.endsWith(MANIFEST)) - Number(a.endsWith(MANIFEST)))) {
    const st = lstatSync(f, { throwIfNoEntry: false }); // looked at again: it may have changed since it was listed
    if (st?.isFile() && isOurs(f, st.size)) rmSync(f, { force: true });
  }
  for (const f of FOLDERS.map((f) => join(plugin(), f))) if (lstatSync(f, { throwIfNoEntry: false })?.isDirectory() && readdirSync(f).length === 0) rmdirSync(f);
  const left = theirs.length === 0 ? "Nothing of it is left in Claude Code." : `${theirs[0]}${theirs.length === 1 ? "" : ` and ${theirs.length - 1} more`} in its folder did not come from this tool and was left alone.`;
  return `${left} Sessions that are still open are not limited any more either, but may report a failed hook until you start them anew.`;
}

/** Replaces a file whole, so that a kill or a full disk leaves the old one. */
export function replace(file: string, text: string, mode: number): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, text, { mode });
    patient(() => renameSync(temporary, file));
  } catch (e) {
    rmSync(temporary, { force: true });
    throw e;
  }
}

type Entry = Record<string, unknown> & { enabled?: unknown; host_key?: unknown };
type All = Record<string, unknown> & { enabled?: unknown; repos?: Record<string, Entry> };
const table = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v);
/** The settings as they stand in the file. */
function read(): All {
  const file = settingsFile();
  if (!existsSync(file)) return {};
  const text = readFileSync(file, "utf8");
  try {
    const all = JSON.parse(text) as All;
    if (table(all) && (all.repos === undefined || (table(all.repos) && Object.values(all.repos).every(table)))) return all;
  } catch {
    // said below
  }
  throw new Error(`${file} is not readable JSON`);
}
const anyOn = ({ enabled, repos = {} }: All): boolean => enabled === true || Object.values(repos).some((r) => r.enabled === true);
const real = (path: string): string => (existsSync(path) ? realpathSync.native(path) : path);
const keyFor = (all: All, root: string): string | undefined => Object.keys(all.repos ?? {}).findLast((k) => real(k) === root);
/** What the file says for this folder: its own entry counts before the general one. `HFY_LIMIT` does not count here. */
function enabledFor(all: All, root: string): boolean {
  const key = keyFor(all, root);
  return ((key === undefined ? undefined : all.repos?.[key]?.enabled) ?? all.enabled) === true;
}
const written = (all: All): string => `${JSON.stringify(all, null, 2)}\n`;
/** The settings with `enabled` set for one folder, or null where the file says so already. */
function switched(all: All, root: string, enabled: boolean): All | null {
  if (enabledFor(all, root) === enabled) return null;
  const key = keyFor(all, root) ?? root;
  return { ...all, repos: { ...all.repos, [key]: { ...all.repos?.[key], enabled } } };
}
/** The person may keep the file elsewhere, with a link here: then that one is written and the link stays. A link that leads nowhere is an error. */
function target(): string {
  const file = settingsFile();
  return lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ? realpathSync.native(file) : file;
}
/** Sets `enabled` for one folder and gives the settings back. Nothing else in the file changes but its spaces. */
function record(root: string, enabled: boolean): All {
  const all = read();
  const now = switched(all, root, enabled);
  if (now === null) return all;
  replace(target(), written(now), 0o600);
  return now;
}
/** Is this file not yet what `on` would write? */
const differs = (path: string, text: string): boolean => !existsSync(path) || readFileSync(path, "utf8") !== text;

const rootOf = (repo: string): string => {
  const here = realpathSync.native(repo);
  return enclosing(here) ?? here;
};

export function on(repo: string): string {
  const root = rootOf(repo);
  return alone(dirname(settingsFile()), () => {
    readSettings(root); // a mistake in the file is an error before anything is changed
    const others = anyOn(read());
    const [strange] = contents().theirs;
    if (strange !== undefined) throw new Error(`${strange} did not come from this tool, but lies where its files go; nothing was changed`);
    const all = files();
    try {
      record(root, true);
      for (const [name, text] of all) if (differs(join(plugin(), name), text)) replace(join(plugin(), name), text, 0o755);
    } catch (e) {
      if (!others) remove();
      throw e;
    }
    return `The writing limit is on for ${root}. It works in every session of Claude Code that starts there from now on. To switch it off: the same command with "off".`;
  });
}

/** The settings for this root as the limit reads them, or null where they have a mistake. */
function sound(root: string): Settings | null {
  try {
    return readSettings(root);
  } catch {
    return null;
  }
}
export function off(repo: string): string {
  const root = rootOf(repo);
  permit(keyOf(root), true);
  try {
    const a = at(root, "none", true);
    if (a !== null) closeAll(a);
  } catch {
    // What is left open is closed by a later start. It must not keep the limit on.
  }
  try {
    return alone(dirname(settingsFile()), () => {
      const more = anyOn(record(root, false));
      return `The writing limit is off for ${root}. ${more ? "It stays on for other folders." : remove()}`;
    });
  } catch (e) {
    // Off must work, also with a mistake in the settings or no room on the disk.
    return `The writing limit is off, for every folder: ${(e as Error).message.split("\n")[0]}. ${remove()}`;
  }
}

/** Full paths. `stays`: files in our folders that are the person's. */
export interface Changes {
  readonly make: readonly string[];
  readonly change: readonly string[];
  readonly remove: readonly string[];
  readonly stays: readonly string[];
}
export function isOn(repo: string): boolean {
  const manifest = join(plugin(), MANIFEST);
  const st = lstatSync(manifest, { throwIfNoEntry: false });
  return enabledFor(read(), rootOf(repo)) && st?.isFile() === true && isOurs(manifest, st.size);
}

/** A path and every folder above it that is not there yet, the outermost first. */
function missing(path: string): string[] {
  return existsSync(path) || dirname(path) === path ? [] : [...missing(dirname(path)), path];
}

export function planOn(repo: string): Changes {
  const root = rootOf(repo);
  const all = read();
  readSettings(root);
  const { theirs } = contents();
  if (theirs[0] !== undefined) throw new Error(`${theirs[0]} did not come from this tool, but lies where its files go; nothing was changed`);
  const wanted = files().map(([name, text]): [string, string] => [join(plugin(), name), text]).filter(([path, text]) => differs(path, text));
  const now = switched(all, root, true);
  const make: string[] = [];
  const change: string[] = [];
  for (const [path] of wanted) (existsSync(path) ? change : make).push(...(existsSync(path) ? [path] : missing(path)));
  if (now !== null) {
    const file = target();
    if (existsSync(file)) change.push(file);
    else make.push(...missing(file));
  }
  return { make: [...new Set(make)], change, remove: [], stays: [] };
}

/** What taking the plugin away deletes: our files, the manifest first, and each of our folders that is empty then. */
function removal(ours: readonly string[]): string[] {
  const gone = new Set(ours);
  for (const folder of FOLDERS.map((f) => join(plugin(), f)))
    if (lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() && readdirSync(folder).every((f) => gone.has(join(folder, f)))) gone.add(folder);
  return [...gone];
}
const onFolders = (all: All): string[] => Object.keys(all.repos ?? {}).filter((k) => (all.repos?.[k]?.enabled ?? all.enabled) === true);

/** null: every folder in the settings, and the general switch. */
export function planOff(repo: string | null): Changes {
  const all = read();
  const { ours, theirs } = contents();
  const root = repo === null ? null : rootOf(repo);
  const on = root === null ? anyOn(all) : enabledFor(all, root);
  const leftovers = !anyOn(all) && ours.length > 0;
  const after = !on ? all : root === null ? {} : (switched(all, root, false) as All);
  const last = !anyOn(after);
  if (!on && !leftovers) return { make: [], change: [], remove: [], stays: last ? theirs : [] };
  const make: string[] = [];
  const change: string[] = [];
  if (on) change.push(target());
  // `off` for one folder takes its turn in the folder of the settings, and makes that where it is missing.
  else if (root !== null) make.push(...missing(dirname(settingsFile())));
  // `off` for a folder makes its records folder where the limit is on for it, and closes what is open there. HFY_LIMIT can hold back or force the first; a mistake in the settings holds it back.
  const roots = root !== null ? [root] : onFolders(all).filter((k) => existsSync(k)).map(rootOf);
  for (const r of new Set(roots)) {
    const records = folderOf(r);
    if (!existsSync(join(records, "tasks"))) {
      if (sound(r)?.enabled) make.push(...missing(join(records, "tasks")));
    } else if (unsettled(records)) change.push(records);
  }
  return { make: [...new Set(make)], change, remove: last ? removal(ours) : [], stays: last ? theirs : [] };
}

/** The host's key that `off` for this root would go by. */
const keyOf = (root: string): string | null => sound(root)?.host_key ?? null;
/** Throws the limit's own refusal if this caller may not switch it off. Changes nothing. */
export function mayOff(repo: string | null): void {
  if (repo !== null) return permit(keyOf(rootOf(repo)), true);
  const all = read();
  const folders = onFolders(all);
  for (const k of folders) permit(keyOf(existsSync(k) ? rootOf(k) : k), true);
  if (folders.length === 0 && (all.enabled === true || contents().ours.length > 0)) permit(keyOf(""), true);
}

/** Every `enabled: true` becomes false, for folders that are gone and for the general switch. Nothing else changes. */
function allOff(): void {
  const all = read();
  if (!anyOn(all)) return;
  const off = <T extends { enabled?: unknown }>(o: T): T => (o.enabled === true ? { ...o, enabled: false } : o);
  const repos = all.repos && Object.fromEntries(Object.entries(all.repos).map(([k, v]) => [k, off(v)]));
  replace(target(), written({ ...off(all), ...(repos && { repos }) }), 0o600);
}
export function offAll(): string {
  mayOff(null); // reads the settings first, so a mistake in them is an error before anything is changed
  for (const k of onFolders(read())) if (existsSync(k)) off(k);
  const finish = (): string => {
    allOff();
    const said = remove();
    if (anyOn(read())) throw new Error(`the writing limit is still on; see ${settingsFile()}`);
    return `The writing limit is off everywhere. ${said}`;
  };
  // Without a folder of settings there is nothing to take turns over, and none is made.
  return existsSync(dirname(settingsFile())) ? alone(dirname(settingsFile()), finish) : finish();
}
