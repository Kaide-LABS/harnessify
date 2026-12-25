// Edits of the assistant that were undone or mostly rewritten within half an hour. For that long the edited lines are remembered as fingerprints; the lines themselves are never kept.
// An edit counts as lost when more than half of its lines are gone and the assistant did not take them out itself. What can not be told apart is marked `unsure`.

import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fresh, inside, sessionFiles, tell } from "../claude.ts";
import { git } from "../gitrun.ts";
import { facts, start } from "../transcript.ts";
import type { Fact } from "../transcript.ts";
import type { Desk, Draft, Emits, HookEvent, Source } from "../types.ts";
import { ofProject } from "./history.ts";

const HALF_HOUR = 30 * 60_000;
const LARGEST = 2_000_000;
interface Waiting { readonly key: string; readonly path: string; readonly at: number; readonly turn: string; readonly session: string; readonly whole: number; lines: string[]; branch: string | null; unsure: boolean }

/** A line that says something: not a bracket, not a blank. */
const means = (line: string): boolean => (line.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 3;
const print = (key: string, line: string): string => createHash("sha256").update(key).update(line.trim()).digest("hex").slice(0, 12);
const prints = (key: string, lines: readonly string[]): string[] => lines.filter(means).slice(0, 2000).map((l) => print(key, l));
function count(all: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of all) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}
/** Those of `lines` that are in `text`, or (`out`) those that are not. */
function split(lines: readonly string[], text: readonly string[]): { there: string[]; gone: string[] } {
  const have = count(text);
  const out = { there: [] as string[], gone: [] as string[] };
  for (const l of lines) {
    const n = have.get(l) ?? 0;
    have.set(l, n - 1);
    (n > 0 ? out.there : out.gone).push(l);
  }
  return out;
}

class Watch {
  readonly key: string;
  waiting: Waiting[];
  readonly found: Draft[] = [];
  constructor(key: string, waiting: Waiting[]) {
    this.key = key;
    this.waiting = waiting;
  }
  /** Is the edit still there in this text? Gives the draft if not. */
  lost(w: Waiting, text: string | null, at: number, more: { unsure?: boolean; committed?: string | null; origin: string }): boolean {
    const there = text === null ? 0 : split(w.lines, text.split(/\r?\n/).filter(means).map((l) => print(this.key, l))).there.length;
    if (there * 2 >= w.lines.length) return false;
    const back = more.committed === undefined ? null : text !== null && more.committed === text;
    const minutes = Math.max(0, Math.round((at - w.at) / 60_000));
    this.found.push({
      kind: there === 0 || back === true ? "outcome.edit_reverted" : "outcome.edit_rewritten", at: new Date(Math.max(at, w.at)).toISOString(), author: "host", origin: more.origin, key: `${w.key}:lost`, session: w.session, ref: `turn:${w.turn}`, confidence: 0.8,
      body: { lines: w.lines.length, surviving: there, minutes, back_to_commit: back, unsure: w.unsure || more.unsure === true || at - w.at > HALF_HOUR },
    });
    return true;
  }
  take(f: Fact, project: string): void {
    const at = Date.parse(f.at);
    if (f.type === "changed") {
      if (f.paths === null) this.waiting.forEach((w) => (w.unsure = true));
      else this.waiting = this.waiting.filter((w) => !f.paths?.includes(w.path));
    }
    if (f.type !== "edit" || !inside(project, f.path)) return;
    const removed = prints(this.key, f.removed);
    this.waiting = this.waiting.filter((w) => {
      if (w.path !== f.path) return true;
      // what is missing before this edit was not taken out by the assistant
      if (f.before === null) w.unsure = true;
      else if (this.lost(w, f.before, at, { origin: "next edit" })) return false;
      w.lines = split(w.lines, removed).gone;
      return w.lines.length * 2 >= w.whole;
    });
    // a line that was only moved or indented is not an addition
    const added = split(prints(this.key, f.added), removed).gone;
    if (added.length > 0) this.waiting.push({ key: f.key, path: f.path, at, turn: f.turn, session: f.session, whole: added.length, lines: added, branch: null, unsure: false });
  }
}

