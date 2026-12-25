#!/usr/bin/env -S node --no-warnings
// adapt on | off | status | show | count | ask | forget: records how one person works with Claude Code, on their own computer, and counts corrections. Changes nothing about Claude Code's behaviour.

import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { program } from "../../git.ts";
import { onlyMine } from "./access.ts";
import { allSources, room, take } from "./core.ts";
import { countTurns, FEWEST, random, rateOf, shuffle, splitAA } from "./count.ts";
import type { Case, Turn } from "./count.ts";
import { limit } from "./gitrun.ts";
import { mayPlug, outdated, plug, plugged, pluginFolder, unplug } from "./plugin.ts";
import { idOf } from "./seal.ts";
import { homeOf, LARGEST, newId, real, replaceFile, Store } from "./store.ts";
import type { Config, Project } from "./store.ts";
import type { Envelope, Source } from "./types.ts";
import { answers, fileOf, QUESTIONS, write } from "./sources/about.ts";

const USAGE = `adapt records how you work with Claude Code, on this computer only, and counts how often you correct it.
It sends nothing anywhere, asks no AI model, and changes nothing about how Claude Code behaves.

  adapt on                 the sources there are, and what each one collects
  adapt on SOURCE          switch one source on, for this project
  adapt off [SOURCE]       switch it off again; without a name, all of them for this project
  adapt status             what is on, and whether it works
  adapt show [WORD]        what is recorded, in plain words; WORD: a source, or the number of one event
  adapt count              corrections per 100 answers of Claude
        count --list       each counted correction, with its event
        count --aa         the check that the count finds no difference where there is none
        count --label      label 100 of your prompts by hand;  count --compare  compares
  adapt ask                three questions about you (source: about)
  adapt forget EVENT       one event; or: forget project, forget everything

  --project DIR            another folder than the one you are in
`;
class Problem extends Error {}

const argv = process.argv.slice(2);
const words: string[] = [];
const flags = new Map<string, string>();
for (let i = 0; i < argv.length; i++) {
  const a = argv[i] as string;
  if (["--project", "--seed", "--last"].includes(a)) flags.set(a, argv[++i] ?? "");
  else if (["--list", "--aa", "--label", "--compare", "--yes", "--help", "-h"].includes(a)) flags.set(a, "");
  else if (a.startsWith("-")) flags.set("unknown", a);
  else words.push(a);
}
const say = (text = ""): void => void process.stdout.write(`${text}\n`);
const store = new Store(homeOf());
const sources = await allSources();
const one = (n: number, word: string): string => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
const day = (iso: string): string => iso.slice(0, 16).replace("T", " ");

function folder(): string {
  const given = resolve(flags.get("--project") || process.cwd());
  if (statSync(given, { throwIfNoEntry: false })?.isDirectory() !== true) throw new Problem("That project folder does not exist.");
  const here = real(given);
  for (let top = here; ; top = dirname(top)) {
    if (existsSync(join(top, ".git"))) return top;
    if (dirname(top) === top) return here;
  }
}
function settings(): Config {
  const c = store.config();
  if (c === null) throw new Problem("Nothing is recorded: no source was ever switched on. `adapt on` shows what there is.");
  return c;
}
function mine(c = settings()): [string, Project] {
  const id = store.find(c, folder());
  if (id === null) throw new Problem(`Nothing is recorded for ${folder()}.`);
  return [id, c.projects[id] as Project];
}
const named = (name: string): Source => {
  const s = sources.find((s) => s.manifest.name === name);
  if (s === undefined) throw new Problem(`There is no source "${name.slice(0, 40)}". There are: ${sources.map((s) => s.manifest.name).join(", ")}.`);
  return s;
};
function change<T>(work: () => T): T {
  const done = store.alone("config", 5000, () => ({ value: work() }));
  if (done === null) throw new Problem("Another `adapt` command is at work, or was stopped. Try again in ten seconds.");
  return done.value;
}
const wanted = (c: Config): string[] => [...new Set(Object.values(c.projects).flatMap((p) => sources.filter((s) => p.on[s.manifest.name] !== undefined).flatMap((s) => s.hooks ?? [])))].sort();
const claudeHome = (): string => resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"));

