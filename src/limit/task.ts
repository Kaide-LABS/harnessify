// The life of a task (SPEC.md 9.1): start, count, close. Each command reads the record under the lock, counts without it, and writes under it again.

import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import * as budget from "./budget.ts";
import type { Count, Verdict } from "./budget.ts";
import { MAX_TEXT_BYTES, classOf } from "./classify.ts";
import { measure, weigh } from "./measure.ts";
import { isOpen, stranded } from "./stranded.ts";
import { STOPS } from "./findings.ts";
import type { Finding } from "./findings.ts";
import type { Measure } from "./measure.ts";
import { PLAIN, rateOf, scaled } from "./rate.ts";
import { DEFAULTS, allTasks, dropCopies, folderOf, hash, ledger, ledgerHolds, loadTask, locked, logError, newTask, readSettings, saveTask, stateHome, storeOf, tidy, toLedger } from "./state.ts";
import type { Box, Kind, Settings, Task } from "./state.ts";
import { excepted, replanned, status as statusText, w1, w1c, w7 } from "./text.ts";
import { causeOf, changesSince, enclosing, isIgnored, mainOf, placeOf, projectFiles, takeBaseline } from "./tree.ts";
import type { Baseline, Change, Place } from "./tree.ts";

export const COUNTER = "1.1.0";
const START_MS = 30_000;
const SHARED_MS = 2 * 3_600_000;
const FORGOTTEN_MS = 14 * 86_400_000;

/** Where a command works, and on which task if one is named. */
export interface At { readonly place: Place; readonly settings: Settings; readonly dir: string; readonly id: string | undefined }
/** With `closing` a task must be found and closed even where git or the settings are out of order. Null when the feature is off: that needs no git. */
export function at(repo: string, id?: string, closing = false): At | null {
  const left = closing ? stranded(repo, id) : null;
  if (left !== null) return { place: { root: left, git: null }, settings: DEFAULTS, dir: folderOf(left), id };
  const here = realpathSync.native(repo);
  let around = enclosing(here) ?? here;
  // Without git nothing says how far up the folder of the task begins, but its records do. Only a start names a task and may begin one here.
  if ((closing || id === undefined) && !existsSync(join(here, ".git")) && around === here) for (let up = here; dirname(up) !== up; up = dirname(up)) if (existsSync(join(folderOf(up), "tasks"))) { around = up; break; }
  const known = existsSync(join(folderOf(around), "tasks"));
  let settings = { ...DEFAULTS, enabled: process.env.HFY_LIMIT !== "0" };
  try {
    settings = readSettings(around);
  } catch (e) {
    if (!closing || !known) throw e;
  }
  // What was started is closed, also when the feature was switched off since.
  if (!settings.enabled && !(closing && isOpen(around, id))) return null;
  let place: Place = { root: around, git: null };
  try {
    place = placeOf(repo);
  } catch (e) {
    if (!closing || !known) throw e;
  }
  if (place.git === null) place = { root: around, git: null };
  return { place, settings, dir: folderOf(place.root), id };
}
const facts = (s: Settings) => ({ counted: s.counted_paths, uncounted: s.uncounted_paths, generated: s.generated_paths });
const add = (t: Task, ...notes: readonly string[]): void => void (t.notes = [...new Set([...t.notes, ...notes])]);
/** The units of a line of this project, from its files as they are now; null where they cannot be read. */
function rateAt(place: Place, s: Settings): number | null {
  try {
    const files = projectFiles(place);
    return files === null ? null : rateOf(files.paths, files.read, facts(s)).rate;
  } catch {
    return null;
  }
}
/** The rates that earlier tasks of the same session of Claude Code took. None of them may be passed: what was written since must not raise the line. */
const ratesBefore = (tasks: readonly Task[], id: string): number[] =>
  tasks.filter((t) => t.task !== id && t.task.startsWith(id.slice(0, id.lastIndexOf(".") + 1)) && t.baseline !== null && t.settings.mode === "limit" && !t.notes.includes("rate-unmeasured")).map((t) => t.rate);
/** A size as it was asked for: in lines, or in units. */
export type Asked = number | { readonly lines: number };
const unitsOf = (size: Asked, t: Task): number => (typeof size === "number" ? size : size.lines * t.rate);
const since = (when: string): number => Date.now() - Date.parse(when);

