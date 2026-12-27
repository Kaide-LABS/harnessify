// The connection to Claude Code: a small folder of our own among the person's skills, which Claude Code loads by itself. No settings file of Claude Code is opened. It is there while
// a source that needs hooks is on anywhere. It holds a copy of our program as plain JavaScript, which starts about twice as fast. Only files that say they are ours are ever removed.

import { existsSync, lstatSync, readFileSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { replaceFile } from "./store.ts";

const NAME = "harnessify-adapt";
export const MARK = "Made by `adapt on`, removed by `adapt off`.";
const HERE = fileURLToPath(new URL(".", import.meta.url));
/** The program that a hook starts, and what it needs. */
const PARTS = ["hook", "core", "form", "label", "judge", "topics", "loose", "seal", "filter", "names", "store", "claude", "transcript", "gitrun"];
/** Without it Claude Code does not take the folder for a plugin: written last and removed first, so that nothing half made ever runs. */
const MANIFEST = join(".claude-plugin", "plugin.json");
const FOLDERS = [join("lib", "sources"), "lib", "hooks", ".claude-plugin", ""];

export const pluginFolder = (claude: string): string => join(claude, "skills", NAME);

function files(claude: string, home: string, events: readonly string[]): [string, string][] {
  const sources = readdirSync(join(HERE, "sources")).filter((f) => /^[a-z][a-z0-9-]*\.(?:ts|mjs)$/.test(f)).map((f) => `sources/${f}`);
  process.removeAllListeners("warning"); // Node calls this way of taking types out "experimental"; that is not for the person
  const plain = (f: string): string => ((text) => (f.endsWith(".ts") ? stripTypeScriptTypes(text) : text))(readFileSync(join(HERE, f), "utf8")).replace(/(["'])(\.\.?\/[\w/-]+)\.ts\1/g, "$1$2.mjs$1");
  const copy = (f: string): [string, string] => [join("lib", f.replace(/ts$/, "mjs")), `// ${MARK}\n${plain(f)}`];
  // a source that is broken must not take the others with it: it is left out
  const whole = sources.flatMap((f) => {
    try {
      return [copy(f)];
    } catch {
      return [];
    }
  });
  const run = { type: "command", command: process.execPath, args: ["--no-warnings", join(pluginFolder(claude), "lib", "hook.mjs"), home], timeout: 5, onFailure: "continue" };
  // In the background nobody waits for us. At the end of a session, and when the person stops a turn, Claude Code knows no background.
  const hooks = Object.fromEntries(events.map((e) => [e, [{ hooks: [["SessionEnd", "Interrupt"].includes(e) ? run : { ...run, async: true }] }]]));
  return [
    ...PARTS.map((p) => copy(`${p}.ts`)),
    ...whole,
    [join("hooks", "hooks.json"), `${JSON.stringify({ description: MARK, hooks }, null, 1)}\n`],
    [MANIFEST, `${JSON.stringify({ name: NAME, description: `Harnessify adapt: records how you work as labels, on this computer. ${MARK}` })}\n`],
  ];
}

/** What lies in our folder, by who made it. Links and unknown folders are not ours, and are not followed. */
function contents(root: string): { ours: string[]; theirs: string[] } {
  const found = { ours: [] as string[], theirs: [] as string[] };
  const look = (rel: string): void => {
    const path = join(root, rel);
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st === undefined) return;
    if (st.isDirectory() && FOLDERS.includes(rel)) readdirSync(path).forEach((f) => look(join(rel, f)));
    else found[st.isFile() && ours(path, st.size) ? "ours" : "theirs"].push(rel);
  };
  look("");
  return found;
}
function ours(path: string, size: number): boolean {
  try {
    return size === 0 ? path.endsWith(".tmp") : size < 1_000_000 && readFileSync(path, "utf8").includes(MARK);
  } catch {
    return false;
  }
}

/** Throws before anything is changed if the folder holds something that is not ours. */
export function mayPlug(claude: string): void {
  const [strange] = contents(pluginFolder(claude)).theirs;
  if (strange !== undefined) throw new Error(`${join(pluginFolder(claude), strange)} did not come from this tool but lies where its files go. Nothing was changed`);
}
export function plug(claude: string, home: string, events: readonly string[]): void {
  mayPlug(claude);
  const all = files(claude, home, events);
  try {
    for (const [name, text] of all) replaceFile(join(pluginFolder(claude), name), text);
  } catch (e) {
    unplug(claude);
    throw e;
  }
}
/** Takes away what is ours and gives back what was left alone. */
export function unplug(claude: string): string[] {
  const root = pluginFolder(claude);
  if (!existsSync(root)) return [];
  const { ours, theirs } = contents(root);
  for (const f of ours.sort((a, b) => Number(b === MANIFEST) - Number(a === MANIFEST))) rmSync(join(root, f), { force: true });
  for (const f of FOLDERS.map((f) => join(root, f))) if (lstatSync(f, { throwIfNoEntry: false })?.isDirectory() === true && readdirSync(f).length === 0) rmdirSync(f);
  return theirs.map((f) => join(root, f));
}
export const claudeHome = (): string => resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"));
/** Where our connection can lie, also when the settings that say so are damaged. */
export function connections(configFile: string): string[] {
  let said: string | undefined;
  try {
    said = JSON.parse(/"claude":\s*("(?:[^"\\]|\\.)*")/.exec(readFileSync(configFile, "utf8"))?.[1] ?? "") as string;
  } catch {
    // then the usual place has to do
  }
  return [...new Set([claudeHome(), ...(said === undefined ? [] : [said])])];
}
export const plugged = (claude: string): boolean => existsSync(join(pluginFolder(claude), MANIFEST));
/** Is the copy the same as the program in the repository? It is made anew by `on`. */
export function outdated(claude: string, home: string, events: readonly string[]): boolean {
  return files(claude, home, events).some(([name, text]) => {
    try {
      return readFileSync(join(pluginFolder(claude), name), "utf8") !== text;
    } catch {
      return true;
    }
  });
}
