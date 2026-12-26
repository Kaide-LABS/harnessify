// Corrections per 100 assistant turns, from the records alone. A turn is one answer of the assistant to a prompt that the person typed. It counts at most once, however many signs there are.

import { judge } from "./judge.ts";
import type { Verdict } from "./judge.ts";
import type { Envelope } from "./types.ts";

/** Each sign names the event it was read from. */
export interface Sign { readonly event: string; readonly kind: string; readonly verdict: Verdict; readonly why: string }
export interface Turn { readonly id: string; readonly session: string; readonly at: string; readonly verdict: Verdict; readonly signs: readonly Sign[]; /** The person said yes or no about it. */ readonly judged?: boolean }
/** A prompt that follows an answer: what a person can label by hand. */
export interface Case { readonly event: string; readonly text: string; readonly before: string | null; readonly verdict: Verdict; readonly why: string }
export interface Counted { readonly turns: readonly Turn[]; readonly cases: readonly Case[]; /** Prompts without any answer, for example taken back at once. */ readonly unanswered: number; /** Turns that no person began. */ readonly others: number; /** Messages that came so often, word for word, that they are taken for scheduled ones. */ readonly repeated: number }

/** A scheduled prompt that its session file does not mark as one can only be known by coming again. */
export const REPEATS = 3;
const LONG = 40;
/** What is the same in every copy of a long prompt; null: short, or a command. One that was too long to keep is known by its lengths only. */
const wording = (r: Envelope): string | null => {
  if (r.kind !== "prompt.submitted" || r.author !== "person" || typeof r.body.command === "string") return null;
  if (r.text !== null) return r.text.length < LONG ? null : r.text;
  return r.body.text_left_out === "long" ? JSON.stringify([r.body.chars, r.body.pasted_chars, r.body.quoted_chars]) : null;
};

const turnOf = (r: Envelope): string => /^turn:(.+)$/.exec(r.source.ref ?? "")?.[1] ?? "";
interface Draft { id: string; session: string; at: string; opener: Envelope | null; replied: boolean; signs: Sign[]; judged: boolean }

/** What the person said about a sign, by its event: is it a correction? */
export type Said = Readonly<Record<string, Verdict>>;
export function countTurns(records: readonly Envelope[], said: Said = {}): Counted {
  const turns = new Map<string, Draft>();
  const cases: Case[] = [];
  const last = new Map<string, Envelope>();
  const sorted = [...records].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const get = (r: Envelope): Draft => {
    const id = `${r.subject.session} ${turnOf(r)}`;
    let t = turns.get(id);
    if (t === undefined) turns.set(id, (t = { id: turnOf(r), session: r.subject.session ?? "", at: r.at, opener: null, replied: false, signs: [], judged: false }));
    return t;
  };
  const ours = sorted.filter((r) => turnOf(r) !== "");
  const times = new Map<string, number>();
  for (const r of ours) {
    const w = wording(r);
    if (w !== null) times.set(w, (times.get(w) ?? 0) + 1);
  }
  let repeated = 0;
  for (const r of ours) if (r.kind === "action.replied") get(r).replied = true;
  const questions = new Set(ours.filter((r) => r.kind === "action.turn" && r.body.asked === true).map(turnOf));
  for (const r of ours) {
    const t = get(r);
    // the person knows better than any rule; where they could not tell either, it stays as it was
    const yours = said[r.id] === "unclear" ? undefined : said[r.id];
    const sign = (verdict: Verdict, why: string, on = t): void => {
      const v = yours ?? verdict;
      if (yours !== undefined) on.judged = true;
      if (v !== "no") on.signs.push({ event: r.id, kind: r.kind, verdict: v, why: yours === undefined ? why : "you said so" });
    };
    if (r.kind === "prompt.submitted") {
      const session = r.subject.session ?? "";
      const before = last.get(session);
      last.set(session, r);
      const during = r.body.while_working === true;
      if (!during && t.opener === null) t.opener = r;
      const about = during ? t : before === undefined ? undefined : turns.get(`${session} ${turnOf(before)}`);
      const scheduled = said[r.id] === undefined && (times.get(wording(r) ?? "") ?? 0) >= REPEATS;
      if (scheduled) repeated++;
      if (scheduled || r.author !== "person" || about === undefined || !about.replied || about.opener?.author !== "person") continue;
      const asked = before?.author === "person" ? before.text : null;
      let j = judge(r.text, typeof r.body.command === "string" ? r.body.command : null, asked);
      if (j.why === "begins with no" && questions.has(about.id)) j = { verdict: "unclear", why: "begins with no, but Claude had ended with a question" };
      sign(j.verdict, j.why, about);
      if (r.text !== null) cases.push({ event: r.id, text: r.text, before: asked, verdict: j.verdict, why: j.why });
    } else if (r.kind === "action.interrupted" && r.author === "person") sign("yes", "you stopped it");
    else if (r.kind === "action.tool" && r.body.refused_by_person === true) sign("unclear", "you refused a step");
    else if (r.kind.startsWith("outcome.edit_")) sign(r.body.unsure === true ? "unclear" : "yes", r.kind === "outcome.edit_reverted" ? "its edit was undone" : "its edit was mostly rewritten");
  }
  const all = [...turns.values()];
  const mine = all.filter((t) => t.opener?.author === "person");
  return {
    cases,
    repeated,
    unanswered: mine.filter((t) => !t.replied).length,
    others: all.filter((t) => t.replied && t.opener?.author !== "person").length,
    turns: mine.filter((t) => t.replied).map(({ id, session, at, signs, judged }) => ({ id, session, at, signs, judged, verdict: signs.some((s) => s.verdict === "yes") ? "yes" : signs.length > 0 ? "unclear" : "no" })),
  };
}

