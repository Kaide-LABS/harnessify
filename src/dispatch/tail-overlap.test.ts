// `build.parallel.tailOverlap`, at the run loop: after a deterministic seam check whose cheap checks passed, the full suite on the merge runs BESIDE the
// narrowed turn (the one that only writes the next phase's spec) and its result is applied once the turn has ended. Real git, the combine record sealed as the
// pipeline seals it, fake provider adapters and a controllable fake suite gate; no provider is spawned. Overlap is proved by each side waiting for the other to
// have started (a sequential run never gets past the wait), never by comparing clock times.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExitCode, InternalError, RunCancelledError, TurnTimeoutError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { currentRunSignal, runCancelScope, runProcess } from "../util/exec.ts";
import { sha256Bytes, sha256File } from "../util/hash.ts";
import { combineHashPath, combinePath, handoffPath } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { commitsBetween } from "../verify/git.ts";
import { runCombinedReview, type CombinedReviewInput } from "./parts-review.ts";
import { FileEventSink, MemoryEventSink, eventsPath } from "../osa/events.ts";
import { withLiveContext } from "./live-turn.ts";
import { ADVERSARIAL_SECTION, seamCheckAdversarialNote } from "./review-style.ts";
import { reviewerScratchDir } from "./scratch-guard.ts";
import type { SeamCheck } from "./prompt.ts";
import type { RunDispatchDeps } from "./run-loop.ts";
import type { PhaseSuiteGate, SuiteVerdict } from "./suite-gate-types.ts";

const GIT_TIMEOUT_MS = 120_000;
const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const SECOND_ATTEMPT = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const NEXT_SPEC = "PHASE_2_SPEC.md";
const OK_RAW: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };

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

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout.trim();
}

