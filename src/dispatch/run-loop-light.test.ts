// A light run inside runDispatch (PHASE_5_SPEC.md, B2): one executor and one reviewer turn per phase, the suite gate around them, the risky-area stop
// (exit 28) and carrying on from it. Real temporary git repositories and fake provider adapters; no real provider is spawned.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { handoffPath } from "../util/paths.ts";
import { sha256File } from "../util/hash.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { runDispatch } from "./run-loop.ts";
import type { PhaseRiskCheck, PhaseRiskCheckResult } from "./risk-check-types.ts";
import type { PhaseSuiteGate, SuiteVerdict } from "./suite-gate-types.ts";
import { planTurnSequence } from "./plan.ts";
import type { TurnResumeStart } from "./turn-resume.ts";
import { planTurnResumeFromLedger } from "./turn-resume.ts";
import { guardedRiskCheck, recordedRiskStop } from "../osa/light-risk-check.ts";
import { readProcessLevel, writeProcessLevel } from "../osa/process-level.ts";
import type { RiskStop } from "../osa/light-risk-check.ts";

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
  const dir = await mkdtemp(`${tmpdir()}/osa-light-test-`);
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

/**
 * The provider calls of a light phase: the executor on codex-cli (seat 1) writes bar.txt; with `fixTurn`, a fix turn on the same executor commits
 * baz.txt first; then the reviewer on claude-code (seat 0) writes the next spec.
 */
function lightRunner(dir: string, fixTurn = false): typeof runProcess {
  let call = 0;
  return async () => {
    const step = call;
    call += 1;
    const refs = await looprRefs(dir);
    const executorRead: FileRef[] = [refs.babyPrd, refs.context, refs.spec];
    if (step === 0) {
      await commitFile(dir, "bar.txt", "v1\n", "turn0");
      await writeHandoffRecord(handoffPath(dir, RUN_ID, 1, 0, "executor", "codex-cli"), draft({ artifactsRead: executorRead, artifactsWritten: [{ path: "bar.txt", sha256: "a".repeat(64) }] }));
    } else if (fixTurn && step === 1) {
      await commitFile(dir, "baz.txt", "v1\n", "turn1");
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, 1, "executor", "codex-cli"),
        draft({ artifactsRead: [...executorRead, { path: "bar.txt", sha256: "a".repeat(64) }], artifactsWritten: [{ path: "baz.txt", sha256: "a".repeat(64) }] }),
      );
    } else {
      const turnIndex = fixTurn ? 2 : 1;
      await commitFile(dir, NEXT_SPEC, `phase 2 spec, attempt ${String(step)}\n`, `turn${String(turnIndex)}`);
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, turnIndex, "reviewer", "claude-code"),
        draft({
          role: "reviewer",
          provider: "claude-code",
          artifactsRead: [...executorRead, { path: "bar.txt", sha256: "a".repeat(64) }, ...(fixTurn ? [{ path: "baz.txt", sha256: "a".repeat(64) }] : [])],
          artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }],
        }),
      );
    }
    return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
  };
}

function scriptedGate(verdicts: { readonly before_review: readonly SuiteVerdict[]; readonly acceptance: readonly SuiteVerdict[] }): {
  gate: PhaseSuiteGate;
  points: string[];
} {
  const points: string[] = [];
  const seen: Record<"before_review" | "acceptance", number> = { before_review: 0, acceptance: 0 };
  const gate: PhaseSuiteGate = {
    verify: ({ point }) => {
      points.push(point);
      const list = verdicts[point];
      const verdict = list[Math.min(seen[point], list.length - 1)] as SuiteVerdict;
      seen[point] += 1;
      return Promise.resolve(verdict);
    },
  };
  return { gate, points };
}

const passed: SuiteVerdict = { kind: "passed", testedCommit: PASS_SHA, reused: false, entryId: "entry-1", durationMs: 10 };
const failed: SuiteVerdict = { kind: "not_passed", testedCommit: "b".repeat(40), result: "failed", entryId: "entry-0", logPath: null, baseline: "new" };

function scriptedRiskCheck(results: readonly PhaseRiskCheckResult[]): { check: PhaseRiskCheck; calls: { phase: number; baseSha: string; headSha: string }[] } {
  const calls: { phase: number; baseSha: string; headSha: string }[] = [];
  return {
    calls,
    check: {
      check: async (input) => {
        calls.push(input);
        return results[Math.min(calls.length - 1, results.length - 1)] as PhaseRiskCheckResult;
      },
    },
  };
}

const RISKY_MIGRATION: PhaseRiskCheckResult = {
  ok: false,
  paths: ["migrations/001.sql"],
  problem: "Phase 1 was built as a light run, and it changed 1 file(s) in a risky area or outside the paths its intake declared: migrations/001.sql.",
};

