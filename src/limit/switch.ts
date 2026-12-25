// Switches the limit on and off for a folder (SPEC.md 9.5). Claude Code loads every plugin folder below its own `skills` folder, so no settings file of Claude Code
// is opened, let alone changed. Which folders are on stands in the settings of this feature. The plugin lies outside every project and names its programs by their full path.

import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { MARK, NAMES, plain } from "./copy.ts";
import { alone, readSettings, settingsFile } from "./state.ts";
import type { Settings } from "./state.ts";
import { at, closeAll, permit } from "./task.ts";
import { enclosing } from "./tree.ts";

const NAME = "hfy-limit";
const plugin = (): string => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "skills", NAME);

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
  return [
    ...plain().map(([name, text]): [string, string] => [join("lib", name), text]),
    [join("bin", NAME), `#!/bin/sh\n# ${MARK}\nexec ${program} "$@"\n`],
    [join("hooks", "hooks.json"), `${JSON.stringify({ description: MARK, hooks }, null, 2)}\n`],
    [MANIFEST, `${JSON.stringify({ name: NAME, description: `Harnessify: the writing limit. ${MARK}` })}\n`],
  ];
}

const OURS = [...NAMES.map((n) => join("lib", n)), join("bin", NAME), join("hooks", "hooks.json"), MANIFEST];
const FOLDERS = ["lib", "bin", "hooks", ".claude-plugin", "."];
/** What lies in the folder of the plugin, by who made it. A file of ours has one of our names and says that it is ours, or is the empty beginning of one; everything else is the person's, also a link or another folder. */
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
    return size === 0 ? name !== path : size < 1_000_000 && readFileSync(path, "utf8").includes(MARK);
  } catch {
    return false;
  }
}

/** Takes away what is ours, the manifest first, and says what is left. */
function remove(): string {
  const { ours, theirs } = contents();
  for (const f of ours.sort((a, b) => Number(b.endsWith(MANIFEST)) - Number(a.endsWith(MANIFEST)))) rmSync(f, { force: true });
  for (const f of FOLDERS.map((f) => join(plugin(), f))) if (lstatSync(f, { throwIfNoEntry: false })?.isDirectory() && readdirSync(f).length === 0) rmdirSync(f);
  const left = theirs.length === 0 ? "Nothing of it is left in Claude Code." : `${theirs[0]}${theirs.length === 1 ? "" : ` and ${theirs.length - 1} more`} in its folder did not come from this tool and was left alone.`;
  return `${left} Sessions that are still open are not limited any more either, but may report a failed hook until you start them anew.`;
}

/** Replaces a file whole, so that a kill or a full disk leaves the old one. */
function replace(file: string, text: string, mode: number): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, text, { mode });
    renameSync(temporary, file);
  } catch (e) {
    rmSync(temporary, { force: true });
    throw e;
  }
}

interface All { enabled?: boolean; repos?: Record<string, { enabled?: boolean }> }
const read = (): All => (existsSync(settingsFile()) ? (JSON.parse(readFileSync(settingsFile(), "utf8")) as All) : {});
const anyOn = ({ enabled, repos = {} }: All): boolean => enabled === true || Object.values(repos).some((r) => r.enabled === true);

/** Sets `enabled` for one folder and gives the settings back. Nothing else in the file changes but its spaces. */
function record(root: string, enabled: boolean): All {
  const all = read();
  const repos = all.repos ?? {};
  const key = Object.keys(repos).find((k) => (existsSync(k) ? realpathSync.native(k) : k) === root) ?? root;
  const now = { ...all, repos: { ...repos, [key]: { ...repos[key], enabled } } };
  // The person may keep the file elsewhere, with a link here: then that one is written and the link stays. A link that leads nowhere is an error.
  const file = settingsFile();
  replace(lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ? realpathSync.native(file) : file, `${JSON.stringify(now, null, 2)}\n`, 0o600);
  return now;
}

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
      for (const [name, text] of all) replace(join(plugin(), name), text, 0o755);
    } catch (e) {
      if (!others) remove();
      throw e;
    }
    return `The writing limit is on for ${root}. It works in every session of Claude Code that starts there from now on. To switch it off: the same command with "off".`;
  });
}

export function off(repo: string): string {
  const root = rootOf(repo);
  const settings = ((): Settings | null => {
    try {
      return readSettings(root);
    } catch {
      return null;
    }
  })();
  permit(settings?.host_key ?? null, true);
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
