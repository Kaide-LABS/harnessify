// The adversarial review mode: which reviewer gets which text, that "standard" is the old prompt byte for byte, how the DEFECT lines are read, and that a
// reviewer's throwaway script is never committed by Harnessify. Real temporary git repositories and a fake provider; no real model is run.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { readFileSync } from "node:fs";
import { InternalError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import { MemoryEventSink } from "../osa/events.ts";
import { changedPaths } from "../verify/git.ts";
import { buildReviewerPrompt, reviewerStyleSection } from "./prompt.ts";
import { withLiveContext } from "./live-turn.ts";
import { ADVERSARIAL_REPORT_SECTION, ADVERSARIAL_SECTION, parseReviewFindings, partReviewerAdversarialNote, seamCheckAdversarialNote } from "./review-style.ts";
import { looksLikeScratch, setAsideScratchFiles } from "./scratch-guard.ts";
import { runTurn } from "./turn.ts";
import { REVIEWER_PROMPT_CASES } from "./reviewer-prompt-cases.test.ts";

const GOLDEN = JSON.parse(readFileSync(new URL("./golden/reviewer-prompts-standard.json", import.meta.url), "utf8")) as Record<string, string>;

// The section as the review pilot used it (`ADVERSARIAL_SECTION` in bench/review-pilot/lib/arms.ts on the branch bench/review-pilot), copied here as plain text.
// If this test fails, the section no longer says what the pilot measured.
const PILOT_SECTION = `ADVERSARIAL REVIEW MODE

Assume this code is broken and that the tests pass anyway. The builder wrote both the code and the tests, and a green test run says only that the two agree with each other. Your job is to find an input that proves the code wrong. Do not stop at a reading of the code that looks fine.

1. Read the acceptance criteria in the spec, and list them for yourself one by one.
2. Take the criteria in order. For each one, find the code that implements it. If you cannot find code that does what the criterion says, that is a defect (a requirement silently not implemented). Then look for an input that makes it fail: the exact limit and the values just below and just above it, zero, one, empty, missing, NaN, wrong type, repeated or concurrent calls, state kept from an earlier call, errors thrown by something the code calls, hostile text (path separators, quotes, \`..\`). Also compare what each test asserts with the wording of the criterion it claims to cover, not with what the code returns: a test can assert the wrong thing.
3. Demonstrate, do not guess. Run a throwaway script that calls the real code with the input and prints what comes back. Write the script in a temporary folder outside the repository (for example under \`mktemp -d\`), and leave nothing of it in the repository.
4. Report a defect only if you demonstrated it: you ran the script and its output contradicts the criterion. A suspicion, a style point, or a 'might fail' is not a defect, so leave it out. Behaviour the spec asks for is not a defect even if it looks odd.
5. For each demonstrated defect, fix the code, add a regression test that fails without the fix and passes with it, run the tests, and commit.
6. In work_done and in your final reply, write one line per demonstrated defect in exactly this form: \`DEFECT: <file> | <criterion number> | <the failing input> | <expected, then actual>\`. If you went through every criterion and demonstrated none, say plainly \`NO DEFECTS FOUND\`, and change no source file.`;

const EDITING = ["phase_review", "phase_review_final_phase", "phase_review_with_role_instructions_and_retry", "phase_review_suite_passed_touched", "phase_review_suite_failed", "phase_review_suite_in_parallel_touched", "phase_review_sole_builder", "phase_review_two_parts_one_next_part", "phase_review_next_files_required", "combined_review", "combined_review_with_early_review_note"];

function style(name: string, reviewerStyle: "adversarial" | "standard" | undefined): string {
  const params = REVIEWER_PROMPT_CASES[name];
  assert.ok(params !== undefined, name);
  return buildReviewerPrompt(reviewerStyle === undefined ? params : { ...params, reviewerStyle });
}

test("the adversarial section is the pilot's text, word for word", () => {
  assert.equal(ADVERSARIAL_SECTION, PILOT_SECTION);
});

test("the golden file covers every kind of reviewer prompt, and each is still non-trivial", () => {
  assert.deepEqual(Object.keys(GOLDEN).sort(), Object.keys(REVIEWER_PROMPT_CASES).sort());
  for (const [name, text] of Object.entries(GOLDEN)) assert.ok(text.length > 1000, name);
});

test('"standard" gives exactly the prompts built before the mode existed, for every kind of reviewer, and so does leaving the style out of the builder', () => {
  for (const name of Object.keys(REVIEWER_PROMPT_CASES)) {
    assert.equal(style(name, "standard"), GOLDEN[name], `${name} (standard)`);
    assert.equal(style(name, undefined), GOLDEN[name], `${name} (omitted)`);
  }
});

test("adversarial: every reviewer that may edit code ends with the section as it is, after the old prompt unchanged", () => {
  for (const name of EDITING) {
    assert.equal(style(name, "adversarial"), `${GOLDEN[name] as string}\n\n${PILOT_SECTION}`, name);
  }
});

test("adversarial: the reviewer of one part gets the section, then the note that its fix and test go only into the part's files", () => {
  const got = style("part_reviewer", "adversarial");
  assert.equal(got, `${GOLDEN["part_reviewer"] as string}\n\n${PILOT_SECTION}\n\n${partReviewerAdversarialNote("A")}`);
  assert.match(got, /may go only into the files named in the review-of-part paragraph/);
  assert.match(got, /Report the defect as a `DEFECT:` line/);
});

test("adversarial: the early review of a part, which must not edit, gets the same hunt and line form, reports instead, and is given no edit right", () => {
  const got = style("early_review_of_part", "adversarial");
  assert.equal(got, `${GOLDEN["early_review_of_part"] as string}\n\n${ADVERSARIAL_REPORT_SECTION}`);
  // the same steps 1 to 4 and the same line form as the editing section
  const steps = (text: string): string[] => text.split("\n").filter((l) => /^[1-4]\. /.test(l));
  assert.deepEqual(steps(ADVERSARIAL_REPORT_SECTION), steps(ADVERSARIAL_SECTION));
  assert.ok(ADVERSARIAL_REPORT_SECTION.includes("`DEFECT: <file> | <criterion number> | <the failing input> | <expected, then actual>`"));
  assert.ok(ADVERSARIAL_REPORT_SECTION.includes("`NO DEFECTS FOUND`"));
  assert.match(ADVERSARIAL_REPORT_SECTION, /You must not edit code in this turn/);
  assert.match(ADVERSARIAL_REPORT_SECTION, /open_questions/);
  // nothing in it tells the reviewer to fix, add a test, or commit
  assert.doesNotMatch(ADVERSARIAL_REPORT_SECTION, /fix the code|regression test|and commit/);
  // and the early review's own rules are still there: no change, one empty commit
  assert.match(got, /Do NOT change, add or delete any file in this worktree/);
  assert.doesNotMatch(got, /ADVERSARIAL REVIEW MODE\n[\s\S]*fix the code/);
});

test("adversarial: the model seam check may fix a seam, so it gets the section as it is plus a note for the seams; the check made in code gets nothing", () => {
  assert.equal(style("seam_check_model", "adversarial"), `${GOLDEN["seam_check_model"] as string}\n\n${PILOT_SECTION}\n\n${seamCheckAdversarialNote()}`);
  assert.match(GOLDEN["seam_check_model"] as string, /fix it, commit/, "the model seam check is allowed to change code");
  assert.equal(style("seam_check_deterministic", "adversarial"), GOLDEN["seam_check_deterministic"]);
  assert.equal(reviewerStyleSection({ reviewerStyle: "adversarial", seamCheck: { parts: [], verified: ["x"] } }), null);
  assert.equal(reviewerStyleSection({ reviewerStyle: "standard", seamCheck: { parts: [] } }), null);
});

test("reviewerStyleSection: standard or omitted adds nothing to any kind of reviewer", () => {
  for (const name of Object.keys(REVIEWER_PROMPT_CASES)) {
    const p = REVIEWER_PROMPT_CASES[name]!;
    assert.equal(reviewerStyleSection({ ...p, reviewerStyle: "standard" }), null, name);
    assert.equal(reviewerStyleSection(p), null, name);
  }
});

test("parseReviewFindings reads DEFECT lines in the asked form, behind bullets or backticks, and NO DEFECTS FOUND", () => {
  const found = parseReviewFindings([
    "Went through AC1 to AC4.\nDEFECT: src/a.ts | AC2 | limit=100, value=101 | expected rejected, actual accepted\n- DEFECT: src/b.ts | AC3 | empty string | expected error, actual empty result",
    "`DEFECT: src/c.ts | AC1 | a | b | c | expected 1, actual 2`",
    "DEFECT: only two fields | AC9",
    "an ordinary sentence mentioning defects",
  ]);
  assert.equal(found.noDefectsFound, false);
  assert.equal(found.defects.length, 4);
  assert.deepEqual(found.defects[0], { file: "src/a.ts", criterion: "AC2", input: "limit=100, value=101", outcome: "expected rejected, actual accepted", wellFormed: true });
  assert.equal(found.defects[1]?.file, "src/b.ts");
  assert.equal(found.defects[2]?.input, "a | b | c", "a failing input that contains the separator stays whole");
  assert.equal(found.defects[2]?.outcome, "expected 1, actual 2");
  assert.equal(found.defects[3]?.wellFormed, false);

  assert.deepEqual(parseReviewFindings(["Reviewed every criterion. NO DEFECTS FOUND"]), { defects: [], noDefectsFound: true });
  assert.deepEqual(parseReviewFindings(["nothing to say"]), { defects: [], noDefectsFound: false });
  assert.deepEqual(parseReviewFindings([]), { defects: [], noDefectsFound: false });
});

test("parseReviewFindings: bold and numbered lines are read whole, and a field of a malformed line is not mistaken for another", () => {
  const found = parseReviewFindings(["**DEFECT:** a.ts | 1 | x | e", "1. DEFECT: b.ts | 2 | y | f", "`**DEFECT:** c.ts | 3 | z | g`", "DEFECT: a.ts | | x | e"]);
  assert.deepEqual(found.defects.slice(0, 3).map((d) => [d.file, d.criterion, d.input, d.outcome, d.wellFormed]), [
    ["a.ts", "1", "x", "e", true],
    ["b.ts", "2", "y", "f", true],
    ["c.ts", "3", "z", "g", true],
  ]);
  assert.equal(found.defects[3]?.wellFormed, false);
});

test("parseReviewFindings: a hostile line of spaces is read in linear time", () => {
  const started = Date.now();
  for (const line of [" ".repeat(200_000) + "x", `DEFECT:${" ".repeat(200_000)}x`, `DEFECT: a | 1 | ${" ".repeat(200_000)} | e x`, `${"* ".repeat(100_000)}DEFECT:`, `DEFECT: ${"`".repeat(200_000)}`]) {
    parseReviewFindings([line]);
  }
  assert.ok(Date.now() - started < 3000, `took ${String(Date.now() - started)} ms`);
});

test("looksLikeScratch: throwaway names and folders yes; source, test and ordinary files no", () => {
  for (const yes of ["repro.mjs", "repro-bug-3.ts", "poc.py", "probe_edge.js", "scratch/a.ts", "src/tmp/x.ts", "_debug.js", "demo.ts", "defect1.mjs", "adversarial-check.js", "tmp.txt"]) assert.equal(looksLikeScratch(yes), true, yes);
  for (const no of ["src/parser.ts", "src/parser.test.ts", "repro.test.ts", "test/repro.mjs", "tests/poc.py", "test_probe.py", "__tests__/scratch.js", "src/debugger.ts", "src/template.ts", "README.md", "src/democracy.ts"]) {
    assert.equal(looksLikeScratch(no), false, no);
  }
});

// ---- the guard against committing a reviewer's throwaway script --------------------------------------------------------------------------------------

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

async function git(dir: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 120_000 });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

async function repo(): Promise<string> {
  const dir = await mkdtemp(`${tmpdir()}/osa-review-style-`);
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  await writeFile(`${dir}/foo.txt`, "v0\n", "utf8");
  await git(dir, ["add", "foo.txt"]);
  await git(dir, ["commit", "--quiet", "-m", "initial"]);
  return dir;
}

async function cleanup(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

test("setAsideScratchFiles moves a new throwaway script under .osa/ and leaves tracked files, tests, source and ignored files alone", async () => {
  const dir = await repo();
  try {
    await mkdir(`${dir}/src`, { recursive: true });
    await writeFile(`${dir}/debug.js`, "tracked file named like scratch\n", "utf8");
    await git(dir, ["add", "debug.js"]);
    await git(dir, ["commit", "--quiet", "-m", "tracked"]);
    await writeFile(`${dir}/debug.js`, "tracked and modified\n", "utf8");
    await writeFile(`${dir}/repro.mjs`, "console.log(1)\n", "utf8");
    await mkdir(`${dir}/scratch/deep`, { recursive: true });
    await writeFile(`${dir}/scratch/deep/x.ts`, "x\n", "utf8");
    await writeFile(`${dir}/src/fix.ts`, "export const fix = 1;\n", "utf8");
    await writeFile(`${dir}/src/fix.test.ts`, "// regression test\n", "utf8");
    await writeFile(`${dir}/.gitignore`, "poc.log\n", "utf8");
    await writeFile(`${dir}/poc.log`, "ignored\n", "utf8");
    const { moved, failed } = await setAsideScratchFiles(dir, RUN_ID);
    assert.deepEqual(moved.sort(), ["repro.mjs", "scratch/deep/x.ts"]);
    assert.deepEqual(failed, []);
    assert.equal(await readFile(`${dir}/.osa/runs/${RUN_ID}/reviewer-scratch/repro.mjs`, "utf8"), "console.log(1)\n", "kept, not deleted");
    assert.equal(await readFile(`${dir}/.osa/runs/${RUN_ID}/reviewer-scratch/scratch/deep/x.ts`, "utf8"), "x\n");
    assert.equal(await readFile(`${dir}/debug.js`, "utf8"), "tracked and modified\n");
    assert.equal(await readFile(`${dir}/src/fix.ts`, "utf8"), "export const fix = 1;\n");
    assert.equal(await readFile(`${dir}/poc.log`, "utf8"), "ignored\n");
    await assert.rejects(readFile(`${dir}/repro.mjs`, "utf8"));
  } finally {
    await cleanup(dir);
  }
});

test("setAsideScratchFiles never moves a source file that other files import, nor a file that was in the tree before the turn", async () => {
  const dir = await repo();
  try {
    await mkdir(`${dir}/src`, { recursive: true });
    await writeFile(`${dir}/src/debug.ts`, "export const debug = 1;\n", "utf8");
    await writeFile(`${dir}/src/index.ts`, "import { debug } from './debug.ts';\nconsole.log(debug);\n", "utf8");
    await writeFile(`${dir}/demo.md`, "the user's own notes, untracked before the turn\n", "utf8");
    await writeFile(`${dir}/repro.mjs`, "console.log(1)\n", "utf8");
    const { moved } = await setAsideScratchFiles(dir, RUN_ID, { untrackedBefore: new Set(["demo.md"]) });
    assert.deepEqual(moved, ["repro.mjs"]);
    assert.equal(await readFile(`${dir}/src/debug.ts`, "utf8"), "export const debug = 1;\n");
    assert.equal(await readFile(`${dir}/demo.md`, "utf8"), "the user's own notes, untracked before the turn\n");
  } finally {
    await cleanup(dir);
  }
});

test("setAsideScratchFiles takes a throwaway script the reviewer committed itself out of the working tree, and keeps it under .osa/", async () => {
  const dir = await repo();
  try {
    const base = (await git(dir, ["rev-parse", "HEAD"])).trim();
    await writeFile(`${dir}/repro.mjs`, "console.log(1)\n", "utf8");
    await writeFile(`${dir}/foo.txt`, "v1\n", "utf8");
    await git(dir, ["add", "-A"]);
    await git(dir, ["commit", "--quiet", "-m", "fix"]);
    const { moved } = await setAsideScratchFiles(dir, RUN_ID, { sinceCommit: base });
    assert.deepEqual(moved, ["repro.mjs"]);
    assert.equal(await readFile(`${dir}/.osa/runs/${RUN_ID}/reviewer-scratch/repro.mjs`, "utf8"), "console.log(1)\n");
    assert.equal(await readFile(`${dir}/foo.txt`, "utf8"), "v1\n", "the real fix stays");
  } finally {
    await cleanup(dir);
  }
});

class FakeAdapter implements ProviderAdapter {
  readonly id = "claude-code" as const;
  preflight(): Promise<PreflightReport> {
    throw new Error("not used");
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    return { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    return raw.exitCode === 0 ? { ok: true, record: null, failure: null } : { ok: false, record: null, failure: new InternalError("fake-cli failed") };
  }
}

function reviewerReq(dir: string, overrides: Partial<TurnRequest> = {}): TurnRequest {
  return {
    runId: RUN_ID,
    phase: 1,
    turnIndex: 2,
    archetype: "reviewer",
    provider: "claude-code",
    tier: "verification-grade",
    modelOverride: null,
    repoDir: dir,
    specRef: { path: "PHASE_1_SPEC.md", sha256: "9".repeat(64) },
    priorRecord: null,
    prompt: "review",
    timeoutMs: 30_000,
    babyPrdPath: "baby_prd.md",
    contextPath: "context.md",
    expectedArtifactPath: null,
    chatLogId: "run-1",
    chatLogGitignored: true,
    ...overrides,
  };
}

/** A reviewer that never commits: it leaves a throwaway script, a regression test and a fix in the working tree, as a sandboxed provider does. */
async function runLeavingFiles(dir: string, req: TurnRequest): Promise<{ result: Awaited<ReturnType<typeof runTurn>>; before: string; events: MemoryEventSink }> {
  await writeFile(`${dir}/baby_prd.md`, "prd\n", "utf8");
  await writeFile(`${dir}/context.md`, "ctx\n", "utf8");
  await writeFile(`${dir}/PHASE_1_SPEC.md`, "spec\n", "utf8");
  await git(dir, ["add", "baby_prd.md", "context.md", "PHASE_1_SPEC.md"]);
  await git(dir, ["commit", "--quiet", "-m", "artifacts"]);
  const before = (await git(dir, ["rev-parse", "HEAD"])).trim();
  const refs: FileRef[] = [];
  for (const path of ["baby_prd.md", "context.md", "PHASE_1_SPEC.md"]) refs.push({ path, sha256: await sha256File(`${dir}/${path}`) });
  const events = new MemoryEventSink(RUN_ID);
  const run: typeof runProcess = async () => {
    await writeFile(`${dir}/foo.txt`, "v1 fixed\n", "utf8");
    await writeFile(`${dir}/repro.mjs`, "import './foo.txt'\n", "utf8");
    await writeFile(`${dir}/foo.test.ts`, "// regression test for the fix\n", "utf8");
    const draft: HandoffRecord = {
      schema_version: 1,
      run_id: req.runId,
      phase: req.phase,
      turn_index: req.turnIndex,
      role: "reviewer",
      provider: "claude-code",
      model_tier: req.tier,
      started_at: "2026-08-16T10:00:00Z",
      completed_at: "2026-08-16T10:05:00Z",
      repo: { branch: "main", head_before: before, head_after: before, commits: [] },
      spec_ref: req.specRef,
      artifacts_read: refs,
      artifacts_written: [],
      status: "completed",
      work_done: "DEFECT: foo.txt | AC1 | x | expected a, actual b",
      next_steps: [],
      open_questions: [],
      halt: null,
    };
    await writeHandoffRecord(handoffPath(dir, req.runId, req.phase, req.turnIndex, req.archetype, req.provider), draft);
    return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
  };
  const result = await withLiveContext({ repoDir: dir, osaRunId: RUN_ID, events, stallSeconds: 120, noTimers: true }, () => runTurn(req, { adapter: new FakeAdapter(), runProcessFn: run }));
  return { result, before, events };
}

test("runTurn, adversarial reviewer: the product commits the reviewer's fix and its test, but not the throwaway script it left in the repository", async () => {
  const dir = await repo();
  try {
    const { result, before, events } = await runLeavingFiles(dir, reviewerReq(dir, { setAsideScratch: true }));
    assert.equal(result.outcome.ok, true);
    const head = result.record?.repo.head_after ?? "";
    assert.deepEqual([...(await changedPaths(dir, before, head))].sort(), ["foo.test.ts", "foo.txt"]);
    assert.equal((await git(dir, ["ls-files", "repro.mjs"])).trim(), "", "not tracked");
    assert.equal((await git(dir, ["status", "--short", "--", ":(top)", ":(exclude,top).osa"])).trim(), "", "and not left in the working tree either");
    assert.equal(await readFile(`${dir}/.osa/runs/${RUN_ID}/reviewer-scratch/repro.mjs`, "utf8"), "import './foo.txt'\n");
    assert.ok(result.chatLogWarnings.some((w) => w.includes("repro.mjs") && w.includes("not committed")), "a warning names it");
    await new Promise((resolve) => setImmediate(resolve));
    const event = events.events.find((e) => e.event === "reviewer_scratch_set_aside");
    assert.deepEqual(event?.data["files"], ["repro.mjs"]);
  } finally {
    await cleanup(dir);
  }
});

test("runTurn, without the setting (standard reviewer, any builder): the commit is what it always was, and sweeps in the file", async () => {
  const dir = await repo();
  try {
    const { result, before } = await runLeavingFiles(dir, reviewerReq(dir));
    const head = result.record?.repo.head_after ?? "";
    assert.deepEqual([...(await changedPaths(dir, before, head))].sort(), ["foo.test.ts", "foo.txt", "repro.mjs"]);
    assert.equal(result.chatLogWarnings.length, 0);
  } finally {
    await cleanup(dir);
  }
});
