// Runs the benchmark: for each task and repeat, the sequential build and then the swarm build (interleaved so machine load spreads over both),
// reads each run's record, evaluates the result, and returns the rows.

import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderId } from "../../src/domain/run.ts";
import { compareRuns, renderComparison } from "./compare.ts";
import type { Comparison } from "./compare.ts";
import { runAcceptance, runRepoTests } from "./evaluate.ts";
import { fakeBuild } from "./fake.ts";
import type { FakeProfile } from "./fake.ts";
import { collectRun } from "./measure.ts";
import { realBuild } from "./real.ts";
import type { BenchLayers } from "./real.ts";
import { renderTable } from "./table.ts";
import type { RunRow, TaskDef, Variant } from "./types.ts";

export interface BenchOptions {
  readonly mode: "fake" | "real";
  readonly tasks: readonly TaskDef[];
  readonly repeats: number;
  readonly seed: string;
  readonly fakeProfile: FakeProfile;
  readonly providers: readonly [ProviderId, ProviderId] | null;
  readonly timeoutMs: number;
  /** Real mode only: stages around the build that stay on. Default: none (build layer only). */
  readonly layers?: BenchLayers;
  readonly onProgress?: (line: string) => void;
}

/** The first line of the first non-empty string in `list`, cut to 300 characters, or null. */
function firstProblem(list: unknown): string | null {
  if (!Array.isArray(list)) return null;
  for (const item of list) {
    if (typeof item === "string" && item.trim() !== "") return item.trim().split("\n")[0]?.slice(0, 300) ?? null;
  }
  return null;
}

/**
 * The real cause of a failed real-mode run, from the run folder's cli-result.json, or null when there is none to read. The first line of the report's
 * `problems` (or of the build report's) comes first, because that is why the run stopped; the top-level `error` and stderr often hold only a provider
 * warning (a Kiro pricing note, for one) that says nothing about the failure.
 */
export async function cliResultError(repoDir: string): Promise<string | null> {
  try {
    const runsDir = join(repoDir, ".osa", "runs");
    for (const id of (await readdir(runsDir)).sort().reverse()) {
      try {
        const rec = JSON.parse(await readFile(join(runsDir, id, "cli-result.json"), "utf8")) as { error?: unknown; report?: { problems?: unknown; build?: { problems?: unknown } | null } | null };
        const problem = firstProblem(rec.report?.problems) ?? firstProblem(rec.report?.build?.problems);
        if (problem !== null) return problem;
        if (typeof rec.error === "string" && rec.error.trim() !== "") return rec.error.trim().split("\n")[0]?.slice(0, 300) ?? null;
      } catch {
        continue;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function oneRun(o: BenchOptions, task: TaskDef, variant: Variant, repeat: number): Promise<RunRow> {
  let repoDir = "";
  let error: string | null = null;
  try {
    if (o.mode === "fake") {
      repoDir = await mkdtemp(join(tmpdir(), `osa-bench-${task.id}-${variant}-`));
      await fakeBuild({ task, variant, repeat, profile: o.fakeProfile, seed: o.seed, repoDir });
    } else {
      if (o.providers === null) throw new Error("real mode needs two providers");
      const r = await realBuild(task, variant, o.providers, o.timeoutMs, o.layers);
      repoDir = r.repoDir;
      if (r.exitCode !== 0) {
        const cause = (await cliResultError(r.repoDir)) ?? (r.stderr.trim() === "" ? null : (r.stderr.trim().split("\n").pop() ?? null));
        error = `osa exited ${String(r.exitCode)}${cause === null ? "" : `: ${cause}`}`;
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const collected = repoDir === "" ? null : await collectRun(repoDir);
  if (collected === null && error === null) error = "no measurement record found";
  const checks = repoDir === "" ? [] : ((await runAcceptance(task, repoDir)) ?? []);
  const tests = repoDir === "" ? { pass: 0, fail: 0 } : await runRepoTests(repoDir);
  const row: RunRow = {
    task: task.id,
    variant,
    repeat,
    source: o.mode,
    build_wall_ms: collected?.measured.build_wall_ms ?? null,
    total_wall_ms: collected?.measured.total_wall_ms ?? null,
    tokens: collected?.tokens.tokens ?? null,
    token_source: collected?.tokens.source ?? "none",
    turns: collected?.measured.turns ?? 0,
    parallel_engaged: collected?.measured.parallel_engaged ?? false,
    tests_pass: tests.pass,
    tests_fail: tests.fail,
    checks,
    osa_run_id: collected?.measured.osa_run_id ?? null,
    error,
  };
  // Fake folders are scratch; real ones are kept, so a person can look at what the agents built.
  if (o.mode === "fake" && repoDir !== "") await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  return row;
}

export async function runBench(o: BenchOptions): Promise<RunRow[]> {
  const rows: RunRow[] = [];
  for (let repeat = 0; repeat < o.repeats; repeat++) {
    for (const task of o.tasks) {
      for (const variant of ["sequential", "swarm"] as const) {
        o.onProgress?.(`${task.id} ${variant} run ${String(repeat + 1)}/${String(o.repeats)}`);
        rows.push(await oneRun(o, task, variant, repeat));
      }
    }
  }
  return rows;
}

export interface BenchReport {
  readonly comparison: Comparison;
  readonly markdown: string;
}

export function buildReport(rows: readonly RunRow[], title: string, notes: readonly string[]): BenchReport {
  const comparison = compareRuns(rows);
  const markdown = [`# ${title}`, "", ...notes.map((n) => `- ${n}`), "", "## Runs", "", renderTable(rows), "", "## Comparison against the objectives", "", "```", renderComparison(comparison), "```", ""].join("\n");
  return { comparison, markdown };
}

export async function writeResults(outDir: string, rows: readonly RunRow[], report: BenchReport): Promise<void> {
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, "results.json"), JSON.stringify({ schema_version: 1, rows }, null, 2));
  await writeFile(join(outDir, "results.md"), report.markdown);
}
