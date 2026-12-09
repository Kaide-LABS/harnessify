// Implements PHASE_3_SPEC.md §1.1 -- prompt.test.ts
// Covers §8 acceptance criteria #25, #26.

import { test } from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { FORBIDDEN_RELAY_KEY_PATTERN, RELAY_SCHEMA_VERSION } from "../domain/relay.ts";
import type { HandoffRecord } from "../domain/relay.ts";
import { getRole } from "../domain/roles.ts";
import { PROVIDER_IDS } from "../domain/run.ts";
import { MODEL_TIERS } from "../domain/tiers.ts";
import {
  buildArtifactProductionInstructions,
  buildExecutorPrompt,
  type BuilderAssignment,
  buildHandoffContext,
  buildProtocolInstructions,
  buildReviewerPrompt,
  sanitizeProjectRolePrompt,
  specHasPartSplit,
} from "./prompt.ts";
import { COMMIT_RULE_LINE, ONE_BUILDER_RULE_LINE, TWO_AGENT_RULE_LINE } from "./turn-rules-lines.ts";

const HANDOFF_RECORD_FIELD_NAMES = [
  "schema_version",
  "run_id",
  "phase",
  "turn_index",
  "role",
  "provider",
  "model_tier",
  "started_at",
  "completed_at",
  "repo",
  "spec_ref",
  "artifacts_read",
  "artifacts_written",
  "status",
  "work_done",
  "next_steps",
  "open_questions",
  "halt",
];

function priorRecord(overrides: Partial<HandoffRecord> = {}): HandoffRecord {
  return {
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
    artifacts_written: [{ path: "src/foo.ts", sha256: "d".repeat(64) }],
    status: "completed",
    work_done: "Implemented foo.",
    next_steps: ["Implement bar."],
    open_questions: ["Should bar be async?"],
    halt: null,
    ...overrides,
  };
}

test("buildProtocolInstructions contains every mandatory-content item, tested individually", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/.osa/runs/abc/handoff/1/000-executor-claude-code.json",
    role: "executor",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });

  // 1. the literal handoffAbsPath
  assert.ok(out.includes("/repo/.osa/runs/abc/handoff/1/000-executor-claude-code.json"));
  // 2. every one of the eighteen HandoffRecord top-level field names
  for (const field of HANDOFF_RECORD_FIELD_NAMES) {
    assert.ok(out.includes(field), `expected protocol instructions to mention field "${field}"`);
  }
  // 3. factual-only statement citing PRD §6.4 by name
  assert.ok(out.includes("factual"));
  assert.ok(out.includes("PRD §6.4"));
  // 4. advisory-only / overwritten statement
  assert.ok(out.includes("advisory only"));
  assert.ok(out.includes("overwrites"));
  // 5. honest-halt statement
  assert.ok(out.includes('"blocked"'));
  assert.ok(out.includes('"halted"'));
  assert.ok(out.includes('"completed"'));
  // 6. the literal specRepoRelPath
  assert.ok(out.includes("PHASE_2_SPEC.md"));
  // 7. the literal babyPrdRepoRelPath (PHASE_4_SPEC.md §6.2, new)
  assert.ok(out.includes(".claude/loopr/baby_prd.md"));
  // 8. the literal contextRepoRelPath (PHASE_4_SPEC.md §6.2, new)
  assert.ok(out.includes(".claude/loopr/context.md"));
});

test("buildProtocolInstructions tells the turn to record every one of the three required loopr artifacts -- the phase spec included -- in artifacts_read", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/.osa/runs/abc/handoff/1/000-executor-claude-code.json",
    role: "executor",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });

  // Regression: a live dispatched turn genuinely read all three artifacts, but recorded only
  // baby_prd.md and context.md in artifacts_read -- the two whose sentences asked for it. The
  // phase-spec sentence said only "read it and do the work", so assertLooprArtifactsReferenced()
  // (PRD §2 AC3) refused the turn on the missing spec_path. Every "read this artifact" instruction
  // must now carry the recording requirement, checked the same way for all three.
  for (const artifactPath of ["PHASE_2_SPEC.md", ".claude/loopr/baby_prd.md", ".claude/loopr/context.md"]) {
    const instruction = out
      .split("\n")
      .find((line) => line.startsWith("Read ") && line.includes(`"${artifactPath}"`));
    assert.ok(instruction !== undefined, `expected a "Read ..." instruction naming "${artifactPath}"`);
    assert.ok(
      instruction.includes("record it in artifacts_read"),
      `expected the "Read ..." instruction for "${artifactPath}" to require recording it in artifacts_read, got: ${instruction}`,
    );
  }

  // The phase spec's own sentence still carries the do-the-work mandate it always had.
  assert.ok(out.includes('Read the phase spec at repo-relative path "PHASE_2_SPEC.md", do the work it describes, and record it in artifacts_read.'));

  // Regression: a Codex executor turn, told three times to record the phase spec in artifacts_read, twice wrote a record with the spec in spec_ref
  // and only the baby PRD and context file in artifacts_read, and was refused (AC3). The field's own description now says artifacts_read must
  // not be empty, must list all three files, and that spec_ref does not count as having read the spec.
  const field = out.split("\n").find((line) => line.startsWith("- artifacts_read, artifacts_written:"));
  assert.ok(field !== undefined, "expected the artifacts_read field description");
  assert.ok(field.includes("artifacts_read must NOT be"), field);
  assert.ok(field.includes("the phase spec, the baby PRD and the context file"), field);
  assert.ok(field.includes("spec_ref names the phase spec but does not count as having read it"), field);
});

test("buildProtocolInstructions states schema_version's exact value shape: the bare integer, never a version string", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/.osa/runs/abc/handoff/1/000-executor-claude-code.json",
    role: "executor",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });

  // Regression: a live dispatched turn wrote `"schema_version": "1.0"` -- a plausible semver-style
  // string -- because the prompt listed the field by name only. The prompt must now state the
  // required literal, and must name the wrong-but-plausible forms explicitly.
  assert.equal(RELAY_SCHEMA_VERSION, 1);
  assert.ok(out.includes(`- schema_version: the bare JSON integer ${String(RELAY_SCHEMA_VERSION)}`));
  assert.ok(out.includes("no quotes, no decimal point"));
  assert.ok(out.includes("not a semver string"));
  assert.ok(out.includes('"1.0"'));
  assert.ok(out.includes(`the quoted string "${String(RELAY_SCHEMA_VERSION)}" are all rejected outright`));
});

test("buildProtocolInstructions annotates every HandoffRecord field with a value shape, not just a name", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/.osa/runs/abc/handoff/1/000-executor-claude-code.json",
    role: "reviewer",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });

  // Every one of the eighteen fields appears as an annotated bullet with a non-empty description,
  // never as a bare name in a comma-joined list.
  for (const field of HANDOFF_RECORD_FIELD_NAMES) {
    const match = new RegExp(`^- (?:[a-z_]+, )*${field}(?:, [a-z_]+)*: \\S`, "m").exec(out);
    assert.ok(match !== null, `expected an annotated value-shape line for field "${field}"`);
  }

  // The enum-valued fields show their literal admissible values, taken from the canonical schemas.
  for (const provider of PROVIDER_IDS) {
    assert.ok(out.includes(`"${provider}"`), `expected provider value "${provider}" to be shown`);
  }
  for (const tier of MODEL_TIERS) {
    assert.ok(out.includes(`"${tier}"`), `expected model_tier value "${tier}" to be shown`);
  }
  assert.ok(out.includes('- status: exactly one of "completed", "blocked", "halted".'));
  // The plain-number fields say "bare integer" rather than leaving quoting to guesswork.
  assert.ok(out.includes("- phase: a bare integer >= 1 (no quotes)."));
  assert.ok(out.includes("- turn_index: a bare integer >= 0 (no quotes)."));
  // role is stated concretely for the turn being dispatched.
  assert.ok(out.includes('For this turn it is "reviewer".'));
});

