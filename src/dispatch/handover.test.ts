// The pure parts of the code-made hand-over note (src/dispatch/handover.ts): text from outside as data, the record's draft, `work_done`'s limit, the
// refusals that make the model turn run instead, and the prompt of the smaller model turn. The turns themselves are in src/osa/handover-code.test.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { OsaConfig } from "../domain/osa-config.ts";
import { HandoffRecord, type HandoffRecord as HandoffRecordType } from "../domain/relay.ts";
import { gatherHandoverFacts, draftRecordOf, oneLine, renderBuildComplete, renderFactsForPrompt, renderWorkDone, type HandoverFacts, type HandoverPart } from "./handover.ts";
import { buildHandoverSpecPrompt, buildReviewerPrompt } from "./prompt.ts";

const SHA = "a".repeat(40);
const BASE = "b".repeat(40);
const HASH = "c".repeat(64);
const KEY = "sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";

function part(letter: string, over: Partial<HandoverPart> = {}): HandoverPart {
  return {
    letter,
    files: [`src/${letter.toLowerCase()}.ts`],
    builders: ["codex-cli"],
    notes: [{ role: "executor", provider: "codex-cli", status: "completed", note: `built part ${letter}` }],
    nextSteps: [],
    openQuestions: [],
    review: { reviewer: "claude-code", fixed: [], findings: [] },
    ...over,
  };
}

function facts(over: Partial<HandoverFacts> = {}): HandoverFacts {
  return {
    phase: 2,
    isFinalPhase: false,
    artifactPath: "runs/x/spec/PHASE_3_SPEC.md",
    specPath: "runs/x/spec/PHASE_2_SPEC.md",
    babyPrdPath: "runs/x/baby-prd.md",
    contextPath: "runs/x/spec/context.md",
    baseSha: BASE,
    mergeSha: SHA,
    parts: [part("A"), part("B")],
    commits: [{ id: "1234567", subject: "feat: a" }],
    commitCount: 1,
    changed: [
      { path: "src/a.ts", sha256: HASH },
      { path: "src/b.ts", sha256: HASH },
    ],
    seamLines: ["part_reviews: passed - none open", "part_files: passed - fine"],
    suiteDeferred: true,
    ...over,
  };
}

const CTX = {
  req: { runId: "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e", phase: 2, turnIndex: 0, provider: "claude-code" as const },
  branch: "main",
  headBefore: SHA,
  headAfter: "d".repeat(40),
  startedAt: "2026-12-01T10:00:00.000Z",
  completedAt: "2026-12-01T10:00:01.000Z",
};

test("oneLine: outside text becomes one clean line; a secret is redacted BEFORE the line is clipped, so no half of it is left", () => {
  assert.equal(oneLine("a\nb\r\nc\t d", 100), "a b c d");
  assert.equal(oneLine("x\u0000y\u001bz\u202e\u2066w\u200bv", 100), "x y z w v");
  assert.equal(oneLine("use `code` and <b>tags</b>", 100), "use 'code' and 'b'tags'/b'");
  const clipped = oneLine(`prefix ${KEY} suffix`, 14);
  assert.ok(!clipped.includes("sk-ant"), `the clip must not leave the start of a key: ${clipped}`);
  assert.equal(oneLine(`before ${KEY}`, 200), "before [redacted:an Anthropic key]");
  assert.equal(oneLine("x".repeat(50), 10), `${"x".repeat(9)}\u2026`);
  assert.equal(oneLine("", 10), "");
});

