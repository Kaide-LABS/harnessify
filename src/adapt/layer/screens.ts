// `adapt read --once` and `adapt sends`: what the person sees, and the one yes before anything leaves. It changes nothing but Adapt's own log, spend, offers and numbers.

import { randomInt } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { onlyMine } from "../collect/access.ts";
import { KEPT } from "../collect/old.ts";
import { full, homeOf, replaceFile, same, Store } from "../collect/store.ts";
import { forgotten, stamp } from "./forgotten.ts";
import { find, route, whyRefused } from "./hosts/claude.ts";
import { Refused } from "./ledger.ts";
import { readRecord } from "../record.ts";
import { show } from "../text.ts";
import { batches, CAP, firstPass, MODEL, PER_CALL, priceOf, send, sends, spent, systemOf, TOTAL, worst } from "./reader.ts";
import type { Price } from "./reader.ts";
import { admit, DAYS, history, projects as projectsBy } from "./turns.ts";
import type { Turn } from "./turns.ts";
import { formOf, repeated, screened, sessionsOf, tokens } from "./vet.ts";
import type { Candidate } from "./vet.ts";

export interface Desk {
  say(text?: string): void;
  /** Null: the input has ended. */
  question(text: string): Promise<string | null>;
  /** A person at a terminal, not a program and not a session of an agent. */
  readonly keyboard: boolean;
  readonly env: NodeJS.ProcessEnv;
}

/** ~/.adapt, beside the recorder's folder. */
export const layerHome = (env: NodeJS.ProcessEnv): string => dirname(homeOf(env));
/** The log of the sends (numbers), and the offers that the person chose to keep (their words). Earlier versions wrote words into both. What sends have cost stays for good: the cap is for all of them. */
const WORDS = ["sends.jsonl", "offers.txt"];
/** What `check-skills` keeps, see ../record.ts: names of skills with the project they lie in, and the reasons typed with --accept. */
const LOOKS = "check-skills.json";
/** The half-made copies of these files that a killed program left. */
const halves = (home: string, of: readonly string[]): string[] => (existsSync(home) ? readdirSync(home).filter((f) => f.endsWith(".tmp") && of.some((w) => f.startsWith(`${w}.`))) : []);
/** For `forget`: the offers can hold typed words of every project, so both go as a whole. */
export function forgetLayer(env: NodeJS.ProcessEnv, everything: boolean): void {
  const home = layerHome(env);
  const all = everything ? [...WORDS, LOOKS, `${LOOKS}.damaged`, "lastread.json", "measurement.txt", "prices.json"] : WORDS;
  for (const f of [...halves(home, all), ...all]) rmSync(join(home, f), { recursive: true, force: true });
}
/** For `forget project`: takes out what `check-skills` noted about these folders. Gives whether notes that name no project went too. A record that can not be read goes as a whole. */
export function forgetLooks(env: NodeJS.ProcessEnv, folders: readonly string[]): boolean {
  const home = layerHome(env);
  const file = join(home, LOOKS);
  for (const f of [...halves(home, [LOOKS]), `${LOOKS}.damaged`]) rmSync(join(home, f), { recursive: true, force: true });
  if (!existsSync(file)) return false;
  const { record, problem } = readRecord(file);
  if (problem !== undefined) {
    rmSync(file, { recursive: true, force: true });
    return true;
  }
  // the record holds a path as the screen shows it: a part of it can be hidden
  const names = folders.flatMap((f) => [full(f), show(full(f), undefined, "again")]).map((f) => same(f.endsWith(sep) ? f : f + sep));
  // "user" is no folder, and must not become one below the folder we are in
  const gone = (path: string): boolean => isAbsolute(path) && names.some((n) => same(full(path) + sep).startsWith(n) || same(path + sep).startsWith(n));
  // a folder that was named to it is noted without its place, so it can lie in this project
  const unplaced = (root: string): boolean => root === "given";
  const looks = Object.entries(record.looks).filter(([root]) => !unplaced(root) && !gone(root));
  const pieces = Object.entries(record.pieces).filter(([, e]) => !unplaced(e.root) && !gone(e.root) && !(e.started ?? []).some((f) => gone(f.path)));
  replaceFile(file, `${JSON.stringify({ ...record, looks: Object.fromEntries(looks), pieces: Object.fromEntries(pieces) }, null, 1)}\n`);
  return Object.values(record.pieces).some((e) => unplaced(e.root));
}
const count = (all: Readonly<Record<string, number>>): number => Object.values(all).reduce((a, b) => a + b, 0);
const listed = (all: Readonly<Record<string, number>>): string => Object.entries(all).map(([k, v]) => `${k} ${v}`).join(", ");
/** For `status`: numbers and the names of shapes only. */
export function readerStatus(env: NodeJS.ProcessEnv): string[] {
  try {
    const l = JSON.parse(readFileSync(join(layerHome(env), "lastread.json"), "utf8")) as { at: string; all: number; sent: number; left: Record<string, number> };
    return [`Reader, last looked ${l.at.slice(0, 10)}: ${l.all} prompts, ${l.sent} could be sent, ${count(l.left)} not admitted.`, ...Object.entries(l.left).map(([why, n]) => `  ${n}  ${why}`)];
  } catch {
    return [];
  }
}

