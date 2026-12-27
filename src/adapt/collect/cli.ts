#!/usr/bin/env -S node --no-warnings
// adapt on | off | status | show | count | ask | forget: records how one person works with Claude Code, on their own computer, and counts corrections. Changes nothing about Claude Code's behaviour.

import { existsSync, readFileSync, readdirSync, rmdirSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { program } from "../../git.ts";
import { clear, held, look, off, told } from "../layer/holds.ts";
import type { Held } from "../layer/holds.ts";
import { beforeForgetting, forgetLedger, listOfChanges, Refused, staying } from "../layer/ledger.ts";
import { onlyMine } from "./access.ts";
import { repeats, wordsOf } from "./again.ts";
import { allSources, notTheirs, Off, room, stillOn, take } from "./core.ts";
import { countTurns, FEWEST, random, rateOf, REPEATS, shuffle, splitAA } from "./count.ts";
import type { Case, Said, Sign, Turn } from "./count.ts";
import { memo } from "./form.ts";
import { limit } from "./gitrun.ts";
import { claudeHome, connections, mayPlug, outdated, plug, plugged, pluginFolder, unplug } from "./plugin.ts";
import { notice } from "./old.ts";
import { rebuild } from "./rebuild.ts";
import { idOf } from "./seal.ts";
import { full, homeOf, LARGEST, ListProblem, newId, replaceFile, same, Store, trim, WHERE } from "./store.ts";
import type { Config, Project } from "./store.ts";
import type { Envelope, Source } from "./types.ts";
import { foldersOf } from "../layer/forget.ts";
import { damaged, markForgotten } from "../layer/forgotten.ts";
import { byAgent } from "../../agent.ts";
import { fromHost, whyRefused } from "../layer/hosts/claude.ts";
import { forgetLayer, forgetLooks, layerHome, readerStatus, run as layer } from "../layer/screens.ts";
import { sizes } from "../layer/size.ts";

const USAGE = `adapt records how you work with Claude Code, on this computer only, and counts how often you correct it.
It keeps labels from fixed lists, never your words. It changes nothing about how Claude Code behaves. Only "adapt read" sends what you typed, and only after your own yes;
"adapt check-skills" may look up names of packages on the internet, and only if you installed its second checker.

  adapt on                 the sources there are, and what each one collects
  adapt on SOURCE          switch one source on, for this project
  adapt off [SOURCE]       switch it off again; without a name, all of them for this project
  adapt status             what is on, and whether it works
  adapt rebuild            make labels of the records of an earlier version and remove the words in them; asks first
  adapt show [WORD]        what was understood, in plain words; WORD: a source, or the number of one event
  adapt count              corrections per 100 answers of Claude
        count --list       each counted correction, with its event
        count --aa         the check that the count finds no difference where there is none
        count --settle     asks you about each unclear one; your answers count from then on
        count --label      label 100 of your prompts by hand;  count --compare  compares
  adapt ask                three questions about you, with answers to choose from (source: about)
  adapt forget EVENT       one event; or: forget project, forget everything
  adapt start              what a request costs before your first word, and what could go (start --help)
  adapt undo [CHANGE]      put back what adapt start or adapt servers changed

  adapt servers            the connected servers and claude.ai connectors: where from, cost, use; take one away (servers --help)
  adapt check-servers [NAME]  what a server starts and the texts it sends Claude; starts nothing

  adapt read --once        ask a small model what you keep saying; shows everything first, sends after your yes
  adapt sends [N]          what was sent

  adapt check-skills       what Claude Code loads here, and what of it runs by itself (check-skills --help)
  adapt pack look FOLDER   what is in a pack that somebody else made, and what of it runs by itself (pack --help)

  adapt sizes              how big your jobs of the last 30 days were: numbers only, nothing is sent or changed

  --project DIR            another folder than the one you are in; for off and forget also the old
                           path of a project that was moved or deleted
`;
class Problem extends Error {}

const argv = process.argv.slice(2);
// first, whatever is asked for: words that an earlier version left. On the other stream, so that a list to share stays as it is
// (`forget` says it at its end, when it is known what is still there)
if (argv[0] !== "rebuild" && argv[0] !== "forget") process.stderr.write(notice());
// the commands of the adapt layer have their own words and options
if (argv[0] === "start" || argv[0] === "undo") process.exit(await (await import("../layer/mirror-cli.ts")).main(argv));
if (argv[0] === "servers" || argv[0] === "check-servers") process.exit(await (await import("../layer/servers.ts")).main(argv));
const words: string[] = [];
const flags = new Map<string, string>();
for (let i = 0; i < argv.length; i++) {
  const a = argv[i] as string;
  if (["--project", "--seed", "--last", "--daily"].includes(a)) flags.set(a, argv[++i] ?? "");
  else if (["--list", "--aa", "--settle", "--label", "--compare", "--once", "--yes", "--help", "-h"].includes(a)) flags.set(a, "");
  else if (a.startsWith("-")) flags.set("unknown", a);
  else words.push(a);
}
const say = (text = ""): void => void process.stdout.write(`${text}\n`);
const store = new Store(homeOf());
const { sources, broken } = await allSources();
const one = (n: number, word: string): string => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
const day = (iso: string): string => iso.slice(0, 16).replace("T", " ");

/** The folder that is meant; it need not be there any more. */
function meant(): string {
  let here = "";
  try {
    here = process.cwd();
  } catch {
    here = process.env.PWD ?? "/"; // it was deleted under our feet
  }
  return full(resolve(here, flags.get("--project") || "."));
}
/** The folder to switch on: the whole repository. But a home folder that is in git as a whole is not one project. */
function folder(): string {
  const here = meant();
  if (look(here) !== "there") throw new Problem(look(here) === "gone" ? "That project folder does not exist." : `That project folder can not be looked at: ${here}`);
  const home = full(homedir());
  for (let top = here; ; top = dirname(top)) {
    if (existsSync(join(top, ".git"))) return same(home + sep).startsWith(same(top.endsWith(sep) ? top : top + sep)) ? here : top;
    if (dirname(top) === top) return here;
  }
}
function settings(): Config {
  const c = store.config();
  if (c !== null) return c;
  const h = heldIn(null);
  throw new Problem(`${clear(h) ? "Nothing is recorded: no source is switched on, on this computer." : off(h, "on this computer")} \`adapt on\` shows what there is.${told(h)}`);
}
/** What is still held: for one folder, or with null for the whole computer. */
const heldIn = (folder: string | null): Held => held(dirname(store.home), folder);
/** Projects of which there is a folder here. */
const recorded = (): string[] => (orNull(() => store.projects()) ?? []).filter((id) => existsSync(store.dir(id)));
/** Where each project lies, also one that the settings no longer name or that can not be read from them. */
function known(c: Config | null): Config {
  const beside = recorded().flatMap((id) => {
    const path = orNull(() => readFileSync(join(store.dir(id), WHERE), "utf8"));
    return path === null ? [] : [[id, { path, on: {} }] as const];
  });
  return { ...(c as Config), projects: { ...Object.fromEntries(beside), ...c?.projects } };
}
/** Why there is nothing to work on here. It says that nothing is recorded only if nothing of ours can be about this folder. */
function nothing(c: Config | null, words: string): Problem {
  const here = meant();
  const h = heldIn(here);
  const id = orNull(() => store.at(known(c), here));
  const more = `${id === null ? "" : `\n${UNNAMED(known(c).projects[id]?.path ?? here)}`}${told(h, id === null)}`;
  return new Problem(more === "" ? `${words} is recorded for ${here}.` : `${off(h, `for ${here}`)} No event can be shown for it.${more}`);
}
/** The settings, or null and why there are none. For what has to work whatever became of them. */
function anySettings(): { c: Config | null; why: string } {
  try {
    return { c: store.config(), why: "" };
  } catch (e) {
    return { c: null, why: reason(e) };
  }
}
/** Is what is written read by the person alone: no file, no pipe, and not Claude Code, which would send it on? */
const ownScreen = (): boolean => process.stdout.isTTY === true && process.env.CLAUDECODE === undefined && byAgent() === undefined && !fromHost();
/** How many words the list has, or why it can not be used: then the sources store nothing. */
const listState = (): string => {
  try {
    return store.listed(ownScreen());
  } catch (e) {
    return `${(e as Error).message} Until then no source stores anything.`;
  }
};
const isThere = (path: string): boolean => look(path) === "there";
function mine(c = settings()): [string, Project] {
  const id = orNull(() => store.at(c, meant()));
  if (id !== null) return [id, c.projects[id] as Project];
  throw nothing(c, "Nothing");
}
/** The project of this folder, for a command that reads its record: one that can not be read is named. */
function reading(): [string, Project] {
  const [id, p] = mine();
  mustRead(id, p.path);
  return [id, p];
}
/** A folder that can not be looked into reads as empty: so it is asked first. */
const readable = (id: string): ReturnType<Store["read"]> | null => (look(store.dir(id)) === "blind" ? null : orNull(() => store.read(id)));
function mustRead(id: string, path: string): void {
  if (readable(id) === null) throw new Problem(`The record for ${path} can not be read: ${store.events(id)}`);
  if (unnamed(id, path)) throw new Problem(`${UNNAMED(path)} Then a source can be switched on again.`);
  if (existsSync(store.dir(id)) && store.old(id).length > 0) throw new Problem(`The records of ${path} are from an earlier version. First decide about them: \`adapt rebuild\` or \`adapt forget project\`.`);
}
/** Is there another folder of records for this project? So it is when our settings were lost: a second folder beside it would hide it, so none is begun, and nothing is said about one alone. */
const unnamed = (id: string, path: string): boolean => Object.entries(known(anySettings().c).projects).some(([other, p]) => other !== id && same(p.path) === same(path));
const UNNAMED = (path: string): string => `There are records of ${path} that our settings no longer name: \`adapt forget project\` removes them.`;
const named = (name: string): Source => {
  const s = sources.find((s) => s.manifest.name === name);
  if (broken.includes(name)) throw new Problem(`The source ${name} can not be loaded.`);
  if (s === undefined) throw new Problem(`There is no source "${name.slice(0, 40)}". There are: ${sources.map((s) => s.manifest.name).join(", ")}.`);
  return s;
};
function change<T>(work: () => T): T {
  const done = store.alone("config", 5000, () => (store.sweep(), { value: work() }));
  if (done === null) throw new Problem("Another `adapt` command is at work, or was stopped. Try again in ten seconds.");
  return done.value;
}
const wanted = (c: Config): string[] => [...new Set(Object.values(c.projects).flatMap((p) => sources.filter((s) => p.on[s.manifest.name] !== undefined).flatMap((s) => s.hooks ?? [])))].sort();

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
      const name = s.manifest.name;
      const grant = c.projects[id]?.on[name]?.grant;
      if (s.read === undefined || grant === undefined) continue;
      let asked = 0;
      // weeks of sessions take a while. In that time others have to see that we are still at work, and we have to see whether the person still wants it
      const go = (): boolean => {
        if (Date.now() - asked < 200) return true;
        asked = Date.now();
        store.still(id);
        if (!stillOn(store, id, name, grant)) throw new Off("switched off in the meantime");
        return true;
      };
      const r = room(store, c, id, name, go);
      try {
        const { stored, refused } = take(store, c, id, s, s.read(r.desk), true);
        r.keep();
        if (stored > 0) say(`${name}: ${one(stored, "new event")}.`);
        if (refused > 0) say(`${name}: ${one(refused, "event")} not stored, because they did not fit the form.`);
      } catch (e) {
        say(`${name}: could not be read (${reason(e)}). What was recorded before is unchanged.`);
      }
      for (const n of r.notes) say(`${name}: ${n}.`);
    }
    const by = ["history", "hooks"].find((name) => c.projects[id]?.on[name] !== undefined);
    if (by !== undefined)
      try {
        const grant = c.projects[id]?.on[by]?.grant;
        const go = (): boolean => {
          store.still(id);
          if (!stillOn(store, id, by, grant)) throw new Off("switched off in the meantime");
          return true;
        };
        repeats(store, id, room(store, c, id, by, go).desk);
      } catch (e) {
        say(`Messages that came again and again could not be looked for (${reason(e)}).`);
      }
    return true;
  });
  if (done === null) say("New events were not read just now, because a session is writing. What follows is what was there before.");
}
/** A file beside the records, written by a command that waited for the person. Meanwhile the project can have been forgotten: then nothing is written. */
function write(id: string, work: () => void): void {
  const done = existsSync(store.dir(id)) ? store.alone(id, 5000, () => (existsSync(store.dir(id)) && anySettings().c?.projects[id] !== undefined ? (work(), "written") : "gone")) : "gone";
  if (done === "gone") throw new Problem("This project was forgotten in the meantime. Nothing was written.");
  if (done === null) throw new Problem("A session is writing just now. Run the command again in ten seconds.");
}
/** An error of the system about a file can quote what stands in it: that is not said. */
const reason = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? (e instanceof SyntaxError ? "a file of ours is damaged" : (e as Error).message);