test("oneLine: a secret that holds a backtick or an angle bracket is redacted before those characters are changed to an apostrophe (which would end the value and leave it readable)", () => {
  for (const secret of ["password=ab`cd`efg12345", "fix: set secret=Zx`9qLmpw3 for ci", "api_key=Qw`Er8Ty!Ui0Op"]) {
    const out = oneLine(secret, 200);
    assert.match(out, /\[redacted:/, secret);
    assert.ok(!/ab'cd|Zx'9q|Qw'Er|efg12345|Lmpw3|Ui0Op/.test(out), `no part of the secret is left: ${out}`);
  }
});

test("a deleted file is counted and listed: the combine record cannot attest it, so the facts carry it apart", () => {
  const f = facts({ isFinalPhase: true, artifactPath: "BUILD_COMPLETE.md", removed: ["src/old.ts\n# Injected"] });
  assert.match(renderWorkDone(f, { mode: "code", changed: [] }), /3 file\(s\) changed \(1 deleted\)/);
  const text = renderBuildComplete(f);
  assert.match(text, /- Files changed in the phase: 3 \(1 deleted\)/);
  assert.match(text, /^- src\/old\.ts # Injected \(deleted\)$/m);
});

test("the draft record is a valid hand-over record for a model-free turn, in both modes, and has the shape of a model-written one", () => {
  for (const mode of ["code", "record"] as const) {
    const draft = draftRecordOf(facts(), mode, CTX, ["runs/x/spec/PHASE_3_SPEC.md"]);
    const parsed = HandoffRecord.safeParse(draft);
    assert.ok(parsed.success, parsed.success ? "" : parsed.error.message);
    assert.equal(draft.status, "completed");
    assert.equal(draft.halt, null);
    assert.equal(draft.role, "reviewer");
    assert.deepEqual(
      draft.artifacts_read.map((f) => f.path),
      ["runs/x/baby-prd.md", "runs/x/spec/context.md", "runs/x/spec/PHASE_2_SPEC.md", "src/a.ts", "src/b.ts"],
      "the three guarded reads, then every file the combine attests (the next turn's continuity check needs them all)",
    );
    assert.equal(draft.artifacts_written[0]?.path, "runs/x/spec/PHASE_3_SPEC.md", "the artifact is always first");
  }
});

test("the lists come from the parts' own records, are capped at the schema's limit, and the record says when it cut them", () => {
  const many = Array.from({ length: 30 }, (_, i) => `item ${String(i)}`);
  const f = facts({ parts: [part("A", { nextSteps: many, openQuestions: many }), part("B")] });
  const draft = draftRecordOf(f, "record", CTX, ["runs/x/spec/PHASE_3_SPEC.md"]);
  assert.equal(draft.next_steps.length, 20);
  assert.equal(draft.open_questions.length, 20);
  assert.equal(draft.next_steps[0], "Part A: item 0");
  assert.match(draft.work_done, /30 next step\(s\) and 30 open question\(s\); this record lists the first 20 of each/);
  assert.ok(HandoffRecord.safeParse(draft).success);
});

test("work_done never passes 4000 characters, however many parts, notes and commits there are; the notes and the commit list shrink first", () => {
  const long = "n".repeat(500);
  const parts = ["A", "B", "C", "D", "E"].map((l) => part(l, { notes: [{ role: "executor", provider: "codex-cli", status: "completed", note: long }], files: Array.from({ length: 8 }, (_, i) => `src/${l.toLowerCase()}${String(i)}/${"f".repeat(60)}.ts`) }));
  const commits = Array.from({ length: 30 }, (_, i) => ({ id: `abc${String(i).padStart(4, "0")}`, subject: "s".repeat(160) }));
  const f = facts({ parts, commits, commitCount: 400, seamLines: Array.from({ length: 4 }, () => `contract: passed - ${"d".repeat(400)}`) });
  const text = renderWorkDone(f, { mode: "record", changed: ["runs/x/spec/PHASE_3_SPEC.md"] });
  assert.ok(text.length <= 4000, String(text.length));
  assert.match(text, /^Harnessify wrote this record in code/);
  assert.match(text, /The model wrote the next phase's spec/);
  const draft = draftRecordOf(f, "record", CTX, ["runs/x/spec/PHASE_3_SPEC.md"]);
  assert.ok(HandoffRecord.safeParse(draft).success, "and the record built from it is still valid");
  assert.ok(renderFactsForPrompt(f).length <= 3800);
});

test("work_done states what the turn did from the files its commits changed, and never claims more", () => {
  const f = facts();
  const wrote = renderWorkDone(f, { mode: "record", changed: ["runs/x/spec/PHASE_3_SPEC.md"] });
  assert.match(wrote, /This turn changed no other file\./);
  const more = renderWorkDone(f, { mode: "record", changed: ["runs/x/spec/PHASE_3_SPEC.md", "src/c.ts"] });
  assert.match(more, /also changed src\/c\.ts, so the suite runs again on it/);
  const none = renderWorkDone(f, { mode: "record", changed: ["src/c.ts"] });
  assert.match(none, /is not among the files this turn committed/);
  assert.doesNotMatch(none, /The model wrote the next phase's spec/);
  const code = renderWorkDone(facts({ isFinalPhase: true, artifactPath: "BUILD_COMPLETE.md" }), { mode: "code", changed: ["BUILD_COMPLETE.md"] });
  assert.match(code, /No model ran in this turn/);
  assert.match(code, /changed no other file/);
  // With the suite not deferred, the record does not say it runs beside the turn.
  assert.doesNotMatch(renderWorkDone(facts({ suiteDeferred: false }), { mode: "record", changed: [] }), /runs beside this turn/);
});

test("BUILD_COMPLETE.md: a file name, a note or a subject with line breaks and markup cannot add a heading, a list item or a secret", () => {
  const f = facts({
    isFinalPhase: true,
    artifactPath: "BUILD_COMPLETE.md",
    changed: [{ path: "src/a.ts\n# Injected by a file name\n- item", sha256: HASH }],
    commits: [{ id: "1234567", subject: oneLine("feat: ok\n# injected subject " + KEY, 160) }],
    parts: [part("A", { notes: [{ role: "executor", provider: "codex-cli", status: "completed", note: oneLine(`done\n# injected note\n${KEY}`, 500) }], files: [oneLine("src/a.ts\n## injected file", 200)] })],
    seamLines: [oneLine("ok\n# injected seam", 400)],
  });
  const text = renderBuildComplete(f);
  const headings = text.split("\n").filter((l) => /^#{1,6} /.test(l));
  assert.deepEqual(headings, ["# Build complete", "## Parts", "### Part A", "## Checks Harnessify made before this file", "## Test suite", "## Files changed in the phase", "## Commits", "## Left open by the parts"]);
  assert.ok(!text.includes("sk-ant"));
  assert.ok(text.endsWith("\n"));
});

test("a part's open questions and the reviewer's findings both go to the record's open questions", () => {
  const f = facts({ parts: [part("A", { openQuestions: ["is it fine?"], review: { reviewer: "claude-code", fixed: ["src/a.ts"], findings: ["src/a.ts: off by one"] } }), part("B")] });
  const draft = draftRecordOf(f, "record", CTX, ["runs/x/spec/PHASE_3_SPEC.md"]);
  assert.deepEqual(draft.open_questions, ["Part A: is it fine?", "Part A: src/a.ts: off by one"]);
  assert.match(draft.work_done, /it fixed src\/a\.ts; 1 open problem\(s\)/);
});

test("a combine record that lists too many files for a record to read back is refused, with the reason, before anything is read from git", async () => {
  const files = Array.from({ length: 199 }, (_, i) => ({ path: `src/f${String(i)}.ts`, sha256: HASH }));
  const combine: HandoffRecordType = {
    schema_version: 1,
    run_id: "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e",
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "codex-cli",
    model_tier: "high-volume-low-effort",
    started_at: "2026-12-01T10:00:00Z",
    completed_at: "2026-12-01T10:05:00Z",
    repo: { branch: "main", head_before: BASE, head_after: SHA, commits: [SHA] },
    spec_ref: { path: "runs/x/spec/PHASE_1_SPEC.md", sha256: HASH },
    artifacts_read: [],
    artifacts_written: files,
    status: "completed",
    work_done: "combined",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
  const result = await gatherHandoverFacts({
    repoDir: "/nonexistent",
    osaRunId: combine.run_id,
    phase: 1,
    isFinalPhase: false,
    artifactPath: "runs/x/spec/PHASE_2_SPEC.md",
    specPath: "runs/x/spec/PHASE_1_SPEC.md",
    babyPrdPath: "runs/x/baby-prd.md",
    contextPath: "runs/x/spec/context.md",
    combine,
    parts: [{ letter: "A", files: ["src/f0.ts"], worktreePath: null, phaseRunId: combine.run_id, builders: [] }],
    partReviews: [],
    seam: { verified: [], suiteDeferred: false },
  });
  assert.equal(result.ok, false);
  assert.match(result.ok ? "" : result.reason, /202 files as read .*at most 200/);
});

test("the smaller model turn is told the spec is its only job and says nothing of the record's fields; outside text cannot close its fence", () => {
  const f = facts();
  const prompt = buildHandoverSpecPrompt({
    specRepoRelPath: f.specPath,
    babyPrdRepoRelPath: f.babyPrdPath,
    contextRepoRelPath: f.contextPath,
    expectedArtifactPath: f.artifactPath,
    nextPhaseShape: { parts: 2, requireFiles: false },
    seamCheck: { parts: [], verified: f.seamLines, suiteDeferred: true },
    written: renderFactsForPrompt(f),
    retryNote: null,
  });
  assert.match(prompt, /ONE job: write the next phase's spec/);
  assert.ok(prompt.includes(f.artifactPath));
  assert.match(prompt, /Do NOT write a hand-over record/);
  assert.match(prompt, /running on the merge commit beside this turn/);
  for (const fieldWord of ["schema_version", "artifacts_read", "eighteen", "head_before"]) assert.ok(!prompt.includes(fieldWord), `the prompt does not teach the record's field ${fieldWord}`);
  assert.equal(prompt.split("\n").filter((l) => l === "BEGIN WHAT HARNESSIFY WROTE").length, 1);
  assert.equal(prompt.split("\n").filter((l) => l === "END WHAT HARNESSIFY WROTE").length, 1);
  // Shorter than the turn it replaces for the same facts, which is told the whole protocol.
  const full = buildReviewerPrompt({
    specRepoRelPath: f.specPath,
    handoffAbsPath: "/repo/.osa/runs/x/handoff/2/000-reviewer-claude-code.json",
    babyPrdRepoRelPath: f.babyPrdPath,
    contextRepoRelPath: f.contextPath,
    priorRecord: draftRecordOf(f, "record", CTX, []),
    diff: "",
    expectedArtifactPath: f.artifactPath,
    isFinalPhase: false,
    retryNote: null,
    seamCheck: { parts: [], verified: f.seamLines, suiteDeferred: true },
    combinedWork: true,
  });
  assert.ok(prompt.length < full.length * 0.6, `${String(prompt.length)} against ${String(full.length)}`);
});

test("build.parallel.handover: absent, \"code\" or \"model\"; anything else is refused", () => {
  assert.equal(OsaConfig.parse({}).build.parallel.handover, undefined, "absent in the parsed config, so a config file that does not set it is exactly what it was");
  assert.equal(OsaConfig.parse({ build: { parallel: { handover: "model" } } }).build.parallel.handover, "model");
  assert.equal(OsaConfig.parse({ build: { parallel: { handover: "code" } } }).build.parallel.handover, "code");
  assert.throws(() => OsaConfig.parse({ build: { parallel: { handover: "both" } } }));
  assert.throws(() => OsaConfig.parse({ build: { parallel: { handover: true } } }));
});