/** Set by the hook program, which Claude Code starts and not the agent. */
export const host = { here: false };
/** The commands of the person need a terminal, or the host's key whose hash is given. Those of the host need the same once a key is set, or for a task that a hook started. A key set later, or in settings the caller chose, is not the task's. */
export function permit(key: string | null, person: boolean): void {
  if (host.here || (!person && key === null)) return;
  const given = process.env.HFY_LIMIT_HOST_KEY;
  if (!(process.stdin.isTTY && process.stdout.isTTY) && (key === null || given === undefined || hash(given) !== key)) throw new Error("This command is for the person or the host.");
}
/** The key of an open task counts before the one in the settings. */
const keyFor = (tasks: readonly Task[], s: Settings): string | null => tasks.find((t) => !t.closed && t.settings.host_key !== null)?.settings.host_key ?? s.host_key;

/** The last task of a session of Claude Code: they are named `<session>.<number>`. */
function lastOf(box: Box, session: string): Task | null {
  const numbers = readdirSync(join(box.dir, "tasks")).filter((f) => f.startsWith(`${session}.`)).map((f) => Number.parseInt(f.slice(session.length + 1), 10));
  return numbers.length === 0 ? null : loadTask(box, `${session}.${Math.max(...numbers)}`);
}
export const latest = (a: At, session: string): Task | null => locked(a.dir, (box) => lastOf(box, session));

function find(box: Box, id: string | undefined, closing = false): Task {
  // An agent means the task of its own session, never that of another.
  const session = process.env.CLAUDE_CODE_SESSION_ID;
  const own = id === undefined && session !== undefined ? lastOf(box, session) : null;
  let t: Task | null | undefined;
  if (id !== undefined) t = loadTask(box, id);
  else if (own !== null && !own.closed) t = own;
  else {
    const { tasks, bad } = allTasks(box);
    const open = tasks.filter((o) => !o.closed && (session === undefined || o.agent === null));
    if (open.length > 1) throw new Error("more than one task is open; name one with --task");
    if (open.length === 0 && bad[0] !== undefined) throw bad[0];
    t = open[0];
  }
  if (!t) throw new Error("no open task");
  if (t.starting !== null && !closing) throw new Error(`the start of task ${t.task} was not finished; run it again`);
  return t;
}
function mustBeOpen(t: Task): void {
  if (t.closed) throw new Error(`task ${t.task} is closed`);
}

export function start(a: At, estimate?: { units: Asked; kind: Kind }, agent: string | null = null, agent_version: string | null = null) {
  const { dir, place } = a;
  const id = a.id as string;
  const token = randomUUID();
  const answer = (t: Task, message: string, notes = t.notes) => ({ v: 1, task: id, enabled: true, mode: t.settings.mode, notes, message });
  let earlier: number[] = [];
  const t = locked(dir, (box) => {
    const { tasks } = allTasks(box);
    if (agent === "claude-code") earlier = ratesBefore(tasks, id);
    permit(keyFor(tasks, a.settings), tasks.some((t) => !t.closed && t.agent !== null));
    for (const old of tasks) {
      if (old.pending !== null) finish(box, old);
      else if (!old.closed && old.task !== id && since(old.updated) > FORGOTTEN_MS) {
        add(old, "stale", "unmeasured");
        shut(box, old, unknown());
      }
    }
    tidy(box, tasks);
    const mine = loadTask(box, id);
    if (mine?.closed) throw new Error(`task ${id} is closed; use another id`);
    if (mine?.starting === null) return mine;
    if (mine !== null && since(mine.updated) < START_MS) throw new Error(`task ${id} is being started; try again in half a minute`);
    // A start that was cut short is no task at work.
    const others = tasks.filter((o) => !o.closed && o.task !== id && since(o.updated) < (o.starting === null ? SHARED_MS : START_MS));
    for (const o of others) {
      if (o.notes.includes("shared-tree")) continue;
      add(o, "shared-tree");
      saveTask(box, o);
    }
    const fresh = { ...newTask(id, a.settings, token), agent, agent_version };
    if (mine !== null) add(fresh, "start-interrupted");
    if (others.length > 0) add(fresh, "shared-tree");
    if (!ledgerHolds(box)) add(fresh, "ledger-changed");
    saveTask(box, fresh);
    return fresh;
  });
  if (t.starting === null) return answer(t, t.plan !== null && budget.isLimited(t) ? w1c(t) : w1(t.settings, t.rate), [...t.notes, "resumed"]);

  // The copies are made without the lock: they can take a while, and nobody else touches those of this task.
  let baseline: Baseline | null = null;
  let reason = "";
  try {
    baseline = takeBaseline(place, storeOf(dir, id), stateHome(), (path) => classOf(path, { ...facts(t.settings), existed: true }) === "code");
  } catch (e) {
    reason = (e as Error).message.split("\n")[0] as string;
  }
  const measuring = t.settings.mode === "limit" && baseline !== null;
  const measured = measuring ? rateAt(place, t.settings) : null;
  const unmeasuredRate = measuring && measured === null && earlier.length === 0;
  const rate = !measuring ? PLAIN.rate : unmeasuredRate ? PLAIN.rate : Math.min(measured ?? Infinity, ...earlier);
  return locked(dir, (box) => {
    const mine = loadTask(box, id);
    if (mine?.starting !== token) throw new Error(`another command started task ${id} in the meantime`);
    mine.starting = null;
    mine.baseline = baseline;
    mine.rate = rate;
    if (unmeasuredRate) add(mine, "rate-unmeasured");
    mine.settings = scaled(mine.settings, rate);
    if (baseline === null) {
      dropCopies(box, id);
      add(mine, `count-failed:${reason}`, "unmeasured");
      logError(dir, `task ${id}: ${reason}`);
    } else add(mine, ...baseline.notes.filter((n) => !n.startsWith("link-outside:"))); // only a new link is worth a word
    if (estimate !== undefined) budget.plan(mine, unitsOf(estimate.units, mine), estimate.kind, "host");
    saveTask(box, mine);
    return answer(mine, baseline === null ? w7(reason, dir) : w1(mine.settings, rate));
  });
}

