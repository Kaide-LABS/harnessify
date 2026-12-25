// hfy start usage: how often each item was loaded and used in the last sessions of a project, and what that cost. Also the rule for "never used", which Adapt shares.

import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { realProject, type Places } from "../adapt/inventory.ts";
import { appendRecords, localIds, type SignalRecord } from "../log/record.ts";
import type { Item, Loaded } from "./items.ts";
import { tag } from "./names.ts";
import { ROW, belongsTo, findRecords, readRecord, type Digest, type RecordFile } from "./records.ts";
import { groupSessions, isCloud, median, rides, type Session } from "./sessions.ts";

export const DEFAULTS = { window: 20, minSeen: 5, minTokens: 50, charsPerToken: 3 } as const;

export interface UsedItem extends Item {
  /** A session started now would load it. False for a server or skill that only earlier sessions in the window had. */
  readonly current: boolean;
  /** Sessions in the window that had it loaded, and those that called it. */
  readonly seen: number;
  readonly used: number;
  readonly calls: number;
  readonly lastUsed: string | null;
  readonly tokens: number | null;
  /** What it cost in the window. Null when the records do not show it. */
  readonly dollars: number | null;
}
export interface Usage {
  readonly sessions: readonly Session[];
  readonly onRecord: number;
  readonly items: readonly UsedItem[];
  readonly startTokens: number | null;
  readonly measured: number;
  readonly ratio: number;
  readonly fitted: boolean;
  readonly dollars: number;
  readonly agentVersion: string | null;
  readonly kind: string | null;
}

/** The rule of 4.6 without pins: loaded often enough and never called. A skill must also be worth it. */
export function unusedItems<T extends Pick<UsedItem, "current" | "kind" | "changeable" | "seen" | "used" | "tokens">>(items: readonly T[], minSeen: number = DEFAULTS.minSeen, minTokens: number = DEFAULTS.minTokens): T[] {
  return items.filter((i) => i.current && i.changeable === "setting" && i.seen >= minSeen && i.used === 0 && (i.kind === "connector" || i.kind === "mcp" || (i.kind === "skill" && (i.tokens ?? 0) >= minTokens)));
}

// ---- reading, with what was read before ------------------------------------------------------------------------------

interface Saved {
  readonly v: 1;
  /** Binds the file to this person and project: one that came along with a cloned repository is ignored. */
  readonly owner: string;
  readonly files: Record<string, Digest>;
  /** The last record written for each session. */
  readonly written: Record<string, string>;
}
const offsetsPath = (project: string): string => join(project, ".hfy", "start", "usage.offsets.json");
const isLink = (p: string): boolean => {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
};
const usable = (project: string): boolean => ![join(project, ".hfy"), join(project, ".hfy", "start"), offsetsPath(project)].some(isLink);

const shaped = (d: unknown): d is Digest => {
  const x = d as Digest;
  const numbers = x !== null && typeof x === "object" && [x.offset, x.size, x.mtime, x.first, x.last, x.damaged, x.tooLong].every((n) => typeof n === "number" && n >= 0);
  return numbers && typeof x.mark === "string" && Array.isArray(x.rows) && x.rows.length % ROW === 0 && x.rows.every((n) => typeof n === "number") && Array.isArray(x.fit) && x.fit.length === 3 && x.labels !== null && typeof x.labels === "object"
    && Array.isArray(x.events) && x.events.every((e) => Array.isArray(e) && e.length === 4 && typeof e[0] === "number" && typeof e[1] === "string" && typeof e[2] === "string" && typeof e[3] === "number")
    && Array.isArray(x.calls) && x.calls.every((c) => Array.isArray(c) && c.length === 4 && typeof c[0] === "number" && typeof c[2] === "string" && typeof c[3] === "number");
};
function readSaved(project: string, owner: string | null): Saved {
  const none: Saved = { v: 1, owner: owner ?? "", files: {}, written: {} };
  if (owner === null || !usable(project)) return none;
  try {
    const s = JSON.parse(readFileSync(offsetsPath(project), "utf8")) as Saved;
    return s.v === 1 && s.owner === owner && Object.values(s.files).every(shaped) && Object.values(s.written).every((w) => typeof w === "string") ? s : none;
  } catch {
    return none;
  }
}
/** Written whole and then moved into place. */
function writeSaved(project: string, s: Saved): boolean {
  if (!usable(project)) return false;
  const path = offsetsPath(project);
  const temp = `${path}.${process.pid}.tmp`;
  try {
    mkdirSync(join(project, ".hfy", "start"), { recursive: true });
    if (!existsSync(join(project, ".hfy", ".gitignore"))) writeFileSync(join(project, ".hfy", ".gitignore"), "*\n");
    writeFileSync(temp, JSON.stringify(s), { mode: 0o600, flag: "wx" });
    renameSync(temp, path);
    return true;
  } catch {
    rmSync(temp, { force: true });
    return false;
  }
}

