// hfy start scan: everything the agent loads at the start of a session here, with its size and its use. Reads only.

import type { Places } from "../adapt/inventory.ts";
import { loadedItems } from "./items.ts";
import { isPlain } from "./names.ts";
import { PRICE_NOTE } from "./price.ts";
import { assumed, kindName } from "./sessions.ts";
import { DEFAULTS, gather, itemId, unusedItems, type UsedItem, type Usage } from "./usage.ts";

export interface Report {
  readonly project: string | null;
  readonly usage: Usage;
  readonly notices: readonly string[];
  readonly window: number;
}
export function takeReport(places: Places, window: number = DEFAULTS.window, write = false): Report {
  const loaded = loadedItems(places);
  const g = gather(places, loaded, window, write);
  // the scan says what a session loads now, the usage also what earlier sessions had
  const usage = write ? g.usage : { ...g.usage, items: g.usage.items.filter((i) => i.current) };
  return { project: g.project, usage, notices: [...loaded.notices, ...g.notices], window };
}

// ---- printing --------------------------------------------------------------------------------------------------------

/** A name we may not show becomes its kind and a number, for example "connector 3" (spec 4.7). */
export function shownNames(items: readonly UsedItem[]): Map<UsedItem, string> {
  const n = new Map<string, number>();
  return new Map(items.map((i) => {
    const at = (n.get(i.kind) ?? 0) + 1;
    n.set(i.kind, at);
    return [i, isPlain(i.name) && !i.name.startsWith("#") ? i.name : `${i.kind} ${at}`];
  }));
}
const whole = (n: number): string => Math.round(n).toLocaleString("en-US");
export const dollars = (n: number): string => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
export const plural = (n: number, one: string): string => `${whole(n)} ${one}${n === 1 ? "" : "s"}`;
export function table(rows: readonly (readonly string[])[], right: readonly number[]): string {
  const width = (rows[0] ?? []).map((_, c) => Math.max(...rows.map((r) => (r[c] as string).length)));
  return rows.map((r) => r.map((v, c) => (right.includes(c) ? v.padStart(width[c] as number) : v.padEnd(width[c] as number))).join("  ").trimEnd()).join("\n");
}
const countable = (i: UsedItem): boolean => i.key !== null;
const seenIn = (r: Report): boolean => r.usage.sessions.length > 0;
const tokensOf = (items: readonly UsedItem[]): number => items.reduce((n, i) => n + (i.tokens ?? 0), 0);
const head = (r: Report): string => `claude-code ${r.usage.agentVersion ?? "(version unknown)"}, project ${r.project ?? "(no number yet)"}`;
/** The measured start less all estimates: the agent's own text and tools, and the error of the estimates. */
const remainder = (u: Usage): number | null => (u.startTokens === null ? null : Math.max(0, Math.round(u.startTokens - tokensOf(u.items))));
const sorted = (items: readonly UsedItem[]): UsedItem[] => [...items].sort((a, b) => (b.tokens ?? -1) - (a.tokens ?? -1) || (itemId(a) < itemId(b) ? -1 : 1));
const notes = (r: Report): string => r.notices.map((n) => `note: ${n}\n`).join("");

export function renderScan(r: Report): string {
  const u = r.usage;
  const names = shownNames(u.items);
  const rest = remainder(u);
  const n = u.sessions.length;
  const rows = [
    ["kind", "name", "scope", "state", "changeable", "start tokens", "basis", "used", "last used"],
    ["builtin", "prompt and tools", "-", "fixed", "no", rest === null ? "?" : whole(rest), rest === null ? "unknown" : "remainder", "-", "-"],
    ...sorted(u.items).map((i) => [i.kind, names.get(i) as string, i.scope, "on", i.changeable, i.tokens === null ? "?" : whole(i.tokens), i.basis, countable(i) && seenIn(r) ? `${i.used}/${i.seen}` : "-", countable(i) && seenIn(r) ? i.lastUsed ?? "never" : "-"]),
  ];
  const can = u.items.filter((i) => i.changeable === "setting");
  const start = u.startTokens === null ? "start size: not measured, because no session of this project is on record." : `start size: ${whole(u.startTokens)} tokens (median of ${plural(u.measured, "session")}, measured).`;
  return `hfy start scan: ${head(r)}, session kind ${kindName(u.kind)}, ${plural(u.items.length, "item")}
${table(rows, [5])}
${start} Changeable: ${whole(tokensOf(can))}. Unused and changeable: ${whole(tokensOf(unusedItems(u.items)))}.
Sizes of single items are estimates (${u.ratio.toFixed(1)} characters a token, ${u.fitted ? "fitted on this project's records" : "a default"}). "used" = sessions that called it, of the last ${n} that had it loaded.
For skills, the agent's own report is the authority: /skill-doctor.
${notes(r)}`;
}

