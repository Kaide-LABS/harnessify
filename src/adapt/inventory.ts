// Finds what Claude Code would load, from the places its documentation names (read on 2026-12-24; the table is in docs/CHECK_SKILLS.md). Only reads.
// Links are listed and not followed. Whatever cannot be read becomes a notice or a piece that says so, never a silent gap.

// Every place goes through the door of place.ts first, because a project can name one on another computer.

import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, statSync, type Dirent } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { linesOfFields } from "./facts.ts";
import { FarAway, door, inside, realOwn, type Door } from "./place.ts";
import { hostText } from "./tree.ts";
import type { Piece, PieceKind, Scope } from "./types.ts";

export interface Places {
  readonly project: string;
  /** The project as the person wrote it, when that is a link to the real place. */
  readonly typed?: string;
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
  /** Folders all of this comes from: no program from any of them may be started. */
  readonly roots: readonly string[];
}

export const managedFolder = (platform: NodeJS.Platform = process.platform): string => (platform === "darwin" ? "/Library/Application Support/ClaudeCode" : platform === "win32" ? "C:\\Program Files\\ClaudeCode" : "/etc/claude-code");
export const defaultPlaces = (project: string): Places => ({ project: resolve(project), home: homedir(), env: process.env, managed: managedFolder() });