test("buildProtocolInstructions requires the turn to really perform a git commit, in terms that cannot be read as optional", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/.osa/runs/abc/handoff/1/000-executor-claude-code.json",
    role: "executor",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });

  // Regression: a live dispatched turn did the phase's real work and reported status "completed"
  // without ever running git add/git commit -- a plausible reading of the advisory-fields note as
  // "git is optional". Ground-truth reconciliation refused it on R3. The prompt must state the
  // action as mandatory, in its own right, and name R3's consequence in plain language.
  const commitMandate = out.split("\n").filter((line) => /\bmust\b/.test(line) && /\bcommit\b/.test(line));
  assert.ok(commitMandate.length >= 1, "expected at least one line stating the commit as a must");
  assert.ok(out.includes("You must commit your work to git before your turn ends."));
  assert.ok(out.includes("git add"));
  assert.ok(out.includes("git commit"));
  assert.ok(out.includes("at least one new commit"));
  // R3's actual consequence, stated as a mechanical refusal rather than a schema detail.
  assert.ok(out.includes("mechanically refuses the entire turn"));
  assert.ok(out.includes('status: "completed" with no new commit'));
  // Uncommitted work is explicitly disqualified -- the exact state the live turn ended in.
  assert.ok(out.includes("Work left uncommitted in the working tree does not count"));
});

test("buildProtocolInstructions keeps the commit requirement separate from, and bounds, the advisory-fields note", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/handoff.json",
    role: "executor",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });
  const lines = out.split("\n");

  const advisoryIndex = lines.findIndex((line) => line.includes("advisory only"));
  const mandateIndex = lines.findIndex((line) => line.includes("You must commit your work to git"));
  assert.ok(advisoryIndex >= 0);
  assert.ok(mandateIndex >= 0);
  // Two distinct statements, not one blended sentence, and the mandate is stated first so the
  // advisory note reads as a bounded exception to it rather than as a licence.
  assert.notEqual(advisoryIndex, mandateIndex);
  assert.ok(mandateIndex < advisoryIndex);

  // The advisory statement bounds itself in place: it is about those two fields' values only.
  const advisoryLine = lines[advisoryIndex] ?? "";
  assert.ok(advisoryLine.includes("does not make committing optional"));
  assert.ok(advisoryLine.includes("accuracy of those two fields' values"));
});

test("buildProtocolInstructions tells every role the session is headless: write the record, never background a command and stop to wait (found by two self-built runs that ended 'waiting on the background test run' with no record)", () => {
  for (const role of ["executor", "reviewer"] as const) {
    const out = buildProtocolInstructions({
      handoffAbsPath: "/repo/handoff.json",
      role,
      specRepoRelPath: "PHASE_2_SPEC.md",
      babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
      contextRepoRelPath: ".claude/loopr/context.md",
    });
    assert.ok(out.includes("Your turn is not finished until the hand-over record exists"), role);
    assert.ok(out.includes("never start a command in the background and then end your turn to wait for it"), role);
    assert.ok(out.indexOf("Your turn is not finished") < out.indexOf("You must commit your work to git"), "stated before the commit mandate");
  }
});

test("buildProtocolInstructions pairs the commit requirement with the neutral-commit-message constraint (I4)", () => {
  const out = buildProtocolInstructions({
    handoffAbsPath: "/repo/handoff.json",
    role: "reviewer",
    specRepoRelPath: "PHASE_2_SPEC.md",
    babyPrdRepoRelPath: ".claude/loopr/baby_prd.md",
    contextRepoRelPath: ".claude/loopr/context.md",
  });

  // Now that every turn is told to commit, an attribution trailer in that commit would be a hard
  // BoundaryViolationError with no retry -- strictly worse than the retryable R3 refusal it
  // replaces. The prompt states the constraint alongside the requirement.
  assert.ok(out.includes("Keep the commit message neutral and factual"));
  assert.ok(out.includes("AI-attribution or model-generation trailer"));
  assert.ok(out.includes("fails the whole run outright as a boundary violation"));
});

test("buildHandoffContext renders only the allow-listed fields, never a raw JSON dump", () => {
  const out = buildHandoffContext(priorRecord());
  assert.ok(out.includes("Implemented foo."));
  assert.ok(out.includes("Implement bar."));
  assert.ok(out.includes("Should bar be async?"));
  assert.ok(out.includes("src/foo.ts"));
  assert.ok(out.includes("completed"));
  assert.ok(out.includes("PHASE_1_SPEC.md"));
  // Not a raw JSON dump: schema_version/run_id/turn_index/role/provider/model_tier/started_at/
  // completed_at/repo (git ground truth)/artifacts_read are not allow-listed and must not leak.
  assert.ok(!out.includes("schema_version"));
  assert.ok(!out.includes("run_id"));
  assert.ok(!out.includes("model_tier"));
});

const BABY_PRD_REPO_REL_PATH = ".claude/loopr/baby_prd.md";
const CONTEXT_REPO_REL_PATH = ".claude/loopr/context.md";

test("buildHandoffContext tells the receiving turn to read the prior turn's artifacts back and record them in artifacts_read", () => {
  // Regression: a live cross-provider handoff (Claude Code turn 0 wrote wordcount.mjs and
  // wordcount.test.mjs; Codex CLI turn 1 demonstrably read and extended both) was refused as
  // IGNORED (failed: C5_ARTIFACT_ATTESTATION), twice, because the receiving turn's artifacts_read
  // listed only the three loopr artifacts. artifacts_written was rendered as informational context
  // and nothing ever stated the required action. checkC5ArtifactAttestation() (PRD §2 AC1/AC3) is
  // the mechanical proof of genuine continuation, so the prompt must ask for exactly what it reads.
  const out = buildHandoffContext(
    priorRecord({
      artifacts_written: [
        { path: "wordcount.mjs", sha256: "e".repeat(64) },
        { path: "wordcount.test.mjs", sha256: "f".repeat(64) },
      ],
    }),
  );

  // The paths themselves are still rendered, as they always were.
  assert.ok(out.includes("  - wordcount.mjs (sha256 " + "e".repeat(64) + ")"));
  assert.ok(out.includes("  - wordcount.test.mjs (sha256 " + "f".repeat(64) + ")"));

  // ...and now the action they imply is stated outright, as a must, naming artifacts_read.
  const mandate = out
    .split("\n")
    .filter((line) => /\bmust\b/.test(line) && line.includes("artifacts_read"));
  assert.ok(mandate.length >= 1, "expected at least one line stating the artifacts_read recording as a must");
  assert.ok(out.includes("You must genuinely open and read every file listed under artifacts_written above"));
  assert.ok(out.includes("record every one of those paths, with its SHA-256, in your own record's artifacts_read array"));
  // C5's actual consequence, in plain language rather than as a check id.
  assert.ok(out.includes("every artifact the prior turn wrote was genuinely read back by this turn"));
  assert.ok(out.includes("refuses the entire turn"));
  // The exact failure mode observed live: read the file, said so in work_done, never listed it.
  assert.ok(out.includes("the path has to be in artifacts_read"));

  // The instruction appears after the list it refers to, so "listed above" actually resolves.
  const lines = out.split("\n");
  const lastArtifactIndex = lines.findIndex((line) => line.includes("wordcount.test.mjs (sha256"));
  const instructionIndex = lines.findIndex((line) => line.includes("You must genuinely open and read every file"));
  assert.ok(lastArtifactIndex >= 0);
  assert.ok(instructionIndex > lastArtifactIndex);
});