export interface ReadResult {
  readonly sessions: Session[];
  readonly notices: string[];
  readonly digests: Record<string, Digest>;
}
export function readSessions(files: readonly RecordFile[], old: Record<string, Digest>, isSkill: (name: string) => boolean, project: string | null): ReadResult {
  const digests: Record<string, Digest> = {};
  const all: { file: RecordFile; digest: Digest }[] = [];
  let unread = 0;
  for (const file of files) {
    const digest = readRecord(file, Object.hasOwn(old, file.rel) ? old[file.rel] : undefined, isSkill);
    if (digest === null) unread++;
    else {
      digests[file.rel] = digest;
      if (project === null || belongsTo(digest, project)) all.push({ file, digest });
    }
  }
  const { sessions, orphans } = groupSessions(all);
  const total = (k: "damaged" | "tooLong"): number => all.reduce((n, x) => n + x.digest[k], 0);
  const say = (n: number, one: string, many: string): string[] => (n === 0 ? [] : [n === 1 ? `1 ${one}` : `${n} ${many}`]);
  return {
    sessions, digests,
    notices: [
      ...say(unread, "record file could not be read.", "record files could not be read."),
      ...say(total("damaged"), "damaged line was skipped.", "damaged lines were skipped."),
      ...say(total("tooLong"), "line over 64 MB was skipped.", "lines over 64 MB were skipped."),
      ...say(orphans, "file of a subagent was left out, because its session is gone.", "files of subagents were left out, because their sessions are gone."),
    ],
  };
}

// ---- counting --------------------------------------------------------------------------------------------------------

/** An item's keys in the records. A skill from an account or a plug-in is listed there with a prefix. */
const last = (name: string): string => name.slice(name.lastIndexOf(":") + 1);
export function countUsage(sessions: readonly Session[], items: readonly Item[], window: number, isOff: (key: string) => boolean = () => false): Usage {
  const recent = sessions.slice(-window);
  const ratios = recent.flatMap((s) => (s.ratio === null ? [] : [s.ratio]));
  const ratio = median(ratios) ?? DEFAULTS.charsPerToken;
  const newest = recent.at(-1);
  const byKey = new Map<string, Item[]>();
  for (const i of items) if (i.key !== null) byKey.set(i.key, [...(byKey.get(i.key) ?? []), i]);
  /** The key under which the inventory knows it, or the key itself. */
  const resolveKey = (key: string): string => (byKey.has(key) ? key : key.startsWith("s:") && byKey.has(`s:*:${last(key.slice(2))}`) ? `s:*:${last(key.slice(2))}` : key);

  interface Tally { seen: number; used: number; calls: number; at: number; chars: number | null; dollars: number; firstSeen: number }
  const tallies = new Map<string, Tally>();
  const tally = (key: string): Tally => {
    const t = tallies.get(key) ?? { seen: 0, used: 0, calls: 0, at: 0, chars: null, dollars: 0, firstSeen: Infinity };
    tallies.set(key, t);
    return t;
  };
  const labels: Record<string, string> = {};
  // the first session that shows an item may lie before the window
  for (const s of sessions) {
    Object.assign(labels, s.labels);
    for (const [, kind, name] of s.events) if (["n", "i", "d", "s", "a"].includes(kind)) {
      const t = tally(resolveKey(`${"nid".includes(kind) ? "m" : kind}:${name}`));
      t.firstSeen = Math.min(t.firstSeen, s.start);
    }
    for (const c of s.calls) {
      const t = tally(resolveKey(`${c[1]}:${c[2]}`));
      t.firstSeen = Math.min(t.firstSeen, s.start);
      t.at = Math.max(t.at, c[3]);
    }
  }
  const now = new Set<string>();
  for (const s of recent) {
    const loaded = new Set<string>();
    for (const [key, ride] of rides(s, ratio)) {
      const k = resolveKey(key);
      const t = tally(k);
      t.chars = ride.chars;
      t.dollars += (ride.chars / ratio) * ride.dollarsPerToken;
      loaded.add(k);
    }
    const used = new Set<string>();
    for (const c of s.calls) {
      const k = resolveKey(`${c[1]}:${c[2]}`);
      tally(k).calls++;
      used.add(k);
    }
    // Old records do not show what was loaded. There an item counts as loaded from the session that first shows it (spec 4.6).
    for (const [k, t] of tallies) {
      const shown = k.startsWith("m:") ? s.showsServers : k.startsWith("s:") ? s.showsSkills : true;
      if (loaded.has(k) || used.has(k) || (!shown && t.firstSeen <= s.start)) t.seen++;
      if (used.has(k)) t.used++;
    }
    if (s === newest) for (const k of loaded) now.add(k);
  }

  const cloud = isCloud(newest?.kind ?? null);
  const out: UsedItem[] = items.map((i) => {
    const t = i.key === null ? undefined : tallies.get(i.key);
    // two items under one key cannot be told apart in the records, so their size and cost are not shown twice
    const alone = i.key !== null && byKey.get(i.key)?.length === 1;
    const chars = alone && t?.chars != null ? t.chars : i.chars;
    return { ...i, current: true, chars, basis: alone && t?.chars != null ? "transcript" : i.basis, seen: t?.seen ?? 0, used: t?.used ?? 0, calls: t?.calls ?? 0, lastUsed: t === undefined || t.at === 0 ? null : new Date(t.at).toISOString().slice(0, 10), tokens: chars === null ? null : Math.round(chars / ratio), dollars: alone && t !== undefined && t.chars !== null ? t.dollars : null };
  });
  // what only the records know: account connectors, servers of the host, skills that come with the agent
  for (const [k, t] of [...tallies].filter(([x, y]) => y.seen > 0 && !byKey.has(x) && !x.startsWith("a:")).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const id = k.slice(2);
    const server = k.startsWith("m:");
    const connector = server && id.startsWith("claude_ai_");
    const plugin = server ? id.startsWith("plugin_") : id.includes(":") && !id.startsWith("anthropic-skills:");
    const name = !server ? id : labels[id] ?? id;
    out.push({
      key: k, current: now.has(k) && !isOff(k), kind: connector ? "connector" : server ? "mcp" : "skill", name, scope: connector || id.startsWith("anthropic-skills:") ? "account" : plugin ? "plugin" : server ? "host" : "bundled",
      changeable: plugin ? "plug-in only" : server && cloud ? "account only" : "setting", chars: t.chars, basis: t.chars === null ? "unknown" : "transcript",
      seen: t.seen, used: t.used, calls: t.calls, lastUsed: t.at === 0 ? null : new Date(t.at).toISOString().slice(0, 10), tokens: t.chars === null ? null : Math.round(t.chars / ratio), dollars: t.chars === null ? null : t.dollars,
    });
  }
  const starts = recent.flatMap((s) => (s.startTokens === null ? [] : [s.startTokens]));
  return { sessions: recent, onRecord: sessions.length, items: out, startTokens: median(starts), measured: starts.length, ratio, fitted: ratios.length > 0, dollars: recent.reduce((n, s) => n + s.dollars, 0), agentVersion: newest?.version ?? null, kind: newest?.kind ?? null };
}

