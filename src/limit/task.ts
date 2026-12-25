// The life of a task (SPEC.md 9.1): start, count, close. Each command reads the record under the lock, counts without it, and writes under it again.

import { randomUUID } from "node:crypto";
import { classOf } from "./classify.ts";
import { measure } from "./measure.ts";
import type { Measure } from "./measure.ts";
import { allTasks, dropCopies, folderOf, ledgerHolds, loadTask, locked, logError, readSettings, repoPaths, saveTask, stateHome, storeOf, tidy, toLedger, validId } from "./state.ts";
import type { Box, LedgerBody, Settings, Task } from "./state.ts";
import { status as statusText, w1, w6, w7 } from "./text.ts";
import { Lost, changesSince, placeOf, takeBaseline } from "./tree.ts";
import type { Baseline, Place } from "./tree.ts";

export const COUNTER = "1.0.0";
const START_MS = 30_000;
const SHARED_MS = 2 * 3_600_000;
const FORGOTTEN_MS = 14 * 86_400_000;

export type Size = Pick<Measure, "size" | "charges" | "files" | "findings" | "new_dependencies"> & { readonly counted: number | null; readonly code_nc: number | null; readonly comments: number | null };
export interface Verdict extends Size {
  readonly v: 1;
  readonly task: string;
  readonly enabled: true;
  readonly mode: Settings["mode"];
  readonly reference: boolean;
  readonly verdict: "pass" | "accept" | "send_back";
  readonly notes: readonly string[];
  readonly summary: string;
}

export interface At { readonly place: Place; readonly settings: Settings; readonly dir: string }
export function at(repo: string): At {
  const place = placeOf(repo);
  return { place, settings: readSettings(place.root), dir: folderOf(place.root) };
}
const facts = (s: Settings) => ({ counted: s.counted_paths, uncounted: s.uncounted_paths, generated: s.generated_paths });
const add = (t: Task, ...notes: readonly string[]): void => void (t.notes = [...new Set([...t.notes, ...notes])]);
const since = (when: string): number => Date.now() - Date.parse(when);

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

export function start(a: At, id: string): Started {
  const { dir, place } = a;
  validId(id);
  const token = randomUUID();
  const now = new Date().toISOString();
  const t = locked(dir, (box) => {
    const { tasks } = allTasks(box);
    for (const old of tasks) {
      if (old.pending !== null) finish(box, old);
      else if (!old.closed && old.task !== id && since(old.updated) > FORGOTTEN_MS) {
        add(old, "stale", "unmeasured");
        shut(box, old, unknown(old));
      }
    }
    tidy(box, tasks);
    const mine = loadTask(box, id);
    if (mine?.closed) throw new Error(`task ${id} is closed; use another id`);
    if (mine !== null && mine.starting === null) return mine;
    if (mine !== null && since(mine.updated) < START_MS) throw new Error(`task ${id} is being started; try again in half a minute`);
    const others = tasks.filter((o) => !o.closed && o.task !== id && since(o.updated) < SHARED_MS);
    for (const o of others) {
      add(o, "shared-tree");
      saveTask(box, o);
    }
    const repo = repoPaths(place.root, dir);
    const settings = { ...a.settings, mode: "show" as const, ...repo.lists };
    const fresh: Task = {
      v: 1, task: id, agent: null, agent_version: null, created: now, updated: now, starting: token, baseline: null, unmeasured: null, settings, hosted: false, reference: false,
      counted: null, counted_at: null, forgiven: [], notes: [], checked: false, closed: false, closed_at: null, pending: null, last: null,
    };
    if (mine !== null) add(fresh, "start-interrupted");
    if (others.length > 0) add(fresh, "shared-tree");
    if (repo.hash !== null && !repo.trusted) add(fresh, "repo-settings-untrusted");
    if (!ledgerHolds(box)) add(fresh, "ledger-changed");
    saveTask(box, fresh);
    return fresh;
  });
  if (t.starting === null) return { v: 1, task: id, enabled: true, mode: t.settings.mode, reference: t.reference, notes: [...t.notes, "resumed"], message: w1(t.settings) };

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
    } else add(mine, ...baseline.notes);
    saveTask(box, mine);
    return { v: 1, task: id, enabled: true, mode: mine.settings.mode, reference: mine.reference, notes: mine.notes, message: baseline === null ? w7(reason, dir) : w1(mine.settings) };
  });
}

interface Count { readonly size: Size; readonly notes: readonly string[]; readonly at: string }
function unknown(t: Task): Count {
  return { size: { ...measure({ changes: [], notes: [] }), counted: null, code_nc: null, comments: null }, notes: t.notes, at: new Date().toISOString() };
}

function count({ place, dir }: At, t: Task): Count {
  if (t.baseline === null) return unknown(t);
  const when = new Date().toISOString();
  try {
    const { changes, notes } = changesSince(place, t.baseline, storeOf(dir, t.task), stateHome());
    const s = t.settings;
    const size = measure({ changes: changes.filter((c) => !t.forgiven.some((p) => c.path === p || c.path.startsWith(`${p}/`))), notes }, { facts: facts(s), allowance: s.comment_allowance, charge: s.dependency_charge });
    return { size, notes: size.notes, at: when };
  } catch (e) {
    if (!(e instanceof Lost)) throw e;
    return { ...unknown(t), notes: [e.note, "unmeasured"] };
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

function verdict(t: Task, c: Count): Verdict {
  const { size, charges, files, findings, new_dependencies, code_nc, comments } = c.size;
  const v = {
    v: 1, task: t.task, enabled: true, mode: t.settings.mode, reference: t.reference, verdict: "pass", counted: c.size.counted, code_nc, comments,
    size, charges, files, findings, new_dependencies, notes: [...new Set([...t.notes, ...c.notes])],
  } as const;
  return { ...v, summary: w6({ ...v, summary: "" }) };
}

export function status(a: At, id?: string): { text: string; json: object } {
  return counted(a, id, (_box, t, c) => {
    const v = c === null ? (t.last as Verdict) : verdict(t, c);
    const { verdict: _v, ...json } = v;
    return { text: c === null ? v.summary : statusText(v), json };
  });
}

export function close(a: At, id?: string): Verdict {
  return counted(a, id, (box, t, c) => {
    if (c === null) finish(box, t);
    else shut(box, t, c);
    return t.last as Verdict;
  });
}

/** Closes a task. The record says so first and holds the ledger line until that is written, so a kill at any step loses nothing and writes nothing twice. */
function shut(box: Box, t: Task, c: Count): void {
  if (!ledgerHolds(box)) add(t, "ledger-changed");
  add(t, ...c.notes);
  const v = verdict(t, c);
  t.counted = v.counted;
  t.counted_at = c.at;
  t.closed = true;
  t.closed_at = new Date().toISOString();
  t.last = v;
  const { files: _f, summary: _s, ...line } = v;
  t.pending = { ...line, closed_at: t.closed_at, agent: t.agent, agent_version: t.agent_version, counter: COUNTER, duration_s: Math.round(since(t.created) / 1000) } as LedgerBody;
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
