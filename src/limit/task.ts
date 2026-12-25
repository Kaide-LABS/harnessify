// The life of a task (SPEC.md 9.1): start, count, close. Each command reads the record under the lock, counts without it, and writes under it again.

import { randomUUID } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import * as budget from "./budget.ts";
import type { Count, Verdict } from "./budget.ts";
import { classOf } from "./classify.ts";
import { measure, weigh } from "./measure.ts";
import { isOpen, stranded } from "./stranded.ts";
import { STOPS } from "./findings.ts";
import type { Finding } from "./findings.ts";
import type { Measure } from "./measure.ts";
import { DEFAULTS, allTasks, dropCopies, folderOf, hash, ledgerHolds, loadTask, locked, logError, newTask, readSettings, saveTask, stateHome, storeOf, tidy, toLedger } from "./state.ts";
import type { Box, Kind, Settings, Task } from "./state.ts";
import { excepted, replanned, status as statusText, w1, w1c, w7 } from "./text.ts";
import { causeOf, changesSince, enclosing, placeOf, takeBaseline } from "./tree.ts";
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
  // Where git is gone nothing says how far up the folder of the task begins, but its records do.
  if (closing && around === here) for (let up = here; dirname(up) !== up; up = dirname(up)) if (existsSync(join(folderOf(up), "tasks"))) { around = up; break; }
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
  if (closing && place.git === null) place = { root: around, git: null };
  return { place, settings, dir: folderOf(place.root), id };
}
const facts = (s: Settings) => ({ counted: s.counted_paths, uncounted: s.uncounted_paths, generated: s.generated_paths });
const add = (t: Task, ...notes: readonly string[]): void => void (t.notes = [...new Set([...t.notes, ...notes])]);
const since = (when: string): number => Date.now() - Date.parse(when);

/** The commands of the person need a terminal, or the host's key whose hash is given. Those of the host need the same once a key is set. A key set later, or in settings the caller chose, is not the task's. */
function permit(key: string | null, person: boolean): void {
  if (!person && key === null) return;
  const given = process.env.HFY_LIMIT_HOST_KEY;
  if (!(process.stdin.isTTY && process.stdout.isTTY) && (key === null || given === undefined || hash(given) !== key)) throw new Error("This command is for the person or the host.");
}
/** The key of an open task counts before the one in the settings. */
const keyFor = (tasks: readonly Task[], s: Settings): string | null => tasks.find((t) => !t.closed && t.settings.host_key !== null)?.settings.host_key ?? s.host_key;