/** Notes once in the ledger of the main folder that a session worked in a worktree of it, where nothing is limited. True the first time. */
export const unlimited = (main: string, session: string, agent_version: string | null): boolean =>
  locked(folderOf(main), (box) => {
    if (ledger(box).some((l) => l.task === session)) return false;
    toLedger(box, { v: 1, task: session, verdict: null, notes: ["worktree"], closed_at: new Date().toISOString(), agent: "claude-code", agent_version });
    return true;
  });

/** What an agent must be told again when its conversation was cut down. */
export const again = (s: Settings, t: Task | null): string => (s.mode === "show" || (t !== null && !budget.isLimited(t)) ? "" : [...(t?.plan ? [w1c(t)] : []), w1(t?.settings ?? s, t?.rate)].join("\n"));

/** A file as a write would leave it. */
interface Pending { readonly path: string; readonly old: string | null; readonly now: string }
const sideOf = (text: string | null) => (text === null ? null : { text, bytes: text.length });
/** The path of a file below the root; null when it lies outside or in a repository of its own, false when that is a worktree of this one. */
function inside({ root, git }: Place, file: string): string | null | false {
  let folder = dirname(file);
  while (!existsSync(folder)) folder = dirname(folder);
  const real = realpathSync.native(folder);
  const path = relative(root, join(real, relative(folder, file)));
  const own = git === null ? root : enclosing(real);
  if (own !== root && own !== null && mainOf(own) === root) return false;
  return isAbsolute(path) || path.split(sep)[0] === ".." || own !== root ? null : path.split(sep).join("/");
}

/**
 * May Claude Code write this file? `next` gives its text after the write, or null when that is not known. While all writes of the task taken together
 * stay below the line, their sum is enough and git is not asked; code from shell commands is not in that sum and is found at the next count, at the latest at the end.
 */
export function write(a: At, file: string, next: (now: string) => string | null): { decision: "allow" | "refuse" | "ask"; text: string } {
  const allow = { decision: "allow", text: "" } as const;
  const path = inside(a.place, file);
  const there = lstatSync(file, { throwIfNoEntry: false });
  if (path === false)
    locked(a.dir, (box) => {
      const t = find(box, a.id);
      if (t.notes.includes("worktree")) return;
      add(t, "worktree");
      saveTask(box, t);
    });
  if (path === null || path === false || (there !== undefined && (!there.isFile() || there.size > MAX_TEXT_BYTES))) return allow;
  const old = there === undefined ? null : readFileSync(file, "utf8");
  const now = next(old ?? "");
  if (now === null) return allow;
  const pending = { path, old, now };
  const settled = locked(a.dir, (box) => {
    const t = find(box, a.id);
    if (t.closed || !budget.isLimited(t)) return true;
    const adds = weighing(t, true)([{ path, old: sideOf(old), now: sideOf(now) }], []).measure.counted;
    if (adds === 0) return true;
    if (t.most + adds > (t.refuse_above ?? t.settings.plan_above)) return false;
    t.most += adds;
    saveTask(box, t);
    return true;
  });
  if (settled) return allow;
  return counted(a, (box, t, c) => {
    if (c === null || c.measure.counted === null) return allow;
    t.counted = c.measure.counted - c.fetched;
    const answer = budget.admit(t, c.adds);
    t.most = t.counted + (answer.decision === "refuse" ? 0 : Math.max(0, c.adds));
    saveTask(box, t);
    return answer;
  }, false, pending);
}

