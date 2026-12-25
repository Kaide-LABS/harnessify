// Puts the files together to sessions. A resume or a fork may copy earlier messages into a new file; files that share a message are one session, and each message counts once.

import { NO_LIFETIME, OTHER_MODEL, ROW, SIDE, type Call, type Digest, type LoadEvent, type RecordFile } from "./records.ts";
import { PRICE } from "./price.ts";

export interface Request {
  readonly time: number;
  readonly input: number;
  readonly write5m: number;
  readonly write1h: number;
  readonly read: number;
  readonly output: number;
  readonly flags: number;
}
export interface Session {
  readonly id: string;
  readonly folder: string;
  readonly start: number;
  readonly end: number;
  readonly version: string | null;
  readonly kind: string | null;
  /** The session's own requests in order of time, and those of its subagents. */
  readonly main: readonly Request[];
  readonly side: readonly Request[];
  readonly events: readonly LoadEvent[];
  readonly calls: readonly Call[];
  readonly labels: Readonly<Record<string, string>>;
  /** Tokens of the first request (input, cache write, cache read). Null when the record begins after a compaction, so that the start is not in it. */
  readonly startTokens: number | null;
  /** Characters per token of the first request, when the record holds everything that was sent. */
  readonly ratio: number | null;
  readonly dollars: number;
  /** Shows servers / skills at all. When not, nothing can be said about what was loaded. */
  readonly showsServers: boolean;
  readonly showsSkills: boolean;
}

export const contextOf = (r: Request): number => r.input + r.write5m + r.write1h + r.read;
export const dollarsOf = (r: Request): number => (r.input * PRICE.input + r.write5m * PRICE.write5m + r.write1h * PRICE.write1h + r.read * PRICE.read + r.output * PRICE.output) / 1e6;
export const isCloud = (kind: string | null): boolean => kind !== null && /^remote/i.test(kind);
export const kindName = (kind: string | null): string => (kind === null ? "unknown" : kind === "cli" ? "terminal" : isCloud(kind) ? "cloud" : /^sdk/i.test(kind) ? "headless" : /vscode|jetbrains|ide/i.test(kind) ? "editor" : /desktop/i.test(kind) ? "desktop" : "other");

export function median(v: readonly number[]): number | null {
  if (v.length === 0) return null;
  const s = [...v].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

export function groupSessions(all: readonly { readonly file: RecordFile; readonly digest: Digest }[]): { readonly sessions: Session[]; readonly orphans: number } {
  // the oldest file first, so that a copy joins its original; which one is first changes only the session's id
  const files = [...all].sort((a, b) => a.digest.first - b.digest.first || a.digest.last - b.digest.last || (a.file.rel < b.file.rel ? -1 : 1));
  const parent = files.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] as number;
    while (parent[i] !== r) [parent[i], i] = [r, parent[i] as number];
    return r;
  };
  const join = (a: number, b: number): void => {
    const [x, y] = [find(a), find(b)];
    parent[Math.max(x, y)] = Math.min(x, y);
  };
  const owner = new Map<number, number>();
  const byId = new Map<string, number>();
  files.forEach(({ file, digest }, i) => {
    if (file.sub) return;
    for (const id of [file.session, digest.session]) if (id !== null) {
      const other = byId.get(id);
      // the file's own name wins over an id written inside, which a copy may have kept from its original
      if (other === undefined || id === file.session) byId.set(id, i);
    }
    for (let k = 0; k < digest.rows.length; k += ROW) {
      const key = digest.rows[k] as number;
      const first = owner.get(key);
      if (first === undefined) owner.set(key, i);
      else if (first !== i) join(first, i);
    }
  });
  let orphans = 0;
  files.forEach(({ file, digest }, i) => {
    if (!file.sub) return;
    const at = byId.get(file.session ?? digest.session ?? "");
    if (at === undefined) orphans++;
    else join(at, i);
  });
  const groups = new Map<number, number[]>();
  files.forEach(({ file }, i) => {
    const r = find(i);
    if (file.sub && r === i) return; // its session is gone
    groups.set(r, [...(groups.get(r) ?? []), i]);
  });
  const sessions: Session[] = [];
  for (const members of groups.values()) {
    const s = build(members.map((i) => files[i] as (typeof files)[number]));
    if (s !== null) sessions.push(s);
  }
  return { sessions: sessions.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1)), orphans };
}

