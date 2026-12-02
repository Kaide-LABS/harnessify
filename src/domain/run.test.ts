// The RunConfig schema's builder_only field: an optional boolean, absent meaning false (builder turns only, no reviewer turn).

import { test } from "node:test";
import assert from "node:assert/strict";
import { RunConfig } from "./run.ts";

const VALID = {
  run_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  repo_dir: "/tmp/fake-repo",
  executor_providers: ["claude-code", "codex-cli"],
  phase: 1,
  spec_path: "PHASE_1_SPEC.md",
  baby_prd_path: "baby_prd.md",
  context_path: "context.md",
};

test("RunConfig accepts builder_only true, false, and absent", () => {
  assert.equal(RunConfig.safeParse({ ...VALID, builder_only: true }).success, true);
  assert.equal(RunConfig.safeParse({ ...VALID, builder_only: false }).success, true);
  assert.equal(RunConfig.safeParse(VALID).success, true);
});

test("RunConfig refuses a non-boolean builder_only", () => {
  for (const builder_only of ["true", 1, 0, null]) {
    assert.equal(RunConfig.safeParse({ ...VALID, builder_only }).success, false, `builder_only ${JSON.stringify(builder_only)} must be refused`);
  }
});

test("RunConfig accepts reviewer_only true, false, and absent, and refuses a non-boolean reviewer_only", () => {
  assert.equal(RunConfig.safeParse({ ...VALID, reviewer_only: true }).success, true);
  assert.equal(RunConfig.safeParse({ ...VALID, reviewer_only: false }).success, true);
  assert.equal(RunConfig.safeParse(VALID).success, true);
  for (const reviewer_only of ["true", 1, null]) {
    assert.equal(RunConfig.safeParse({ ...VALID, reviewer_only }).success, false, `reviewer_only ${JSON.stringify(reviewer_only)} must be refused`);
  }
});

test("RunConfig refuses reviewer_only and builder_only both true, and accepts reviewer_only with builder_only false", () => {
  assert.equal(RunConfig.safeParse({ ...VALID, reviewer_only: true, builder_only: true }).success, false);
  assert.equal(RunConfig.safeParse({ ...VALID, reviewer_only: true, builder_only: false }).success, true);
});