// ---- the command's work ----------------------------------------------------------------------------------------------

export interface Gathered {
  readonly usage: Usage;
  readonly project: string | null;
  readonly notices: string[];
}
const skillNames = (items: readonly Item[]): ((name: string) => boolean) => {
  const all = new Set(items.flatMap((i) => (i.key?.startsWith("s:") === true ? [i.key.slice(2), last(i.key)] : [])));
  return (n) => all.has(n);
};

/** Reads the records. With `write`, also saves how far it read and appends a `start.session` record for each session of the window that is new or has grown. */
export function gather(places: Places, { items, isOff }: Pick<Loaded, "items" | "isOff">, window: number, write: boolean, now: () => Date = () => new Date()): Gathered {
  const ids = localIds(places.home, realProject(places.project), write);
  const saved = readSaved(places.project, ids?.owner ?? null);
  const { sessions, notices, digests } = readSessions(findRecords(places, places.project), saved.files, skillNames(items), places.project);
  const usage = countUsage(sessions, items, window, isOff);
  if (write && ids === null) notices.push("Nothing was saved: the folder .hfy in your home folder could not be used.");
  if (write && ids !== null && sessions.length > 0) {
    const written = { ...saved.written };
    const records: SignalRecord[] = [];
    const idOf = new Map(usage.items.flatMap((i) => (i.key === null ? [] : [[i.key, itemId(i)] as const])));
    for (const s of usage.sessions) {
      const first = s.main[0];
      if (first === undefined) continue;
      const called = [...new Set(s.calls.filter((c) => c[1] !== "a").map((c) => idOf.get(`${c[1]}:${c[2]}`) ?? idOf.get(`s:*:${last(c[2])}`) ?? `${c[1] === "m" ? "mcp" : "skill"}:unlisted:${c[2]}`))].sort();
      const body = { requests: s.main.length, start_tokens: s.startTokens, cache_write_first: first.write5m + first.write1h, cache_read_first: first.read, used: called.slice(0, 60), loaded: rides(s, usage.ratio).size, profile_hash: null, agent_version: s.version };
      const session = `s_${createHash("sha256").update(`${ids.owner}${s.id}`).digest("hex").slice(0, 12)}`;
      const print = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);
      if (written[session] === print) continue;
      written[session] = print;
      records.push({ kind: "start.session", at: new Date(s.start), session, ref: /^[0-9a-f-]{36}$/i.test(s.id) ? `session:${s.id}` : null, body });
    }
    // the records first: a break between the two writes repeats a record, and the last one of a session counts
    const kept = appendRecords(places.home, ids, records, now());
    if (!kept) notices.push("The log in your home folder could not be written.");
    if (!writeSaved(places.project, { v: 1, owner: ids.owner, files: digests, written: kept ? written : saved.written })) notices.push("How far the records were read could not be saved in .hfy/start.");
  }
  return { usage, project: ids?.project ?? null, notices };
}

export const itemId = (i: Pick<Item, "kind" | "scope" | "name">): string => `${i.kind}:${i.scope}:${tag(i.name)}`;