export interface Rate { readonly yes: number; readonly no: number; readonly unclear: number; /** Per 100 turns that are clear; null if there are none. */ readonly rate: number | null; /** If no, or if every, unclear turn were a correction. */ readonly low: number; readonly high: number }
export function rateOf(turns: readonly Turn[]): Rate {
  const n = (v: Verdict): number => turns.filter((t) => t.verdict === v).length;
  const [yes, no, unclear, all] = [n("yes"), n("no"), n("unclear"), Math.max(1, turns.length)];
  return { yes, no, unclear, rate: yes + no === 0 ? null : (100 * yes) / (yes + no), low: (100 * yes) / all, high: (100 * (yes + unclear)) / all };
}

/** mulberry32: the same seed draws the same. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
export function shuffle<T>(all: readonly T[], next: () => number): T[] {
  const out = [...all];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export interface Split { readonly sessions: number; readonly a: number; readonly b: number; readonly difference: number; /** How often a split by chance differs at least as much. */ readonly p: number; /** 95 of 100 splits by chance differ by less than this. */ readonly noise: number }
export const FEWEST = 8;
/** The A/A check: sessions are put into two groups by lot, two and two in blocks of four, although nothing differed between them. Then the lots are drawn anew 2,000 times to see what chance alone does. */
export function splitAA(turns: readonly Turn[], seed: number, rounds = 2000): Split | null {
  const by = new Map<string, { at: string; yes: number; all: number }>();
  for (const t of turns) {
    const s = by.get(t.session) ?? { at: t.at, yes: 0, all: 0 };
    by.set(t.session, s);
    if (t.at < s.at) s.at = t.at;
    if (t.verdict !== "unclear") s.all++;
    if (t.verdict === "yes") s.yes++;
  }
  const sessions = [...by.values()].filter((s) => s.all > 0).sort((x, y) => (x.at < y.at ? -1 : 1));
  if (sessions.length < FEWEST) return null;
  const next = random(seed);
  const draw = (): { a: number; b: number } => {
    const sum: [{ yes: number; all: number }, { yes: number; all: number }] = [{ yes: 0, all: 0 }, { yes: 0, all: 0 }];
    for (let i = 0; i < sessions.length; i += 4) {
      const lots = shuffle([0, 1, 0, 1] as const, next);
      sessions.slice(i, i + 4).forEach((s, k) => {
        const g = sum[lots[k] as 0 | 1];
        g.yes += s.yes;
        g.all += s.all;
      });
    }
    return { a: (100 * sum[0].yes) / Math.max(1, sum[0].all), b: (100 * sum[1].yes) / Math.max(1, sum[1].all) };
  };
  const { a, b } = draw();
  const difference = Math.abs(a - b);
  const chance = Array.from({ length: rounds }, () => (({ a, b }) => Math.abs(a - b))(draw())).sort((x, y) => x - y);
  return { sessions: sessions.length, a, b, difference, p: (1 + chance.filter((d) => d >= difference - 1e-9).length) / (1 + rounds), noise: chance[Math.floor(rounds * 0.95)] as number };
}