function find(box: Box, id: string | undefined, closing = false): Task {
  let t: Task | null | undefined;
  if (id !== undefined) t = loadTask(box, id);
  else {
    const { tasks, bad } = allTasks(box);
    const open = tasks.filter((o) => !o.closed);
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

export function start(a: At, estimate?: { units: number; kind: Kind }) {
  const { dir, place } = a;
  const id = a.id as string;
  const token = randomUUID();
  const answer = (t: Task, message: string, notes = t.notes) => ({ v: 1, task: id, enabled: true, mode: t.settings.mode, notes, message });
  const t = locked(dir, (box) => {
    const { tasks } = allTasks(box);
    permit(keyFor(tasks, a.settings), false);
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
    const fresh = newTask(id, a.settings, token);
    if (mine !== null) add(fresh, "start-interrupted");
    if (others.length > 0) add(fresh, "shared-tree");
    if (!ledgerHolds(box)) add(fresh, "ledger-changed");
    saveTask(box, fresh);
    return fresh;
  });
  if (t.starting === null) return answer(t, t.plan !== null && budget.isLimited(t) ? w1c(t, t.counted ?? 0) : w1(t.settings), [...t.notes, "resumed"]);

  // The copies are made without the lock: they can take a while, and nobody else touches those of this task.
  let baseline: Baseline | null = null;
  let reason = "";
  try {
    baseline = takeBaseline(place, storeOf(dir, id), stateHome(), (path) => classOf(path, { ...facts(t.settings), existed: true }) === "code");
  } catch (e) {
    reason = (e as Error).message.split("\n")[0] as string;
  }
  return locked(dir, (box) => {
    const mine = loadTask(box, id);
    if (mine?.starting !== token) throw new Error(`another command started task ${id} in the meantime`);
    mine.starting = null;
    mine.baseline = baseline;
    if (baseline === null) {
      dropCopies(box, id);
      add(mine, `count-failed:${reason}`, "unmeasured");
      logError(dir, `task ${id}: ${reason}`);
    } else add(mine, ...baseline.notes.filter((n) => !n.startsWith("link-outside:"))); // only a new link is worth a word
    if (estimate !== undefined) budget.plan(mine, estimate.units, estimate.kind, "host");
    saveTask(box, mine);
    return answer(mine, baseline === null ? w7(reason, dir) : w1(mine.settings));
  });
}

const unknown = (...notes: readonly string[]): Count => ({ measure: { ...measure({ changes: [], notes: [] }), counted: null, code_nc: null, comments: null }, evidence: null, notes, at: new Date().toISOString(), fetched: 0 });

function count({ place, dir }: At, t: Task, closing: boolean): Count {
  if (t.baseline === null) return unknown(...(t.starting === null ? [] : ["count-failed:the start was not finished", "unmeasured"]));
  const when = new Date().toISOString();
  try {
    const { changes, notes, own } = changesSince(place, t.baseline, storeOf(dir, t.task), stateHome());
    const s = t.settings;
    const line = t.refuse_above ?? budget.rule(budget.capOf(s.default_estimate, "feature", s), s).refuse_above;
    const weighed = (all: readonly Change[]) =>
      weigh({ changes: all.filter((c) => !t.forgiven.some((p) => c.path === p || c.path.startsWith(`${p}/`))), notes }, { facts: facts(s), allowance: s.comment_allowance, charge: s.dependency_charge, max: budget.isLimited(t) ? line : Infinity });
    const { measure: m } = weighed(changes);
    // What others wrote cannot be told apart for certain. It is in the size, but the agent is asked only about the rest.
    const { measure: mine, evidence } = weighed(own === null ? changes : own.changes);
    const ofTask = (f: Finding): boolean => f.id in STOPS || f.id === "over-line";
    const findings = [...m.findings.filter((f) => !ofTask(f)), ...mine.findings.filter(ofTask)].map((f) => ({ ...f, blocking: f.id.startsWith("golf:") ? s.protect_golf : s.protect && f.blocking }));
    return { measure: { ...m, files: mine.files, findings }, evidence, notes: m.notes, at: when, fetched: Math.max(0, m.counted - mine.counted) };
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
function counted<T>(a: At, act: (box: Box, t: Task, c: Count | null) => T, closing = false): T {
  for (let i = 0; i < 6; i++) {
    const t = locked(a.dir, (box) => find(box, a.id, closing));
    const c = t.closed ? null : count(a, t, closing);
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

export const plan = (a: At, units: number, kind: Kind, json: boolean) =>
  change(a, false, (t) => {
    budget.plan(t, units, kind, "agent");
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
export const replan = (a: At, units: number, kind: Kind | undefined, reason: string): string => claim(a, (t, w) => replanned(t, budget.replan(t, units, kind, why(reason), w)));
export const except = (a: At, reason: string): string => claim(a, (t, w) => excepted(t, budget.except(t, why(reason), w)));

export const raise = (a: At, units: number, reason: string) =>
  change(a, true, (t) => {
    mustHavePlan(t);
    budget.raise(t, units, why(reason, 1));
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
    permit(t.settings.host_key, false);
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
    permit(t.settings.host_key, false);
    if (c === null) finish(box, t);
    else shut(box, t, c);
    return t.last as Verdict;
  }, true);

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
    plan_chained: t.plan?.chained ?? null, plan_refused: t.plan_refused, writes: t.writes, shown: t.shown, duration_s: Math.round(since(t.created) / 1000),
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
