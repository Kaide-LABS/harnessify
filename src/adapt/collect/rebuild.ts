// `adapt rebuild`: records from before, which hold words, become labels as far as Claude Code still has the messages; then the words go. Only after the person's own yes. The labels are on the disk before
// the first file with words is removed, and as long as one such file is there every command says so: a stop in the middle loses nothing and hides nothing, and the command can simply be given again.

import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { draft, EMITS, here, locate, reader, sessionFiles } from "./claude.ts";
import { room } from "./core.ts";
import { misfit, numberOf, pick, SOURCES, STOPS } from "./form.ts";
import type { Envelope } from "./form.ts";
import { oldLog, oldProjects, pause, STOPPED } from "./old.ts";
import { idOf, seal } from "./seal.ts";
import { replaceFile, WHERE } from "./store.ts";
import type { Config, Store } from "./store.ts";
import { close, facts, start } from "./transcript.ts";

export interface Person { say(text?: string): void; question(text: string): Promise<string | null>; readonly keyboard: boolean }

/** A line of the earlier form: only what is needed, and nothing of it is believed. */
interface Before { readonly id: string; readonly kind: string; readonly at: string; readonly by: string; readonly author: string; readonly turn: string; readonly session: string; readonly body: Record<string, unknown> }
function before(store: Store, id: string): { events: Before[]; damaged: number } {
  const file = join(store.dir(id), "events.jsonl");
  const events = new Map<string, Before>();
  let damaged = 0;
  for (const l of existsSync(file) ? readFileSync(file, "utf8").split("\n") : []) {
    if (l === "") continue;
    try {
      const r = JSON.parse(l) as { [k: string]: any };
      if (typeof r.id !== "string" || typeof r.kind !== "string") throw new Error();
      events.set(r.id, { id: r.id, kind: r.kind, at: String(r.at), by: SOURCES.find((s) => s === r.source?.adapter) ?? "history", author: String(r.author), turn: numberOf(/^turn:(.+)$/.exec(r.source?.ref ?? "")?.[1]), session: numberOf(r.subject?.session), body: r.body ?? {} });
    } catch {
      damaged++;
    }
  }
  return { events: [...events.values()], damaged };
}

interface Plan { readonly id: string; readonly path: string | null; readonly records: Envelope[]; readonly events: number; readonly damaged: number; readonly typed: number; readonly found: number; readonly answers: boolean }
/** What can be made anew. It reads and writes nothing. */
function plan(store: Store, c: Config | null, id: string): Plan {
  const where = join(store.dir(id), WHERE);
  const path = c?.projects[id]?.path ?? (existsSync(where) ? readFileSync(where, "utf8") : null);
  const { events, damaged } = before(store, id);
  const left = new Map(events.map((e) => [e.id, e]));
  const records: Envelope[] = [];
  const turns = new Set<string>();
  const add = (d: Parameters<typeof seal>[0], by: string): void => {
    try {
      const r = seal(d, { name: by, collects: "", used_for: "", emits: [d.kind] }, c?.key ?? "");
      if (Date.parse(r.expires_at) > Date.now()) records.push(r);
    } catch {
      // it does not fit the form: it is lost, and counted so
    }
  };
  if (c !== null && path !== null) {
    const all: Config = { ...c, projects: { ...c.projects, [id]: c.projects[id] ?? { path, on: {} } } };
    const { desk } = room(store, all, id, "history");
    const files = new Set([...sessionFiles(desk)].map((f) => f.file));
    // sessions that began in another folder and moved here
    for (const s of new Set(events.map((e) => e.session))) {
      const file = [...files].some((f) => basename(f) === `${s}.jsonl`) ? null : locate(desk, `${s}.jsonl`);
      if (file !== null) files.add(file);
    }
    for (const file of files) {
      const cursor = start();
      const whole = function* () {
        yield* facts(file, cursor, { damaged: 0, long: 0 }, reader(desk));
        yield* close(cursor);
      };
      for (const f of here(desk, file, cursor, whole())) {
        const d = draft(f, desk.names);
        if (d === null || !(EMITS as readonly string[]).includes(d.kind)) continue;
        const sig = idOf(c.key, d.key);
        const old = left.get(sig);
        if (old === undefined) continue;
        turns.add(f.turn);
        left.delete(sig);
        // who stopped a turn is known from that moment only, not from the file
        add(d.kind === "action.interrupted" ? { ...d, author: old.author === "host" ? "host" : "person", body: { reason: pick(STOPS, old.body.reason) } } : d, old.by);
      }
    }
    // what was seen of an edit is numbers only, and stands in no file of Claude Code
    for (const e of left.values()) {
      if (!e.kind.startsWith("outcome.edit_") || !turns.has(e.turn)) continue;
      const { lines, surviving, minutes, back_to_commit, unsure } = e.body;
      const like = seal({ kind: "action.replied", at: e.at, author: "agent", key: e.id, session: e.session, turn: e.turn, body: {} }, { name: "git", collects: "", used_for: "", emits: ["action.replied"] }, c.key);
      const r = { ...like, id: e.id, kind: e.kind, by: "git", author: "host", body: { lines, surviving, minutes, back_to_commit, unsure } } as Envelope;
      if (misfit(r) === null && Date.parse(r.expires_at) > Date.now()) records.push(r);
    }
  }
  const messages = events.filter((e) => e.kind === "prompt.submitted" && e.author === "person");
  const made = new Set(records.map((r) => r.id));
  return { id, path, records, events: events.length, damaged, typed: messages.length, found: messages.filter((e) => made.has(e.id)).length, answers: store.old(id).some((f) => basename(f).startsWith("about-answers.txt")) || events.some((e) => e.by === "about") };
}

