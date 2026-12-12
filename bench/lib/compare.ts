// The owner's three objectives, applied to a set of run rows: swarm wall time at most 75% of sequential, swarm tokens at most 115% of sequential,
// zero extra defects (acceptance checks failing in the swarm run that pass in the paired sequential run).

import { extraDefects } from "./table.ts";
import type { RunRow } from "./types.ts";

export const THRESHOLDS = { wallRatioMax: 0.75, tokenRatioMax: 1.15, extraDefectsMax: 0 } as const;

export type Verdict = "PASS" | "FAIL" | "NO DATA";

export interface ThresholdResult {
  readonly name: string;
  readonly limit: string;
  readonly measured: string;
  readonly verdict: Verdict;
}

export interface TaskComparison {
  readonly task: string;
  readonly runs: number;
  readonly seqWallMs: number | null;
  readonly swarmWallMs: number | null;
  readonly wallRatio: number | null;
  readonly seqTokens: number | null;
  readonly swarmTokens: number | null;
  readonly tokenRatio: number | null;
  readonly extraDefects: number;
  /** How many swarm runs had two parts overlap in time. */
  readonly engagedRuns: number;
  /** Runs of each variant that ended in an error. Their numbers are still in the medians above; this only says how many there were. */
  readonly erroredSequential: number;
  readonly erroredSwarm: number;
}

/** How far a benchmark got: runs recorded out of runs planned. A report with done < planned is partial and has no final verdict. */
export interface Progress {
  readonly done: number;
  readonly planned: number;
}

