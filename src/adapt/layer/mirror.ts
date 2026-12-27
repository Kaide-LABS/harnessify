// Minute 2 of `adapt start`: what a request costs before the first word, and what could go. Code only counts; nothing is changed here.

import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { bound, described, notRead, overrides, ownFile, ruleFiles, sessions } from "./hosts/claude-start.ts";
import { readSmall } from "./read.ts";
import type { PartName, Places, Session, Skill } from "./hosts/claude-start.ts";

const DAY = 86_400_000;
const WINDOW = { days: 30, sessions: 20, last: 10, alike: 0.6 };

export interface Item {
  readonly name: string;
  /** Tokens saved at each start by listing only the name. */
  readonly tokens: number;
  readonly chars: number;
  readonly uses: number;
  /** Came with Claude Code: `/doctor` says it never proposes to switch those off. */
  readonly builtIn: boolean;
  readonly why: string;
}
export interface Mirror {
  /** Tokens before the first word: median of the last sessions, and the newest one. Null: not measured. */
  readonly start: number | null;
  readonly newest: number | null;
  /** The same two, if text of a kind that is not known was there before the first word. */
  readonly startHigh: number | null;
  readonly newestHigh: number | null;
  readonly measured: number;
  readonly headless: boolean;
  /** Tokens of each part (estimated); absent: the session files do not show it. */
  readonly parts: Partial<Record<PartName, number>>;
  readonly perToken: number;
  /** Characters of the part `mcp` of the newest measured session, by server. */
  readonly servers: Readonly<Record<string, number>>;
  /** `perToken` could not be measured and is the figure `/doctor` counts with. */
  readonly assumed: boolean;
  /** Sessions of the last 30 days, the skills in the list and those called in them. */
  readonly recent: number;
  readonly listed: number;
  readonly used: number;
  readonly offers: readonly Item[];
  /** Would be offered once there are enough sessions. */
  readonly early: readonly Item[];
  /** Skills that can not be switched from a project: they come with a plug-in or an account. */
  readonly elsewhere: number;
  /** Characters of descriptions that are cut off now because the list is over its limit; room that is freed goes to them first. */
  readonly cut: number;
  /** Cut-off skills whose length can not be read: freed room may go to them. */
  readonly unknown: number;
  readonly unread: number;
  /** Settings and rule files that are there and were not read. */
  readonly refused: number;
}

const median = (v: readonly number[]): number | null => {
  const s = [...v].sort((a, b) => a - b);
  return s.length === 0 ? null : Math.round(((s[(s.length - 1) >> 1] as number) + (s[s.length >> 1] as number)) / 2);
};
const words = (t: string): Set<string> => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
/** Shared words divided by all words. */
export function overlap(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  const both = [...x].filter((w) => y.has(w)).length;
  return both === 0 ? 0 : both / (x.size + y.size - both);
}

type Frees = Pick<Mirror, "cut" | "perToken"> & { readonly unknown?: number };
/** What a set of items frees at each start at most: all of its descriptions. */
export const most = (m: Frees, items: readonly Item[]): number => Math.max(0, Math.round(items.reduce((n, i) => n + i.chars, 0) / m.perToken));
/**
 * What it frees at least. Room that is freed goes to cut-off descriptions first; how much of it they take depends on the limit of the list, which is written nowhere. So with a cut
 * list the truth lies between this and `most`.
 */
export const freed = (m: Frees, items: readonly Item[]): number => ((m.unknown ?? 0) > 0 ? 0 : Math.max(0, Math.round((items.reduce((n, i) => n + i.chars, 0) - m.cut) / m.perToken)));

