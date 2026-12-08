// The per-phase record of `build.reviewDuringSuite` (a resumed phase keeps the value it started with) and the reviewer's wording.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { resolvePhaseReviewDuringSuite, reviewDuringSuitePath } from "./review-during-suite.ts";
import { buildReviewerPrompt, REVIEWER_SCOPED_TESTS_PARALLEL_NOTE, REVIEWER_SUITE_IN_PARALLEL_NOTE } from "../dispatch/prompt.ts";
import type { HandoffRecord } from "../domain/relay.ts";

async function withDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(`${await realpath(tmpdir())}/osa-rds-rec-`);
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const RUN = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

test("a phase that starts with the setting on records it, and keeps it when the setting is turned off before the resume", async () => {
  await withDir(async (dir) => {
    assert.equal(await resolvePhaseReviewDuringSuite(dir, RUN, 2, true), true);
    assert.deepEqual(JSON.parse(await readFile(reviewDuringSuitePath(dir, RUN), "utf8")), { schema_version: 1, phases: { "2": true } });
    assert.equal(await resolvePhaseReviewDuringSuite(dir, RUN, 2, false, true), true, "a resumed phase keeps its own value");
    assert.equal(await resolvePhaseReviewDuringSuite(dir, RUN, 3, false), false, "the next phase takes the current setting");
  });
});

test("a phase already under way with no record started without the setting, even when it is on now", async () => {
  await withDir(async (dir) => {
    assert.equal(await resolvePhaseReviewDuringSuite(dir, RUN, 1, true, true), false);
  });
});

test("the default writes nothing, and a record that cannot be read is treated as absent", async () => {
  await withDir(async (dir) => {
    assert.equal(await resolvePhaseReviewDuringSuite(dir, RUN, 1, false), false);
    assert.equal(existsSync(reviewDuringSuitePath(dir, RUN)), false);
  });
});

const PRIOR: HandoffRecord = {
  schema_version: 1,
  run_id: RUN,
  phase: 1,
  turn_index: 0,
  role: "executor",
  provider: "claude-code",
  model_tier: "high-volume-low-effort",
  started_at: "2026-08-16T10:00:00Z",
  completed_at: "2026-08-16T10:05:00Z",
  repo: { branch: "main", head_before: "a".repeat(40), head_after: "b".repeat(40), commits: ["b".repeat(40)] },
  spec_ref: { path: "PHASE_1_SPEC.md", sha256: "c".repeat(64) },
  artifacts_read: [],
  artifacts_written: [],
  status: "completed",
  work_done: "Implemented foo.",
  next_steps: [],
  open_questions: [],
  halt: null,
};

function reviewer(suiteResult: Parameters<typeof buildReviewerPrompt>[0]["suiteResult"], testScope?: "touched"): string {
  return buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: "baby_prd.md",
    contextRepoRelPath: "context.md",
    priorRecord: PRIOR,
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
    ...(testScope !== undefined ? { testScope } : {}),
    ...(suiteResult !== undefined ? { suiteResult } : {}),
  });
}

test("the parallel wording: the suite is running on this exact state, Harnessify applies it, do not run the whole suite; the rest of the prompt is unchanged", () => {
  const parallel = reviewer({ kind: "running_in_parallel" });
  const none = reviewer(undefined);
  assert.ok(parallel.includes(REVIEWER_SUITE_IN_PARALLEL_NOTE));
  assert.match(REVIEWER_SUITE_IN_PARALLEL_NOTE, /running in parallel on this exact code state/);
  assert.match(REVIEWER_SUITE_IN_PARALLEL_NOTE, /Harnessify will apply its result/);
  assert.match(REVIEWER_SUITE_IN_PARALLEL_NOTE, /Do not run the whole suite yourself/);
  assert.equal(parallel, `${none}\n\n${REVIEWER_SUITE_IN_PARALLEL_NOTE}`, "only the one paragraph is added");
});

test("with the touched scope the reviewer is pointed at the parallel run, not at a result that does not exist yet", () => {
  const out = reviewer({ kind: "running_in_parallel" }, "touched");
  assert.ok(out.includes(REVIEWER_SCOPED_TESTS_PARALLEL_NOTE));
  assert.ok(!out.includes("The full-suite result above"));
});
