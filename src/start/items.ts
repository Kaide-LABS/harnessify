// The items an agent loads at the start of a session, built from the shared inventory of src/adapt/inventory.ts. Added here: the parts of plug-ins, instruction files
// (the inventory leaves both out) and sizes. Places and rules as documented by Claude Code, read on 2026-12-25. Only names and lengths leave this file.

import { closeSync, constants, fstatSync, openSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, matchesGlob, resolve, sep } from "node:path";
import { parseHeader, splitHeader, type Yaml } from "../adapt/header.ts";
import { takeInventory, type Places } from "../adapt/inventory.ts";
import type { Piece } from "../adapt/types.ts";
import { serverKey, tag } from "./names.ts";
import { configFolder } from "./records.ts";

export type ItemKind = "connector" | "mcp" | "skill" | "command" | "subagent" | "instructions";
export type Changeable = "setting" | "plug-in only" | "account only" | "report only" | "no";
export interface Item {
  /** How the session records name it, or null when they do not show it. `s:*:name` stands for a skill that is listed with some prefix. */
  readonly key: string | null;
  readonly kind: ItemKind;
  readonly name: string;
  readonly scope: string;
  readonly changeable: Changeable;
  /** Characters loaded for it; null when nobody can say. */
  readonly chars: number | null;
  readonly basis: "transcript" | "disk" | "unknown";
}
export interface Loaded {
  readonly items: readonly Item[];
  /** Servers that the settings switch off now, though an earlier session still had them. */
  readonly isOff: (key: string) => boolean;
  readonly notices: readonly string[];
}

const MAX_TEXT = 4 * 1024 * 1024; // the host skips an instruction file above this size
const MAX_ITEMS = 2000;
const LISTED = 1536;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

/** The text of an ordinary file. A link is followed, as the host does; a pipe or device is not opened. */
function read(path: string, max = MAX_TEXT): string | null {
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    const s = fstatSync(fd);
    return s.isFile() && s.size <= max ? readFileSync(fd, "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
function json(path: string): unknown {
  try {
    return JSON.parse(read(path, 64 * 1024 * 1024) ?? "null");
  } catch {
    return null;
  }
}
const entries = (dir: string): string[] => {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
};
const isFolder = (p: string): boolean => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};
const real = (p: string): string => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};
/** Markdown files below a folder, as paths from there. */
function markdown(dir: string, depth = 0): string[] {
  return depth > 16 ? [] : entries(dir).flatMap((n) => (isFolder(join(dir, n)) ? markdown(join(dir, n), depth + 1).map((f) => `${n}/${f}`) : /\.md$/i.test(n) ? [n] : []));
}

/** Header and body of a skill, command or subagent; null when the header cannot be understood. */
function parts(path: string): { readonly header: Record<string, Yaml>; readonly body: string } | null {
  const t = read(path);
  if (t === null) return null;
  try {
    const s = splitHeader(t);
    return s === null ? { header: {}, body: t } : { header: parseHeader(s.header), body: s.body };
  } catch {
    return null;
  }
}
const str = (v: Yaml | undefined): string => (typeof v === "string" ? v : "");
/** What the model sees of a skill before it is called: its name and its description. */
function listed(path: string, name: string): number | null {
  const p = parts(path);
  if (p === null) return null;
  if (/^(?:true|yes|on)$/i.test(str(p.header["disable-model-invocation"]))) return 0;
  const about = str(p.header.description) || (p.body.trim().split(/\n\s*\n/, 1)[0] ?? "");
  const when = str(p.header.when_to_use);
  return 5 + name.length + Math.min(LISTED, about.length + (when === "" ? 0 : when.length + 1));
}
const disk = (chars: number | null): Pick<Item, "chars" | "basis"> => ({ chars, basis: chars === null ? "unknown" : "disk" });
const skillFile = (dir: string): string => join(dir, entries(dir).find((f) => /^skill\.md$/i.test(f)) ?? "SKILL.md");
const commandName = (rel: string): string => rel.replace(/\.md$/i, "").replaceAll("/", ":");