/** Outside the project, and not from any folder that a package can fill. */
function findGit(project: string): string | null {
  const path = process.env.PATH;
  try {
    process.env.PATH = (path ?? "").split(delimiter).filter((p) => !/[\\/]node_modules([\\/]|$)/.test(p)).join(delimiter);
    return program(project);
  } catch {
    return null;
  } finally {
    process.env.PATH = path ?? "";
  }
}

/** Lets every source that reads by itself do so. */
function pull(id: string): void {
  limit(30_000);
  const done = store.alone(id, 5000, () => {
    const c = settings();
    store.expire(id);
    for (const s of sources) {
      if (s.read === undefined || c.projects[id]?.on[s.manifest.name] === undefined) continue;
      const r = room(store, c, id, s.manifest.name);
      try {
        const { stored, refused } = take(store, c, id, s, s.read(r.desk), true);
        r.keep();
        if (stored > 0) say(`${s.manifest.name}: ${one(stored, "new event")}.`);
        if (refused > 0) say(`${s.manifest.name}: ${one(refused, "event")} not stored, because the filter or a rule refused them.`);
      } catch (e) {
        say(`${s.manifest.name}: could not be read (${reason(e)}). What was recorded before is unchanged.`);
      }
      for (const n of r.notes) say(`${s.manifest.name}: ${n}.`);
    }
    return true;
  });
  if (done === null) say("New events were not read just now, because a session is writing. What follows is what was there before.");
}
const reason = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? (e as Error).message;

function switchOn(name: string): void {
  const s = named(name);
  const path = folder();
  let id = "";
  change(() => {
    if (s.hooks !== undefined) mayPlug(store.config()?.claude ?? claudeHome());
    onlyMine(store.home);
    const old = store.config();
    const free = old === null || !Object.values(old.projects).some((p) => Object.keys(p.on).length > 0);
    if (!free && old.claude !== claudeHome()) throw new Problem(`Sources are on for the Claude Code folder ${old.claude}, but this command would use ${claudeHome()}. Switch those off first.`);
    const c: Config = { v: 1, person: old?.person ?? newId("p"), key: old?.key ?? newId("p") + newId("p") + newId("p"), projects: old?.projects ?? {}, git: findGit(path) ?? old?.git ?? null, claude: claudeHome() };
    const known = Object.entries(c.projects).find(([, p]) => p.path === path);
    id = known?.[0] ?? newId("proj");
    const on = { ...known?.[1].on, [name]: known?.[1].on[name] ?? { grant: newId("g"), since: new Date().toISOString() } };
    const next = { ...c, projects: { ...c.projects, [id]: { path, on } } };
    store.saveConfig(next);
    try {
      if (wanted(next).length > 0) plug(next.claude, store.home, wanted(next));
    } catch (e) {
      if (old === null) rmSync(store.configFile, { force: true });
      else store.saveConfig(old);
      throw e;
    }
  });
  say(`${name} is on for ${path}.`);
  say(`It collects: ${s.manifest.collects}`);
  say(`For: ${s.manifest.used_for}`);
  if (s.hooks !== undefined) say(`Sessions of Claude Code that start from now on are seen; those already open are not. What it needs lies in ${pluginFolder(claudeHome())}.`);
  say(`Off again: adapt off ${name}`);
  pull(id);
}

