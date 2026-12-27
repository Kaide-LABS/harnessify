// Where Claude Code gets its servers, and what its session files say about them (tried with 2.1.358). It reads only: it starts no server and no program, and calls nobody.

import { existsSync, lstatSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { managedFolder, takeInventory } from "../../inventory.ts";
import type { Piece } from "../../types.ts";
import { full } from "../../collect/store.ts";
import { inside, readSmall } from "../read.ts";
import { leftOut } from "./claude-kinds.ts";
import { folders, lines, names, ofTool, serverKey } from "./claude-start.ts";
import type { Places } from "./claude-start.ts";

export interface Look extends Places { readonly home: string; readonly env: NodeJS.ProcessEnv; /** The organisation's folder; a test gives its own. */ readonly managed?: string; /** The folder the person stands in, where a session would begin; without it the project. */ readonly start?: string; /** Another system than this one, for a test. */ readonly platform?: NodeJS.Platform }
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
  /** Why it can not be told whether it is on; null: it can, or it is off for certain. */
  readonly unsure: string | null;
}
/** Off for the person's own sessions only (tried with 2.1.358). */
export const PENDING = "not approved yet: Claude Code asks you before a session of yours starts it. A run by a program (`claude -p`) starts it without asking";
const BYPASS = "not approved yet, but a session that bypasses permissions, which you agreed to once, starts it without asking";
const SPLIT = "a session begun in this folder and one begun at the top of the project can differ in this: which settings they read is not the same";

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

const isText = (v: unknown): boolean => typeof v === "string";
/** Does Claude Code leave out this settings file whole? */
export function skipped(file: string): boolean {
  return leftOut(json(file) ?? {});
}
/** The entries of a list of allowed or denied servers that count: one that says more than one of the three things, or an empty command, is dropped (tried with 2.1.358). */
const rules = (v: unknown): Obj[] => list(v).map(obj).filter((e) => ["serverName", "serverCommand", "serverUrl"].filter((k) => e[k] !== undefined).length === 1 && (e.serverCommand === undefined || (list(e.serverCommand).length > 0 && list(e.serverCommand).every(isText))));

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

