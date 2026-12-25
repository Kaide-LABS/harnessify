// Reads the session records of Claude Code as a stream and keeps numbers and names, never text. The field names were checked against records that
// version 2.1.358 wrote (the list is in docs/search-spec/BUILD_A1.md); the format is internal to the host, so every field may be missing or of another kind.

import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import type { Places } from "../adapt/inventory.ts";
import { hash53, serverKey, serverLabel, serverOfTool, tag } from "./names.ts";
import { ASSUMED_MODEL } from "./price.ts";

/** One request takes this many numbers in `rows`: key, time, input, five-minute write, one-hour write, cache read, output, flags. */
export const ROW = 8;
export const SIDE = 1; // made by a subagent
export const OTHER_MODEL = 2;
export const NO_LIFETIME = 4; // the record does not say how long the cache was written for

/**
 * What happened to the text loaded at the start, in order:
 * n/i/s/a = the tool names of a server, its instructions, a skill, a subagent came in (with characters); -n/-i/-a = went out;
 * D = a full list of tool definitions follows, d = the definitions of one server; M/S = this record shows its servers/skills at all; c = the conversation was compacted.
 */
export type EventKind = "n" | "i" | "s" | "a" | "-n" | "-i" | "-a" | "D" | "d" | "M" | "S" | "c";
export type LoadEvent = [time: number, kind: EventKind, name: string, chars: number];
/** m = a tool of a server, s = a skill, a = a subagent. */
export type Call = [key: number, kind: "m" | "s" | "a", name: string, time: number];

export interface Digest {
  offset: number;
  size: number;
  mtime: number;
  /** Fingerprint of the bytes just before `offset`: a file that was rewritten is read again from its start. */
  mark: string;
  session: string | null;
  cwd: number | null;
  /** The folder of the first record gives exactly this record folder; so it belongs to that folder and to no other. */
  native: boolean;
  first: number;
  last: number;
  version: string | null;
  kind: string | null;
  rows: number[];
  events: LoadEvent[];
  calls: Call[];
  /** Names as the settings write them, by server key. */
  labels: Record<string, string>;
  /** Characters of everything in the first request, to fit characters per token: messages, system text, tools. */
  fit: [number, number, number];
  damaged: number;
  tooLong: number;
}
export const emptyDigest = (): Digest => ({ offset: 0, size: 0, mtime: 0, mark: "", session: null, cwd: null, native: false, first: 0, last: 0, version: null, kind: null, rows: [], events: [], calls: [], labels: {}, fit: [0, 0, 0], damaged: 0, tooLong: 0 });

export interface RecordFile {
  readonly path: string;
  /** Path below the folder of all records, with forward slashes. */
  readonly rel: string;
  /** The project folder's name, as the host makes it. */
  readonly folder: string;
  /** Holds only the work of a subagent. */
  readonly sub: boolean;
  /** The session it belongs to, when the place says so. */
  readonly session: string | null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e12 ? Math.floor(v) : 0);

// ---- where the records are -------------------------------------------------------------------------------------------

export const configFolder = (p: Places): string => (p.env.CLAUDE_CONFIG_DIR !== undefined && isAbsolute(p.env.CLAUDE_CONFIG_DIR) ? p.env.CLAUDE_CONFIG_DIR : join(p.home, ".claude"));
/** The host's name for a project folder. Beyond 200 characters it cuts the name and adds a hash of its own. */
const slug = (path: string): string => path.replace(/[^A-Za-z0-9]/g, "-");
const flatPath = (path: string): string => {
  const p = path.replaceAll("\\", "/").replace(/(?<=.)\/+$/, "");
  return process.platform === "win32" ? p.toLowerCase() : p;
};
const isSlugOf = (folder: string, path: string): boolean => {
  const s = slug(path).toLowerCase();
  const f = folder.toLowerCase();
  return s.length <= 200 ? f === s : f.startsWith(`${s.slice(0, 200)}-`);
};
const spellings = (project: string): string[] => {
  const out = [resolve(project)];
  try {
    out.push(realpathSync(project), realpathSync.native(project));
  } catch {
    /* only the path as given */
  }
  return [...new Set(out)];
};

