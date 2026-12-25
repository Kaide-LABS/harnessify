// What is kept between commands (SPEC.md 9.2, 9.4): settings, tasks, copies of files, the ledger. All of it lies outside the work tree, in a folder only its owner reads.
// Commands may be killed at any step and may run at the same moment. So every file is replaced whole, one command at a time, and every record carries a seal:
// a hash of itself. A record that was edited by hand no longer fits its seal. The seal is no secret; it makes a change visible, it does not prevent one.

import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { Lost } from "./tree.ts";
import type { Baseline, Store } from "./tree.ts";

export const KINDS = ["fix", "feature", "refactor", "new"] as const;
export type Kind = (typeof KINDS)[number];

export interface Settings {
  enabled: boolean;
  mode: "limit" | "show";
  sentence: boolean;
  share_small: number;
  share_large: number;
  small_up_to: number;
  min_units: number;
  slack_ratio: number;
  slack_units: number;
  end_units: number;
  end_ratio: number;
  ceilings: Record<Kind, number>;
  factor: number;
  default_estimate: number;
  max_refusals: number;
  after_refusals: "accept" | "ask";
  max_send_backs: number;
  replan_factor: number;
  comment_allowance: number;
  dependency_charge: number;
  reference_rate: number;
  protect: boolean;
  protect_golf: boolean;
  on_error: "open" | "closed";
  counted_paths: string[];
  uncounted_paths: string[];
  generated_paths: string[];
  host_key: string | null;
  command: string;
}

type Check = (v: unknown) => boolean;
const flag: Check = (v) => typeof v === "boolean";
const number = (min: number, max: number): Check => (v) => typeof v === "number" && v >= min && v <= max;
const whole = (min: number, max: number): Check => (v) => Number.isInteger(v) && number(min, max)(v);
const either = (...of: readonly string[]): Check => (v) => of.includes(v as string);
const paths: Check = (v) => Array.isArray(v) && v.every((p) => typeof p === "string" && p !== "" && !isAbsolute(p) && !p.split("/").includes(".."));
const table = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const SETTINGS: { readonly [K in keyof Settings]: readonly [Settings[K], Check] } = {
  enabled: [false, flag],
  mode: ["limit", either("limit", "show")],
  sentence: [true, flag],
  share_small: [0.75, number(0.3, 1)],
  share_large: [0.5, number(0.3, 1)],
  small_up_to: [1500, whole(300, 100_000)],
  min_units: [300, whole(0, 100_000)],
  slack_ratio: [0.3, number(0, 2)],
  slack_units: [150, whole(0, 100_000)],
  end_units: [1500, whole(0, 1_000_000)],
  end_ratio: [0.2, number(0, 10)],
  ceilings: [{ fix: 1500, feature: 6000, refactor: 6000, new: 12_000 }, (v) => table(v) && Object.entries(v).every(([k, n]) => either(...KINDS)(k) && whole(300, 10_000_000)(n))],
  factor: [1, number(0.5, 1.5)],
  default_estimate: [700, whole(1, 10_000_000)],
  max_refusals: [3, whole(0, 10)],
  after_refusals: ["accept", either("accept", "ask")],
  max_send_backs: [1, whole(0, 1)],
  replan_factor: [1.5, number(1, 3)],
  comment_allowance: [0.15, number(0, 1)],
  dependency_charge: [500, whole(0, 100_000)],
  reference_rate: [10, (v) => v === 0 || whole(2, 1000)(v)],
  protect: [true, flag],
  protect_golf: [false, flag],
  on_error: ["open", either("open", "closed")],
  counted_paths: [[], paths],
  uncounted_paths: [[], paths],
  generated_paths: [[], paths],
  host_key: [null, (v) => typeof v === "string" && v.length >= 16],
  command: ["hfy-limit", (v) => typeof v === "string" && v.trim() !== ""],
};
export const DEFAULTS = Object.fromEntries(Object.entries(SETTINGS).map(([k, [v]]) => [k, v])) as unknown as Settings;