export function look(p: Places, now = Date.now()): Mirror {
  const { sessions: all, unread } = sessions(p);
  const typed = all.filter((s) => !s.headless && !s.copy);
  const from: readonly Session[] = typed.some((s) => s.start !== null) ? typed : all;
  const measured = from.filter((s) => s.start !== null).slice(0, WINDOW.last);
  const newest = measured[0];
  const start = median(measured.map((s) => s.start as number));
  const startHigh = median(measured.map((s) => s.high as number));
  // 4 is what `/doctor` counts with; less would claim more
  const ratio = measured.find((s) => s.ratio !== null)?.ratio ?? null;
  const perToken = ratio ?? 4;
  const parts: Mirror["parts"] = {};
  for (const [part, chars] of Object.entries(newest?.parts ?? {})) parts[part as PartName] = Math.round(chars / perToken);

  const recent = typed.filter((s) => s.last >= now - WINDOW.days * DAY);
  const uses = new Map<string, number>();
  const once = new Map(all.filter((s) => s.last >= now - WINDOW.days * DAY).flatMap((s) => s.calls.map((c) => [c.key, c.name])));
  for (const c of once.values()) uses.set(c, (uses.get(c) ?? 0) + 1);
  const listing: readonly Skill[] = from.find((s) => s.listing !== null)?.listing ?? [];
  const set = overrides(p);
  let cut = 0;
  let unknown = 0;
  let elsewhere = 0;
  const calls = (s: Skill): number => (uses.get(s.name) ?? 0) + (s.other === null || s.other === s.name ? 0 : (uses.get(s.other) ?? 0));
  const open: (Skill & { uses: number; file: string | null; saved: number })[] = [];
  // a cut description can stand in full in the list of another session
  const known = new Map(all.flatMap((s) => s.listing ?? []).filter((s) => s.about !== "").map((s) => [s.name, s.about.length]));
  for (const s of listing) {
    const prefixed = s.name.includes(":");
    const file = prefixed ? null : ownFile(p, s.name);
    const how = set.get(s.name);
    // only the name stands there: chosen by somebody, or cut off by the limit of the list
    if (s.about === "" && (how === undefined || how === "on")) {
      const length = (file === null ? null : described(file, bound(p, file))) ?? known.get(s.name) ?? null;
      if (length === null) unknown++;
      else cut += length + 2; // with the colon and space before it
    }
    if (prefixed) {
      elsewhere++;
      continue;
    }
    const saved = s.chars - s.name.length - 2;
    if (saved > 0 && (how === undefined || how === "on")) open.push({ ...s, uses: calls(s), file, saved });
  }
  const item = (s: (typeof open)[number], why: string): Item => ({ name: s.name, tokens: Math.round(s.saved / perToken), chars: s.saved, uses: s.uses, builtIn: s.file === null, why });
  const unused = open.filter((s) => s.uses === 0).map((s) => item(s, `not called in ${recent.length} sessions`));
  const enough = recent.length >= WINDOW.sessions;
  const chosen = new Map((enough ? unused : []).map((i) => [i.name, i]));
  // of two that say nearly the same, the less used one; the other stays listed in full
  const kept = new Set<string>();
  for (const [i, a] of open.entries())
    for (const b of open.slice(i + 1)) {
      if (overlap(a.about, b.about) < WINDOW.alike) continue;
      const [stays, goes] = b.uses > a.uses ? [b, a] : [a, b];
      if (chosen.has(goes.name) || kept.has(goes.name) || chosen.has(stays.name)) continue;
      kept.add(stays.name);
      chosen.set(goes.name, item(goes, `says nearly the same as ${stays.name}, and was called less or as often`));
    }
  const byPrice = (a: Item, b: Item): number => b.tokens - a.tokens || a.name.localeCompare(b.name);
  return {
    start, newest: newest?.start ?? null, startHigh, newestHigh: newest?.high ?? null, measured: measured.length, headless: from !== typed && measured.length > 0, parts, perToken, servers: newest?.servers ?? Object.create(null), assumed: ratio === null,
    recent: recent.length, listed: listing.length, used: listing.filter((s) => calls(s) > 0).length,
    offers: [...chosen.values()].sort(byPrice), early: (enough ? [] : unused.filter((i) => !chosen.has(i.name))).sort(byPrice), elsewhere, cut, unknown, unread, refused: notRead(p),
  };
}

export interface Dead { readonly file: string; readonly line: number; readonly names: string; readonly text: string }
/** Lines of the rule files that name a file that is not there. Only shown; nobody's rule file is written. Careful rather than complete: a name with a folder and an ending, in backticks. */
export function deadLines(p: Places): Dead[] {
  const found: Dead[] = [];
  for (const file of ruleFiles(p)) {
    const text = readSmall(file, bound(p, file));
    if (typeof text !== "string") continue;
    for (const [i, line] of text.split(/\r?\n/).entries())
      for (const [, name] of line.matchAll(/`((?:[\w.-]+\/)+[\w.-]+\.[A-Za-z][A-Za-z0-9]{0,7})(?::\d+)?`/g)) {
        if (!(name as string).startsWith("..") && [p.project, dirname(file)].some((at) => existsSync(resolve(at, name as string)))) continue;
        found.push({ file: file.startsWith(p.claude) ? join("~/.claude", relative(p.claude, file)) : relative(p.project, file), line: i + 1, names: name as string, text: line.trim().slice(0, 100) });
        break;
      }
  }
  return found;
}