const unknown = (...notes: readonly string[]): Count & { adds: number } => ({ adds: 0, measure: { ...measure({ changes: [], notes: [] }), counted: null, code_nc: null, comments: null }, evidence: null, notes, at: new Date().toISOString(), fetched: 0 });

/** Weighs changes by the settings of a task, without the paths that are forgiven. */
function weighing(t: Task, brief = false) {
  const s = t.settings;
  return (all: readonly Change[], notes: string[]) =>
    weigh({ changes: all.filter((c) => !t.forgiven.some((p) => c.path === p || c.path.startsWith(`${p}/`))), notes }, { facts: facts(s), allowance: s.comment_allowance, charge: s.dependency_charge, brief, max: budget.isLimited(t) ? budget.lineOf(t) : Infinity });
}
/** `adds` is what a pending write would add to what the agent is judged by. */
function count({ place, dir }: At, t: Task, closing: boolean, pending?: Pending): Count & { readonly adds: number } {
  if (t.baseline === null) return unknown(...(t.starting === null ? [] : ["count-failed:the start was not finished", "unmeasured"]));
  const when = new Date().toISOString();
  try {
    const { changes, notes, own } = changesSince(place, t.baseline, storeOf(dir, t.task), stateHome());
    const s = t.settings;
    const weighed = weighing(t, pending !== undefined); // a write is judged by its size alone
    const whole = weighed(changes, notes);
    const m = whole.measure;
    // What others wrote cannot be told apart for certain. It is in the size, but the agent is asked only about the rest.
    const judged = own === null ? changes : own.changes;
    const { measure: mine, evidence } = own === null ? whole : weighed(judged, notes);
    let adds = 0;
    if (pending !== undefined) {
      const { path, old, now } = pending;
      const known = judged.find((c) => c.path === path);
      const after = { path, old: known === undefined ? sideOf(old) : known.old, now: sideOf(now) };
      if (known !== undefined || !isIgnored(place, path)) adds = weighed([...judged.filter((c) => c !== known), after], notes).measure.counted - mine.counted;
    }
    const ofTask = (f: Finding): boolean => f.id in STOPS || f.id === "over-line";
    const findings = [...m.findings.filter((f) => !ofTask(f)), ...mine.findings.filter(ofTask)].map((f) => ({ ...f, blocking: f.id.startsWith("golf:") ? s.protect_golf : s.protect && f.blocking }));
    return { measure: { ...m, files: mine.files, findings }, evidence, notes: m.notes, at: when, fetched: Math.max(0, m.counted - mine.counted), adds };
  } catch (e) {
    const why = String(causeOf(e));
    if (why.startsWith("baseline-")) return unknown(why, "unmeasured");
    if (!closing) throw e;
    const reason = (e as Error).message.split("\n")[0] as string;
    logError(dir, `task ${t.task}: ${reason}`);
    return unknown(`count-failed:${reason}`, "unmeasured");
  }
}

/** Counts the files, then lets `act` decide and change the record. A closed task is not counted again: `act` gets null. */
function counted<T>(a: At, act: (box: Box, t: Task, c: ReturnType<typeof count> | null) => T, closing = false, pending?: Pending): T {
  for (let i = 0; i < 6; i++) {
    const t = locked(a.dir, (box) => find(box, a.id, closing));
    const c = t.closed ? null : count(a, t, closing, pending);
    const done = locked(a.dir, (box) => {
      const now = find(box, t.task, closing);
      // Something the count rests on was changed meanwhile: count again.
      return now.closed !== t.closed || now.forgiven.length !== t.forgiven.length ? null : { value: act(box, now, c) };
    });
    if (done !== null) return done.value;
  }
  throw new Error("the task keeps changing; try again");
}

/** Runs a command that changes the record and needs no count. */
function change<T>(a: At, person: boolean, act: (t: Task) => T): T {
  return locked(a.dir, (box) => {
    const t = find(box, a.id);
    if (person) permit(t.settings.host_key, true);
    mustBeOpen(t);
    const out = act(t);
    saveTask(box, t);
    return out;
  });
}
function mustHavePlan(t: Task): void {
  if (t.plan === null) throw new Error(`there is no size plan yet; run ${t.settings.command} plan --units N --kind K first`);
}
function why(reason: string, least = 20): string {
  if (reason.trim().length < least) throw new Error(`--reason needs at least ${least} characters`);
  return reason.trim().slice(0, 1000);
}