test("the read-back instruction is omitted when the prior turn wrote nothing, and absent entirely from a first turn", () => {
  // Nothing to read back: the instruction would be pure noise, and C5 is vacuously satisfied.
  const empty = buildHandoffContext(priorRecord({ artifacts_written: [] }));
  assert.ok(!empty.includes("artifacts_read"));
  assert.ok(!empty.includes("You must genuinely open and read every file"));

  // A first executor turn (priorRecord: null) never gets buildHandoffContext at all, so it never
  // sees a read-back instruction for artifacts that do not exist.
  const first = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
  });
  assert.ok(!first.includes("You must genuinely open and read every file listed under artifacts_written above"));
  assert.ok(!first.includes("every artifact the prior turn wrote was genuinely read back by this turn"));
});

test("both C5-subject turns receive the read-back instruction -- the second executor turn and the reviewer alike", () => {
  // verifyContinuation() runs over every consecutive pair, executor->reviewer included
  // (src/dispatch/run-loop.ts), so the reviewer is bound by C5 identically. buildHandoffContext is
  // shared by both prompt builders, so one placement covers both paths.
  const second = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    retryNote: null,
  });
  const reviewer = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });

  for (const out of [second, reviewer]) {
    assert.ok(out.includes("You must genuinely open and read every file listed under artifacts_written above"));
    assert.ok(out.includes("record every one of those paths, with its SHA-256, in your own record's artifacts_read array"));
    assert.ok(out.includes("refuses the entire turn"));
    // And the prior turn's real artifact path is right there above it.
    assert.ok(out.includes("src/foo.ts"));
  }
});

test("both dispatched roles receive the commit requirement -- buildProtocolInstructions is shared, so one statement binds executor and reviewer alike", () => {
  const executorOut = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
  });
  const reviewerOut = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });

  for (const out of [executorOut, reviewerOut]) {
    assert.ok(out.includes("You must commit your work to git before your turn ends."));
    assert.ok(out.includes("mechanically refuses the entire turn"));
    assert.ok(out.includes("Keep the commit message neutral and factual"));
  }

  // And the reviewer is told, at the point it is handed its own artifact path, that the artifact
  // itself belongs in that commit -- the one file a reviewer turn is most likely to leave untracked.
  assert.ok(reviewerOut.includes('Commit "PHASE_2_SPEC.md", along with every other file you changed this turn'));
  assert.ok(buildArtifactProductionInstructions("PHASE_5_SPEC.md", false).includes('Commit "PHASE_5_SPEC.md"'));
});

test("buildExecutorPrompt omits handoff context on the first turn (priorRecord: null) and includes it on the second", () => {
  const first = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
  });
  assert.ok(!first.includes("Implemented foo."));

  const second = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    retryNote: null,
  });
  assert.ok(second.includes("Implemented foo."));
});

test("buildExecutorPrompt appends retryNote when non-null", () => {
  const out = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: "RETRY: fix C3_NO_REVERT.",
  });
  assert.ok(out.includes("RETRY: fix C3_NO_REVERT."));
});

test("buildReviewerPrompt contains the spec path, the real diff text, and the prior record's allow-listed fields, and introduces no forbidden key name", () => {
  const diff = "diff --git a/foo.ts b/foo.ts\n+added a line\n";
  const out = buildReviewerPrompt({
    specRepoRelPath: "PHASE_2_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff,
    expectedArtifactPath: "PHASE_3_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });
  assert.ok(out.includes("PHASE_2_SPEC.md"));
  assert.ok(out.includes(diff));
  assert.ok(out.includes("Implemented foo."));

  // buildHandoffContext's own "key: value" style labels never introduce a forbidden key name.
  // (Its own protocol-instruction prose legitimately *mentions* "reasoning"/"transcript" etc. as
  // English words while explaining the isolation rule to the agent -- that is not the same as
  // introducing one of those names as a payload key, which is what §6.2 item 26 actually guards
  // against. The allow-listed field *values* themselves came from an already-validated
  // HandoffRecord, which cannot contain such a key by construction -- assertNoTranscriptFields
  // already rejected it before this record was ever accepted.)
  const contextOnly = buildHandoffContext(priorRecord());
  const keyLabels = [...contextOnly.matchAll(/^([a-zA-Z_]+):/gm)].map((m) => m[1] ?? "");
  for (const label of keyLabels) {
    assert.equal(FORBIDDEN_RELAY_KEY_PATTERN.test(label), false, `key label "${label}" must not match the isolation denylist`);
  }
});

test("buildReviewerPrompt says it reviews combined work only when combinedWork is set, and the default prompt is unchanged", () => {
  const params = {
    specRepoRelPath: "PHASE_2_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff --git a/foo.ts b/foo.ts\n+added a line\n",
    expectedArtifactPath: "PHASE_3_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  };
  const sentence = "COMBINED work of several parts";
  const defaultPrompt = buildReviewerPrompt(params);
  assert.equal(defaultPrompt.includes(sentence), false);
  assert.equal(buildReviewerPrompt({ ...params, combinedWork: false }), defaultPrompt);
  const combined = buildReviewerPrompt({ ...params, combinedWork: true });
  assert.equal(combined.includes(sentence), true);
  assert.equal(combined.replace(/\n\n[^\n]*COMBINED work of several parts[^\n]*/, ""), defaultPrompt);
});

test("buildReviewerPrompt truncates a very large diff rather than embedding it unboundedly", () => {
  const hugeDiff = "x".repeat(50_000);
  const out = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: hugeDiff,
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });
  assert.ok(out.length < hugeDiff.length);
  assert.ok(out.includes("truncated"));
});

test("buildReviewerPrompt appends retryNote when non-null", () => {
  const out = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: "RETRY: address C4_SPEC_CONTINUITY.",
  });
  assert.ok(out.includes("RETRY: address C4_SPEC_CONTINUITY."));
});

// -------------------------------------------------------------------------------------------
// PHASE_4_SPEC.md §6.2 -- buildArtifactProductionInstructions() and its reviewer-only wiring
// (§8 acceptance criteria #25, #26)
// -------------------------------------------------------------------------------------------

test("buildArtifactProductionInstructions contains the literal expectedArtifactPath and branches on isFinalPhase", () => {
  const nonFinal = buildArtifactProductionInstructions("PHASE_5_SPEC.md", false);
  assert.ok(nonFinal.includes("PHASE_5_SPEC.md"));
  assert.ok(nonFinal.includes("technical blueprint"));
  assert.ok(!nonFinal.includes("completion record"));

  const final = buildArtifactProductionInstructions("BUILD_COMPLETE.md", true);
  assert.ok(final.includes("BUILD_COMPLETE.md"));
  assert.ok(final.includes("completion record"));
  assert.ok(!final.includes("technical blueprint"));
});

