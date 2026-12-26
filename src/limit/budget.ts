// The budget (SPEC.md section 4 and the verdict of 9.1): arithmetic and yes/no checks over a task's record. Nothing here reads a file, and no model decides.

import { STOPS } from "./findings.ts";
import type { Evidence } from "./findings.ts";
import type { Measure } from "./measure.ts";
import type { Kind, Settings, Task } from "./state.ts";
import { w2, w3, w3a, w3c, w3m, w4, w6, w6s } from "./text.ts";

export const capOf = (units: number, kind: Kind, s: Settings): number => Math.min(Math.max(Math.round(units * s.factor), s.min_units), s.ceilings[kind]);
/** The rule of 4.2. Budget and refuse line never fall when the cap rises. With `refuse_at` "estimate" the ceilings by kind shape the budget and not the line. What needs no plan is never refused with one. */
export function rule(cap: number, s: Settings, estimate = cap) {
  const budget = Math.max(s.min_units, Math.round(Math.max(s.share_large * cap, Math.min(s.share_small * cap, s.share_small * s.small_up_to))));
  const refuse_above = Math.max(budget + Math.max(s.slack_units, Math.round(s.slack_ratio * budget)), s.refuse_at === "estimate" ? Math.max(cap, estimate) : 0, s.plan_above);
  return { budget, refuse_above, send_back_above: Math.max(refuse_above, Math.min(cap, budget + s.end_units + Math.round(s.end_ratio * budget))) };
}

/** Is this task held to a limit at all? */
export const isLimited = (t: Task): boolean => t.settings.mode === "limit" && !["shared-tree", "unmeasured"].some((n) => t.notes.includes(n));

export const linesOf = ({ first_cap, cap, budget, refuse_above, send_back_above }: Task) => ({ first_cap, cap, budget, refuse_above, send_back_above });
/** Draws the lines anew after a plan, a replan or a raise. They never fall, and none passes the first cap, or the plain refuse line where that lies above it. */
function draw(t: Task): void {
  const estimate = Math.round((t.plan as NonNullable<Task["plan"]>).units * t.settings.factor) + t.raised;
  const now = rule(t.cap as number, t.settings, estimate);
  const first = t.first_cap as number;
  const plain = rule(first, t.settings, estimate);
  const most = Math.max(first, plain.refuse_above);
  t.budget = Math.max(t.budget ?? 0, Math.min(now.budget, Math.max(first, plain.budget)));
  t.refuse_above = Math.max(t.refuse_above ?? 0, Math.min(now.refuse_above, most), t.exception === null ? 0 : first);
  t.send_back_above = Math.max(t.send_back_above ?? 0, Math.min(now.send_back_above, most), t.refuse_above);
}

const NEW_MAX_FILES = 20;
/** The kind `new` is for a repository with next to no code. */
const kindFor = (t: Task, kind: Kind): Kind => (kind === "new" && (t.baseline?.code_files ?? Infinity) >= NEW_MAX_FILES ? "feature" : kind);

/** Records the first plan. A second changes nothing. */
export function plan(t: Task, units: number, kind: Kind, source: NonNullable<Task["plan"]>["source"]): void {
  if (t.plan !== null) return;
  const taken = kindFor(t, kind);
  if (taken !== kind) t.notes.push("kind-new-refused");
  t.plan = { units, kind: taken, source, at: new Date().toISOString() };
  t.cap = t.first_cap = capOf(units, taken, t.settings);
  draw(t);
}
/** No plan came: plain code takes the usual size of a task, and no less than what needs no plan. */
const usual = (s: Settings): number => Math.max(s.default_estimate, s.plan_above);
/** The line of a task, also before it has one. */
export const lineOf = (t: Task): number => t.refuse_above ?? rule(capOf(usual(t.settings), "feature", t.settings), t.settings).refuse_above;
function assume(t: Task): void {
  plan(t, usual(t.settings), "feature", "default");
  t.notes.push("no-plan");
}
export const planned = (t: Task) => ({
  v: 1, task: t.task, estimate: t.plan?.units, kind: t.plan?.kind, cap: t.cap, budget: t.budget, refuse_above: t.refuse_above, send_back_above: t.send_back_above,
  exception_limit: exceptionLimit(t), message: w2(t, isLimited(t)),
});
export const exceptionLimit = (t: Task): number => Math.max(t.first_cap as number, t.refuse_above as number);