async function commitFile(dir: string, relPath: string, content: string, message: string): Promise<void> {
  await writeFile(join(dir, relPath), content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}

function draft(runId: string, overrides: { readonly role?: "executor" | "reviewer"; readonly artifactsRead?: readonly FileRef[]; readonly artifactsWritten?: readonly FileRef[]; readonly workDone?: string }): HandoffRecord {
  return {
    schema_version: 1,
    run_id: runId,
    phase: 1,
    turn_index: 0,
    role: overrides.role ?? "executor",
    provider: "claude-code",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...(overrides.artifactsRead ?? [])],
    artifacts_written: [...(overrides.artifactsWritten ?? [])],
    status: "completed",
    work_done: overrides.workDone ?? "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

async function blobSha(dir: string, rev: string, path: string): Promise<string> {
  const result = await runProcess({ command: "git", args: ["cat-file", "blob", `${rev}:${path}`], cwd: dir, timeoutMs: GIT_TIMEOUT_MS, binaryStdout: true });
  return sha256Bytes(Buffer.from(result.stdout, "latin1"));
}

interface Fixture {
  readonly dir: string;
  readonly base: string;
  readonly merge: string;
  readonly artifacts: { readonly babyPrd: FileRef; readonly context: FileRef; readonly spec: FileRef };
  readonly parts: readonly FileRef[];
}

/** A main repository whose HEAD is the merge of two part branches, with the combine record of that merge written and sealed as the pipeline leaves it. */
async function mergedRepo(): Promise<Fixture> {
  const dir = await mkdtemp(join(tmpdir(), "osa-tail-overlap-"));
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  await commitFile(dir, "PHASE_1_SPEC.md", "spec content\n", "add spec");
  await commitFile(dir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(dir, "context.md", "context content\n", "add context.md");
  await commitFile(dir, "foo.txt", "v0\n", "add foo.txt");
  const base = await git(dir, ["rev-parse", "HEAD"]);
  await git(dir, ["checkout", "--quiet", "-b", "part-a"]);
  await commitFile(dir, "a.txt", "A-LINE\n", "part a");
  await git(dir, ["checkout", "--quiet", "main"]);
  await git(dir, ["checkout", "--quiet", "-b", "part-b"]);
  await commitFile(dir, "b.txt", "B-LINE\n", "part b");
  await git(dir, ["checkout", "--quiet", "main"]);
  await git(dir, ["merge", "--quiet", "--no-ff", "-m", "merge parts", "part-a", "part-b"]);
  const merge = await git(dir, ["rev-parse", "HEAD"]);
  const artifacts = {
    babyPrd: { path: "baby_prd.md", sha256: await sha256File(join(dir, "baby_prd.md")) },
    context: { path: "context.md", sha256: await sha256File(join(dir, "context.md")) },
    spec: { path: "PHASE_1_SPEC.md", sha256: await sha256File(join(dir, "PHASE_1_SPEC.md")) },
  };
  const parts: FileRef[] = [
    { path: "a.txt", sha256: await blobSha(dir, merge, "a.txt") },
    { path: "b.txt", sha256: await blobSha(dir, merge, "b.txt") },
  ];
  const record = {
    ...draft(RUN_ID, { artifactsWritten: parts }),
    repo: { branch: "main", head_before: base, head_after: merge, commits: await commitsBetween(dir, base, merge) },
    spec_ref: artifacts.spec,
    work_done: "COMBINE-RECORD-MARKER",
  } as HandoffRecord;
  const path = combinePath(dir, RUN_ID, 1);
  await writeHandoffRecord(path, record);
  await writeFile(combineHashPath(dir, RUN_ID, 1), `${await sha256File(path)}\n`, "utf8");
  return { dir, base, merge, artifacts, parts };
}

function config(dir: string, runId = RUN_ID): RunConfig {
  return {
    run_id: runId,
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
  };
}

function input(f: Fixture, overrides: Partial<CombinedReviewInput> = {}): CombinedReviewInput {
  return { config: config(f.dir), osaRunId: RUN_ID, baseSha: f.base, mergeSha: f.merge, extraWriterProviders: [], ...overrides };
}

type Step = "narrowed" | "fix";

interface StepOptions {
  /** Runs inside the narrowed turn's provider call, before it writes anything. May wait. */
  readonly onNarrowed?: () => Promise<void>;
  /** The narrowed turn also commits this file, or these files (a change to the code, which it was told not to make). */
  readonly alsoCommits?: string | readonly string[];
  /** The narrowed turn also leaves these new files in the working tree without committing them. */
  readonly alsoLeaves?: readonly string[];
  /** What the turn writes in work_done. */
  readonly workDone?: string;
  readonly runId?: string;
}

function steps(f: Fixture, order: readonly Step[], opts: StepOptions = {}, firstTurnIndex = 0): typeof runProcess {
  let call = 0;
  const runId = opts.runId ?? RUN_ID;
  return async () => {
    const step = order[call] as Step;
    const turnIndex = firstTurnIndex + call;
    call += 1;
    if (step === "narrowed") {
      await opts.onNarrowed?.();
      for (const file of [opts.alsoCommits ?? []].flat()) await commitFile(f.dir, file, "changed by the turn\n", "code change");
      for (const file of opts.alsoLeaves ?? []) await writeFile(join(f.dir, file), "left by the turn\n", "utf8");
      await commitFile(f.dir, NEXT_SPEC, `phase 2 spec ${String(turnIndex)}\n`, "next spec");
      await writeHandoffRecord(
        handoffPath(f.dir, runId, 1, turnIndex, "reviewer", "claude-code"),
        draft(runId, {
          role: "reviewer",
          ...(opts.workDone !== undefined ? { workDone: opts.workDone } : {}),
          artifactsRead: [f.artifacts.babyPrd, f.artifacts.context, f.artifacts.spec, ...f.parts],
          artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(join(f.dir, NEXT_SPEC)) }],
        }),
      );
    } else {
      await commitFile(f.dir, "fix.txt", "fixed\n", "fix");
      await writeHandoffRecord(
        handoffPath(f.dir, runId, 1, turnIndex, "executor", "codex-cli"),
        draft(runId, {
          // The fix turn continues the narrowed turn, so it reads what that turn wrote (the continuity check C5 demands it).
          artifactsRead: [f.artifacts.babyPrd, f.artifacts.context, f.artifacts.spec, ...f.parts, { path: NEXT_SPEC, sha256: await sha256File(join(f.dir, NEXT_SPEC)) }],
          artifactsWritten: [{ path: "fix.txt", sha256: await sha256File(join(f.dir, "fix.txt")) }],
        }),
      );
    }
    return OK_RAW;
  };
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Resolves when `p` does, or fails after a generous wait so a sequential run fails instead of hanging the suite. */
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
  /** `point:start` / `point:end` in order. */
  readonly log: string[];
  /** The commits the suite really ran on (a reused pass is not here). */
  readonly runs: string[];
  readonly started: Promise<void>;
  readonly beforeReviewDone: () => boolean;
  readonly sawAbort: () => boolean;
}

interface GateOptions {
  /** What the nth `before_review` run returns; the last entry repeats. Default: pass. */
  readonly beforeReview?: readonly ("pass" | "fail")[];
  /** The first `before_review` run does not end before this resolves. */
  readonly waitFor?: Promise<void>;
  /** The first `before_review` run waits for the run to be cancelled, and then ends as cancelled. */
  readonly hang?: boolean;
  /** What the acceptance call answers when the pass cannot be reused. Default: pass. */
  readonly acceptance?: "pass" | "fail";
}

function fakeGate(dir: string, opts: GateOptions = {}): FakeGate {
  const log: string[] = [];
  const runs: string[] = [];
  const started = deferred();
  let beforeCalls = 0;
  let done = false;
  let aborted = false;
  let lastPass: string | null = null;
  const same = async (a: string, b: string): Promise<boolean> => a === b || (await git(dir, ["diff", "--name-only", `${a}..${b}`])) === NEXT_SPEC;
  const gate: PhaseSuiteGate = {
    willRun: () => true,
    sameCodeState: same,
    verify: async ({ point }) => {
      log.push(`${point}:start`);
      const head = await git(dir, ["rev-parse", "HEAD"]);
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

function seamFor(opts: { readonly deferred: boolean }): SeamCheck {
  return {
    parts: [
      { letter: "A", files: ["a.txt"] },
      { letter: "B", files: ["b.txt"] },
    ],
    verified: ["part_reviews: passed - no part reviewer reported an open problem", "part_files: passed - each part changed only its declared files", ...(opts.deferred ? [] : ["suite: passed - the full suite passed"])],
    ...(opts.deferred ? { suiteDeferred: true } : {}),
  };
}

interface Run {
  readonly events: [string, Readonly<Record<string, unknown>>][];
  readonly claude: RecordingFakeAdapter;
  readonly codex: RecordingFakeAdapter;
}

function deps(run: Run, gate: FakeGate, runner: typeof runProcess, extra: Partial<RunDispatchDeps> = {}): { suiteGate: PhaseSuiteGate; dispatchDeps: Omit<RunDispatchDeps, "suiteGate" | "combineSeed" | "extraWriterProviders"> } {
  const adapters: Partial<AdapterRegistry> = { "claude-code": run.claude, "codex-cli": run.codex };
  return {
    suiteGate: gate.gate,
    dispatchDeps: {
      adapters,
      runProcessFn: runner,
      preflightFn: fakeHealthyPreflight,
      seamCheck: seamFor({ deferred: true }),
      tailOverlap: true,
      onReviewDuringSuite: (event, data) => {
        run.events.push([event, data]);
        return Promise.resolve();
      },
      ...extra,
    },
  };
}

async function withFixture(fn: (f: Fixture, run: Run) => Promise<void>): Promise<void> {
  const f = await mergedRepo();
  try {
    await fn(f, { events: [], claude: new RecordingFakeAdapter("claude-code"), codex: new RecordingFakeAdapter("codex-cli") });
  } finally {
    await rm(f.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test("overlap: the suite and the narrowed turn run at the same time (each waits for the other to have started), the suite runs once, and the pass is used", async () => {
  await withFixture(async (f, run) => {
    const turnStarted = deferred();
    const gate = fakeGate(f.dir, { waitFor: turnStarted.promise });
    const runner = steps(f, ["narrowed"], {
      onNarrowed: async () => {
        turnStarted.resolve();
        await within(gate.started, "the suite to start while the narrowed turn runs");
      },
    });
    const result = await runCombinedReview(input(f), deps(run, gate, runner));
    assert.equal(result.ok, true, result.reason ?? "");
    assert.deepEqual(gate.runs, [f.merge], "one suite run, on the merge the turn was given");
    assert.deepEqual(gate.log, ["before_review:start", "before_review:end"], "the suite gate was asked for once, and acceptance reused the pass without asking again");
    assert.deepEqual(
      run.events.map(([name]) => name),
      ["tail_overlap_started", "tail_overlap_done"],
    );
    const done = run.events[1]?.[1] ?? {};
    assert.equal(done["suite_result"], "passed");
    assert.equal(done["tested_commit"], f.merge);
    assert.equal(done["rerun"], false);
    assert.equal(typeof done["suite_ms"], "number");
    assert.equal(typeof done["turn_ms"], "number");
    assert.equal(typeof done["overlap_ms"], "number");
    assert.equal(done["saved_ms"], done["overlap_ms"], "with no rerun, the overlap is what was saved");
    assert.equal(run.codex.seenRequests.length, 0, "no fix turn");
    assert.equal(run.claude.seenRequests.length, 1);
  });
});

test("overlap: the turn is told the suite runs beside it and is applied by Harnessify, not that a result is recorded, and is still told not to review", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    const result = await runCombinedReview(input(f), deps(run, gate, steps(f, ["narrowed"])));
    assert.equal(result.ok, true, result.reason ?? "");
    const prompt = (run.claude.seenRequests[0] as TurnRequest).prompt;
    assert.match(prompt, /SEAM CHECK ALREADY DONE, EXCEPT THE SUITE/);
    assert.match(prompt, /running on this exact commit beside this turn, and Harnessify applies its result/);
    assert.match(prompt, /This is NOT a review\. Do NOT review, read or change any part's code/);
    assert.ok(!prompt.includes("already recorded"), "no result is claimed");
    assert.ok(!prompt.includes("suite: passed"), "the suite line is not listed as a passed check");
    assert.ok(!prompt.includes("run the scoped tests that cover it"), "the generic reviewer suite note is not added to a turn that must not review");
    assert.ok(prompt.includes("part_files: passed"));
  });
});

test("overlap off (tailOverlap absent): the suite runs first and has ended before the turn starts, and the turn is told the result is recorded", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    let suiteDoneWhenTurnStarted: boolean | null = null;
    const runner = steps(f, ["narrowed"], { onNarrowed: () => ((suiteDoneWhenTurnStarted = gate.beforeReviewDone()), Promise.resolve()) });
    const off = deps(run, gate, runner, { seamCheck: seamFor({ deferred: false }) });
    const { tailOverlap: _unused, ...withoutFlag } = off.dispatchDeps;
    const result = await runCombinedReview(input(f), { suiteGate: off.suiteGate, dispatchDeps: withoutFlag });
    assert.equal(result.ok, true, result.reason ?? "");
    assert.equal(suiteDoneWhenTurnStarted, true, "sequential, as before");
    assert.deepEqual(run.events, [], "no overlap events");
    assert.match((run.claude.seenRequests[0] as TurnRequest).prompt, /its result for this exact commit is already recorded/);
  });
});

test("overlap needs the deferred seam check: a flag with a seam check that is not deferred keeps the suite first", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    let suiteDoneWhenTurnStarted: boolean | null = null;
    const runner = steps(f, ["narrowed"], { onNarrowed: () => ((suiteDoneWhenTurnStarted = gate.beforeReviewDone()), Promise.resolve()) });
    const result = await runCombinedReview(input(f), deps(run, gate, runner, { seamCheck: seamFor({ deferred: false }) }));
    assert.equal(result.ok, true, result.reason ?? "");
    assert.equal(suiteDoneWhenTurnStarted, true);
    assert.deepEqual(run.events, []);
  });
});