function asResumeStart(result: Awaited<ReturnType<typeof planTurnResumeFromLedger>>): TurnResumeStart {
  assert.ok(result !== null && !("refused" in result), `expected a resume plan, got ${JSON.stringify(result)}`);
  return result;
}

function adaptersFor(claude: RecordingFakeAdapter, codex: RecordingFakeAdapter): Partial<AdapterRegistry> {
  return { "claude-code": claude, "codex-cli": codex };
}

test("light plan: one executor turn on codex-cli and one reviewer turn on claude-code, the seat the full plan gives the reviewer", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const result = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(codex.seenRequests.length, 1, "exactly one executor attempt");
    assert.equal(claude.seenRequests.length, 1, "exactly one reviewer attempt");
    assert.deepEqual(
      result.turns.map((turn) => [turn.archetype, turn.provider]),
      [
        ["executor", "codex-cli"],
        ["reviewer", "claude-code"],
      ],
    );
  } finally {
    await cleanup(dir);
  }
});

test("light run with the suite gate: before_review runs once after the executor, then acceptance; a failing suite gets one fix turn on the executor", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const once = scriptedGate({ before_review: [passed], acceptance: [passed] });
    const onceResult = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, suiteGate: once.gate });
    assert.equal(onceResult.ok, true, onceResult.problems.join("; "));
    assert.deepEqual(once.points, ["before_review", "acceptance"]);
    assert.equal(codex.seenRequests.length, 1);
    assert.equal(claude.seenRequests.length, 1);
  } finally {
    await cleanup(dir);
  }

  const fixDir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const fix = scriptedGate({ before_review: [failed, passed], acceptance: [passed] });
    const result = await runDispatch(lightConfig(fixDir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(fixDir, true), preflightFn: fakeHealthyPreflight, suiteGate: fix.gate });
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepEqual(fix.points, ["before_review", "before_review", "acceptance"]);
    assert.equal(codex.seenRequests.length, 2, "the fix turn is a second attempt on the executor");
    assert.equal(claude.seenRequests.length, 1, "the reviewer still runs once");
  } finally {
    await cleanup(fixDir);
  }
});

test("light run: a changed file in a risky area stops the phase with exit 28 before the acceptance suite, and the commits are kept", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const gate = scriptedGate({ before_review: [passed], acceptance: [passed] });
    const risk = scriptedRiskCheck([RISKY_MIGRATION]);
    const result = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, suiteGate: gate.gate, riskCheck: risk.check });

    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.LIGHT_RISK_STOP);
    assert.equal(result.problems[0], RISKY_MIGRATION.ok ? "" : RISKY_MIGRATION.problem);
    assert.deepEqual(gate.points, ["before_review"], "the acceptance suite is never called");
    assert.equal(risk.calls.length, 1);
    assert.equal(await readFile(`${dir}/bar.txt`, "utf8"), "v1\n", "the executor's work is kept");
  } finally {
    await cleanup(dir);
  }
});

test("light run: the risk check gets the phase's first head_before and the reviewer's accepted head_after", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const startHead = (await git(dir, ["rev-parse", "HEAD"])).trim();
    const risk = scriptedRiskCheck([{ ok: true }]);
    const result = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, riskCheck: risk.check });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(risk.calls.length, 1);
    assert.equal(risk.calls[0]?.phase, 1);
    assert.equal(risk.calls[0]?.baseSha, startHead);
    assert.equal(risk.calls[0]?.headSha, (await git(dir, ["rev-parse", "HEAD"])).trim());
  } finally {
    await cleanup(dir);
  }
});

test("light run: carrying on with neither choice stops again at the same check, with no provider call", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, riskCheck: scriptedRiskCheck([RISKY_MIGRATION]).check });
    const callsBefore = claude.seenRequests.length + codex.seenRequests.length;

    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(lightConfig(dir)) }));
    const risk = scriptedRiskCheck([RISKY_MIGRATION]);
    const again = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, riskCheck: risk.check, turnResume });

    assert.equal(again.exitCode, ExitCode.LIGHT_RISK_STOP);
    assert.equal(risk.calls.length, 1);
    assert.equal(claude.seenRequests.length + codex.seenRequests.length, callsBefore, "no new provider call");
  } finally {
    await cleanup(dir);
  }
});

test("light run: carried on with the phase accepted (no check, as after --level full), the phase finishes with no new provider call", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, riskCheck: scriptedRiskCheck([RISKY_MIGRATION]).check });
    const callsBefore = claude.seenRequests.length + codex.seenRequests.length;

    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(lightConfig(dir)) }));
    const carried = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: lightRunner(dir), preflightFn: fakeHealthyPreflight, turnResume });

    assert.equal(carried.ok, true, carried.problems.join("; "));
    assert.equal(claude.seenRequests.length + codex.seenRequests.length, callsBefore, "no new provider call");
  } finally {
    await cleanup(dir);
  }
});

