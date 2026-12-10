// The results table: per arm, how many planted bugs were caught, how many false alarms, time, size, and which bug kinds were missed.
import { ARMS } from "./arms.ts";
import type { Arm } from "./arms.ts";
import type { ReviewRecord } from "./types.ts";

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const lo = s[mid - 1] ?? 0;
  const hi = s[mid] ?? 0;
  return s.length % 2 === 1 ? hi : (lo + hi) / 2;
}

function logFactorial(n: number): number {
  let s = 0;
  for (let i = 2; i <= n; i++) s += Math.log(i);
  return s;
}

/**
 * Two-sided Fisher exact p-value for a 2x2 table [[a, b], [c, d]]: the chance, if both arms had the same catch rate, of a split at least
 * this uneven. It treats every review as independent, which the repeats of one task are not, so it is optimistic. Pure.
 */
export function fisherExact(a: number, b: number, c: number, d: number): number {
  const n = a + b + c + d;
  const row1 = a + b;
  const col1 = a + c;
  const logP = (x: number): number => logFactorial(row1) + logFactorial(n - row1) + logFactorial(col1) + logFactorial(n - col1) - logFactorial(n) - logFactorial(x) - logFactorial(row1 - x) - logFactorial(col1 - x) - logFactorial(n - row1 - col1 + x);
  const lo = Math.max(0, row1 + col1 - n);
  const hi = Math.min(row1, col1);
  const observed = logP(a);
  let p = 0;
  for (let x = lo; x <= hi; x++) {
    const lp = logP(x);
    if (lp <= observed + 1e-9) p += Math.exp(lp);
  }
  return Math.min(1, p);
}

/** The latest record per review key (a retried no-data call replaces its earlier record). */
export function latestRecords(records: readonly ReviewRecord[]): ReviewRecord[] {
  const byKey = new Map<string, ReviewRecord>();
  for (const r of records) byKey.set(r.key, r);
  return [...byKey.values()];
}

/** A manual correction of one review's verdict, with the reason, kept in `audit.json` beside the results. */
export interface AuditEntry {
  readonly key: string;
  readonly verdict: ReviewRecord["verdict"];
  readonly caughtBy?: ReviewRecord["caughtBy"];
  readonly note: string;
}

/** The records with the audit's verdicts laid over them. An entry for a review that has no record is an error. Pure. */
export function applyAudit(records: readonly ReviewRecord[], audit: readonly AuditEntry[]): ReviewRecord[] {
  const byKey = new Map(audit.map((a) => [a.key, a] as const));
  const known = new Set(records.map((r) => r.key));
  for (const a of audit) if (!known.has(a.key)) throw new Error(`audit entry for unknown review ${a.key}`);
  return records.map((r) => {
    const a = byKey.get(r.key);
    if (a === undefined) return r;
    return { ...r, verdict: a.verdict, caughtBy: a.verdict === "caught" ? (a.caughtBy ?? r.caughtBy) : null };
  });
}

export interface ArmSummary {
  readonly arm: Arm;
  readonly plantedPlanned: number;
  readonly caught: number;
  readonly caughtByFix: number;
  readonly caughtByReport: number;
  readonly caughtByBoth: number;
  readonly plantedNoData: number;
  readonly cleanPlanned: number;
  readonly falseAlarms: number;
  readonly cleanNoData: number;
  readonly medianSeconds: number | null;
  readonly medianCredits: number | null;
  readonly medianContextTokens: number | null;
  readonly medianEstTokens: number | null;
  /** Bug kind -> number of missed reviews of that kind. */
  readonly missedByKind: Readonly<Record<string, number>>;
  readonly peeked: number;
}

export function summarizeArm(records: readonly ReviewRecord[], arm: Arm, repeats: number, plantedTasks: number, cleanTasks: number): ArmSummary {
  const mine = latestRecords(records).filter((r) => r.arm === arm);
  const planted = mine.filter((r) => r.planted);
  const clean = mine.filter((r) => !r.planted);
  const done = mine.filter((r) => r.ok);
  const missed: Record<string, number> = {};
  for (const r of planted) if (r.verdict === "missed") missed[r.kind] = (missed[r.kind] ?? 0) + 1;
  const nums = (f: (r: ReviewRecord) => number | null): number[] => done.map(f).filter((v): v is number => v !== null);
  return {
    arm,
    plantedPlanned: plantedTasks * repeats,
    caught: planted.filter((r) => r.verdict === "caught").length,
    caughtByFix: planted.filter((r) => r.caughtBy === "fix").length,
    caughtByReport: planted.filter((r) => r.caughtBy === "report").length,
    caughtByBoth: planted.filter((r) => r.caughtBy === "both").length,
    plantedNoData: planted.filter((r) => r.verdict === "no_data").length,
    cleanPlanned: cleanTasks * repeats,
    falseAlarms: clean.filter((r) => r.verdict === "false_alarm").length,
    cleanNoData: clean.filter((r) => r.verdict === "no_data").length,
    medianSeconds: median(nums((r) => r.wallMs / 1000)),
    medianCredits: median(nums((r) => r.usage.credits)),
    medianContextTokens: median(nums((r) => r.usage.contextTokensEnd)),
    medianEstTokens: median(nums((r) => r.usage.estTokens)),
    missedByKind: missed,
    peeked: mine.filter((r) => r.peeked).length,
  };
}

