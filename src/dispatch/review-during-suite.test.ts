// `build.reviewDuringSuite`: the suite gate and the reviewer turn run at the same time. Real temporary git repositories, fake provider adapters and a
// controllable fake suite gate; no real provider is spawned. Overlap is proved by each side waiting for the other to have started (a sequential run would
// never get past the wait), never by comparing clock times, so no test depends on which of the two goes first or on timing.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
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
    work_done: "did work",
    next_steps: [],
    open_questions: [],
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

function asResumeStart(result: Awaited<ReturnType<typeof planTurnResumeFromLedger>>): TurnResumeStart {
  assert.ok(result !== null && !("refused" in result), `expected a resume plan, got ${JSON.stringify(result)}`);
  return result;
}

type Step = "executor" | "reviewer" | "fix";

interface RunnerHooks {
  /** Called inside the reviewer's provider call, before it does its work. May wait. */
  readonly onReviewer?: () => Promise<void>;
  /** The reviewer also commits this file (a change to the code under review). */
  readonly reviewerCommits?: string;
  /** The provider call of this step ends as a failed turn (exit 1) after any `onReviewer` wait. */
  readonly failStep?: Step;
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
      if (hooks.reviewerCommits !== undefined) await commitFile(dir, hooks.reviewerCommits, "reviewer change\n", `reviewer change ${String(turnIndex)}`);
      await commitFile(dir, NEXT_SPEC, `phase 2 spec, attempt ${String(call)}\n`, `turn${String(turnIndex)}`);
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, turnIndex, "reviewer", "claude-code"),
        draft({
          role: "reviewer",
          provider: "claude-code",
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

/** Resolves when `p` does, or throws after a generous wait so a sequential run fails instead of hanging the whole suite. */
async function within(p: Promise<void>, what: string, ms = 30_000): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), ms);
  });
  try {
    await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer);
  }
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
function fakeGate(dir: string, opts: { readonly beforeReview?: readonly ("pass" | "fail")[]; readonly waitFor?: Promise<void>; readonly hang?: boolean } = {}): FakeGate {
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

test("on: the suite and the reviewer run at the same time, each waiting for the other to have started; the reviewer is told the suite is running", async () => {
  await withRepo(async (dir, claude, codex) => {
    const reviewerStarted = deferred();
    const gate = fakeGate(dir, { waitFor: reviewerStarted.promise });
    const runner = stepRunner(dir, ["executor", "reviewer"], {
      onReviewer: async () => {
        reviewerStarted.resolve();
        await within(gate.started, "the suite to start while the reviewer runs");
      },
    });
    const events: string[] = [];
    const result = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: runner,
      preflightFn: fakeHealthyPreflight,
      suiteGate: gate.gate,
      onReviewDuringSuite: (event) => {
        events.push(event);
        return Promise.resolve();
      },
    });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(gate.runs.length, 1, "one suite run, on the code the reviewer was given");
    assert.deepEqual(events, ["review_during_suite_started"], "started once, and no rerun event: the review did not change the code");
    const prompt = reviewerPrompt(claude);
    assert.ok(prompt.includes(REVIEWER_SUITE_IN_PARALLEL_NOTE));
    assert.ok(!prompt.includes("OSA ran the project's test command"), "no verdict is told, there is none yet");
    assert.equal(gate.log.filter((l) => l === "before_review:start").length, 1);
    assert.equal(gate.log.filter((l) => l === "acceptance:start").length, 1);
  });
});

test("on: the suite passed and the reviewer only wrote under the same code state (nothing but the spec): the pass is used, with no second run", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir);
    const result = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["executor", "reviewer"]),
      preflightFn: fakeHealthyPreflight,
      suiteGate: gate.gate,
    });
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(gate.runs.length, 1);
  });
});

test("off (and absent): the suite runs first and ends before the reviewer starts, and the reviewer prompt is the same bytes either way, with the verdict in it", async () => {
  const prompts: string[] = [];
  for (const setting of [undefined, false] as const) {
    await withRepo(async (dir, claude, codex) => {
      const gate = fakeGate(dir);
      let suiteDoneWhenReviewerStarted: boolean | null = null;
      const result = await runDispatch(lightConfig(dir, setting === undefined ? {} : { review_during_suite: setting }), {
        adapters: adaptersFor(claude, codex),
        runProcessFn: stepRunner(dir, ["executor", "reviewer"], { onReviewer: () => ((suiteDoneWhenReviewerStarted = gate.beforeReviewDone()), Promise.resolve()) }),
        preflightFn: fakeHealthyPreflight,
        suiteGate: gate.gate,
      });
      assert.equal(result.ok, true, result.problems.join("; "));
      assert.equal(suiteDoneWhenReviewerStarted, true, "sequential, as today");
      const prompt = reviewerPrompt(claude);
      assert.ok(prompt.includes("OSA ran the project's test command"));
      assert.ok(!prompt.includes(REVIEWER_SUITE_IN_PARALLEL_NOTE));
      // The repository's commit ids differ between runs; compare with them replaced.
      prompts.push(prompt.split(dir).join("<dir>").replace(/[0-9a-f]{40}/g, "<sha>"));
    });
  }
  assert.equal(prompts[0], prompts[1]);
});