test("overlap, the turn also commits code: the suite result does not cover it, so the suite runs again on the final HEAD before the phase is accepted, and an event says so", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    const result = await runCombinedReview(input(f), deps(run, gate, steps(f, ["narrowed"], { alsoCommits: "qux.txt" })));
    assert.equal(result.ok, true, result.reason ?? "");
    const head = await git(f.dir, ["rev-parse", "HEAD"]);
    assert.equal(gate.runs.length, 2);
    assert.equal(gate.runs[0], f.merge);
    assert.equal(gate.runs[1], head, "the second run is on the final HEAD");
    const names = run.events.map(([name]) => name);
    assert.deepEqual(names, ["tail_overlap_started", "tail_overlap_done", "combined_review_suite_rerun"]);
    assert.equal(run.events[1]?.[1]["rerun"], true);
    assert.equal(run.events[1]?.[1]["saved_ms"], 0, "an overlap that has to be repeated saved nothing");
    assert.ok(result.review?.warnings.some((w) => /after the tests ran on/.test(w)));
  });
});

test("overlap, the turn also commits code and the suite then fails on it: the phase is not accepted (it never passes on code the suite did not test)", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir, { acceptance: "fail" });
    const result = await runCombinedReview(input(f), deps(run, gate, steps(f, ["narrowed"], { alsoCommits: "qux.txt" })));
    assert.equal(result.ok, false);
    assert.equal(result.review?.exitCode, ExitCode.TESTS_NOT_PASSED);
    assert.equal(gate.runs.length, 2);
  });
});