const branchOf = (desk: Desk): string => git(desk.git as string, desk.project, ["rev-parse", "--symbolic-full-name", "HEAD"])?.toString("utf8").trim() ?? "";
const slashes = (desk: Desk, path: string): string => relative(desk.project, path).split(sep).join("/");
/** null: not there; undefined: can not be read safely. */
function textAt(path: string): string | null | undefined {
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (st === undefined) return null;
  return st.isFile() && st.size <= LARGEST ? readFileSync(path, "utf8") : undefined;
}

function live(desk: Desk, look: boolean, event?: HookEvent): Draft[] {
  if (desk.git === null) return desk.note("git was not found outside the project, so undone edits are not recorded"), [];
  const watch = new Watch(desk.key, desk.load<Waiting[]>("waiting.json", []));
  const busy = { now: false };
  const before = watch.waiting.length;
  for (const f of fresh(desk, event, busy)) watch.take(f, desk.project);
  let branch: string | undefined;
  if (watch.waiting.some((w) => w.branch === null)) branch = branchOf(desk);
  for (const w of watch.waiting) w.branch ??= branch as string;
  // while the assistant is at work, a missing line can be its own doing that we have not read of yet
  if (look && !busy.now) {
    const now = Date.now();
    watch.waiting = watch.waiting.filter((w) => {
      const text = textAt(w.path);
      if (text === undefined) return false;
      const more = { unsure: text === null, origin: "file on disk" };
      if (!new Watch(desk.key, []).lost(w, text, now, more)) return now - w.at <= HALF_HOUR;
      // only now is git needed: another branch is not a correction
      if ((branch ??= branchOf(desk)) !== w.branch) return false;
      const committed = git(desk.git as string, desk.project, ["cat-file", "blob", `HEAD:./${slashes(desk, w.path)}`])?.toString("utf8") ?? null;
      watch.lost(w, text, now, { ...more, committed });
      return false;
    });
  }
  if (before + watch.waiting.length > 0) desk.save("waiting.json", watch.waiting);
  return watch.found;
}

