// The plugin that gives Claude Code the search: one manifest below its `skills` folder, which names Node and `hfy mcp` by full path. No settings file of Claude Code is opened.

import { existsSync, lstatSync, readFileSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { intact, sign } from "../limit/copy.ts";
import { replace, skills } from "../limit/switch.ts";
import type { Changes } from "../limit/switch.ts";

const MARK = "Made by `hfy on search`, removed by `hfy off search`.";

const folder = (): string => join(skills(), "hfy-search");
const inner = (): string => join(folder(), ".claude-plugin");
const manifest = (): string => join(inner(), "plugin.json");
const server = () => ({ command: process.execPath, args: [fileURLToPath(new URL("../../bin/hfy.mjs", import.meta.url)), "mcp"] });
/** How many folders above its own `on` made. The manifest keeps the number, so that `off` takes them away again where they are empty. */
function above(): number {
  if (!existsSync(manifest())) return missing(skills()).length;
  return Number(/Folders made above it: (\d)/.exec(readFileSync(manifest(), "utf8"))?.[1] ?? 0);
}
const wanted = (): string => {
  const made = above();
  const description = `Harnessify: search a project and read exact lines. ${MARK}${made > 0 ? ` Folders made above it: ${made}.` : ""}`;
  return sign(`${JSON.stringify({ name: "hfy-search", description, mcpServers: { hfy: server() } }, null, 2)}\n`, MARK);
};

/** Our manifest, untouched since, or a half-written `.tmp` of it. Everything else is the person's. */
function isOurs(path: string): boolean {
  const name = path.replace(/\.\d+\.tmp$/, "");
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (name !== manifest() || !st?.isFile() || st.size >= 1_000_000) return false;
  if (st.size === 0) return name !== path;
  const text = readFileSync(path, "utf8");
  return name === path ? intact(text, MARK) : text.includes(MARK);
}
/** What lies in the plugin's folder, by who made it. A link is never followed. */
function contents(): { ours: string[]; theirs: string[] } {
  const found = { ours: [] as string[], theirs: [] as string[] };
  const look = (path: string): void => {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st?.isDirectory() && (path === folder() || path === inner())) readdirSync(path).sort().forEach((f) => look(join(path, f)));
    else if (st !== undefined) found[isOurs(path) ? "ours" : "theirs"].push(path);
  };
  look(folder());
  return found;
}
/** A path and every folder above it that is not there yet, the outermost first. */
const missing = (path: string): string[] => (existsSync(path) || dirname(path) === path ? [] : [...missing(dirname(path)), path]);

export function isOn(): boolean {
  for (const path of [folder(), inner()]) if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) return false;
  if (!lstatSync(manifest(), { throwIfNoEntry: false })?.isFile()) return false;
  try {
    const text = readFileSync(manifest(), "utf8");
    return text.includes(MARK) && JSON.stringify(JSON.parse(text).mcpServers.hfy) === JSON.stringify(server());
  } catch {
    return false;
  }
}

export function planOn(): Changes {
  const strange = [folder(), inner()].find((p) => lstatSync(p, { throwIfNoEntry: false })?.isDirectory() === false) ?? contents().theirs.find((p) => p === manifest());
  if (strange !== undefined) throw new Error(`${strange} did not come from this tool, but lies where its files go; nothing was changed`);
  const there = existsSync(manifest());
  if (there && readFileSync(manifest(), "utf8") === wanted()) return { make: [], change: [], remove: [], stays: [] };
  return { make: there ? [] : missing(manifest()), change: there ? [manifest()] : [], remove: [], stays: [] };
}

/** Our files, the manifest first, and each folder that `on` made and that is empty then. */
export function planOff(): Changes {
  const { ours, theirs } = contents();
  const gone = new Set(ours.sort((a, b) => Number(b === manifest()) - Number(a === manifest())));
  if (gone.size > 0)
  {
    const made = [inner(), folder()];
    for (let f = skills(), n = ours.includes(manifest()) ? above() : 0; n > 0; f = dirname(f), n--) made.push(f);
    for (const f of made) if (lstatSync(f, { throwIfNoEntry: false })?.isDirectory() && readdirSync(f).every((n) => gone.has(join(f, n)))) gone.add(f);
  }
  return { make: [], change: [], remove: [...gone], stays: theirs };
}

export function on(): string {
  if (planOn().make.length + planOn().change.length > 0) replace(manifest(), wanted(), 0o644);
  return "The search plugin is written. Claude Code loads it only in sessions started from now on.";
}

export function off(): string {
  for (const path of planOff().remove) {
    const st = lstatSync(path, { throwIfNoEntry: false }); // looked at again: it may have changed since it was listed
    if (st?.isDirectory() && readdirSync(path).length === 0) rmdirSync(path);
    else if (st?.isFile() && isOurs(path)) rmSync(path, { force: true });
  }
  if (existsSync(manifest())) return `${manifest()} was changed or did not come from this tool, so it stays, and Claude Code still loads it until you delete it.`;
  return "The search plugin is removed. Sessions that are still open have to be started anew.";
}