function build(files: readonly { readonly file: RecordFile; readonly digest: Digest }[]): Session | null {
  const own = files.filter((f) => !f.file.sub);
  const rows = new Map<number, number[]>();
  // own files first: when a subagent's file repeats a message of its session, the message stays the session's
  for (const { digest } of [...own, ...files.filter((f) => f.file.sub)])
    for (let k = 0; k < digest.rows.length; k += ROW) {
      const row = digest.rows.slice(k, k + ROW);
      const was = rows.get(row[0] as number);
      if (was === undefined) rows.set(row[0] as number, row);
      else for (let j = 2; j < ROW - 1; j++) was[j] = Math.max(was[j] as number, row[j] as number);
    }
  const requests = [...rows.values()].map((r): Request => ({ time: r[1] as number, input: r[2] as number, write5m: r[3] as number, write1h: r[4] as number, read: r[5] as number, output: r[6] as number, flags: r[7] as number }));
  const order = (a: { readonly time: number }, b: { readonly time: number }): number => a.time - b.time;
  const main = requests.filter((r) => (r.flags & SIDE) === 0).sort(order);
  const first = main[0];
  if (first === undefined) return null; // opened and never used
  const seen = new Set<string>();
  const events = own.flatMap((f) => f.digest.events).filter((e) => {
    const id = JSON.stringify(e);
    return seen.has(id) ? false : (seen.add(id), true);
  }).sort((a, b) => a[0] - b[0]);
  // a skill of an account or a plug-in is listed as "prefix:name" and may be called by its name alone
  const listed = new Set(events.filter((e) => e[1] === "s").map((e) => e[2]));
  const byLast = new Map([...listed].map((n) => [n.slice(n.lastIndexOf(":") + 1), n]));
  const calls = new Map<number, Call>();
  for (const { digest } of files) for (const c of digest.calls) if (!calls.has(c[0])) calls.set(c[0], c[1] === "s" && !listed.has(c[2]) ? [c[0], "s", byLast.get(c[2]) ?? c[2], c[3]] : c);
  const lead = own[0] as (typeof own)[number];
  const cut = events.some((e) => e[1] === "c" && e[0] <= first.time);
  const start = contextOf(first);
  const [said, system, tools] = lead.digest.fit;
  const ratio = said > 0 && system > 0 && tools > 0 && start > 0 ? (said + system + tools) / start : NaN;
  const last = own.reduce((a, b) => (b.digest.last > a.digest.last ? b : a));
  return {
    id: lead.file.session ?? lead.digest.session ?? lead.file.rel, folder: lead.file.folder, start: first.time, end: Math.max(...files.map((f) => f.digest.last)),
    version: last.digest.version, kind: last.digest.kind, main, side: requests.filter((r) => (r.flags & SIDE) !== 0).sort(order), events, calls: [...calls.values()],
    labels: Object.assign({}, ...own.map((f) => f.digest.labels)) as Record<string, string>,
    startTokens: cut || start === 0 ? null : start, ratio: !cut && ratio >= 2 && ratio <= 6 ? ratio : null,
    dollars: requests.reduce((n, r) => n + dollarsOf(r), 0),
    showsServers: events.some((e) => e[1] === "M" || e[1] === "D"), showsSkills: events.some((e) => e[1] === "S"),
  };
}

export interface Ride {
  /** Characters when it was last (re)loaded. */
  readonly chars: number;
  /** Dollars for each token of it, over the whole session: written once, read by each later request, written again after a pause, gone after a compaction. */
  readonly dollarsPerToken: number;
}