/** The three slots of a full phase: claude-code executes (foo.txt), codex-cli executes (bar.txt), claude-code reviews and writes the next spec. */
function fullRunner(dir: string): typeof runProcess {
  let call = 0;
  return async () => {
    const step = call;
    call += 1;
    const refs = await looprRefs(dir);
    if (step === 0) {
      await commitFile(dir, "foo.txt", "v1\n", "turn0");
      await writeHandoffRecord(handoffPath(dir, RUN_ID, 1, 0, "executor", "claude-code"), draft({ provider: "claude-code", artifactsRead: [refs.babyPrd, refs.context, refs.spec], artifactsWritten: [{ path: "foo.txt", sha256: "a".repeat(64) }] }));
    } else if (step === 1) {
      await commitFile(dir, "bar.txt", "v1\n", "turn1");
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, 1, "executor", "codex-cli"),
        draft({ artifactsRead: [refs.babyPrd, refs.context, refs.spec, { path: "foo.txt", sha256: "a".repeat(64) }], artifactsWritten: [{ path: "bar.txt", sha256: "a".repeat(64) }] }),
      );
    } else {
      await commitFile(dir, NEXT_SPEC, "phase 2 spec\n", "turn2");
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, 2, "reviewer", "claude-code"),
        draft({
          role: "reviewer",
          provider: "claude-code",
          artifactsRead: [refs.babyPrd, refs.context, refs.spec, { path: "bar.txt", sha256: "a".repeat(64) }],
          artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }],
        }),
      );
    }
    return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
  };
}

test("a full run never calls the risk check: three slots as before, and a supplied check is not called", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const risk = scriptedRiskCheck([RISKY_MIGRATION]);
    const { process_level: _light, ...fullConfig } = lightConfig(dir);
    const result = await runDispatch(fullConfig, { adapters: adaptersFor(claude, codex), runProcessFn: fullRunner(dir), preflightFn: fakeHealthyPreflight, riskCheck: risk.check });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(result.turns.length, 3);
    assert.equal(risk.calls.length, 0);
  } finally {
    await cleanup(dir);
  }
});

test("light run: a fix turn cut off after its commit is resumed exactly, and the reviewer runs only on the resumed fix's work (carry-over 4)", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    let cutOff = true;
    const base = lightRunner(dir);
    const cutRunner: typeof runProcess = async (input) => {
      if (cutOff && input.command === "fake-cli" && codex.seenRequests.length === 2) {
        await commitFile(dir, "baz.txt", "v1\n", "fix turn, cut off");
        return { exitCode: 1, signal: null, stdout: "", stderr: "fix turn cut off", durationMs: 1, timedOut: false };
      }
      return base(input);
    };
    const first = scriptedGate({ before_review: [failed], acceptance: [passed] });
    const stopped = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: cutRunner, preflightFn: fakeHealthyPreflight, suiteGate: first.gate });
    assert.equal(stopped.ok, false);
    assert.equal(claude.seenRequests.length, 0, "the reviewer has not run over the unreviewed fix");

    cutOff = false;
    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(lightConfig(dir)) }));
    assert.equal(turnResume.unfinished?.slotIndex, 0, "the cut-off fix is the unfinished turn, on the executor slot");
    const resumedIndex = turnResume.nextTurnIndex;
    let resumedCall = 0;
    const resumedRunner: typeof runProcess = async () => {
      const step = resumedCall;
      resumedCall += 1;
      const refs = await looprRefs(dir);
      const executorRead: FileRef[] = [refs.babyPrd, refs.context, refs.spec];
      if (step === 0) {
        await writeHandoffRecord(
          handoffPath(dir, RUN_ID, 1, resumedIndex, "executor", "codex-cli"),
          draft({ artifactsRead: [...executorRead, { path: "bar.txt", sha256: "a".repeat(64) }], artifactsWritten: [{ path: "baz.txt", sha256: "a".repeat(64) }] }),
        );
        return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
      }
      await commitFile(dir, NEXT_SPEC, "phase 2 spec\n", "reviewer");
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, resumedIndex + 1, "reviewer", "claude-code"),
        draft({
          role: "reviewer",
          provider: "claude-code",
          artifactsRead: [...executorRead, { path: "bar.txt", sha256: "a".repeat(64) }, { path: "baz.txt", sha256: "a".repeat(64) }],
          artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }],
        }),
      );
      return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
    };
    const second = scriptedGate({ before_review: [passed], acceptance: [passed] });
    const resumed = await runDispatch(lightConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: resumedRunner, preflightFn: fakeHealthyPreflight, suiteGate: second.gate, turnResume });

    assert.equal(resumed.ok, true, resumed.problems.join("; "));
    assert.equal(codex.seenRequests.length, 3, "the first executor turn, the cut-off fix, and the resumed fix");
    assert.equal(claude.seenRequests.length, 1, "the reviewer runs once, after the resumed fix");
  } finally {
    await cleanup(dir);
  }
});