function switchOff(name: string | undefined): void {
  if (name !== undefined) named(name);
  let c: Config;
  try {
    c = settings();
  } catch (e) {
    if (e instanceof Problem) throw e;
    // off has to work, whatever became of our settings
    const left = unplug(claudeHome());
    return say(`Our settings could not be read (${reason(e)}), so the connection to Claude Code was taken out for all projects.${leftAlone(left)}`);
  }
  const [id, p] = mine(c);
  const gone = Object.keys(p.on).filter((n) => name === undefined || n === name);
  if (gone.length === 0) return say(name === undefined ? "Nothing was on here." : `${name} was not on here.`);
  let left: string[] = [];
  let saved = true;
  change(() => {
    const now = settings();
    const on = Object.fromEntries(Object.entries(now.projects[id]?.on ?? {}).filter(([n]) => !gone.includes(n)));
    const next = { ...now, projects: { ...now.projects, [id]: { path: p.path, on } } };
    try {
      store.saveConfig(next);
    } catch {
      saved = false;
    }
    if (!saved || wanted(next).length === 0) left = unplug(now.claude);
    else plug(now.claude, store.home, wanted(next));
  });
  if (!saved) return say(`Our settings could not be written, so the connection to Claude Code was taken out for all projects.${leftAlone(left)}`);
  say(`Off for ${p.path}: ${gone.join(", ")}. What was recorded is still there; \`adapt forget project\` removes it.${leftAlone(left)}`);
  if (gone.some((n) => sources.find((s) => s.manifest.name === n)?.hooks !== undefined)) say("Sessions that are still open record nothing more either, but may report a failed hook until you start them anew.");
}
const leftAlone = (left: readonly string[]): string => (left.length === 0 ? "" : ` Left alone, because it did not come from this tool: ${left.join(", ")}.`);

function status(): void {
  const c = settings();
  for (const [id, p] of Object.entries(c.projects)) {
    const on = Object.keys(p.on);
    const { records, unknown, damaged } = store.read(id);
    const size = statSync(store.events(id), { throwIfNoEntry: false })?.size ?? 0;
    say(`${p.path}`);
    say(`  on: ${on.length === 0 ? "nothing" : Object.entries(p.on).map(([n, g]) => `${n} (since ${day(g.since)})`).join(", ")}`);
    say(`  ${one(records.length, "event")}, ${Math.ceil(size / 1000).toLocaleString("en")} KB${records.length === 0 ? "" : `, the newest recorded ${day(records.reduce((a, r) => (r.recorded_at > a ? r.recorded_at : a), ""))} (UTC)`}`);
    if (unknown > 0) say(`  ${one(unknown, "line")} of another version, kept but not read`);
    if (damaged > 0) say(`  ${one(damaged, "damaged line")}, not read`);
    if (size > LARGEST) say("  THE RECORD IS FULL (50 MB): nothing more is added until you forget something");
    if (on.includes("hooks") && !records.some((r) => r.source.adapter === "hooks")) say("  no session has been recorded live yet; if you have worked here since, it does not work (tried with Claude Code 2.1.328 and 2.1.358; 2.1.250 did not load it)");
  }
  const events = wanted(c);
  if (events.length > 0 && !plugged(c.claude)) say(`The connection to Claude Code is missing from ${pluginFolder(c.claude)}. Switch a source on again to repair it.`);
  else if (events.length > 0 && outdated(c.claude, store.home, events)) say("Claude Code runs an older copy of this program. `adapt on hooks` renews it.");
  if (c.git === null) say("git was not found outside the project.");
  if (existsSync(store.failureFile()))
    try {
      const f = JSON.parse(readFileSync(store.failureFile(), "utf8")) as { at: string; during: string; reason: string };
      say(`Last failure: ${day(f.at)} (UTC), at ${f.during}: ${f.reason}.`);
    } catch {
      say("There was a failure, but its note can not be read.");
    }
  say(`Everything lies in ${store.home}${process.platform === "win32" ? "" : ", readable only by you"}. Words that must never be stored: one in a line in ${store.listFile}`);
}