const cents = (usd: number): string => (usd < 0.01 ? "under 1 cent" : `about ${Math.ceil(usd * 100)} cents`);
/** Likely cost: a start of about 1,000 tokens, the text at 2.5 characters a token, 3,000 out; a quarter more for the second pass. */
function estimate(p: Price, texts: readonly string[]): number {
  return 1.25 * texts.reduce((n, t) => n + ((1000 + (t.length + systemOf(1).length) / 2.5) * p.input * 2 + 3000 * p.output) / 1e6, 0);
}

export function numbers(answer: string, most: number): number[] {
  const out = new Set<number>();
  for (const part of answer.split(/[,\s]+/).filter((p) => p !== "")) {
    if (part === "all") for (let i = 1; i <= most; i++) out.add(i);
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (m !== null) for (let i = Number(m[1]); i <= Math.min(most, Number(m[2] ?? m[1])); i++) if (i >= 1) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}
/** Text of the person or of a model, with nothing in it that could steer the terminal. */
export const safe = (s: string): string => s.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ");

const FORMS = ["", "a check: the agent is stopped when it does this", "a command that you call by name", "a text the agent gets only where it matters", "an output style", "one sentence at the start of a session"];

function offer(d: Desk, c: Candidate, i: number, turns: ReadonlyMap<number, Turn>, again: readonly Turn[] | undefined): void {
  const form = formOf(c);
  d.say(`\n--- ${i} ---`);
  // the person's words first, whole and as typed; what a model wrote comes after and is marked
  const line = (t: Turn): void => d.say(`  ${t.at.slice(0, 10)}  ${safe(t.text)}`);
  if (again === undefined) {
    d.say("your words, as you typed them (a rule would be these):");
    for (const q of c.quotes) line(turns.get(q.n) as Turn);
    if (new Set(c.quotes.map((q) => q.text)).size > 1) d.say("  These were put together as one wish. Which of them a rule would be is yours to choose.");
  } else {
    // the wording that is offered is always on the screen, however long ago it was typed
    d.say("your words, as you typed them most often (a command would be these):");
    line(again.findLast((t) => t.text === c.do) as Turn);
    const others = [...new Map(again.filter((t) => t.text !== c.do).map((t) => [t.text, t])).values()].slice(-4);
    if (others.length > 0) d.say("nearly alike, also typed:");
    others.forEach(line);
  }
  if (c.reading !== undefined) d.say(`the AI's reading of them (a note, not your words, never saved): ${safe(c.reading)}${c.when === "" ? "" : `  [when: ${safe(c.when)}]`}${c.where === "project" ? "" : `  [where: ${safe(c.where)}]`}`);
  d.say(`form:  ${form}, ${FORMS[form]}${c.check === null ? "" : ` (the AI's reading: ${c.check.kind} ${safe(JSON.stringify(c.check.data))})`}`);
  const chars = c.do.length;
  d.say(`adds:  ${form === 1 || form === 2 ? "nothing while idle" : `${chars} characters, about ${tokens(c.do)} tokens${form === 3 ? ", when it matches" : ", in every session"}`}`);
  if (form >= 3) d.say("       This adds text. After 30 days of use with nothing to show it would be switched off, unless you pin it.");
  if (c.command !== true && !screened(c)) d.say("       not screened in this language");
}

function measurement(all: number, left: Readonly<Record<string, number>>, untied: number, o: { sent: number; dropped: Record<string, number>; proposed: number; calls: number; usd: number; stopped: string | null }, offers: readonly Candidate[], real: readonly boolean[], projects: number, total: number): string {
  const fit = (c: Candidate): boolean => formOf(c) <= 3;
  const share = (n: number, of: number): string => (of === 0 ? "0%" : `${Math.round((100 * n) / of)}%`);
  const forms = [1, 2, 3, 4, 5].map((f) => `${f}: ${offers.filter((c) => formOf(c) === f).length}`).join(", ");
  const kinds: Record<string, number> = {};
  for (const c of offers) kinds[c.check?.kind ?? (c.command === true ? "none, a command" : "none, text")] = (kinds[c.check?.kind ?? (c.command === true ? "none, a command" : "none, text")] ?? 0) + 1;
  const first = offers.slice(0, real.length);
  return [
    "Measurement of phase 1 (numbers only, no content; it can be shared)",
    `projects chosen: ${projects}`,
    `prompts of the last ${DAYS} days: ${all}`,
    `turns sent: ${o.sent}`,
    `not admitted: ${count(left)} (${share(count(left), all)})${count(left) === 0 ? "" : `: ${listed(left)}`}`,
    `left out, no project for certain (all projects): ${untied}`,
    `calls: ${o.calls}; cost: $${o.usd.toFixed(4)}; spent in all: $${total.toFixed(4)}${o.stopped === null ? "" : `; STOPPED EARLY: ${o.stopped}`}`,
    `candidates of the reader: ${o.proposed}; dropped: ${count(o.dropped) === 0 ? "none" : listed(o.dropped)}`,
    `rules found: ${offers.length}`,
    `by form: ${forms}`,
    `by kind of check, as the AI reads it: ${Object.entries(kinds).map(([k, n]) => `${k} ${n} (${share(n, offers.length)})`).join(", ") || "none"}`,
    `fit forms 1 to 3, of all found: ${offers.filter(fit).length} of ${offers.length}`,
    `asked "is this real?": ${real.length}; called real: ${real.filter(Boolean).length}; of those fit forms 1 to 3: ${first.filter((c, i) => real[i] && fit(c)).length}`,
  ].join("\n");
}

export async function read(d: Desk): Promise<void> {
  const { say, env } = d;
  if (!d.keyboard) throw new Refused("`adapt read` sends words that you typed, and only after your own yes. Run it yourself in a terminal (on Windows: PowerShell or Windows Terminal), not through a pipe and not inside Claude Code." + whyRefused());
  const home = layerHome(env);
  const store = new Store(homeOf(env));
  store.names(); // a list that can not be used stops it here, before anything is asked
  let settings: { claude: string } | null = null;
  try {
    settings = store.config();
  } catch {
    // the usual place then
  }
  const claude = resolve(env.CLAUDE_CONFIG_DIR || settings?.claude || join(homedir(), ".claude"));
  say("Looking at the prompts that Claude Code has kept of the last 30 days. Nothing leaves this computer until you say yes.");
  let known: string[] = [];
  try {
    known = Object.values(store.config()?.projects ?? {}).map((p) => p.path);
  } catch {
    // then every repository is a project of its own, and nothing else
  }
  const projectOf = projectsBy(known);
  const then = stamp(store, home);
  const changed = (): boolean => stamp(store, home) !== then;
  const forgot = forgotten(store, home);
  const prompts = history(claude, projectOf, forgot);
  const typed = new Map<string, number>();
  for (const p of prompts) if (p.project !== "") typed.set(p.project, (typed.get(p.project) ?? 0) + (p.person ? 1 : 0));
  const projects = [...typed].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const lost = prompts.filter((p) => p.project === "" && p.person).length;
  if (lost > 0) say(`\n${lost} prompts that you typed can not be tied to a project for certain (the folder is gone or moved, or is a link or a worktree). They are left out, whatever you choose.`);
  if (projects.length === 0) return say("No prompt that can be read was found.");
  say("\nYour projects with prompts that you typed:");
  projects.forEach(([p, n], i) => say(`${String(i + 1).padStart(3)}  ${n} prompts  ${safe(p)}`));
  const picked = numbers((await d.question('Which take part? Numbers such as 1,3-5 (or "all"; empty: none): ')) ?? "", projects.length);
  if (picked.length === 0) return say("No project chosen. Nothing was sent.");
  const chosen = new Set(picked.map((i) => (projects[i - 1] as [string, number])[0]));

  // never a claude that lies in one of the projects, or in the one we are in
  const near = [...chosen, projectOf(process.cwd()) ?? full(process.cwd())].filter((p) => !same(homedir() + sep).startsWith(same(p + sep)));
  const host = find((folder) => near.some((p) => same(resolve(folder) + sep).startsWith(same(p + sep))), env);
  if (host === null) throw new Error("Claude Code (claude) was not found on the PATH. Nothing was sent");
  // the history can lie in one folder of Claude Code and the call use another: the settings of both count
  const where = route(host, [claude, resolve(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"))], env);
  if (!where.known) return say(`Nothing was sent: ${where.why}.`);
  say(`\nThe account in use now: ${safe(where.account)}`);
  say("The session files do not say which account they were under.");
  const answer = ((await d.question(`Were all sessions of these projects in the last ${DAYS} days under this account? "all", "none", or the day since when (YYYY-MM-DD): `)) ?? "").toLowerCase();
  const since = answer === "all" ? "" : /^\d{4}-\d\d-\d\d$/.test(answer) && !Number.isNaN(Date.parse(answer)) ? new Date(`${answer}T00:00:00`).toISOString() : null;
  if (since === null) return say("Then nothing from your history is sent.");

  const { turns, repeatable, all, left, untied } = admit(prompts, chosen, since, store.names());
  onlyMine(home);
  sends(home); // the old lines of the log go
  replaceFile(join(home, "lastread.json"), JSON.stringify({ at: new Date().toISOString(), all, sent: turns.length, left, untied }));
  say(`\nPrompts in these projects: ${all}. To be sent: ${turns.length}. Left out: ${count(left)}.`);
  for (const [why, n] of Object.entries(left)) say(`  ${String(n).padStart(6)}  ${why}`);
  say("Private things are left out as far as word lists can tell (health, money, belief, politics, family, law, work, secrets). THAT MISSES SOME: a hint, or something private in plain words, can still be among them. Press p below and look.");
  say(store.listed(d.keyboard));
  if (turns.length === 0) return say("There is nothing to send.");
  if (turns.length < 40) say("That is little to go on.");
  const price = priceOf(home);
  if (price === null) return say(`There is no price for ${MODEL}, so it is not called. Nothing was sent.`);
  const texts = batches(turns, PER_CALL).map((b) => firstPass(b));
  const before = spent(home);
  if (worst(price, systemOf(1).length + (texts[0] as string).length) > Math.min(CAP, TOTAL - before)) return say(`The cap of ${TOTAL.toFixed(2)} dollars for all sends together is used up ($${before.toFixed(4)} spent). Nothing was sent.`);
  say(`\nDestination: Anthropic, through your own Claude Code, model ${MODEL}, under the account named above.`);
  say(`Estimate: ${cents(estimate(price, texts))} (prices of ${price.date}), never above ${Math.min(CAP, TOTAL - before).toFixed(2)} dollars; spent so far: $${before.toFixed(4)} of ${TOTAL.toFixed(2)}.`);
  say("This makes a new copy of these sentences with the provider.");
  // a number that was not there before: an answer that was written ahead of the question does not send
  const yes = `yes ${randomInt(1000, 10000)}`;
  for (;;) {
    const a = await d.question(`\n"p" shows the exact text, "${yes}" sends it, anything else stops: `);
    if (a === "p") {
      say(`\n# instructions of the first pass\n${systemOf(1)}`);
      for (const t of texts) say(t);
      say(`\nLater requests also carry the one-line wishes found so far. The second pass, with these instructions, carries quoted turns from above again:\n${systemOf(2)}\nAfterwards only numbers are kept: when, and how much was sent. This is the place to read the text.`);
    } else if (a === yes) break;
    else return say("Nothing was sent.");
  }

  if (changed()) return say("Something was forgotten while this was open. Nothing was sent; run it again.");
  const result = send({ home, host, env, turns, stop: () => (changed() ? "something was forgotten meanwhile" : null), progress: (line) => say(line) });
  if (result.stopped !== null) say(`\nStopped early: ${result.stopped}. Nothing is repeated by itself.`);
  // what was read before the `forget` is neither shown nor kept
  if (changed()) return say("Something was forgotten while this was open, so nothing of it is shown or kept.");
  const byNumber = new Map(turns.map((t) => [t.n, t]));
  const again = repeated(repeatable);
  const times = new Map<Candidate, number>([...result.offers.map((c): [Candidate, number] => [c, sessionsOf(c, byNumber)]), ...again.map((r): [Candidate, number] => [r.candidate, new Set(r.turns.map((t) => t.session)).size])]);
  const offers = [...times.keys()].sort((a, b) => (times.get(b) as number) - (times.get(a) as number) || b.quotes.length - a.quotes.length);
  say(offers.length === 0 ? "\nNo offer: nothing was found that you said more than once or for good." : `\n${offers.length} offer${offers.length === 1 ? "" : "s"}. Nothing is changed by any of them; this build places no rule.`);
  offers.forEach((c, i) => offer(d, c, i + 1, byNumber, again.find((r) => r.candidate === c)?.turns));
  if (offers.length > 0) say("\nThese are your words, and nothing of them is kept unless you say so at the end.");
  const write = (answers: readonly boolean[]): string => {
    const report = measurement(all, left, untied, result, offers, answers, chosen.size, spent(home));
    replaceFile(join(home, "measurement.txt"), `${report}\n`);
    return report;
  };
  write([]);
  const real: boolean[] = [];
  if (offers.length > 0) say("");
  for (const [i] of offers.slice(0, 10).entries()) {
    let a: string | null;
    do a = await d.question(`${i + 1}: is this real? y/n (q stops): `);
    while (a !== null && !/^[ynq]$/i.test(a));
    if (a === null || a.toLowerCase() === "q") break;
    real.push(a.toLowerCase() === "y");
  }
  const report = write(real);
  const mine = offers.filter((_, i) => real[i] === true);
  if (mine.length > 0 && !changed() && (await d.question(`Keep ${mine.length === 1 ? "the one" : `the ${mine.length}`} that you called real in a file, in your own words as shown above? It goes after 30 days or with any \`adapt forget\`. "keep" keeps, anything else does not: `)) === "keep") {
    const text: string[] = [];
    mine.forEach((c, i) => offer({ ...d, say: (t = "") => void text.push(t) }, c, i + 1, byNumber, again.find((r) => r.candidate === c)?.turns));
    replaceFile(join(home, "offers.txt"), `${KEPT}\n${text.join("\n")}\n`);
    say(`Kept in ${join(home, "offers.txt")}.`);
  }
  say(`\n${report}\n\nAlso written to ${join(home, "measurement.txt")}`);
}

export function showSends(d: Desk, which: string | undefined): void {
  const all = sends(layerHome(d.env));
  if (all.length === 0) return d.say("Nothing was sent in the last 30 days.");
  if (which !== undefined) d.say("The text of a send is not kept. `adapt read --once` shows it before you say yes.");
  all.forEach((s, i) => d.say(`${String(i + 1).padStart(3)}  ${s.at.slice(0, 16).replace("T", " ")}  ${s.model}  pass ${s.pass}  ${s.turns} turns${s.chars === undefined ? "" : `  ${s.chars} characters`}`));
}

export async function run(command: string, word: string | undefined, flags: ReadonlyMap<string, string>, d: Desk): Promise<void> {
  if (command === "sends") return showSends(d, word);
  if (flags.has("--daily")) {
    if (flags.get("--daily") === "off") return d.say("Daily reading is not built: nothing is ever sent on its own. Each send needs its own yes.");
    throw new Error("Daily reading is not built. Each send needs its own yes: `adapt read --once`");
  }
  if (word !== undefined) throw new Error("Too many words. adapt --help shows what there is");
  return read(d);
}
