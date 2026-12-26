// Where everything is kept: one folder in the person's home, readable only by them. Records are lines of labels and numbers (form.ts); `write` below is the one place that writes them, and it takes
// nothing else. Only `forget` and the end of their time take them out, and then the file is written anew without them.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { closeSync, existsSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, statSync, unlinkSync, utimesSync, writeFileSync, writeSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";
import { line, misfit } from "./form.ts";
import type { Envelope } from "./form.ts";
import { list } from "./names.ts";
import type { List } from "./names.ts";

export const LARGEST = 50_000_000;
const PROJECT = /^proj_[0-9a-f]{12}$/;

export interface Grant { readonly grant: string; readonly since: string }
/** Below its folder, for the day when the settings can not be read. */
export const WHERE = "project.txt";
export interface Project { readonly path: string; readonly on: Readonly<Record<string, Grant>> }
/** `v` 2: labels only. A program from before does not take it, so an old copy of our hook stores no more words. */
export interface Config { readonly v: 1 | 2; readonly person: string; readonly key: string; readonly git: string | null; readonly claude: string; readonly projects: Readonly<Record<string, Project>> }

export const homeOf = (env: NodeJS.ProcessEnv = process.env): string => join(env.ADAPT_HOME !== undefined && isAbsolute(env.ADAPT_HOME) ? env.ADAPT_HOME : join(homedir(), ".adapt"), "collect");
export const newId = (kind: "p" | "proj" | "g"): string => `${kind}_${randomBytes(6).toString("hex")}`;