export interface Comparison {
  readonly tasks: readonly TaskComparison[];
  readonly wallRatio: number | null;
  readonly tokenRatio: number | null;
  readonly extraDefects: number;
  readonly thresholds: readonly ThresholdResult[];
  /** Tasks whose swarm never ran two parts at once: a result that includes them does not measure the swarm. */
  readonly notEngaged: readonly string[];
  /** "PASS" only when every threshold passes and the swarm engaged on every task. */
  readonly overall: "PASS" | "FAIL" | "INCONCLUSIVE";
  /** Runs that ended in an error, per variant, over all tasks. Added next to the counts above; nothing above excludes them. */
  readonly erroredSequential: number;
  readonly erroredSwarm: number;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

const nums = (xs: readonly (number | null)[]): number[] => xs.filter((x): x is number => x !== null);
const ratio = (a: number | null, b: number | null): number | null => (a === null || b === null || b <= 0 ? null : a / b);
const pct = (r: number | null): string => (r === null ? "n/a" : `${(r * 100).toFixed(1)}%`);

export function compareRuns(rows: readonly RunRow[]): Comparison {
  const ids = [...new Set(rows.map((r) => r.task))];
  const tasks: TaskComparison[] = ids.map((task) => {
    const seq = rows.filter((r) => r.task === task && r.variant === "sequential");
    const swarm = rows.filter((r) => r.task === task && r.variant === "swarm");
    const seqWall = median(nums(seq.map((r) => r.build_wall_ms)));
    const swarmWall = median(nums(swarm.map((r) => r.build_wall_ms)));
    const seqTok = median(nums(seq.map((r) => r.tokens)));
    const swarmTok = median(nums(swarm.map((r) => r.tokens)));
    let defects = 0;
    for (const s of swarm) {
      const pair = seq.find((q) => q.repeat === s.repeat);
      if (pair !== undefined) defects += extraDefects(pair, s);
    }
    return {
      task,
      runs: swarm.length,
      seqWallMs: seqWall,
      swarmWallMs: swarmWall,
      wallRatio: ratio(swarmWall, seqWall),
      seqTokens: seqTok,
      swarmTokens: swarmTok,
      tokenRatio: ratio(swarmTok, seqTok),
      extraDefects: defects,
      engagedRuns: swarm.filter((r) => r.parallel_engaged).length,
      erroredSequential: seq.filter((r) => r.error !== null).length,
      erroredSwarm: swarm.filter((r) => r.error !== null).length,
    };
  });
  // Overall ratios use the sum of the per-task medians, so a long task weighs more than a short one.
  const all = (pick: (t: TaskComparison) => number | null): number | null => {
    const v = tasks.map(pick);
    return v.length > 0 && v.every((x) => x !== null) ? (v as number[]).reduce((a, b) => a + b, 0) : null;
  };
  const wallRatio = ratio(all((t) => t.swarmWallMs), all((t) => t.seqWallMs));
  const tokenRatio = ratio(all((t) => t.swarmTokens), all((t) => t.seqTokens));
  const extra = tasks.reduce((n, t) => n + t.extraDefects, 0);
  const noPairs = tasks.length === 0 || tasks.some((t) => t.runs === 0);
  const verdictOf = (r: number | null, max: number): Verdict => (noPairs || r === null ? "NO DATA" : r <= max ? "PASS" : "FAIL");
  const thresholds: ThresholdResult[] = [
    { name: "wall time", limit: `swarm <= ${pct(THRESHOLDS.wallRatioMax)} of sequential`, measured: pct(wallRatio), verdict: verdictOf(wallRatio, THRESHOLDS.wallRatioMax) },
    { name: "tokens", limit: `swarm <= ${pct(THRESHOLDS.tokenRatioMax)} of sequential`, measured: pct(tokenRatio), verdict: verdictOf(tokenRatio, THRESHOLDS.tokenRatioMax) },
    { name: "extra defects", limit: `<= ${String(THRESHOLDS.extraDefectsMax)}`, measured: String(extra), verdict: noPairs ? "NO DATA" : extra <= THRESHOLDS.extraDefectsMax ? "PASS" : "FAIL" },
  ];
  const notEngaged = tasks.filter((t) => t.engagedRuns === 0).map((t) => t.task);
  const anyFail = thresholds.some((t) => t.verdict === "FAIL");
  const anyNoData = thresholds.some((t) => t.verdict === "NO DATA");
  const overall = anyFail ? "FAIL" : anyNoData || notEngaged.length > 0 ? "INCONCLUSIVE" : "PASS";
  const erroredSequential = tasks.reduce((n, t) => n + t.erroredSequential, 0);
  const erroredSwarm = tasks.reduce((n, t) => n + t.erroredSwarm, 0);
  return { tasks, wallRatio, tokenRatio, extraDefects: extra, thresholds, notEngaged, overall, erroredSequential, erroredSwarm };
}

const s1 = (ms: number | null): string => (ms === null ? "n/a" : (ms / 1000).toFixed(1));
const n0 = (n: number | null): string => (n === null ? "n/a" : String(Math.round(n)));

/** True when this comparison has fewer runs than planned. */
export const isPartial = (p: Progress | undefined): p is Progress => p !== undefined && p.done < p.planned;

/**
 * The comparison as text. With `progress` showing fewer runs done than planned, the report is partial: threshold verdicts are labelled
 * provisional and the last line says the result is not final instead of giving an overall verdict.
 */
export function renderComparison(c: Comparison, progress?: Progress): string {
  const partial = isPartial(progress);
  const out: string[] = [];
  if (partial) out.push(`PARTIAL: ${String(progress.done)} of ${String(progress.planned)} runs done. Nothing below is a final verdict.`, "");
  out.push("| task | runs | seq build s | swarm build s | wall ratio | seq tokens | swarm tokens | token ratio | extra defects | swarm engaged | errored runs seq/swarm |");
  out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const t of c.tasks) {
    out.push(`| ${[t.task, String(t.runs), s1(t.seqWallMs), s1(t.swarmWallMs), pct(t.wallRatio), n0(t.seqTokens), n0(t.swarmTokens), pct(t.tokenRatio), String(t.extraDefects), `${String(t.engagedRuns)}/${String(t.runs)}`, `${String(t.erroredSequential)}/${String(t.erroredSwarm)}`].join(" | ")} |`);
  }
  out.push("");
  for (const t of c.thresholds) out.push(`${(partial ? `so far ${t.verdict}` : t.verdict).padEnd(7)} ${t.name}: ${t.measured} (limit: ${t.limit})`);
  if (c.notEngaged.length > 0) out.push(`NOTE    the swarm never ran two parts at once on: ${c.notEngaged.join(", ")}; those numbers do not measure the swarm.`);
  const errored = c.erroredSequential + c.erroredSwarm;
  if (errored > 0) {
    out.push(`WARNING ${String(errored)} run(s) ended in an error (sequential ${String(c.erroredSequential)}, swarm ${String(c.erroredSwarm)}). Their numbers are counted above as recorded and may not be real timings; read the error column of the runs table.`);
  }
  const errNote = errored > 0 ? ` (WITH ERRORED RUNS: sequential ${String(c.erroredSequential)}, swarm ${String(c.erroredSwarm)})` : "";
  out.push(partial ? `OVERALL NOT FINAL: ${String(progress.done)} of ${String(progress.planned)} runs done${errNote}` : `OVERALL ${c.overall}${errNote}`);
  return out.join("\n");
}