test("buildReviewerPrompt's output contains the literal expectedArtifactPath and the isFinalPhase-branched framing, for both branches", () => {
  const nonFinal = buildReviewerPrompt({
    specRepoRelPath: "PHASE_4_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_5_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });
  assert.ok(nonFinal.includes("PHASE_5_SPEC.md"));
  assert.ok(nonFinal.includes("technical blueprint"));

  const final = buildReviewerPrompt({
    specRepoRelPath: "PHASE_5_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "BUILD_COMPLETE.md",
    isFinalPhase: true,
    retryNote: null,
  });
  assert.ok(final.includes("BUILD_COMPLETE.md"));
  assert.ok(final.includes("completion record"));
});

// -------------------------------------------------------------------------------------------
// sanitizeProjectRolePrompt() and its roleTaskInstructions wiring into buildExecutorPrompt()/
// buildReviewerPrompt() -- dispatching a target build's own customized loopr Step 11/12 prompt
// (RunConfig.executor_prompt_path/reviewer_prompt_path) across either provider.
// -------------------------------------------------------------------------------------------

const LOOPR_STEP11_FIXTURE = [
  "---",
  "name: loopr-step11",
  "description: Runs this project's customized step11 prompt.",
  "model: sonnet",
  "effort: low",
  "---",
  "",
  "STEP 11 PROMPT",
  "# STEP 11 -- PHASE BUILD EXECUTION -- some-project",
  "",
  "Run in Claude Code. Working directory: some-project root.",
  "",
  "## ROLE",
  "Act as the Lead Execution Engineer for some-project.",
].join("\n");

test("sanitizeProjectRolePrompt strips a leading YAML frontmatter block and preserves the body verbatim", () => {
  const out = sanitizeProjectRolePrompt(LOOPR_STEP11_FIXTURE);
  assert.ok(!out.includes("name: loopr-step11"));
  assert.ok(!out.includes("model: sonnet"));
  assert.ok(!out.includes("effort: low"));
  assert.ok(out.includes("# STEP 11 -- PHASE BUILD EXECUTION -- some-project"));
  assert.ok(out.includes("Act as the Lead Execution Engineer for some-project."));
});

test("sanitizeProjectRolePrompt neutralizes single-provider environment phrasing with a notice, rather than editing the body", () => {
  const out = sanitizeProjectRolePrompt(LOOPR_STEP11_FIXTURE);
  // The body's own "Run in Claude Code" line is left completely intact -- the fix is a notice
  // ahead of it, not surgery on the customized content itself.
  assert.ok(out.includes("Run in Claude Code. Working directory: some-project root."));
  assert.ok(out.includes("not a constraint on this dispatch"));
  assert.ok(out.includes("OSA's own protocol instructions"));
  // The notice appears before the body, so it frames the reader's expectations up front.
  const noticeIndex = out.indexOf("not a constraint on this dispatch");
  const bodyIndex = out.indexOf("# STEP 11 -- PHASE BUILD EXECUTION");
  assert.ok(noticeIndex >= 0 && bodyIndex >= 0 && noticeIndex < bodyIndex);
});

test("sanitizeProjectRolePrompt leaves content with no frontmatter block untouched aside from the prepended notice", () => {
  const noFrontmatter = "## ROLE\nAct as reviewer.";
  const out = sanitizeProjectRolePrompt(noFrontmatter);
  assert.ok(out.includes("## ROLE\nAct as reviewer."));
  assert.ok(out.includes("not a constraint on this dispatch"));
});

test("buildExecutorPrompt places roleTaskInstructions after the role profile and before the protocol instructions, and omits it entirely when absent", () => {
  const withInstructions = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
    roleTaskInstructions: "CUSTOM STEP 11 METHODOLOGY MARKER",
  });
  assert.ok(withInstructions.includes("CUSTOM STEP 11 METHODOLOGY MARKER"));
  const profileIndex = withInstructions.indexOf(getRole("executor").profileSummary);
  const instructionsIndex = withInstructions.indexOf("CUSTOM STEP 11 METHODOLOGY MARKER");
  const protocolIndex = withInstructions.indexOf("You are participating in an OSA dispatched");
  assert.ok(profileIndex >= 0 && instructionsIndex >= 0 && protocolIndex >= 0);
  assert.ok(profileIndex < instructionsIndex);
  assert.ok(instructionsIndex < protocolIndex);

  const withoutField = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
  });
  assert.ok(!withoutField.includes("CUSTOM STEP 11 METHODOLOGY MARKER"));

  const withNull = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
    roleTaskInstructions: null,
  });
  assert.equal(withNull, withoutField);
});

test("buildReviewerPrompt places roleTaskInstructions after the role profile and before the protocol instructions, and omits it entirely when absent", () => {
  const withInstructions = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
    roleTaskInstructions: "CUSTOM STEP 12 METHODOLOGY MARKER",
  });
  assert.ok(withInstructions.includes("CUSTOM STEP 12 METHODOLOGY MARKER"));
  const profileIndex = withInstructions.indexOf(getRole("reviewer").profileSummary);
  const instructionsIndex = withInstructions.indexOf("CUSTOM STEP 12 METHODOLOGY MARKER");
  const protocolIndex = withInstructions.indexOf("You are participating in an OSA dispatched");
  assert.ok(profileIndex >= 0 && instructionsIndex >= 0 && protocolIndex >= 0);
  assert.ok(profileIndex < instructionsIndex);
  assert.ok(instructionsIndex < protocolIndex);

  const withoutField = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });
  assert.ok(!withoutField.includes("CUSTOM STEP 12 METHODOLOGY MARKER"));
});

test("buildExecutorPrompt's output never contains buildArtifactProductionInstructions()'s output -- production instructions are reviewer-only", () => {
  const expectedArtifactPath = "PHASE_5_SPEC.md";
  const executorOut = buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_4_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    retryNote: null,
  });
  const reviewerOut = buildReviewerPrompt({
    specRepoRelPath: "PHASE_4_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath,
    isFinalPhase: false,
    retryNote: null,
  });

  const productionInstructions = buildArtifactProductionInstructions(expectedArtifactPath, false);
  assert.ok(reviewerOut.includes(productionInstructions));
  assert.ok(!executorOut.includes(productionInstructions));
  assert.ok(!executorOut.includes("You must genuinely produce loopr's next phase artifact"));
});

// A builder turn is told which part of the phase spec is its own, and what "completed" means for it. Found by a real run: the first builder
// finished most of Part A, saw Part B undone, and reported "blocked" on the strength of "never report completed when the phase is not actually
// done" -- which stopped the phase before the second builder ran.

const SPLIT_SPEC = { partSplit: true } as const;
const WHOLE_PHASE_SENTENCE = /Never report status: "completed" when the phase is not\s+actually done/;

function builderPrompt(over: { position: "first" | "second"; partSplit: boolean; retryNote?: string | null; prior?: HandoffRecord | null }): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: over.prior === undefined ? (over.position === "first" ? null : priorRecord()) : over.prior,
    retryNote: over.retryNote ?? null,
    builder: { position: over.position, partSplit: over.partSplit },
  });
}

function assertNoWholePhaseCompletionRule(out: string): void {
  assert.ok(!WHOLE_PHASE_SENTENCE.test(out), "the whole-phase completion sentence must not reach a builder");
  assert.ok(!/If you cannot complete the phase/.test(out));
  assert.ok(!/"completed" when the phase is not/i.test(out));
  assert.ok(!/phase is not (actually )?(done|complete)/i.test(out));
}

test("the first builder is told plainly that it is the first builder and that Part A is its own part, with Part B left to the second builder", () => {
  const out = builderPrompt({ position: "first", ...SPLIT_SPEC });
  assert.ok(out.includes("you are the FIRST of the two builder turns"));
  assert.ok(out.includes("Your own part of the spec is Part A"));
  assert.ok(out.includes("including any carried-over fix listed there"));
  assert.ok(out.includes("Part B is the second builder's part"));
  assert.ok(!out.includes("Your own part of the spec is Part B"));
  assert.ok(!out.includes("if you are the first agent"));
  assertNoWholePhaseCompletionRule(out);
});