test("overlap, the suite fails: the one fix turn runs after the narrowed turn, the suite runs again, and the phase is NOT accepted in this run", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir, { beforeReview: ["fail", "pass"] });
    const result = await runCombinedReview(input(f), deps(run, gate, steps(f, ["narrowed", "fix"])));
    assert.equal(result.ok, false);
    assert.equal(result.review?.exitCode, ExitCode.TESTS_NOT_PASSED, result.reason ?? "");
    assert.equal(run.codex.seenRequests.length, 1, "the fix turn ran on the executor seat that wrote the combined work");
    assert.equal(run.claude.seenRequests.length, 1, "the narrowed turn ran once");
    assert.deepEqual(result.review?.turns.map((t) => t.archetype), ["reviewer", "executor"]);
    assert.match(result.reason ?? "", /the tests failed while the turn that writes the next phase's spec was running/);
    assert.match(result.reason ?? "", /not accepted in this run/);
    assert.ok(!gate.log.includes("acceptance:start"), "no acceptance of the phase");
    const done = run.events.find(([name]) => name === "tail_overlap_done")?.[1] ?? {};
    assert.equal(done["suite_result"], "failed");
    assert.equal(done["saved_ms"], 0);
  });
});

test("overlap, the suite fails and the fix does not help: the same stop, with no acceptance", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir, { beforeReview: ["fail"] });
    const result = await runCombinedReview(input(f), deps(run, gate, steps(f, ["narrowed", "fix"])));
    assert.equal(result.ok, false);
    assert.equal(result.review?.exitCode, ExitCode.TESTS_NOT_PASSED);
    assert.ok(!gate.log.includes("acceptance:start"));
  });
});