export const plan = (a: At, size: Asked, kind: Kind, json: boolean) =>
  change(a, false, (t) => {
    budget.plan(t, unitsOf(size, t), kind, "agent");
    const answer = budget.planned(t);
    return json ? answer : answer.message;
  });

/** A replan or an exception: a claim that is checked against the files as they are now. */
const claim = (a: At, act: (t: Task, w: budget.Work) => string): string =>
  counted(a, (box, t, c) => {
    mustBeOpen(t);
    mustHavePlan(t);
    if (!budget.isLimited(t)) throw new Error("nothing is limited in this task");
    if (c?.evidence == null) throw new Error("the size of this task is not known, so nothing is limited");
    const measured = c.measure as Measure; // where there is evidence there are numbers
    const out = act(t, { counted: measured.counted - c.fetched, measure: measured, evidence: c.evidence });
    saveTask(box, t);
    return out;
  });
export const replan = (a: At, size: Asked, kind: Kind | undefined, reason: string): string => claim(a, (t, w) => replanned(t, budget.replan(t, unitsOf(size, t), kind, why(reason), w)));
export const except = (a: At, reason: string): string => claim(a, (t, w) => excepted(t, budget.except(t, why(reason), w)));

export const raise = (a: At, size: Asked, reason: string) =>
  change(a, true, (t) => {
    mustHavePlan(t);
    budget.raise(t, unitsOf(size, t), why(reason, 1));
    return { v: 1, task: t.task, raised: t.raised, ...budget.linesOf(t) };
  });

export const forgive = (a: At, paths: readonly string[]) =>
  change(a, true, (t) => {
    for (const given of paths) {
      const path = (process.platform === "win32" ? given.replaceAll("\\", "/") : given).replace(/^(\.\/+)+/, "").replace(/\/+$/, "");
      if (isAbsolute(given) || path === "" || path.split("/").some((p) => p === "." || p === "..")) throw new Error(`not a path inside the folder: ${JSON.stringify(given)}`);
      if (!t.forgiven.includes(path)) t.forgiven.push(path);
      add(t, `forgiven:${path}`);
    }
    return { v: 1, task: t.task, forgiven: t.forgiven };
  });

export const status = (a: At): { text: string; json: object } =>
  counted(a, (_box, t, c) => {
    const { verdict: _v, reasons: _r, ...json } = c === null ? (t.last as Verdict) : budget.report(t, c, "pass", [], []);
    return { text: c === null ? json.summary : statusText(json, budget.isLimited(t)), json };
  });

export const check = (a: At, final: boolean): Verdict =>
  counted(a, (box, t, c) => {
    permit(t.settings.host_key, t.agent !== null);
    if (c === null) return t.last as Verdict;
    const v = verdict(t, c, final);
    if (v.verdict !== "send_back") t.checked = true;
    saveTask(box, t);
    return v;
  });
function verdict(t: Task, c: Count, final: boolean): Verdict {
  // A count that began before the last one must not replace it.
  if (t.counted_at === null || c.at >= t.counted_at) Object.assign(t, { counted: c.measure.counted === null ? null : c.measure.counted - c.fetched, counted_at: c.at });
  return budget.judge(t, c, final);
}

export const close = (a: At): Verdict =>
  counted(a, (box, t, c) => {
    permit(t.settings.host_key, t.agent !== null);
    if (c === null) finish(box, t);
    else shut(box, t, c);
    return t.last as Verdict;
  }, true);

/** Closes whatever is open in a folder. */
export const closeAll = (a: At): void => locked(a.dir, (box) => allTasks(box).tasks.filter((t) => !t.closed)).forEach((t) => void close({ ...a, id: t.task }));

/** Closes a task. The record says so first and holds the ledger line until that is written, so a kill at any step loses nothing and writes nothing twice. */
function shut(box: Box, t: Task, c: Count): void {
  if (!ledgerHolds(box)) add(t, "ledger-changed");
  add(t, ...c.notes);
  const v = verdict(t, c, true);
  t.closed = true;
  t.starting = null;
  t.closed_at = new Date().toISOString();
  t.last = v;
  const { files: _f, summary: _s, message: _m, ...line } = v;
  t.pending = {
    ...line, closed_at: t.closed_at, agent: t.agent, agent_version: t.agent_version, counter: COUNTER,
    duration_s: Math.round(since(t.created) / 1000),
  };
  saveTask(box, t);
  finish(box, t);
}
function finish(box: Box, t: Task): void {
  if (t.pending === null) return;
  toLedger(box, t.pending);
  dropCopies(box, t.task);
  t.pending = null;
  saveTask(box, t);
}