interface Settings {
  readonly skills: Map<string, string>;
  readonly excludes: string[];
  readonly memory: boolean;
  readonly instructionFiles: string;
  readonly serversOff: ReadonlySet<string>;
  readonly connectorsOff: boolean;
}
function settingsOf(pieces: readonly Piece[], places: Places): Settings {
  const { env, project } = places;
  const skills = new Map<string, string>();
  const excludes: string[] = [];
  let memory = true;
  let instructionFiles = "claude-md-or-agents-md";
  const serversOff = new Set<string>();
  let connectorsOff = /^(?:0|false)$/i.test(env.ENABLE_CLAUDEAI_MCP_SERVERS ?? "");
  // what the person switched off on the /mcp screen for this project
  const state = obj(json(env.CLAUDE_CONFIG_DIR !== undefined && isAbsolute(env.CLAUDE_CONFIG_DIR) ? join(configFolder(places), ".claude.json") : join(places.home, ".claude.json")));
  for (const [path, v] of Object.entries(obj(state.projects))) if (isAbsolute(path) && real(path) === real(project)) for (const s of Array.isArray(obj(v).disabledMcpServers) ? (obj(v).disabledMcpServers as unknown[]) : []) serversOff.add(serverKey(String(s)));
  // in the order in which the inventory read them: the later file counts
  for (const p of pieces) if (p.kind === "settings" && p.blocked === undefined) {
    const v = obj(json(p.path));
    for (const [k, how] of Object.entries(obj(v.skillOverrides))) skills.set(k, String(how));
    for (const x of Array.isArray(v.claudeMdExcludes) ? v.claudeMdExcludes : []) if (String(x).length <= 300 && String(x).split("*").length <= 10) excludes.push(String(x));
    if (typeof v.disableClaudeAiConnectors === "boolean") connectorsOff = v.disableClaudeAiConnectors;
    // the host checks this list in the person's and the organisation's settings only
    if (p.scope !== "project") for (const x of Array.isArray(v.deniedMcpServers) ? v.deniedMcpServers : []) if (typeof obj(x).serverName === "string") serversOff.add(serverKey(obj(x).serverName as string));
    if (typeof v.autoMemoryEnabled === "boolean") memory = v.autoMemoryEnabled;
    if (p.scope !== "project") for (const id of ["agents-md@builtin", "cc-plugin-agents-md@builtin"]) {
      const how = obj(obj(obj(v.pluginConfigs)[id]).options).instructionFiles;
      if (typeof how === "string") instructionFiles = how;
    }
  }
  return { skills, excludes, memory: memory && !/^(?:1|true)$/i.test(env.CLAUDE_CODE_DISABLE_AUTO_MEMORY ?? ""), instructionFiles, serversOff, connectorsOff };
}

const RANK: Record<string, number> = { managed: 0, personal: 1, project: 2 };
const SERVER_RANK: Record<string, number> = { managed: 0, project: 1, personal: 2 };

