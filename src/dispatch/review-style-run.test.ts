// The adversarial reviewer through the run loop (`agents.reviewer.style`): the default reaches the reviewer's prompt, "standard" does not, the DEFECT lines are
// logged as an event, and a reviewer that changes code makes the suite run again before the phase can pass. Real temporary git repositories, fake provider
// adapters and a fake suite gate that reuses a pass only for the same code state; no real provider is spawned.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { ExitCode, InternalError, RunCancelledError, TurnTimeoutError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { currentRunSignal, runCancelScope, runProcess } from "../util/exec.ts";
import { handoffPath } from "../util/paths.ts";
import { sha256File } from "../util/hash.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { runDispatch } from "./run-loop.ts";
import { ADVERSARIAL_SECTION } from "./review-style.ts";
import { withLiveContext } from "./live-turn.ts";
import { MemoryEventSink } from "../osa/events.ts";
import type { PhaseSuiteGate, SuiteVerdict } from "./suite-gate-types.ts";
import { REVIEWER_SUITE_IN_PARALLEL_NOTE } from "./prompt.ts";
import { sameCodeState } from "../osa/suite-gate.ts";
import { planTurnSequence } from "./plan.ts";
import type { TurnResumeStart } from "./turn-resume.ts";
import { planTurnResumeFromLedger } from "./turn-resume.ts";

const GIT_TIMEOUT_MS = 120_000;
const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const NEXT_SPEC = "PHASE_2_SPEC.md";
const PASS_SHA = "c".repeat(40);

function fakeHealthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: [
      { provider: "claude-code", cliFound: true, version: "2.1.211", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] },
      { provider: "codex-cli", cliFound: true, version: "0.128.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] },
    ],
    ok: true,
    problems: [],
  });
}

async function git(repoDir: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd: repoDir, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  return result.stdout;
}

