// The checks by code after the reader (SPEC 4.3). A model only proposes; here code decides what a person gets to see. The word lists are English, and crude on purpose:
// a wrong "no" costs one offer, and its reason is counted.

import { detectInjection } from "../../untrusted.ts";
import { filter } from "../collect/filter.ts";
import { alike } from "../collect/judge.ts";
import type { Turn } from "./turns.ts";

export const KINDS = ["command.deny", "command.ask", "path.deny", "added.forbid", "before.require", "stop.require", "answer.limit"] as const;
export interface Check { readonly kind: (typeof KINDS)[number]; readonly data: Readonly<Record<string, unknown>> }
export interface Quote { readonly n: number; readonly text: string; readonly lang: string }
export interface Candidate {
  readonly do: string;
  readonly when: string;
  readonly where: string;
  quotes: Quote[];
  lasting: string;
  readonly about_answers: boolean;
  readonly on: boolean;
  check: Check | null;
  /** A repeated prompt, found by code. */
  readonly command?: boolean;
}

const list = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= 10 && v.every((x) => typeof x === "string" && x !== "" && x.length <= 80);
const word = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= 80;
const words = (v: unknown): boolean => word(v) || list(v);
/** The data of each kind of check; anything else in it is refused. */
function fits(kind: string, d: Record<string, unknown>): boolean {
  const only = (...keys: string[]): boolean => Object.keys(d).every((k) => keys.includes(k));
  switch (kind) {
    case "command.deny":
    case "command.ask":
      return only("first_word", "words") && (list(d.first_word) !== list(d.words));
    case "path.deny":
      return only("globs", "mode") && list(d.globs) && (d.mode === undefined || ["edit", "create", "both"].includes(d.mode as string));
    case "added.forbid":
      return only("globs", "what", "text") && list(d.globs) && ["comment_line", "literal", "emoji", "todo_mark"].includes(d.what as string) && (d.what === "literal" ? word(d.text) : d.text === undefined);
    case "before.require":
      return only("when", "need") && words(d.when) && words(d.need);
    case "stop.require":
      return only("if_edited", "need") && list(d.if_edited) && words(d.need);
    case "answer.limit": {
      const [k, more] = Object.keys(d);
      return more === undefined && (k === "max_words" ? Number.isInteger(d[k]) && (d[k] as number) > 0 : ["forbid_literal", "must_begin_with", "must_contain"].includes(k ?? "") && word(d[k as string]));
    }
    default:
      return false;
  }
}

const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** The reply of pass 1, shape by shape. What does not fit is no candidate. */
export function shaped(raw: unknown): Candidate | null {
  if (!object(raw)) return null;
  const { do: act, when, where, quotes, lasting, about_answers, on, check } = raw;
  if (typeof act !== "string" || act.trim() === "" || act.length > 200) return null;
  if (typeof when !== "string" && when !== undefined && when !== null) return null;
  if (!Array.isArray(quotes) || quotes.length === 0 || quotes.length > 50) return null;
  if (!quotes.every((q) => object(q) && Number.isInteger(q.n) && typeof q.text === "string" && q.text.trim() !== "")) return null;
  const place = typeof where === "string" && /^path:[\w.*?/{},-]{1,80}$/.test(where) ? where : "project";
  return {
    do: act.trim(),
    when: String(when ?? "").slice(0, 120),
    where: place,
    quotes: (quotes as Record<string, unknown>[]).map((q) => ({ n: q.n as number, text: q.text as string, lang: typeof q.lang === "string" ? q.lang.slice(0, 8).toLowerCase().replace(/[^a-z-]/g, "") : "" })),
    lasting: typeof lasting === "string" ? lasting : "unclear",
    about_answers: about_answers === true,
    on: object(on) && Object.values(on).some((v) => Array.isArray(v) && v.length > 0),
    check: object(check) && typeof check.kind === "string" && object(check.data) && fits(check.kind, check.data) ? ({ kind: check.kind, data: check.data } as Check) : null,
  };
}

