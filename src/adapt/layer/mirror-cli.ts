// `adapt start` (minute 0 and minute 2), `adapt start --numbers`, and `adapt undo`. Messages about faults never hold a path, a name or a word of the person.

import { byAgent } from "../../agent.ts";
import { fromHost, whyRefused } from "./hosts/claude.ts";
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { full, same } from "../collect/store.ts";
import { claudeHome, managedFile } from "./hosts/claude-start.ts";
import type { Places } from "./hosts/claude-start.ts";
import { held } from "./holds.ts";
import { adaptHome, apply, ledger, plan, Refused, spoken, undo } from "./ledger.ts";
import { deadLines, freed, look, most } from "./mirror.ts";
import type { Item, Mirror } from "./mirror.ts";

export interface Io {
  say(text?: string): void;
  /** An answer of the person, or null when there is none. */
  ask(question: string): Promise<string | null>;
  /** A person sits at a terminal, and it is not the agent that runs us. Only then is anything changed. */
  readonly keyboard: boolean;
  readonly env: NodeJS.ProcessEnv;
}

const n = (x: number): string => x.toLocaleString("en");
const some = (x: number, word: string): string => `${n(x)} ${word}${x === 1 ? "" : "s"}`;
/** Names come from files that others can write: no control characters reach the screen. */
export const clean = (t: string): string => t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "?");

/** The whole repository; a home folder that is in git as a whole is not one project. */
export function projectOf(given: string | undefined): string {
  const here = full(resolve(given ?? "."));
  if (statSync(here, { throwIfNoEntry: false })?.isDirectory() !== true) throw new Refused("That project folder does not exist.");
  const home = full(homedir());
  for (let top = here; ; top = dirname(top)) {
    if (existsSync(join(top, ".git"))) return same(home + sep).startsWith(same(top.endsWith(sep) ? top : top + sep)) ? here : top;
    if (dirname(top) === top) return here;
  }
}

export const PART = { rules: "rule files and memory notes", hooks: "what your SessionStart hooks add", skills: "the list of skills", agents: "the list of subagents", mcp: "what connected servers add" } as const;
const span = (low: number, high: number): string => (low === high ? n(low) : `${n(low)} to ${n(high)}`);
/** What items free: one figure, or a range when descriptions of unknown length may take the room. */
const amount = (m: Mirror, items: readonly Item[]): string => span(freed(m, items), most(m, items));

function figures(m: Mirror, say: Io["say"]): void {
  if (m.start === null) return say("What a request begins with: not measured. No session of this project with an answer is on record that says it (Claude Code keeps 30 days unless set otherwise; a first message with a picture does not say it). Work here once, then run this again.");
  say(`Each request here begins with ${span(m.start, m.startHigh as number)} tokens (middle of the last ${some(m.measured, "session")}; the newest: ${span(m.newest as number, m.newestHigh as number)}), before your first word.`);
  if (m.start !== m.startHigh || m.newest !== m.newestHigh) say("  A range, because the session files hold text of a kind that Adapt does not know: it may have been there before your first word, or come with it.");
  if (m.headless) say("  Only runs by a program are on record; your own window can load more.");
  say("  Of the newest:");
  let rest = m.newest as number;
  for (const [part, label] of Object.entries(PART)) {
    const t = m.parts[part as keyof typeof PART];
    say(`  ${(t === undefined ? "not seen" : `about ${n(t)}`).padStart(12)}  ${label}`);
    rest -= t ?? 0;
  }
  say(`  ${(rest < 0 ? "can not tell" : `about ${n(rest)}`).padStart(12)}  Claude Code's own instructions and tools, and the rest`);
  say("  The total is Claude Code's own figure less what you typed; its split into parts is an estimate.");
}