test("overlap, the turn fails while the suite runs: the suite is stopped and has finished before the review returns", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir, { hang: true });
    const failing: typeof runProcess = async () => {
      await within(gate.started, "the suite to start");
      return { exitCode: 1, signal: null, stdout: "", stderr: "turn failed", durationMs: 1, timedOut: false };
    };
    const result = await runCombinedReview(input(f), deps(run, gate, failing));
    assert.equal(result.ok, false);
    assert.equal(gate.beforeReviewDone(), true, "nothing is left running");
    assert.equal(gate.sawAbort(), true, "the suite was told to stop");
    assert.equal(await git(f.dir, ["rev-parse", "HEAD"]), f.merge, "nothing was committed");
  });
});

test("overlap, the run is cancelled while the suite and the turn both run: both stop, nothing is committed, and a fresh attempt then runs the whole tail again and passes", async () => {
  await withFixture(async (f, run) => {
    const hanging = fakeGate(f.dir, { hang: true });
    const controller = new AbortController();
    const turnGone = deferred();
    const cancelling: typeof runProcess = async () => {
      await within(hanging.started, "the suite to start");
      controller.abort();
      await new Promise<void>((_, reject) => {
        const signal = currentRunSignal();
        const stop = (): void => {
          turnGone.resolve();
          reject(new RunCancelledError("cancelled"));
        };
        if (signal?.aborted === true) stop();
        else signal?.addEventListener("abort", stop, { once: true });
      });
      return OK_RAW;
    };
    await assert.rejects(runCancelScope(controller.signal, () => runCombinedReview(input(f), deps(run, hanging, cancelling))), RunCancelledError);
    await within(turnGone.promise, "the turn to be stopped");
    assert.equal(hanging.beforeReviewDone(), true);
    assert.equal(hanging.sawAbort(), true);
    assert.equal(await git(f.dir, ["rev-parse", "HEAD"]), f.merge, "no commit was made, so the merge is still what a resume reviews");

    // The resume of a combined review is a fresh attempt with its own run id (parallel-phase.ts); the whole tail runs again, suite and turn side by side.
    const again = fakeGate(f.dir);
    const second: Run = { events: [], claude: new RecordingFakeAdapter("claude-code"), codex: new RecordingFakeAdapter("codex-cli") };
    const resumed = await runCombinedReview(
      input(f, { config: config(f.dir, SECOND_ATTEMPT), attemptRunIds: [RUN_ID, SECOND_ATTEMPT] }),
      deps(second, again, steps(f, ["narrowed"], { runId: SECOND_ATTEMPT })),
    );
    assert.equal(resumed.ok, true, resumed.reason ?? "");
    assert.deepEqual(again.runs, [f.merge], "the suite ran again, on the merge");
    assert.deepEqual(second.events.map(([name]) => name), ["tail_overlap_started", "tail_overlap_done"]);
    assert.notEqual(await git(f.dir, ["rev-parse", "HEAD"]), f.merge, "the one narrowed turn committed its artifact");
  });
});