test("the second builder is told it is the second builder, that Part B is its own part, and keeps the duty to continue the first builder's real work", () => {
  const out = builderPrompt({ position: "second", ...SPLIT_SPEC });
  assert.ok(out.includes("you are the SECOND of the two builder turns"));
  assert.ok(out.includes("Your own part of the spec is Part B"));
  assert.ok(out.includes("continue its real work, not to restart it"));
  assert.ok(!out.includes("Your own part of the spec is Part A"));
  assert.ok(out.includes("You must genuinely open and read every file listed under artifacts_written above"));
  assertNoWholePhaseCompletionRule(out);
});

function secondBuilderWithCarriedOver(carriedOver: string, partSplit = true): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    retryNote: null,
    builder: { position: "second", partSplit, carriedOver },
  });
}

test("J2: a second builder handed the first builder's unfinished items is told they are its Part A work to finish before it can report completed, and the contradicting sentence is not there", () => {
  const out = secondBuilderWithCarriedOver("Finish the carried-over fix: make the parser accept empty input");
  assert.ok(out.includes("Finish the carried-over fix: make the parser accept empty input"), "the carried-over items are in the prompt");
  assert.ok(out.includes("the first builder's unfinished items are Part A work, which is yours to finish"), "told plainly they are its Part A work");
  assert.ok(out.includes("you must finish them before you can report status: \"completed\""));
  assert.ok(out.includes('Report status: "blocked" only for an item of yours that you actually tried and could not do.'));
  assert.ok(!out.includes("Part A being unfinished"), "the sentence that an unfinished Part A is never a reason to block is not there");
  assert.ok(!/is never a reason to report status: "blocked" or "halted" either/.test(out));
});

test("J2: carried-over items are collapsed to one line, stripped of control characters and markup tags, and capped at 1000 characters", () => {
  const multi = secondBuilderWithCarriedOver("first line\nsecond line\r\n\tthird <b>bold</b> \u0007 bell <script>x</script>");
  assert.ok(multi.includes("first line second line third bold bell x"), "one line, tags and controls gone");
  assert.ok(!multi.includes("<b>") && !multi.includes("<script>"), "no markup tags");
  assert.ok(!multi.includes("\u0007"), "no control characters");

  const long = secondBuilderWithCarriedOver(`ALPHA ${"x".repeat(1500)} OMEGA`);
  assert.match(long, /ALPHA x{991}\.\.\. Report status:/, "cut at 997 characters, then '...': 1000 in all");
  assert.ok(!long.includes("OMEGA"), "the text past the cap is gone");
});

test("for a builder, completed means its own part is done, the other part being unfinished is never a reason to block, and it must check item by item and keep working", () => {
  for (const [position, own, other] of [["first", "Part A", "Part B"], ["second", "Part B", "Part A"]] as const) {
    const out = builderPrompt({ position, ...SPLIT_SPEC });
    assert.ok(out.includes(`status: "completed" means that your own part, ${own}, is done`), position);
    assert.ok(out.includes("including carried-over fixes and tests listed under it"), position);
    assert.ok(out.includes("finished and committed"), position);
    assert.ok(out.includes(`${other}`) && /is never a reason to report status: "blocked" or "halted"/.test(out), position);
    assert.ok(out.includes("Before you write the hand-over record, check your own part item by item"), position);
    assert.ok(out.includes("Keep working on anything still undone"), position);
    assert.ok(out.includes('only when you cannot do an item of your own part, and then name that item and say why'), position);
    assert.ok(out.includes('Never report status: "completed" while any item of your own part is undone or while your own checks fail'), position);
  }
});

test("a phase spec with no Part A / Part B split gives each builder the whole phase as its assigned work, and names no part", () => {
  for (const position of ["first", "second"] as const) {
    const out = builderPrompt({ position, partSplit: false });
    assert.ok(out.includes("has no Part A / Part B split, so your assigned work is the whole phase"), position);
    assert.ok(!out.includes("Your own part of the spec is Part"), position);
    assert.ok(!out.includes("means that your own part, Part"), position);
    assert.ok(out.includes('status: "completed" means that your own work, the whole phase, is done'), position);
    assert.ok(out.includes(position === "first" ? "FIRST of the two builder turns" : "SECOND of the two builder turns"), position);
    assertNoWholePhaseCompletionRule(out);
  }
});

test("a retry or resume note changes nothing about the assignment: each slot's builder wording is still there, and no whole-phase sentence is", () => {
  for (const note of ["RETRY NOTICE: your prior attempt ended without writing its hand-over record", "RETRY NOTICE: cut off by a network or provider outage", "RESUME NOTICE: this turn was cut off before it finished"]) {
    const first = builderPrompt({ position: "first", ...SPLIT_SPEC, retryNote: note });
    const second = builderPrompt({ position: "second", ...SPLIT_SPEC, retryNote: note });
    assert.ok(first.includes(note) && second.includes(note));
    assert.ok(first.includes("Your own part of the spec is Part A") && !first.includes("Your own part of the spec is Part B"));
    assert.ok(second.includes("Your own part of the spec is Part B") && !second.includes("Your own part of the spec is Part A"));
    assertNoWholePhaseCompletionRule(first);
    assertNoWholePhaseCompletionRule(second);
  }
});

test("the slot, not the prior record, decides the part: a second-slot builder with no prior record still gets Part B", () => {
  const out = builderPrompt({ position: "second", ...SPLIT_SPEC, prior: null });
  assert.ok(out.includes("Your own part of the spec is Part B"));
});

test("without an explicit assignment buildExecutorPrompt falls back on the prior record (none = first) and still carries no whole-phase rule", () => {
  const base = { role: "executor", specRepoRelPath: "PHASE_1_SPEC.md", handoffAbsPath: "/repo/handoff.json", babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH, contextRepoRelPath: CONTEXT_REPO_REL_PATH, retryNote: null } as const;
  const first = buildExecutorPrompt({ ...base, priorRecord: null });
  const second = buildExecutorPrompt({ ...base, priorRecord: priorRecord() });
  assert.ok(first.includes("you are the FIRST of the two builder turns"));
  assert.ok(second.includes("you are the SECOND of the two builder turns"));
  assertNoWholePhaseCompletionRule(first);
  assertNoWholePhaseCompletionRule(second);
});

test("the git-sandbox exception tells a builder to report completed when ITS OWN part is done, not the whole spec's task", () => {
  const out = builderPrompt({ position: "first", ...SPLIT_SPEC });
  assert.ok(out.includes("if your own part of the work the spec assigns you is genuinely done"));
  assert.ok(!out.includes("if the actual task the spec asked for is genuinely done"));
});

test("the reviewer's instructions keep their meaning: it judges the whole phase and receives no builder assignment", () => {
  const out = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
  });
  assert.ok(WHOLE_PHASE_SENTENCE.test(out));
  assert.ok(out.includes("If you cannot complete the phase, report status: \"blocked\""));
  assert.ok(!out.includes("builder turns"));
  assert.ok(!out.includes("Your own part of the spec"));
  assert.ok(out.includes("if the actual task the spec asked for is genuinely done"));
});

test("specHasPartSplit is true only when the spec has both a Part A and a Part B heading", () => {
  assert.equal(specHasPartSplit("## Part A (first agent)\nx\n## Part B (second agent)\ny"), true);
  assert.equal(specHasPartSplit("### Part A\nx\n# Part B\ny"), true);
  assert.equal(specHasPartSplit("# Phase 1\nbuild everything"), false);
  assert.equal(specHasPartSplit("## Part A\nonly one half"), false);
  assert.equal(specHasPartSplit("Mentions Part A and Part B in prose only"), false);
});