/** For sharing: numbers and fixed words only. */
function numbers(m: Mirror, offered: readonly string[], say: Io["say"]): void {
  say("adapt numbers 1 (no names in here)");
  figures(m, say);
  say(`skills listed: ${m.listed}; called in 30 days: ${m.used}; sessions in 30 days: ${m.recent}; with a prefix, as of a plug-in or account (not switchable): ${m.elsewhere}`);
  const own = m.offers.filter((i) => !i.builtIn);
  const builtIn = m.offers.filter((i) => i.builtIn);
  // `/doctor` proposes unused skills of the person's own; it keeps those that were used and never proposes the built-in ones
  const beyond = m.offers.filter((i) => i.builtIn || i.uses > 0);
  say(`can go: ${amount(m, m.offers)} tokens (${some(m.offers.length, "skill")} to name-only)`);
  say(`  of these built-in: ${amount(m, builtIn)} tokens (${builtIn.length}); your own: ${amount(m, own)} tokens (${own.length})`);
  say(`  at least this goes beyond what /doctor says it proposes (built-in ones, and ones you did use here): ${amount(m, beyond)} tokens (${beyond.length})`);
  if (offered.length > 0) {
    const rest = m.offers.filter((i) => !offered.includes(i.name));
    say(`  beyond the ${some(offered.length, "name")} you gave as offered by /doctor or /skill-doctor: ${amount(m, rest)} tokens (${rest.length}); ${offered.filter((o) => m.offers.some((i) => i.name === o)).length} of the names are among ours`);
  }
  if (m.early.length > 0) say(`not offered yet, fewer than 20 sessions: ${amount(m, m.early)} tokens (${some(m.early.length, "skill")}; built-in among them: ${amount(m, m.early.filter((i) => i.builtIn))} tokens)`);
  if (m.cut > 0) say(`the list is over its limit: ${n(Math.round(m.cut / m.perToken))} tokens of descriptions are cut off now. Freed room may go to them, how much is not written down: so the figures above are ranges`);
  if (m.unknown > 0) say(`cut off, and their length can not be read: ${some(m.unknown, "skill")}. Freed room may go to them, so the lower ends above are 0`);
  if (m.refused > 0) say(`settings or rule files not read (a link out of the project, very large, or not an ordinary file): ${m.refused}`);
  say(`characters per token used: ${m.perToken.toFixed(2)} (${m.assumed ? "assumed: the session files do not let it be measured" : "measured on your first request"})${m.unread > 0 ? `; session files not read: ${m.unread}` : ""}`);
}

function screen(m: Mirror, p: Places, say: Io["say"]): void {
  say();
  figures(m, say);
  say(`\n${some(m.listed, "skill")} are listed; you used ${m.used} here in 30 days (${some(m.recent, "session")}).`);
  if (m.elsewhere > 0) say(`${some(m.elsewhere, "skill")} of them have a prefix in their name (a plug-in, your account, a subfolder) and can not be switched from here.`);
  const dead = deadLines(p);
  if (dead.length > 0) say(`\n${some(dead.length, "line")} of your rule files name a file that is not there. Cut them by hand if they are out of date; Adapt never writes these files.`);
  for (const d of dead.slice(0, 40)) say(clean(`  ${d.file}:${d.line}  (${d.names})  ${d.text}`));
  if (m.early.length > 0) say(`\n${some(m.early.length, "skill")} (about ${amount(m, m.early)} tokens) were not called, but with fewer than 20 sessions in 30 days that says too little. They are not offered.`);
  if (m.cut > 0) say("\nYour list of skills is over Claude Code's limit, so some descriptions are cut off. Room that is freed goes to them first, and the limit is written nowhere: so savings are a range, and only the next measured start counts.");
  if (m.unknown > 0) say(`${some(m.unknown, "cut-off skill")} of them have a description whose length can not be read, so the lower end is 0.`);
  if (m.refused > 0) say(`\n${some(m.refused, "settings or rule file")} not read: a link out of the project, very large, or not an ordinary file.`);
  say("\nClaude Code's own `/doctor`, `/skill-doctor`, `/usage` and `/context` show parts of this too. Adapt adds your 30 days, the value before, and undo.");
}

const line = (i: Item, k: number): string => clean(`  ${String(k + 1).padStart(3)}  ${i.name}  about ${n(i.tokens)} tokens  (${i.why}${i.builtIn ? "; built into Claude Code" : ""})`);
/** `all`, or numbers like `1 3 5-8`. Anything else chooses nothing. */
export function chosen(answer: string, items: readonly Item[]): Item[] {
  if (/^all$/i.test(answer)) return [...items];
  const pick = new Set<number>();
  for (const word of answer.split(/[\s,]+/).filter((w) => w !== "")) {
    const r = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(word);
    if (r === null) return [];
    const [a, b] = [Number(r[1]), Number(r[2] ?? r[1])];
    if (a < 1 || b > items.length || a > b) return [];
    for (let k = a; k <= b; k++) pick.add(k - 1);
  }
  return items.filter((_, k) => pick.has(k));
}

