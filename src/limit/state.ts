// What is kept between commands (SPEC.md 9.2, 9.4): settings, tasks, copies of files, the ledger. All of it lies outside the work tree, in a folder only its owner reads.
// Commands may be killed at any step and may run at the same moment. So every file is replaced whole, one command at a time, and every record carries a seal:
// a hash of itself. A record that was edited by hand no longer fits its seal. The seal is no secret; it makes a change visible, it does not prevent one.

import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { DEADLINE, failed } from "./tree.ts";
import type { Baseline, Store } from "./tree.ts";
import { UNITS_PER_LINE } from "./units.ts";

export const KINDS = ["fix", "feature", "refactor", "new"] as const;
export type Kind = (typeof KINDS)[number];

type Check = (v: unknown) => boolean;
const flag: Check = (v) => typeof v === "boolean";
const number = (min: number, max: number): Check => (v) => typeof v === "number" && v >= min && v <= max;
const whole = (min: number, max: number): Check => (v) => Number.isInteger(v) && number(min, max)(v);
const either = (...of: readonly string[]): Check => (v) => of.includes(v as string);
const paths: Check = (v) => Array.isArray(v) && v.every((p) => typeof p === "string" && p !== "" && !isAbsolute(p) && !p.split("/").includes(".."));
/** What a text says as JSON; undefined when it is none. */
const parsed = (text: string | null): unknown => {
  try {
    return JSON.parse(text as string);
  } catch {
    return undefined;
  }
};
const table = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** What a key is when nobody sets it, and what it may be. */
const setting = <T>(usual: T, allowed: Check): readonly [T, Check] => [usual, allowed];
const SETTINGS = {
  enabled: setting<boolean>(false, flag),
  mode: setting<"limit" | "show">("limit", either("limit", "show")),
  sentence: setting<boolean>(true, flag),
  share_small: setting(0.75, number(0.3, 1)),
  share_large: setting(0.5, number(0.3, 1)),
  small_up_to: setting(1500, whole(300, 100_000)),
  min_units: setting(300, whole(0, 100_000)),
  /** Up to here no plan is asked for: the texts would cost more than a budget could save (BUILD_5.md). */
  plan_above: setting(1500, whole(0, 100_000)),
  /** Where a write is refused: above the budget and its slack, or only above the agent's own estimate. The budget that is told is the same. */
  refuse_at: setting<"budget" | "estimate">("estimate", either("budget", "estimate")),
  slack_ratio: setting(0.3, number(0, 2)),
  slack_units: setting(150, whole(0, 100_000)),
  end_units: setting(1500, whole(0, 1_000_000)),
  end_ratio: setting(0.2, number(0, 10)),
  ceilings: setting<Record<Kind, number>>({ fix: 1500, feature: 6000, refactor: 6000, new: 12_000 }, (v) => table(v) && Object.entries(v).every(([k, n]) => either(...KINDS)(k) && whole(300, 10_000_000)(n))),
  factor: setting(1, number(0.5, 1.5)),
  /** A write this much above the line goes ahead with a remark. */
  margin: setting(0.25, number(0, 1)),
  /** Up to this much above the line a write goes ahead and the agent is asked to cut what stands; above it the write is refused. */
  cut_up_to: setting(0.5, number(0, 2)),
  default_estimate: setting(700, whole(1, 10_000_000)),
  max_refusals: setting(3, whole(0, 10)),
  after_refusals: setting<"accept" | "ask">("accept", either("accept", "ask")),
  max_send_backs: setting(1, whole(0, 1)),
  replan_factor: setting(1.5, number(1, 3)),
  comment_allowance: setting(0.15, number(0, 1)),
  dependency_charge: setting(500, whole(0, 100_000)),
  protect: setting<boolean>(true, flag),
  protect_golf: setting<boolean>(false, flag),
  counted_paths: setting<string[]>([], paths),
  uncounted_paths: setting<string[]>([], paths),
  generated_paths: setting<string[]>([], paths),
  host_key: setting<string | null>(null, (v) => typeof v === "string" && v.length >= 16),
  command: setting("hfy-limit", (v) => typeof v === "string" && v.trim() !== ""),
};
export type Settings = { -readonly [K in keyof typeof SETTINGS]: (typeof SETTINGS)[K][0] };
export const DEFAULTS = Object.fromEntries(Object.entries(SETTINGS).map(([k, [v]]) => [k, v])) as Settings;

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

