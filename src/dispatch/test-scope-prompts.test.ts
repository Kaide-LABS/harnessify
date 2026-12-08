// `build.testScope`: with "touched" a builder or fix turn is told to run only the tests for the files it changed and the reviewer is told the suite result is
// the real check; with "full" (or no value) every prompt is worded exactly as before.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { HandoffRecord } from "../domain/relay.ts";
import type { TestScope } from "../domain/run.ts";
import { initialExecutorContext } from "../osa/step14.ts";
import { buildFixPhaseSpec } from "../premortem/premortem.ts";
import {
  buildExecutorPrompt,
  buildProtocolInstructions,
  buildReviewerPrompt,
  REVIEWER_SCOPED_TESTS_NOTE,
  REVIEWER_SCOPED_TESTS_NO_SUITE_NOTE,
  TOUCHED_TEST_SENTENCE,
  type BuilderAssignment,
} from "./prompt.ts";
import { buildFixNote } from "./run-loop.ts";

const PRIOR: HandoffRecord = {
  schema_version: 1,
  run_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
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

const DEFAULT_SENTENCE = "Run the tests relevant to the files you changed, and the tests of code that depends on those files where you can tell. OSA runs the project's full test suite itself before the review, so do not run it repeatedly.";

function builder(scope: TestScope | undefined, assignment: BuilderAssignment = { position: "first", partSplit: true }): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: "baby_prd.md",
    contextRepoRelPath: "context.md",
    priorRecord: null,
    retryNote: null,
    builder: assignment,
    ...(scope !== undefined ? { testScope: scope } : {}),
  });
}

function reviewer(scope: TestScope | undefined, withSuite: boolean): string {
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
    ...(scope !== undefined ? { testScope: scope } : {}),
    ...(withSuite ? { suiteResult: { kind: "passed" as const, commit: "b".repeat(40), durationMs: 1000 } } : {}),
  });
}

test("touched: a builder is told to run only the tests for the files it changed, never the whole suite, and to report them", () => {
  const out = builder("touched");
  assert.ok(out.includes(TOUCHED_TEST_SENTENCE));
  assert.match(out, /only the test files that cover the files you changed \(new or edited tests first\)/);
  assert.match(out, /never the whole test suite/);
  assert.match(out, /Harnessify runs the full suite once, after the phase/);
  assert.match(out, /say which tests you ran and the result/);
  assert.ok(!out.includes(DEFAULT_SENTENCE), "the earlier test sentence is replaced");
  assert.match(out, /run the tests and checks it names for it \(only the tests that cover the files you changed, never the whole suite\)\./);
});

test("full and no value: a builder prompt is exactly the earlier wording", () => {
  const without = builder(undefined);
  assert.equal(builder("full"), without);
  assert.ok(without.includes(DEFAULT_SENTENCE));
  assert.ok(!without.includes("Harnessify runs the full suite once"));
  assert.ok(!without.includes("never the whole suite"));
});

test("touched changes nothing else in a builder prompt: removing the test sentences leaves the same text", () => {
  const strip = (s: string) => s.replace(TOUCHED_TEST_SENTENCE, "<T>").replace(DEFAULT_SENTENCE, "<T>").replace(" (only the tests that cover the files you changed, never the whole suite)", "");
  for (const assignment of [
    { position: "first", partSplit: true },
    { position: "second", partSplit: true },
    { position: "first", partSplit: false, sole: true },
    { position: "first", partSplit: true, part: { letter: "A", files: ["src/a.ts"], secondPass: "never" } },
  ] as const) {
    assert.equal(strip(builder("touched", assignment)), strip(builder("full", assignment)));
  }
});

test("every kind of builder turn follows the setting: second turn, light sole builder, part worktree (both second-pass modes)", () => {
  const assignments: BuilderAssignment[] = [
    { position: "second", partSplit: true },
    { position: "first", partSplit: false, sole: true },
    { position: "first", partSplit: true, part: { letter: "B", files: ["src/b.ts"], secondPass: "never" } },
    { position: "second", partSplit: true, part: { letter: "B", files: ["src/b.ts"], secondPass: "always" } },
  ];
  for (const assignment of assignments) {
    assert.ok(builder("touched", assignment).includes(TOUCHED_TEST_SENTENCE), JSON.stringify(assignment));
    assert.ok(builder("full", assignment).includes(DEFAULT_SENTENCE), JSON.stringify(assignment));
  }
});

test("a reviewer's protocol text keeps the earlier test sentence whatever the scope", () => {
  const common = { handoffAbsPath: "/h.json", specRepoRelPath: "S.md", babyPrdRepoRelPath: "b.md", contextRepoRelPath: "c.md" };
  const touched = buildProtocolInstructions({ ...common, role: "reviewer", testScope: "touched" });
  assert.equal(touched, buildProtocolInstructions({ ...common, role: "reviewer" }));
  assert.ok(touched.includes(DEFAULT_SENTENCE));
});

test("touched: the reviewer is told the builders ran only scoped tests and that the suite verdict is the real check", () => {
  const out = reviewer("touched", true);
  assert.ok(out.includes(REVIEWER_SCOPED_TESTS_NOTE));
  assert.match(out, /real check of the tests/);
  assert.ok(out.indexOf("OSA ran the project's test command") < out.indexOf(REVIEWER_SCOPED_TESTS_NOTE), "the note follows the suite verdict");
});

test("touched with no suite gate: the note says there is no full-suite result", () => {
  const out = reviewer("touched", false);
  assert.ok(out.includes(REVIEWER_SCOPED_TESTS_NO_SUITE_NOTE));
  assert.ok(!out.includes(REVIEWER_SCOPED_TESTS_NOTE));
});

test("full and no value: the reviewer prompt has no scope note", () => {
  for (const scope of ["full", undefined] as const) {
    const out = reviewer(scope, true);
    assert.ok(!out.includes(REVIEWER_SCOPED_TESTS_NOTE));
    assert.ok(!out.includes(REVIEWER_SCOPED_TESTS_NO_SUITE_NOTE));
  }
  assert.equal(reviewer("full", true), reviewer(undefined, true));
});

test("the fix note follows the setting", () => {
  const verdict = { kind: "not_passed" as const, result: "failed", testedCommit: "abc", logPath: "/log" } as unknown as Parameters<typeof buildFixNote>[0];
  const earlier = buildFixNote(verdict);
  assert.equal(buildFixNote(verdict, "full"), earlier);
  assert.match(earlier, /Fix the cause, run the relevant tests, and commit\. Do not change the test command/);
  const touched = buildFixNote(verdict, "touched");
  assert.match(touched, /run only the test files that cover the files you change \(never the whole suite: Harnessify runs the full suite again after your fix\), and commit\. Do not change the test command/);
});

test("the context file's testing rule and the pre-mortem fix phase follow the setting", () => {
  assert.match(initialExecutorContext("", "touched"), /never the whole test suite/);
  assert.equal(initialExecutorContext("", "full"), initialExecutorContext(""));
  assert.ok(!initialExecutorContext("").includes("never the whole test suite"));
  const finding = [] as const;
  assert.match(buildFixPhaseSpec(3, finding, "touched"), /run only the test files that cover the files you changed \(not the whole suite/);
  assert.match(buildFixPhaseSpec(3, finding, "full"), /run the whole suite, and fix anything Part A missed/);
  assert.equal(buildFixPhaseSpec(3, finding, "full"), buildFixPhaseSpec(3, finding));
});