function merge(into: Settings, from: Record<string, unknown>, where: string): Settings {
  for (const [k, v] of Object.entries(from)) {
    if (!Object.hasOwn(SETTINGS, k)) throw new Error(`unknown setting ${JSON.stringify(k)} in ${where}`);
    if (!SETTINGS[k as keyof Settings][1](v)) throw new Error(`the setting ${JSON.stringify(k)} in ${where} has a value that is not allowed`);
  }
  const all = { ...into, ...from, ceilings: { ...into.ceilings, ...(from.ceilings as object | undefined) } } as Settings;
  if (all.share_large > all.share_small) throw new Error(`the setting "share_large" in ${where} must not be above "share_small"`);
  return all;
}

/** A base folder of the XDG rules; a relative one is to be ignored. */
const home = (name: string, usual: string): string => join(isAbsolute(process.env[name] ?? "") ? (process.env[name] as string) : join(homedir(), usual), "hfy-limit");
export const settingsFile = (): string => join(home("XDG_CONFIG_HOME", ".config"), "config.json");

/** The person's settings for one root. A mistake in the file is an error, never another limit. */
export function readSettings(root: string): Settings {
  const file = settingsFile();
  let settings = DEFAULTS;
  if (existsSync(file)) {
    let all: unknown;
    try {
      all = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      // The same error as for a file that holds something else.
    }
    if (!table(all)) throw new Error(`${file} is not readable JSON`);
    const { repos = {}, ...rest } = all;
    settings = merge(settings, rest, file);
    if (!table(repos)) throw new Error(`the setting "repos" in ${file} has a value that is not allowed`);
    for (const [path, own] of Object.entries(repos)) {
      if (!table(own)) throw new Error(`the setting "repos" in ${file} has a value that is not allowed`);
      const merged = merge(settings, own, `${file} for ${path}`);
      if ((existsSync(path) ? realpathSync.native(path) : path) === root) settings = merged;
    }
  }
  const switched = process.env.HFY_LIMIT ?? "";
  if (!["", "0", "1"].includes(switched)) throw new Error("HFY_LIMIT must be 0 or 1");
  return switched === "" ? settings : { ...settings, enabled: switched === "1" };
}

export const hash = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex");

export interface Task {
  v: 1;
  task: string;
  agent: string | null;
  agent_version: string | null;
  created: string;
  updated: string;
  /** Set while the start is being recorded: which command does it. */
  starting: string | null;
  baseline: Baseline | null;
  /** The settings as they were at the start. Of the host's key only the hash is kept. */
  settings: Settings;
  /** Why there is no count, if there is none. */
  unmeasured: string | null;
  reference: boolean;
  plan: { units: number; kind: Kind; source: "agent" | "host" | "default"; at: string; chained: boolean | null } | null;
  first_cap: number | null;
  cap: number | null;
  budget: number | null;
  refuse_above: number | null;
  send_back_above: number | null;
  replan: { from: number; to: number; reason: string } | null;
  exception: { reason: string } | null;
  exception_claims: number;
  raised: number;
  raises: { units: number; reason: string }[];
  plan_refused: boolean;
  refusals: number;
  refused_units: number;
  /** Units of writes that went ahead after the last refusal. */
  units_after_cap: number;
  send_backs_used: number;
  shown: number;
  writes: { tool: number; shell: number };
  counted: number | null;
  counted_at: string | null;
  forgiven: string[];
  notes: string[];
  checked: boolean;
  closed: boolean;
  closed_at: string | null;
  /** The ledger line of a closed task until it is written. */
  pending: LedgerBody | null;
  last: object | null;
}

export function newTask(task: string, settings: Settings, starting: string | null = null): Task {
  const now = new Date().toISOString();
  return {
    v: 1, task, agent: null, agent_version: null, created: now, updated: now, starting, baseline: null, settings, unmeasured: null, reference: false,
    plan: null, first_cap: null, cap: null, budget: null, refuse_above: null, send_back_above: null, replan: null, exception: null, exception_claims: 0, raised: 0, raises: [],
    plan_refused: false, refusals: 0, refused_units: 0, units_after_cap: 0, send_backs_used: 0, shown: 0, writes: { tool: 0, shell: 0 },
    counted: null, counted_at: null, forgiven: [], notes: [], checked: false, closed: false, closed_at: null, pending: null, last: null,
  };
}

