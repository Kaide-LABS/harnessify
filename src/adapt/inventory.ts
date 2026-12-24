// Finds what Claude Code would load, from the places its documentation names (read on 2026-12-24; the table is in docs/CHECK_SKILLS.md). Only reads.
// Links are listed and not followed. Whatever cannot be read becomes a notice or a piece that says so, never a silent gap.

import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, statSync, type Dirent } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import type { Piece, PieceKind, Scope } from "./types.ts";

export interface Places {
  readonly project: string;
  readonly home: string;
  readonly env: NodeJS.ProcessEnv;
  /** The folder of the organisation's settings; tests put their own here. */
  readonly managed: string;
}

export interface Inventory {
  readonly pieces: readonly Piece[];
  /** Places that exist and could not be looked at in full. */
  readonly notices: readonly string[];
  /** Ordinary folders that the host does not load. */
  readonly passedOver: readonly string[];
}

export const managedFolder = (platform: NodeJS.Platform = process.platform): string => (platform === "darwin" ? "/Library/Application Support/ClaudeCode" : platform === "win32" ? "C:\\Program Files\\ClaudeCode" : "/etc/claude-code");
export const defaultPlaces = (project: string): Places => ({ project: resolve(project), home: homedir(), env: process.env, managed: managedFolder() });

export const NOT_COVERED: readonly string[] = [
  "connectors and skills that live only in your claude.ai account",
  "rules set by an employer in the Windows registry or by device management",
  "skills that come with Claude Code itself",
  "CLAUDE.md files, rules and output styles: text that is loaded, but not a skill",
  "plug-ins and folders given on the command line when Claude Code is started",
];

/** Marketplaces whose repositories are public beyond doubt. For every other source nothing is looked up unless the person says it is public. */
const PUBLIC_MARKETPLACES = new Set(["anthropics/claude-plugins-official", "anthropics/claude-plugins-community", "anthropics/claude-code", "anthropics/skills"]);

const MAX_PIECES = 2000;
const MAX_JSON = 64 * 1024 * 1024;
const NESTED_FOLDERS = 60_000;
const NESTED_MS = 8000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});

type Stat = "none" | "link" | "folder" | "file" | "other";
function what(path: string): Stat {
  try {
    const s = lstatSync(path);
    return s.isSymbolicLink() ? "link" : s.isDirectory() ? "folder" : s.isFile() ? "file" : "other";
  } catch (e) {
    return ["ENOENT", "ENOTDIR"].includes((e as NodeJS.ErrnoException).code ?? "") ? "none" : "other";
  }
}
const target = (path: string): string => {
  try {
    return readlinkSync(path);
  } catch {
    return "an unknown place";
  }
};

/** The JSON in a file; `problem` never quotes the file. */
function readJson(path: string): { readonly value?: unknown; readonly problem?: string } {
  const w = what(path);
  if (w === "none") return {};
  if (w === "link") return { problem: "is a link, and links are not followed" };
  if (w !== "file") return { problem: "could not be read" };
  let fd: number;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch {
    return { problem: "could not be read" };
  }
  try {
    const s = fstatSync(fd);
    if (!s.isFile() || s.size > MAX_JSON) return { problem: "could not be read" };
    return { value: JSON.parse(readFileSync(fd, "utf8").replace(/^\uFEFF/, "")) };
  } catch {
    return { problem: "is not valid JSON" };
  } finally {
    closeSync(fd);
  }
}