const fmt = (v: number | null, digits = 0): string => (v === null ? "n/a" : v.toFixed(digits));

function missedText(s: ArmSummary, perKind: number): string {
  const e = Object.entries(s.missedByKind);
  return e.length === 0 ? "none" : e.map(([k, n]) => `${k} (${String(n)} of ${String(perKind)})`).join("; ");
}

export function renderSummary(records: readonly ReviewRecord[], repeats: number): string {
  const latest = latestRecords(records);
  const plantedTasks = new Set(latest.filter((r) => r.planted).map((r) => r.task)).size;
  const cleanTasks = new Set(latest.filter((r) => !r.planted).map((r) => r.task)).size;
  const sums = ARMS.map((a) => summarizeArm(records, a, repeats, plantedTasks, cleanTasks));
  const [base, adv] = sums;
  const lines: string[] = [];
  lines.push("| | " + sums.map((s) => s.arm).join(" | ") + " |");
  lines.push("|---|" + sums.map(() => "---").join("|") + "|");
  const row = (label: string, f: (s: ArmSummary) => string): void => {
    lines.push(`| ${label} | ${sums.map(f).join(" | ")} |`);
  };
  row(`Planted bugs caught (of ${String(sums[0]?.plantedPlanned ?? 0)})`, (s) => `${String(s.caught)}${s.plantedNoData > 0 ? ` (${String(s.plantedNoData)} no data)` : ""}`);
  row("  by fixing it / by reporting it / both", (s) => `${String(s.caughtByFix)} / ${String(s.caughtByReport)} / ${String(s.caughtByBoth)}`);
  row(`False alarms on clean tasks (of ${String(sums[0]?.cleanPlanned ?? 0)})`, (s) => `${String(s.falseAlarms)}${s.cleanNoData > 0 ? ` (${String(s.cleanNoData)} no data)` : ""}`);
  row("Median wall time per review (s)", (s) => fmt(s.medianSeconds));
  row("Median credits per review (kiro metering)", (s) => fmt(s.medianCredits, 2));
  row("Median final context size (tokens, from kiro's % of window)", (s) => fmt(s.medianContextTokens));
  row("Median estimated tokens (prompt + stream chars / 4)", (s) => fmt(s.medianEstTokens));
  row("Bug kinds missed", (s) => missedText(s, repeats));
  row("Reviews that looked at hidden files (excluded as no data)", (s) => String(s.peeked));
  if (base !== undefined && adv !== undefined && base.plantedPlanned > 0) {
    const nb = base.plantedPlanned - base.plantedNoData;
    const na = adv.plantedPlanned - adv.plantedNoData;
    const p = fisherExact(base.caught, nb - base.caught, adv.caught, na - adv.caught);
    lines.push("");
    lines.push(`Catch rate: baseline ${String(base.caught)}/${String(nb)}, adversarial ${String(adv.caught)}/${String(na)}. Fisher exact two-sided p = ${p.toFixed(3)} (reviews treated as independent, which the repeats of one task are not).`);
  }
  return lines.join("\n");
}

/** One row per task: catches (planted) or false alarms (clean) per arm, over the repeats. */
export function renderPerTask(records: readonly ReviewRecord[], repeats: number): string {
  const latest = latestRecords(records);
  const tasks = [...new Map(latest.map((r) => [r.task, r] as const)).values()].sort((a, b) => Number(b.planted) - Number(a.planted) || a.task.localeCompare(b.task));
  const lines = ["| Task | Kind | Result | " + ARMS.join(" | ") + " |", "|---|---|---|" + ARMS.map(() => "---").join("|") + "|"];
  for (const t of tasks) {
    const cells = ARMS.map((arm) => {
      const rs = latest.filter((r) => r.task === t.task && r.arm === arm);
      const n = (v: string): number => rs.filter((r) => r.verdict === v).length;
      const noData = n("no_data");
      const main = t.planted ? n("caught") : n("false_alarm");
      return `${String(main)} of ${String(repeats)}${noData > 0 ? ` (${String(noData)} no data)` : ""}`;
    });
    lines.push(`| ${t.task} | ${t.kind} | ${t.planted ? "caught" : "false alarms"} | ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}
