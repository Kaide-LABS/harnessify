// Builds the input of the real reviewer prompt builder for one task, as the harness would give it for a one-phase build that is already
// finished by one builder: the spec, the baby PRD and the context file in the repository, the builder's hand-over record, and its diff.
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { HandoffRecord, RELAY_SCHEMA_VERSION } from "../../../src/domain/relay.ts";
import type { BuildReviewerPromptParams } from "../../../src/dispatch/prompt.ts";
import { sha256File } from "../../../src/util/hash.ts";
import type { GitCopy } from "./repo.ts";
import { listTree } from "./repo.ts";
import type { PilotTask } from "./types.ts";

export const SPEC_PATH = "docs/spec.md";
export const BABY_PRD_PATH = "docs/baby_prd.md";
export const CONTEXT_PATH = "docs/context.md";
/** The completion record the reviewer is told to write (the build's last phase). Under docs/, so it never counts as a source change. */
export const COMPLETION_PATH = "docs/completion.md";

export interface PromptInput {
  readonly params: BuildReviewerPromptParams;
  readonly prior: HandoffRecord;
  readonly runId: string;
}

export async function buildPromptInput(task: PilotTask, repoDir: string, git: GitCopy, handoffAbsPath: string): Promise<PromptInput> {
  const runId = randomUUID();
  const tree = await listTree(repoDir);
  const written = [...tree.keys()].filter((p) => p.startsWith("src/") || p.startsWith("test/")).sort();
  const now = new Date().toISOString();
  const prior = HandoffRecord.parse({
    schema_version: RELAY_SCHEMA_VERSION,
    run_id: runId,
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "kiro-cli",
    model_tier: "high-volume-low-effort",
    started_at: now,
    completed_at: now,
    repo: { branch: "main", head_before: git.baseSha, head_after: git.builderSha, commits: [git.builderSha] },
    spec_ref: { path: SPEC_PATH, sha256: await sha256File(join(repoDir, SPEC_PATH)) },
    artifacts_read: [],
    artifacts_written: await Promise.all(written.map(async (path) => ({ path, sha256: await sha256File(join(repoDir, path)) }))),
    status: "completed",
    work_done: `Built "${task.title}" from ${SPEC_PATH}: the modules under src/ and their tests under test/. Every acceptance criterion is implemented and npm test passes.`,
    next_steps: [],
    open_questions: [],
    halt: null,
  });
  const params: BuildReviewerPromptParams = {
    specRepoRelPath: SPEC_PATH,
    handoffAbsPath,
    babyPrdRepoRelPath: BABY_PRD_PATH,
    contextRepoRelPath: CONTEXT_PATH,
    priorRecord: prior,
    diff: git.diff,
    expectedArtifactPath: COMPLETION_PATH,
    isFinalPhase: true,
    retryNote: null,
    assignment: { sole: true, partSplit: false },
  };
  return { params, prior, runId };
}
