// The life of a task (SPEC.md 9.1): start, count, close. Each command reads the record under the lock, counts without it, and writes under it again.

import { randomUUID } from "node:crypto";
import { isAbsolute } from "node:path";
import * as budget from "./budget.ts";
import type { Count, Verdict } from "./budget.ts";
import { classOf } from "./classify.ts";
import { measure, weigh } from "./measure.ts";
import { allTasks, dropCopies, folderOf, hash, ledger, ledgerHolds, loadTask, locked, logError, newTask, readSettings, repoPaths, saveTask, saveTrust, stateHome, storeOf, tidy, toLedger, validId } from "./state.ts";
import type { Box, Kind, LedgerBody, Settings, Task } from "./state.ts";
import { excepted, replanned, status as statusText, w1, w1c, w7 } from "./text.ts";
import { Lost, changesSince, placeOf, takeBaseline } from "./tree.ts";
import type { Baseline, Place } from "./tree.ts";

export const COUNTER = "1.0.0";
const START_MS = 30_000;
const SHARED_MS = 2 * 3_600_000;
const FORGOTTEN_MS = 14 * 86_400_000;

export interface At { readonly place: Place; readonly settings: Settings; readonly dir: string }
export function at(repo: string): At {
  const place = placeOf(repo);
  const settings = readSettings(place.root);
  return { place, settings: { ...settings, host_key: settings.host_key === null ? null : hash(settings.host_key) }, dir: folderOf(place.root) };
}
const facts = (s: Settings) => ({ counted: s.counted_paths, uncounted: s.uncounted_paths, generated: s.generated_paths });
const add = (t: Task, ...notes: readonly string[]): void => void (t.notes = [...new Set([...t.notes, ...notes])]);
const since = (when: string): number => Date.now() - Date.parse(when);

/** Is the caller the person at a terminal, or the host with the key whose hash is given? A key set later, or in settings the caller chose, is not the task's. */
function isTrusted(key: string | null): boolean {
  const given = process.env.HFY_LIMIT_HOST_KEY;
  return (process.stdin.isTTY && process.stdout.isTTY) || (key !== null && given !== undefined && hash(given) === key);
}
/** The commands of the person ask for one of the two always, those of the host once a key is set. */
function permit(key: string | null, person: boolean): void {
  if ((person || key !== null) && !isTrusted(key)) throw new Error("This command is for the person or the host.");
}
/** The key of an open task counts before the one in the settings. */
const keyFor = (tasks: readonly Task[], s: Settings): string | null => tasks.find((t) => !t.closed && t.settings.host_key !== null)?.settings.host_key ?? s.host_key;

/** The named task, or the one that is open. */
function find(box: Box, id: string | undefined): Task {
  if (id !== undefined) {
    const t = loadTask(box, validId(id));
    if (t === null) throw new Error("no open task");
    return t;
  }
  const { tasks, bad } = allTasks(box);
  const open = tasks.filter((t) => !t.closed);
  if (open.length > 1) throw new Error("more than one task is open; name one with --task");
  if (open[0] === undefined) throw bad[0] ?? new Error("no open task");
  return open[0];
}

export interface Started { v: 1; task: string; enabled: true; mode: Settings["mode"]; reference: boolean; notes: readonly string[]; message: string }

export function start(a: At, id: string, estimate?: { units: number; kind: Kind }): Started {
  const { dir, place } = a;
  validId(id);
  const token = randomUUID();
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
    if (mine !== null && mine.starting === null) return mine;
    if (mine !== null && since(mine.updated) < START_MS) throw new Error(`task ${id} is being started; try again in half a minute`);
    // A start that was cut short is no task at work.
    const others = tasks.filter((o) => !o.closed && o.task !== id && since(o.updated) < (o.starting === null ? SHARED_MS : START_MS));
    for (const o of others) {
      if (o.notes.includes("shared-tree")) continue;
      add(o, "shared-tree");
      saveTask(box, o);
    }
    const repo = repoPaths(place.root, dir);
    const settings = { ...a.settings, ...repo.lists };
    const past = ledger(box);
    const fresh = newTask(id, settings, token);
    fresh.reference = settings.mode === "limit" && budget.isReference(past.length + 1, past.filter((l) => l.reference === true).length, settings.reference_rate);
    if (mine !== null) add(fresh, "start-interrupted");
    if (others.length > 0) add(fresh, "shared-tree");
    if (repo.hash !== null) add(fresh, repo.trusted ? "repo-settings-used" : "repo-settings-untrusted");
    if (!ledgerHolds(box, past)) add(fresh, "ledger-changed");
    saveTask(box, fresh);
    return fresh;
  });
  if (t.starting === null) return { v: 1, task: id, enabled: true, mode: t.settings.mode, reference: t.reference, notes: [...t.notes, "resumed"], message: t.plan !== null && budget.isLimited(t) ? w1c(t, t.counted ?? 0) : w1(t.settings) };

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
      mine.unmeasured = reason;
      add(mine, "unmeasured");
      logError(dir, `task ${id}: ${reason}`);
    } else add(mine, ...baseline.notes.filter((n) => !n.startsWith("link-outside:"))); // only a new link is worth a word
    if (estimate !== undefined) budget.plan(mine, estimate.units, estimate.kind, "host");
    saveTask(box, mine);
    return { v: 1, task: id, enabled: true, mode: mine.settings.mode, reference: mine.reference, notes: mine.notes, message: baseline === null ? w7(reason, dir) : w1(mine.settings) };
  });
}