async function commitFile(dir: string, relPath: string, content: string, message: string): Promise<void> {
  await writeFile(`${dir}/${relPath}`, content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}

async function freshRepoWithSpec(): Promise<string> {
  const dir = await mkdtemp(`${await realpath(tmpdir())}/osa-rds-test-`);
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  await commitFile(dir, "PHASE_1_SPEC.md", "spec content\n", "add spec");
  await commitFile(dir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(dir, "context.md", "context content\n", "add context.md");
  await commitFile(dir, "foo.txt", "v0\n", "add foo.txt");
  return dir;
}

function lightConfig(dir: string, overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    run_id: RUN_ID,
    repo_dir: dir,
    executor_providers: ["claude-code", "codex-cli"],
    reviewer_provider: null,
    turn_timeout_ms: 60_000,
    phase: 1,
    spec_path: "PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    is_final_phase: false,
    chat_log_gitignored: true,
    process_level: "light",
    ...overrides,
  };
}

class RecordingFakeAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  readonly seenRequests: TurnRequest[] = [];
  constructor(id: ProviderId) {
    this.id = id;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.seenRequests.push(req);
    return { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("fake-cli timed out") };
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

function draft(overrides: {
  readonly role?: "executor" | "reviewer";
  readonly provider?: ProviderId;
  readonly artifactsRead?: readonly FileRef[];
  readonly artifactsWritten?: readonly FileRef[];
  readonly workDone?: string;
  readonly openQuestions?: readonly string[];
}): HandoffRecord {
  return {
    schema_version: 1,
    run_id: RUN_ID,
    phase: 1,
    turn_index: 0,
    role: overrides.role ?? "executor",
    provider: overrides.provider ?? "codex-cli",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: overrides.artifactsRead ? [...overrides.artifactsRead] : [],
    artifacts_written: overrides.artifactsWritten ? [...overrides.artifactsWritten] : [],
    status: "completed",
    work_done: overrides.workDone ?? "did work",
    next_steps: [],
    open_questions: overrides.openQuestions ? [...overrides.openQuestions] : [],
    halt: null,
  };
}

async function cleanup(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function looprRefs(dir: string): Promise<{ babyPrd: FileRef; context: FileRef; spec: FileRef }> {
  return {
    babyPrd: { path: "baby_prd.md", sha256: await sha256File(`${dir}/baby_prd.md`) },
    context: { path: "context.md", sha256: await sha256File(`${dir}/context.md`) },
    spec: { path: "PHASE_1_SPEC.md", sha256: await sha256File(`${dir}/PHASE_1_SPEC.md`) },
  };
}

type Step = "executor" | "reviewer" | "fix";

interface RunnerHooks {
  /** Called inside the reviewer's provider call, before it does its work. May wait. */
  readonly onReviewer?: () => Promise<void>;
  /** The reviewer also commits this file (a change to the code under review). */
  readonly reviewerCommits?: string;
  /** The provider call of this step ends as a failed turn (exit 1) after any `onReviewer` wait. */
  readonly failStep?: Step;
  /** What the reviewer writes in work_done and open_questions. */
  readonly reviewerWorkDone?: string;
  readonly reviewerOpenQuestions?: readonly string[];
  /** The reviewer leaves this new file in the repository without committing it. */
  readonly reviewerLeaves?: string;
}

/** The provider calls of a light phase with the order given: executor, reviewer, and a fix turn on the executor after it when the plan says so. */
function stepRunner(dir: string, order: readonly Step[], hooks: RunnerHooks = {}, firstTurnIndex = 0): typeof runProcess {
  let call = 0;
  return async () => {
    const step = order[call] as Step;
    call += 1;
    const refs = await looprRefs(dir);
    const executorRead: FileRef[] = [refs.babyPrd, refs.context, refs.spec];
    const turnIndex = firstTurnIndex + call - 1;
    if (step === "reviewer") await hooks.onReviewer?.();
    if (hooks.failStep === step) return { exitCode: 1, signal: null, stdout: "", stderr: "turn failed", durationMs: 1, timedOut: false };
    if (step === "executor") {
      await commitFile(dir, "bar.txt", "v1\n", `turn${String(turnIndex)}`);
      await writeHandoffRecord(handoffPath(dir, RUN_ID, 1, turnIndex, "executor", "codex-cli"), draft({ artifactsRead: executorRead, artifactsWritten: [{ path: "bar.txt", sha256: "a".repeat(64) }] }));
    } else if (step === "reviewer") {
      if (hooks.reviewerLeaves !== undefined) await writeFile(`${dir}/${hooks.reviewerLeaves}`, "throwaway\n", "utf8");
      if (hooks.reviewerCommits !== undefined) await commitFile(dir, hooks.reviewerCommits, "reviewer change\n", `reviewer change ${String(turnIndex)}`);
      await commitFile(dir, NEXT_SPEC, `phase 2 spec, attempt ${String(call)}\n`, `turn${String(turnIndex)}`);
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, turnIndex, "reviewer", "claude-code"),
        draft({
          role: "reviewer",
          provider: "claude-code",
          ...(hooks.reviewerWorkDone !== undefined ? { workDone: hooks.reviewerWorkDone } : {}),
          ...(hooks.reviewerOpenQuestions !== undefined ? { openQuestions: hooks.reviewerOpenQuestions } : {}),
          artifactsRead: [...executorRead, { path: "bar.txt", sha256: "a".repeat(64) }],
          artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }],
        }),
      );
    } else {
      await commitFile(dir, "baz.txt", "v1\n", `turn${String(turnIndex)}`);
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, turnIndex, "executor", "codex-cli"),
        draft({ artifactsRead: [...executorRead, { path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }], artifactsWritten: [{ path: "baz.txt", sha256: "a".repeat(64) }] }),
      );
    }
    return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
  };
}
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

interface FakeGate {
  readonly gate: PhaseSuiteGate;
  readonly log: string[];
  /** Commits the suite was run on (not reused). */
  readonly runs: string[];
  readonly started: Promise<void>;
  /** Set once the `before_review` call has returned or thrown. */
  readonly beforeReviewDone: () => boolean;
  readonly sawAbort: () => boolean;
}