export function loadedItems(places: Places): Loaded {
  const inventory = takeInventory(places);
  const settings = settingsOf(inventory.pieces, places);
  const items: Item[] = [];
  const notices: string[] = [];
  let off = 0;
  let onDemand = 0;
  let elsewhere = 0;
  let unread = inventory.notices.length;

  const taken = new Set<string>();
  /** The host loads one of several with the same name. */
  const once = (group: string, name: string): boolean => {
    const id = `${group}\n${name}`;
    return taken.has(id) ? false : (taken.add(id), true);
  };
  const server = (name: string, scope: string, changeable: Changeable): void => {
    if (settings.serversOff.has(serverKey(name))) off++;
    else if (once("mcp", name)) items.push({ key: `m:${serverKey(name)}`, kind: "mcp", name, scope, changeable, chars: null, basis: "unknown" });
  };
  const ranked = (kind: Piece["kind"], rank: Record<string, number>): Piece[] => inventory.pieces.filter((p) => p.kind === kind).map((p, i) => [p, i] as const).sort(([a, i], [b, j]) => (rank[a.scope] ?? 9) - (rank[b.scope] ?? 9) || i - j).map(([p]) => p);
  const wanted = (p: Piece): boolean => {
    // run by the desktop app at set times, or loaded in its own sessions only; the records show it when a session here did have them
    if (p.scheduled === true || (p.kind === "connector" && basename(p.path) === "claude_desktop_config.json")) elsewhere++;
    else if (!p.on) off++;
    else if (p.scope === "nested") onDemand++;
    else return true;
    return false;
  };

  const connectors = ranked("connector", SERVER_RANK);
  // a managed list of servers replaces all others
  const managedOnly = connectors.some((p) => p.scope === "managed");
  for (const p of connectors) {
    if (!wanted(p)) continue;
    if (p.blocked !== undefined) unread++;
    else if (managedOnly && p.scope !== "managed") off++;
    else server(p.name, p.scope, p.scope === "managed" ? "no" : "setting");
  }

  for (const p of ranked("skill", RANK)) {
    if (!wanted(p)) continue;
    const at = skillFile(p.path);
    // a linked skill is loaded by the host, unless the link leads nowhere
    if (p.linkTarget !== undefined && read(at) === null) {
      unread++;
      continue;
    }
    const synced = p.scope === "account";
    if (!synced && !once("skill", p.name)) continue;
    const how = settings.skills.get(p.name);
    const chars = how === "user-invocable-only" ? 0 : how === "name-only" ? 3 + p.name.length : listed(at, p.name);
    items.push({ key: synced ? `s:*:${tag(p.name)}` : `s:${tag(p.name)}`, kind: "skill", name: p.name, scope: p.scope, changeable: p.scope === "managed" ? "no" : "setting", ...disk(chars) });
  }
  for (const p of ranked("command", RANK)) {
    // a workflow is started like a command; the documentation does not say what of it the model sees at the start
    const workflow = !/\.md$/i.test(p.path);
    const name = commandName(workflow ? p.name.replace(/\.[cm]?js$/i, "") : p.name);
    if (!wanted(p)) continue;
    if (p.linkTarget !== undefined && read(p.path) === null) unread++;
    else if (once("skill", name)) items.push({ key: `s:${tag(name)}`, kind: "command", name, scope: p.scope, changeable: "report only", ...disk(settings.skills.get(name) === "off" ? 0 : workflow ? null : listed(p.path, name)) });
  }
  const agent = (path: string, fallback: string, prefix: string, scope: string, changeable: Changeable): void => {
    const p = parts(path);
    const name = prefix + (str(p?.header.name) || fallback);
    if (once("agent", name)) items.push({ key: `a:${tag(name)}`, kind: "subagent", name, scope, changeable, ...disk(p === null ? null : 5 + name.length + str(p.header.description).length) });
  };
  for (const p of ranked("agent", { managed: 0, project: 1, personal: 2 })) {
    if (!wanted(p)) continue;
    if (p.linkTarget !== undefined && read(p.path) === null) unread++;
    else agent(p.path, basename(p.name), "", p.scope, "report only");
  }
  for (const p of inventory.pieces) {
    if (p.kind === "folder" && p.scope !== "nested" && p.linkTarget !== undefined) unread++;
    if (p.kind !== "plugin" || !wanted(p)) continue;
    if (p.blocked !== undefined) unread++;
    else plugin(p);
  }

  function plugin(p: Piece): void {
    const own = obj(json(join(p.path, ".claude-plugin", "plugin.json")));
    const name = typeof own.name === "string" && own.name !== "" ? own.name : (p.name.split("@", 1)[0] as string);
    const only: Changeable = p.scope === "managed" ? "no" : "plug-in only";
    const skills = join(p.path, "skills");
    for (const s of entries(skills)) {
      const at = skillFile(join(skills, s));
      if (isFolder(join(skills, s)) && read(at) !== null) items.push({ key: `s:${tag(`${name}:${s}`)}`, kind: "skill", name: `${name}:${s}`, scope: "plugin", changeable: only, ...disk(listed(at, `${name}:${s}`)) });
    }
    for (const f of markdown(join(p.path, "commands"))) {
      const full = `${name}:${commandName(f)}`;
      if (!items.some((i) => i.key === `s:${tag(full)}`)) items.push({ key: `s:${tag(full)}`, kind: "command", name: full, scope: "plugin", changeable: only, ...disk(listed(join(p.path, "commands", f), full)) });
    }
    for (const f of markdown(join(p.path, "agents"))) agent(join(p.path, "agents", f), basename(f).replace(/\.md$/i, ""), `${name}:`, "plugin", only);
    let extra: unknown = null;
    try {
      extra = JSON.parse(p.extra ?? "null");
    } catch {
      /* the inventory made this text itself */
    }
    const lists = [json(join(p.path, ".mcp.json")), own.mcpServers, ...(Array.isArray(extra) ? extra : [extra]).map((e) => obj(e).mcpServers)].flatMap((v) => (Array.isArray(v) ? v : [v])).map((v) => (typeof v === "string" && !isAbsolute(v) && !v.split(/[\\/]/).includes("..") ? json(join(p.path, v)) : v));
    for (const l of lists) for (const s of Object.keys(obj(obj(l).mcpServers ?? l))) server(`plugin:${name}:${s}`, "plugin", only);
  }

  for (const i of instructions(places, settings, () => unread++)) items.push(i);

  if (off > 0) notices.push(`${off} more ${off === 1 ? "item is" : "items are"} switched off or replaced and not loaded.`);
  if (onDemand > 0) notices.push(`${onDemand} more ${onDemand === 1 ? "item lies" : "items lie"} in sub-folders and ${onDemand === 1 ? "loads" : "load"} only when work goes on there.`);
  if (elsewhere > 0) notices.push(`${elsewhere} more ${elsewhere === 1 ? "item belongs" : "items belong"} to the desktop app and ${elsewhere === 1 ? "is" : "are"} not loaded by other sessions.`);
  if (unread > 0) notices.push(`${unread} ${unread === 1 ? "place" : "places"} could not be looked at in full, so something may be missing here. For the list: adapt check-skills --details.`);
  if (items.length > MAX_ITEMS) notices.push(`Only the first ${MAX_ITEMS} items are listed.`);
  return { items: items.slice(0, MAX_ITEMS), notices, isOff: (key) => key.startsWith("m:") && (settings.serversOff.has(key.slice(2)) || (settings.connectorsOff && key.startsWith("m:claude_ai_"))) };
}

