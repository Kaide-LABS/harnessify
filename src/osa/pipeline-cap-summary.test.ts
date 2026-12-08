// The build summary's and memory's "stopped because" line for a run that hit the token cap: the cap sentence, never the "on purpose" sentence.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { DriveConfig } from "../domain/driver.ts";
import { ExitCode } from "../domain/errors.ts";
import type { RunResult } from "../dispatch/run-loop.ts";
import { runDrive } from "../dispatch/driver-loop.ts";
import { plainStop } from "./pipeline.ts";

const CAP_MESSAGE = "The run stopped before turn 2: the token cap of 5000 was reached.";
const CAP_SENTENCE = "the token cap of 5000 was reached";
const ON_PURPOSE = "stopped the build on purpose";

function config(dir: string): DriveConfig {
  return {
    repo_dir: dir,
    driver_run_id: randomUUID(),
    starting_phase: 1,
    starting_spec_path: "specs/PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    target_total_phases: 2,
    max_phases: 25,
    executor_providers: ["claude-code", "codex-cli"],
    reviewer_provider: null,
    turn_timeout_ms: 1_800_000,
    build_complete_path: "BUILD_COMPLETE.md",
    chat_log_gitignored: true,
  };
}

function haltedBy(problem: string, stopReason?: string): RunResult {
  return {
    ok: false,
    exitCode: ExitCode.RUN_HALTED,
    turns: [],
    halt: null,
    problems: [problem],
    warnings: [],
    ...(stopReason !== undefined ? { stopReason } : {}),
  };
}

test("plainStop: a token-cap stop with its own reason shows the cap sentence, not the 'on purpose' sentence", () => {
  const line = plainStop([CAP_MESSAGE], ExitCode.RUN_HALTED, CAP_MESSAGE);
  assert.ok(line.includes(CAP_SENTENCE), line);
  assert.ok(!line.includes(ON_PURPOSE), line);
});

test("plainStop: a RUN_HALTED stop without a reason keeps the 'on purpose' sentence", () => {
  assert.match(plainStop([], ExitCode.RUN_HALTED), /stopped the build on purpose/);
});

test("runDrive: a token-cap stop of a phase carries its reason to the build summary's line", async () => {
  const dir = await mkdtemp(`${tmpdir()}/osa-cap-summary-`);
  const driven = await runDrive(config(dir), { runDispatchFn: (async () => haltedBy(CAP_MESSAGE, CAP_MESSAGE)) as never });
  assert.equal(driven.ok, false);
  assert.equal(driven.exitCode, ExitCode.RUN_HALTED);
  assert.equal(driven.stopReason, CAP_MESSAGE);
  const line = plainStop(driven.problems, driven.exitCode, driven.stopReason);
  assert.ok(line.includes(CAP_SENTENCE), line);
  assert.ok(!line.includes(ON_PURPOSE), line);
});