// ---- the adversarial reviewer (the default style) beside the suite ---------------------------------------------------------------------------------
//
// `agents.reviewer.style` defaults to "adversarial", so the reviewer turns of these tests (their config names no style) are adversarial ones. What matters
// here is which of them is asked to hunt for defects and change code, what the suite does about it, and what the run records.

const DEFECT_LINE = "DEFECT: src/a.ts | AC2 | an empty list | expected 0, actual NaN";

/** The seam check of a phase whose cheap checks did not pass: no `verified`, so the model does the check, and the suite is asked for first. */
function modelSeam(): SeamCheck {
  return { parts: [{ letter: "A", files: ["a.txt"] }, { letter: "B", files: ["b.txt"] }] };
}

/** Runs the combined review inside a live context, so `reviewer_defects` and `reviewer_scratch_set_aside` (logged through it) are seen. */
async function reviewed(f: Fixture, run: Run, gate: FakeGate, runner: typeof runProcess, extra: Partial<RunDispatchDeps> = {}, sink: MemoryEventSink | FileEventSink = new MemoryEventSink(RUN_ID)) {
  const built = deps(run, gate, runner, extra);
  const result = await withLiveContext({ repoDir: f.dir, osaRunId: RUN_ID, events: sink, stallSeconds: 120, noTimers: true }, () => runCombinedReview(input(f), built));
  await new Promise((resolve) => setImmediate(resolve));
  return { result, sink };
}

function withoutOverlap(extra: Partial<RunDispatchDeps>): Partial<RunDispatchDeps> {
  return { seamCheck: modelSeam(), ...extra, tailOverlap: false };
}

test("adversarial default: the narrowed turn beside the suite is not asked to hunt for defects, and no reviewer_defects event is logged for it", async () => {
  await withFixture(async (f, run) => {
    const { result, sink } = await reviewed(f, run, fakeGate(f.dir), steps(f, ["narrowed"]));
    assert.equal(result.ok, true, result.reason ?? "");
    const prompt = (run.claude.seenRequests[0] as TurnRequest).prompt;
    assert.ok(!prompt.includes("ADVERSARIAL REVIEW MODE"), "a turn that must not read or change code gets no adversarial section");
    assert.ok(!prompt.includes(ADVERSARIAL_SECTION));
    assert.ok(!prompt.includes("DEFECT:"), "and is not told the DEFECT line form");
    assert.match(prompt, /running on this exact commit beside this turn/);
    assert.deepEqual(
      (sink as MemoryEventSink).names().filter((n) => n === "reviewer_defects"),
      [],
      "a turn that was never asked for DEFECT lines would be logged as 'unreported', which reads as a reviewer that ignored the format",
    );
  });
});