const YES = /^y(es)?$/i;
const NOT_HERE = "Nothing was changed: that needs you at the keyboard, in a terminal of your own and not inside Claude Code.";
async function start(p: Places, io: Io): Promise<void> {
  if (existsSync(managedFile())) throw new Refused("Your organisation manages this agent. Adapt does not start.");
  if (!io.keyboard) throw new Refused(`${NOT_HERE}${whyRefused()} To only look at the figures: adapt start --numbers`);
  io.say("adapt start looks at what each request here costs before your first word, and what could go.");
  io.say("  Read: the session files that Claude Code keeps for this project (for the sizes, and which skills were called), your rule files, the names and descriptions of your skills, and what your settings files say about skills.");
  io.say("  Not kept: anything you typed, any answer, any code. Nothing is sent anywhere and no model is asked. Nothing changes without your yes.");
  io.say("  Claude Code has a memory of its own, which Adapt does not control.");
  io.say(`  What Adapt keeps is one list of changes, ledger.jsonl in your .adapt folder, with a copy of the settings file from before and after each. \`adapt undo\` puts it back; \`adapt forget everything\` removes the list.`);
  if (!YES.test((await io.ask("Look now? Type yes: ")) ?? "")) return io.say("Nothing was read.");
  const m = look(p);
  screen(m, p, io.say);
  if (m.offers.length === 0) return io.say("\nThere is nothing to take away.");
  io.say(`\nThese can be listed by name only, without their description. You and Claude can still call them. Together about ${amount(m, m.offers)} tokens at each start:`);
  m.offers.forEach((i, k) => io.say(line(i, k)));
  const picked = chosen((await io.ask("Which? Numbers like `1 3 5-8`, `all`, or just Enter for none: ")) ?? "", m.offers);
  if (picked.length === 0) return io.say("Nothing was changed.");
  const planned = plan(p.project, picked.map((i) => i.name));
  const saves = freed(m, picked);
  const shown = amount(m, picked);
  io.say(`\nIn .claude/settings.local.json of this project, ${some(picked.length, "skill")} ${picked.length === 1 ? "gets" : "get"} "name-only" under "skillOverrides". It saves about ${shown} tokens at each start, from the next session on.`);
  if (!YES.test((await io.ask("Change the file? Type yes: ")) ?? "")) return io.say("Nothing was changed.");
  const c = apply(adaptHome(io.env), planned, picked.map(({ name, tokens, why }) => ({ name, tokens, why })), saves);
  io.say(`Done, written down as ${c.id}. To put the file back as it was: adapt undo ${c.id}`);
}