/** What each loaded item cost in one session. Keys: `m:<server>`, `s:<skill>`, `a:<subagent>`. */
export function rides(s: Session, ratio: number): Map<string, Ride> {
  interface Live { readonly item: string; chars: number; readonly front: boolean; upTo: number | null }
  const live = new Map<string, Live>();
  const sum = new Map<string, { peak: number; spent: number; size: Map<string, number> }>();
  const put = (source: string, item: string, chars: number, front = false): void => {
    const was = live.get(source);
    // the same list announced twice while the first one is still there is not two lists
    if (was === undefined) live.set(source, { item, chars, front, upTo: null });
    else was.chars = Math.max(was.chars, chars);
    const all = sum.get(item) ?? { peak: 0, spent: 0, size: new Map<string, number>() };
    all.size.set(source, live.get(source)?.chars ?? chars);
    all.peak = [...all.size.values()].reduce((a, b) => a + b, 0);
    sum.set(item, all);
  };
  const apply = ([, kind, name, chars]: LoadEvent): void => {
    if (kind === "n" || kind === "i") put(`${kind}:${name}`, `m:${name}`, chars);
    else if (kind === "s" || kind === "a") put(`${kind}:${name}`, `${kind}:${name}`, chars);
    else if (kind === "d") put(`d:${name}`, `m:${name}`, chars, true);
    else if (kind === "D") {
      for (const [k, v] of live) if (v.front) live.delete(k);
    } else if (kind === "c") {
      // the lists lie in the conversation, and a compaction drops the conversation. The definitions lie before it and stay.
      for (const [k, v] of live) if (!v.front) live.delete(k);
    } else if (kind[0] === "-") live.delete(`${kind.slice(1)}:${name}`);
  };
  // The full list of tools is written down after the first answer, though the first request already held it.
  const at = s.events.findIndex((e) => e[1] === "D");
  const after = s.events.findIndex((e, i) => i > at && e[1] !== "d");
  const defs = at === -1 ? [] : s.events.slice(at, after === -1 ? undefined : after);
  defs.forEach(apply);
  const events = at === -1 ? s.events : [...s.events.slice(0, at), ...s.events.slice(at + defs.length)];
  let next = 0;
  for (const r of s.main) {
    for (; next < events.length && (events[next] as LoadEvent)[0] <= r.time; next++) apply(events[next] as LoadEvent);
    const fresh = r.input + r.write5m + r.write1h;
    const full = fresh === 0 ? PRICE.read : (r.input * PRICE.input + r.write5m * PRICE.write5m + r.write1h * PRICE.write1h) / fresh;
    let coming = 0;
    for (const v of live.values()) if (v.upTo === null && !v.front) coming += v.chars / ratio;
    const share = coming === 0 ? 1 : Math.min(1, fresh / coming);
    for (const v of live.values()) {
      let price: number;
      if (v.front) price = r.read > 0 ? PRICE.read : full;
      else if (v.upTo === null) {
        price = share * full + (1 - share) * PRICE.read;
        v.upTo = r.read + r.write5m + r.write1h;
      } else price = r.read > 0 && r.read >= 0.9 * v.upTo ? PRICE.read : full;
      (sum.get(v.item) as { spent: number }).spent += (v.chars * price) / 1e6;
    }
  }
  return new Map([...sum].map(([k, v]) => [k, { chars: v.peak, dollarsPerToken: v.peak === 0 ? 0 : v.spent / v.peak }]));
}

/** Requests whose price rests on an assumption. */
export function assumed(sessions: readonly Session[]): { readonly requests: number; readonly otherModel: number; readonly noLifetime: number } {
  const all = sessions.flatMap((s) => [...s.main, ...s.side]);
  return { requests: all.length, otherModel: all.filter((r) => (r.flags & OTHER_MODEL) !== 0).length, noLifetime: all.filter((r) => (r.flags & NO_LIFETIME) !== 0).length };
}