function names(dir: string, want: "folder" | "file"): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((e) => (want === "folder" ? e.isDirectory() : e.isFile())).map((e) => e.name).sort();
  } catch {
    return [];
  }
}

/** The record files of one project, or of all when `project` is null. Links are not followed. */
export function findRecords(places: Places, project: string | null): RecordFile[] {
  const root = join(configFolder(places), "projects");
  const own = places.env.CLAUDE_CONFIG_DIR !== undefined ? places.env.CLAUDE_CODE_PROJECT_DIR_NAME : undefined;
  const paths = project === null ? [] : spellings(project);
  const out: RecordFile[] = [];
  for (const folder of names(root, "folder")) {
    if (project !== null && folder !== own && !paths.some((p) => isSlugOf(folder, p))) continue;
    const dir = join(root, folder);
    const add = (path: string, rel: string, sub: boolean, session: string | null): void => void out.push({ path, rel: `${folder}/${rel}`, folder, sub, session });
    // older versions kept subagents beside the sessions, as agent-<id>.jsonl; the session is then named inside
    for (const f of names(dir, "file")) if (f.endsWith(".jsonl")) add(join(dir, f), f, f.startsWith("agent-"), f.startsWith("agent-") ? null : f.slice(0, -6));
    for (const session of names(dir, "folder")) {
      const walk = (at: string, rel: string, depth: number): void => {
        for (const f of names(at, "file")) if (f.endsWith(".jsonl")) add(join(at, f), `${rel}/${f}`, true, session);
        if (depth < 6) for (const d of names(at, "folder")) walk(join(at, d), `${rel}/${d}`, depth + 1);
      };
      walk(join(dir, session, "subagents"), `${session}/subagents`, 0);
    }
  }
  return out;
}

/** Two folders can get the same name from the host ("a-b" and "a/b"). The folder written in the record decides. */
export function belongsTo(d: Digest, project: string): boolean {
  return !d.native || d.cwd === null || spellings(project).some((p) => hash53(flatPath(p)) === d.cwd);
}

// ---- reading ---------------------------------------------------------------------------------------------------------

const CHUNK = 1 << 20;
const MAX_LINE = 64 * 1024 * 1024;
const TOOL_RESULT = Buffer.from('"tool_use_id"');
const FROM_USER = Buffer.from('"type":"user"');
const FROM_AGENT = Buffer.from('"type":"assistant"');
const SUMMARY = Buffer.from('"isCompactSummary"');
/** Long lines that hold only the answer of a tool: most of the bytes, and nothing in them is counted. Quotes inside a text are escaped, so a text cannot imitate these marks. */
const onlyToolResult = (b: Buffer): boolean => b.length > 2048 && b.includes(TOOL_RESULT) && b.includes(FROM_USER) && !b.includes(FROM_AGENT) && !b.includes(SUMMARY);

function markAt(fd: number, offset: number): string {
  const b = Buffer.alloc(Math.min(256, offset));
  const n = readSync(fd, b, 0, b.length, offset - b.length);
  return createHash("sha256").update(b.subarray(0, n)).digest("hex").slice(0, 16);
}

