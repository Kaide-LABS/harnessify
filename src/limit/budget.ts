// The budget (SPEC.md section 4 and the verdict of 9.1): arithmetic and yes/no checks over a task's record. Nothing here reads a file, and no model decides.

import { STOPS } from "./findings.ts";
import type { Evidence } from "./findings.ts";
import type { Measure } from "./measure.ts";
import type { Kind, Settings, Task } from "./state.ts";
import { w2, w3, w3a, w4, w6, w6s } from "./text.ts";

export const capOf = (units: number, kind: Kind, s: Settings): number => Math.min(Math.max(Math.round(units * s.factor), s.min_units), s.ceilings[kind]);
/** The rule of 4.2. Budget and refuse line never fall when the cap rises. */
export function rule(cap: number, s: Settings) {
  const budget = Math.max(s.min_units, Math.round(Math.max(s.share_large * cap, Math.min(s.share_small * cap, s.share_small * s.small_up_to))));
  const refuse_above = budget + Math.max(s.slack_units, Math.round(s.slack_ratio * budget));
  return { budget, refuse_above, send_back_above: Math.max(refuse_above, Math.min(cap, budget + s.end_units + Math.round(s.end_ratio * budget))) };
}

/** One task in `rate` is a reference run, and at least one in five until there are eight. */
export function isReference(number: number, soFar: number, rate: number): boolean {
  return rate !== 0 && number % (soFar < 8 ? Math.min(5, rate) : rate) === 0;
}

/** Is this task held to a limit at all? */
export const isLimited = (t: Task): boolean => t.settings.mode === "limit" && !t.reference && !["shared-tree", "unmeasured"].some((n) => t.notes.includes(n));

export const linesOf = ({ first_cap, cap, budget, refuse_above, send_back_above }: Task) => ({ first_cap, cap, budget, refuse_above, send_back_above });
/** Draws the lines anew after a plan, a replan or a raise. They never fall, and none passes the first cap, or the plain refuse line where that lies above it. */
function draw(t: Task): void {
  const now = rule(t.cap as number, t.settings);
  const first = t.first_cap as number;
  const plain = rule(first, t.settings);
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
  t.plan = { units, kind: taken, source, at: new Date().toISOString(), chained: null };
  t.cap = t.first_cap = capOf(units, taken, t.settings);
  draw(t);
}
/** No plan came: plain code takes the usual size of a task. */
function assume(t: Task): void {
  plan(t, t.settings.default_estimate, "feature", "default");
  t.notes.push("no-plan");
}
export const planned = (t: Task) => ({
  v: 1, task: t.task, estimate: t.plan?.units, kind: t.plan?.kind, cap: t.cap, budget: t.budget, refuse_above: t.refuse_above, send_back_above: t.send_back_above,
  exception_limit: exceptionLimit(t), reference: t.reference, message: w2(t, isLimited(t)),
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

/** May a write that adds `projected` units go ahead (steps 4 and 5 of 9.5)? What it decides goes into the record. */
export function admit(t: Task, projected: number): { decision: "allow" | "refuse" | "ask"; text: string } {
  const allow = { decision: "allow", text: "" } as const;
  const { settings: s } = t;
  const counted = t.counted ?? 0;
  // A write that removes code or adds none is never refused.
  if (projected <= 0 || (!isLimited(t) && !t.reference)) return allow;
  if (t.plan === null && counted + projected > s.min_units) {
    if (!t.plan_refused) {
      t.plan_refused = true;
      return { decision: "refuse", text: w4(s) };
    }
    assume(t);
  }
  if (t.reference || t.refuse_above === null || counted + projected <= t.refuse_above) return allow;
  if (t.refusals < s.max_refusals) {
    t.refusals++;
    t.refused_units += projected;
    return { decision: "refuse", text: w3(t, counted, projected) };
  }
  if (s.after_refusals === "ask") return { decision: "ask", text: w3a(t, counted + projected) };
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
}
/** The record and the count as one object, keys in the order of 9.4, but for the texts. */
export type Seen = ReturnType<typeof gather>;
export type Verdict = Seen & { readonly summary: string; readonly message?: string };
function gather(t: Task, c: Count, verdict: "pass" | "accept" | "send_back", reasons: readonly string[], notes: readonly string[]) {
  const { counted, code_nc, comments, size, charges, files, findings, new_dependencies } = c.measure;
  return {
    v: 1, task: t.task, enabled: true, mode: t.settings.mode, reference: t.reference, verdict, reasons,
    kind: t.plan?.kind ?? null, estimate: t.plan?.units ?? null, estimate_source: t.plan?.source ?? null, factor: t.settings.factor, ceiling: t.plan === null ? null : t.settings.ceilings[t.plan.kind],
    ...linesOf(t),
    counted, code_nc, comments, over_by: counted === null ? null : Math.max(0, counted - (t.budget ?? counted)),
    size, charges, files, findings, new_dependencies,
    refusals: t.refusals, refused_units: t.refused_units, units_after_cap: t.units_after_cap, send_backs_used: t.send_backs_used, replan: t.replan, exception: t.exception,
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
  if (t.plan === null && counted > t.settings.min_units) assume(t);
  const above = (line: number | null): boolean => line !== null && counted > line;
  const blocking = findings.filter((f) => f.blocking).map((f) => f.id);
  const over = above(t.refuse_above);
  if (!over && blocking.length === 0) return report(t, c, "pass", [], above(t.budget) ? ["within-slack"] : []);
  const reasons = [...(above(t.send_back_above) ? ["size"] : []), ...blocking];
  if (reasons.length > 0 && !final && t.send_backs_used < t.settings.max_send_backs) {
    t.send_backs_used++;
    return report(t, c, "send_back", reasons, []);
  }
  const notes = { "over-line": over, "over-estimate": over && above(t.first_cap), "findings-open": blocking.some((id) => STOPS[id] === "always"), exception: t.exception !== null };
  return report(t, c, "accept", [], holding(notes));
}