export function renderUsage(r: Report): string {
  const u = r.usage;
  const names = shownNames(u.items);
  const items = sorted(u.items.filter((i) => countable(i) && i.seen > 0));
  const unused = unusedItems(u.items);
  const never = items.filter((i) => i.used === 0);
  const cost = unused.reduce((n, i) => n + (i.dollars ?? 0), 0);
  const a = assumed(u.sessions);
  const rows = [
    ["kind", "name", "loaded", "used", "calls", "last used", "start tokens", "cost"],
    ...items.map((i) => [i.kind, names.get(i) as string, String(i.seen), String(i.used), String(i.calls), i.lastUsed ?? "never", i.tokens === null ? "?" : whole(i.tokens), i.dollars === null ? "?" : dollars(i.dollars)]),
  ];
  return `hfy start usage: ${head(r)}, the last ${plural(u.sessions.length, "session")} of ${u.onRecord} on record
${items.length === 0 ? "The records of these sessions do not show which items were loaded." : table(rows, [2, 3, 4, 6, 7])}
These sessions cost ${dollars(u.dollars)} at the assumed prices${u.startTokens === null ? "" : `. Start size: ${whole(u.startTokens)} tokens (median, measured)`}.
Loaded and never used: ${plural(never.length, "item")}. Of these, ${unused.length} can be switched off here and ${unused.length === 1 ? "was" : "were"} loaded in ${DEFAULTS.minSeen} sessions or more: ${whole(tokensOf(unused))} tokens at each start, ${dollars(cost)} in these sessions${u.dollars > 0 ? ` (${((100 * cost) / u.dollars).toFixed(1)}%)` : ""}.
"cost" counts one write, a cheap read for each later request, a new write after a pause, and nothing after a compaction unless the list came back.
${PRICE_NOTE}${a.otherModel === 0 ? "" : ` ${whole(a.otherModel)} of ${plural(a.requests, "request")} ran on another model, whose real price differs.`}${a.noLifetime === 0 ? "" : ` ${plural(a.noLifetime, "request")} did not say how long the cache was written for; five minutes was assumed.`}
${notes(r)}`;
}

export function asJson(r: Report): string {
  const u = r.usage;
  const names = shownNames(u.items);
  const a = assumed(u.sessions);
  const rest = remainder(u);
  const builtin = { id: "builtin:-:prompt and tools", kind: "builtin", name: "prompt and tools", scope: "-", on: true, changeable: "no", start_chars: null, start_tokens_est: rest, size_basis: rest === null ? "unknown" : "remainder", seen: null, used: null, last_used: null, pinned: false, calls: null, usd: null };
  return `${JSON.stringify({
    v: 1, agent: "claude-code", agent_version: u.agentVersion, project: r.project, session_kind: kindName(u.kind), start_tokens_measured: u.startTokens,
    items: [builtin, ...sorted(u.items).map((i) => ({ id: itemId(i), kind: i.kind, name: names.get(i), scope: i.scope, on: i.current, changeable: i.changeable, start_chars: i.chars, start_tokens_est: i.tokens, size_basis: i.basis, seen: countable(i) ? i.seen : null, used: countable(i) ? i.used : null, last_used: i.lastUsed, pinned: false, calls: countable(i) ? i.calls : null, usd: i.dollars }))],
    window: r.window, sessions: u.sessions.length, sessions_on_record: u.onRecord, chars_per_token: u.ratio, usd: u.dollars, unused: unusedItems(u.items).map((i) => itemId(i)), prices: PRICE_NOTE, requests: a.requests, requests_on_other_models: a.otherModel,
    notices: r.notices,
  }, null, 1)}\n`;
}