// A builder is also told to decide for itself. Found by a real run after the completion rule: a smaller builder did most of its part, then ended
// its turn "blocked" with the question "which approach should resolve this shim?" and a second asking whether a small spec/code field-name mismatch
// mattered. Nobody can answer a headless turn, so the whole phase stopped.

const DECIDE_RULE_PARTS: readonly RegExp[] = [
  /Nobody can answer you during this turn/,
  /never end your turn to ask a question or to wait for a decision/,
  /including a small mismatch between the spec's wording and what actually works/,
  /pick the most conservative option that satisfies the locked PRD and the spec's intent, implement it/,
  /record the choice and the alternative you did not take in open_questions, and finish the item/,
  /A question is never, by itself, a reason to report status: "blocked"/,
  /only after you have actually tried the item and it cannot be done, and then name the item, what you tried and what failed in work_done/,
  /Choosing never allows you to weaken, skip or delete a test or a check, edit the locked PRD, run a destructive git command/,
  /If the only way forward needs one of those, report status: "blocked" and say so in work_done/,
];

function assertDecideRule(out: string, label: string): void {
  for (const part of DECIDE_RULE_PARTS) assert.match(out, part, `${label}: ${String(part)}`);
}

test("every builder prompt (first, second, split or not, retry or resume note) tells it to decide for itself instead of asking", () => {
  const notes: (string | null)[] = [null, "RETRY NOTICE: your prior attempt ended without writing its hand-over record", "RESUME NOTICE: this turn was cut off before it finished"];
  for (const position of ["first", "second"] as const) {
    for (const partSplit of [true, false]) {
      for (const retryNote of notes) {
        assertDecideRule(builderPrompt({ position, partSplit, retryNote }), `${position}/${String(partSplit)}/${String(retryNote)}`);
      }
    }
  }
  const noAssignment = buildExecutorPrompt({ role: "executor", specRepoRelPath: "PHASE_1_SPEC.md", handoffAbsPath: "/repo/handoff.json", babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH, contextRepoRelPath: CONTEXT_REPO_REL_PATH, priorRecord: null, retryNote: null });
  assertDecideRule(noAssignment, "no explicit assignment");
});

test("the decide-for-yourself rule does not reach the reviewer, and does not bring back the whole-phase sentence for a builder", () => {
  const reviewer = buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "diff",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: "RETRY NOTICE: again",
  });
  assert.ok(!/Nobody can answer you during this turn/.test(reviewer));
  assert.ok(!/pick the most conservative option/.test(reviewer));
  assert.ok(!/never end your turn to ask a question/.test(reviewer));
  assertNoWholePhaseCompletionRule(builderPrompt({ position: "first", ...SPLIT_SPEC }));
});

test("the optional test self-report paragraph appears for both roles only when a path is given, and contains no percent sign", () => {
  const reportPath = ".osa/runs/x/test-reports/1/000-executor-claude-code.json";
  const executorBase = { role: "executor" as const, specRepoRelPath: "PHASE_1_SPEC.md", handoffAbsPath: "/repo/handoff.json", babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH, contextRepoRelPath: CONTEXT_REPO_REL_PATH, priorRecord: null, retryNote: null };
  const reviewerBase = { specRepoRelPath: "PHASE_1_SPEC.md", handoffAbsPath: "/repo/handoff.json", babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH, contextRepoRelPath: CONTEXT_REPO_REL_PATH, priorRecord: priorRecord(), diff: "diff", expectedArtifactPath: "PHASE_2_SPEC.md", isFinalPhase: false, retryNote: null };

  const executorWithout = buildExecutorPrompt(executorBase);
  const executorWith = buildExecutorPrompt({ ...executorBase, testReportAbsPath: reportPath });
  const reviewerWithout = buildReviewerPrompt(reviewerBase);
  const reviewerWith = buildReviewerPrompt({ ...reviewerBase, testReportAbsPath: reportPath });

  for (const [without, withPath] of [[executorWithout, executorWith], [reviewerWithout, reviewerWith]] as const) {
    assert.ok(!without.includes("Optional self-report of tests"));
    assert.ok(withPath.includes("Optional self-report of tests"));
    assert.ok(withPath.includes(`"${reportPath}"`));
    const paragraph = /Optional self-report of tests[\s\S]*?do not write the file\./.exec(withPath)?.[0] ?? "";
    assert.equal(paragraph.includes("%"), false);
    assert.equal(withPath.replace(/\n\n[^\n]*Optional self-report of tests[\s\S]*?do not write the file\./, ""), without);
  }
});

// SW5 parts: in a part's worktree both builder turns build that ONE part. The part's letter and declared files come with the assignment; the slot
// (first or second) then says only which turn it is, never which part. Found by the first real gate run: the second slot was told "Part B" in the
// worktree of Part A, and each part built the whole phase.

const PART_FILES = ["src/clamp.ts", "src/clamp.test.ts"];

function partPrompt(position: "first" | "second", letter: string, files: readonly string[] = PART_FILES, carriedOver?: string): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: position === "first" ? null : priorRecord(),
    retryNote: null,
    builder: { position, partSplit: true, part: { letter, files }, ...(carriedOver !== undefined ? { carriedOver } : {}) },
  });
}

test("parts: both builder slots of the worktree of Part A name Part A and its files, and neither is ever told Part B is its own", () => {
  for (const position of ["first", "second"] as const) {
    const out = partPrompt(position, "A");
    assert.ok(out.includes("this worktree builds Part A of the spec ONLY"), position);
    assert.ok(out.includes('(the "## Part A" section)'), position);
    assert.ok(out.includes("You may create or change ONLY these files, or files inside these folders: src/clamp.ts, src/clamp.test.ts."), position);
    assert.ok(out.includes("belong to other builders in other worktrees: do not build them, even if the spec lists them, and do not touch their files"), position);
    assert.ok(!out.includes("Part B"), `${position}: Part B is never named`);
    assert.ok(!out.includes("Your own part of the spec is Part"), position);
    assert.ok(!out.includes("(second agent)") && !out.includes("(first agent)"), position);
    assert.ok(!out.includes("builder turns, and the review follows both"), position);
    assert.ok(!out.includes("the SECOND of the two builder turns") && !out.includes("the FIRST of the two builder turns"), position);
    assert.ok(out.includes('For you, status: "completed" means that Part A, the only part this worktree builds, is done'), position);
    assert.ok(out.includes("check Part A item by item"), position);
    assert.ok(out.includes("Do not touch any other file"), position);
    assertNoWholePhaseCompletionRule(out);
  }
});

test("parts: the worktree of Part B names Part B for both slots, and never Part A", () => {
  for (const position of ["first", "second"] as const) {
    const out = partPrompt(position, "B", ["src/edge.ts"]);
    assert.ok(out.includes("this worktree builds Part B of the spec ONLY"), position);
    assert.ok(out.includes("folders: src/edge.ts."), position);
    assert.ok(!out.includes("src/clamp.ts"), position);
    assert.ok(!out.includes("Part A"), `${position}: Part A is never named`);
    assert.ok(out.includes("means that Part B, the only part this worktree builds, is done"), position);
  }
});

test("parts: the second slot continues the same part and may not start another; the first slot builds it", () => {
  const first = partPrompt("first", "A");
  const second = partPrompt("second", "A");
  assert.ok(first.includes("You are the first of the two builder turns in this worktree: build Part A."));
  assert.ok(second.includes("You are the second of the two builder turns in this worktree."));
  assert.ok(second.includes("continue its real work on Part A, not to restart it"));
  assert.ok(second.includes("add the tests or documentation Part A still needs. Do NOT start any other part."));
  assert.ok(second.includes("You must genuinely open and read every file listed under artifacts_written above"), "the continuity duty stays");
  assert.ok(!first.includes("Do NOT start any other part"));
});

