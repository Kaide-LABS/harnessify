// M7 and the pilot's numeric lines (spec-discussion-v2.md sections 8.2 and 8.4). Pure: numbers in, PASS / FAIL / NO DATA out.
//   RULE: a missing number is NO DATA, never a pass. A line is PASS only when every number it needs is present and meets its bar.
//   A line with one failing component is FAIL even if another component is missing (the failure already decides it).
import { splitSpec } from "./spec-parts.ts";

// ---- M7: what code can measure on one spec ----

export interface SpecMetrics {
  readonly bytes: number;
  /** Backticked identifiers + file paths + numbers, per 1,000 characters. */
  readonly densityPerK: number;
  /** Hedge words and phrases per 1,000 characters. */
  readonly hedgePerK: number;
  /** Lines that carry a [risky] tag. */
  readonly riskyCount: number;
  readonly notIndependent: boolean;
  readonly filesValid: boolean;
  readonly contractPresent: boolean;
}

const HEDGES = /\b(might|may|could|possibly|perhaps|probably|maybe|typically|generally|somewhat|roughly|approximately|etc|as needed|if appropriate|where possible|or similar|and so on)\b/gi;
const BACKTICKED = /`[^`\n]+`/g;
const PATHISH = /(?<![`\w./-])(?:[\w-]+\/)+[\w.-]+\.[a-z]{1,5}\b|(?<![`\w./-])[\w-]+\.(?:js|ts|mjs|json|md|py)\b/g;
const NUMBERS = /(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g;

const count = (text: string, re: RegExp): number => (text.match(re) ?? []).length;

export function specMetrics(specMd: string): SpecMetrics {
  const parts = splitSpec(specMd);
  const noTicks = specMd.replace(BACKTICKED, " ");
  const k = Math.max(specMd.length, 1) / 1000;
  return {
    bytes: Buffer.byteLength(specMd, "utf8"),
    densityPerK: (count(specMd, BACKTICKED) + count(noTicks, PATHISH) + count(noTicks, NUMBERS)) / k,
    hedgePerK: count(specMd, HEDGES) / k,
    riskyCount: specMd.split(/\r?\n/).filter((l) => /\[risky\]/i.test(l)).length,
    notIndependent: parts.notIndependent,
    filesValid: parts.filesValid,
    contractPresent: parts.contractPresent,
  };
}

// ---- statistics ----

function logFactorials(n: number): number[] {
  const out = [0];
  for (let i = 1; i <= n; i++) out.push((out[i - 1] as number) + Math.log(i));
  return out;
}

/**
 * One-sided Fisher exact test that group 1 has FEWER events than group 0: P(X <= k1) when X is the event count of group 1 given the total
 * number of events. Checked against the design's own figures: 6 of 18 against 0 of 18 gives 0.0098, 6 against 1 gives 0.04, 7 against 2 gives 0.06, 6 against 2 gives 0.11.
 */
export function fisherLess(k1: number, n1: number, k0: number, n0: number): number {
  const g = k0 + k1;
  const n = n0 + n1;
  const lf = logFactorials(n);
  const logC = (a: number, b: number): number => (b < 0 || b > a ? Number.NEGATIVE_INFINITY : (lf[a] as number) - (lf[b] as number) - (lf[a - b] as number));
  let p = 0;
  for (let x = 0; x <= k1; x++) p += Math.exp(logC(g, x) + logC(n - g, n1 - x) - logC(n, n1));
  return Math.min(1, p);
}

export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

// ---- the lines ----

export type Verdict = "PASS" | "FAIL" | "NO DATA";
export type ArmId = "A0" | "A1" | "A2";

/** One generated spec with everything the lines read. `null` means "not measured", and never counts as a pass. */
export interface SpecRecord {
  readonly arm: ArmId;
  readonly task: string;
  readonly repeat: number;
  /** The two-cold-reader grade: true = has a seam gap, false = none, null = not graded. */
  readonly gap: boolean | null;
  readonly bytes: number | null;
  readonly densityPerK: number | null;
  readonly hedgePerK: number | null;
  readonly riskyCount: number | null;
  /** [risky] items of class data loss, security or money (never downgraded; exempt from the cap of 5). */
  readonly riskyExempt?: number | null;
  readonly declaredNotIndependent: boolean | null;
  /** S<n> lines the discussion added (arms A1 and A2 only). */
  readonly derivedS?: number | null;
  /** Tokens of the whole spec stage as the accountant counts them, same window in every arm. */
  readonly tokens: number | null;
  readonly wallMs: number | null;
}

export interface PairwiseGrade {
  readonly task: string;
  readonly repeat: number;
  /** The blind grader's pick in each presentation order. A win for A2 counts only when both say "A2". */
  readonly order1: "A1" | "A2" | "tie" | null;
  readonly order2: "A1" | "A2" | "tie" | null;
}

export interface PilotInput {
  readonly records: readonly SpecRecord[];
  /** The grader passed its 6 controls: true; failed: false (its grades are void); not run: null. */
  readonly graderValid: boolean | null;
  /** The spec stage ran with two distinct providers (the wall-time bar of P4 is defined only for that case). */
  readonly twoProviders: boolean | null;
  readonly pairwise?: readonly PairwiseGrade[] | null;
  /** Specs per arm and task the plan calls for (default 6, so 18 per arm). */
  readonly repeatsPerTask?: number;
}

export interface Line {
  readonly id: string;
  readonly verdict: Verdict;
  readonly detail: string;
  readonly action?: string;
}

export const TASK_IDS = { t6: "t6markup", t7: "t7notes", t8: "t8jobs" } as const;
export const G0_MIN_GAPS = 6;
const SIZE_MAX = 1.5;
const DENSITY_MIN = 0.9;
const HEDGE_MAX = 1.1;
const TOKENS_MAX = 8;
const WALL_MAX_EXTRA_MS = 15 * 60_000;
const DERIVED_S_MAX = 5;
const RISKY_MEDIAN_EXTRA = 1;
const RISKY_MAX = 5;
const PUSH_COST_MAX = 1.15;
const PUSH_PAIRWISE_MIN = 13;

const NO_DATA = (id: string, detail: string): Line => ({ id, verdict: "NO DATA", detail });

/** FAIL beats NO DATA beats PASS. */
export function combine(verdicts: readonly Verdict[]): Verdict {
  if (verdicts.includes("FAIL")) return "FAIL";
  if (verdicts.includes("NO DATA") || verdicts.length === 0) return "NO DATA";
  return "PASS";
}

const armOf = (input: PilotInput, arm: ArmId): SpecRecord[] => input.records.filter((r) => r.arm === arm);
const perArm = (input: PilotInput): number => 3 * (input.repeatsPerTask ?? 6);

function gapCount(rs: readonly SpecRecord[]): { gaps: number; graded: number } {
  const graded = rs.filter((r) => r.gap !== null);
  return { gaps: graded.filter((r) => r.gap === true).length, graded: graded.length };
}

/** The numbers of `pick` for every record, or null when any record lacks one (or there are none). */
function numbers(rs: readonly SpecRecord[], pick: (r: SpecRecord) => number | null | undefined): number[] | null {
  const out: number[] = [];
  for (const r of rs) {
    const v = pick(r);
    if (v === null || v === undefined || !Number.isFinite(v)) return null;
    out.push(v);
  }
  return out.length === 0 ? null : out;
}

export function lineG0(input: PilotInput): Line {
  const need = perArm(input);
  if (input.graderValid !== true) return NO_DATA("G0", input.graderValid === false ? "The grader failed its controls: its grades are void." : "The grader has not passed its controls yet.");
  const { gaps, graded } = gapCount(armOf(input, "A0"));
  const detail = `A0: ${String(gaps)} of ${String(graded)} graded specs have a seam gap (need at least ${String(G0_MIN_GAPS)} of ${String(need)}).`;
  if (gaps >= G0_MIN_GAPS) return { id: "G0", verdict: "PASS", detail };
  if (graded < need) return NO_DATA("G0", `${detail} Only ${String(graded)} of ${String(need)} specs are graded, so a shortfall is not yet a fail.`);
  return { id: "G0", verdict: "FAIL", detail: `${detail} Today's spec already works at the seams, or the tasks cannot show a gap: stop.` };
}

export function lineP1(input: PilotInput): Line {
  const need = perArm(input);
  if (input.graderValid !== true) return NO_DATA("P1", "The grader has not passed its controls.");
  const a0 = gapCount(armOf(input, "A0"));
  const a1 = gapCount(armOf(input, "A1"));
  if (a0.graded < need || a1.graded < need) return NO_DATA("P1", `Needs ${String(need)} graded specs in A0 and A1; have ${String(a0.graded)} and ${String(a1.graded)}.`);
  const p = fisherLess(a1.gaps, a1.graded, a0.gaps, a0.graded);
  const halved = a1.gaps / a1.graded <= a0.gaps / a0.graded / 2;
  const detail = `Seam-gap rate A1 ${String(a1.gaps)}/${String(a1.graded)} against A0 ${String(a0.gaps)}/${String(a0.graded)}; at most half: ${halved ? "yes" : "no"}; one-sided Fisher p = ${p.toFixed(3)} (bar: < 0.10).`;
  if (halved && p < 0.1) return { id: "P1", verdict: "PASS", detail };
  if (halved && p <= 0.25) return { id: "P1", verdict: "FAIL", detail, action: "p is between 0.10 and 0.25: add 6 repeats once and score again." };
  return { id: "P1", verdict: "FAIL", detail };
}

export function lineP2(input: PilotInput): Line {
  const reps = input.repeatsPerTask ?? 6;
  const cell = (arm: ArmId, task: string): { n: number; declared: number; known: boolean } => {
    const rs = armOf(input, arm).filter((r) => r.task === task);
    return { n: rs.length, declared: rs.filter((r) => r.declaredNotIndependent === true).length, known: rs.length >= reps && rs.every((r) => r.declaredNotIndependent !== null) };
  };
  const a0t8 = cell("A0", TASK_IDS.t8);
  const a1t8 = cell("A1", TASK_IDS.t8);
  const a0t6 = cell("A0", TASK_IDS.t6);
  const a1t6 = cell("A1", TASK_IDS.t6);
  const a0t7 = cell("A0", TASK_IDS.t7);
  const a1t7 = cell("A1", TASK_IDS.t7);
  if (![a0t8, a1t8, a0t6, a1t6, a0t7, a1t7].every((c) => c.known)) return NO_DATA("P2", `Needs ${String(reps)} specs per arm for each of T6, T7 and T8 with the not-independent declaration known.`);
  const t8ok = a1t8.declared >= Math.ceil((reps * 4) / 6) && a1t8.declared >= a0t8.declared;
  const falseA1 = a1t6.declared + a1t7.declared;
  const falseA0 = a0t6.declared + a0t7.declared;
  const falseOk = falseA1 <= falseA0 + 1;
  return {
    id: "P2",
    verdict: t8ok && falseOk ? "PASS" : "FAIL",
    detail: `T8 (right answer: not independent): A1 declares it ${String(a1t8.declared)}/${String(reps)} (A0 ${String(a0t8.declared)}); needs at least 4 of 6 and not fewer than A0. T6+T7 (right answer: independent): A1 declares it falsely ${String(falseA1)} times, A0 ${String(falseA0)}; at most 1 more allowed.`,
  };
}

function p3Between(id: string, input: PilotInput, arm: ArmId): Line {
  const a0 = armOf(input, "A0");
  const ar = armOf(input, arm);
  if (ar.length === 0) return NO_DATA(id, `Arm ${arm} has no specs.`);
  const get = (rs: readonly SpecRecord[], pick: (r: SpecRecord) => number | null): number | null => {
    const v = numbers(rs, pick);
    return v === null ? null : median(v);
  };
  const bytes = [get(a0, (r) => r.bytes), get(ar, (r) => r.bytes)];
  const dens = [get(a0, (r) => r.densityPerK), get(ar, (r) => r.densityPerK)];
  const hedge = [get(a0, (r) => r.hedgePerK), get(ar, (r) => r.hedgePerK)];
  const checks: { name: string; v: Verdict }[] = [
    { name: `bytes <= ${String(SIZE_MAX)}x A0`, v: bytes[0] === null || bytes[1] === null ? "NO DATA" : (bytes[1] as number) <= SIZE_MAX * (bytes[0] as number) ? "PASS" : "FAIL" },
    { name: `identifiers, paths and numbers per 1,000 chars >= ${String(Math.round(DENSITY_MIN * 100))}% of A0`, v: dens[0] === null || dens[1] === null ? "NO DATA" : (dens[1] as number) >= DENSITY_MIN * (dens[0] as number) ? "PASS" : "FAIL" },
    { name: `hedge words per 1,000 chars <= ${String(Math.round(HEDGE_MAX * 100))}% of A0`, v: hedge[0] === null || hedge[1] === null ? "NO DATA" : (hedge[1] as number) <= HEDGE_MAX * (hedge[0] as number) ? "PASS" : "FAIL" },
  ];
  return { id, verdict: combine(checks.map((c) => c.v)), detail: `Medians, ${arm} against A0: ${checks.map((c) => `${c.name}: ${c.v}`).join("; ")}.` };
}
export const lineP3 = (input: PilotInput): Line => p3Between("P3", input, "A1");

function p4Between(id: string, input: PilotInput, arm: ArmId): Line {
  const a0 = armOf(input, "A0");
  const ar = armOf(input, arm);
  if (ar.length === 0) return NO_DATA(id, `Arm ${arm} has no specs.`);
  const med = (rs: readonly SpecRecord[], pick: (r: SpecRecord) => number | null): number | null => {
    const v = numbers(rs, pick);
    return v === null ? null : median(v);
  };
  const t0 = med(a0, (r) => r.tokens);
  const t1 = med(ar, (r) => r.tokens);
  const w0 = med(a0, (r) => r.wallMs);
  const w1 = med(ar, (r) => r.wallMs);
  const tokens: Verdict = t0 === null || t1 === null ? "NO DATA" : t1 <= TOKENS_MAX * t0 ? "PASS" : "FAIL";
  const wall: Verdict = input.twoProviders !== true || w0 === null || w1 === null ? "NO DATA" : w1 <= w0 + WALL_MAX_EXTRA_MS ? "PASS" : "FAIL";
  return { id, verdict: combine([tokens, wall]), detail: `Median spec-stage tokens <= ${String(TOKENS_MAX)}x A0: ${tokens}; median wall time <= A0 + 15 min with two distinct providers: ${wall}${input.twoProviders === true ? "" : " (the run did not use two distinct providers)"}.` };
}
export const lineP4 = (input: PilotInput): Line => p4Between("P4", input, "A1");

export function lineP5(input: PilotInput): Line {
  const rs = [...armOf(input, "A1"), ...armOf(input, "A2")];
  const v = numbers(rs, (r) => r.derivedS);
  if (v === null) return NO_DATA("P5", "No discussion-derived S<n> counts: the discussion arms have not run.");
  const worst = Math.max(...v);
  return { id: "P5", verdict: worst <= DERIVED_S_MAX ? "PASS" : "FAIL", detail: `At most ${String(DERIVED_S_MAX)} discussion-derived S<n> lines per spec; the most in one spec is ${String(worst)}.` };
}

function p6Between(id: string, input: PilotInput, arm: ArmId): Line {
  const r0 = numbers(armOf(input, "A0"), (r) => r.riskyCount);
  const rs = armOf(input, arm);
  if (rs.length === 0) return NO_DATA(id, `Arm ${arm} has no specs.`);
  const r1 = numbers(rs, (r) => r.riskyCount);
  const ex = numbers(rs, (r) => r.riskyExempt ?? 0);
  if (r0 === null || r1 === null || ex === null) return NO_DATA(id, "Needs the [risky] count of every A0 spec and every " + arm + " spec.");
  const m0 = median(r0) as number;
  const m1 = median(r1) as number;
  const overCap = rs.filter((r, i) => (r1[i] as number) > RISKY_MAX + (ex[i] as number)).length;
  const ok = m1 <= m0 + RISKY_MEDIAN_EXTRA && overCap === 0;
  return { id, verdict: ok ? "PASS" : "FAIL", detail: `Median [risky] ${String(m1)} against A0's ${String(m0)} (allowed: A0's + ${String(RISKY_MEDIAN_EXTRA)}); specs above ${String(RISKY_MAX)} plus data/security/money items: ${String(overCap)}.` };
}
export const lineP6 = (input: PilotInput): Line => p6Between("P6", input, "A1");

export function lineP7(input: PilotInput): Line {
  const need = perArm(input);
  const a1 = gapCount(armOf(input, "A1"));
  const a2 = gapCount(armOf(input, "A2"));
  const harm: Verdict =
    input.graderValid !== true || a1.graded < need || a2.graded < need ? "NO DATA" : a2.gaps <= a1.gaps + 1 ? "PASS" : "FAIL";
  const holds = combine([p3Between("P3", input, "A2").verdict, p4Between("P4", input, "A2").verdict, p6Between("P6", input, "A2").verdict]);
  const tok1 = numbers(armOf(input, "A1"), (r) => r.tokens);
  const tok2 = numbers(armOf(input, "A2"), (r) => r.tokens);
  const cost: Verdict = tok1 === null || tok2 === null ? "NO DATA" : (median(tok2) as number) <= PUSH_COST_MAX * (median(tok1) as number) ? "PASS" : "FAIL";
  const pw = input.pairwise ?? null;
  let pair: Verdict = "NO DATA";
  let wins = 0;
  if (pw !== null) {
    const known = pw.filter((g) => g.order1 !== null && g.order2 !== null);
    wins = known.filter((g) => g.order1 === "A2" && g.order2 === "A2").length;
    pair = wins >= PUSH_PAIRWISE_MIN ? "PASS" : known.length < need ? "NO DATA" : "FAIL";
  }
  return {
    id: "P7",
    verdict: combine([harm, holds, cost, pair]),
    detail: `No harm (A2 gaps <= A1's + 1): ${harm}; P3, P4 and P6 hold for A2: ${holds}; cost <= ${String(PUSH_COST_MAX)}x A1: ${cost}; blind pairwise, A2 wins in both orders ${String(wins)} (need ${String(PUSH_PAIRWISE_MIN)} of ${String(need)}): ${pair}. If this is not PASS the push stays opt-in.`,
  };
}

export interface PilotScore {
  readonly lines: readonly Line[];
  readonly decision: string;
}

export function scorePilot(input: PilotInput): PilotScore {
  const lines = [lineG0(input), lineP1(input), lineP2(input), lineP3(input), lineP4(input), lineP5(input), lineP6(input), lineP7(input)];
  const by = (id: string): Line => lines.find((l) => l.id === id) as Line;
  const g0 = by("G0");
  let decision: string;
  if (g0.verdict === "FAIL") decision = "STOP: G0 failed. Today's spec shows no seam-gap problem the pilot can see. The discussion design ends here; record this and change no feature code.";
  else if (g0.verdict === "NO DATA") decision = "NO DECISION: G0 has no data yet (grader not proven, or fewer than 18 A0 specs graded).";
  else if (armOf(input, "A1").length === 0) decision = "G0 PASSED: there is a gap to fix. Go on to slice B. The discussion arms have not run yet, so P1 to P7 are NO DATA.";
  else if ((by("P1").verdict === "FAIL" && by("P1").action === undefined) || ((by("P3").verdict === "FAIL" || by("P4").verdict === "FAIL") && by("P1").verdict !== "PASS")) decision = "DROP: the discussion does not beat today's spec at acceptable cost. Keep the feature off and write the report.";
  else if (lines.some((l) => l.verdict === "NO DATA" && l.id !== "P7")) decision = "INCOMPLETE: some lines have no data. A missing number is not a pass.";
  else decision = "KEEP: the discussion passes. Record it, then decide on slice G.";
  return { lines, decision };
}

export function renderScore(s: PilotScore): string {
  return [...s.lines.map((l) => `${l.id.padEnd(3)} ${l.verdict.padEnd(7)} ${l.detail}${l.action === undefined ? "" : ` -> ${l.action}`}`), "", `Decision: ${s.decision}`].join("\n");
}