const drop = (file: string): void => rmSync(file, { force: true, maxRetries: 10, retryDelay: 50 });
const n = (count: number, word: string): string => `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;

/** Gives false if something with words is still there. */
export async function rebuild(store: Store, d: Person): Promise<boolean> {
  const layer = dirname(store.home);
  let c: Config | null = null;
  let known = true;
  try {
    c = store.config();
  } catch {
    known = false; // the earlier program can not read them either, so it stores nothing
  }
  // first, as with every other command: an earlier hook that still runs would store words again, right after they were taken out
  if (c?.v === 1) {
    let why = "another `adapt` command is at work";
    try {
      if (pause(store)) d.say(STOPPED);
      c = store.config();
    } catch (e) {
      why = (e as NodeJS.ErrnoException).code ?? "our settings could not be written";
    }
    if (c?.v === 1) return d.say(`The earlier program, which stores words, could not be stopped (${why}). No record was changed. Give the command again in ten seconds.`), false;
  }
  const ids = oldProjects(store);
  const log = oldLog(layer);
  if (ids.length + log.length === 0) return d.say("There is nothing from an earlier version here that holds words of yours."), true;
  store.names(); // with a list that can not be read a message with such a word could get a label
  if (!known) d.say("Our settings can not be read, so no old record can be matched to a message.");
  d.say("Looking at what Claude Code still has. No record is changed yet.");
  const plans = ids.map((id) => plan(store, c, id));
  for (const p of plans) {
    d.say(`\n${p.path ?? `A project whose folder is not known (${store.dir(p.id)})`}`);
    d.say(`  From before: ${n(p.events, "event")}${p.damaged === 0 ? "" : ` and ${n(p.damaged, "damaged line")}`}, ${n(p.typed, "message")} of yours among them.`);
    d.say(`  Claude Code still has ${p.found} of these messages: with what belongs to them they become ${n(p.records.length, "event")} in labels.`);
    if (p.events > p.records.length) d.say(`  LOST: ${n(p.events - p.records.length, "event")}, ${n(p.typed - p.found, "message")} of yours among them. The count no longer has them.`);
    if (p.damaged > 0) d.say(`  LOST: ${n(p.damaged, "damaged line")}. ${p.damaged === 1 ? "It" : "They"} can not be read, so nothing can be made of ${p.damaged === 1 ? "it" : "them"}, and ${p.damaged === 1 ? "it goes" : "they go"} with the words.`);
    if (p.answers) d.say("  LOST: what you answered to `adapt ask` in your own words. `adapt ask` now lets you choose from lists.");
  }
  if (plans.length > 0) d.say("\nLOST everywhere: the words themselves, names of your own skills, commands and connected servers, versions, exact lengths and numbers of tokens. What you decided with --settle and --label stays for the messages that stay.");
  if (log.length > 0) d.say(`\nFrom \`adapt read\`: ${log.map((f) => basename(f)).join(" and ")}. The words of what was sent go, and how often and how much was sent stays; offers that you did not choose to keep go.`);
  d.say("\nClaude Code's own files are not changed; they still hold what you typed. So may backups of this disk.");
  if (!/^yes$/i.test((await d.question("This can not be undone. Type yes to do it: ")) ?? "")) return d.say("No record was changed. The words are still there, and nothing new is recorded beside them."), false;

  const stuck: string[] = [];
  for (const p of plans) {
    const done = store.alone(p.id, 10_000, () => {
      if (!existsSync(store.dir(p.id))) return "gone";
      // what was forgotten while the question was open does not come back
      const still = new Set(before(store, p.id).events.map((e) => e.id));
      const forgotten = store.forgotten(p.id);
      const all = new Map(store.read(p.id).records.map((r) => [r.id, r]));
      for (const r of p.records) if (still.has(r.id) && !forgotten.has(r.id) && !all.has(r.id)) all.set(r.id, r);
      store.write(p.id, [...all.values()]);
      // what the sources remembered then has names of files in it; it is made anew
      const memory = readdirSync(store.dir(p.id)).filter((f) => /^(?:hooks|history|git|all)-.*\.(?:json|tmp)$/.test(f)).map((f) => join(store.dir(p.id), f));
      for (const f of [...memory, ...store.old(p.id)]) {
        try {
          drop(f);
        } catch {
          // named below
        }
      }
      return all.size;
    });
    if (done === null) stuck.push(store.dir(p.id));
    else if (done !== "gone") {
      stuck.push(...store.old(p.id));
      d.say(`${p.path ?? store.dir(p.id)}: ${n(done, "event")} in labels.`);
    }
  }
  if (log.length > 0) new (store.constructor as new (home: string) => Store)(layer).alone("money", 5000, () => {
    const file = join(layer, "sends.jsonl");
    if (log.includes(file)) {
      const lines = readFileSync(file, "utf8").split("\n").flatMap((l) => {
        try {
          const { at, model, pass, turns, text } = JSON.parse(l) as { [k: string]: any };
          if (Number.isNaN(Date.parse(at))) return [];
          return [`${JSON.stringify({ at: new Date(at).toISOString(), model: /^claude-[a-z0-9-]{1,40}$/.test(model) ? model : "other", pass: pass === 2 ? 2 : 1, turns: Number(turns) || 0, chars: String(text ?? "").length })}\n`];
        } catch {
          return [];
        }
      });
      replaceFile(file, lines.join(""));
    }
    for (const f of log) if (f !== file) drop(f);
  });
  stuck.push(...oldLog(layer));
  if (stuck.length > 0) return d.say(`NOT DONE YET: words are still in ${stuck.join(", ")}. Something else has them open. Give the command again in ten seconds.`), false;
  d.say("The words are gone from Adapt's files. From now on only labels are recorded.");
  return true;
}