const plainWords = (r: Envelope): string => {
  const b = r.body;
  switch (r.kind) {
    case "prompt.submitted":
      if (r.author !== "person") return "a prompt that you did not type (its words are not kept)";
      return `you${b.while_working === true ? ", while Claude was working" : ""}: ${b.command === null ? "" : `${b.command} `}${r.text === null ? (b.command === null ? `[${b.text_left_out === "long" ? `${b.chars} characters, too long to keep` : "no words kept"}]` : "") : JSON.stringify(r.text)}${b.pasted_spans === 0 ? "" : ` [${one(Number(b.pasted_chars), "character")} pasted, not kept]`}`;
    case "action.replied":
      return "Claude answered";
    case "action.interrupted":
      return r.author === "person" ? "you stopped Claude" : "something else than you stopped Claude";
    case "action.tool":
      return `Claude used ${b.tool}${b.skill === null ? "" : ` (${b.skill})`}${b.refused_by_person === true ? ", you refused it" : b.ok === true ? "" : ", it failed"}`;
    case "outcome.edit_reverted":
    case "outcome.edit_rewritten":
      return `an edit by Claude was ${r.kind === "outcome.edit_reverted" ? "undone" : "mostly rewritten"} after ${one(Number(b.minutes), "minute")}: ${b.surviving} of ${one(Number(b.lines), "line")} left${b.unsure === true ? " (not sure that it was you)" : ""}`;
    default:
      return `${r.kind}, written by ${r.author}: ${r.text === null ? JSON.stringify(b) : JSON.stringify(r.text)}`;
  }
};

function show(word: string | undefined): void {
  const [id, p] = mine();
  const { records, unknown, damaged } = store.read(id);
  if (word?.startsWith("sig_")) {
    const r = records.find((r) => r.id === word);
    if (r === undefined) throw new Problem("There is no such event here.");
    return say(`${plainWords(r)}\n\nAll that is stored of it:\n${JSON.stringify(r, null, 1)}`);
  }
  if (word !== undefined) named(word);
  const some = records.filter((r) => word === undefined || r.source.adapter === word).sort((a, b) => (a.at < b.at ? -1 : 1));
  const last = Number(flags.get("--last") ?? 30);
  if (!Number.isInteger(last) || last < 1) throw new Problem("--last needs a whole number above 0.");
  say(`Recorded for ${p.path}: ${one(some.length, "event")}${some.length > last ? `, here the last ${last} (--last N for more)` : ""}. Times are UTC.`);
  for (const [kind, n] of [...some.reduce((m, r) => m.set(r.kind, (m.get(r.kind) ?? 0) + 1), new Map<string, number>())].sort()) say(`  ${String(n).padStart(6)}  ${kind}`);
  for (const r of some.slice(-last)) say(`${day(r.at)}  ${r.id}  ${plainWords(r)}`);
  if (unknown + damaged > 0) say(`Not shown: ${one(unknown, "line")} of another version, ${one(damaged, "damaged line")}.`);
}