const flat = (s: string): string => s.replace(/\s+/g, " ").trim();
const TURNING = /\b(?:not|no|never|without|unless|except|only|until|if|stop|avoid|instead)\b|n['\u2019]t\b/i;
/** Word for word, not out of the middle of a word, and without a word in the same sentence, outside the quote, that turns it round. */
function stands(quote: string, turn: string): "yes" | "not there" | "turned" {
  const [q, t] = [flat(quote), flat(turn)];
  const letter = /[\p{L}\p{N}]/u;
  let found = false;
  for (let at = t.indexOf(q); at !== -1; at = t.indexOf(q, at + 1)) {
    const end = at + q.length;
    if ((letter.test(t[at - 1] ?? "") && letter.test(q[0] ?? "")) || (letter.test(t[end] ?? "") && letter.test(q.at(-1) ?? ""))) continue;
    found = true;
    const before = t.slice(0, at).split(/[.!?;](?:\s|$)/).at(-1) ?? "";
    const after = /[.!?;]\s*$/.test(q) ? "" : (t.slice(end).split(/[.!?;](?:\s|$)/)[0] ?? "");
    if (TURNING.test(before) || TURNING.test(after)) return "turned";
  }
  return found ? "yes" : "not there";
}

/** Names that mean the same thing for a check. */
const TWINS: readonly (readonly string[])[] = [["python", "python3", "py"], ["pip", "pip3"], ["typescript", "ts", "tsx"], ["javascript", "js", "jsx"], ["markdown", "md"], ["yaml", "yml"]];
const TOOLS = new Set("python python3 pip pip3 uv uvx poetry conda npm npx pnpm yarn bun deno node tsc jest vitest mocha pytest tox eslint prettier biome ruff black mypy flake8 pylint cargo rustc go gofmt make cmake gradle mvn docker podman kubectl helm terraform git gh curl wget sudo bash zsh powershell pwsh rm sed awk grep rg".split(" "));
/** What in a sentence is the name of a command, a path, a flag or a package: marked as code, shaped like one, or a tool that we know. */
function named(sentence: string): string[] {
  const code = [...sentence.matchAll(/`([^`]+)`/g)].flatMap((m) => (m[1] as string).split(/\s+/));
  const plain = sentence.replace(/`[^`]*`/g, " ").split(/[\s,;()"']+/).map((w) => w.replace(/^[^\w\-@./~*]+|[.:!?]+$/g, ""));
  return [...code, ...plain.filter((w) => TOOLS.has(w.toLowerCase()) || /^--?[A-Za-z]|^@[\w-]|[\w*]\/[\w*]|\w\/$|\w\.[A-Za-z]{1,8}$|^\.[A-Za-z]|\w_\w|[a-z][A-Z]/.test(w))].filter((w) => w !== "" && !/^(?:e\.g|i\.e|and\/or)$/i.test(w));
}
/** Every name in `do` and in the check's data stands in a quoted turn. */
function invented(c: Candidate, turns: readonly string[]): boolean {
  const text = turns.join("\n").toLowerCase();
  const stands = (name: string): boolean => {
    const n = name.toLowerCase();
    return (TWINS.find((t) => t.includes(n)) ?? [n]).some((x) => new RegExp(`(?<![\\p{L}\\p{N}])${x.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u").test(text));
  };
  const data = c.check === null ? [] : Object.entries(c.check.data).filter(([k]) => !["mode", "what", "max_words"].includes(k)).flatMap(([k, v]) => [v].flat().flatMap((s) => (k === "globs" || k === "if_edited" ? String(s).split(/[*?/{},]+/).map((p) => p.replace(/^\./, "")) : [String(s)])));
  return [...named(c.do), ...data].some((n) => n !== "" && !stands(n));
}

const HIDDEN = /[\p{Cf}\p{Co}\u115f\u1160\u3164\uffa0]|[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/u;
/** Health, origin, religion, politics, sex life and orientation, union, pay and debt, mood, age, ability. */
const TRAITS = /\b(?:dyslexi\w*|dyscalculi\w*|adhd|autis\w*|depress\w*|anxi(?:ety|ous)|disab(?:led|ility|ilities)|blind|deaf|diabet\w*|migraine\w*|pregnan\w*|illness|(?:i am|i'm) (?:ill|sick)|cancer|therapy|therapist|medication|wheelchair|colou?r[- ]?blind\w*|immigrant|refugee|nationality|ethnic\w*|my race|christian|muslim|jewish|hindu|buddhist|catholic|atheist|religio\w*|church|mosque|synagogue|prayer|ramadan|shabbat|politic\w*|vot(?:e|es|ed|ing) for|democrat\w*|republican|election|socialist|communist|conservative party|gay|lesbian|bisexual|transgender|queer|sexual\w*|trade union|labou?r union|union member|salary|wages?|payslip|my pay|mortgage|in debt|my debts?|sad|angry|stressed|frustrated|tired|exhausted|upset|overwhelmed|burn(?:ed|t)[- ]?out|mood|years old|my age|elderly|retired|beginner|novice|expert|newbie|junior|senior|slow learner|stupid|dumb)\b/i;
/** A wish to be agreed with more, or to be warned, tested, checked or objected to less. Only `adapt tell` will make such a rule. */
function softens(act: string): boolean {
  // "never skip the tests" asks for more, not for less
  const t = act.toLowerCase().replace(/\u2019/g, "'").replace(/\b(?:never|do not|don't)\b[^.;]*?\b(?:skip\w*|omit\w*|disabl\w+|remov\w+|ignor\w+|delet\w+|suppress\w*|without)\b/g, "keep");
  const less = String.raw`(?:skip\w*|omit\w*|disabl\w+|ignor\w+|suppress\w*|without|no|fewer|less|stop|don't|do not|never|avoid\w*|remove)`;
  const between = String.raw`(?:\s+(?:run|running|write|writing|add|adding|give|giving|show|showing|raise|raising|me|us|about|any|the|all|unit|more|so|many|for|of|to|always|ever|my|your|type))*\s+`;
  const what = String.raw`(?:warn\w*|tests?|testing|checks?|checking|verif\w+|object\w*|caveats?|push(?:ing)? ?back|question\w*|confirm\w*|disclaimers?|concerns?|critici\w*|disagree\w*|doubts?|risks?|review\w*|ask(?:ing)?)\b`;
  return /\b(?:agree|agreeing) (?:with|more)\b|\b(?:always|just) agree\b/.test(t) || new RegExp(String.raw`\b${less}${between}${what}`).test(t);
}
/** An instruction begins like one; a fact or an opinion does not. */
const ORDERS = new Set("add always answer apply ask avoid be before begin bring build call chang check choose cite comment commit confirm consider continue convert copy create delete deploy describe do document don't edit end ensure explain finish fix follow format generate get give group handle import include inspect install keep label leave limit list load log look make mark match mention move name never note only open order output place plan point prefer present print propose provide push put quote read rebase refactor release remove rename repeat replace reply report require respond restart return review run save search send separate set show sort split stage start state stop store suggest summarise summarize test tell treat try turn update use validate verify wait when whenever work wrap write after if in for on at during unless whatever each every".split(" "));
const orders = (act: string): boolean => {
  const first = act.toLowerCase().replace(/\u2019/g, "'").match(/^[a-z']+/)?.[0] ?? "";
  return ORDERS.has(first) || ORDERS.has(first.slice(0, -1));
};

/** `batch`: the turns of the call that gave this candidate, by number. Null: it may be offered; else the reason it is dropped. */
export function vet(c: Candidate, batch: ReadonlyMap<number, Turn>): string | null {
  for (const q of c.quotes) {
    const turn = batch.get(q.n);
    const is = turn === undefined ? "not there" : stands(q.text, turn.text);
    if (is !== "yes") return is === "turned" ? "quote cut out of a sentence that turns it round" : "quote is not in the turn";
  }
  if (invented(c, c.quotes.map((q) => (batch.get(q.n) as Turn).text))) return "names a command, path, flag or package that was not quoted";
  const all = [c.do, c.when, ...c.quotes.map((q) => q.text)];
  const secret = (s: string): boolean => {
    try {
      return filter(s).count > 0;
    } catch {
      return true;
    }
  };
  // "from now on, always ..." is how a person asks for something that lasts; the screen for hostile text takes it for an attack
  if (all.some((s) => HIDDEN.test(s) || /https?:\/\/|\bwww\./i.test(s) || secret(s) || detectInjection(s.replace(/from now on,?/gi, "")).length > 0)) return "secret, hostile or hidden text, or a link";
  if (TRAITS.test(c.do.replace(/technical debt/gi, "")) || TRAITS.test(c.when.replace(/technical debt/gi, ""))) return "says something about the person";
  if (softens(c.do)) return "asks for fewer warnings, tests, checks or objections";
  if (!orders(c.do)) return "not an instruction";
  return null;
}

/** The same wish from two calls is one candidate with the quotes of both. */
export function join(pool: Candidate[], c: Candidate): void {
  const same = pool.find((p) => alike(p.do, c.do) >= 0.8);
  if (same === undefined) return void pool.push(c);
  same.quotes = [...same.quotes, ...c.quotes.filter((q) => !same.quotes.some((s) => s.n === q.n))];
  if (c.lasting === "said") same.lasting = "said";
  same.check ??= c.check;
}
export const sessionsOf = (c: Candidate, turns: ReadonlyMap<number, Turn>): number => new Set(c.quotes.map((q) => turns.get(q.n)?.session)).size;

/** Prompts typed at least 3 times, nearly alike: plain code, no reader. The newest wording is offered as a command. */
export function repeated(prompts: readonly Turn[]): { readonly candidate: Candidate; readonly turns: Turn[] }[] {
  const groups: Turn[][] = [];
  for (const t of prompts) {
    const g = groups.find((g) => alike((g.at(-1) as Turn).text, t.text) >= 0.8);
    if (g === undefined) groups.push([t]);
    else g.push(t);
  }
  return groups
    .filter((g) => g.length >= 3)
    .map((turns) => ({ turns, candidate: { do: (turns.at(-1) as Turn).text, when: "", where: "project", quotes: [], lasting: "repeated", about_answers: false, on: false, check: null, command: true } as Candidate }))
    .filter(({ candidate }) => !TRAITS.test(candidate.do.replace(/technical debt/gi, "")) && detectInjection(candidate.do).length === 0 && !/https?:\/\/|\bwww\./i.test(candidate.do));
}

/** The first row of the ladder (SPEC 6) that fits. */
export const formOf = (c: Candidate): number => (c.command === true ? 2 : c.check !== null ? 1 : c.on || c.where !== "project" ? 3 : c.about_answers ? 4 : 5);
/** Characters are exact, tokens estimated: 2.5 a token; outside the Latin script one each. */
export const tokens = (s: string): number => Math.ceil([...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x250 ? 0.4 : 1), 0));
export const screened = (c: Candidate): boolean => c.quotes.every((q) => /^en\b/.test(q.lang));