async function seedLevelRecord(dir: string, riskStop: RiskStop | null): Promise<void> {
  await writeProcessLevel(dir, {
    schema_version: 1,
    run_id: RUN_ID,
    classified: "light",
    level: "light",
    source: "classifier",
    reasons: [],
    signals: [],
    acknowledgement: null,
    limits: null,
    ...(riskStop !== null ? { risk_stop: riskStop } : {}),
    decided_at: "2026-01-01T00:00:00.000Z",
  });
}

test("light run: a stop recorded on its phase is accepted by a carry-on for exactly those paths, and the phase passes with no new provider call (carry-over 2)", async () => {
  const dir = await freshRepoWithSpec();
  try {
    await seedLevelRecord(dir, null);
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const first = await runDispatch(lightConfig(dir), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: lightRunner(dir),
      preflightFn: fakeHealthyPreflight,
      riskCheck: guardedRiskCheck({ inner: scriptedRiskCheck([RISKY_MIGRATION]).check, repoDir: dir, runId: RUN_ID, stop: null, accept: false, skipStopPhase: false, by: "flag" }),
    });
    assert.equal(first.exitCode, ExitCode.LIGHT_RISK_STOP);
    const stop = await recordedRiskStop(dir, RUN_ID);
    assert.deepEqual(stop?.paths, ["migrations/001.sql"]);
    const callsBefore = claude.seenRequests.length + codex.seenRequests.length;

    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(lightConfig(dir)) }));
    const carried = await runDispatch(lightConfig(dir), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: lightRunner(dir),
      preflightFn: fakeHealthyPreflight,
      riskCheck: guardedRiskCheck({ inner: scriptedRiskCheck([RISKY_MIGRATION]).check, repoDir: dir, runId: RUN_ID, stop, accept: true, skipStopPhase: false, by: "mcp" }),
      turnResume,
    });
    assert.equal(carried.ok, true, carried.problems.join("; "));
    assert.equal(claude.seenRequests.length + codex.seenRequests.length, callsBefore, "no new provider call");
    const record = await readProcessLevel(dir, RUN_ID);
    assert.ok(record.kind === "ok" && record.record.risk_stop === undefined, "the stop is cleared");
    assert.ok(record.kind === "ok" && record.record.acknowledgement?.signals.includes("risk-path:migrations/001.sql"), "the accepted path is recorded");
  } finally {
    await cleanup(dir);
  }
});

test("light run carried on to full: a resumed light phase that is not the stop's phase is still checked, and a new risky path stops it (carry-over 3)", async () => {
  const dir = await freshRepoWithSpec();
  try {
    await seedLevelRecord(dir, null);
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    await runDispatch(lightConfig(dir), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: lightRunner(dir),
      preflightFn: fakeHealthyPreflight,
      riskCheck: guardedRiskCheck({ inner: scriptedRiskCheck([RISKY_MIGRATION]).check, repoDir: dir, runId: RUN_ID, stop: null, accept: false, skipStopPhase: false, by: "flag" }),
    });
    await seedLevelRecord(dir, { phase: 2, paths: ["package.json"], at: "2026-01-01T00:00:00.000Z" });
    const callsBefore = claude.seenRequests.length + codex.seenRequests.length;

    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(lightConfig(dir)) }));
    const inner = scriptedRiskCheck([RISKY_MIGRATION]);
    const carried = await runDispatch(lightConfig(dir), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: lightRunner(dir),
      preflightFn: fakeHealthyPreflight,
      riskCheck: guardedRiskCheck({ inner: inner.check, repoDir: dir, runId: RUN_ID, stop: { phase: 2, paths: ["package.json"], at: "2026-01-01T00:00:00.000Z" }, accept: false, skipStopPhase: true, by: "flag" }),
      turnResume,
    });
    assert.equal(carried.exitCode, ExitCode.LIGHT_RISK_STOP, carried.problems.join("; "));
    assert.equal(inner.calls.length, 1, "the resumed light phase was checked");
    assert.equal(claude.seenRequests.length + codex.seenRequests.length, callsBefore, "no new provider call");
  } finally {
    await cleanup(dir);
  }
});