const number = (n: number | null): string => (n === null ? "none" : n.toFixed(1));
function count(): void {
  const [id] = mine();
  pull(id);
  const read = store.read(id);
  const { turns, cases, unanswered, others } = countTurns(read.records);
  if (read.damaged + read.unknown > 0) say(`Not counted: ${one(read.damaged, "damaged line")}, ${one(read.unknown, "line")} of another version.`);
  if (flags.has("--aa")) return aa(turns);
  if (flags.has("--compare")) return compare(id, cases);
  const r = rateOf(turns);
  if (turns.length === 0) return say("No answer of Claude to a prompt of yours is recorded yet, so there is nothing to count.");
  if (flags.has("--list")) {
    for (const t of turns.filter((t) => t.verdict !== "no")) say(`${day(t.at)}  ${t.verdict === "yes" ? "CORRECTION" : "unclear   "}  ${t.signs.map((s) => `${s.why} (${s.event})`).join("; ")}`);
    return say("`adapt show EVENT` shows what is behind each one.");
  }
  say(`Corrections per 100 answers: ${number(r.rate)}`);
  say(`  ${one(turns.length, "answer")} to prompts that you typed, in ${one(new Set(turns.map((t) => t.session)).size, "session")}`);
  say(`  ${r.yes} corrected, ${r.no} not, ${r.unclear} unclear and counted as neither`);
  say(`  If no unclear one was a correction: ${number(r.low)}. If all were: ${number(r.high)}.`);
  const why = new Map<string, number>();
  for (const t of turns.filter((t) => t.verdict === "yes")) for (const s of new Set(t.signs.filter((s) => s.verdict === "yes").map((s) => (s.kind === "prompt.submitted" ? "your next prompt said so (plain rules for English; check them with --label)" : s.why)))) why.set(s, (why.get(s) ?? 0) + 1);
  for (const [w, n] of why) say(`    ${String(n).padStart(4)}  ${w}`);
  if (unanswered > 0) say(`  Left out: ${one(unanswered, "prompt")} without an answer, for example taken back at once.`);
  if (others > 0) say(`  Left out: ${one(others, "answer")} to something that you did not type.`);
}

function aa(turns: readonly Turn[]): void {
  const seed = Number(flags.get("--seed") ?? 1);
  if (!Number.isInteger(seed)) throw new Problem("--seed needs a whole number.");
  const s = splitAA(turns, seed);
  if (s === null) return say(`Too little to check: it takes at least ${FEWEST} sessions with clear answers.`);
  say(`${s.sessions} sessions, put into two groups by lot, although nothing differed between them.`);
  say(`Corrections per 100 answers: ${number(s.a)} and ${number(s.b)}. Difference ${number(s.difference)}; chance alone gives as much in ${(100 * s.p).toFixed(0)} of 100 draws.`);
  say(s.p > 0.05 ? "No difference shows, as it should be." : `A DIFFERENCE SHOWS WHERE THERE IS NONE. That happens by chance in 5 of 100 checks: try --seed ${seed + 1} and --seed ${seed + 2}. If it stays, the measure is not to be trusted.`);
  say(`With this much data, a real change has to be larger than about ${number(s.noise)} per 100 answers to be told from chance.`);
}

interface Labels { drawn: string[]; labels: Record<string, "yes" | "no" | "unclear"> }
const labelFile = (id: string): string => join(store.dir(id), "labels.json");
const labels = (id: string): Labels => (existsSync(labelFile(id)) ? (JSON.parse(readFileSync(labelFile(id), "utf8")) as Labels) : { drawn: [], labels: {} });

const input = createInterface({ input: process.stdin });
const typedLines = input[Symbol.asyncIterator]();
async function question(text: string): Promise<string | null> {
  process.stdout.write(text);
  const next = await typedLines.next();
  if (next.done === true) say();
  return next.done === true ? null : String(next.value).trim();
}

async function label(): Promise<void> {
  const [id] = mine();
  pull(id);
  const { cases } = countTurns(store.read(id).records);
  const all = labels(id);
  const there = new Map(cases.map((c) => [c.event, c]));
  all.drawn = all.drawn.filter((e) => there.has(e));
  if (all.drawn.length < 100) all.drawn.push(...shuffle(cases.map((c) => c.event).filter((e) => !all.drawn.includes(e)), random(Number(flags.get("--seed") ?? 1))).slice(0, 100 - all.drawn.length));
  if (all.drawn.length === 0) return say("There is no prompt yet that follows an answer.");
  if (all.drawn.length < 100) say(`Only ${one(all.drawn.length, "prompt")} can be drawn so far; the test in the design wants 100.`);
  say("Did this prompt correct what Claude had just done: ask for the same again, reject it or redirect it?\ny = yes, n = no, u = I can not tell, q = stop here (what you did is kept). What the program thinks is not shown.");
  for (const [i, e] of all.drawn.entries()) {
    if (all.labels[e] !== undefined) continue;
    const c = there.get(e) as Case;
    say(`\n${i + 1} of ${all.drawn.length}\n  before: ${c.before === null ? "(not kept)" : JSON.stringify(c.before)}\n  now:    ${JSON.stringify(c.text)}`);
    let a: string | null;
    do a = await question("  y/n/u/q: ");
    while (a !== null && !/^[ynuq]$/i.test(a));
    if (a === null || /q/i.test(a)) break;
    all.labels[e] = /y/i.test(a) ? "yes" : /n/i.test(a) ? "no" : "unclear";
    replaceFile(labelFile(id), JSON.stringify(all));
  }
  compare(id, cases);
}