/**
 * A suite gate that behaves as the real one does about code states: a pass is reused for a commit holding the same code, anything else runs the suite again.
 * `beforeReview[n]` says what the nth `before_review` run returns; with `waitFor`, the first one does not end before that promise resolves (the reviewer started).
 */
function fakeGate(dir: string, opts: { readonly beforeReview?: readonly ("pass" | "fail")[]; readonly acceptance?: "pass" | "fail"; readonly waitFor?: Promise<void>; readonly hang?: boolean } = {}): FakeGate {
  const log: string[] = [];
  const runs: string[] = [];
  const started = deferred();
  let beforeCalls = 0;
  let lastPass: string | null = null;
  let done = false;
  let aborted = false;
  // The next spec lives at the repo root in this fixture (a real build keeps it under runs/, which the real gate ignores), so it is not code here either.
  const same = async (a: string, b: string): Promise<boolean> => (await sameCodeState(dir, a, b)) || (await git(dir, ["diff", "--name-only", `${a}..${b}`])).trim() === NEXT_SPEC;
  const gate: PhaseSuiteGate = {
    sameCodeState: same,
    verify: async ({ point }) => {
      log.push(`${point}:start`);
      const head = (await git(dir, ["rev-parse", "HEAD"])).trim();
      try {
        if (point === "acceptance") {
          if (lastPass !== null && (await same(lastPass, head))) return { kind: "passed", testedCommit: lastPass, reused: true, entryId: "reused", durationMs: 1 };
          runs.push(head);
          if (opts.acceptance === "fail") return { kind: "not_passed", testedCommit: head, result: "failed", entryId: "acceptance-fail", logPath: null, baseline: "new" };
          lastPass = head;
          return { kind: "passed", testedCommit: head, reused: false, entryId: "acceptance-run", durationMs: 1 };
        }
        const call = beforeCalls;
        beforeCalls += 1;
        started.resolve();
        if (opts.hang === true) {
          const signal = currentRunSignal();
          await new Promise<void>((resolve) => {
            if (signal?.aborted === true) resolve();
            signal?.addEventListener("abort", () => resolve(), { once: true });
          });
          aborted = currentRunSignal()?.aborted === true;
          return { kind: "not_passed", testedCommit: head, result: "cancelled", entryId: "cancelled", logPath: null, baseline: "new" };
        }
        if (call === 0 && opts.waitFor !== undefined) await opts.waitFor;
        runs.push(head);
        if ((opts.beforeReview?.[Math.min(call, (opts.beforeReview?.length ?? 1) - 1)] ?? "pass") === "fail") {
          return { kind: "not_passed", testedCommit: head, result: "failed", entryId: `fail-${String(call)}`, logPath: null, baseline: "new" };
        }
        lastPass = head;
        return { kind: "passed", testedCommit: head, reused: false, entryId: `pass-${String(call)}`, durationMs: 1 };
      } finally {
        log.push(`${point}:end`);
        if (point === "before_review") done = true;
      }
    },
  };
  return { gate, log, runs, started: started.promise, beforeReviewDone: () => done, sawAbort: () => aborted };
}

function adaptersFor(claude: RecordingFakeAdapter, codex: RecordingFakeAdapter): Partial<AdapterRegistry> {
  return { "claude-code": claude, "codex-cli": codex };
}

function reviewerPrompt(claude: RecordingFakeAdapter, index = 0): string {
  return (claude.seenRequests[index] as TurnRequest).prompt;
}

async function withRepo(fn: (dir: string, claude: RecordingFakeAdapter, codex: RecordingFakeAdapter) => Promise<void>): Promise<void> {
  const dir = await freshRepoWithSpec();
  try {
    await fn(dir, new RecordingFakeAdapter("claude-code"), new RecordingFakeAdapter("codex-cli"));
  } finally {
    await cleanup(dir);
  }
}