export const folderOf = (root: string): string => join(stateHome(), hash(root).slice(0, 16));
export const stateHome = (): string => home("XDG_STATE_HOME", ".local/state");

const WAIT_MS = 5000;
const STALE_MS = 30_000;
const DAY_MS = 86_400_000;
const sleep = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const codeOf = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? "";
/** On Windows a file that another process has open, or is just deleting, gives one of these for a moment. */
const passing = (e: unknown): boolean => process.platform === "win32" && ["EPERM", "EACCES", "EBUSY"].includes(codeOf(e));

function patient<T>(work: () => T): T {
  for (let i = 0; ; i++) {
    try {
      return work();
    } catch (e) {
      if (!passing(e) || i === 40) throw e;
      sleep(25);
    }
  }
}
const textOf = (file: string): string | null => {
  try {
    return patient(() => readFileSync(file, "utf8"));
  } catch (e) {
    if (codeOf(e) === "ENOENT") return null;
    throw e;
  }
};

/** Makes the file, which only one process can do. */
function claim(file: string, token: string): boolean {
  try {
    writeFileSync(file, token, { flag: "wx", mode: 0o600 });
    return true;
  } catch (e) {
    if (codeOf(e) === "EEXIST" || passing(e)) return false;
    throw e;
  }
}
const isStale = (file: string): boolean => {
  try {
    return Math.abs(Date.now() - lstatSync(file).mtimeMs) > STALE_MS;
  } catch {
    return false;
  }
};
/** Takes away the lock of a command that was killed. Only the one process that holds the second claim may, and it looks again first: the lock may be a new one by now. */
function breakLock(lock: string, token: string): void {
  if (!isStale(lock)) return;
  const breaker = `${lock}.break`;
  if (!claim(breaker, token)) {
    if (isStale(breaker)) rmSync(breaker, { force: true });
    return;
  }
  try {
    if (isStale(lock)) rmSync(lock, { force: true });
  } finally {
    rmSync(breaker, { force: true });
  }
}

const seal = (body: object, before = ""): string => hash(before + JSON.stringify(body));
/** The object, if the text is one and fits its seal. */
function unseal(text: string | null): object | null {
  try {
    const { seal: mark, ...body } = JSON.parse(text as string) as { seal?: string };
    return mark === seal(body) ? body : null;
  } catch {
    return null;
  }
}

/** The records of one root, while the lock is held. */
export interface Box { readonly dir: string; save(file: string, body: object): void }