function unknown(...notes: readonly string[]): Count {
  return { measure: { ...measure({ changes: [], notes: [] }), counted: null, code_nc: null, comments: null }, evidence: null, notes, at: new Date().toISOString() };
}

function count({ place, dir }: At, t: Task): Count {
  if (t.baseline === null) return unknown();
  const when = new Date().toISOString();
  try {
    const { changes, notes } = changesSince(place, t.baseline, storeOf(dir, t.task), stateHome());
    const s = t.settings;
    const left = changes.filter((c) => !t.forgiven.some((p) => c.path === p || c.path.startsWith(`${p}/`)));
    const line = t.refuse_above ?? budget.rule(budget.capOf(s.default_estimate, "feature", s), s).refuse_above;
    const { measure: m, evidence } = weigh({ changes: left, notes }, { facts: facts(s), allowance: s.comment_allowance, charge: s.dependency_charge, ...(budget.isLimited(t) ? { max: line } : {}) });
    const findings = m.findings.map((f) => ({ ...f, blocking: f.id.startsWith("golf:") ? s.protect_golf : s.protect && f.blocking }));
    return { measure: { ...m, findings }, evidence, notes: m.notes, at: when };
  } catch (e) {
    if (!(e instanceof Lost)) throw e;
    return unknown(e.note, "unmeasured");
  }
}

/** Counts the files, then lets `act` decide and change the record. A closed task is not counted again: `act` gets null. */
function counted<T>(a: At, id: string | undefined, act: (box: Box, t: Task, c: Count | null) => T): T {
  for (let i = 0; ; i++) {
    const t = locked(a.dir, (box) => find(box, id));
    if (t.starting !== null) throw new Error(`the start of task ${t.task} was not finished; run it again`);
    const c = t.closed ? null : count(a, t);
    const done = locked(a.dir, (box): { value: T } | null => {
      const now = loadTask(box, t.task);
      if (now === null) throw new Error("no open task");
      // Something the count rests on was changed meanwhile: count again.
      if (now.closed !== t.closed || JSON.stringify(now.forgiven) !== JSON.stringify(t.forgiven)) return null;
      return { value: act(box, now, c) };
    });
    if (done !== null) return done.value;
    if (i === 5) throw new Error("the task keeps changing; try again");
  }
}

/** Runs a command that changes the record and needs no count. */
function change<T>(a: At, id: string | undefined, person: boolean, act: (t: Task) => T): T {
  return locked(a.dir, (box) => {
    const t = find(box, id);
    if (person) permit(t.settings.host_key, true);
    if (t.closed) throw new Error(`task ${t.task} is closed`);
    if (t.starting !== null) throw new Error(`the start of task ${t.task} was not finished; run it again`);
    const out = act(t);
    saveTask(box, t);
    return out;
  });
}
const planOf = (t: Task): NonNullable<Task["plan"]> => {
  if (t.plan === null) throw new Error(`there is no size plan yet; run ${t.settings.command} plan --units N --kind K first`);
  return t.plan;
};
const MIN_REASON = 20;
const why = (reason: string): string => {
  if (reason.trim().length < MIN_REASON) throw new Error(`--reason needs at least ${MIN_REASON} characters`);
  return reason.trim().slice(0, 1000);
};

export const plan = (a: At, id: string | undefined, units: number, kind: Kind): { message: string } =>
  change(a, id, false, (t) => {
    budget.plan(t, units, kind, "agent");
    return budget.planned(t) as { message: string };
  });