/** `*` stands for anything. Without a regular expression: a project can bring the pattern, and one with many `*` must not hold us up. */
function fits(pattern: string, text: string): boolean {
  const [first = "", ...rest] = pattern.split("*");
  const last = rest.pop();
  if (last === undefined) return pattern === text;
  if (!text.startsWith(first)) return false;
  let at = first.length;
  for (const part of rest) {
    const next = text.indexOf(part, at);
    if (next < 0) return false;
    at = next + part.length;
  }
  return text.length - last.length >= at && text.endsWith(last);
}
/** Does the pattern of a `serverUrl` take this address? The computer and the path are held against each other apart; a pattern without a path takes every path. */
function takes(pattern: string, url: string): boolean {
  const [p, u] = [pattern, url].map((t) => /^([^/]*\/\/[^/?#]*)(.*)$/s.exec(t));
  return p != null && u != null && fits(p[1]!.toLowerCase(), u[1]!) && (p[2] === "" || fits(p[2]!, u[2]!));
}
/** An address as Claude Code holds it against a pattern (tried with 2.1.358): the computer in small letters, `..` resolved, a path of `/` where there is none, without the usual port and a sign-in. */
function plain(url: string): string | null {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname}${u.search}`;
  } catch {
    return null;
  }
}
/** The same but for capitals or the port, or a pattern of another form: then it is not known. */
function near(pattern: string, url: string): boolean {
  const [p, u] = [pattern, url].map((t) => t.toLowerCase().replace(/^([^/]*\/\/[^/?#]*?):(?:\d+|\*)(?=[/?#]|$)/, "$1")) as [string, string];
  return takes(p, u) || (!pattern.includes("//") && fits(p, u));
}
/** What `allowedMcpServers` says of a server: true, false, or null where it can not be told. If the list has any command, a program needs its command there; the same for addresses. Else the
 * name counts, but only one of letters, digits, `_` and `-`: Claude Code drops an entry with another one (all tried with 2.1.358). */
function allowed(entries: readonly Obj[], s: Pick<Server, "name" | "source" | "entry">): boolean | null {
  if (s.source === "managed" || s.entry === null) return null; // no address of a connector is written here
  const e = s.entry ?? {};
  const url = str(e.url);
  const said = [url, str(e.command), ...list(e.args).map(String)].some((t) => t.includes("${")); // filled in when it starts
  if (url !== "") {
    const patterns = entries.map((a) => str(a.serverUrl)).filter((t) => t !== "");
    const at = plain(url);
    if (patterns.length > 0) return at === null || said ? null : patterns.some((t) => takes(t, at)) ? true : patterns.some((t) => near(t, at)) ? null : false;
  } else {
    const commands = entries.map((a) => a.serverCommand).filter(Array.isArray);
    if (commands.length > 0) return commands.some((c) => JSON.stringify(c) === JSON.stringify([e.command, ...list(e.args)])) ? true : said ? null : false;
  }
  return /^[\w-]+$/.test(s.name) && entries.some((a) => a.serverName === s.name);
}
/** What `deniedMcpServers` says of a server beside its name: true, false, or null where it can not be told (all tried with 2.1.358). An address is held against the pattern as above, after its variables are
 * filled in; a command has to be the same word for word, and its variables are not filled in. */
function deniedBy(entries: readonly Obj[], s: Pick<Server, "source" | "entry">): boolean | null {
  const patterns = entries.map((a) => str(a.serverUrl)).filter((t) => t !== "");
  const commands = entries.map((a) => a.serverCommand).filter(Array.isArray);
  if (s.source === "connector") return patterns.length > 0 ? null : false; // its address is written nowhere here
  const e = s.entry ?? {};
  const url = str(e.url);
  if (url !== "") {
    const at = plain(url);
    if (patterns.length === 0) return false;
    return at === null || url.includes("${") ? null : patterns.some((t) => takes(t, at)) ? true : patterns.some((t) => near(t, at)) ? null : false;
  }
  const words = [e.command, ...list(e.args)];
  if (commands.some((c) => JSON.stringify(c) === JSON.stringify(words))) return true;
  // the folder of a plug-in is filled in before, perhaps
  return s.source === "plugin" && commands.length > 0 && words.some((w) => String(w).includes("${")) ? null : false;
}
/** Names in `disabledMcpjsonServers` are held against each other like this, those in the other lists letter for letter (tried with 2.1.358). */
const flat = (name: string): string => name.replace(/[^\w-]/g, "_");

/** The servers of the project. From a subfolder: what a session begun there and one begun at the top would do; where they differ, it is not known. */
export function configured(p: Look, seen: Seen): Server[] {
  const start = full(p.start ?? p.project);
  const below = start !== full(p.project);
  const top = begun(p, p.project, seen, true);
  // on Windows a session in a subfolder did not read settings.local.json of the top, on Linux it did (tried with 2.1.358): there both are held against each other
  const windows = (p.platform ?? process.platform) === "win32";
  const others = [...(below ? [begun(p, start, seen, true)] : []), ...(windows ? [begun(p, start, seen, false)] : [])].map((all) => new Map(all.map((s) => [s.name, s])));
  // `.mcp.json` counts from the folder of the session upwards: one that stands lower is there for a session begun there only (tried with 2.1.358)
  const lower = below ? begun(p, start, seen, true).filter((s) => !top.some((t) => t.name === s.name)).map((s) => (s.off !== null ? s : { ...s, unsure: s.unsure ?? SPLIT })) : [];
  return [...top, ...lower].sort((a, b) => a.name.localeCompare(b.name)).map((s) => {
    if (lower.includes(s)) return s;
    const all = [s, ...others.flatMap((o) => o.get(s.name) ?? [])];
    if (all.some((x) => (x.off === null) !== (s.off === null))) return { ...s, off: null, unsure: SPLIT };
    // the same name set up lower down as another server: the one of the folder the person stands in is shown
    const other = all.find((x) => x.source !== s.source || JSON.stringify(x.entry) !== JSON.stringify(s.entry));
    if (other !== undefined && s.off === null) return { ...other, unsure: other.unsure ?? SPLIT };
    return s.off !== null ? s : (all.find((x) => x.unsure !== null) ?? s);
  });
}

/** `atRoot`: with settings.local.json of the repository's main folder, where the session begins in another one. */
function begun(p: Look, start: string, seen: Seen, atRoot: boolean): Server[] {
  const inventory = takeInventory({ project: start, home: p.home, env: p.env, managed: p.managed ?? managedFolder() });
  // of a second worktree Claude Code keeps the approvals under the main checkout, whose settings.local.json counts too, and more than the one here
  const root = inventory.main ?? p.project;
  const read = (...files: string[]): Obj[] => [...new Set(files)].filter((f) => !skipped(f)).flatMap((f) => json(f) ?? []);
  const organisation = p.managed ?? managedFolder();
  const own = read(join(p.claude, "settings.json"));
  const ofProject = read(join(start, ".claude", "settings.json"), join(start, ".claude", "settings.local.json"), ...(atRoot ? [join(root, ".claude", "settings.local.json")] : []));
  const above = [join(organisation, "managed-settings.json"), ...names(join(organisation, "managed-settings.d")).filter((n) => /^[^.].*\.json$/i.test(n)).map((n) => join(organisation, "managed-settings.d", n))].flatMap((f) => json(f) ?? []);
  const settings = [...own, ...ofProject, ...above]; // the later one counts more
  const state = states(p);
  const of = (folder: string): [string, unknown][] => state.flatMap((s) => Object.entries(obj(s.projects))).filter(([path]) => inside(full(folder), full(path)) && inside(full(path), full(folder)));
  const here = of(root);
  const denials = settings.flatMap((s) => rules(s.deniedMcpServers));
  const denied = new Set(denials.map((e) => str(e.serverName)));
  // with this file, whatever it holds, no server set up by anybody else starts; the desktop app brings its own all the same (tried with 2.1.358; of plug-ins and connectors by its documentation)
  const alone = existsSync(join(organisation, "managed-mcp.json"));
  const some = (v: unknown): any[] => (isText(v) ? [v] : list(v)); // one name may stand there without a list
  const notApproved = new Set([...settings, ...here.map(([, v]) => obj(v))].flatMap((s) => some(s.disabledMcpjsonServers).map((n) => flat(str(n)))));
  // approvals in the project's own files count only in a folder that the person said yes to
  const approves = (from: readonly Obj[]) => (name: string): boolean => (from.map((s) => s.enableAllProjectMcpServers).findLast((v) => typeof v === "boolean") ?? false) || from.some((s) => some(s.enabledMcpjsonServers).includes(name));
  const projects = here.map(([, v]) => obj(v));
  const trusted = [...projects, ...of(p.project).map(([, v]) => obj(v))].some((s) => s.hasTrustDialogAccepted === true);
  const [always, ifTrusted] = [approves([...own, ...above]), approves([...projects, ...settings])];
  const pending = (name: string): boolean => (trusted ? !ifTrusted(name) : !always(name) && !ifTrusted(name));
  const lists = (above.some((s) => s.allowManagedMcpServersOnly === true) ? above : settings).filter((s) => Array.isArray(s.allowedMcpServers));
  const entries = lists.flatMap((s) => rules(s.allowedMcpServers));
  const shut = (from: readonly unknown[]): boolean => /^(?:0|false|no|off)$/i.test(String(from.map((e) => obj(e).ENABLE_CLAUDEAI_MCP_SERVERS).findLast((v) => v !== undefined) ?? "").trim());
  // the variable did not count in the project's own files, though they may be meant so (tried with 2.1.358)
  const connectorsOff = settings.some((s) => s.disableClaudeAiConnectors === true) ? '"disableClaudeAiConnectors" in a settings file' : shut([p.env, ...[...own, ...above].map((s) => s.env)]) ? "the variable ENABLE_CLAUDEAI_MCP_SERVERS" : null;
  const connectorsUnsure = connectorsOff === null && shut(ofProject.map((s) => s.env));
  const bypass = settings.some((s) => s.skipDangerousModePermissionPrompt === true);
  const inMcp = new Set(here.flatMap(([, v]) => list(obj(v).disabledMcpServers).map(str)));

  const found = new Map<string, Server>();
  const add = (s: Omit<Server, "key" | "also" | "off" | "unsure">): void => {
    const first = found.get(s.name);
    // the host takes one of each name: local before shared before personal
    if (first === undefined) return void found.set(s.name, { ...s, key: serverKey(s.name), also: [], off: null, unsure: null });
    const order: readonly Source[] = ["managed", "local", "shared", "personal", "plugin", "connector", "desktop", "session"];
    // one of .mcp.json that is not approved makes room for the next of that name (tried with 2.1.358)
    const rank = (x: { readonly name: string; readonly source: Source }): number => order.indexOf(x.source) + (x.source === "shared" && (notApproved.has(flat(x.name)) || pending(x.name)) ? order.length : 0);
    const [won, lost] = rank(s) < rank(first) ? [s, first] : [first, s];
    found.set(s.name, { ...won, key: first.key, also: [...first.also, lost.source], off: null, unsure: null });
  };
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
    .map((s) => {
      const listed = s.unreadable === null && s.source !== "session" && s.source !== "desktop" && lists.length > 0 ? allowed(entries, s) : true;
      const refused = s.unreadable === null && s.source !== "session" && s.source !== "desktop" ? deniedBy(denials, s) : false;
      const off = denied.has(s.name) || refused === true ? "denied in a settings file"
        : alone && !["managed", "desktop", "session", "connector"].includes(s.source) ? "your organisation decides alone which servers start (managed-mcp.json)"
        : s.source === "shared" && notApproved.has(flat(s.name)) ? "not approved (disabledMcpjsonServers)"
        : inMcp.has(s.name) ? "switched off in /mcp"
        : s.source === "connector" && connectorsOff !== null ? `claude.ai connectors are switched off by ${connectorsOff}`
        : listed === false ? 'not among the servers that "allowedMcpServers" in a settings file lets start'
        : s.source === "shared" && s.unreadable === null && pending(s.name) && !bypass ? PENDING : null;
      const unsure = off !== null ? null
        : s.unreadable !== null ? "its entry can not be read"
        : s.source === "session" ? "no file read here sets it up"
        : alone && s.source === "connector" ? "your organisation decides alone which servers start (managed-mcp.json); whether it lets claude.ai connectors in all the same can not be told from here"
        : refused === null ? '"deniedMcpServers" in a settings file denies servers by address or command, and whether this is one of them can not be told from here'
        : listed === null ? '"allowedMcpServers" in a settings file says which servers may start, and whether it lets this one can not be told from here'
        : s.source === "shared" && pending(s.name) ? BYPASS
        : s.source === "connector" && connectorsUnsure ? "a settings file of the project switches off claude.ai connectors by a variable, which Claude Code may not take from there"
        : s.source === "shared" && !trusted && !always(s.name) ? "its approval counts once you tell Claude Code that you trust this folder" : null;
      return { ...s, off, unsure };
    })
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
