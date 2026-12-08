// Ported from Harness Anything (https://github.com/AJ-505/harness-anything, MIT, Copyright its authors): the pre-mortem fix phase through the driver. See NOTICE.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { DriveConfig } from "../domain/driver.ts";
import type { RunConfig } from "../domain/run.ts";
import type { RunResult } from "./run-loop.ts";
import { runDrive } from "./driver-loop.ts";
import type { PhaseHookContext, PhaseHookOutcome } from "./driver-loop.ts";
import { nextPhaseSpecPath } from "./artifacts.ts";
import type { PhaseSuiteGate } from "./suite-gate-types.ts";
import { ExitCode } from "../domain/errors.ts";

function config(dir: string): DriveConfig {
  return {
    repo_dir: dir,
    driver_run_id: randomUUID(),
    starting_phase: 1,
    starting_spec_path: "specs/PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    target_total_phases: 1,
    max_phases: 25,
    executor_providers: ["claude-code", "codex-cli"],
    reviewer_provider: null,
    turn_timeout_ms: 1_800_000,
    build_complete_path: "BUILD_COMPLETE.md",
    chat_log_gitignored: true,
  };
}

const ok: RunResult = { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };

function fakeDispatch(dir: string, runs: RunConfig[], result: RunResult = ok) {
  return async (rc: RunConfig): Promise<RunResult> => {
    runs.push(rc);
    await writeFile(`${dir}/BUILD_COMPLETE.md`, "done\n", "utf8");
    return result;
  };
}

function addFixPhaseHook(dir: string, specPath: string) {
  return async (c: PhaseHookContext): Promise<PhaseHookOutcome | undefined> => {
    if (c.phase !== 1) return undefined;
    await rm(`${dir}/BUILD_COMPLETE.md`);
    await mkdir(`${dir}/specs`, { recursive: true });
    await writeFile(`${dir}/${nextPhaseSpecPath(specPath, 1, false)}`, "fix\n", "utf8");
    return { extraPhases: 1 };
  };
}

test("an afterPhase extraPhases outcome adds phase 2, and both phases are dispatched as final phases", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const cfg = config(dir);
  const result = await runDrive(cfg, {
    runDispatchFn: fakeDispatch(dir, runs) as never,
    hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(runs.map((rc) => rc.phase), [1, 2], "phase 2 was dispatched");
  assert.equal(runs[0]?.is_final_phase, true, "phase 1 was the final phase when it ran");
  assert.equal(runs[1]?.is_final_phase, true, "phase 2 is the final phase after the extra phase");
});

test("an extraPhases outcome is ignored when the phase RunResult is not ok: the drive halts and no extra phase is dispatched", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const failed: RunResult = { ok: false, exitCode: 6, turns: [], halt: null, problems: ["continuity failed"], warnings: [] };
  const cfg = config(dir);
  const result = await runDrive(cfg, {
    runDispatchFn: fakeDispatch(dir, runs, failed) as never,
    hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) },
  });
  assert.equal(result.ok, false);
  assert.equal(result.finalStateId, "D1_RUN_ERRORED");
  assert.deepEqual(runs.map((rc) => rc.phase), [1], "phase 2 was never dispatched");
});

// ---- the pre-mortem fix phase and the per-phase test-suite gate (OSA's suite gate, carried into Harnessify) ----------------------------------

/** A dispatch that, like the run loop, asks the suite gate before accepting the phase and stops with TESTS_NOT_PASSED when it does not pass. */
function gatedDispatch(dir: string, runs: RunConfig[]) {
  return async (rc: RunConfig, deps?: { readonly suiteGate?: PhaseSuiteGate }): Promise<RunResult> => {
    runs.push(rc);
    await writeFile(`${dir}/BUILD_COMPLETE.md`, "done\n", "utf8");
    const verdict = await deps?.suiteGate?.verify({ phase: rc.phase, phaseRunId: rc.run_id, point: "acceptance" });
    if (verdict?.kind === "not_passed") return { ok: false, exitCode: ExitCode.TESTS_NOT_PASSED, turns: [], halt: null, problems: [`phase ${String(rc.phase)}: tests did not pass`], warnings: [] };
    return ok;
  };
}

function gateFailingAt(failPhase: number): { gate: PhaseSuiteGate; phases: number[] } {
  const phases: number[] = [];
  const gate: PhaseSuiteGate = {
    verify: async (input) => {
      phases.push(input.phase);
      return input.phase === failPhase
        ? { kind: "not_passed", testedCommit: "abc", result: "failed", entryId: `e${String(input.phase)}`, logPath: null, baseline: "new" }
        : { kind: "passed", testedCommit: "abc", reused: false, entryId: `e${String(input.phase)}`, durationMs: 1 };
    },
  };
  return { gate, phases };
}

test("the suite gate checks the pre-mortem fix phase like any planned phase: a passing fix phase finishes the build", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const cfg = config(dir);
  const { gate, phases } = gateFailingAt(99);
  const result = await runDrive(cfg, { runDispatchFn: gatedDispatch(dir, runs) as never, suiteGate: gate, hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) } });
  assert.equal(result.ok, true);
  assert.deepEqual(runs.map((rc) => rc.phase), [1, 2]);
  assert.deepEqual(phases, [1, 2], "the gate ran for the planned phase and for the fix phase");
});

test("a pre-mortem fix phase whose tests do not pass stops the build with TESTS_NOT_PASSED, and no further phase is added", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const cfg = config(dir);
  const { gate, phases } = gateFailingAt(2);
  const result = await runDrive(cfg, { runDispatchFn: gatedDispatch(dir, runs) as never, suiteGate: gate, hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) } });
  assert.equal(result.ok, false);
  assert.equal(result.exitCode, ExitCode.TESTS_NOT_PASSED);
  assert.deepEqual(runs.map((rc) => rc.phase), [1, 2]);
  assert.deepEqual(phases, [1, 2]);
});

test("a final planned phase whose tests do not pass gets no pre-mortem fix phase: the gate's stop wins", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const cfg = config(dir);
  const { gate } = gateFailingAt(1);
  const result = await runDrive(cfg, { runDispatchFn: gatedDispatch(dir, runs) as never, suiteGate: gate, hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) } });
  assert.equal(result.ok, false);
  assert.equal(result.exitCode, ExitCode.TESTS_NOT_PASSED);
  assert.deepEqual(runs.map((rc) => rc.phase), [1], "the fix phase was never dispatched");
});

test("the test scope the drive is given per phase reaches each phase's run config, and a drive without one leaves it absent", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const cfg = config(dir);
  const asked: number[] = [];
  const result = await runDrive(cfg, {
    runDispatchFn: fakeDispatch(dir, runs) as never,
    hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) },
    // Phase 1 started as "full" and keeps it; the fix phase that follows takes the current setting.
    testScopeFor: (phase) => {
      asked.push(phase);
      return Promise.resolve(phase === 1 ? "full" : "touched");
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(runs.map((rc) => rc.test_scope), ["full", "touched"]);
  assert.deepEqual(asked, [1, 2]);

  const plainDir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const plainRuns: RunConfig[] = [];
  await runDrive(config(plainDir), { runDispatchFn: fakeDispatch(plainDir, plainRuns) as never });
  assert.equal(plainRuns[0]?.test_scope, undefined);
});