/** The files as counted, for the checks on a claim. */
export interface Work { readonly counted: number; readonly measure: Pick<Measure, "size" | "comments" | "findings">; readonly evidence: () => Evidence }
const holding = (checks: Record<string, boolean>): string[] => Object.keys(checks).filter((name) => checks[name]);
/** What was found that speaks against a claim: whatever stops work, and squeezed code. */
const against = (w: Work): string[] => [...new Set(w.measure.findings.flatMap((f) => (f.id.startsWith("golf:") ? ["golf"] : f.blocking ? [f.id] : [])))];

/** Checks P1 to P5. Gives the names of those that failed; none means it is granted. */
export function replan(t: Task, units: number, kind: Kind | undefined, reason: string, w: Work): string[] {
  const p = t.plan as NonNullable<Task["plan"]>;
  const taken = kindFor(t, kind ?? p.kind);
  const failed = [
    ...holding({
      "replanned-before": t.replan !== null,
      "too-early": w.counted * 2 < (t.budget as number),
      "too-large": units > t.settings.replan_factor * p.units || units > t.settings.ceilings[taken],
      "duplicated-code": w.evidence().duplicated,
    }),
    ...against(w),
  ];
  if (failed.length > 0) return failed;
  t.replan = { from: p.units, to: units, reason };
  if (taken !== p.kind) t.notes.push("kind-changed");
  p.kind = taken;
  t.cap = capOf(units, taken, t.settings);
  draw(t);
  return [];
}

const MAX_CLAIMS = 2;
/** Checks X1 to X7. Null: there is nothing to except, and no claim is used. */
export function except(t: Task, reason: string, w: Work): string[] | null {
  // A write that was refused is not in the count, so a count within the line does not show that there is room.
  if (w.counted <= (t.budget as number) && t.refusals === 0) return null;
  if (t.exception_claims >= MAX_CLAIMS) return ["no-claim-left"];
  t.exception_claims++;
  const { size, comments } = w.measure;
  const { duplicated, guarded } = w.evidence();
  const failed = [
    ...holding({ "over-estimate": w.counted > (t.first_cap as number), "duplicated-code": duplicated, "comment-heavy": comments * 4 > size.code.added, "no-evidence": size.test.added < 0.3 * w.counted && !guarded }),
    ...against(w),
  ];
  if (failed.length > 0) return failed;
  t.exception = { reason };
  draw(t);
  return [];
}

export function raise(t: Task, units: number, reason: string): void {
  t.first_cap = (t.first_cap as number) + units;
  t.cap = (t.cap as number) + units;
  t.raised += units;
  t.raises.push({ units, reason });
  t.notes = [...t.notes.filter((n) => !n.startsWith("raised:")), `raised:${t.raised}`];
  draw(t);
}

/** How many writes of this size were refused. */
export const refusalsOf = (t: Task, small: boolean): number => (small ? t.small_refusals : t.refusals - t.small_refusals);

/** Where the margin ends: up to here a write passes, and nothing is sent back at the end. */
export const marginOf = (t: Task, line: number): number => line + Math.round(line * t.settings.margin);

/**
 * May a write that adds `projected` units to the file at `path` go ahead (steps 4 and 5 of 9.5)? What it decides goes into the record. `text` with "allow" is for
 * the agent to read after the write. A little over the line passes. More over, but not by much, passes with the request to cut what now stands: that costs less
 * than the same file written twice. Far over is refused, by its size alone: the same file sent again is as far over as before.
 *
 * What ends the refusals is their number, so that nothing can go round for ever. Only refusals are in it: a request to cut holds nothing up and uses up none.
 * A write that itself adds no more than the margin is small, and small ones have a number of their own, so that they cannot use up the stop for a large one.
 */