function compare(id: string, cases: readonly Case[]): void {
  const all = labels(id);
  const n = { same: 0, missed: 0, extra: 0, unclear: 0, you: 0 };
  for (const c of cases) {
    const l = all.labels[c.event];
    if (l === undefined) continue;
    if (l === "unclear") n.you++;
    else if (c.verdict === "unclear") n.unclear++;
    else if (c.verdict === l) n.same++;
    else if (l === "yes") n.missed++;
    else n.extra++;
  }
  const clear = n.same + n.missed + n.extra;
  if (clear + n.unclear + n.you === 0) return say("Nothing is labelled yet: adapt count --label");
  say(`\nLabelled: ${clear + n.unclear + n.you}. The rules agree with you in ${n.same} of the ${clear} that both find clear${clear === 0 ? "" : ` (${Math.round((100 * n.same) / clear)} of 100)`}.`);
  say(`  ${n.missed} corrections missed, ${n.extra} seen where there was none.`);
  say(`  ${n.unclear} clear to you but unclear to the rules; ${n.you} that you could not tell.`);
  if (clear + n.unclear + n.you < 100) say("The design wants 100 labels before it judges.");
  else say(n.same >= 0.85 * clear ? "The design asks for 85 of 100 where both are clear: reached." : "The design asks for 85 of 100 where both are clear: NOT reached. Then the count should rest only on stops and undone edits.");
}

async function ask(): Promise<void> {
  const c = settings();
  const [id, p] = mine(c);
  if (p.on.about === undefined) throw new Problem("First switch the source on: adapt on about");
  const { desk } = room(store, c, id, "about");
  const all = answers(desk);
  if (process.stdin.isTTY || flags.has("--yes")) {
    say("Three questions. An empty line leaves an answer as it is. Please leave out health, faith, politics and the like, and other people's names.");
    for (const q of QUESTIONS) {
      say(`\n${q.ask}`);
      for (const old of all[q.kind] ?? []) say(`  now: ${old}`);
      const given: string[] = [];
      for (let a = await question("> "); a !== null && a !== ""; a = q.kind === "statement.wish" ? await question("> ") : null) given.push(a);
      if (given.length > 0) all[q.kind] = q.kind === "statement.wish" ? [...new Set([...(all[q.kind] ?? []), ...given])] : given;
    }
    write(desk, all);
  } else if (!existsSync(fileOf(desk))) write(desk, all);
  say(`\nYour answers lie in ${fileOf(desk)}. You can edit them there.`);
  pull(id);
}