/** Reads what is new in one file and adds it to `old`. Returns null when the file cannot be read. `isSkill` says which names a prompt may begin with. */
export function readRecord(f: RecordFile, old: Digest | undefined, isSkill: (name: string) => boolean): Digest | null {
  try {
    const s = lstatSync(f.path);
    if (!s.isFile()) return null;
    if (old !== undefined && s.size === old.size && s.mtimeMs === old.mtime) return old;
  } catch {
    return null;
  }
  let fd: number;
  try {
    fd = openSync(f.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch {
    return null;
  }
  try {
    const s = fstatSync(fd);
    const d = old !== undefined && s.size >= old.offset && markAt(fd, old.offset) === old.mark ? old : emptyDigest();
    const reader = new Reader(d, f, isSkill);
    const chunk = Buffer.allocUnsafe(CHUNK);
    let parts: Buffer[] = [];
    let held = 0;
    let skipping = false;
    let at = d.offset;
    while (at < s.size) {
      const n = readSync(fd, chunk, 0, Math.min(CHUNK, s.size - at), at);
      if (n === 0) break;
      let from = 0;
      for (let nl = chunk.subarray(0, n).indexOf(10); nl !== -1; nl = chunk.subarray(0, n).indexOf(10, from)) {
        const piece = chunk.subarray(from, nl);
        if (skipping) d.tooLong++;
        else reader.line(parts.length === 0 ? piece : Buffer.concat([...parts, piece]), true);
        parts = [];
        held = 0;
        skipping = false;
        from = nl + 1;
        d.offset = at + from;
      }
      if (from < n && !skipping) {
        held += n - from;
        if (held > MAX_LINE) {
          skipping = true;
          parts = [];
        } else parts.push(Buffer.from(chunk.subarray(from, n)));
      }
      at += n;
    }
    // The last line has no end yet. It counts when it is whole; when it is not, it is read again next time.
    if (parts.length > 0 && reader.line(Buffer.concat(parts), false)) d.offset = at;
    d.size = s.size;
    d.mtime = s.mtimeMs;
    d.mark = markAt(fd, d.offset);
    return d;
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
}

class Reader {
  private readonly d: Digest;
  private readonly f: RecordFile;
  private readonly isSkill: (name: string) => boolean;
  private readonly listed: Set<string>;
  private lastTools = "";
  constructor(d: Digest, f: RecordFile, isSkill: (name: string) => boolean) {
    this.d = d;
    this.f = f;
    this.isSkill = isSkill;
    this.listed = new Set();
    for (const e of d.events) if (e[1] === "s") this.list(e[2]);
  }

  private list(name: string): void {
    this.listed.add(name).add(name.slice(name.lastIndexOf(":") + 1));
  }

  /** False when the line is not a whole record. */
  line(b: Buffer, closed: boolean): boolean {
    if (closed && onlyToolResult(b)) return true;
    const s = b.toString("utf8").replace(/^\uFEFF/, "").trim();
    if (s === "") return true;
    let o: unknown;
    try {
      o = JSON.parse(s);
    } catch {
      if (closed) this.d.damaged++;
      return false;
    }
    if (isObj(o)) this.record(o);
    else this.d.damaged++;
    return true;
  }

  private record(o: Obj): void {
    const d = this.d;
    const parsed = typeof o.timestamp === "string" ? Date.parse(o.timestamp) : NaN;
    // a record without a time happened after the one before it
    const t = Number.isFinite(parsed) && parsed > 0 ? parsed : d.last;
    if (t > 0) {
      if (d.first === 0) d.first = t;
      d.last = Math.max(d.last, t);
    }
    if (d.session === null && typeof o.sessionId === "string") d.session = /^[A-Za-z0-9_-]{1,64}$/.test(o.sessionId) ? o.sessionId : tag(o.sessionId);
    if (d.cwd === null && typeof o.cwd === "string" && o.cwd !== "") {
      d.cwd = hash53(flatPath(o.cwd));
      d.native = isSlugOf(this.f.folder, o.cwd);
    }
    if (typeof o.version === "string" && /^[0-9A-Za-z.+-]{1,30}$/.test(o.version)) d.version = o.version;
    if (d.kind === null && typeof o.entrypoint === "string") d.kind = /^[a-z0-9_-]{1,30}$/i.test(o.entrypoint) ? o.entrypoint : "other";
    const side = this.f.sub || o.isSidechain === true;
    if (o.type === "assistant") this.answer(o, t, side);
    else if (o.type === "user") this.prompt(o, t, side);
    else if (side) return;
    else if (o.type === "system" && o.subtype === "compact_boundary") d.events.push([t, "c", "", 0]);
    else if (o.type === "attachment") this.attachment(obj(o.attachment), list(o.rendered), t);
  }

  private answer(o: Obj, t: number, side: boolean): void {
    const m = obj(o.message);
    for (const [i, one] of list(m.content).entries()) {
      const b = obj(one);
      if (b.type !== "tool_use" || typeof b.name !== "string") continue;
      const input = obj(b.input);
      const server = serverOfTool(b.name);
      const [kind, name] = server !== null ? (["m", server] as const) : b.name === "Skill" ? (["s", skillName(text(input.skill) || text(input.command))] as const) : b.name === "Agent" || b.name === "Task" ? (["a", text(input.subagent_type).trim()] as const) : (["a", ""] as const);
      if (name !== "") this.d.calls.push([hash53(text(b.id) || `${text(o.uuid)}:${i}:${this.f.rel}:${this.d.calls.length}`), kind, kind === "m" ? name : tag(name), t]);
    }
    const u = obj(m.usage);
    const written = u.cache_creation_input_tokens;
    const life = obj(u.cache_creation);
    const long = count(life.ephemeral_1h_input_tokens);
    const short = count(life.ephemeral_5m_input_tokens);
    const total = typeof written === "number" ? count(written) : long + short;
    const hour = Math.min(long, total);
    const known = long + short > 0 || total === 0;
    const row = [count(u.input_tokens), total - hour, hour, count(u.cache_read_input_tokens), count(u.output_tokens)];
    // messages the host makes up itself (an error, an interruption) were never sent and carry no tokens
    if (m.model === "<synthetic>" || row.every((n) => n === 0)) return;
    const { rows } = this.d;
    const key = hash53(text(m.id) || text(o.requestId) || text(o.uuid) || `${this.f.rel}:${rows.length}`);
    // one answer is written as several records, each with the figures of the whole answer
    for (let i = rows.length - ROW; i >= 0 && i >= rows.length - 64 * ROW; i -= ROW)
      if (rows[i] === key) {
        for (let j = 0; j < row.length; j++) rows[i + 2 + j] = Math.max(rows[i + 2 + j] as number, row[j] as number);
        return;
      }
    rows.push(key, t, ...row, (side ? SIDE : 0) | (typeof m.model === "string" && m.model.startsWith(ASSUMED_MODEL) ? 0 : OTHER_MODEL) | (known ? 0 : NO_LIFETIME));
  }

  private prompt(o: Obj, t: number, side: boolean): void {
    const d = this.d;
    if (o.isCompactSummary === true) {
      if (side) return;
      // the summary follows the mark of the compaction; it counts by itself only when that mark is missing
      const e = d.events.findLast((x) => x[1] === "c");
      if (e === undefined || e[0] < (d.rows.at(1 - ROW) ?? 0)) d.events.push([t, "c", "", 0]);
      return;
    }
    const content = obj(o.message).content;
    const said = typeof content === "string" ? content : text(obj(list(content).find((b) => obj(b).type === "text")).text);
    if (!side && d.rows.length === 0) d.fit[0] += said.length;
    if (side || o.isMeta === true || said === "") return;
    // Only a name that is known to be a skill is kept: anything else that follows a slash is the person's own text.
    const m = /^\s*(?:<command-message>[^<]{0,200}<\/command-message>\s*)?(?:<command-name>)?\/([A-Za-z0-9._:-]{1,64})(?=\s|<\/command-name>|$)/.exec(said.slice(0, 600));
    if (m === null) return;
    const name = tag(m[1] as string);
    if (this.listed.has(name) || this.isSkill(name)) d.calls.push([hash53(text(o.uuid) || `${this.f.rel}:p${d.calls.length}`), "s", name, t]);
  }

  private attachment(a: Obj, rendered: readonly unknown[], t: number): void {
    const d = this.d;
    if (d.rows.length === 0) for (const r of rendered) d.fit[0] += text(obj(r).content).length;
    const put = (kind: EventKind, name = "", chars = 0): void => void d.events.push([t, kind, name, chars]);
    const gone = (kind: "-n" | "-i" | "-a", value: unknown, key: (s: string) => string | null): void => {
      for (const k of new Set(list(value).map((n) => key(text(n))))) if (k !== null) put(kind, k);
    };
    if (a.type === "deferred_tools_delta") {
      put("M");
      gone("-n", a.removedNames, serverOfTool);
      const names = list(a.addedNames).map(text);
      const lines = list(a.addedLines).map(text);
      const hidden = new Set(list(a.wireHiddenNames).map(text));
      const sum = new Map<string, number>();
      names.forEach((n, i) => {
        const server = serverOfTool(n);
        if (server === null) return;
        d.labels[server] ??= serverLabel(n);
        sum.set(server, (sum.get(server) ?? 0) + (hidden.has(n) ? 0 : (lines.length === names.length ? (lines[i] as string).length : n.length) + 1));
      });
      for (const [server, chars] of sum) put("n", server, chars);
    } else if (a.type === "mcp_instructions_delta") {
      put("M");
      gone("-i", a.removedNames, serverKey);
      const blocks = list(a.addedBlocks).map(text);
      list(a.addedNames).forEach((n, i) => {
        if (typeof n !== "string" || n === "") return;
        const key = serverKey(n);
        d.labels[key] = tag(n);
        put("i", key, (blocks[i] ?? "").length);
      });
    } else if (a.type === "skill_listing") {
      put("S");
      for (const [name, chars] of listing(text(a.content), list(a.names).map(text))) {
        this.list(tag(name));
        put("s", tag(name), chars);
      }
    } else if (a.type === "agent_listing_delta") {
      gone("-a", a.removedTypes, tag);
      const own = new Set(list(a.builtInTypes).map(text));
      const types = list(a.addedTypes).map(text);
      const lines = list(a.addedLines).map(text);
      types.forEach((n, i) => {
        if (n !== "" && !own.has(n)) put("a", tag(n), lines.length === types.length ? (lines[i] as string).length + 1 : n.length);
      });
    } else if (a.type === "prompt_snapshot" && Array.isArray(a.tools)) {
      const sum = new Map<string, number>();
      let all = 0;
      for (const one of a.tools) {
        const tool = obj(one);
        const chars = tool.schema === undefined ? text(tool.name).length + text(tool.description).length : JSON.stringify(tool.schema).length;
        all += chars;
        const server = serverOfTool(text(tool.name));
        if (server === null) continue;
        d.labels[server] ??= serverLabel(text(tool.name));
        sum.set(server, (sum.get(server) ?? 0) + chars);
      }
      if (d.fit[2] === 0 && d.rows.length <= 2 * ROW) {
        d.fit[1] = list(a.systemPrompt).reduce((n: number, s) => n + text(s).length, 0);
        d.fit[2] = all;
      }
      const same = JSON.stringify([...sum]);
      if (same === this.lastTools) return;
      this.lastTools = same;
      put("D");
      for (const [server, chars] of sum) put("d", server, chars);
    }
  }
}

const skillName = (s: string): string => s.trim().replace(/^\//, "").split(/\s/, 1)[0] as string;

/** The characters each skill takes in the list the host shows to the model. */
function listing(content: string, all: readonly string[]): [string, number][] {
  const names = all.filter((n) => n !== "").slice(0, 2000);
  const found: [string, number][] = [];
  if (names.length === 0) for (const m of content.matchAll(/^- ([A-Za-z0-9._:-]{1,64})(?=[: ]|$)/gm)) found.push([m[1] as string, m.index]);
  else {
    let from = 0;
    for (const n of names) {
      const start = `- ${n}`;
      let at = content.startsWith(start, from) ? from : content.indexOf(`\n${start}`, from);
      if (at > 0 && content[at] === "\n") at++;
      if (at !== -1) from = at + start.length;
      found.push([n, at]);
    }
  }
  found.length = Math.min(found.length, 2000);
  const starts = found.map((f) => f[1]).filter((i) => i >= 0);
  return found.map(([n, at]) => [n, at < 0 ? 0 : (starts.find((s) => s > at) ?? content.length + 1) - at]);
}
