// Where everything is kept: one folder in the person's home, readable only by them. Records are lines that are added and never changed; only `forget` and the end of their time take
// them out, and then the file is written anew without them.

import { randomBytes, randomUUID } from "node:crypto";
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync, writeSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, sep } from "node:path";
import type { Envelope } from "./types.ts";

export const LARGEST = 50_000_000;

export interface Grant { readonly grant: string; readonly since: string }
export interface Project { readonly path: string; readonly on: Readonly<Record<string, Grant>> }
export interface Config { readonly v: 1; readonly person: string; readonly key: string; readonly git: string | null; readonly claude: string; readonly projects: Readonly<Record<string, Project>> }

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
export function replaceFile(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(next, text, { mode: 0o600, flag: "wx" });
    patient(() => renameSync(next, file));
  } catch (e) {
    rmSync(next, { force: true });
    throw e;
  }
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
    if (!/^proj_[0-9a-f]{12}$/.test(project)) throw new Error("not one of our project ids");
    return join(this.home, project);
  }
  events(project: string): string {
    return join(this.dir(project), "events.jsonl");
  }

  config(): Config | null {
    if (!existsSync(this.configFile)) return null;
    const c = JSON.parse(readFileSync(this.configFile, "utf8")) as Config;
    if (c.v !== 1 || typeof c.key !== "string" || typeof c.projects !== "object") throw new Error("our settings file is damaged or was written by a newer version");
    return c;
  }
  saveConfig(c: Config): void {
    replaceFile(this.configFile, `${JSON.stringify(c, null, 1)}\n`);
  }
  /** The list has to be readable if it exists: without it the filter can not keep its word. */
  names(): string[] {
    return existsSync(this.listFile) ? readFileSync(this.listFile, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#")) : [];
  }

  /** One at a time. A lock that a killed program left behind counts for ten seconds. Gives null when it is not our turn in time. */
  alone<T>(name: string, wait: number, work: () => T): T | null {
    mkdirSync(this.home, { recursive: true, mode: 0o700 });
    const lock = join(this.home, `${name}.lock`);
    for (const until = Date.now() + wait; ; pause(15)) {
      try {
        mkdirSync(lock);
        break;
      } catch (e) {
        // Windows says "not allowed" for a moment while another one takes its lock away
        const code = (e as NodeJS.ErrnoException).code ?? "";
        if (code !== "EEXIST" && !(process.platform === "win32" && ["EPERM", "EACCES"].includes(code) && Date.now() <= until)) throw e;
        if (Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 10_000) rmSync(lock, { recursive: true, force: true });
        if (Date.now() > until) return null;
      }
    }
    try {
      return work();
    } finally {
      // after more than ten seconds somebody else may have taken it for abandoned: then it is not there any more. What both wrote is still right, as the same event counts once
      patient(() => existsSync(lock) && rmdirSync(lock));
    }
  }

  /** The project whose folder this is, or lies in. */
  find(c: Config, folder: string): string | null {
    const same = (p: string): string => (process.platform === "win32" ? p.toLowerCase() : p);
    const here = same(real(folder));
    const inside = Object.entries(c.projects).filter(([, p]) => here === same(p.path) || here.startsWith(same(p.path.endsWith(sep) ? p.path : p.path + sep)));
    return inside.sort((a, b) => b[1].path.length - a[1].path.length)[0]?.[0] ?? null;
  }

  append(project: string, records: readonly Envelope[]): void {
    if (records.length === 0) return;
    mkdirSync(this.dir(project), { recursive: true, mode: 0o700 });
    const fd = openSync(this.events(project), "a+", 0o600);
    try {
      const { size } = fstatSync(fd);
      if (size > LARGEST) throw new Error("the record is full (50 MB)");
      const last = Buffer.alloc(1, 10);
      if (size > 0) readSync(fd, last, 0, 1, size - 1);
      // a program that was killed while writing can leave half a line: ours begins on a new one
      const data = Buffer.from(`${last[0] === 10 ? "" : "\n"}${records.map((r) => JSON.stringify(r)).join("\n")}\n`);
      for (let done = 0; done < data.length; ) done += writeSync(fd, data, done);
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

  /** Writes the file anew without the lines for which `gone` says yes. Damaged lines: `damaged` decides. */
  remove(project: string, gone: (r: Envelope | "other", line: string) => boolean, damaged = false): number {
    const file = this.events(project);
    if (!existsSync(file)) return 0;
    const lines = readFileSync(file, "utf8").split("\n").filter((l) => l !== "");
    const kept = lines.filter((l) => {
      const r = parse(l);
      return r === null ? !damaged : !gone(r, l);
    });
    if (kept.length < lines.length) replaceFile(file, kept.map((l) => `${l}\n`).join(""));
    return lines.length - kept.length;
  }
  /** Takes out what is past its time, of every version: the date is a promise. */
  expire(project: string, now = Date.now()): number {
    return this.remove(project, (_, line) => Date.parse(String((JSON.parse(line) as Partial<Envelope>).expires_at)) < now);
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
    return existsSync(this.home) ? readdirSync(this.home).filter((f) => /^(?:config\.json|never-store\.txt|last-failure\.json|rest-[\w-]+|proj_[0-9a-f]{12}|(?:[\w-]+)\.lock)(?:\.[0-9a-f-]{36}\.tmp)?$/.test(f)).map((f) => join(this.home, f)) : [];
  }
}

export function real(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

/** Version 1 is the only one there is. A later version says so in `v`; its lines stay, unread. */
function parse(line: string): Envelope | "other" | null {
  try {
    const r = JSON.parse(line) as Envelope;
    if (r === null || typeof r !== "object" || typeof (r as { v?: unknown }).v !== "number") return null;
    if (r.v !== 1) return "other";
    return typeof r.id === "string" && typeof r.kind === "string" && typeof r.at === "string" && typeof r.body === "object" && r.body !== null && typeof r.source === "object" && r.source !== null && typeof r.subject === "object" && r.subject !== null ? r : null;
  } catch {
    return null;
  }
}