test("on, suite fails and the review is fine: the fix turn runs after the review and the phase is not accepted in this run, with the reviewer's work kept", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir, { beforeReview: ["fail", "pass"] });
    const result = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["executor", "reviewer", "fix"]),
      preflightFn: fakeHealthyPreflight,
      suiteGate: gate.gate,
    });
    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.TESTS_NOT_PASSED);
    assert.equal(codex.seenRequests.length, 2, "the fix turn ran on the executor");
    assert.equal(claude.seenRequests.length, 1, "the reviewer ran once");
    assert.deepEqual(
      result.turns.map((t) => t.archetype),
      ["executor", "reviewer", "executor"],
    );
    assert.match(result.problems.join(" "), /not accepted in this run/);
    assert.ok(!gate.log.includes("acceptance:start"), "no acceptance of the phase");
    assert.equal(result.tests?.state, "not_passed");
  });
});

test("on, suite fails again after the fix: the same stop as before, and the note says the reviewer reviewed while the tests ran", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir, { beforeReview: ["fail"] });
    const result = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["executor", "reviewer", "fix"]),
      preflightFn: fakeHealthyPreflight,
      suiteGate: gate.gate,
    });
    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.TESTS_NOT_PASSED);
    assert.match(result.problems.join(" "), /reviewer reviewed the work while the tests ran/);
    assert.equal(codex.seenRequests.length, 2);
  });
});

test("on, suite ok but the reviewer committed changes: the suite runs again on the new HEAD before acceptance, and an event says so", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir);
    const events: [string, Readonly<Record<string, unknown>>][] = [];
    const result = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["executor", "reviewer"], { reviewerCommits: "qux.txt" }),
      preflightFn: fakeHealthyPreflight,
      suiteGate: gate.gate,
      onReviewDuringSuite: (event, data) => {
        events.push([event, data]);
        return Promise.resolve();
      },
    });
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(gate.runs.length, 2, "the first result did not cover the reviewer's commit");
    const head = (await git(dir, ["rev-parse", "HEAD"])).trim();
    assert.equal(gate.runs[1], head, "the second run is on the final HEAD");
    assert.notEqual(gate.runs[0], head);
    assert.deepEqual(
      events.map(([name]) => name),
      ["review_during_suite_started", "review_during_suite_rerun"],
    );
    assert.equal(events[1]?.[1]["tested_commit"], gate.runs[0]);
    assert.ok(result.warnings.some((w) => /does not apply/.test(w)));
    assert.equal(result.tests?.state, "passed");
  });
});

test("on, the reviewer's turn fails while the suite runs: the suite is stopped and finished before runDispatch returns", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir, { hang: true });
    const result = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["executor", "reviewer"], { onReviewer: () => within(gate.started, "the suite to start"), failStep: "reviewer" }),
      preflightFn: fakeHealthyPreflight,
      suiteGate: gate.gate,
    });
    assert.equal(result.ok, false);
    assert.equal(gate.beforeReviewDone(), true, "nothing is left running");
    assert.equal(gate.sawAbort(), true, "the suite was told to stop");
  });
});

test("on, the whole run is cancelled while both run: both stop, and the run ends with a cancellation", async () => {
  await withRepo(async (dir, claude, codex) => {
    const gate = fakeGate(dir, { hang: true });
    const controller = new AbortController();
    const reviewerGone = deferred();
    const runner = stepRunner(dir, ["executor", "reviewer"]);
    const cancelling: typeof runProcess = async (input) => {
      if (claude.seenRequests.length === 0) return runner(input);
      await within(gate.started, "the suite to start");
      controller.abort();
      await new Promise<void>((_, reject) => {
        const signal = currentRunSignal();
        const stop = (): void => {
          reviewerGone.resolve();
          reject(new RunCancelledError("cancelled"));
        };
        if (signal?.aborted === true) stop();
        else signal?.addEventListener("abort", stop, { once: true });
      });
      return runner(input);
    };
    await assert.rejects(
      runCancelScope(controller.signal, () =>
        runDispatch(lightConfig(dir, { review_during_suite: true }), { adapters: adaptersFor(claude, codex), runProcessFn: cancelling, preflightFn: fakeHealthyPreflight, suiteGate: gate.gate }),
      ),
      RunCancelledError,
    );
    await within(reviewerGone.promise, "the reviewer to be stopped");
    assert.equal(gate.beforeReviewDone(), true);
    assert.equal(gate.sawAbort(), true);
  });
});

test("resume: a phase cut off while the review and the suite both ran is resumed with both running again, on the setting it started with", async () => {
  await withRepo(async (dir, claude, codex) => {
    const first = fakeGate(dir, { hang: true });
    const stopped = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["executor", "reviewer"], { onReviewer: () => within(first.started, "the suite to start"), failStep: "reviewer" }),
      preflightFn: fakeHealthyPreflight,
      suiteGate: first.gate,
    });
    assert.equal(stopped.ok, false);
    assert.equal(first.beforeReviewDone(), true, "the interrupted suite is not left running");

    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(lightConfig(dir)) }));
    assert.equal(turnResume.unfinished?.slotIndex, 1, "the reviewer is the unfinished turn");
    const reviewerStarted = deferred();
    const second = fakeGate(dir, { waitFor: reviewerStarted.promise });
    const resumed = await runDispatch(lightConfig(dir, { review_during_suite: true }), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: stepRunner(dir, ["reviewer"], {
        onReviewer: async () => {
          reviewerStarted.resolve();
          await within(second.started, "the suite to start again beside the resumed reviewer");
        },
      }, turnResume.nextTurnIndex),
      preflightFn: fakeHealthyPreflight,
      suiteGate: second.gate,
      turnResume,
    });
    assert.equal(resumed.ok, true, resumed.problems.join("; "));
    assert.equal(second.runs.length, 1);
    assert.ok(reviewerPrompt(claude, claude.seenRequests.length - 1).includes(REVIEWER_SUITE_IN_PARALLEL_NOTE));
  });
});