async function sure(what: string): Promise<void> {
  if (flags.has("--yes")) return;
  if (!/^y(es)?$/i.test((await question(`${what} This can not be undone. Type yes: `)) ?? "")) throw new Problem("Nothing was removed.");
}
async function forget(what: string | undefined): Promise<void> {
  if (what === undefined) throw new Problem("Say what: the number of an event (sig_...), project, or everything.");
  if (what === "everything") {
    await sure("All records, for all projects, your list of words, and all switches will be removed.");
    let claude = claudeHome();
    try {
      claude = store.config()?.claude ?? claude;
    } catch {
      // damaged settings are removed like the rest
    }
    const left = unplug(claude);
    for (const f of store.ours()) rmSync(f, { recursive: true, force: true });
    const others = existsSync(store.home) ? readdirSync(store.home).map((f) => join(store.home, f)) : [];
    if (existsSync(store.home) && others.length === 0) rmSync(store.home, { recursive: true });
    return say(`Everything is gone from our files, and nothing is switched on.${leftAlone([...left, ...others])} Backups and the disk itself may still hold older copies; this program can not reach those.`);
  }
  const c = settings();
  const [id, p] = mine(c);
  if (what === "project") {
    await sure(`All records of ${p.path} will be removed, and its sources switched off.`);
    if (Object.keys(p.on).length > 0) switchOff(undefined);
    change(() => {
      const now = settings();
      store.saveConfig({ ...now, projects: Object.fromEntries(Object.entries(now.projects).filter(([k]) => k !== id)) });
    });
    if (store.alone(id, 10_000, () => (rmSync(store.dir(id), { recursive: true, force: true }), true)) === null) throw new Problem("A session is writing just now. Run the command again in ten seconds.");
    return say(`All records of ${p.path} are gone from our files. Claude Code's own session files were not touched.`);
  }
  if (!/^sig_[0-9a-f]{20}$/.test(what)) throw new Problem("That is not the number of an event. `adapt show` lists them.");
  const removed = store.alone(id, 10_000, () => {
    const n = store.remove(id, (_, line) => line.includes(`"${what}"`));
    if (n === 0) return 0;
    store.addForgotten(id, [what]); // so that it does not come back when the session files are read again
    const all = labels(id);
    if (all.drawn.includes(what)) {
      delete all.labels[what];
      replaceFile(labelFile(id), JSON.stringify({ drawn: all.drawn.filter((e) => e !== what), labels: all.labels }));
    }
    for (const s of sources) s.forget?.(room(store, c, id, s.manifest.name).desk, (key) => idOf(c.key, key) === what);
    return n;
  });
  if (removed === null) throw new Problem("A session is writing just now. Run the command again in ten seconds.");
  say(removed === 0 ? "There is no such event here. Nothing was removed." : `The event is gone from our files. If it came from a session file of Claude Code, it is still there: we do not change those.`);
}

function list(): void {
  let on: Project["on"] = {};
  const c = store.config();
  const id = c === null ? null : store.find(c, folder());
  if (id !== null) on = c?.projects[id]?.on ?? {};
  say(`Sources for ${folder()}:\n`);
  for (const { manifest: m } of sources) say(`${m.name}: ${on[m.name] === undefined ? "off" : "ON"}\n  Collects: ${m.collects}\n  For: ${m.used_for}\n`);
  say("Switch one on: adapt on NAME");
}

async function main(): Promise<void> {
  const [command, word, ...more] = words;
  if (command === undefined || flags.has("--help") || flags.has("-h")) return say(USAGE);
  if (flags.has("unknown")) throw new Problem(`Unknown option ${flags.get("unknown")?.slice(0, 40)}. adapt --help shows what there is.`);
  if (more.length > 0) throw new Problem(command === "on" ? "One source at a time." : "Too many words. adapt --help shows what there is.");
  if (command === "on") return word === undefined ? list() : switchOn(word);
  if (command === "off") return switchOff(word);
  if (command === "status") return status();
  if (command === "show") return show(word);
  if (command === "count") return flags.has("--label") ? label() : count();
  if (command === "ask") return ask();
  if (command === "forget") return forget(word);
  throw new Problem(`Unknown command "${command.slice(0, 40)}". adapt --help shows what there is.`);
}

process.stdout.on("error", () => process.exit(0)); // the reader of a pipe went away
try {
  await main();
} catch (e) {
  process.stderr.write(`${e instanceof Problem ? e.message : `It did not work: ${reason(e)}.`}\n`);
  process.exitCode = 1;
}
input.close();
