// The fake executor: builds a task without any model. It copies the task's reference solution into a fresh folder and writes a synthetic
// measurement record and event log in the same files and formats a real OSA run writes, so the same reader (measure.ts) and the same acceptance
// and test runs are used for fake and real runs. Its timings and token counts are SYNTHETIC (seeded from the task, variant and repeat); they only
// show that the harness works. A fake run says nothing about the swarm.

import { createHash, randomUUID } from "node:crypto";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NOT_OBSERVABLE, MeasurementRecord } from "../../src/osa/measurements.ts";
import type { TaskDef, Variant } from "./types.ts";

export const FAKE_PROFILES = ["typical", "token-heavy", "defect", "no-engage"] as const;
export type FakeProfile = (typeof FAKE_PROFILES)[number];

const BASE = Date.parse("2026-01-01T00:00:00.000Z");
const iso = (ms: number): string => new Date(BASE + ms).toISOString();

/** A number in [0, 1) from the text; the same text gives the same number on every machine. */
export function seeded(text: string): number {
  return createHash("sha256").update(text).digest().readUInt32BE(0) / 2 ** 32;
}

export interface FakeTimes {
  readonly builderMs: readonly [number, number];
  readonly reviewMs: number;
  readonly tokens: number;
}

/** Synthetic times and tokens for one run; paired runs of the same task and repeat share their builder and review times. */
export function fakeTimes(task: TaskDef, repeat: number, seed: string): FakeTimes {
  const j = (k: string): number => seeded(`${seed}|${task.id}|${String(repeat)}|${k}`);
  return {
    builderMs: [60_000 + Math.round(j("a") * 10_000), 60_000 + Math.round(j("b") * 10_000)],
    reviewMs: 40_000 + Math.round(j("r") * 8_000),
    tokens: Math.round(task.estimate.sequentialTokens * (0.9 + j("t") * 0.2)),
  };
}

export interface FakeRunOptions {
  readonly task: TaskDef;
  readonly variant: Variant;
  readonly repeat: number;
  readonly profile: FakeProfile;
  readonly seed: string;
  readonly repoDir: string;
}

/** Fills `repoDir` with the fixture plus the reference solution, and writes the run's record and events. Returns the run id. */
export async function fakeBuild(o: FakeRunOptions): Promise<string> {
  const { task, variant, repoDir, profile } = o;
  await cp(join(task.dir, "fixture"), repoDir, { recursive: true });
  await cp(join(task.dir, "reference"), repoDir, { recursive: true });
  if (variant === "swarm" && profile === "defect") {
    // The swarm "loses" the second part's source file: its acceptance checks fail, the sequential run's pass.
    const lost = task.parts[1]?.files.find((f) => f.startsWith("src/"));
    if (lost !== undefined) await rm(join(repoDir, lost), { force: true });
  }
  const t = fakeTimes(task, o.repeat, o.seed);
  const swarmRuns = variant === "swarm" && profile !== "no-engage";
  const setup = 3_000;
  const combine = 5_000;
  const [wa, wb] = t.builderMs;
  const stagesBefore = 35_000;
  const buildStart = stagesBefore;
  let a: [number, number];
  let b: [number, number];
  let r: [number, number];
  if (swarmRuns) {
    a = [buildStart + setup, buildStart + setup + wa];
    b = [buildStart + setup, buildStart + setup + wb];
    const joined = Math.max(a[1], b[1]) + combine;
    r = [joined, joined + t.reviewMs];
  } else {
    a = [buildStart, buildStart + wa];
    b = [a[1], a[1] + wb];
    r = [b[1], b[1] + t.reviewMs];
  }
  const buildEnd = r[1];
  const tokenFactor = variant === "swarm" ? (profile === "token-heavy" ? 1.4 : 1.05) : 1;
  const tokens = Math.round(t.tokens * tokenFactor);
  const runId = randomUUID();
  const phaseRun = randomUUID();
  const stage = (name: string, from: number, to: number) => ({ stage: name, started_at: iso(from), ended_at: iso(to), wall_ms: to - from, outcome: "ok" as const });
  const turn = (slot: number, archetype: "executor" | "reviewer", provider: string, span: [number, number]) => ({
    phase: 1,
    phase_run_id: phaseRun,
    turn_index: 0,
    slot_index: slot,
    archetype,
    provider,
    state: "completed" as const,
    failure_kind: null,
    started_at: iso(span[0]),
    ended_at: iso(span[1]),
    wall_ms: span[1] - span[0],
  });
  const record = MeasurementRecord.parse({
    schema_version: 1,
    osa_run_id: runId,
    created_at: iso(0),
    updated_at: iso(buildEnd + 3_000),
    starting_commit: null,
    sessions: [{ started_at: iso(0), kind: "new" }],
    environment: null,
    seats: null,
    osa_process: { level: "full", per_phase_full_suite: true, parallel_parts: variant === "swarm" },
    stages: [stage("intake", 0, 5_000), stage("research", 5_000, 15_000), stage("spec", 15_000, stagesBefore), stage("build", buildStart, buildEnd), stage("summary", buildEnd, buildEnd + 3_000)],
    phases: [{ phase: 1, phase_run_id: phaseRun, resumed: false, started_at: iso(buildStart), dispatch_ended_at: iso(buildEnd), dispatch_wall_ms: buildEnd - buildStart, ended_at: iso(buildEnd), wall_ms: buildEnd - buildStart, ok: true, exit_code: 0 }],
    turns: [turn(0, "executor", "codex-cli", a), turn(1, "executor", "claude-code", b), turn(2, "reviewer", "claude-code", r)],
    osa_suite_runs: [],
    agent_test_reports: [],
    agent_reported_test_runs: [],
    not_observable: [...NOT_OBSERVABLE],
  });
  const runDir = join(repoDir, ".osa", "runs", runId);
  await mkdir(runDir, { recursive: true });
  await writeFile(join(runDir, "measurements.json"), JSON.stringify(record, null, 2));
  const event = { schema_version: 1, at: iso(buildEnd), run_id: runId, event: "token_breakdown", data: { scope: "run", total: tokens, reported: { inputTokens: Math.round(tokens * 0.8), outputTokens: Math.round(tokens * 0.2), cacheReadTokens: 0, cacheCreationTokens: 0 } } };
  await writeFile(join(runDir, "events.jsonl"), `${JSON.stringify(event)}\n`);
  return runId;
}