// ---- instruction files -----------------------------------------------------------------------------------------------

const MAX_IMPORTS = 200;
/**
 * One pass over the lines. `length` is what the host loads: comments for people are cut out, but not inside code. `prose` is the text outside code, where an
 * import counts. Written by hand, because patterns for this take quadratic time on a hostile file.
 */
function split(t: string): { readonly length: number; readonly prose: string } {
  let length = t.length;
  let fence = "";
  const prose: string[] = [];
  let end = -1; // where an open comment ends
  for (let at = 0; at < t.length; ) {
    const nl = t.indexOf("\n", at);
    const next = nl === -1 ? t.length : nl + 1;
    const line = t.slice(at, next);
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1] ?? "";
    if (fence !== "") {
      if (mark.startsWith(fence)) fence = "";
    } else if (mark !== "") fence = mark;
    else if (/^[ \t]*<!--/.test(line) && end !== Infinity) {
      end = t.indexOf("-->", at);
      if (end !== -1) {
        // the comment and the rest of its last line, when nothing else stands there
        let stop = end + 3;
        while (t[stop] === " " || t[stop] === "\t") stop++;
        if (t[stop] === "\n") stop++;
        length -= stop - at;
        at = stop;
        continue;
      }
      end = Infinity; // no comment is closed from here on
      prose.push(line);
    } else prose.push(withoutSpans(line));
    at = next;
  }
  return { length, prose: prose.join("") };
}
function withoutSpans(line: string): string {
  if (!line.includes("`") || line.length > 10_000) return line;
  const parts = line.split(/(`+)/);
  let out = "";
  for (let i = 0; i < parts.length; i++) {
    const close = i % 2 === 1 ? parts.indexOf(parts[i] as string, i + 2) : -1;
    if (close !== -1) i = close;
    else out += parts[i] as string;
  }
  return out;
}

function instructions(places: Places, settings: Settings, unread: () => void): Item[] {
  const { project, home } = places;
  const config = configFolder(places);
  const out: Item[] = [];
  const done = new Set<string>();
  const excluded = (path: string): boolean => settings.excludes.some((g) => [path, real(path)].some((p) => p === g || matchesGlob(p.replaceAll("\\", "/"), g.replaceAll("\\", "/"))));
  const inside = (path: string, dir: string): boolean => real(path) === real(dir) || real(path).startsWith(real(dir) + sep);

  /** One file and what it imports, up to four steps away. A project's import from outside needs the person's approval, so it is only noted. */
  const add = (path: string, scope: string, step = 0): boolean => {
    const id = real(path);
    if (done.has(id) || (scope !== "managed" && excluded(path))) return false;
    const t = read(path);
    if (t === null) return false;
    let header: Record<string, Yaml> = {};
    let body = t;
    if (scope.endsWith("rule")) {
      const p = parts(path);
      if (p !== null) ({ header, body } = p);
      if (header.paths !== undefined && header.paths !== null) return false; // loads only with matching files
    }
    done.add(id);
    const plainScope = scope.replace(" rule", "");
    const text = split(body);
    out.push({ key: null, kind: "instructions", name: basename(path), scope: plainScope, changeable: plainScope === "managed" ? "no" : "report only", chars: text.length, basis: "disk" });
    if (step < 4) {
      let imports = 0;
      for (const m of text.prose.matchAll(/(?<=^|\s)@((?:\\ |[^\s\\]){1,1000})/g)) {
        if (++imports > MAX_IMPORTS) break;
        const to = (m[1] as string).replaceAll("\\ ", " ");
        const target = to.startsWith("~/") ? join(home, to.slice(2)) : isAbsolute(to) ? to : resolve(dirname(path), to);
        // most words with an @ are names of people or packages
        if (read(target) === null) continue;
        if (plainScope === "project" && !inside(target, project)) unread();
        else add(target, plainScope, step + 1);
      }
    }
    return true;
  };
  const rules = (dir: string, scope: string): void => markdown(dir).forEach((f) => add(join(dir, f), `${scope} rule`));

  add(join(places.managed, "CLAUDE.md"), "managed");
  if (settings.instructionFiles !== "managed-only") {
    add(join(config, "CLAUDE.md"), "personal");
    rules(join(config, "rules"), "personal");
    const up: string[] = [];
    // the root of the disk is skipped, as the host does
    for (let d = project; dirname(d) !== d; d = dirname(d)) up.unshift(d);
    const own = (d: string): string[] => ["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"].map((f) => join(d, ...f.split("/")));
    const isConfig = (f: string): boolean => real(f) === real(join(config, "CLAUDE.md"));
    const has = up.some((d) => own(d).some((f) => !isConfig(f) && read(f) !== null));
    const both = settings.instructionFiles === "claude-md-and-agents-md";
    for (const d of up) {
      for (const f of own(d)) add(f, "project");
      if (both || (!has && settings.instructionFiles !== "claude-md")) for (const f of ["AGENTS.md", ".claude/AGENTS.md"]) add(join(d, ...f.split("/")), "project");
      if (real(join(d, ".claude")) !== real(config)) rules(join(d, ".claude", "rules"), "project");
    }
  }
  if (settings.memory) {
    // one memory for a whole repository
    let root = project;
    for (let d = project; dirname(d) !== d; d = dirname(d)) if (entries(d).includes(".git")) {
      root = d;
      break;
    }
    const t = read(join(config, "projects", root.replace(/[^A-Za-z0-9]/g, "-"), "memory", "MEMORY.md"));
    if (t !== null) out.push({ key: null, kind: "instructions", name: "MEMORY.md", scope: "personal", changeable: "report only", chars: Math.min(25 * 1024, t.split("\n").slice(0, 200).join("\n").length), basis: "disk" });
  }
  return out;
}