const pause = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** On Windows a file that somebody has open can not be replaced for a moment. */
function patient<T>(work: () => T): T {
  for (let i = 0; ; i++)
    try {
      return work();
    } catch (e) {
      if (process.platform !== "win32" || i >= 20 || !["EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e;
      pause(25);
    }
}
/** Waits until a file, or the names in a folder, are on the disk. Windows gives no way to ask that for a folder, and some disks refuse. */
export function flush(path: string, folder = false): void {
  if (folder && process.platform === "win32") return;
  try {
    const fd = openSync(path, folder ? "r" : "r+");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch (e) {
    if (!folder || !["EINVAL", "ENOTSUP", "EPERM", "EACCES", "EISDIR"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e;
  }
}
/** `durable`: the new text is on the disk before it takes the old one's place, and its name before this returns. */
export function replaceFile(file: string, text: string, next = `${file}.${randomUUID()}.tmp`, durable = false): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  try {
    writeFileSync(next, text, { mode: 0o600, flag: "wx" });
    if (durable) flush(next);
    patient(() => renameSync(next, file));
    if (durable) flush(dirname(file), true);
  } catch (e) {
    rmSync(next, { force: true });
    throw e;
  }
}

/** Two computers can share a home folder: the number of a process means something on its own one only. */
const HOST = createHash("sha256").update(hostname()).digest("hex").slice(0, 8);
/** Whoever holds a lock for long says every now and then that they are still there. */
const STALE = 60_000;
/**
 * Takes a lock away whose holder is gone. Claude Code kills our hooks in the background when it ends, also in the middle of their work. A lock always has its holder's mark in it, or is just
 * being given back. Only the one who removes the mark may remove the lock, and nobody can remove a folder that has a new mark: so nobody takes a new lock by mistake.
 */
function free(lock: string): boolean {
  try {
    const [mark] = readdirSync(lock);
    if (mark !== undefined) {
      const [pid, host] = mark.split("-");
      const old = Date.now() - statSync(lock).mtimeMs > STALE;
      if (!old && (host !== HOST || alive(Number(pid)))) return false;
      unlinkSync(join(lock, mark));
    }
    rmdirSync(lock);
    return true;
  } catch {
    return false; // somebody else was quicker
  }
}
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/** The person's list of words is there and can not be used. Its words are for the screen: they name the file. */
export class ListProblem extends Error {
  constructor(why: string) {
    super(`Your list of words that must never be stored could not be read: ${why}.`);
    this.name = "the list of words can not be used"; // what a hook notes, without a path
  }
}
/** The text of a file that a person made with any program. PowerShell's `>` and Notepad's "Unicode" write two bytes a letter, with a mark in front or without. Null: not certain. */
export function lettersOf(raw: Buffer): string | null {
  const [a, b] = raw;
  // without a mark: the second byte of a Latin letter, a blank or a line end is 0
  const zeros = [0, 0];
  for (const [i, x] of raw.entries()) if (x === 0) zeros[i % 2]!++;
  const [even, odd] = zeros as [number, number];
  const marked = raw.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]));
  const low = (a === 0xff && b === 0xfe) || (!marked && !(a === 0xfe && b === 0xff) && odd > even);
  const wide = low || (a === 0xfe && b === 0xff) || (!marked && even > 0);
  if (wide && raw.length % 2 !== 0) return null;
  const text = (!wide ? raw.toString("utf8") : low ? raw.toString("utf16le") : Buffer.from(raw).swap16().toString("utf16le")).replace(/^\ufeff/, "");
  // half a letter, a letter that UTF-8 does not have (an old "ANSI" file), signs that nobody types, or two ways of writing in one file: guessing would leave names in plain words
  return /[\0-\x08\x0e-\x1f\x7f-\x9f\ufffd]|\p{Cn}/u.test(text) || !text.isWellFormed() ? null : text;
}

export class Store {
  readonly home: string;
  constructor(home: string) {
    this.home = home;
  }
  get configFile(): string {
    return join(this.home, "config.json");
  }
  /** The person's own list of words that must not be stored, one in a line. */
  get listFile(): string {
    return join(this.home, "never-store.txt");
  }
  dir(project: string): string {
    if (!PROJECT.test(project)) throw new Error("not one of our project ids");
    return join(this.home, project);
  }
  events(project: string): string {
    return join(this.dir(project), "record.jsonl");
  }
  /** Files from before, which hold words that the person typed, and half-made copies of them. While there is one, nothing is read or recorded for this project (old.ts). */
  old(project: string): string[] {
    const dir = this.dir(project);
    return existsSync(dir) ? readdirSync(dir).filter((f) => /^(?:events\.jsonl|about-answers\.txt)(?:\..*\.tmp)?$/.test(f)).map((f) => join(dir, f)) : [];
  }

  /** Every project that has a folder or a lock here, or stands in the settings. */
  projects(): string[] {
    let known: string[] = [];
    try {
      known = Object.keys(this.config()?.projects ?? {});
    } catch {
      // then the folders have to do
    }
    return [...new Set([...known, ...this.ours().map((f) => /^proj_[0-9a-f]{12}/.exec(basename(f))?.[0] ?? "")])].filter((id) => id !== "");
  }

  config(): Config | null {
    if (!existsSync(this.configFile)) return null;
    let c: Config | null = null;
    try {
      c = JSON.parse(readFileSync(this.configFile, "utf8")) as Config | null;
    } catch {
      // the same words for everything that is wrong with it
    }
    const text = (...all: unknown[]): boolean => all.every((x) => typeof x === "string");
    const thing = (x: unknown): boolean => typeof x === "object" && x !== null;
    const good = c !== null && (c.v === 1 || c.v === 2) && text(c.key, c.person, c.claude) && thing(c.projects) && Object.entries(c.projects).every(([id, p]) => PROJECT.test(id) && text(p?.path) && thing(p.on) && Object.values(p.on).every((g) => text(g?.grant, g?.since)));
    if (!good) throw new Error("our settings file is damaged or was written by a newer version");
    return c;
  }
  saveConfig(c: Config): void {
    replaceFile(this.configFile, `${JSON.stringify({ ...c, v: 2 }, null, 1)}\n`);
  }
  /** What has to be hidden for the person's list. */
  names(): string[] {
    return this.list().hide;
  }
  /** The list has to be readable if it exists: without it the filter can not keep its word. */
  private list(): List {
    // Windows hides the ending of a file, so a new text file that is named never-store.txt there is never-store.txt.txt
    const twin = `${this.listFile}.txt`;
    const is = (file: string): boolean => lstatSync(file, { throwIfNoEntry: false }) !== undefined;
    try {
      if (is(twin)) throw new ListProblem(is(this.listFile) ? `there are two of them: put all words into ${this.listFile} and delete ${twin}` : `it has the wrong name: rename ${twin} to never-store.txt`);
      if (!is(this.listFile)) return list("");
      if (statSync(this.listFile).isDirectory()) throw new ListProblem(`a folder stands in its place: remove ${this.listFile}`);
      const text = lettersOf(readFileSync(this.listFile));
      if (text === null) throw new ListProblem(`its letters are not stored in a way that is known here: open ${this.listFile} in Notepad, choose "Save as", and there the encoding UTF-8`);
      return list(text);
    } catch (e) {
      throw e instanceof ListProblem ? e : new ListProblem(`${(e as NodeJS.ErrnoException).code ?? "it did not work"}, ${this.listFile}`);
    }
  }
  /**
   * For the screen: how many words are on the list, so that the person sees whether theirs were found. With `own`, also how they were understood: only for the person's own screen, never for a file,
   * a log or anything that is sent.
   */
  listed(own: boolean): string {
    const { names } = this.list();
    const n = names.length;
    if (n === 0) return `Words on your list never-store.txt: 0 (${existsSync(this.listFile) ? "The file is there and holds no word: " : "There is no such file: "}${this.listFile})`;
    const shown = names.slice(0, 5).map((x) => `\n    ${x.length > 60 ? `${x.slice(0, 60)}...` : x}`).join("");
    const as = own ? `\n  Understood as:${shown}${n > 5 ? `\n    and ${n - 5} more` : ""}` : "\n  How they were understood is shown only in a terminal of your own.";
    return `Words on your list never-store.txt: ${n} (${this.listFile}). Write one name per line.${as}`;
  }

  /** One at a time. Gives null when it is not our turn in time. */
  alone<T>(name: string, wait: number, work: () => T): T | null {
    const lock = join(this.home, `${name}.lock`);
    // made ready beside it and then given its name, so that a lock without the mark of its holder never exists
    const next = `${lock}.${randomUUID()}.tmp`;
    const mark = `${process.pid}-${HOST}-${randomBytes(4).toString("hex")}`;
    try {
      mkdirSync(next, { mode: 0o700 });
      writeFileSync(join(next, mark), "", { mode: 0o600 });
      for (const until = Date.now() + wait; ; pause(15)) {
        try {
          renameSync(next, lock);
          break;
        } catch (e) {
          if (!["EEXIST", "ENOTEMPTY", "EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e;
          if (existsSync(lock) && free(lock)) continue;
          if (Date.now() <= until) continue;
          if (!existsSync(lock)) throw e; // nobody holds it: we may not write here
          return null;
        }
      }
    } finally {
      rmSync(next, { recursive: true, force: true });
    }
    try {
      this.still(name);
      return work();
    } finally {
      if (existsSync(join(lock, mark))) {
        patient(() => rmSync(join(lock, mark), { force: true }));
        try {
          patient(() => rmdirSync(lock));
        } catch {
          // the next one has it already
        }
      }
    }
  }
  /** The holder of a lock is still at work. */
  still(name: string): void {
    try {
      utimesSync(join(this.home, `${name}.lock`), new Date(), new Date());
    } catch {
      // it is not ours any more; whoever writes looks at the settings first
    }
  }
  /** Files that a killed program left half made. Those of a project go with `remove`. */
  sweep(): void {
    for (const f of this.ours()) if (f.endsWith(".tmp") && Date.now() - (statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > STALE) rmSync(f, { recursive: true, force: true });
  }

  /** The project that a prompt typed in this folder belongs to, by the one rule of `tie`; null: none for certain. */
  owner(c: Config, folder: string): string | null {
    const of = (path: string): string | undefined => Object.entries(c.projects).find(([, p]) => same(p.path) === same(path))?.[0];
    const top = tie(folder, (here) => of(here) !== undefined);
    return top === null || top === "" ? null : (of(top) as string);
  }

  /** The project that a command is meant for: the nearest one above the folder, which need not be there any more. What was typed there is for `owner` to say. */
  at(c: Config, folder: string): string | null {
    if (!isAbsolute(folder)) return null;
    const trees: string[] = [];
    for (let here = full(folder); ; here = dirname(here)) {
      const id = Object.entries(c.projects).find(([, p]) => same(p.path) === same(here))?.[0];
      if (id !== undefined) return trees.every((t) => same(t).startsWith(same(join(here, ".git", "worktrees") + sep))) ? id : null;
      const git = lstatSync(join(here, ".git"), { throwIfNoEntry: false });
      if (git?.isFile() === true && git.size < 5000) trees.push(full(resolve(here, /^gitdir: (.+)$/m.exec(readFileSync(join(here, ".git"), "utf8"))?.[1]?.trim() ?? "")));
      else if (git !== undefined) return null;
      if (dirname(here) === here) return null;
    }
  }

  append(project: string, records: readonly Envelope[]): void {
    if (records.length === 0) return;
    mkdirSync(this.dir(project), { recursive: true, mode: 0o700 });
    const fd = openSync(this.events(project), "a+", 0o600);
    try {
      const { size } = fstatSync(fd);
      const last = Buffer.alloc(1, 10);
      if (size > 0) readSync(fd, last, 0, 1, size - 1);
      // a program that was killed while writing can leave half a line: ours begins on a new one
      let room = LARGEST - size;
      const lines = records.map(line).filter((l) => (room -= Buffer.byteLength(l)) >= 0);
      const data = Buffer.from(lines.length === 0 ? "" : `${last[0] === 10 ? "" : "\n"}${lines.join("")}`);
      for (let done = 0; done < data.length; ) done += writeSync(fd, data, done);
      if (lines.length < records.length) throw new Error("the record is full (50 MB)");
    } finally {
      closeSync(fd);
    }
  }

  /** Lines that are not ours to understand, or damaged, are counted and left as they are. The same event delivered twice counts once. */
  read(project: string): { records: Envelope[]; unknown: number; damaged: number } {
    const out = { records: [] as Envelope[], unknown: 0, damaged: 0 };
    const seen = new Set<string>();
    if (!existsSync(this.events(project))) return out;
    for (const line of readFileSync(this.events(project), "utf8").split("\n")) {
      if (line === "") continue;
      const r = parse(line);
      if (r === null) out.damaged++;
      else if (r === "other") out.unknown++;
      else if (!seen.has(r.id)) seen.add(r.id), out.records.push(r);
    }
    return out;
  }

  /** Writes the file anew without the lines for which `gone` says yes; damaged ones are asked about as well, as they can hold words. */
  remove(project: string, gone: (line: string, damaged: boolean) => boolean): number {
    if (!existsSync(this.dir(project))) return 0;
    // copies that a killed program left half made
    for (const f of readdirSync(this.dir(project))) if (f.endsWith(".tmp")) rmSync(join(this.dir(project), f), { recursive: true, force: true });
    let removed = 0;
    // the records from before as well: what is to go goes there too
    for (const file of [this.events(project), join(this.dir(project), "events.jsonl")].filter((f) => statSync(f, { throwIfNoEntry: false })?.isFile() === true)) {
      const lines = readFileSync(file, "utf8").split("\n").filter((l) => l !== "");
      const kept = lines.filter((l) => !gone(l, parse(l) === null));
      if (kept.length < lines.length) replaceFile(file, kept.map((l) => `${l}\n`).join(""));
      removed += lines.length - kept.length;
    }
    return removed;
  }
  /** Writes the file anew with these records in the places of those that have their numbers; a second line with one of those numbers goes. */
  replace(project: string, records: ReadonlyMap<string, Envelope>): void {
    if (records.size === 0) return;
    const done = new Set<string>();
    const all = readFileSync(this.events(project), "utf8").split("\n").filter((l) => l !== "").flatMap((l) => {
      const r = parse(l);
      const next = r === null || r === "other" ? undefined : records.get(r.id);
      if (next === undefined) return [l];
      if (done.has(next.id)) return [];
      done.add(next.id);
      return [line(next).trimEnd()];
    });
    replaceFile(this.events(project), all.map((l) => `${l}\n`).join(""));
  }
  /** All records of a project at once, on the disk before anything else is done. */
  write(project: string, records: readonly Envelope[]): void {
    replaceFile(this.events(project), records.map(line).join(""), undefined, true);
  }
  /** Takes out what is past its time, of every version: the date is a promise. A damaged line has lost its date; it goes 90 days after its event, or at once if it does not say when that was. */
  expire(project: string, now = Date.now()): number {
    return this.remove(project, (line, damaged) => (damaged ? !(Date.parse(/"at":"([^"]+)"/.exec(line)?.[1] ?? "") + 90 * 86_400_000 >= now) : Date.parse(String((JSON.parse(line) as Partial<Envelope>).expires_at)) < now));
  }

  /** Events that must not come back when the session files are read again. Ids only. */
  forgotten(project: string): Set<string> {
    const file = join(this.dir(project), "forgotten.txt");
    return new Set(existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l !== "") : []);
  }
  addForgotten(project: string, ids: readonly string[]): void {
    replaceFile(join(this.dir(project), "forgotten.txt"), [...this.forgotten(project), ...ids].map((i) => `${i}\n`).join(""));
  }

  failureFile(session?: string): string {
    return join(this.home, session === undefined ? "last-failure.json" : `rest-${session.replace(/[^\w-]/g, "").slice(0, 64)}`);
  }
  /** The session is over, and with it the rest. */
  rested(file: string): void {
    rmSync(file, { force: true });
  }
  /** Files of ours in our folder: everything else there is left alone. */
  ours(): string[] {
    return statSync(this.home, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(this.home).filter((f) => /^(?:config\.json|never-store\.txt(?:\.txt)?|last-failure\.json|rest-[\w-]+|proj_[0-9a-f]{12}|[\w-]+\.lock)(?:\.[0-9a-f-]{36}\.tmp)?$/.test(f)).map((f) => join(this.home, f)) : [];
  }
}

/**
 * The one rule that says which project a prompt belongs to, for the recorder and the reader alike: walking up from the folder it was typed in, the first one that `claimed` takes.
 * Null: that can not be told for certain, and the prompt is left out. So it is when the folder is gone or moved, when it or anything above it is a link, and when a `.git` that was
 * not claimed lies in between: another repository, a submodule or a worktree. "": no link and no repository up to the top, and nobody claimed it.
 */
export function tie(folder: string, claimed: (path: string) => boolean): string | null {
  if (!isAbsolute(folder)) return null;
  const up = [resolve(folder)];
  while (dirname(up.at(-1) as string) !== up.at(-1)) up.push(dirname(up.at(-1) as string));
  try {
    // a link anywhere above can lead elsewhere today than it did then
    if (!up.every((here) => lstatSync(here).isDirectory())) return null;
    for (const here of up) {
      if (claimed(here)) return here;
      if (lstatSync(join(here, ".git"), { throwIfNoEntry: false }) !== undefined) return null;
    }
    return "";
  } catch {
    return null;
  }
}

/** Adapt's own copies of typed words beside the records, in the folder above ours. What is older than 30 days goes, whoever comes by: a command, or a session that starts. */
export function trim(layer: string, now = Date.now()): void {
  const oldest = now - 30 * 86_400_000;
  const offers = join(layer, "offers.txt");
  if ((statSync(offers, { throwIfNoEntry: false })?.mtimeMs ?? now) < oldest) rmSync(offers, { force: true });
  const file = join(layer, "sends.jsonl");
  if (!existsSync(file)) return;
  const old = (): { all: number; kept: string[] } => {
    const lines = readFileSync(file, "utf8").split("\n").filter((l) => l !== "");
    return { all: lines.length, kept: lines.filter((l) => Date.parse(/"at":"([^"]+)"/.exec(l)?.[1] ?? "") >= oldest) };
  };
  const first = old();
  if (first.kept.length === first.all) return;
  // under the lock of `read`, so that no line that it adds meanwhile is lost
  new Store(layer).alone("money", 5000, () => replaceFile(file, old().kept.map((l) => `${l}\n`).join("")));
}

/** The real path, also of a folder that is not there any more: then as far as it is. */
export function full(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return dirname(path) === path ? path : join(full(dirname(path)), basename(path));
  }
}
/** Windows does not tell large letters from small ones in a path. */
export const same = (path: string): string => (process.platform === "win32" ? path.toLowerCase() : path);

/** Version 2 is labels. A later version says so in `v`; its lines stay, unread. A line that does not fit the form is not taken for a record, whoever wrote it. */
function parse(text: string): Envelope | "other" | null {
  try {
    const r = JSON.parse(text) as Envelope;
    if (r === null || typeof r !== "object" || typeof (r as { v?: unknown }).v !== "number") return null;
    return r.v !== 2 ? "other" : misfit(r) === null ? r : null;
  } catch {
    return null;
  }
}