test("adversarial default: the same cheap-check pass without the overlap (the suite ran first) also gets no section and no reviewer_defects event", async () => {
  await withFixture(async (f, run) => {
    const { result, sink } = await reviewed(f, run, fakeGate(f.dir), steps(f, ["narrowed"]), { seamCheck: seamFor({ deferred: false }), tailOverlap: false });
    assert.equal(result.ok, true, result.reason ?? "");
    assert.ok(!(run.claude.seenRequests[0] as TurnRequest).prompt.includes("ADVERSARIAL REVIEW MODE"));
    assert.deepEqual((sink as MemoryEventSink).names().filter((n) => n === "reviewer_defects"), []);
  });
});

test("adversarial default: the model seam check (a cheap check failed, so no overlap) is asked to hunt at the seams and is read for its DEFECT lines", async () => {
  await withFixture(async (f, run) => {
    const { result, sink } = await reviewed(f, run, fakeGate(f.dir), steps(f, ["narrowed"], { workDone: DEFECT_LINE }), withoutOverlap({}));
    assert.equal(result.ok, true, result.reason ?? "");
    const prompt = (run.claude.seenRequests[0] as TurnRequest).prompt;
    assert.ok(prompt.endsWith(`${ADVERSARIAL_SECTION}\n\n${seamCheckAdversarialNote()}`), "the section and the seam note are the end of the prompt");
    const events = (sink as MemoryEventSink).events.filter((e) => e.event === "reviewer_defects");
    assert.equal(events.length, 1);
    assert.equal(events[0]?.data["verdict"], "defects");
    assert.deepEqual(events[0]?.data["files"], ["src/a.ts"]);
    assert.deepEqual(run.events, [], "no overlap event: the suite ran before the turn");
  });
});

test('"standard" keeps the narrowed turn, the model seam check and the events as they were: no section, no reviewer_defects event, no scratch guard', async () => {
  await withFixture(async (f, run) => {
    const built = deps(run, fakeGate(f.dir), steps(f, ["narrowed"], { workDone: DEFECT_LINE, alsoLeaves: ["repro.mjs"] }), withoutOverlap({}));
    const sink = new MemoryEventSink(RUN_ID);
    const result = await withLiveContext({ repoDir: f.dir, osaRunId: RUN_ID, events: sink, stallSeconds: 120, noTimers: true }, () => runCombinedReview(input(f, { config: { ...config(f.dir), reviewer_style: "standard" } }), built));
    assert.equal(result.ok, true, result.reason ?? "");
    assert.ok(!(run.claude.seenRequests[0] as TurnRequest).prompt.includes("ADVERSARIAL REVIEW MODE"));
    assert.deepEqual(sink.names(), []);
    assert.equal(await git(f.dir, ["ls-files", "repro.mjs"]), "repro.mjs", "as before, what the turn left is committed with the turn's work");
  });
});

test("model seam check, adversarial: a fix and its regression test the reviewer commits make the suite run again on the final HEAD, and the pass is for that code", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    const { result } = await reviewed(f, run, gate, steps(f, ["narrowed"], { alsoCommits: ["fix.txt", "fix.regression.txt"] }), withoutOverlap({}));
    assert.equal(result.ok, true, result.reason ?? "");
    const head = await git(f.dir, ["rev-parse", "HEAD"]);
    assert.deepEqual(gate.runs, [f.merge, head], "once before the review, once on the code the reviewer left");
    assert.equal(result.review?.tests?.commit, head, "the recorded pass is for the final HEAD");
    assert.ok(result.review?.warnings.some((w) => /after the tests ran on/.test(w) && w.includes("fix.txt") && w.includes("fix.regression.txt")));
  });
});

test("model seam check, adversarial: when the suite then fails on the reviewer's fix, the phase is not accepted and the fix stays", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir, { acceptance: "fail" });
    const { result } = await reviewed(f, run, gate, steps(f, ["narrowed"], { alsoCommits: ["fix.txt", "fix.regression.txt"] }), withoutOverlap({}));
    assert.equal(result.ok, false);
    assert.equal(result.review?.exitCode, ExitCode.TESTS_NOT_PASSED);
    assert.equal(await git(f.dir, ["show", "HEAD:fix.txt"]), "changed by the turn");
  });
});