/** The weeks before, as far as commits show them: a commit made here within half an hour of the edit, without the lines. */
function past(desk: Desk): Draft[] {
  const skipped = { damaged: 0, long: 0 };
  const steps: { at: number; fact?: Fact; commit?: { id: string; files: string[] } }[] = [];
  const paths = new Set<string>();
  const until = desk.isOn("hooks") ? desk.since : "9";
  for (const { file } of sessionFiles(desk))
    if (ofProject(desk, file))
      for (const f of facts(file, start(), skipped))
        if ((f.type === "edit" || f.type === "changed") && f.at < until) {
          if (f.type === "edit") paths.add(f.path);
          // long files are not held in memory for weeks of edits
          steps.push({ at: Date.parse(f.at), fact: f.type === "edit" && (f.before?.length ?? 0) > 200_000 ? { ...f, before: null } : f });
        }
  tell(desk, skipped);
  if (steps.length === 0) return [];
  // the journal of HEAD knows what was committed HERE, and when; the history alone also holds the work of others
  const log = git(desk.git as string, desk.project, ["log", "-g", "--date=unix", "--format=%x01%H%x02%gd%x02%gs%x02", "--name-only", "--no-ext-diff", "--no-textconv", "--no-renames", "--relative", "-z", "HEAD"])?.toString("utf8") ?? "";
  const wanted = new Set([...paths].map((p) => slashes(desk, p)));
  const contents = new Map<string, string>();
  for (const part of log.split("\u0001").slice(1)) {
    const [id = "", when = "", what = "", names = ""] = part.split("\u0002");
    const at = Number(/@\{(\d+)/.exec(when)?.[1]) * 1000;
    const files = names.split("\0").map((n) => n.replace(/^\n+/, "")).filter((n) => wanted.has(n) && !/[\n\r]/.test(n));
    if (!(at > 0)) continue;
    if (/^(?:commit|revert)\b/.test(what)) {
      if (files.length > 0) steps.push({ at: at + 999, commit: { id, files } });
    } else steps.push({ at, fact: { type: "changed", paths: null, at: "", session: "", turn: "", key: "" } });
  }
  const asked = [...new Set(steps.flatMap((s) => s.commit?.files.map((f) => `${s.commit?.id}:./${f}`) ?? []))];
  for (let i = 0; i < asked.length; i += 200) {
    const some = asked.slice(i, i + 200);
    const out = git(desk.git as string, desk.project, ["cat-file", "--batch"], `${some.join("\n")}\n`);
    let at = 0;
    for (const name of some) {
      const end = out?.indexOf(10, at) ?? -1;
      if (out === null || end === -1) break;
      const size = Number(/ blob (\d+)$/.exec(out.toString("utf8", at, end))?.[1] ?? NaN);
      at = end + 1;
      if (Number.isNaN(size)) continue;
      if (size <= LARGEST) contents.set(name, out.toString("utf8", at, at + size));
      at += size + 1;
    }
  }
  const watch = new Watch(desk.key, []);
  for (const s of steps.sort((a, b) => a.at - b.at)) {
    watch.waiting = watch.waiting.filter((w) => s.at - w.at <= HALF_HOUR);
    if (s.fact !== undefined) watch.take(s.fact, desk.project);
    for (const f of s.commit?.files ?? []) {
      const text = contents.get(`${s.commit?.id}:./${f}`);
      if (text === undefined) continue; // deleted or too large
      watch.waiting = watch.waiting.filter((w) => {
        if (slashes(desk, w.path) !== f) return true;
        // committed in parts: the lines are still in the file
        const now = textAt(w.path);
        const probe = new Watch(desk.key, []);
        if (typeof now === "string" && !probe.lost(w, now, s.at, { origin: "" })) return true;
        return !watch.lost(w, text, s.at, { origin: "commit" });
      });
    }
  }
  return watch.found;
}

const outcome: Omit<Emits, "kind"> = { version: 1, basis: "observed", authors: ["host"], text: false, sensitivity: "low", days: 90, may_leave: "never", fields: { lines: "number", surviving: "number", minutes: "number", back_to_commit: "boolean", unsure: "boolean" } };
export const source: Source = {
  manifest: {
    name: "git", version: "0.1.0", host: "git",
    collects: "Whether an edit by Claude was undone or more than half rewritten within 30 minutes: how many lines, how many are left, after how many minutes. For those 30 minutes it remembers the edited lines as fingerprints and the name of the file, then it drops them. It reads the edits from the session files, so it needs `hooks` (from now on) or `history` (the past).",
    used_for: "Counting thrown away edits as corrections.",
    emits: [{ ...outcome, kind: "outcome.edit_reverted" }, { ...outcome, kind: "outcome.edit_rewritten" }],
  },
  hooks: ["SessionStart", "UserPromptSubmit", "Stop", "SessionEnd"],
  // at the end of a turn the edits are taken in; the files are looked at when the person comes back
  onHook: (event, desk) => (desk.isOn("hooks") ? live(desk, event.hook_event_name !== "Stop", event) : []),
  read(desk) {
    if (!desk.isOn("hooks") && !desk.isOn("history")) return desk.note("`git` finds nothing without `hooks` or `history`: switch one of them on as well"), [];
    if (desk.git === null) return desk.note("git was not found outside the project, so undone edits are not recorded"), [];
    try {
      realpathSync(join(desk.project, ".git"));
    } catch {
      if (git(desk.git, desk.project, ["rev-parse", "--git-dir"]) === null) return desk.note("this project is not in git, so only edits undone while `hooks` is on can be seen"), desk.isOn("hooks") ? live(desk, true) : [];
    }
    return [...(desk.isOn("hooks") ? live(desk, true) : []), ...(desk.isOn("history") ? past(desk) : [])];
  },
};
