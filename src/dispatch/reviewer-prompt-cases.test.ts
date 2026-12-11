// The reviewer prompts the golden file `golden/reviewer-prompts-standard.json` was made from. Data only: named *.test.ts so the publish build leaves it out
// (the runner reports it as an empty, passing file). The golden text was produced by `buildReviewerPrompt` as it was BEFORE the adversarial review mode
// existed (commit 4ef0f1e), once, from exactly these parameters. Do not regenerate it from the current code: it is the proof that `agents.reviewer.style:
// "standard"` is the old prompt.

import type { HandoffRecord } from "../domain/relay.ts";
import type { BuildReviewerPromptParams } from "./prompt.ts";

const PRIOR: HandoffRecord = {
  schema_version: 1,
  run_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  phase: 1,
  turn_index: 1,
  role: "executor",
  provider: "codex-cli",
  model_tier: "high-volume-low-effort",
  started_at: "2026-08-16T10:00:00Z",
  completed_at: "2026-08-16T10:05:00Z",
  repo: { branch: "main", head_before: "a".repeat(40), head_after: "b".repeat(40), commits: ["b".repeat(40)] },
  spec_ref: { path: "PHASE_1_SPEC.md", sha256: "c".repeat(64) },
  artifacts_read: [],
  artifacts_written: [{ path: "src/foo.ts", sha256: "d".repeat(64) }],
  status: "completed",
  work_done: "Implemented foo.",
  next_steps: ["Implement bar."],
  open_questions: ["Should bar be async?"],
  halt: null,
};

/** The fields every case shares. */
export const BASE_REVIEWER_PARAMS: BuildReviewerPromptParams = {
  specRepoRelPath: "PHASE_1_SPEC.md",
  handoffAbsPath: "/repo/.osa/runs/abc/handoff/1/002-reviewer-claude-code.json",
  babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
  contextRepoRelPath: ".claude/loopr/context.md",
  priorRecord: PRIOR,
  diff: "diff --git a/src/foo.ts b/src/foo.ts\n+export const foo = 1;\n",
  expectedArtifactPath: "PHASE_2_SPEC.md",
  isFinalPhase: false,
  retryNote: null,
};

const PARTS = [
  { letter: "A", files: ["src/a.ts", "src/a.test.ts"] },
  { letter: "B", files: ["src/b.ts"] },
];

/** Every kind of reviewer prompt, by name. */
export const REVIEWER_PROMPT_CASES: Readonly<Record<string, BuildReviewerPromptParams>> = {
  phase_review: BASE_REVIEWER_PARAMS,
  phase_review_final_phase: { ...BASE_REVIEWER_PARAMS, isFinalPhase: true, expectedArtifactPath: "BUILD_COMPLETE.md" },
  phase_review_with_role_instructions_and_retry: { ...BASE_REVIEWER_PARAMS, roleTaskInstructions: "PROJECT ROLE TEXT", retryNote: "RETRY NOTE" },
  phase_review_suite_passed_touched: { ...BASE_REVIEWER_PARAMS, testScope: "touched", suiteResult: { kind: "passed", commit: "e".repeat(40), durationMs: 1500 } },
  phase_review_suite_failed: {
    ...BASE_REVIEWER_PARAMS,
    suiteResult: { kind: "failed", commit: "e".repeat(40), result: "failed", failedTests: ["a test"], baseline: "new", newFailures: ["a test"], rerunNote: null },
  },
  phase_review_suite_in_parallel_touched: { ...BASE_REVIEWER_PARAMS, testScope: "touched", suiteResult: { kind: "running_in_parallel" } },
  phase_review_sole_builder: { ...BASE_REVIEWER_PARAMS, assignment: { sole: true, partSplit: false } },
  phase_review_two_parts_one_next_part: { ...BASE_REVIEWER_PARAMS, assignment: { sole: false, partSplit: true }, nextPhaseShape: { parts: 1, requireFiles: false } },
  phase_review_next_files_required: { ...BASE_REVIEWER_PARAMS, nextPhaseShape: { parts: 2, requireFiles: true } },
  combined_review: { ...BASE_REVIEWER_PARAMS, combinedWork: true, assignment: { sole: false, partSplit: true } },
  combined_review_with_early_review_note: { ...BASE_REVIEWER_PARAMS, combinedWork: true, combinedReviewNote: "EARLY REVIEWS: NOTE" },
  part_reviewer: { ...BASE_REVIEWER_PARAMS, partReviewLetter: "A", partReviewer: PARTS[0] as { letter: string; files: string[] } },
  early_review_of_part: { ...BASE_REVIEWER_PARAMS, partReviewLetter: "B" },
  seam_check_model: { ...BASE_REVIEWER_PARAMS, combinedWork: true, seamCheck: { parts: PARTS } },
  seam_check_deterministic: { ...BASE_REVIEWER_PARAMS, combinedWork: true, seamCheck: { parts: PARTS, verified: ["the suite passed on the merge", "each part changed only its declared files"] } },
};