export function admit(t: Task, projected: number): { decision: "allow" | "refuse" | "ask"; text: string } {
  const allow = { decision: "allow", text: "" } as const;
  const { settings: s } = t;
  const counted = t.counted ?? 0;
  // A write that removes code or adds none is never refused.
  if (projected <= 0 || !isLimited(t)) return allow;
  const total = counted + projected;
  if (t.plan === null && total > marginOf(t, s.plan_above)) {
    if (!t.plan_refused) {
      t.plan_refused = true;
      return { decision: "refuse", text: w4(s, t.rate) };
    }
    assume(t);
  }
  if (t.refuse_above === null || total <= t.refuse_above) return allow;
  if (total <= marginOf(t, t.refuse_above)) {
    const said = t.remarked;
    t.remarked = true;
    return said ? allow : { decision: "allow", text: w3m(t, total) };
  }
  if (total <= t.refuse_above * (1 + s.cut_up_to)) {
    // Asked as often as a write is refused, and no more: each time is paid for.
    if (t.cuts >= s.max_refusals) return allow;
    t.cuts++;
    return { decision: "allow", text: w3c(t, total) };
  }
  const small = projected <= marginOf(t, t.refuse_above) - t.refuse_above;
  if (refusalsOf(t, small) < s.max_refusals) {
    t.refusals++;
    if (small) t.small_refusals++;
    t.refused_units += projected;
    return { decision: "refuse", text: w3(t, counted, projected, small) };
  }
  if (s.after_refusals === "ask") return { decision: "ask", text: w3a(t, total) };
  t.units_after_cap += projected;
  if (!t.notes.includes("cap-exhausted")) t.notes.push("cap-exhausted");
  return allow;
}

/** The files as they are now. The numbers are null when they could not be counted. */
export interface Count {
  readonly measure: Omit<Measure, "counted" | "code_nc" | "comments"> & { readonly counted: number | null; readonly code_nc: number | null; readonly comments: number | null };
  readonly evidence: (() => Evidence) | null;
  readonly notes: readonly string[];
  readonly at: string;
  /** How much of it came with commits from a server and may be the work of others. */
  readonly fetched: number;
}
/** The record and the count as one object, keys in the order of 9.4, but for the texts. */
export type Seen = ReturnType<typeof gather>;
export type Verdict = Seen & { readonly summary: string; readonly message?: string };
function gather(t: Task, c: Count, verdict: "pass" | "accept" | "send_back", reasons: readonly string[], notes: readonly string[]) {
  const { counted, code_nc, comments, size, charges, files, findings, new_dependencies } = c.measure;
  return {
    v: 1, task: t.task, enabled: true, mode: t.settings.mode, verdict, reasons,
    kind: t.plan?.kind ?? null, units_per_line: t.rate, estimate: t.plan?.units ?? null, estimate_source: t.plan?.source ?? null, factor: t.settings.factor, ceiling: t.plan === null ? null : t.settings.ceilings[t.plan.kind],
    ...linesOf(t),
    counted, code_nc, comments, fetched: c.fetched, over_by: counted === null ? null : Math.max(0, counted - c.fetched - (t.budget ?? Infinity)),
    size, charges, files, findings, new_dependencies,
    plan_refused: t.plan_refused, refusals: t.refusals, cuts: t.cuts, refused_units: t.refused_units, units_after_cap: t.units_after_cap, send_backs_used: t.send_backs_used, replan: t.replan, exception: t.exception,
    notes: [...new Set([...t.notes, ...c.notes, ...notes])],
  };
}
export function report(...of: Parameters<typeof gather>): Verdict {
  const v = gather(...of);
  return { ...v, summary: w6(v, of[0].settings), ...(v.verdict === "send_back" ? { message: w6s(v) } : {}) };
}

/** The verdict of 9.1. Uses up the send-back when it gives one. */
export function judge(t: Task, c: Count, final: boolean): Verdict {
  const { counted, findings } = c.measure;
  // The count itself can find that there is none.
  if (!isLimited(t) || counted === null) return report(t, c, "pass", [], []);
  const own = counted - c.fetched;
  if (t.plan === null && own > t.settings.plan_above) assume(t);
  const above = (line: number | null): boolean => line !== null && own > line;
  const blocking = findings.filter((f) => f.blocking).map((f) => f.id);
  // What passed within the margin is not asked for again at the end.
  const most = (line: number | null): number | null => (line === null || t.refuse_above === null ? line : Math.max(line, marginOf(t, t.refuse_above)));
  const over = above(t.refuse_above);
  if (!above(most(t.refuse_above)) && blocking.length === 0) return report(t, c, "pass", [], above(t.budget) ? [over ? "within-margin" : "within-slack"] : []);
  const reasons = [...(above(most(t.send_back_above)) ? ["size"] : []), ...blocking];
  if (reasons.length > 0 && !final && t.send_backs_used < t.settings.max_send_backs) {
    t.send_backs_used++;
    return report(t, c, "send_back", reasons, []);
  }
  const notes = { "over-line": over, "over-estimate": over && above(t.first_cap), "findings-open": blocking.some((id) => STOPS[id] === "always"), exception: t.exception !== null };
  return report(t, c, "accept", [], holding(notes));
}
