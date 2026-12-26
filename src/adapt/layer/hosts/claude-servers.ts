// Where Claude Code gets its servers, and what its session files say about them (tried with 2.1.358). It reads only: it starts no server and no program, and calls nobody.

import { lstatSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { managedFolder, takeInventory } from "../../inventory.ts";
import type { Piece } from "../../types.ts";
import { full } from "../../collect/store.ts";
import { inside, readSmall } from "../read.ts";
import { folders, lines, managedFile, names, ofTool, serverKey } from "./claude-start.ts";
import type { Places } from "./claude-start.ts";

export interface Look extends Places { readonly home: string; readonly env: NodeJS.ProcessEnv; /** The organisation's folder; a test gives its own. */ readonly managed?: string }
export type Source = "shared" | "local" | "personal" | "plugin" | "connector" | "managed" | "desktop" | "session";
export const FROM: Record<Source, string> = {
  shared: ".mcp.json of a project", local: "your own setup of this project", personal: "your own setup, all projects", plugin: "a plug-in", connector: "claude.ai connector",
  managed: "your organisation", desktop: "the desktop app", session: "seen in sessions only",
};
type Obj = Record<string, any>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export interface Server {
  /** As Claude Code calls it, and as `deniedMcpServers` needs it. */
  readonly name: string;
  readonly key: string;
  readonly source: Source;
  /** The other places that set up one of the same name. */
  readonly also: readonly Source[];
  /** The entry as it stands in its file; null: there is none here (a connector), or it could not be read. */
  readonly entry: Obj | null;
  readonly piece: Piece | null;
  readonly unreadable: string | null;
  /** Why it is not started here; null: it is, as far as the files say. */
  readonly off: string | null;
}

function json(path: string, within?: string, most?: number): Obj | null {
  const text = readSmall(path, within, most);
  if (typeof text !== "string") return null;
  try {
    return obj(JSON.parse(text.replace(/^\uFEFF/, "")));
  } catch {
    return null;
  }
}
/** The state file of Claude Code. Read only, never written. It grows with every project, so it may be as large as in inventory.ts. */
const states = (p: Look): Obj[] => [...new Set([...(p.env.CLAUDE_CONFIG_DIR ? [] : [join(p.home, ".claude.json")]), join(p.claude, ".claude.json")])].flatMap((f) => json(f, undefined, 64 * 1024 * 1024) ?? []);

/** What a plug-in brings: from its `.mcp.json`, its manifest and the entry in its marketplace. */
function ofPlugin(piece: Piece): [string, Obj][] {
  const from: unknown[] = [];
  if (piece.shape === "folder" && piece.blocked === undefined) {
    const manifest = json(join(piece.path, ".claude-plugin", "plugin.json"), piece.path);
    from.push(json(join(piece.path, ".mcp.json"), piece.path));
    for (const v of Array.isArray(manifest?.mcpServers) ? manifest.mcpServers : [manifest?.mcpServers]) from.push(typeof v === "string" ? json(join(piece.path, v), piece.path) : v);
  }
  try {
    const extra = JSON.parse(piece.extra ?? "null") as unknown;
    for (const e of list(extra).length > 0 ? list(extra) : [extra]) from.push(obj(e).mcpServers);
  } catch {
    // then the marketplace says nothing
  }
  return from.flatMap((f) => Object.entries(obj(obj(f).mcpServers ?? f))).filter((e): e is [string, Obj] => typeof e[1] === "object" && e[1] !== null);
}

export function configured(p: Look, seen: Seen): Server[] {
  const up: string[] = [join(p.claude, "settings.json"), join(p.project, ".claude", "settings.json"), join(p.project, ".claude", "settings.local.json"), managedFile()];
  const settings = up.flatMap((f) => json(f) ?? []);
  const state = states(p);
  const here = state.flatMap((s) => Object.entries(obj(s.projects))).filter(([path]) => inside(full(p.project), full(path)) && inside(full(path), full(p.project)));
  const denied = new Set(settings.flatMap((s) => list(s.deniedMcpServers).map((e) => str(obj(e).serverName))));
  const notApproved = new Set([...settings, ...here.map(([, v]) => obj(v))].flatMap((s) => list(s.disabledMcpjsonServers).map(str)));
  const inMcp = new Set(here.flatMap(([, v]) => list(obj(v).disabledMcpServers).map(str)));

  const found = new Map<string, Server>();
  const add = (s: Omit<Server, "key" | "also" | "off">): void => {
    const first = found.get(s.name);
    // the host takes one of each name: local before shared before personal
    if (first === undefined) return void found.set(s.name, { ...s, key: serverKey(s.name), also: [], off: null });
    const order: readonly Source[] = ["managed", "local", "shared", "personal", "plugin", "connector", "desktop", "session"];
    // one of .mcp.json that is not approved makes room for the next of that name (tried with 2.1.358)
    const rank = (x: { readonly name: string; readonly source: Source }): number => order.indexOf(x.source) + (x.source === "shared" && notApproved.has(x.name) ? order.length : 0);
    const [won, lost] = rank(s) < rank(first) ? [s, first] : [first, s];
    found.set(s.name, { ...won, key: first.key, also: [...first.also, lost.source], off: null });
  };
  const inventory = takeInventory({ project: p.project, home: p.home, env: p.env, managed: p.managed ?? managedFolder() });
  for (const piece of inventory.pieces) {
    const file = piece.path.replaceAll("\\", "/");
    const source: Source = file.endsWith("/claude_desktop_config.json") ? "desktop" : piece.scope === "managed" ? "managed" : file.endsWith("/.claude.json") ? (piece.scope === "personal" ? "personal" : "local") : "shared";
    if (piece.kind === "connector") {
      let entry: Obj | null = null;
      try {
        entry = obj(Object.values(obj(JSON.parse(piece.text ?? "").mcpServers))[0]);
      } catch {
        // said as unreadable
      }
      add({ name: piece.name, source, entry, piece, unreadable: entry === null ? (piece.blocked ?? "it could not be read") : null });
    } else if (piece.kind === "plugin" && piece.on)
      for (const [name, entry] of ofPlugin(piece)) add({ name: `plugin:${piece.name.split("@")[0]}:${name}`, source: "plugin", entry, piece: { ...piece, kind: "connector", name, shape: "inline", text: JSON.stringify({ mcpServers: { [name]: entry } }) }, unreadable: null });
  }
  const connectors = new Set([...state.flatMap((s) => list(s.claudeAiMcpEverConnected).map(str)), ...seen.named].filter((n) => n.startsWith("claude.ai ")));
  for (const name of connectors) add({ name, source: "connector", entry: null, piece: null, unreadable: null });
  const keys = new Set([...found.values()].map((s) => s.key));
  // what a session had and no file here sets up: brought by an app, a command line or a cloud host
  for (const key of seen.keys) if (!keys.has(key)) add({ name: [...seen.named].find((n) => serverKey(n) === key) ?? key, source: "session", entry: null, piece: null, unreadable: null });

  return [...found.values()]
    .map((s) => ({ ...s, off: denied.has(s.name) ? "denied in a settings file" : s.source === "shared" && notApproved.has(s.name) ? "not approved (disabledMcpjsonServers)" : inMcp.has(s.name) ? "switched off in /mcp" : null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Servers that other projects of this person set up for themselves only. */
export function elsewhere(p: Look): [string, Obj][] {
  return states(p).flatMap((s) => Object.entries(obj(s.projects))).filter(([path]) => !inside(full(p.project), full(path))).flatMap(([, v]) => Object.entries(obj(obj(v).mcpServers)).map(([n, e]): [string, Obj] => [n, obj(e)]));
}

export interface Text { readonly what: "instructions" | "tool"; readonly name: string; readonly text: string }
export interface Seen {
  /** Sessions of this project on record. */
  readonly sessions: readonly { readonly at: number; readonly last: number; readonly keys: ReadonlySet<string>; /** Calls by server key; `id` is the same in a copy of the session. */ readonly calls: readonly { id: string; key: string }[]; readonly typed: readonly string[] }[];
  readonly keys: ReadonlySet<string>;
  /** Exact names of servers, where a file says them. */
  readonly named: ReadonlySet<string>;
  /** Names of tools by server key, without the server. */
  readonly tools: ReadonlyMap<string, ReadonlySet<string>>;
  /** By server key, the newest of each. */
  readonly texts: ReadonlyMap<string, readonly Text[]>;
}

/** The texts of a description and of every description inside the input schema. */
const described = (tool: Obj): string => {
  const out = [str(tool.description)];
  const walk = (v: unknown, depth: number): void => {
    if (depth > 8 || typeof v !== "object" || v === null) return;
    for (const [k, x] of Object.entries(v)) (k === "description" && typeof x === "string" ? void out.push(x) : walk(x, depth + 1));
  };
  walk(tool.input_schema, 0);
  return out.filter((t) => t !== "").join("\n");
};

type Call = Seen["sessions"][number]["calls"][number];
const called = (e: Obj): Call[] => (e.type !== "assistant" ? [] : list(e.message?.content).flatMap((b) => (b?.type === "tool_use" && ofTool(str(b.name)) !== null ? [{ id: str(b.id), key: ofTool(str(b.name))! }] : [])));
function callsIn(line: string): Call[] {
  try {
    return called(obj(JSON.parse(line)));
  } catch {
    return [];
  }
}
/** The files of a session's helpers (subagents), also those that lie deeper. */
function helpersOf(file: string): string[] {
  const at = join(file.slice(0, -".jsonl".length), "subagents");
  try {
    return readdirSync(at, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(".jsonl")).map((e) => join(e.parentPath, e.name));
  } catch {
    return [];
  }
}

export function seenIn(p: Places): Seen {
  const sessions: Seen["sessions"][number][] = [];
  const all = new Set<string>();
  const named = new Set<string>();
  const texts = new Map<string, Map<string, Text>>();
  const tools = new Map<string, Set<string>>();
  const tool = (whole: string): string | null => {
    const key = ofTool(whole);
    if (key !== null) (tools.get(key) ?? tools.set(key, new Set()).get(key)!).add(whole.slice(key.length + 7));
    return key;
  };
  const keep = (key: string, t: Text): void => void (texts.get(key) ?? texts.set(key, new Map()).get(key)!).set(`${t.what} ${t.name}`, t);
  const files = folders(p).flatMap((f) => names(f).filter((n) => n.endsWith(".jsonl")).map((n) => join(f, n))).filter((f) => lstatSync(f, { throwIfNoEntry: false })?.isFile() === true);
  for (const file of files.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)) {
    const keys = new Set<string>();
    const calls: { id: string; key: string }[] = [];
    const typed: string[] = [];
    let at = 0;
    let here: boolean | null = null;
    try {
      for (const line of lines(file)) {
        if (here !== null && !line.includes("mcp") && !line.includes('"typed"')) continue;
        let e: Obj;
        try {
          e = obj(JSON.parse(line));
        } catch {
          continue;
        }
        if (here === null && typeof e.cwd === "string") here = inside(full(e.cwd), p.project);
        if (here === false) break;
        at ||= Date.parse(str(e.timestamp)) || 0;
        const content = e.message?.content;
        if (e.type === "user" && e.promptSource === "typed") typed.push(typeof content === "string" ? content : list(content).map((c) => str(c?.text)).join(" "));
        calls.push(...called(e));
        if (e.type !== "attachment") continue;
        const a = obj(e.attachment);
        if (a.type === "mcp_instructions_delta")
          list(a.addedNames).forEach((n, i) => {
            const name = str(n);
            named.add(name);
            keys.add(serverKey(name));
            keep(serverKey(name), { what: "instructions", name, text: str(list(a.addedBlocks)[i]) });
          });
        if (a.type === "deferred_tools_delta") {
          for (const n of list(a.addedNames)) {
            const key = tool(str(n));
            if (key !== null) keys.add(key);
          }
          for (const n of [...list(a.needsAuthMcpServers), ...list(a.failedMcpServers)]) named.add(str(obj(n).name ?? n));
        }
        // descriptions: of tools that were loaded when needed, and of those that were there from the start
        for (const t of a.type === "deferred_tools_record" ? list(a.entries) : a.type === "prompt_snapshot" ? list(a.tools).map((t) => obj(t?.schema ?? t)) : []) {
          const key = tool(str(t?.name));
          if (key !== null) keep(key, { what: "tool", name: str(t.name), text: described(t) }), keys.add(key);
        }
      }
    } catch {
      continue;
    }
    if (here !== true) continue;
    // helpers call servers too: without them a server that only they use would stand there as never called
    for (const helper of helpersOf(file))
      try {
        for (const line of lines(helper)) if (line.includes('"mcp__')) calls.push(...callsIn(line));
      } catch {
        // half a line, or a file that can not be read
      }
    for (const k of keys) all.add(k);
    sessions.push({ at, last: statSync(file).mtimeMs, keys, calls, typed });
  }
  named.delete("");
  return { sessions, keys: all, named, tools, texts: new Map([...texts].map(([k, v]) => [k, [...v.values()]])) };
}
