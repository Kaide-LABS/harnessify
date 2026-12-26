// The record of the last look: one file of our own, outside every project. It holds fingerprints and states, never the content of a piece.

import { closeSync, constants, copyFileSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { patient } from "../limit/state.ts";
import { showDeep } from "./text.ts";
import type { FileHash, State } from "./types.ts";

export interface Acceptance {
  readonly fingerprint: string;
  readonly reason: string;
  readonly date: string;
}
export interface Entry {
  readonly kind: string;
  readonly name: string;
  /** "user", or the project folder it was seen in: only what was looked at can be missing. */
  readonly root: string;
  /** The LAST GOOD fingerprint. When a look cannot read the piece, this stays as it was. */
  readonly hash: string | null;
  readonly files: readonly FileHash[];
  /** Files outside the piece that its commands start. */
  readonly started?: readonly FileHash[];
  /** The last look could not read the piece in full, so `hash`, `files` and `runs` are from an earlier one. */
  readonly unread?: boolean;
  /** Not there at the last look. Kept, so that a piece which goes away and comes back changed is noticed. */
  readonly gone?: boolean;
  /** Short hashes of the commands that run by themselves, to tell a new one from an old one. */
  readonly runs: readonly string[];
  readonly state: State;
  readonly rules: number;
  /** SkillSpector's version, or null when it did not run. */
  readonly scanner: string | null;
  readonly date: string;
  readonly accepted: readonly Acceptance[];
}
export interface LookRecord {
  readonly version: 1;
  /** When each root was last looked at. */
  readonly looks: Readonly<Record<string, string>>;
  readonly pieces: Readonly<Record<string, Entry>>;
}
export const EMPTY: LookRecord = { version: 1, looks: {}, pieces: {} };

export const recordPath = (env: NodeJS.ProcessEnv = process.env): string => join(env.ADAPT_HOME !== undefined && isAbsolute(env.ADAPT_HOME) ? env.ADAPT_HOME : join(homedir(), ".adapt"), "check-skills.json");

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
function valid(e: unknown): e is Entry {
  if (!isObj(e)) return false;
  const strings = [e.kind, e.name, e.root, e.state, e.date].every((x) => typeof x === "string");
  const files = Array.isArray(e.files) && e.files.every((f) => isObj(f) && typeof f.path === "string" && typeof f.sha === "string");
  const accepted = Array.isArray(e.accepted) && e.accepted.every((a) => isObj(a) && typeof a.fingerprint === "string" && typeof a.reason === "string" && typeof a.date === "string");
  const started = e.started === undefined || (Array.isArray(e.started) && e.started.every((f) => isObj(f) && typeof f.path === "string" && typeof f.sha === "string"));
  return started && strings && files && accepted && (e.hash === null || typeof e.hash === "string") && Array.isArray(e.runs);
}

export function readRecord(path: string): { readonly record: LookRecord; readonly problem?: string } {
  let raw: string;
  try {
    // not blocking: in place of the file there may be a pipe that never ends
    const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    try {
      if (!fstatSync(fd).isFile()) throw new Error("not a file");
      raw = readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT" ? { record: EMPTY } : { record: EMPTY, problem: "The record of the last look could not be read, so changes cannot be shown this time." };
  }
  try {
    const v: unknown = JSON.parse(raw);
    if (isObj(v) && v.version === 1 && isObj(v.pieces) && isObj(v.looks) && Object.values(v.pieces).every(valid) && Object.values(v.looks).every((x) => typeof x === "string")) return { record: v as unknown as LookRecord };
  } catch {
    /* damaged: said below */
  }
  return { record: EMPTY, problem: "The record of the last look is damaged, so changes cannot be shown this time and accepted findings are forgotten. The damaged file is kept beside the new one." };
}

/** Written whole and then moved into place, so a break leaves the old record. */
export function writeRecord(path: string, record: LookRecord, keepOld: boolean): boolean {
  const temp = `${path}.${process.pid}.tmp`;
  try {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    if (keepOld && lstatSync(path, { throwIfNoEntry: false })?.isFile() === true) copyFileSync(path, `${path}.damaged`);
    writeFileSync(temp, `${JSON.stringify(record, null, 1)}\n`, { mode: 0o600, flag: "wx" });
    patient(() => renameSync(temp, path));
    return true;
  } catch {
    rmSync(temp, { force: true });
    return false;
  }
}

/** What goes into the record passes through the same mask as what goes to the screen. */
export const recordable = (e: Entry): Entry => showDeep(e);