test("overlap: a narrowed turn that leaves code loose in the working tree is committed by Harnessify and the suite runs again on that commit (the run does not pass on the pass for the merge)", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    const { result } = await reviewed(f, run, gate, steps(f, ["narrowed"], { alsoLeaves: ["qux.txt"] }));
    assert.equal(result.ok, true, result.reason ?? "");
    const head = await git(f.dir, ["rev-parse", "HEAD"]);
    assert.equal(await git(f.dir, ["show", "HEAD:qux.txt"]), "left by the turn");
    assert.deepEqual(gate.runs, [f.merge, head]);
    assert.equal(result.review?.tests?.commit, head);
    const done = run.events.find(([name]) => name === "tail_overlap_done")?.[1] ?? {};
    assert.equal(done["rerun"], true);
    assert.equal(done["saved_ms"], 0);
    assert.ok(run.events.some(([name]) => name === "combined_review_suite_rerun"));
  });
});

test("overlap: a throwaway script the narrowed turn leaves is set aside, not committed, and the suite pass for the merge stands (no second run)", async () => {
  await withFixture(async (f, run) => {
    const gate = fakeGate(f.dir);
    const { result, sink } = await reviewed(f, run, gate, steps(f, ["narrowed"], { alsoLeaves: ["repro.mjs"] }));
    assert.equal(result.ok, true, result.reason ?? "");
    assert.equal(await git(f.dir, ["ls-files", "repro.mjs"]), "", "not committed");
    assert.equal(await readFile(join(reviewerScratchDir(f.dir, RUN_ID), "repro.mjs"), "utf8"), "left by the turn\n", "kept under .osa/");
    assert.deepEqual(gate.runs, [f.merge], "moving a file out of the tree leaves the code the suite tested as it was");
    assert.equal(run.events.find(([name]) => name === "tail_overlap_done")?.[1]["rerun"], false);
    assert.ok(!run.events.some(([name]) => name === "combined_review_suite_rerun"));
    assert.deepEqual((sink as MemoryEventSink).events.filter((e) => e.event === "reviewer_scratch_set_aside").map((e) => e.data["files"]), [["repro.mjs"]]);
  });
});

test("redaction: what the new events carry (a defect's file, a set-aside file, a suite or overlap record) is redacted by the file event sink, and the log stays valid JSON lines", async () => {
  await withFixture(async (f, run) => {
    const key = "sk-ant-api03-" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v2W3x4Y5z6";
    const sink = new FileEventSink(f.dir, RUN_ID);
    const secretDefect = `DEFECT: ${key} | AC2 | an empty list | expected 0, actual NaN`;
    // Model seam check turn: logs reviewer_defects. Its leftover scratch file has a key in its name: logs reviewer_scratch_set_aside.
    const { result } = await reviewed(f, run, fakeGate(f.dir), steps(f, ["narrowed"], { workDone: secretDefect, alsoLeaves: [`repro-${key}.mjs`] }), withoutOverlap({}), sink);
    assert.equal(result.ok, true, result.reason ?? "");
    const text = await readFile(eventsPath(f.dir, RUN_ID), "utf8");
    const lines = text.trim().split("\n").map((l) => JSON.parse(l) as { event: string; data: Record<string, unknown> });
    assert.ok(lines.some((l) => l.event === "reviewer_defects"), "the event was written");
    assert.ok(lines.some((l) => l.event === "reviewer_scratch_set_aside"), "the event was written");
    assert.ok(!text.includes(key), "no part of the key is in the log");
    assert.match(text, /\[redacted:/);
    // The same sink takes the overlap events as the pipeline wires them (`onReviewDuringSuite` is `events.emit`).
    await sink.emit("tail_overlap_done", { phase: 1, suite_result: "failed", tested_commit: f.merge, reason: `token=${key}` });
    const after = await readFile(eventsPath(f.dir, RUN_ID), "utf8");
    assert.ok(!after.includes(key));
    assert.ok(after.includes(f.merge), "a commit id is kept");
  });
});