/** The person's settings for one root, with the hash of the host's key in place of the key. A mistake in the file is an error, never another limit. */
export function readSettings(root: string): Settings {
  const file = settingsFile();
  let settings = DEFAULTS;
  if (existsSync(file)) {
    const all = parsed(readFileSync(file, "utf8"));
    if (!table(all)) throw new Error(`${file} is not readable JSON`);
    const { repos = {}, ...rest } = all;
    if (!table(repos) || !Object.values(repos).every(table)) throw new Error(`the setting "repos" in ${file} has a value that is not allowed`);
    const general = merge(DEFAULTS, rest, file);
    settings = general;
    for (const [path, own] of Object.entries(repos)) {
      const merged = merge(general, own as Record<string, unknown>, `${file} for ${path}`);
      if ((existsSync(path) ? realpathSync.native(path) : path) === root) settings = merged;
    }
  }
  const switched = process.env.HFY_LIMIT ?? "";
  if (!["", "0", "1"].includes(switched)) throw new Error("HFY_LIMIT must be 0 or 1");
  return { ...settings, enabled: switched === "" ? settings.enabled : switched === "1", host_key: settings.host_key === null ? null : hash(settings.host_key) };
}

export const hash = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex");

export type Task = ReturnType<typeof newTask>;
export function newTask(task: string, settings: Settings, starting: string | null = null) {
  const now = new Date().toISOString();
  return {
    v: 1,
    task,
    agent: null as string | null,
    /** That of Claude Code, as its hooks see it. */
    agent_version: null as string | null,
    created: now,
    updated: now,
    /** Set while the start is being recorded: which command does it. */
    starting,
    baseline: null as Baseline | null,
    /** Units to a line, as the project had them at the start. The settings below are already brought to it. */
    rate: UNITS_PER_LINE as number,
    /** As they were at the start. */
    settings,
    plan: null as { units: number; kind: Kind; source: "agent" | "host" | "default"; at: string } | null,
    first_cap: null as number | null,
    cap: null as number | null,
    budget: null as number | null,
    refuse_above: null as number | null,
    send_back_above: null as number | null,
    replan: null as { from: number; to: number; reason: string } | null,
    exception: null as { reason: string } | null,
    exception_claims: 0,
    raised: 0,
    raises: [] as { units: number; reason: string }[],
    plan_refused: false,
    refusals: 0,
    /** Of those, the refused writes that were small. */
    small_refusals: 0,
    refused_units: 0,
    /** Writes that went ahead with the request to cut. */
    cuts: 0,
    /** A write within the margin was spoken of. */
    remarked: false,
    /** Units of writes that went ahead after the last refusal. */
    units_after_cap: 0,
    send_backs_used: 0,
    /** What a hook adds up between two counts, so that it need not count at every write. */
    most: 0,
    counted: null as number | null,
    counted_at: null as string | null,
    forgiven: [] as string[],
    notes: [] as string[],
    checked: false,
    closed: false,
    closed_at: null as string | null,
    /** The ledger line of a closed task until it is written. */
    pending: null as LedgerBody | null,
    last: null as object | null,
  };
}

export const folderOf = (root: string): string => join(stateHome(), hash(root).slice(0, 16));
export const stateHome = (): string => home("XDG_STATE_HOME", ".local/state");

const WAIT_MS = 5000;
/** The longest wait in a queue that moves. */
const QUEUE_MS = 60_000;
const STALE_MS = 30_000;
const MONTH_MS = 30 * 86_400_000;
const sleep = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const codeOf = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? "";
/** On Windows a file that another process has open, or is just deleting, gives one of these for a moment. */
const passing = (e: unknown): boolean => process.platform === "win32" && ["EPERM", "EACCES", "EBUSY"].includes(codeOf(e));