const SECTION_HEAD = "ADVERSARIAL REVIEW MODE";

async function runLight(dir: string, claude: RecordingFakeAdapter, codex: RecordingFakeAdapter, config: Partial<RunConfig>, hooks: RunnerHooks, gate: FakeGate, extra: Partial<Parameters<typeof runDispatch>[1]> = {}) {
  return runDispatch(lightConfig(dir, config), {
    adapters: adaptersFor(claude, codex),
    runProcessFn: stepRunner(dir, ["executor", "reviewer"], hooks),
    preflightFn: fakeHealthyPreflight,
    suiteGate: gate.gate,
    ...extra,
  });
}

test("a run that does not name a reviewer style gives the reviewer the adversarial section, last; \"standard\" gives the old prompt without it", async () => {
  const prompts: Record<string, string> = {};
  for (const style of [undefined, "adversarial", "standard"] as const) {
    await withRepo(async (dir, claude, codex) => {
      const result = await runLight(dir, claude, codex, style === undefined ? {} : { reviewer_style: style }, {}, fakeGate(dir));
      assert.equal(result.ok, true, result.problems.join("; "));
      prompts[style ?? "absent"] = reviewerPrompt(claude).split(dir).join("<dir>").replace(/[0-9a-f]{40}/g, "<sha>");
    });
  }
  assert.ok(prompts["absent"]?.includes(SECTION_HEAD));
  assert.equal(prompts["absent"], prompts["adversarial"], "absent is the default, adversarial");
  assert.ok(prompts["adversarial"]?.endsWith(ADVERSARIAL_SECTION));
  assert.ok(!(prompts["standard"] ?? "").includes(SECTION_HEAD));
  assert.equal(prompts["adversarial"], `${prompts["standard"] as string}\n\n${ADVERSARIAL_SECTION}`, "the only difference is the section at the end");
});

test("the builders' prompts do not change with the reviewer style", async () => {
  const builderPrompts: string[] = [];
  for (const style of ["adversarial", "standard"] as const) {
    await withRepo(async (dir, claude, codex) => {
      await runLight(dir, claude, codex, { reviewer_style: style }, {}, fakeGate(dir));
      builderPrompts.push((codex.seenRequests[0] as TurnRequest).prompt.split(dir).join("<dir>").replace(/[0-9a-f]{40}/g, "<sha>"));
    });
  }
  assert.equal(builderPrompts[0], builderPrompts[1]);
  assert.ok(!(builderPrompts[0] as string).includes(SECTION_HEAD));
});

async function eventsOf(config: Partial<RunConfig>, hooks: RunnerHooks): Promise<MemoryEventSink> {
  const sink = new MemoryEventSink(RUN_ID);
  await withRepo(async (dir, claude, codex) => {
    const result = await withLiveContext({ repoDir: dir, osaRunId: RUN_ID, events: sink, stallSeconds: 120, noTimers: true }, () => runLight(dir, claude, codex, config, hooks, fakeGate(dir)));
    assert.equal(result.ok, true, result.problems.join("; "));
    await new Promise((resolve) => setImmediate(resolve));
  });
  return sink;
}

test("the reviewer's DEFECT lines and NO DEFECTS FOUND become one reviewer_defects event each, with counts, files and criteria and no failing input", async () => {
  const found = await eventsOf({}, { reviewerWorkDone: "DEFECT: src/a.ts | AC2 | SECRET-INPUT-1 | expected 1, actual 2\nDEFECT: src/b.ts | AC3 | x | expected a, actual b\nDEFECT: broken line", reviewerOpenQuestions: ["note"] });
  const event = found.events.find((e) => e.event === "reviewer_defects");
  assert.ok(event !== undefined);
  assert.deepEqual(
    { ...event.data, run_id: undefined },
    { phase: 1, run_id: undefined, turn_index: 1, provider: "claude-code", verdict: "defects", defects: 3, malformed: 1, no_defects_found: false, files: ["src/a.ts", "src/b.ts"], criteria: ["AC2", "AC3"] },
  );
  assert.ok(!JSON.stringify(event.data).includes("SECRET-INPUT-1"), "the failing input stays in the record, not the event");

  const clean = await eventsOf({}, { reviewerWorkDone: "Went through every criterion. NO DEFECTS FOUND" });
  const none = clean.events.find((e) => e.event === "reviewer_defects");
  assert.equal(none?.data["verdict"], "none");
  assert.equal(none?.data["defects"], 0);

  const silent = await eventsOf({}, {});
  assert.equal(silent.events.find((e) => e.event === "reviewer_defects")?.data["verdict"], "unreported");
});