test("parts: a context that still describes two agents is told to ignore that here", () => {
  const out = partPrompt("second", "A");
  assert.ok(out.includes("If anything in your context describes a build by two agents in sequence with the parts split between them, ignore that here: Part A is your part, whichever turn you are."));
});

// The context file (step 14's TURN_RULES) reaches every builder prompt as roleTaskInstructions. In a part's worktree its two-agent line is swapped.
function withContext(position: "first" | "second", part: { letter: string; files: readonly string[] } | undefined, context: string): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: position === "first" ? null : priorRecord(),
    retryNote: null,
    roleTaskInstructions: context,
    builder: { position, partSplit: true, ...(part !== undefined ? { part } : {}) },
  });
}

test("parts: the turn rules in the context lose the first-agent/second-agent line in a part's worktree, and keep every other rule", async () => {
  const { TURN_RULES } = await import("../osa/step14.ts");
  for (const position of ["first", "second"] as const) {
    const out = withContext(position, { letter: "A", files: PART_FILES }, TURN_RULES);
    assert.ok(!out.includes("one of two coding agents"), position);
    assert.ok(!/first agent's and Part B the second's/.test(out), position);
    assert.ok(out.includes("this worktree builds one part of the phase, while other builders"), position);
    assert.ok(!out.includes("in two builder turns,"), position);
    assert.ok(!out.includes("Part B"), `${position}: Part B is never named`);
    assert.ok(out.includes("Every coding agent must finish with at least one real commit"), position);
    assert.ok(out.includes("Never edit the locked PRD or its lock record"), position);
  }
});

test("parts: without a part the context's turn rules reach the prompt untouched", async () => {
  const { TURN_RULES } = await import("../osa/step14.ts");
  for (const position of ["first", "second"] as const) {
    const out = withContext(position, undefined, TURN_RULES);
    assert.ok(out.includes(TURN_RULES), position);
  }
  const { forPartWorktree } = await import("./turn-rules-lines.ts");
  assert.equal(forPartWorktree("no such line"), "no such line");
});

test("parts: a part with no declared files omits the file sentence; paths are cleaned for one prompt line", () => {
  const none = partPrompt("first", "A", []);
  assert.ok(!none.includes("You may create or change ONLY"));
  assert.ok(none.includes("this worktree builds Part A of the spec ONLY"));
  const odd = partPrompt("first", "A", ["src/a`b.ts", "src/x\ny.ts"]);
  assert.ok(odd.includes("folders: src/a b.ts, src/x y.ts."));
});

test("parts: items a blocked first builder handed on are Part X work, and the check names them with the part", () => {
  const out = partPrompt("second", "A", PART_FILES, "Finish the carried-over fix");
  assert.ok(out.includes("before its work on Part A was finished, so the first builder's unfinished items are Part A work, which is yours to finish"));
  assert.ok(out.includes("Finish the carried-over fix"));
  assert.ok(out.includes("check Part A and the items handed on to you item by item"));
  assert.ok(!out.includes("Part B"));
});

// Without a part, every prompt is byte-for-byte what it was before parts existed. The hashes were taken from the prompt builder as it stood before
// this change (the parallel-off golden proves the same for whole runs).
function snapshotFixtures(): readonly (readonly [string, string])[] {
  const base = {
    role: "executor" as const,
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    retryNote: null,
  };
  const out: [string, string][] = [];
  for (const position of ["first", "second"] as const) {
    for (const partSplit of [true, false]) {
      out.push([`${position}/${String(partSplit)}`, buildExecutorPrompt({ ...base, priorRecord: position === "first" ? null : priorRecord(), builder: { position, partSplit } })]);
    }
  }
  out.push(["second/carried", buildExecutorPrompt({ ...base, priorRecord: priorRecord(), builder: { position: "second", partSplit: true, carriedOver: "Finish the carried-over fix" } })]);
  out.push(["second/carried/unsplit", buildExecutorPrompt({ ...base, priorRecord: priorRecord(), builder: { position: "second", partSplit: false, carriedOver: "Finish it" } })]);
  out.push(["no-builder/first", buildExecutorPrompt({ ...base, priorRecord: null })]);
  out.push(["no-builder/second", buildExecutorPrompt({ ...base, priorRecord: priorRecord() })]);
  out.push(["retry", buildExecutorPrompt({ ...base, priorRecord: null, retryNote: "RETRY NOTICE: again", builder: { position: "first", partSplit: true }, testReportAbsPath: "/repo/report.json" })]);
  out.push(["protocol/first", buildProtocolInstructions({ handoffAbsPath: "/h.json", role: "executor", specRepoRelPath: "S.md", babyPrdRepoRelPath: "b.md", contextRepoRelPath: "c.md", builder: { position: "first", partSplit: true } })]);
  out.push(["protocol/reviewer", buildProtocolInstructions({ handoffAbsPath: "/h.json", role: "reviewer", specRepoRelPath: "S.md", babyPrdRepoRelPath: "b.md", contextRepoRelPath: "c.md" })]);
  return out;
}

const SNAPSHOT_HASHES: Readonly<Record<string, string>> = {
  "first/true": "2bbd7ea5e1c0ef9c5e9e2f399fb38779ffb77c89df5863a0990e5051d92d0b3d",
  "first/false": "3fe04ee556fe66a6c96f55d9a15da649c7524192135168e5ef9db56d2c84d796",
  "second/true": "cce703d8a7cd36565a407724dab05408cfca09e784da30a2b47b10b2d177a11b",
  "second/false": "f40e911bf4a5ae86d21f3fa916c9531a66f5fe17381c499b06232cd00a35951e",
  "second/carried": "c3434f11351f13d479c84e6e513f1cf135c90d77db133edc6aa5cac18f5dc0ea",
  "second/carried/unsplit": "c9d2e8f1d334b7a8fb4ee0fa71080cf7090e364e24352e7a6c98305f5d93378b",
  "no-builder/first": "2bbd7ea5e1c0ef9c5e9e2f399fb38779ffb77c89df5863a0990e5051d92d0b3d",
  "no-builder/second": "cce703d8a7cd36565a407724dab05408cfca09e784da30a2b47b10b2d177a11b",
  "retry": "c49f19206b9a2455c5f18160420195bca819eae2cbe80d54587036dcbecc283a",
  "protocol/first": "c503c34b2657f8ad11e48f2b96939d5fda2e0968a6198b227c9ccdacd777aaf0",
  "protocol/reviewer": "56dab8d33f9e8dcb6f344b16b5ff3ad5e37a55babcf5d8664f8c94961f74a7d6",
};

test("parts: with no part set, every builder prompt is unchanged from before parts existed", () => {
  const fixtures = snapshotFixtures();
  if (process.env["PRINT_PROMPT_SNAPSHOT"] === "1") {
    for (const [name, text] of fixtures) console.log(`SNAP ${name} ${createHash("sha256").update(text, "utf8").digest("hex")}`);
  }
  assert.equal(fixtures.length, Object.keys(SNAPSHOT_HASHES).length);
  for (const [name, text] of fixtures) {
    assert.equal(createHash("sha256").update(text, "utf8").digest("hex"), SNAPSHOT_HASHES[name], `the prompt of ${name} changed`);
  }
});

// SW5 gate bug: a part's phase run id differs from the main OSA run id, which fills the builder's context, and a builder copied the main one into its
// own handoff record. In a part's worktree the prompt now states the id literally; every other prompt keeps its wording (the snapshot hashes above).

const PART_RUN_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