const what = (c: { readonly skills: readonly unknown[]; readonly server?: { readonly name: string } }): string => (c.server === undefined ? `${some(c.skills.length, "skill")} to name-only` : `server "${spoken(c.server.name)}" taken away`);
async function back(id: string | undefined, given: string | undefined, io: Io): Promise<void> {
  const home = adaptHome(io.env);
  // a ledger that can not be opened at all is a fault, said as one
  const { damaged } = ledger(home);
  const { changes, ledger: { unsure } } = held(home, null);
  if (id === undefined) {
    if (damaged > 0) io.say(`${some(damaged, "damaged line")} in the ledger, not read.`);
    else if (unsure) io.say("The list of changes can not be read: ledger.jsonl in your .adapt folder.");
    if (changes.length === 0) return io.say(unsure ? "No change can be listed." : "No change by `adapt start` is on record on this computer. (What it set before `adapt forget everything` removed the record stays in the settings files.)");
    for (const c of changes) io.say(clean(`${c.id}  ${c.accepted_at.slice(0, 10)}  ${what(c)}, about ${n(c.saves)} tokens  ${c.ended === null ? "" : `(${c.ended}) `}${c.project}`));
    return io.say("To put one back: adapt undo CHANGE");
  }
  if (!io.keyboard) throw new Refused(NOT_HERE + whyRefused());
  const c = changes.find((c) => c.id === id);
  if (c === undefined) throw new Refused(`There is no such change on record on this computer${unsure ? " that can be read" : ""}. \`adapt undo\` lists them.`);
  if (c.ended === null) {
    let here = "";
    try {
      here = projectOf(given);
    } catch {
      // the folder we stand in is gone
    }
    io.say(clean(`${c.id} of ${c.accepted_at.slice(0, 10)}: ${what(c)}, in ${c.project}${same(here) === same(c.project) ? "" : " (not the folder you are in)"}`));
    if (!YES.test((await io.ask(`Put the settings file there back as it was before ${c.id}? Type yes: `)) ?? "")) return io.say("Nothing was changed.");
  }
  const r = undo(home, id);
  if (r.gone === true) return io.say("The settings file is not there any more, so there was nothing to take out. The change counts as undone.");
  if (r.done) return io.say(r.entryOnly === true ? "Taken out again. The file was changed since, so only Adapt's entry went and the rest stayed. It counts from the next session on." : "Put back as it was. It counts from the next session on.");
  io.say("Nothing was written: .claude/settings.local.json is no longer as Adapt left it.");
  for (const d of r.differs) io.say(clean(`  ${d}`));
  io.say('To take the change out by hand, remove the lines marked "still name-only" from "skillOverrides" in that file.');
}

const USAGE = `adapt start              what each request here costs before your first word, what could go; changes only after your yes
adapt start --numbers    the same as numbers without any name, to share; reads only, writes nothing
        --offered a,b    names of skills that /doctor or /skill-doctor offered to remove: what can go beyond those
adapt undo [CHANGE]      the changes made; or put one back
  --project DIR          another folder than the one you are in`;

/** Runs `start` or `undo` and gives the exit code. */
export async function run(argv: readonly string[], io: Io): Promise<number> {
  try {
    const [command, ...rest] = argv;
    let project: string | undefined;
    let offered: string[] = [];
    let numbersOnly = false;
    const words: string[] = [];
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i] as string;
      if (a === "--help" || a === "-h") return io.say(USAGE), 0;
      if (a === "--project") project = rest[++i];
      else if (a === "--offered" && command === "start") offered = (rest[++i] ?? "").split(",").map((w) => w.trim().replace(/^\//, "")).filter((w) => w !== "");
      else if (a === "--numbers" && command === "start") numbersOnly = true;
      else if (a.startsWith("-")) throw new Refused("Unknown option. adapt start --help shows what there is.");
      else words.push(a);
    }
    if (words.length > (command === "undo" ? 1 : 0)) throw new Refused("Too many words. adapt start --help shows what there is.");
    if (command === "undo") await back(words[0], project, io);
    else {
      const places = { project: projectOf(project), claude: claudeHome(io.env) };
      if (numbersOnly || offered.length > 0) numbers(look(places), offered, io.say);
      else await start(places, io);
    }
    return 0;
  } catch (e) {
    // the message of an unexpected fault can hold a path or a piece of a file: only its kind is shown
    io.say(e instanceof Refused ? e.message : `It did not work (${(e as NodeJS.ErrnoException).code ?? "unexpected fault"}). Run the command again; if it stays, nothing is lost: adapt undo lists what was changed.`);
    return 1;
  }
}

export async function main(argv: readonly string[], command: (argv: readonly string[], io: Io) => Promise<number> = run): Promise<number> {
  const input = createInterface({ input: process.stdin });
  const lines = input[Symbol.asyncIterator]();
  process.stdout.on("error", () => process.exit(0)); // the reader of a pipe went away
  const code = await command(argv, {
    env: process.env,
    keyboard: process.stdin.isTTY === true && process.stdout.isTTY === true && process.env.CLAUDECODE === undefined && byAgent() === undefined && !fromHost(),
    say: (text = "") => void process.stdout.write(`${text}\n`),
    ask: async (question) => {
      process.stdout.write(question);
      const next = await lines.next();
      return next.done === true ? null : String(next.value).trim();
    },
  });
  input.close();
  return code;
}