function switchOn(name: string): void {
  const s = named(name);
  const path = folder();
  let id = "";
  try {
    store.names();
  } catch (e) {
    say((e as Error).message);
    throw new Problem("Nothing was switched on, and nothing was stored.");
  }
  if (s.hooks !== undefined) mayPlug(store.config()?.claude ?? claudeHome());
  onlyMine(store.home);
  change(() => {
    const old = store.config();
    const free = old === null || !Object.values(old.projects).some((p) => Object.keys(p.on).length > 0);
    if (!free && old.claude !== claudeHome()) throw new Problem(`Sources are on for the Claude Code folder ${old.claude}, but this command would use ${claudeHome()}. Switch those off first.`);
    const c: Config = { v: 2, person: old?.person ?? newId("p"), key: old?.key ?? newId("p") + newId("p") + newId("p"), projects: old?.projects ?? {}, git: findGit(path) ?? old?.git ?? null, claude: claudeHome() };
    const known = Object.entries(c.projects).find(([, p]) => p.path === path);
    id = known?.[0] ?? newId("proj");
    mustRead(id, path); // before anything is written
    const on = { ...known?.[1].on, [name]: known?.[1].on[name] ?? { grant: newId("g"), since: new Date().toISOString() } };
    const next = { ...c, projects: { ...c.projects, [id]: { path, on } } };
    store.saveConfig(next);
    replaceFile(join(store.dir(id), WHERE), path);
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
  if (s.hooks !== undefined) say(`Sessions of Claude Code that start from now on are seen. One that is already open is seen too if \`hooks\` or \`git\` was on for any project when it began. What it needs lies in ${pluginFolder(claudeHome())}.`);
  say(`Off again: adapt off ${name}`);
  say(store.listed(ownScreen()));
  pull(id);
}

const disconnect = (): string[] => connections(store.configFile).flatMap(unplug);
/** What a source remembers from one time to the next names files and sessions. Only the person's own answers stay. */
function dropMemory(id: string, names: readonly string[] | null): void {
  if (!existsSync(store.dir(id))) return;
  if (look(store.dir(id)) === "blind") return say(`This can not be looked at, so what a source remembers there stays: ${store.dir(id)}`);
  const done = store.alone(id, 5000, () => {
    for (const f of existsSync(store.dir(id)) ? readdirSync(store.dir(id)) : []) if (f !== "about-answers.json" && /^[a-z][a-z0-9-]*-.*\.(?:json|tmp)$/.test(f) && (names === null || names.some((n) => f.startsWith(`${n}-`)))) rmSync(join(store.dir(id), f), { force: true });
    return true;
  });
  if (done === null) say("Names of files that Claude edited may still be there, because a session is writing. Run the command again in ten seconds.");
}

/** `forgetting`: the records are about to be removed, so nothing is said about them staying. */
function switchOff(name: string | undefined, forgetting = false): void {
  const { c, why } = anySettings();
  if (c === null) {
    // off has to work, whatever became of our settings
    const left = disconnect();
    for (const id of recorded()) dropMemory(id, null);
    const h = heldIn(null);
    return say(why === "" ? `${off(h, "on this computer")}${leftAlone(left)}${told(h)}` : `Our settings could not be read (${why}), so the connection to Claude Code was taken out for all projects.${leftAlone(left)}`);
  }
  const [id, p] = mine(c);
  if (name !== undefined && p.on[name] === undefined && !broken.includes(name)) named(name);
  const gone = Object.keys(p.on).filter((n) => name === undefined || n === name);
  let left: string[] = [];
  let trouble = "";
  const save = (): void =>
    change(() => {
      const now = settings();
      const on = Object.fromEntries(Object.entries(now.projects[id]?.on ?? {}).filter(([n]) => !gone.includes(n)));
      const next = { ...now, projects: { ...now.projects, [id]: { path: p.path, on } } };
      try {
        store.saveConfig(next);
      } catch {
        trouble = "Our settings could not be written, so the connection to Claude Code was taken out for all projects.";
      }
      if (trouble !== "" || wanted(next).length === 0) left = unplug(now.claude);
      else
        try {
          plug(now.claude, store.home, wanted(next));
        } catch (e) {
          trouble = `Off for ${p.path}: ${gone.join(", ")}. But the connection to Claude Code could not be renewed for your other projects (${reason(e)}). Switch a source on again there to repair it.`;
        }
    });
  try {
    if (gone.length > 0) save();
  } catch (e) {
    if (e instanceof Problem) throw e;
    left = disconnect(); // not even a lock can be written
    trouble = `Our settings could not be written (${reason(e)}), so the connection to Claude Code was taken out for all projects.`;
  }
  // `git` looks at nothing any more without `hooks`, so what it waits for would stay
  dropMemory(id, name === undefined ? null : name === "hooks" ? ["hooks", "git"] : [name]);
  if (trouble !== "") return say(`${trouble}${leftAlone(left)}`);
  if (gone.length === 0) return say(name === undefined ? `Nothing was on for ${p.path}.` : `${name} was not on for ${p.path}.`);
  say(`Off for ${p.path}: ${gone.join(", ")}.${forgetting ? "" : " What was recorded is still there; \`adapt forget project\` removes it."}${leftAlone(left)}`);
  if (gone.some((n) => sources.find((s) => s.manifest.name === n)?.hooks !== undefined)) say("Sessions that are still open record nothing more either, but may report a failed hook until you start them anew.");
}
const leftAlone = (left: readonly string[]): string => (left.length === 0 ? "" : ` Left alone, because it did not come from this tool: ${left.join(", ")}.`);

const orNull = <T>(work: () => T): T | null => {
  try {
    return work();
  } catch {
    return null;
  }
};
function status(): void {
  for (const line of readerStatus(process.env)) say(line);
  const { c, why } = anySettings();
  const connected = connections(store.configFile).some(plugged);
  const all = heldIn(null);
  if (c === null) {
    say(why === "" ? off(all, "on this computer") : `Our settings can not be read (${why}). While that is so, nothing is recorded anew by any source, on this computer.`);
    if (connected) say("But the connection to Claude Code is still there. `adapt off` takes it out.");
    return say(`What the sources record lies in ${store.home}.${told(all)}`);
  }
  for (const [id, p] of Object.entries(c.projects)) {
    const on = Object.keys(p.on);
    const read = readable(id);
    const { records, unknown, damaged } = read ?? { records: [], unknown: 0, damaged: 0 };
    const size = orNull(() => statSync(store.events(id), { throwIfNoEntry: false })?.size) ?? 0;
    say(`${p.path}`);
    say(`  on: ${on.length === 0 ? "nothing" : Object.entries(p.on).map(([n, g]) => `${n} (since ${day(g.since)})`).join(", ")}`);
    if (look(p.path) === "blind") say("  this folder can not be looked at");
    if (look(p.path) === "gone") say(`  this folder is not there any more. If it was renamed: \`adapt off --project "${p.path}"\`, or \`forget project\` with the same; then switch on at the new place`);
    if (read === null) say("  the record can not be read");
    const old = orNull(() => store.old(id)) ?? [];
    if (old.length > 0) say(`  RECORDS OF AN EARLIER VERSION, WITH YOUR WORDS: ${Math.ceil(old.reduce((a, f) => a + (statSync(f, { throwIfNoEntry: false })?.size ?? 0), 0) / 1000).toLocaleString("en")} KB. Nothing new is recorded here until you decide (\`adapt rebuild\`)`);
    if (unnamed(id, p.path)) say(`  ${UNNAMED(p.path)}`);
    else if (read !== null && (records.length > 0 || old.length === 0)) say(`  ${one(records.length, "event")}, ${Math.ceil(size / 1000).toLocaleString("en")} KB${records.length === 0 ? "" : `, the newest of ${day(records.reduce((a, r) => (r.at > a ? r.at : a), ""))} (UTC)`}`);
    if (unknown > 0) say(`  ${one(unknown, "line")} of another version, kept but not read`);
    if (damaged > 0) say(`  ${one(damaged, "damaged line")}, not read`);
    if (size > LARGEST) say("  THE RECORD IS FULL (50 MB): nothing more is added until you forget something");
    if (read !== null && on.includes("hooks") && old.length === 0 && !records.some((r) => r.by === "hooks")) say("  no session has been recorded live yet; if you have worked here since, it does not work (tried with Claude Code 2.1.328 and 2.1.358; 2.1.250 is too old)");
  }
  const events = wanted(c);
  if (events.length > 0 && !plugged(c.claude)) say(`The connection to Claude Code is missing from ${pluginFolder(c.claude)}. Switch a source on again to repair it.`);
  else if (events.length > 0 && orNull(() => outdated(c.claude, store.home, events)) !== false) say("Claude Code runs an older copy of this program. `adapt on hooks` renews it.");
  if (c.git === null) say("git was not found outside the project.");
  if (existsSync(store.failureFile()))
    try {
      const f = JSON.parse(readFileSync(store.failureFile(), "utf8")) as { at: string; during: string; reason: string };
      say(`Last failure: ${day(f.at)} (UTC), at ${f.during}: ${f.reason}.`);
    } catch {
      say("There was a failure, but its note can not be read.");
    }
  say(`What the sources record lies in ${store.home}${process.platform === "win32" ? "" : ", readable only by you"}. Words that must never be stored: one in a line in ${store.listFile}`);
  say(`${listState()}${told(all, false)}`);
}

const plainWords = (r: Envelope): string => {
  const b = r.body;
  switch (r.kind) {
    case "prompt.submitted": {
      if (r.author !== "person") return "a message that you did not type";
      const how = b.while_working === true ? ", while Claude was working" : "";
      if (b.labelled !== true) return `a message of yours${how}: not labelled`;
      const names = Array.isArray(b.names) ? b.names : [];
      const parts = [
        ({ corrected: "you corrected Claude", agreed: "you agreed", unclear: "perhaps a correction" } as Record<string, string>)[String(b.reaction)] ?? "",
        b.task === null ? "" : `the task: ${b.task}`,
        b.stage === null ? "" : `the stage: ${b.stage}`,
        names.length === 0 ? "" : `about ${names.join(", ")}`,
        b.command === null ? "" : b.command !== "other" ? `with ${b.command}` : "with a command of your own",
        b.size === null ? "" : `${b.size}`,
        b.pasted === true ? "with something pasted" : "",
        b.quoted === true ? "with something quoted" : "",
        b.repeated === true ? "came again and again" : "",
      ].filter((p) => p !== "");
      return `a message of yours${how}: ${parts.join("; ")}`;
    }
    case "action.replied":
      return "Claude answered";
    case "action.interrupted":
      return r.author === "person" ? "you stopped Claude" : "something else than you stopped Claude";
    case "action.tool":
      return `Claude used ${b.tool === "other" ? "a tool that is not on our list" : b.tool === "connected server" ? "a tool of a connected server" : b.tool}${b.skill === true ? " (a skill)" : ""}${b.refused_by_person === true ? ", you refused it" : b.ok === true ? "" : ", it failed"}`;
    case "outcome.edit_reverted":
    case "outcome.edit_rewritten":
      return `an edit by Claude was ${r.kind === "outcome.edit_reverted" ? "undone" : "mostly rewritten"} after ${one(Number(b.minutes), "minute")}: ${b.surviving} of ${one(Number(b.lines), "line")} left${b.unsure === true ? " (not sure that it was you)" : ""}`;
    case "action.turn":
      return `a turn: about ${b.output} tokens written, with ${b.model ?? "a model that is not known"}${b.asked === true ? "; it ended with a question" : ""}`;
    case "session.setup":
      return `the setting: ${b.instructions === true ? "there are" : "no"} standing instructions${b.changed === true ? ", and they changed" : ""}`;
    case "identity.role":
      return `you are: ${b.choice}`;
    case "identity.work":
      return `you do: ${b.choice}`;
    case "statement.wish":
      return `your wish: ${b.choice}`;
    default:
      return `${r.kind}, written by ${r.author}: ${JSON.stringify(b)}`;
  }
};

function show(word: string | undefined): void {
  const [id, p] = reading();
  const { records, unknown, damaged } = store.read(id);
  if (word?.startsWith("sig_")) {
    const r = records.find((r) => r.id === word);
    if (r === undefined) throw new Problem(`There is no such event for ${p.path}.`);
    return say(`${plainWords(r)}\n\nAll that is stored of it:\n${JSON.stringify(r, null, 1)}`);
  }
  if (word !== undefined) named(word);
  const some = records.filter((r) => word === undefined || r.by === word).sort((a, b) => (a.at < b.at ? -1 : 1));
  const last = Number(flags.get("--last") ?? 30);
  if (!Number.isInteger(last) || last < 1) throw new Problem("--last needs a whole number above 0.");
  say(`Recorded for ${p.path}${word === undefined ? "" : ` by ${word}`}: ${one(some.length, "event")}${some.length > last ? `, here the last ${last} (--last N for more)` : ""}. Times are UTC.`);
  for (const [kind, n] of [...some.reduce((m, r) => m.set(r.kind, (m.get(r.kind) ?? 0) + 1), new Map<string, number>())].sort()) say(`  ${String(n).padStart(6)}  ${kind}`);
  for (const r of some.slice(-last)) say(`${day(r.at)}  ${r.id}  ${plainWords(r)}`);
  const more = some.length === 0 ? told(heldIn(p.path), false) : "";
  if (more !== "") say(`No event is shown for ${p.path}, but:${more}`);
  if (unknown + damaged > 0) say(`Not shown: ${one(unknown, "line")} of another version, ${one(damaged, "damaged line")}.`);
}

const number = (n: number | null): string => (n === null ? "none" : n.toFixed(1));
function count(): void {
  const [id, p] = reading();
  pull(id);
  const read = store.read(id);
  const said = orNull(() => labels(id));
  const { turns, cases, unanswered, others, repeated } = countTurns(read.records, said?.labels);
  const messages = read.records.filter((r) => r.kind === "prompt.submitted");
  const left = messages.filter(notTheirs).length;
  if (left > 0 && p.on.history === undefined && p.on.hooks === undefined) say("If you typed messages in VS Code or the desktop app that an earlier version left out, type `adapt on history`.");
  const c = settings();
  if (p.on.hooks !== undefined && orNull(() => outdated(c.claude, store.home, wanted(c))) === true) say("Claude Code runs an older copy of this program: type `adapt on hooks` to renew it.");
  if (read.damaged + read.unknown > 0) say(`Not counted: ${one(read.damaged, "damaged line")}, ${one(read.unknown, "line")} of another version.`);
  if (flags.has("--aa")) return aa(turns);
  if (flags.has("--compare")) return compare(id, cases);
  const r = rateOf(turns);
  if (turns.length === 0 && left > 0 && messages.length === left && read.records.some((r) => r.kind === "prompt.submitted" || r.kind.startsWith("action."))) return say(`Sessions of ${p.path} were read, but no message in them was recognized as yours: ${one(left, "message")} left out, as nothing shows that you typed them (a script or Claude Code itself wrote them, or an earlier version recorded them and their session file is gone). So there is nothing to count.`);
  if (turns.length === 0) return say(`No answer of Claude to a prompt of yours is recorded yet for ${p.path}, so there is nothing to count.`);
  if (flags.has("--list")) {
    for (const t of turns.filter((t) => t.verdict !== "no")) say(`${day(t.at)}  ${t.verdict === "yes" ? "CORRECTION" : "unclear   "}  ${t.signs.map((s) => `${s.why} (${s.event})`).join("; ")}`);
    return say("`adapt show EVENT` shows what is behind each one.");
  }
  const part = r.unclear / turns.length;
  const silent = turns.filter((t) => t.verdict === "unclear" && t.signs.every((s) => s.why === "not labelled")).length;
  if (part > 0.5) say(`THIS COUNT SAYS LITTLE YET: the rules could judge only ${turns.length - r.unclear} of ${one(turns.length, "answer")}.${silent === 0 ? "" : ` For ${silent} of the others your next message got no label: it may be private, or the rules did not understand it.`} First decide them yourself: \`adapt count --settle\`.`);
  // the rules miss corrections that they take for clear, so no figure of ours is an upper bound
  say(`Corrections per 100 answers: at least ${number(r.low)}`);
  if (r.unclear > 0) {
    say(`  ${r.unclear} of ${one(turns.length, "answer")} ${r.unclear === 1 ? "is" : "are"} unclear to the rules${part > 0.2 ? ". THAT IS TOO MANY FOR ONE FIGURE" : ""}. \`adapt count --settle\` lets you decide them.`);
    say(`  If all of those were corrections: ${number(r.high)}. Without them: ${number(r.rate)}`);
  }
  say(said === null ? `  ${UNREAD(id)} So the rules alone judged all.` : `  You judged ${turns.filter((t) => t.judged === true).length} of ${one(turns.length, "answer")} yourself; the rules alone judged the rest.`);
  say(`  ${one(turns.length, "answer")} to prompts that you typed, in ${one(new Set(turns.map((t) => t.session)).size, "session")}: ${r.yes} corrected, ${r.no} not, ${r.unclear} unclear`);
  say("  The rules mostly miss polite corrections, and all that are not in English. The true figure is likely higher, and being more polite looks like fewer corrections.");
  const why = new Map<string, number>();
  for (const t of turns.filter((t) => t.verdict === "yes")) for (const s of new Set(t.signs.filter((s) => s.verdict === "yes").map((s) => (s.kind === "prompt.submitted" && s.why !== "you said so" ? "your next prompt said so (plain rules for English; check them with --label)" : s.why)))) why.set(s, (why.get(s) ?? 0) + 1);
  for (const [w, n] of why) say(`    ${String(n).padStart(4)}  ${w}`);
  if (unanswered > 0) say(`  Left out: ${one(unanswered, "prompt")} without an answer, for example taken back at once.`);
  if (others > 0) say(`  Left out: ${one(others, "answer")} to something that you did not type.`);
  if (repeated > 0) say(`  Left out: ${one(repeated, "message")} of 40 characters or more that came ${REPEATS} times or more word for word, as a scheduled prompt does: none counts as a correction of yours.`);
}

function aa(turns: readonly Turn[]): void {
  const seed = Number(flags.get("--seed") ?? 1);
  if (!Number.isInteger(seed)) throw new Problem("--seed needs a whole number.");
  const vague = turns.filter((t) => t.verdict === "unclear").length;
  if (vague > 0) say(`Left out: ${vague} of ${one(turns.length, "answer")}, because they are unclear. \`adapt count --settle\` lets you decide them.`);
  const s = splitAA(turns, seed);
  if (s === null) return say(`Too little to check: it takes at least ${FEWEST} sessions with clear answers.`);
  say(`${s.sessions} sessions, put into two groups by lot, although nothing differed between them.`);
  say(`Corrections per 100 answers: ${number(s.a)} and ${number(s.b)}. Difference ${number(s.difference)}; chance alone gives as much in ${(100 * s.p).toFixed(0)} of 100 draws.`);
  say(s.p > 0.05 ? "No difference shows, as it should be." : `A DIFFERENCE SHOWS WHERE THERE IS NONE. That happens by chance in 5 of 100 checks: try --seed ${seed + 1} and --seed ${seed + 2}. If it stays, the measure is not to be trusted.`);
  say(`With this much data, a real change has to be larger than about ${number(s.noise)} per 100 answers to be told from chance.`);
}

interface Labels { drawn: string[]; labels: Record<string, "yes" | "no" | "unclear"> }
const labelFile = (id: string): string => join(store.dir(id), "labels.json");
function labels(id: string): Labels {
  if (!existsSync(labelFile(id))) return { drawn: [], labels: {} };
  const all = orNull(() => JSON.parse(readFileSync(labelFile(id), "utf8")) as Labels);
  if (Array.isArray(all?.drawn) && typeof all.labels === "object" && all.labels !== null) return all;
  throw new Problem(UNREAD(id));
}
const UNREAD = (id: string): string => `Your labels can not be read: ${labelFile(id)}. Without that file they begin anew.`;
const keepLabel = (id: string, event: string, answer: string, drawn: string[]): void =>
  write(id, () => replaceFile(labelFile(id), labelText({ drawn, labels: { ...labels(id).labels, [event]: /y/i.test(answer) ? "yes" : /n/i.test(answer) ? "no" : "unclear" } })));
const labelText = ({ drawn, labels: all }: Labels): string => `{"drawn":${memo(drawn)},"labels":${memo(all)}}`;

const input = createInterface({ input: process.stdin });
const typedLines = input[Symbol.asyncIterator]();
async function question(text: string): Promise<string | null> {
  process.stdout.write(text);
  const next = await typedLines.next();
  if (next.done === true) say();
  return next.done === true ? null : String(next.value).trim();
}

/** y, n or u; null: stop here. */
async function yesOrNo(): Promise<string | null> {
  let a: string | null;
  do a = await question("  y/n/u/q: ");
  while (a !== null && !/^[ynuq]$/i.test(a));
  return a === null || /q/i.test(a) ? null : a;
}
const KEYS = "y = yes, n = no, u = I can not tell, q = stop here (what you did is kept).";

/** The words of these messages, read again from Claude Code's own files at this moment. */
const again = (id: string, events: readonly string[]): ReturnType<typeof wordsOf> => wordsOf(room(store, settings(), id, "history").desk, new Set(events));
const shown = (w: { text: string | null; before: string | null } | undefined): string | null => (w === undefined || w.text === null ? null : `before: ${w.before === null ? "(not kept)" : JSON.stringify(w.before)}\n  now:    ${JSON.stringify(w.text)}`);
/** Every sign that the rules can not decide, the newest first. The answers are used by the count. */
async function settle(): Promise<void> {
  const [id] = reading();
  pull(id);
  const { records } = store.read(id);
  const said: Said = labels(id).labels;
  const { turns, cases } = countTurns(records, said);
  const open = turns.filter((t) => t.verdict === "unclear" && t.signs.some((s) => said[s.event] === undefined)).reverse();
  const events = new Map(records.map((r) => [r.id, r]));
  const asked = new Set(cases.map((c) => c.event));
  const signs = open.map((t) => t.signs.filter((s) => said[s.event] === undefined));
  const texts = again(id, signs.flat().map((s) => s.event).filter((e) => asked.has(e)));
  if (open.length > 0) say(`${one(open.length, "answer")} of Claude ${open.length === 1 ? "is" : "are"} unclear. Was it corrected: did you ask for the same again, reject it or redirect it?\nYour messages are read from Claude Code's own files for this, and not kept.\n${KEYS}`);
  let gone = 0;
  const show = (s: Sign): string | null => (asked.has(s.event) ? shown(texts.get(s.event)) : `${day((events.get(s.event) as Envelope).at)} (UTC): ${plainWords(events.get(s.event) as Envelope)}`);
  work: for (const [i] of open.entries())
    for (const s of signs[i] as Sign[]) {
      const what = show(s);
      if (what === null) {
        gone++;
        continue;
      }
      say(`\n${i + 1} of ${open.length}\n  ${what}`);
      const a = await yesOrNo();
      if (a === null) break work;
      keepLabel(id, s.event, a, labels(id).drawn);
      if (/y/i.test(a)) break; // once is enough
    }
  if (gone > 0) say(`\nNot asked: ${one(gone, "message")}, because Claude Code no longer has ${gone === 1 ? "it" : "them"}, or ${gone === 1 ? "it was" : "they were"} too long to have been typed. ${gone === 1 ? "It stays" : "They stay"} unclear.`);
  say();
  count();
}

async function label(): Promise<void> {
  const [id, p] = reading();
  pull(id);
  const { cases } = countTurns(store.read(id).records);
  const all = labels(id);
  const there = new Set(cases.map((c: Case) => c.event));
  all.drawn = all.drawn.filter((e) => there.has(e));
  if (all.drawn.length < 100) all.drawn.push(...shuffle(cases.map((c) => c.event).filter((e) => !all.drawn.includes(e)), random(Number(flags.get("--seed") ?? 1))).slice(0, 100 - all.drawn.length));
  if (all.drawn.length === 0) return say(`There is no prompt yet for ${p.path} that follows an answer.`);
  if (all.drawn.length < 100) say(`Only ${one(all.drawn.length, "prompt")} can be drawn so far; the test in the design wants 100.`);
  say("Did this prompt correct what Claude had just done: ask for the same again, reject it or redirect it?\n" + `${KEYS} What the program thinks is not shown.`);
  const texts = again(id, all.drawn.filter((e) => all.labels[e] === undefined));
  let gone = 0;
  for (const [i, e] of all.drawn.entries()) {
    if (all.labels[e] !== undefined) continue;
    const what = shown(texts.get(e));
    if (what === null) {
      gone++;
      continue;
    }
    say(`\n${i + 1} of ${all.drawn.length}\n  ${what}`);
    const a = await yesOrNo();
    if (a === null) break;
    keepLabel(id, e, a, all.drawn);
  }
  if (gone > 0) say(`\nNot shown: ${one(gone, "message")}, because Claude Code no longer has ${gone === 1 ? "it" : "them"}, or ${gone === 1 ? "it was" : "they were"} too long to have been typed.`);
  compare(id, cases);
}

function compare(id: string, cases: readonly Case[]): void {
  const all = labels(id);
  const n = { same: 0, missed: 0, extra: 0, unclear: 0, you: 0 };
  for (const c of cases) {
    const l = all.labels[c.event];
    if (l === undefined || !all.drawn.includes(c.event)) continue; // what was only settled was not drawn by lot
    if (l === "unclear") n.you++;
    else if (c.verdict === "unclear") n.unclear++;
    else if (c.verdict === l) n.same++;
    else if (l === "yes") n.missed++;
    else n.extra++;
  }
  const clear = n.same + n.missed + n.extra;
  if (clear + n.unclear + n.you === 0) return say(`Nothing is labelled yet for ${mine()[1].path}: adapt count --label`);
  say(`\nLabelled: ${clear + n.unclear + n.you}. The rules agree with you in ${n.same} of the ${clear} that both find clear${clear === 0 ? "" : ` (${Math.round((100 * n.same) / clear)} of 100)`}.`);
  say(`  ${n.missed} corrections missed, ${n.extra} seen where there was none.`);
  say(`  ${n.unclear} clear to you but unclear to the rules; ${n.you} that you could not tell.`);
  if (clear + n.unclear + n.you < 100) say("The design wants 100 labels before it judges.");
  else say(n.same >= 0.85 * clear ? "The design asks for 85 of 100 where both are clear: reached." : "The design asks for 85 of 100 where both are clear: NOT reached. Then the count should rest only on stops and undone edits.");
}

async function ask(): Promise<void> {
  named("about");
  const { answers, chosen, QUESTIONS, write: put } = await import("./sources/about.ts");
  const c = settings();
  const [id, p] = mine(c);
  mustRead(id, p.path);
  if (p.on.about === undefined) throw new Problem(`First switch the source on for ${p.path}: adapt on about`);
  if (process.stdin.isTTY !== true && !flags.has("--yes")) throw new Problem("Run it yourself in a terminal: it asks three questions.");
  const r = room(store, c, id, "about");
  const all = answers(r.desk);
  say("Three questions, with answers to choose from. Only what you choose is stored, nothing that you type. An empty line leaves an answer as it is; 0 takes it out.");
  let changed = false;
  for (const q of QUESTIONS) {
    say(`\n${q.ask}`);
    q.list.forEach((l, i) => say(`${String(i + 1).padStart(4)}  ${l}`));
    if (chosen(all, q.kind).length > 0) say(`  now: ${chosen(all, q.kind).join(", ")}`);
    for (;;) {
      const a = await question("> ");
      if (a === null || a === "") break;
      const numbers = a.split(/[\s,]+/).filter((n) => n !== "").map(Number);
      if (!numbers.every((n) => Number.isInteger(n) && n >= 0 && n <= q.list.length) || (!q.many && numbers.length > 1)) {
        say(`Only ${q.many ? "numbers" : "one number"} from 1 to ${q.list.length}, please. What you typed was not kept.`);
        continue;
      }
      all[q.kind] = [...new Set(numbers.filter((n) => n > 0).map((n) => q.list[n - 1] as string))];
      changed = true;
      break;
    }
  }
  if (changed) write(id, () => (put(r.desk, { ...all, at: Date.now() }), r.keep()));
  pull(id);
}

async function sure(what: string): Promise<void> {
  if (flags.has("--yes")) return;
  if (!/^y(es)?$/i.test((await question(`${what} This can not be undone. Type yes: `)) ?? "")) throw new Problem("Nothing was removed.");
}
const BUSY = "A session is writing just now. Run the command again in ten seconds.";
async function forget(what: string | undefined): Promise<void> {
  if (what === undefined) throw new Problem("Say what: the number of an event (sig_...), project, or everything.");
  if (what === "everything") return forgetEverything();
  const { c, why } = anySettings();
  if (what === "project") return forgetProject(c, why);
  if (!/^sig_[0-9a-f]{20}$/.test(what)) throw new Problem("That is not the number of an event. `adapt show` lists them.");
  // the number is enough: it does not matter where the project lies now, or whether the settings can be read
  let removed = 0;
  const stuck: string[] = [];
  for (const id of recorded()) {
    try {
      if (look(store.dir(id)) === "blind") throw new Error("not looked into");
      const n = store.alone(id, 5000, () => forgetEvent(c, id, what));
      if (n === null) throw new Problem(BUSY);
      removed += n;
    } catch (e) {
      if (e instanceof Problem) throw e;
      stuck.push(store.dir(id));
    }
  }
  if (look(store.home) === "blind") stuck.push(store.home);
  const unseen = stuck.length === 0 ? "" : `\nThese can not be looked at, and may hold it: ${stuck.join(", ")}`;
  if (removed === 0) return say(`${stuck.length === 0 ? "There is no such event in any record on this computer." : "The event was not found in the records that could be read on this computer."} Nothing was removed.${unseen}`);
  say(`The event is gone from Adapt's files${stuck.length === 0 ? "" : " that could be read"}. If it came from a session file of Claude Code, it is still there: we do not change those.${unseen}`);
}
function forgetEvent(c: Config | null, id: string, what: string): number {
  const event = orNull(() => store.read(id).records.find((r) => r.id === what)) ?? undefined;
  const n = store.remove(id, (line) => line.includes(`"${what}"`));
  if (n === 0) return 0;
  store.addForgotten(id, [what]); // so that it does not come back when the session files are read again
  const all = orNull(() => labels(id));
  if (all !== null && (all.drawn.includes(what) || all.labels[what] !== undefined)) {
    delete all.labels[what];
    replaceFile(labelFile(id), labelText({ drawn: all.drawn.filter((e) => e !== what), labels: all.labels }));
  }
  if (c?.projects[id] !== undefined)
    for (const s of sources) {
      const r = room(store, c, id, s.manifest.name);
      s.forget?.(r.desk, (key) => idOf(c.key, key) === what);
      r.keep();
    }
  // the source itself can not do it if it is broken, or without our settings: then what it remembers of the person's answers goes as a whole
  if ((c === null || broken.includes("about")) && event?.by === "about") rmSync(join(store.dir(id), "about-answers.json"), { force: true });
  return n;
}
/** The other commands of this repository. Their files are no part of `adapt`, and it does not look at them. */
const OTHERS = "This is about `adapt` alone: if you use `hfy` or `hfy-limit`, their files stay as they are (docs/adapt/USE.md says where they lie).";
async function forgetProject(c: Config | null, why: string): Promise<void> {
  const all = known(c);
  const at = orNull(() => store.at(all, meant()));
  const recorded = at === null ? null : (all.projects[at] as Project).path;
  const ids = recorded === null ? [] : Object.keys(all.projects).filter((id) => same((all.projects[id] as Project).path) === same(recorded));
  // with records or without: `read` takes its words from Claude Code's own files, so the folder is noted in any case
  const noted = recorded === null ? foldersOf(meant(), Object.values(all.projects).map((p) => p.path)) : [recorded];
  const path = noted.join(" and ");
  const layerDir = layerHome(process.env);
  const lost = damaged(layerDir) ? " The note of what was forgotten before is damaged, so from now on nothing typed before now is sent, in any project." : "";
  const absent = !isThere(meant()) && recorded === null ? " That folder is not there. If you meant another one, its words can still be sent." : "";
  // without records of the recorder: what is still held, of `adapt start` too, is said before the question
  if (recorded === null) process.stderr.write(`${nothing(c, "Nothing was found that").message}${why === "" ? "" : "\nOur settings can not be read and may name the folder."}\n`);
  const first = recorded === null ? "" : `All records of ${recorded} will be removed, and its sources switched off.${heldIn(recorded).changes.length === 0 ? "" : " Not what ledger.jsonl holds: that is named afterwards."} `;
  await sure(`${first}\`adapt read\` will send nothing typed until now in ${path} or a folder below it. The log of what was sent, the offers, and what \`adapt check-skills\` noted about a folder that was named to it, of all projects, go.${lost}${absent}`);
  for (const p of noted) markForgotten(layerDir, p);
  const unplaced = forgetLooks(process.env, noted);
  forgetLayer(process.env, false); // first: these hold words, and what follows can fail
  if (ids.length > 0 && (c === null || ids.some((id) => Object.keys(c.projects[id]?.on ?? {}).length > 0))) switchOff(undefined, true);
  // the records first: if somebody holds them, the next try has to find the project again
  const stuck: string[] = [];
  for (const id of ids.filter((id) => existsSync(store.dir(id))))
    try {
      if (store.alone(id, 5000, () => (rmSync(store.dir(id), { recursive: true, force: true }), true)) === null) throw new Problem(BUSY);
    } catch (e) {
      if (e instanceof Problem) throw e;
      stuck.push(id);
    }
  if (c !== null && ids.length > 0)
    change(() => {
      const now = settings();
      store.saveConfig({ ...now, projects: Object.fromEntries(Object.entries(now.projects).filter(([k]) => !ids.includes(k) || stuck.includes(k))) });
    });
  if (stuck.length > 0) throw new Problem(`Not all records of ${path} could be removed. These stay: ${stuck.map((id) => store.dir(id)).join(", ")}`);
  say(`\`adapt read\` now sends nothing typed until now in ${path} or a folder below it, and the log of what was sent and the offers are gone. If the folder had another name in the last 30 days, give that one too, with --project.${lost}${absent}`);
  const stays = told(heldIn(noted[0] as string));
  const gone = recorded === null ? "The recorder had no records of it." : `All records of ${recorded} are gone from Adapt's files${stays === "" ? "" : ", but for what is named below"}.`;
  say(`${gone} Claude Code's own session files were not touched. They still hold the words.${stays === "" ? "" : "\nWhat is still kept:"}${stays}`);
  if (unplaced) say("Notes of `adapt check-skills` that name no project went as well.");
  say(OTHERS);
  if (why !== "") say("Our settings can not be read and may still name the folder. `adapt forget everything` removes them.");
}
async function forgetEverything(): Promise<void> {
  const changes = listOfChanges(dirname(store.home));
  await sure(`All records, for all projects, your list of words, what \`adapt check-skills\` noted, and all switches will be removed.${beforeForgetting(changes)}`);
  const left = connections(store.configFile).flatMap((claude) => orNull(() => unplug(claude)) ?? [pluginFolder(claude)]);
  // our own folder that can not be looked into: nothing in it can be removed, and the ledger stays until the rest is gone, so that undo still works
  if (look(store.home) === "blind") throw new Problem(`Not everything is gone: ${store.home} can not be looked at. Run the command again when it can.`);
  markForgotten(layerHome(process.env), null);
  forgetLayer(process.env, true);
  const ids = store.projects();
  const there = isThere(store.home);
  // first the settings, so that whoever waits for a lock or is still reading finds nothing switched on
  if (there) store.alone("config", 5000, () => rmSync(store.configFile, { recursive: true, force: true }));
  rmSync(store.configFile, { recursive: true, force: true });
  // then each project when nobody writes there; also one that has no folder yet
  let busy = false;
  // one that can not be removed stops none of the others, and is named below
  if (there) for (const id of ids) busy = orNull(() => store.alone(id, 5000, () => (rmSync(store.dir(id), { recursive: true, force: true }), true)) === null) === true || busy;
  // and in the end a look at what is there. A hook that was waiting can take its lock away a moment after us
  for (let i = 0; i < 50 && isThere(store.home); i++) {
    for (const f of store.ours()) orNull(() => rmSync(f, { recursive: true, force: true }));
    if (readdirSync(store.home).length === 0) orNull(() => rmdirSync(store.home));
    if (store.ours().length === 0 && (!isThere(store.home) || i > 0)) break;
    await new Promise((ok) => setTimeout(ok, 40));
  }
  // the ledger of `adapt start` only when the rest is gone: until then undo still works
  const list = !busy && store.ours().length === 0 ? forgetLedger(dirname(store.home)) : { removed: true, left: [] };
  if (!list.removed) throw new Problem("Not everything is gone: ledger.jsonl in your .adapt folder, with its copies of settings files, could not be removed. Run the command again.");
  if (process.env.ADAPT_HOME === undefined) orNull(() => rmdirSync(dirname(store.home))); // only if it is empty
  const others = isThere(store.home) ? readdirSync(store.home).map((f) => join(store.home, f)) : [];
  if (busy || store.ours().length > 0) throw new Problem(`Not everything is gone: ${others.length === 0 ? "a session was writing" : others.join(", ")}. Run the command again in ten seconds.`);
  const rest = heldIn(null);
  const but = changes.link === null && list.left.length === 0 && clear(rest) ? "" : ", but for what is named here,";
  const linked = changes.link === null ? "" : ` The link ledger.jsonl is gone; the file it led to stays, with its copies of settings files: ${changes.link}\n`;
  const copies = list.left.length === 0 ? "" : ` Copies of a settings file that a stopped command left may still be in the .git or .claude folder of: ${list.left.join(", ")}\n`;
  say(`Everything${but} is gone from Adapt's files on this computer, and no source is switched on.${linked}${copies}${leftAlone([...left, ...others])}${staying(changes)} Backups and the disk itself may still hold older copies; this program can not reach those.${told(rest)}\nIn ${layerHome(process.env)} stay two notes without words: the time of this, so that \`adapt read\` sends nothing typed before it, and what sends have cost.\n${OTHERS}`);
}

function list(): void {
  let on: Project["on"] = {};
  const c = store.config();
  const id = c === null ? null : store.at(c, folder());
  if (id !== null) on = c?.projects[id]?.on ?? {};
  say(`Sources for ${folder()}:\n`);
  const unknown = !heldIn(folder()).open;
  for (const { manifest: m } of sources) say(`${m.name}: ${on[m.name] !== undefined ? "ON" : unknown ? "can not be seen" : "off"}\n  Collects: ${m.collects}\n  For: ${m.used_for}\n`);
  say("Switch one on: adapt on NAME");
}

async function main(): Promise<void> {
  const [command, word, ...more] = words;
  if (command === undefined || flags.has("--help") || flags.has("-h")) return say(USAGE);
  try {
    // old copies of typed words and events past their date go, whatever is asked for
    trim(layerHome(process.env));
    // those of a project that is named go with `count` and when a session starts
    for (const id of recorded()) if (anySettings().c?.projects[id] === undefined) orNull(() => store.alone(id, 0, () => store.expire(id)));
  } catch {
    // not ours to fail a command for
  }
  if (flags.has("unknown")) throw new Problem(`Unknown option ${flags.get("unknown")?.slice(0, 40)}. adapt --help shows what there is.`);
  if (more.length > 0) throw new Problem(command === "on" ? "One source at a time." : "Too many words. adapt --help shows what there is.");
  if (command === "on") return word === undefined ? list() : switchOn(word);
  if (command === "off") return switchOff(word);
  if (command === "status") return status();
  if (command === "show") return show(word);
  if (command === "count") return flags.has("--label") ? label() : flags.has("--settle") ? settle() : count();
  if (command === "ask") return ask();
  // after it, so that a "no" removes nothing: the log of what was sent holds typed words of every project
  if (command === "forget") return forget(word).then(() => forgetLayer(process.env, false));
  const desk = () => ({ say, question, env: process.env, keyboard: process.stdin.isTTY === true && process.stdout.isTTY === true && process.env.CLAUDECODE === undefined && byAgent() === undefined && !fromHost() });
  if (command === "read" || command === "sends") return layer(command, word, flags, desk());
  if (command === "rebuild") {
    if (!desk().keyboard) throw new Problem("`adapt rebuild` removes words from Adapt's files, and only after your own yes. Run it yourself in a terminal (on Windows: PowerShell or Windows Terminal), not through a pipe and not inside Claude Code." + whyRefused());
    if (!(await rebuild(store, { say, question, keyboard: true }))) process.exitCode = 1;
    const c = anySettings().c;
    if (c !== null && wanted(c).length > 0 && orNull(() => outdated(c.claude, store.home, wanted(c))) !== false) say("Claude Code still has the earlier copy of this program: `adapt on hooks` renews it.");
    return;
  }
  if (command === "sizes") return sizes(word, desk());
  throw new Problem(`Unknown command "${command.slice(0, 40)}". adapt --help shows what there is.`);
}

process.stdout.on("error", () => process.exit(0)); // the reader of a pipe went away
if (broken.length > 0) process.stderr.write(`Can not be loaded, and does nothing: the source ${broken.join(", ")}. Everything else works.\n`);
try {
  await main();
} catch (e) {
  process.stderr.write(`${e instanceof Problem || e instanceof Refused || e instanceof ListProblem ? e.message : `It did not work: ${reason(e)}.`}\n`);
  process.exitCode = 1;
}
if (argv[0] === "forget") process.stderr.write(notice());
input.close();
