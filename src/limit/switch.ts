// Switches the limit on and off for a folder (SPEC.md 9.5). Claude Code loads every plugin folder below its own `skills` folder, so no settings file of Claude Code
// is opened, let alone changed. Which folders are on stands in the settings of this feature. The plugin lies outside every project and names its programs by their full path.

import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSettings, settingsFile } from "./state.ts";
import type { Settings } from "./state.ts";
import { at, closeAll, permit } from "./task.ts";
import { enclosing } from "./tree.ts";

const NAME = "hfy-limit";
const plugin = (): string => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "skills", NAME);
const path = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

/** Without its manifest Claude Code does not take a folder for a plugin. So that is written last and removed first, and a kill in between leaves nothing that runs. */
const MANIFEST = join(".claude-plugin", "plugin.json");
function files(): [string, string][] {
  const run = { type: "command", command: process.execPath, args: ["--no-warnings", path("./hook.ts")], timeout: 30, onFailure: "continue" };
  const quick = { ...run, timeout: 10 };
  const hooks = {
    UserPromptSubmit: [{ hooks: [run] }],
    SessionStart: [{ matcher: "compact", hooks: [run] }],
    PreToolUse: [
      { matcher: "Write|Edit", hooks: [quick] },
      ...["Bash", "PowerShell"].map((tool) => ({ matcher: tool, hooks: [{ ...quick, if: `${tool}(${NAME} *)` }] })),
    ],
    Stop: [{ hooks: [run] }],
    SessionEnd: [{ hooks: [run] }],
  };
  // In a folder of the plugin that is on the path of the agent's shell.
  const program = [process.execPath, "--no-warnings", path("./cli.ts")].map((p) => `'${p.replaceAll("\\", "/").replaceAll("'", "'\\''")}'`).join(" ");
  return [
    [join("bin", NAME), `#!/bin/sh\nexec ${program} "$@"\n`],
    [join("hooks", "hooks.json"), `${JSON.stringify({ hooks }, null, 2)}\n`],
    [MANIFEST, `${JSON.stringify({ name: NAME, description: "Harnessify: the writing limit. Made by `hfy-limit on`, removed by `hfy-limit off`." })}\n`],
  ];
}

function remove(): void {
  rmSync(join(plugin(), MANIFEST), { force: true });
  rmSync(plugin(), { recursive: true, force: true });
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
  replace(settingsFile(), `${JSON.stringify(now, null, 2)}\n`, 0o600);
  return now;
}

const rootOf = (repo: string): string => {
  const here = realpathSync.native(repo);
  return enclosing(here) ?? here;
};

export function on(repo: string): string {
  const root = rootOf(repo);
  readSettings(root); // a mistake in the file is an error before anything is changed
  const others = anyOn(read());
  const strange = (existsSync(plugin()) ? readdirSync(plugin()) : []).filter((f) => !["bin", "hooks", ".claude-plugin"].includes(f));
  if (strange.length > 0) throw new Error(`${plugin()} holds something else (${strange[0]}); nothing was changed`);
  try {
    record(root, true);
    for (const [name, text] of files()) replace(join(plugin(), name), text, 0o755);
  } catch (e) {
    if (!others) remove();
    throw e;
  }
  return `The writing limit is on for ${root}. It works in every session of Claude Code that starts there from now on. To switch it off: the same command with "off".`;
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
    if (anyOn(record(root, false))) return `The writing limit is off for ${root}. It stays on for other folders.`;
  } catch (e) {
    // Off must work, also with a mistake in the settings or no room on the disk.
    remove();
    return `The writing limit is off, for every folder: ${(e as Error).message.split("\n")[0]}. Nothing of it is left in Claude Code.`;
  }
  remove();
  return `The writing limit is off for ${root}. Nothing of it is left in Claude Code.`;
}