/** Runs `work` while no other command reads or writes the records of this root. */
export function locked<T>(dir: string, work: (box: Box) => T): T {
  mkdirSync(join(dir, "tasks"), { recursive: true, mode: 0o700 });
  const lock = join(dir, "lock");
  const token = randomUUID();
  for (const until = Date.now() + WAIT_MS; !claim(lock, token); sleep(50)) {
    breakLock(lock, token);
    if (Date.now() > until) throw new Error("another hfy-limit command is at work or was stopped; try again in half a minute");
  }
  const save = (file: string, body: object): void => {
    const target = join(dir, file);
    const temporary = `${target}.${token}.tmp`;
    const fd = openSync(temporary, "wx", 0o600);
    try {
      writeFileSync(fd, `${JSON.stringify({ ...body, seal: seal(body) })}\n`);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    // A command that was held up for longer than a lock lasts must not write over the work of the next one.
    if (textOf(lock) !== token) throw new Error("this command was held up and lost its turn; run it again");
    patient(() => renameSync(temporary, target));
  };
  try {
    return work({ dir, save });
  } finally {
    if (textOf(lock) === token) patient(() => rmSync(lock, { force: true }));
  }
}

export function validId(id: string): string {
  // No name that means a folder, a device or another name to some system.
  if (!/^[A-Za-z0-9_-](?:[A-Za-z0-9._-]{0,78}[A-Za-z0-9_-])?$/.test(id) || /^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(id)) throw new Error(`not a task id: ${JSON.stringify(id)}`);
  return id;
}
const taskFile = (id: string): string => `tasks/${id}.json`;
export function saveTask(box: Box, t: Task): void {
  t.updated = new Date().toISOString();
  box.save(taskFile(t.task), t);
}

/** Puts a damaged record aside, with the copies of the files at the start, and says so in the ledger. */
function setAside(box: Box, id: string): Error {
  const file = join(box.dir, taskFile(id));
  if (existsSync(file)) patient(() => renameSync(file, `${file}.bad`));
  else writeFileSync(`${file}.bad`, "", { mode: 0o600 });
  toLedger(box, { v: 1, task: id, verdict: null, notes: ["record-damaged"], closed_at: new Date().toISOString() });
  return damaged(box, id);
}
const damaged = (box: Box, id: string): Error => new Error(`the record of task ${id} is damaged or was changed by something else; its size is not known. What is left is in ${join(box.dir, "tasks")}`);

/** A task by its id. A record that is damaged, edited, or gone while its copies are still there is an error, not a task that never was. */
export function loadTask(box: Box, id: string): Task | null {
  const text = textOf(join(box.dir, taskFile(id)));
  if (text === null) {
    if (existsSync(join(box.dir, `${taskFile(id)}.bad`))) throw damaged(box, id);
    if (existsSync(join(box.dir, "base", id))) throw setAside(box, id);
    return null;
  }
  const t = unseal(text) as Task | null;
  if (t === null) throw setAside(box, id);
  if (t.v !== 1) throw new Error(`the record of task ${id} was written by another version`);
  if (t.task !== id) throw new Error(`${id} and ${t.task} are the same name on this machine`);
  return t;
}

/** Every task with a sound record. `bad` holds one error for each that has none. */
export function allTasks(box: Box): { tasks: Task[]; bad: Error[] } {
  const names = readdirSync(join(box.dir, "tasks")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  const copies = existsSync(join(box.dir, "base")) ? readdirSync(join(box.dir, "base")) : [];
  const tasks: Task[] = [];
  const bad: Error[] = [];
  for (const id of new Set([...names, ...copies])) {
    try {
      const t = loadTask(box, id);
      if (t !== null) tasks.push(t);
    } catch (e) {
      bad.push(e as Error);
    }
  }
  return { tasks, bad };
}

export function storeOf(dir: string, id: string): Store {
  const folder = join(dir, "base", id);
  return {
    put: (bytes) => {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const name = hash(bytes);
      writeFileSync(join(folder, name), bytes, { mode: 0o600 });
      return name;
    },
    get: (name) => {
      let bytes: Buffer | undefined;
      try {
        bytes = patient(() => readFileSync(join(folder, name)));
      } catch {
        // The same as a copy that was changed.
      }
      if (bytes === undefined || hash(bytes) !== name) throw new Lost("baseline-damaged", "the copies of the files at the start are damaged");
      return bytes;
    },
  };
}
export const dropCopies = (box: Box, id: string): void => patient(() => rmSync(join(box.dir, "base", id), { recursive: true, force: true }));

/** What a ledger line holds at the least. */
export interface LedgerBody { v: 1; task: string; verdict: string | null; closed_at: string; notes: readonly string[] }
export interface Line { task?: string; closed_at?: string; reference?: boolean; notes?: string[]; seal: string }
/** The lines of the ledger that can be read. The rest of one cut short by a crash is passed over; its task writes it again. */
export function ledger(box: Box): Line[] {
  return (textOf(join(box.dir, "ledger.jsonl")) ?? "").split("\n").flatMap((l) => {
    try {
      const line = JSON.parse(l) as Line | null;
      return typeof line === "object" && line !== null ? [line] : [];
    } catch {
      return [];
    }
  });
}
/** Is the ledger as this feature wrote it? Each seal covers the one before, and the last is written down apart. What came before a line that already reports a change is not looked at again. */
export function ledgerHolds(box: Box, lines = ledger(box)): boolean {
  const from = lines.findLastIndex((l) => l.notes?.includes("ledger-changed"));
  let before = lines[from]?.seal ?? "";
  for (const { seal: mark, ...body } of lines.slice(from + 1)) {
    if (mark !== seal(body, before)) return false;
    before = mark;
  }
  const text = textOf(join(box.dir, "ledger.last"));
  const last = text === null ? "" : (unseal(text) as { last: string } | null)?.last;
  // Killed between the two writes, the last line is one ahead.
  return last === before || last === (lines.at(-2)?.seal ?? "");
}
/** Adds one line, once: the same task closed at the same moment is not written again. */
export function toLedger(box: Box, body: LedgerBody): void {
  const file = join(box.dir, "ledger.jsonl");
  const lines = ledger(box);
  let last = lines.at(-1)?.seal ?? "";
  if (!lines.some((l) => l.task === body.task && l.closed_at === body.closed_at)) {
    const whole = ledgerHolds(box, lines) || body.notes.includes("ledger-changed") ? body : { ...body, notes: [...body.notes, "ledger-changed"] };
    last = seal(whole, last);
    const text = textOf(file) ?? "";
    appendFileSync(file, `${text === "" || text.endsWith("\n") ? "" : "\n"}${JSON.stringify({ ...whole, seal: last })}\n`, { mode: 0o600 });
  }
  box.save("ledger.last", { last });
}

/** Removes what nobody needs any more: halves of files from killed commands, and tasks closed or put aside 30 days ago. */
export function tidy(box: Box, tasks: readonly Task[], now = Date.now()): void {
  const old = (f: string, ms: number): boolean => now - lstatSync(f).mtimeMs > ms;
  for (const f of ["", "tasks"].flatMap((d) => readdirSync(join(box.dir, d)).map((n) => join(box.dir, d, n)))) {
    if (f.endsWith(".tmp") && old(f, STALE_MS)) rmSync(f, { force: true });
    if (f.endsWith(".json.bad") && old(f, 30 * DAY_MS)) {
      dropCopies(box, basename(f, ".json.bad"));
      rmSync(f, { force: true });
    }
  }
  for (const t of tasks) if (t.closed && t.pending === null && now - Date.parse(t.closed_at as string) > 30 * DAY_MS) rmSync(join(box.dir, taskFile(t.task)), { force: true });
}

export function logError(dir: string, message: string): void {
  appendFileSync(join(dir, "errors.log"), `${new Date().toISOString()} ${message.split("\n")[0]}\n`, { mode: 0o600 });
}

/** Records that the person has looked at the lists of paths in this file. */
export const saveTrust = (box: Box, sha256: string): void => box.save("trust.json", { v: 1, sha256, at: new Date().toISOString() });
const REPO_FILE = ".hfy-limit.json";
/** The repository's own lists of paths. They count only while the file is the one the person trusted. */
export function repoPaths(root: string, dir: string): { hash: string | null; lists: Partial<Settings>; trusted: boolean } {
  let text: string;
  try {
    const st = lstatSync(join(root, REPO_FILE));
    if (!st.isFile() || st.size > 1_000_000) throw new Error();
    text = readFileSync(join(root, REPO_FILE), "utf8");
  } catch {
    return { hash: null, lists: {}, trusted: false };
  }
  const now = hash(text);
  if ((unseal(textOf(join(dir, "trust.json"))) as { sha256: string } | null)?.sha256 !== now) return { hash: now, lists: {}, trusted: false };
  let all: unknown;
  try {
    all = JSON.parse(text);
  } catch {
    // Not readable: it lists nothing.
  }
  const lists: Partial<Settings> = {};
  for (const k of ["counted_paths", "uncounted_paths", "generated_paths"] as const) if (table(all) && paths(all[k])) lists[k] = all[k] as string[];
  return { hash: now, lists, trusted: true };
}