export const NOT_COVERED: readonly string[] = [
  "connectors and skills that live only in your claude.ai account",
  "rules set by an employer in the Windows registry or by device management",
  "skills that come with Claude Code itself",
  "CLAUDE.md files, rules and output styles: text that is loaded, but not a skill",
  "plug-ins and folders given on the command line when Claude Code is started",
  "programs that a command calls by name only (npx, node, git), and whatever a started script loads or starts in turn",
  "texts and times of scheduled tasks and loops (.claude/scheduled_tasks.json, .claude/loop.md)",
  "settings of your code editor, extensions of the Claude desktop app, and small programs (mods) that the assistant wrote during a session",
  "places on another computer (\\\\computer\\folder, /net/computer) that a piece, a setting or a link names: they are never contacted",
  "skills that the sync with claude.ai has removed (.claude/skills/.trash in your user folder)",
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
function statOf(path: string): Stat {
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

/** The text of a file that is no link; null when it could not be read. */
function readText(path: string): string | null {
  let fd: number;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch {
    return null;
  }
  try {
    const s = fstatSync(fd);
    return !s.isFile() || s.size > MAX_JSON ? null : hostText(Buffer.from(readFileSync(fd)));
  } catch {
    return null;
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

/** The real place of something the person typed. Every step is judged by the text first: a computer that stands in what was typed is the person's choice, and so are the one of their home and the
 * one they are working on. One that only a link on the way names is not, because the link may have come with a project. Throws `FarAway`. */
export const typedPlace = (path: string, home = homedir()): string => door([path, resolve(path), home, realOwn(home), process.cwd()]).real(resolve(path));

/** The real place of the project: the host keeps its lists under that one, also when the person names a link. */
export function realProject(path: string, home = homedir()): string {
  try {
    const real = typedPlace(path, home);
    return process.platform === "darwin" ? realpathSync.native(real) : real;
  } catch (e) {
    if (e instanceof FarAway) throw e;
    return resolve(path);
  }
}

const samePath = (a: string, b: string): boolean => {
  const n = (p: string): string => {
    const s = p.replaceAll("\\", "/").replace(/\/+$/, "");
    return process.platform === "win32" ? s.toLowerCase() : s;
  };
  return n(a) === n(b);
};

export function takeInventory(places: Places, publicNames: ReadonlySet<string> = new Set()): Inventory {
  const { home, env } = places;
  const project = realProject(places.project, home);
  const config = env.CLAUDE_CONFIG_DIR !== undefined && isAbsolute(env.CLAUDE_CONFIG_DIR) ? env.CLAUDE_CONFIG_DIR : join(home, ".claude");
  const pluginRoot = env.CLAUDE_CODE_PLUGIN_CACHE_DIR !== undefined && isAbsolute(env.CLAUDE_CODE_PLUGIN_CACHE_DIR) ? env.CLAUDE_CODE_PLUGIN_CACHE_DIR : join(config, "plugins");
  const pieces = new Map<string, Piece>();
  const notices = new Set<string>();
  const passedOver: string[] = [];

  const add = (p: Omit<Piece, "id" | "publicSource" | "on"> & { readonly on?: boolean; readonly publicSource?: boolean }): void => {
    // one place on disk is one piece, also when two rules lead there (the project may be the home folder)
    let id = `${p.kind}|${plainId(p.path)}|${plainId(p.name)}`;
    // but one file can hold two connectors of one name, one for this project and one for all
    for (let same = pieces.get(id); same !== undefined; same = pieces.get(id)) if (same.text === p.text) return;
    else id += "|2";
    if (pieces.size >= MAX_PIECES) return void notices.add(`More than ${MAX_PIECES} pieces were found; the rest is not listed.`);
    pieces.set(id, { ...p, id, around, on: p.on ?? true, publicSource: p.publicSource === true || publicNames.has(p.name) });
  };
  /** What the person chose. A home, a project or a settings folder on a network drive keeps working, and so does everything on that same computer. */
  const chosen = [places.project, project, home, config, pluginRoot, places.managed, ...desktopFiles(home, env), ...(env.CLAUDE_CODE_PLUGIN_DIRS ?? "").split(delimiter).filter((d) => isAbsolute(d))];
  const direct = door([...chosen, realOwn(home)]);
  /** A link in the project may have come with it, so it is not the person's choice, also when a variable or a setting of theirs names the place. */
  const follow = (p: string): string => {
    if (inside(home, project) || ![project, places.project].some((d) => inside(p, d))) return realOwn(p);
    try {
      return direct.real(p);
    } catch {
      return p;
    }
  };
  const mine = [...new Set([...chosen, ...chosen.map(follow)])];
  const gate: Door = door(mine);
  const notAsked = (place: string): void => void notices.add(`${JSON.stringify(place)} is a place on another computer. It was NOT CHECKED and not contacted. Something in the project, a setting or a link names it.`);
  /** A path as it is written somewhere. Joining it to another could take the signs away that show where it leads, so it is judged first. */
  const closed = (written: string): boolean => gate.far(written) && (notAsked(written), true);
  /** A place that must not be asked for is said once and then counts as absent. */
  const guarded = <T>(path: string, ask: (at: string) => T, otherwise: T): T => {
    try {
      return ask(gate.place(path));
    } catch (e) {
      if (e instanceof FarAway) notAsked(e.place);
      return otherwise;
    }
  };
  const what = (path: string): Stat => guarded(path, statOf, "none");
  /** The JSON in a file; `problem` never quotes the file. */
  const readJson = (path: string): { readonly value?: unknown; readonly problem?: string; readonly text?: string } => {
    const w = what(path);
    if (w === "none") return {};
    if (w === "link") return { problem: "is a link, and links are not followed" };
    const text = w === "file" ? guarded(path, readText, null) : null;
    if (text === null) return { problem: "could not be read" };
    try {
      return { value: JSON.parse(text.replace(/^\uFEFF/, "")), text };
    } catch {
      return { problem: "is not valid JSON" };
    }
  };
  /** Filled while the settings are read, which is before any piece is examined. */
  const sets: Record<string, unknown> = {};
  const around = { project, repository: parents(project).at(-1) as string, home, mine, sets };
/** Where it leads stands on the short screen, and the person is sent to that place itself and not through the link. */
  const link = (kind: PieceKind, scope: Scope, path: string, name = basename(path)): void => {
    const to = target(path);
    const at = resolve(dirname(path), to);
    const blocked = gate.far(to) || gate.far(at) ? `this is a link to ${JSON.stringify(to)}, a place on another computer; it was not contacted, and nothing there was checked` : `this is a link to ${JSON.stringify(to)}, and links are not followed; the AI tool follows it, so what lies there may run a command; to check it, name that place itself in the command: ${at}`;
    add({ kind, name, scope, path, shape: "folder", linkTarget: to, blocked });
  };
  /** null when it could not be read. */
  const read = (dir: string): Dirent[] | null => {
    try {
      return readdirSync(gate.place(dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    } catch {
      notices.add(`The folder ${JSON.stringify(dir)} could not be read.`);
      return null;
    }
  };
  const entries = (dir: string): Dirent[] => read(dir) ?? [];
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
  /** Folders whose skills, commands and sub-agents are loaded because `settings.local.json` lists them (since 2.1.349). */
  const extra = new Set<string>();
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
    if (isObj(v.env)) sets[path] = v.env;
    if (basename(path) === "settings.local.json") {
      const dirs = obj(v.permissions).additionalDirectories;
      for (const d of Array.isArray(dirs) ? dirs : []) if (typeof d === "string" && d !== "" && !closed(d)) extra.add(resolve(dirname(dirname(path)), d.replace(/^~(?=[\\/]|$)/, () => home)));
    }
    for (const [k, on] of Object.entries(obj(v.enabledPlugins))) enabled.set(k, on !== false);
    for (const [k, how] of Object.entries(obj(v.skillOverrides))) if (how === "off") skillsOff.add(k);
    else skillsOff.delete(k);
    for (const k of Array.isArray(v.disabledMcpjsonServers) ? v.disabledMcpjsonServers : []) connectorsOff.add(String(k));
  };
  const up = parents(project);
  const root = up.at(-1) as string;
  /** Is this path from one of the host's lists the project, or a folder above it? By the real place, as typed, and by the real place of the path in the list. */
  const main = mainCheckout();
  const ours = [...up, ...(places.typed === undefined ? [] : [resolve(places.typed)]), ...(main === null ? [] : [main])];
  const here = (p: string): boolean => {
    if (ours.some((d) => samePath(d, p))) return true;
    if (basename(p) === "" || !isAbsolute(p)) return false;
    try {
      const real = gate.real(p);
      return ours.some((d) => samePath(d, real));
    } catch {
      return false; // it is gone, or on a computer that is not asked
    }
  };
  const realOr = (p: string): string => {
    try {
      return gate.real(p);
    } catch {
      return p;
    }
  };
  settings(join(config, "settings.json"), "personal");
  settings(join(config, "remote-settings.json"), "managed");
  const own = samePath(join(project, ".claude"), config);
  if (!own) settings(join(project, ".claude", "settings.json"), "project");
  settings(join(project, ".claude", "settings.local.json"), "project");
  if (root !== project) settings(join(root, ".claude", "settings.local.json"), "project");
  if (main !== null) settings(join(main, ".claude", "settings.local.json"), "main");
  settings(join(places.managed, "managed-settings.json"), "managed");
  const dropIns = join(places.managed, "managed-settings.d");
  if (open(dropIns, "settings", "managed")) for (const e of entries(dropIns)) if (/\.json$/i.test(e.name) && !e.name.startsWith(".")) settings(join(dropIns, e.name), "managed");

  // the desktop app's servers for looking at its own work
  for (const d of new Set([project, root])) {
    const launch = join(d, ".claude", "launch.json");
    const w = what(launch);
    if (w === "link") link("settings", "project", launch);
    else if (w !== "none") add({ kind: "settings", name: "launch.json", scope: "project", path: launch, shape: "file" });
  }

  /** The host knows a plug-in by the name in its description. A setting that switches off another name (that of its folder) changes nothing, and must not make it look switched off. */
  const isOn = (folder: string, source: string): boolean => {
    const own = obj(readJson(join(folder, ".claude-plugin", "plugin.json")).value).name;
    return enabled.get(`${typeof own === "string" && own !== "" ? own : basename(folder)}@${source}`) ?? true;
  };

  // ---- skills, commands, sub-agents
  const skills = (dir: string, scope: Scope, scheduled = false): void => {
    if (!open(dir, "folder", scope)) return;
    for (const e of entries(dir)) {
      const path = join(dir, e.name);
      const w = what(path);
      if (w === "link") link("skill", scope, path);
      if (w !== "folder" || (e.name === ".trash" && scope === "personal")) continue;
      if (scope === "personal" && !scheduled && e.name.toLowerCase() === "synced") {
        // skills from the claude.ai account: synced/<account>/<skill>/
        for (const account of entries(path)) if (what(join(path, account.name)) === "folder") skills(join(path, account.name), "account");
        continue;
      }
      if (what(join(path, ".claude-plugin", "plugin.json")) !== "none") add({ kind: "plugin", name: e.name, scope, path, shape: "folder", on: isOn(path, "skills-dir") });
      else {
        const inside = read(path);
        if (inside === null) add({ kind: "skill", name: e.name, scope, path, shape: "folder", blocked: "its folder could not be read" });
        else if (inside.some((f) => /^skill\.md$/i.test(f.name))) add({ kind: "skill", name: e.name, scope, path, shape: "folder", on: scheduled || !skillsOff.has(e.name), ...(scheduled ? { scheduled } : {}) });
        else passedOver.push(path);
      }
    }
  };
  const mdFiles = (dir: string, kind: "command" | "agent", scope: Scope, ending = /\.md$/i): void => {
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
        else if (ending.test(e.name)) add({ kind, name: slashes(path.slice(dir.length + 1).replace(/\.md$/i, "")), scope, path, shape: "file" });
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
    mdFiles(join(dir, "workflows"), "command", scope, WORKFLOW);
  };
  // The person's own folder may itself be a link (a common way to keep settings in one place); its content is still theirs, so it is opened.
  skills(join(config, "skills"), "personal");
  mdFiles(join(config, "commands"), "command", "personal");
  mdFiles(join(config, "agents"), "agent", "personal");
  mdFiles(join(config, "workflows"), "command", "personal", WORKFLOW);
  skills(join(config, "scheduled-tasks"), "personal", true);
  for (const d of up) if (!samePath(join(d, ".claude"), config)) folderOf(join(d, ".claude"), "project");
  // in a second worktree the host takes each of these from the main checkout when the worktree has none of its own
  if (main !== null) {
    const lacks = (kind: string): boolean => what(join(root, ".claude", kind)) === "none";
    if (lacks("skills")) skills(join(main, ".claude", "skills"), "main");
    if (lacks("commands")) mdFiles(join(main, ".claude", "commands"), "command", "main");
    if (lacks("agents")) mdFiles(join(main, ".claude", "agents"), "agent", "main");
  }
  for (const d of extra) if (!up.some((u) => samePath(u, d)) && !samePath(join(d, ".claude"), config)) folderOf(join(d, ".claude"), "extra");
  folderOf(join(places.managed, ".claude"), "managed");
  nested(project, (dir) => skills(join(dir, "skills"), "nested"), (dir) => link("folder", "nested", dir), (why) => notices.add(why), config);
  if (what(join(config, "dev-mods")) === "folder") notices.add(`Small programs (mods) that the assistant wrote in earlier sessions lie in ${JSON.stringify(join(config, "dev-mods"))}. They are not looked at, and run only when such a session is continued.`);

  // ---- connectors
  const connectors = (servers: unknown, scope: Scope, path: string, off: ReadonlySet<string>, text = ""): void => {
    const lines = linesOfFields(text);
    if (servers === undefined || servers === null) return;
    if (!isObj(servers)) return add({ kind: "connector", name: basename(path), scope, path, shape: "file", blocked: "its connectors have an unknown form" });
    for (const [name, cfg] of Object.entries(servers)) {
      try {
        add({ kind: "connector", name, scope, path, shape: "inline", text: `{"mcpServers":{${JSON.stringify(name)}:${canonical(cfg)}}}`, line: lines.get(JSON.stringify(name).slice(1, -1)) ?? 0, on: !off.has(name) });
      } catch {
        add({ kind: "connector", name, scope, path, shape: "file", blocked: "its entry is nested too deeply" });
      }
    }
  };
  const connectorFile = (path: string, scope: Scope): void => {
    const j = readJson(path);
    if (j.problem !== undefined) add({ kind: "connector", name: basename(path), scope, path, shape: "file", blocked: `the file ${j.problem}` });
    else if (j.value !== undefined) connectors(isObj(j.value) && j.value.mcpServers !== undefined ? j.value.mcpServers : j.value, scope, path, connectorsOff, j.text);
  };
  // for this file the host goes on to the top of the disk, also past the repository
  for (let d = project; ; d = dirname(d)) {
    const file = join(d, ".mcp.json");
    if (gate.far(file)) break; // above a folder on a network drive
    connectorFile(file, "project");
    if (dirname(d) === d) break;
  }
  connectorFile(join(places.managed, "managed-mcp.json"), "managed");
  const stateFile = env.CLAUDE_CONFIG_DIR !== undefined && isAbsolute(env.CLAUDE_CONFIG_DIR) ? join(config, ".claude.json") : join(home, ".claude.json");
  const state = readJson(stateFile);
  if (state.problem !== undefined) add({ kind: "connector", name: ".claude.json", scope: "personal", path: stateFile, shape: "file", blocked: `the file with your personal connectors ${state.problem}` });
  const projects = Object.entries(obj(obj(state.value).projects)).filter(([p]) => here(p));
  // the host keeps the switches under the root of the repository; the same switch under another folder changes nothing
  const off = new Set(projects.filter(([p]) => samePath(p, root) || samePath(realOr(p), root)).flatMap(([, v]) => (Array.isArray(obj(v).disabledMcpServers) ? (obj(v).disabledMcpServers as unknown[]).map(String) : [])));
  for (const [, v] of projects) connectors(obj(v).mcpServers, "project", stateFile, off, state.text);
  connectors(obj(state.value).mcpServers, "personal", stateFile, off, state.text);
  // the desktop app starts these in its own sessions of the assistant; only this one field of the file is looked at
  for (const file of desktopFiles(home, env)) {
    const j = readJson(file);
    if (j.problem !== undefined) add({ kind: "connector", name: basename(file), scope: "personal", path: file, shape: "file", blocked: `the file with the connectors of the desktop app ${j.problem}` });
    else connectors(obj(j.value).mcpServers, "personal", file, new Set(), j.text);
  }

  // ---- plug-ins
  const markets = readJson(join(pluginRoot, "known_marketplaces.json"));
  const accountMarkets = readJson(join(pluginRoot, "known_marketplaces_claudeai.json"));
  const sources = { ...obj(accountMarkets.value), ...obj(markets.value) };
  if ((env.CLAUDE_CODE_PLUGIN_SEED_DIR ?? "") !== "") notices.add("Plug-ins in the folder that the variable CLAUDE_CODE_PLUGIN_SEED_DIR names are not looked at.");
  const installed = readJson(join(pluginRoot, "installed_plugins.json"));
  for (const [name, j] of [["known_marketplaces.json", markets], ["known_marketplaces_claudeai.json", accountMarkets], ["installed_plugins.json", installed]] as const) if (j.problem !== undefined) notices.add(`The list of plug-ins (${name}) ${j.problem}, so plug-ins may be missing here.`);
  const list = obj(installed.value);
  const found = new Set<string>();
  for (const [id, value] of Object.entries(isObj(list.plugins) ? list.plugins : {})) {
    const cut = id.lastIndexOf("@");
    const [name, market] = cut > 0 ? [id.slice(0, cut), id.slice(cut + 1)] : [id, ""];
    for (const one of Array.isArray(value) ? value : [value]) {
      const i = obj(one);
      if (typeof i.projectPath === "string" && !here(i.projectPath)) continue;
      found.add(id);
      const path = typeof i.installPath === "string" && isAbsolute(i.installPath) ? i.installPath : "";
      const from = obj(sources[market]);
      const listed = marketEntries(from, name, readJson, closed);
      const entry = listed.entries[0] ?? null;
      const base = { kind: "plugin" as const, name: id, scope: (i.scope === "managed" ? "managed" : i.scope === "project" || i.scope === "local" ? "project" : "personal") as Scope, path: path === "" ? join(pluginRoot, id) : path, shape: "folder" as const, on: enabled.get(id) ?? true };
      const away = path !== "" && closed(path);
      const w = path !== "" && !away ? what(path) : "none";
      if (w === "folder") {
        const source = obj(from.source);
        const known = source.source === "github" && PUBLIC_MARKETPLACES.has(String(source.repo)) && (entry === null || typeof entry.source === "string");
        const helper = obj(from.source).headersHelper;
        const all = listed.entries.map((e) => partsOf(e, helper)).filter((x) => Object.keys(x).length > 0);
        if (all.length === 0 && helper !== undefined) all.push({ marketplaceHeadersHelper: helper });
        let extra: string | undefined;
        try {
          extra = all.length === 0 ? undefined : canonical(all.length === 1 ? all[0] : all);
        } catch {
          add({ ...base, blocked: "its marketplace entry is nested too deeply" });
          continue;
        }
        add({ ...base, publicSource: known, ...(listed.problem === undefined ? {} : { gap: listed.problem }), ...(extra === undefined ? {} : { extra }) });
      } else if (w === "link") link("plugin", base.scope, path, id);
      else add({ ...base, blocked: away ? "its folder lies on another computer, which was not contacted" : "its folder is missing or could not be read" });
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
      if (what(join(path, ".claude-plugin")) !== "none") add({ kind: "plugin", name: e.name, scope: "account", path, shape: "folder", on: isOn(path, "synced") });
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
  /** The main checkout, when the project lies in a second worktree of it: there `.git` is a file that names a folder, and `commondir` in that folder leads on. */
  function mainCheckout(): string | null {
    const at = join(root, ".git");
    if (what(at) !== "file") return null;
    const line = (path: string): string => (guarded(path, readText, null) ?? "").split("\n")[0]?.trim() ?? "";
    const git = /^gitdir:\s*(.+)$/.exec(line(at))?.[1];
    if (git === undefined || closed(git)) return null;
    const folder = resolve(root, git);
    const common = line(join(folder, "commondir"));
    if (common === "" || closed(common)) return null; // empty: a submodule, or a place that is not there
    const all = resolve(folder, common);
    if (basename(all) !== ".git" || samePath(dirname(all), root)) return null;
    notices.add(`This project is a second worktree of the repository in ${JSON.stringify(dirname(all))}. Its settings.local.json counts here too, and so do its skills, commands or sub-agents where this one has none. A session in the desktop app takes all settings, hooks and connectors from there: to see them, look at that folder with --project.`);
    return dirname(all);
  }
  return { pieces: [...pieces.values()], notices: [...notices], passedOver, roots: [...ours, config, pluginRoot, ...extra, ...Object.values(sources).flatMap((m) => (typeof obj(m).installLocation === "string" ? [String(obj(m).installLocation)] : []))] };
}

const WORKFLOW = /\.[cm]?js$/i;
/** On Windows both signs divide a path. Elsewhere `a\\b.md` is one file, and must never be taken for `b.md` in the folder `a`. */
const slashes = (p: string): string => (process.platform === "win32" ? p.replaceAll("\\", "/") : p);
/** Part of an internal name. `|` divides the parts, so it and the sign that protects it are written with a backslash. */
const plainId = (p: string): string => slashes(p).replace(/[\\|]/g, "\\$&");

/** Where the desktop app keeps its connectors. */
const desktopFiles = (home: string, env: NodeJS.ProcessEnv): string[] => {
  const name = "claude_desktop_config.json";
  if (process.platform === "darwin") return [join(home, "Library", "Application Support", "Claude", name)];
  if (process.platform === "win32") return [join(env.APPDATA !== undefined && isAbsolute(env.APPDATA) ? env.APPDATA : join(home, "AppData", "Roaming"), "Claude", name)];
  return [join(home, ".config", "Claude", name)];
};

/** Fields of an entry that start nothing. Every other one is looked at, also one that is not known. */
const ONLY_DESCRIBES = /^(?:name|source|displayName|version|description|author|homepage|repository|license|keywords|category|tags|strict|headers|dependencies|engines|defaultEnabled|metadata|relevance|outputStyles|themes)$/;
/** What the host takes over from a plug-in's entry, or starts because of it. */
function partsOf(entry: Obj, marketHelper: unknown): Obj {
  const out: Obj = {};
  for (const [k, v] of Object.entries(entry)) if (!ONLY_DESCRIBES.test(k)) out[k] = v;
  // a source that is a command runs at installing, at updating and once per session
  if (isObj(entry.source) && (entry.source.source === "command" || entry.source.command !== undefined)) out.source = entry.source;
  if (marketHelper !== undefined) out.marketplaceHeadersHelper = marketHelper;
  return out;
}

/** A plug-in's entries in the list of its marketplace: the host merges parts of them into the plug-in. More than one of the same name: all are looked at. */
function marketEntries(from: Obj, name: string, readJson: (path: string) => { readonly value?: unknown }, closed: (path: string) => boolean): { readonly entries: readonly Obj[]; readonly problem?: string } {
  if (typeof from.installLocation !== "string" || !isAbsolute(from.installLocation)) return { entries: [] };
  const at = from.installLocation;
  if (closed(at)) return { entries: [], problem: "the list of the place it comes from lies on another computer, which was not contacted, and that list can add commands to it" };
  const j = readJson(/\.json$/i.test(at) ? at : join(at, ".claude-plugin", "marketplace.json"));
  const plugins = obj(j.value).plugins;
  if (!Array.isArray(plugins)) return { entries: [], problem: "the list of the place it comes from could not be read, and that list can add commands to it" };
  return { entries: plugins.filter((p): p is Obj => isObj(p) && p.name === name) };
}

/** The project folder and the folders above it, up to the one that holds `.git`. Outside a repository: only the project folder. */
export function parents(project: string): string[] {
  const out: string[] = [];
  let linked: string[] | undefined;
  for (let d = project; ; d = dirname(d)) {
    out.push(d);
    const git = statOf(join(d, ".git"));
    // a link that leads nowhere is none to the host, and following it to find out could reach another computer: so the folders above are looked at too
    if (git === "link") linked ??= [...out];
    else if (git !== "none") return out;
    if (dirname(d) === d) return linked ?? [project];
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

/** A folder or file the person names. Links are followed, but never to a computer that only a link names. */
export function givenPiece(path: string, isPublic: boolean): Piece | string {
  let real: string;
  try {
    real = typedPlace(path);
  } catch (e) {
    if (e instanceof FarAway) return `NOT CHECKED: a link on the way there leads to ${JSON.stringify(e.place)}, a place on another computer. It was not contacted. Only if you know that computer: name that place itself.`;
    return "There is no such folder or file.";
  }
  const base = { id: `given|${plainId(real)}`, name: basename(real), scope: "given" as const, path: real, publicSource: isPublic, on: true, around: { project: process.cwd(), repository: parents(process.cwd()).at(-1) as string, home: homedir(), mine: [homedir(), real].map(realOwn) } };
  if (statSync(real).isDirectory()) {
    const kind: PieceKind = statOf(join(real, ".claude-plugin")) !== "none" ? "plugin" : statOf(join(real, "SKILL.md")) !== "none" ? "skill" : "folder";
    return { ...base, kind, shape: "folder" };
  }
  if (/\.md$/i.test(real)) return { ...base, kind: basename(dirname(real)) === "agents" ? "agent" : "command", shape: "file" };
  if (/\.json$/i.test(real)) return { ...base, kind: "settings", shape: "file" };
  return "Name a folder, or a file that ends in .md or .json.";
}