/** JSON with sorted keys, so that a file rewritten in another order is not a change. Throws when nested absurdly deep. */
export function canonical(v: unknown, depth = 0): string {
  if (depth > 200) throw new Error("too deep");
  if (Array.isArray(v)) return `[${v.map((x) => canonical(x, depth + 1)).join(",")}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k], depth + 1)}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

const samePath = (a: string, b: string): boolean => {
  const n = (p: string): string => {
    const s = p.replaceAll("\\", "/").replace(/\/+$/, "");
    return process.platform === "win32" ? s.toLowerCase() : s;
  };
  return n(a) === n(b);
};

export function takeInventory(places: Places, publicNames: ReadonlySet<string> = new Set()): Inventory {
  const { project, home, env } = places;
  const config = env.CLAUDE_CONFIG_DIR !== undefined && isAbsolute(env.CLAUDE_CONFIG_DIR) ? env.CLAUDE_CONFIG_DIR : join(home, ".claude");
  const pieces = new Map<string, Piece>();
  const notices = new Set<string>();
  const passedOver: string[] = [];

  const add = (p: Omit<Piece, "id" | "publicSource" | "on"> & { readonly on?: boolean; readonly publicSource?: boolean }): void => {
    // one place on disk is one piece, also when two rules lead there (the project may be the home folder)
    const id = `${p.kind}|${p.path.replaceAll("\\", "/")}|${p.name}`;
    if (pieces.has(id)) return;
    if (pieces.size >= MAX_PIECES) return void notices.add(`More than ${MAX_PIECES} pieces were found; the rest is not listed.`);
    pieces.set(id, { ...p, id, on: p.on ?? true, publicSource: p.publicSource === true || publicNames.has(p.name) });
  };
  const link = (kind: PieceKind, scope: Scope, path: string, name = basename(path)): void => add({ kind, name, scope, path, shape: "folder", linkTarget: target(path), blocked: "this is a link, and links are not followed; to check the place it points to, name that folder in the command" });
  const entries = (dir: string): Dirent[] => {
    try {
      return readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    } catch {
      notices.add(`The folder ${JSON.stringify(dir)} could not be read.`);
      return [];
    }
  };
  /** True when `dir` is a real folder. A link is listed as a piece. */
  const open = (dir: string, kind: PieceKind, scope: Scope): boolean => {
    const w = what(dir);
    if (w === "link") link(kind, scope, dir);
    else if (w === "file" || w === "other") notices.add(`${JSON.stringify(dir)} could not be read as a folder.`);
    return w === "folder";
  };

  // ---- settings first: they say what is switched off
  const enabled = new Map<string, boolean>();
  const skillsOff = new Set<string>();
  const connectorsOff = new Set<string>();
  const settings = (path: string, scope: Scope): void => {
    const w = what(path);
    if (w === "none") return;
    if (w === "link") return link("settings", scope, path);
    const j = readJson(path);
    // an empty file of the host's own making holds nothing to look at
    if (basename(path) === "remote-settings.json" && isObj(j.value) && Object.keys(j.value).length === 0) return;
    add({ kind: "settings", name: basename(path), scope, path, shape: "file" });
    const v = obj(j.value);
    for (const [k, on] of Object.entries(obj(v.enabledPlugins))) enabled.set(k, on !== false);
    for (const [k, how] of Object.entries(obj(v.skillOverrides))) if (how === "off") skillsOff.add(k);
    else skillsOff.delete(k);
    for (const k of Array.isArray(v.disabledMcpjsonServers) ? v.disabledMcpjsonServers : []) connectorsOff.add(String(k));
  };
  const up = parents(project);
  const root = up.at(-1) as string;
  settings(join(config, "settings.json"), "personal");
  settings(join(config, "remote-settings.json"), "managed");
  const own = samePath(join(project, ".claude"), config);
  if (!own) settings(join(project, ".claude", "settings.json"), "project");
  settings(join(project, ".claude", "settings.local.json"), "project");
  if (root !== project) settings(join(root, ".claude", "settings.local.json"), "project");
  settings(join(places.managed, "managed-settings.json"), "managed");
  const dropIns = join(places.managed, "managed-settings.d");
  if (open(dropIns, "settings", "managed")) for (const e of entries(dropIns)) if (/\.json$/i.test(e.name) && !e.name.startsWith(".")) settings(join(dropIns, e.name), "managed");

  // ---- skills, commands, sub-agents
  const skills = (dir: string, scope: Scope): void => {
    if (!open(dir, "folder", scope)) return;
    for (const e of entries(dir)) {
      const path = join(dir, e.name);
      const w = what(path);
      if (w === "link") link("skill", scope, path);
      if (w !== "folder" || e.name === ".trash") continue;
      if (scope === "personal" && e.name.toLowerCase() === "synced") {
        // skills from the claude.ai account: synced/<account>/<skill>/
        for (const account of entries(path)) if (what(join(path, account.name)) === "folder") skills(join(path, account.name), "account");
        continue;
      }
      if (what(join(path, ".claude-plugin", "plugin.json")) !== "none") add({ kind: "plugin", name: e.name, scope, path, shape: "folder", on: enabled.get(`${e.name}@skills-dir`) ?? true });
      else if (entries(path).some((f) => /^skill\.md$/i.test(f.name))) add({ kind: "skill", name: e.name, scope, path, shape: "folder", on: !skillsOff.has(e.name) });
      else passedOver.push(path);
    }
  };
  const mdFiles = (dir: string, kind: "command" | "agent", scope: Scope): void => {
    const todo = open(dir, kind, scope) ? [{ dir, depth: 0 }] : [];
    for (let d = todo.pop(); d !== undefined; d = todo.pop()) {
      if (d.depth > 16) {
        notices.add(`The folder ${JSON.stringify(dir)} is nested too deeply to be looked at in full.`);
        continue;
      }
      for (const e of entries(d.dir)) {
        const path = join(d.dir, e.name);
        const w = what(path);
        if (w === "link") link(kind, scope, path);
        else if (w === "folder") todo.push({ dir: path, depth: d.depth + 1 });
        else if (/\.md$/i.test(e.name)) add({ kind, name: path.slice(dir.length + 1).replace(/\.md$/i, "").replaceAll("\\", "/"), scope, path, shape: "file" });
      }
    }
  };
  const folderOf = (dir: string, scope: Scope): void => {
    const w = what(dir);
    if (w === "link") return link("folder", scope, dir);
    if (w !== "folder") return;
    skills(join(dir, "skills"), scope);
    mdFiles(join(dir, "commands"), "command", scope);
    mdFiles(join(dir, "agents"), "agent", scope);
  };
  // The person's own folder may itself be a link (a common way to keep settings in one place); its content is still theirs, so it is opened.
  skills(join(config, "skills"), "personal");
  mdFiles(join(config, "commands"), "command", "personal");
  mdFiles(join(config, "agents"), "agent", "personal");
  for (const d of up) if (!samePath(join(d, ".claude"), config)) folderOf(join(d, ".claude"), "project");
  folderOf(join(places.managed, ".claude"), "managed");
  nested(project, (dir) => skills(join(dir, "skills"), "nested"), (dir) => link("folder", "nested", dir), (why) => notices.add(why), config);

  // ---- connectors
  const connectors = (servers: unknown, scope: Scope, path: string, off: ReadonlySet<string>): void => {
    if (servers === undefined || servers === null) return;
    if (!isObj(servers)) return add({ kind: "connector", name: basename(path), scope, path, shape: "file", blocked: "its connectors have an unknown form" });
    for (const [name, cfg] of Object.entries(servers)) {
      try {
        add({ kind: "connector", name, scope, path, shape: "inline", text: `{"mcpServers":{${JSON.stringify(name)}:${canonical(cfg)}}}`, on: !off.has(name) });
      } catch {
        add({ kind: "connector", name, scope, path, shape: "file", blocked: "its entry is nested too deeply" });
      }
    }
  };
  const connectorFile = (path: string, scope: Scope): void => {
    const j = readJson(path);
    if (j.problem !== undefined) add({ kind: "connector", name: basename(path), scope, path, shape: "file", blocked: `the file ${j.problem}` });
    else if (j.value !== undefined) connectors(isObj(j.value) && j.value.mcpServers !== undefined ? j.value.mcpServers : j.value, scope, path, connectorsOff);
  };
  for (const d of up) connectorFile(join(d, ".mcp.json"), "project");
  connectorFile(join(places.managed, "managed-mcp.json"), "managed");
  const stateFile = env.CLAUDE_CONFIG_DIR !== undefined && isAbsolute(env.CLAUDE_CONFIG_DIR) ? join(config, ".claude.json") : join(home, ".claude.json");
  const state = readJson(stateFile);
  if (state.problem !== undefined) add({ kind: "connector", name: ".claude.json", scope: "personal", path: stateFile, shape: "file", blocked: `the file with your personal connectors ${state.problem}` });
  const projects = Object.entries(obj(obj(state.value).projects)).filter(([p]) => up.some((d) => samePath(d, p)));
  const off = new Set(projects.flatMap(([, v]) => (Array.isArray(obj(v).disabledMcpServers) ? (obj(v).disabledMcpServers as unknown[]).map(String) : [])));
  for (const [, v] of projects) connectors(obj(v).mcpServers, "project", stateFile, off);
  connectors(obj(state.value).mcpServers, "personal", stateFile, off);

  // ---- plug-ins
  const pluginRoot = env.CLAUDE_CODE_PLUGIN_CACHE_DIR !== undefined && isAbsolute(env.CLAUDE_CODE_PLUGIN_CACHE_DIR) ? env.CLAUDE_CODE_PLUGIN_CACHE_DIR : join(config, "plugins");
  const markets = readJson(join(pluginRoot, "known_marketplaces.json"));
  const installed = readJson(join(pluginRoot, "installed_plugins.json"));
  for (const [name, j] of [["known_marketplaces.json", markets], ["installed_plugins.json", installed]] as const) if (j.problem !== undefined) notices.add(`The list of plug-ins (${name}) ${j.problem}, so plug-ins may be missing here.`);
  const list = obj(installed.value);
  const found = new Set<string>();
  for (const [id, value] of Object.entries(isObj(list.plugins) ? list.plugins : {})) {
    const cut = id.lastIndexOf("@");
    const [name, market] = cut > 0 ? [id.slice(0, cut), id.slice(cut + 1)] : [id, ""];
    for (const one of Array.isArray(value) ? value : [value]) {
      const i = obj(one);
      if (typeof i.projectPath === "string" && !up.some((d) => samePath(d, i.projectPath as string))) continue;
      found.add(id);
      const path = typeof i.installPath === "string" ? i.installPath : "";
      const from = obj(obj(markets.value)[market]);
      const entry = marketEntry(from, name);
      const base = { kind: "plugin" as const, name: id, scope: (i.scope === "managed" ? "managed" : i.scope === "project" || i.scope === "local" ? "project" : "personal") as Scope, path: path === "" ? join(pluginRoot, id) : path, shape: "folder" as const, on: enabled.get(id) ?? true };
      const w = path !== "" && isAbsolute(path) ? what(path) : "none";
      if (w === "folder") {
        const source = obj(from.source);
        const known = source.source === "github" && PUBLIC_MARKETPLACES.has(String(source.repo)) && (entry === null || typeof entry.source === "string");
        const parts = entry === null ? {} : Object.fromEntries(["hooks", "mcpServers", "lspServers", "monitors", "experimental", "commands", "agents", "skills"].filter((k) => entry[k] !== undefined).map((k) => [k, entry[k]]));
        let extra: string | undefined;
        try {
          extra = Object.keys(parts).length > 0 ? canonical(parts) : undefined;
        } catch {
          add({ ...base, blocked: "its marketplace entry is nested too deeply" });
          continue;
        }
        add({ ...base, publicSource: known, ...(extra === undefined ? {} : { extra }) });
      } else if (w === "link") link("plugin", base.scope, path, id);
      else add({ ...base, blocked: "its folder is missing or could not be read" });
    }
  }
  for (const [id, on] of enabled) if (on && !found.has(id) && !/@(?:skills-dir|inline|synced)$/.test(id)) add({ kind: "plugin", name: id, scope: "personal", path: join(pluginRoot, "cache"), shape: "folder", blocked: "it is switched on in the settings, but its files are not on this computer yet" });
  const synced = join(config, "plugins", "synced");
  if (what(synced) === "folder") syncedPlugins(synced, 0);
  function syncedPlugins(dir: string, depth: number): void {
    for (const e of entries(dir)) {
      const path = join(dir, e.name);
      const w = what(path);
      if (w === "link") link("plugin", "account", path);
      if (w !== "folder" || e.name === ".trash") continue;
      if (what(join(path, ".claude-plugin")) !== "none") add({ kind: "plugin", name: e.name, scope: "account", path, shape: "folder", on: enabled.get(`${e.name}@synced`) ?? true });
      else if (depth < 3) syncedPlugins(path, depth + 1);
      else passedOver.push(path);
    }
  }
  for (const raw of (env.CLAUDE_CODE_PLUGIN_DIRS ?? "").split(delimiter)) {
    const path = raw.startsWith("~") ? join(home, raw.slice(1)) : raw;
    if (path === "" || !isAbsolute(path)) continue;
    const w = what(path);
    if (w === "folder") add({ kind: "plugin", name: basename(path), scope: "personal", path, shape: "folder" });
    else if (w === "link") link("plugin", "personal", path);
    else add({ kind: "plugin", name: basename(path), scope: "personal", path, shape: "folder", blocked: "it is named in a variable, but it is not a folder that could be read" });
  }
  return { pieces: [...pieces.values()], notices: [...notices], passedOver };
}

/** A plug-in's entry in the list of its marketplace: the host merges parts of it into the plug-in. */
function marketEntry(from: Obj, name: string): Obj | null {
  if (typeof from.installLocation !== "string" || !isAbsolute(from.installLocation)) return null;
  const at = from.installLocation;
  const j = readJson(/\.json$/i.test(at) ? at : join(at, ".claude-plugin", "marketplace.json"));
  const plugins = obj(j.value).plugins;
  const hit = Array.isArray(plugins) ? plugins.find((p) => isObj(p) && p.name === name) : undefined;
  return isObj(hit) ? hit : null;
}

/** The project folder and the folders above it, up to the one that holds `.git`. Outside a repository: only the project folder. */
function parents(project: string): string[] {
  const out: string[] = [];
  for (let d = project; ; d = dirname(d)) {
    out.push(d);
    if (what(join(d, ".git")) !== "none") return out;
    if (dirname(d) === d) return [project];
  }
}

/** Looks below the project for further `.claude` folders. Broad before deep, fetched packages last, and with a limit that is said aloud when it is hit. */
function nested(project: string, found: (dir: string) => void, isLink: (dir: string) => void, notice: (why: string) => void, config: string): void {
  const start = Date.now();
  const near = [project];
  const far: string[] = [];
  for (let i = 0, j = 0, n = 0; i < near.length || j < far.length; n++) {
    const dir = (i < near.length ? near[i++] : far[j++]) as string;
    if (n >= NESTED_FOLDERS || Date.now() - start > NESTED_MS) return notice("This project has very many folders. The search for skills in its sub-folders was ended early, so some may be missing here.");
    let list: Dirent[];
    try {
      list = readdirSync(dir, { withFileTypes: true });
    } catch {
      notice(`The folder ${JSON.stringify(dir)} could not be read.`);
      continue;
    }
    for (const e of list) {
      const path = join(dir, e.name);
      if (e.name === ".claude") {
        if (dir === project || samePath(path, config)) continue;
        if (e.isSymbolicLink()) isLink(path);
        else if (e.isDirectory()) found(path);
      } else if (e.isDirectory() && e.name !== ".git") (e.name === "node_modules" || far.length > 0 && j > 0 ? far : near).push(path);
    }
  }
}

/** A folder or file the person names. Here a link is followed: the person asked for that very place. */
export function givenPiece(path: string, isPublic: boolean): Piece | string {
  let real: string;
  try {
    real = realpathSync(resolve(path));
  } catch {
    return "There is no such folder or file.";
  }
  const base = { id: `given|${real.replaceAll("\\", "/")}`, name: basename(real), scope: "given" as const, path: real, publicSource: isPublic, on: true };
  if (statSync(real).isDirectory()) {
    const kind: PieceKind = what(join(real, ".claude-plugin")) !== "none" ? "plugin" : what(join(real, "SKILL.md")) !== "none" ? "skill" : "folder";
    return { ...base, kind, shape: "folder" };
  }
  if (/\.md$/i.test(real)) return { ...base, kind: basename(dirname(real)) === "agents" ? "agent" : "command", shape: "file" };
  if (/\.json$/i.test(real)) return { ...base, kind: "settings", shape: "file" };
  return "Name a folder, or a file that ends in .md or .json.";
}