/** Does it again for about a second while it is refused for a moment, and then ends with the error as it is. */
export function patient<T>(work: () => T): T {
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

/** Only one process can make a file that must be new. */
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
/** When this lock was made; 0: there is none now. */
const born = (file: string): number => {
  try {
    return lstatSync(file).mtimeMs;
  } catch {
    return 0;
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
function unseal(text: string | null): Record<string, unknown> | null {
  const all = parsed(text);
  if (!table(all)) return null;
  const { seal: mark, ...body } = all;
  return mark === seal(body) ? body : null;
}

/** The records of one root, while the lock is held. */
export interface Box { readonly dir: string; save(file: string, body: object): void; /** Fails when the lock is lost. */ mine(): void }

/** Runs `work` while no other command reads or writes the records of this root. */
export function locked<T>(dir: string, work: (box: Box) => T): T {
  mkdirSync(join(dir, "tasks"), { recursive: true, mode: 0o700 });
  return alone(dir, work);
}
/** One command at a time in a folder. */
export function alone<T>(dir: string, work: (box: Box) => T): T {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = join(dir, "lock");
  const token = randomUUID();
  const first = Date.now();
  // the hooks have an end of their own; a command that somebody typed waits longer as long as the others get on: each of them makes the lock anew
  const most = first + Math.min(QUEUE_MS, Math.max(1000, DEADLINE.at - first));
  let until = Math.min(first + WAIT_MS, most);
  for (let held = born(lock); !claim(lock, token); sleep(50)) {
    breakLock(lock, token);
    const now = born(lock);
    if (now !== 0 && now !== held) [held, until] = [now, Math.min(Date.now() + WAIT_MS, most)];
    if (Date.now() > until) throw new Error("another hfy-limit command is at work or was stopped; try again in half a minute");
  }
  // A command that was held up for longer than a lock lasts must not write over the work of the next one.
  const mine = (): void => {
    if (textOf(lock) !== token) throw new Error("this command was held up and lost its turn; run it again");
  };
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
    mine();
    patient(() => renameSync(temporary, target));
  };
  try {
    return work({ dir, save, mine });
  } finally {
    if (textOf(lock) === token) patient(() => rmSync(lock, { force: true }));
  }
}

/** No name that means a folder, a device or another name to some system. */
function validId(id: string): string {
  if (!/^[A-Za-z0-9_-](?:[A-Za-z0-9._-]{0,78}[A-Za-z0-9_-])?$/.test(id) || /^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(id)) throw new Error(`not a task id: ${JSON.stringify(id)}`);
  return id;
}
const taskFile = (id: string): string => `tasks/${validId(id)}.json`;
const copiesOf = (dir: string, id: string): string => join(dir, "base", validId(id));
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
    if (existsSync(copiesOf(box.dir, id))) throw setAside(box, id);
    return null;
  }
  const t = unseal(text) as unknown as Task | null;
  if (t === null) throw setAside(box, id);
  if (t.task !== id) throw new Error(`${id} and ${t.task} are the same name on this machine`);
  // A task that an earlier version began has none of these. Its settings knew no step above the line, and keep none.
  const older: Partial<Task> = { rate: UNITS_PER_LINE, cuts: 0, small_refusals: 0, remarked: false };
  const before: Partial<Settings> = { margin: 0, cut_up_to: 0 };
  return { ...older, ...t, settings: { ...before, ...t.settings } as Settings };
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

/** Would closing what is open change the records in this folder? Only reads, and takes no lock. */
export function unsettled(dir: string): boolean {
  const list = (of: string): string[] => (existsSync(join(dir, of)) ? readdirSync(join(dir, of)) : []);
  const open = (file: string): boolean => {
    try {
      const t = unseal(readFileSync(join(dir, "tasks", file), "utf8"));
      return t === null || t.closed !== true;
    } catch {
      return true;
    }
  };
  const names = list("tasks");
  return names.some((f) => f.endsWith(".json") && open(f)) || list("base").some((id) => !names.includes(`${id}.json`) && !names.includes(`${id}.json.bad`));
}

export function storeOf(dir: string, id: string): Store {
  const folder = copiesOf(dir, id);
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
      if (bytes === undefined || hash(bytes) !== name) throw failed("baseline-damaged", "the copies of the files at the start are damaged");
      return bytes;
    },
  };
}
export const dropCopies = (box: Box, id: string): void => patient(() => rmSync(copiesOf(box.dir, id), { recursive: true, force: true }));