function executorPromptWith(builder: BuilderAssignment, runId: string | undefined): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote: null,
    builder,
    ...(runId !== undefined ? { runId } : {}),
  });
}

test("parts: a builder in a part's worktree is told its run id literally", () => {
  const out = executorPromptWith({ position: "first", partSplit: true, part: { letter: "A", files: PART_FILES } }, PART_RUN_ID);
  assert.ok(out.includes(`- run_id: exactly \`${PART_RUN_ID}\``), "the field list names the id");
});

test("no part: the run_id line is the unchanged generic wording even when the run id is known", () => {
  const withId = executorPromptWith({ position: "first", partSplit: true }, PART_RUN_ID);
  const without = executorPromptWith({ position: "first", partSplit: true }, undefined);
  assert.equal(withId, without);
  assert.ok(!withId.includes(PART_RUN_ID));
});

test("parts: unless the part always has two turns, the first builder is told to build all of it and nothing of a second turn", () => {
  for (const secondPass of ["never", "when-blocked"] as const) {
    const out = partPromptWithPass("first", secondPass);
    assert.ok(out.includes("this worktree builds Part A of the spec ONLY"), secondPass);
    assert.ok(out.includes("Build all of Part A, including its tests."), secondPass);
    assert.ok(out.includes('status: "completed" means that Part A'), secondPass);
    assert.ok(!/two builder turns|second turn|whichever turn you are/i.test(out), secondPass);
  }
  assert.ok(partPromptWithPass("first", "always").includes("You are the first of the two builder turns in this worktree"));
});

test('parts: a second turn reached after "blocked" is told so and that it must finish the part', () => {
  const out = partPromptWithPass("second", "when-blocked");
  assert.ok(out.includes('The first turn on Part A ended "blocked"'));
  assert.ok(out.includes("you must finish Part A"));
  assert.ok(partPromptWithPass("second", "always").includes("You are the second of the two builder turns in this worktree."));
});

function partPromptWithPass(position: "first" | "second", secondPass: "never" | "when-blocked" | "always"): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: position === "first" ? null : priorRecord(),
    retryNote: null,
    builder: { position, partSplit: true, part: { letter: "A", files: ["src/a.ts"], secondPass } },
  });
}

// ---- part shape: the sole builder, the reviewer's assignment and the next phase's spec ----

function soleBuilderPrompt(partSplit: boolean, context: string | null = null, retryNote: string | null = null): string {
  return buildExecutorPrompt({
    role: "executor",
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: null,
    retryNote,
    roleTaskInstructions: context,
    builder: { position: "first", partSplit, sole: true },
  });
}

const ORDINARY_CONTEXT = `## Turn rules\n${TWO_AGENT_RULE_LINE}\n${COMMIT_RULE_LINE}`;

test("a sole builder is assigned the whole phase, both part sections included, and no text mentions another builder", () => {
  for (const partSplit of [true, false]) {
    const out = soleBuilderPrompt(partSplit, ORDINARY_CONTEXT, "RETRY NOTICE");
    assert.ok(out.includes("you are the ONLY builder turn"));
    assert.ok(out.includes("Your assigned work is the whole phase"));
    assert.equal(out.includes("in both its Part A and its Part B sections"), partSplit);
    assert.ok(out.includes('status: "completed" means that the whole phase is done'));
    assert.ok(out.includes(ONE_BUILDER_RULE_LINE));
    assert.doesNotMatch(out, /second builder|second agent|other builder|two builder|two coding agents|earlier agent|first agent|leave it to them/i);
    assertNoWholePhaseCompletionRule(out);
  }
});

test("a customized context without the two-agent line is left as it is, and the sole assignment is still stated", () => {
  const out = soleBuilderPrompt(true, "my own rules");
  assert.ok(out.includes("my own rules"));
  assert.ok(out.includes("you are the ONLY builder turn"));
});

test("two builders given a one-part spec are each assigned the whole phase", () => {
  for (const position of ["first", "second"] as const) {
    assert.ok(builderPrompt({ position, partSplit: false }).includes("your assigned work is the whole phase"), position);
  }
});

function reviewerWith(over: Partial<Parameters<typeof buildReviewerPrompt>[0]>): string {
  return buildReviewerPrompt({
    specRepoRelPath: "PHASE_1_SPEC.md",
    handoffAbsPath: "/repo/handoff.json",
    babyPrdRepoRelPath: BABY_PRD_REPO_REL_PATH,
    contextRepoRelPath: CONTEXT_REPO_REL_PATH,
    priorRecord: priorRecord(),
    diff: "",
    expectedArtifactPath: "PHASE_2_SPEC.md",
    isFinalPhase: false,
    retryNote: null,
    ...over,
  });
}

test("the reviewer of a sole builder is told nothing is unassigned, and reads the one-builder rule", () => {
  const out = reviewerWith({ assignment: { sole: true, partSplit: true }, roleTaskInstructions: ORDINARY_CONTEXT });
  assert.ok(out.includes("assigned the whole phase, including every part section the spec has, so no part counts as unassigned"));
  assert.ok(out.includes("Judge the whole phase."));
  assert.ok(out.includes(ONE_BUILDER_RULE_LINE));
  assert.ok(!out.includes(TWO_AGENT_RULE_LINE));
});

test("the reviewer of two builders, or of combined parts, is told who was assigned what", () => {
  assert.match(reviewerWith({ assignment: { sole: false, partSplit: true } }), /first builder was assigned Part A and the second Part B/);
  assert.match(reviewerWith({ assignment: { sole: false, partSplit: false } }), /each of them was assigned the whole phase/);
  assert.match(reviewerWith({ assignment: { sole: false, partSplit: true }, combinedWork: true }), /built in parts at the same time/);
});

test("the next phase spec instructions follow the next phase's shape, and a final phase has none", () => {
  const one = buildArtifactProductionInstructions("PHASE_2_SPEC.md", false, { parts: 1, requireFiles: false });
  assert.match(one, /ONE builder turn[\s\S]*exactly one part[\s\S]*no '## Part A' or '## Part B' headings/);
  assert.doesNotMatch(one, /Part A \(first agent\)|Files:/);
  const two = buildArtifactProductionInstructions("PHASE_2_SPEC.md", false);
  assert.match(two, /## Part A \(first agent\)' and '## Part B \(second agent\)/);
  assert.doesNotMatch(two, /Files:|Parts are not independent/);
  const files = buildArtifactProductionInstructions("PHASE_2_SPEC.md", false, { parts: 2, requireFiles: true });
  assert.match(files, /'Files: <comma-separated repo-relative paths>'/);
  assert.ok(files.includes("write this line on its own: Parts are not independent."));
  assert.doesNotMatch(buildArtifactProductionInstructions("DONE.md", true, { parts: 2, requireFiles: true }), /Part A|Files:/);
  assert.equal(reviewerWith({ nextPhaseShape: { parts: 1, requireFiles: false } }).includes("ONE builder turn"), true);
});

test("parts: a part's builder is told to build against the contract between parts alone, leave the other part's files, and record a wrong contract instead of guessing", () => {
  for (const position of ["first", "second"] as const) {
    const out = executorPromptWith({ position, partSplit: true, part: { letter: "B", files: PART_FILES } }, PART_RUN_ID);
    assert.match(out, /as if you were the only builder/);
    assert.match(out, /"## Contract between parts" section exactly/);
    assert.match(out, /Do not edit the other parts' files/);
    assert.match(out, /do not guess[\s\S]*open_questions/);
  }
  const sequential = executorPromptWith({ position: "first", partSplit: true }, undefined);
  assert.ok(!sequential.includes("Contract between parts"), "a sequential builder prompt is unchanged");
});