test("a malformed DEFECT line never puts its text, the failing input included, into the event", async () => {
  const found = await eventsOf({}, { reviewerWorkDone: "DEFECT: src/a.ts | LEAK-INPUT-1 | expected 1, actual 2\nDEFECT: LEAK-INPUT-2 is the input\nDEFECT: LEAK-INPUT-3|1|x|e\nDEFECT: src/c.ts | 4 | LEAK-INPUT-4 | LEAK-5 |" });
  const event = found.events.find((e) => e.event === "reviewer_defects");
  assert.ok(event !== undefined);
  assert.ok(!JSON.stringify(event.data).includes("LEAK"), JSON.stringify(event.data));
  assert.equal(event.data["defects"], 4);
});

test('with "standard" no reviewer_defects event is logged, whatever the reviewer wrote', async () => {
  const sink = await eventsOf({ reviewer_style: "standard" }, { reviewerWorkDone: "DEFECT: a | 1 | b | c" });
  assert.deepEqual(sink.names().filter((n) => n === "reviewer_defects"), []);
});

test("a reviewer that changes code gets the suite run again on the new HEAD before the phase passes (sequential, no review during the suite)", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir);
    const result = await runLight(dir, claude, codex, {}, { reviewerCommits: "qux.txt" }, gate);
    assert.equal(result.ok, true, result.problems.join("; "));
    const head = (await git(dir, ["rev-parse", "HEAD"])).trim();
    assert.equal(gate.runs.length, 2, "once before the review, once on the code the reviewer left");
    assert.equal(gate.runs[1], head);
    assert.notEqual(gate.runs[0], head);
    assert.equal(result.tests?.state, "passed");
    assert.equal(result.tests?.commit, head);
  });
});

test("when that second run fails, the phase is not accepted: TESTS_NOT_PASSED, with the work kept", async () => {
  await withRepo(async (dir, claude, codex) => {
    const result = await runLight(dir, claude, codex, {}, { reviewerCommits: "qux.txt" }, fakeGate(dir, { acceptance: "fail" }));
    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.TESTS_NOT_PASSED);
    assert.equal((await git(dir, ["show", "HEAD:qux.txt"])).trim(), "reviewer change");
  });
});

test("a reviewer that changes only the next spec costs no second run", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir);
    const result = await runLight(dir, claude, codex, {}, {}, gate);
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(gate.runs.length, 1);
  });
});

test("a throwaway script the reviewer leaves in the repository is not committed in an adversarial run, and the run still passes; the old style commits it as before", async () => {
  await withRepo(async (dir, claude, codex) => {
    const result = await runLight(dir, claude, codex, {}, { reviewerLeaves: "repro.mjs" }, fakeGate(dir));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal((await git(dir, ["ls-files", "repro.mjs"])).trim(), "");
    assert.equal(await readFile(`${dir}/.osa/runs/${RUN_ID}/reviewer-scratch/repro.mjs`, "utf8"), "throwaway\n");
    assert.ok(result.warnings.some((w) => w.includes("repro.mjs")));
  });
  await withRepo(async (dir, claude, codex) => {
    const result = await runLight(dir, claude, codex, { reviewer_style: "standard" }, { reviewerLeaves: "repro.mjs" }, fakeGate(dir));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal((await git(dir, ["ls-files", "repro.mjs"])).trim(), "repro.mjs");
  });
});