/** What a ledger line holds at the least. */
export interface LedgerBody { v: number; task: string; verdict: string | null; closed_at: string; notes: readonly string[]; [more: string]: unknown }
type Line = Partial<LedgerBody> & { seal: string };
/** The lines of the ledger that can be read. The rest of one cut short by a crash is passed over; its task writes it again. */
export const ledger = (box: Box): Line[] => (textOf(join(box.dir, "ledger.jsonl")) ?? "").split("\n").map(parsed).filter(table) as unknown as Line[];
/** Is the ledger as this feature wrote it? Each seal covers the one before, and the last is written down apart. What came before a line that already reports a change is not looked at again. */
export function ledgerHolds(box: Box, lines = ledger(box)): boolean {
  const from = lines.findLastIndex((l) => Array.isArray(l.notes) && l.notes.includes("ledger-changed"));
  let before = lines[from]?.seal ?? "";
  for (const { seal: mark, ...body } of lines.slice(from + 1)) {
    if (mark !== seal(body, before)) return false;
    before = mark;
  }
  const text = textOf(join(box.dir, "ledger.last"));
  const last = text === null ? "" : unseal(text)?.last;
  // Killed between the two writes, the last line is one ahead.
  return last === before || last === (lines.at(-2)?.seal ?? "");
}
/** Adds one line, once: the same task closed at the same moment is not written again. */
export function toLedger(box: Box, body: LedgerBody): void {
  const file = join(box.dir, "ledger.jsonl");
  box.mine();
  const lines = ledger(box);
  let last = lines.at(-1)?.seal ?? "";
  if (!lines.some((l) => l.task === body.task && l.closed_at === body.closed_at)) {
    const whole = ledgerHolds(box, lines) || body.notes.includes("ledger-changed") ? body : { ...body, notes: [...body.notes, "ledger-changed"] };
    last = seal(whole, last);
    const text = textOf(file) ?? "";
    const fd = openSync(file, "a", 0o600);
    try {
      appendFileSync(fd, `${text === "" || text.endsWith("\n") ? "" : "\n"}${JSON.stringify({ ...whole, seal: last })}\n`);
      fsyncSync(fd); // the record will say that the line is there
    } finally {
      closeSync(fd);
    }
  }
  box.save("ledger.last", { last });
}

/** Removes what nobody needs any more: halves of files from killed commands, and tasks closed or put aside 30 days ago. */
export function tidy(box: Box, tasks: readonly Task[]): void {
  for (const f of ["", "tasks"].flatMap((d) => readdirSync(join(box.dir, d)).map((n) => join(box.dir, d, n)))) {
    const age = Date.now() - lstatSync(f).mtimeMs;
    const aside = f.endsWith(".json.bad") && age > MONTH_MS;
    if (aside) dropCopies(box, basename(f, ".json.bad"));
    if (aside || (f.endsWith(".tmp") && age > STALE_MS)) rmSync(f, { force: true });
  }
  for (const t of tasks) if (t.closed && t.pending === null && Date.now() - Date.parse(t.closed_at as string) > MONTH_MS) rmSync(join(box.dir, taskFile(t.task)), { force: true });
}

export function logError(dir: string, message: string): void {
  appendFileSync(join(dir, "errors.log"), `${new Date().toISOString()} ${message.split("\n")[0]}\n`, { mode: 0o600 });
}