/** A replan or an exception: a claim that is checked against the files as they are now. */
function claim(a: At, id: string | undefined, act: (t: Task, w: budget.Work) => string): string {
  return counted(a, id, (box, t, c) => {
    if (c === null) throw new Error(`task ${t.task} is closed`);
    planOf(t);
    const { measure: m, evidence } = c;
    if (!budget.isLimited(t)) throw new Error("nothing is limited in this task");
    if (m.counted === null || m.comments === null || evidence === null) throw new Error("the size of this task is not known, so nothing is limited");
    const out = act(t, { counted: m.counted, measure: { ...m, comments: m.comments }, evidence });
    saveTask(box, t);
    return out;
  });
}
export const replan = (a: At, id: string | undefined, units: number, kind: Kind | undefined, reason: string): string =>
  claim(a, id, (t, w) => replanned(t, budget.replan(t, units, kind, why(reason), w)));
export const except = (a: At, id: string | undefined, reason: string): string => claim(a, id, (t, w) => excepted(t, budget.except(t, why(reason), w)));

export const raise = (a: At, id: string | undefined, units: number, reason: string): object =>
  change(a, id, true, (t) => {
    planOf(t);
    if (reason.trim() === "") throw new Error("--reason needs a text");
    budget.raise(t, units, reason.trim().slice(0, 1000));
    return { v: 1, task: t.task, raised: t.raised, first_cap: t.first_cap, cap: t.cap, budget: t.budget, refuse_above: t.refuse_above, send_back_above: t.send_back_above };
  });

export const forgive = (a: At, id: string | undefined, paths: readonly string[]): object =>
  change(a, id, true, (t) => {
    for (const given of paths) {
      const path = (process.platform === "win32" ? given.replaceAll("\\", "/") : given).replace(/^(\.\/+)+/, "").replace(/\/+$/, "");
      if (isAbsolute(given) || path === "" || path.split("/").some((p) => p === "." || p === "..")) throw new Error(`not a path inside the folder: ${JSON.stringify(given)}`);
      if (!t.forgiven.includes(path)) t.forgiven.push(path);
      add(t, `forgiven:${path}`);
    }
    return { v: 1, task: t.task, forgiven: t.forgiven };
  });

export function trust(a: At): string {
  return locked(a.dir, (box) => {
    permit(keyFor(allTasks(box).tasks, a.settings), true);
    const { hash: now } = repoPaths(a.place.root, a.dir);
    if (now === null) throw new Error("there is no readable .hfy-limit.json in this folder");
    saveTrust(box, now);
    return `Trusted: ${now}`;
  });
}

export function status(a: At, id?: string): { text: string; json: object } {
  return counted(a, id, (_box, t, c) => {
    if (c !== null) {
      const v = budget.look(t, c);
      return { text: statusText(v, budget.isLimited(t)), json: v };
    }
    const { verdict: _v, reasons: _r, ...json } = t.last as Verdict;
    return { text: json.summary, json };
  });
}

/** The verdict; `final` never sends back. */
export function check(a: At, id: string | undefined, final: boolean): Verdict {
  return counted(a, id, (box, t, c) => {
    permit(t.settings.host_key, false);
    if (c === null) return t.last as Verdict;
    const v = budget.judge(t, c, final);
    keep(t, c);
    if (v.verdict !== "send_back") t.checked = true;
    saveTask(box, t);
    return v;
  });
}
/** A count that began before the last one must not replace it. */
function keep(t: Task, c: Count): void {
  if (t.counted_at !== null && c.at < t.counted_at) return;
  t.counted = c.measure.counted;
  t.counted_at = c.at;
}

export function close(a: At, id?: string): Verdict {
  return counted(a, id, (box, t, c) => {
    permit(t.settings.host_key, false);
    if (c === null) finish(box, t);
    else shut(box, t, c);
    return t.last as Verdict;
  });
}

/** Closes a task. The record says so first and holds the ledger line until that is written, so a kill at any step loses nothing and writes nothing twice. */
function shut(box: Box, t: Task, c: Count): void {
  if (!ledgerHolds(box)) add(t, "ledger-changed");
  add(t, ...c.notes);
  const v = budget.judge(t, c, true);
  keep(t, c);
  t.closed = true;
  t.closed_at = new Date().toISOString();
  t.last = v;
  const { files: _f, summary: _s, message: _m, ...line } = v;
  t.pending = { ...line, closed_at: t.closed_at, agent: t.agent, agent_version: t.agent_version, counter: COUNTER,
    plan_chained: t.plan?.chained ?? null, plan_refused: t.plan_refused, writes: t.writes, shown: t.shown, duration_s: Math.round(since(t.created) / 1000) } as LedgerBody;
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
