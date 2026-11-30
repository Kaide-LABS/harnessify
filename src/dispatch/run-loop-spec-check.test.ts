// The reviewer-time check of the next phase spec inside runDispatch (PHASE_4_SPEC.md, B3): one corrective reviewer attempt, its budget from the
// ledger, and exit code 27. Real temporary git repositories and a fake provider adapter, as in run-loop.test.ts; no real provider is spawned.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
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
import type { PhaseSpecCheck, PhaseSpecCheckResult } from "./spec-check-types.ts";
import { readTurnLedger, upsertTurnLedgerEntry } from "./turn-ledger.ts";
import type { TurnLedgerEntry } from "./turn-ledger.ts";
import { planTurnSequence } from "./plan.ts";
import type { TurnResumeStart } from "./turn-resume.ts";
import { planTurnResumeFromLedger } from "./turn-resume.ts";

const GIT_TIMEOUT_MS = 120_000;
const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const NEXT_SPEC = "PHASE_2_SPEC.md";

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
  const dir = await mkdtemp(`${tmpdir()}/osa-spec-check-test-`);
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  await commitFile(dir, "PHASE_1_SPEC.md", "spec content\n", "add spec");
  await commitFile(dir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(dir, "context.md", "context content\n", "add context.md");
  await commitFile(dir, "foo.txt", "v0\n", "add foo.txt");
  return dir;
}

function baseConfig(dir: string, overrides: Partial<RunConfig> = {}): RunConfig {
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
  readonly artifactsRead?: readonly FileRef[];
  readonly artifactsWritten?: readonly FileRef[];
}): HandoffRecord {
  return {
    schema_version: 1,
    run_id: RUN_ID,
    phase: 1,
    turn_index: 0,
    role: overrides.role ?? "executor",
    provider: "claude-code",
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

function scriptedSpecCheck(results: readonly PhaseSpecCheckResult[]): { check: PhaseSpecCheck; calls: { phase: number; nextSpecPath: string }[] } {
  const calls: { phase: number; nextSpecPath: string }[] = [];
  return {
    calls,
    check: {
      check: async (input) => {
        calls.push(input);
        return results[Math.min(calls.length - 1, results.length - 1)] as PhaseSpecCheckResult;
      },
    },
  };
}

const UNMAPPED_AC5: PhaseSpecCheckResult = {
  ok: false,
  unmapped: ["AC5"],
  problem: "Phase 1: the next phase spec leaves acceptance criteria unmapped (AC5). The run stopped; all work is kept and it can be carried on.",
};

async function looprRefs(dir: string): Promise<{ babyPrd: FileRef; context: FileRef; spec: FileRef }> {
  return {
    babyPrd: { path: "baby_prd.md", sha256: await sha256File(`${dir}/baby_prd.md`) },
    context: { path: "context.md", sha256: await sha256File(`${dir}/context.md`) },
    spec: { path: "PHASE_1_SPEC.md", sha256: await sha256File(`${dir}/PHASE_1_SPEC.md`) },
  };
}

/**
 * The provider calls of one phase, by call index: executor on claude (foo.txt), executor on codex (bar.txt), the reviewer on claude writing
 * the next spec, then the corrective reviewer attempt on claude (a second commit to the same spec).
 */
function specRunner(dir: string): typeof runProcess {
  let call = 0;
  return async () => {
    const step = call;
    call += 1;
    const refs = await looprRefs(dir);
    if (step === 0) {
      await commitFile(dir, "foo.txt", "v1\n", "turn0");
      await writeHandoffRecord(handoffPath(dir, RUN_ID, 1, 0, "executor", "claude-code"), draft({ artifactsRead: [refs.babyPrd, refs.context, refs.spec], artifactsWritten: [{ path: "foo.txt", sha256: "a".repeat(64) }] }));
    } else if (step === 1) {
      await commitFile(dir, "bar.txt", "v1\n", "turn1");
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, 1, "executor", "codex-cli"),
        draft({ artifactsRead: [refs.babyPrd, refs.context, refs.spec, { path: "foo.txt", sha256: "a".repeat(64) }], artifactsWritten: [{ path: "bar.txt", sha256: "a".repeat(64) }] }),
      );
    } else {
      const turnIndex = step;
      await commitFile(dir, NEXT_SPEC, `phase 2 spec, attempt ${String(step)}\n`, `turn${String(step)}`);
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, turnIndex, "reviewer", "claude-code"),
        draft({
          role: "reviewer",
          artifactsRead: [refs.babyPrd, refs.context, refs.spec, { path: step === 2 ? "bar.txt" : NEXT_SPEC, sha256: "a".repeat(64) }],
          artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }],
        }),
      );
    }
    return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
  };
}

function asResumeStart(result: Awaited<ReturnType<typeof planTurnResumeFromLedger>>): TurnResumeStart {
  assert.ok(result !== null && !("refused" in result), `expected a resume plan, got ${JSON.stringify(result)}`);
  return result;
}

function adaptersFor(claude: RecordingFakeAdapter, codex: RecordingFakeAdapter): Partial<AdapterRegistry> {
  return { "claude-code": claude, "codex-cli": codex };
}

test("reviewer-time check: a next spec missing AC5 gets one corrective reviewer attempt that names AC5, and then the phase is accepted", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const check = scriptedSpecCheck([UNMAPPED_AC5, { ok: true }]);
    const result = await runDispatch(baseConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: specRunner(dir), preflightFn: fakeHealthyPreflight, specCheck: check.check });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(check.calls.length, 2, "the check runs again after the corrective attempt");
    assert.equal(claude.seenRequests.length, 3, "one corrective reviewer attempt on the reviewer's provider");
    const notice = claude.seenRequests[2]?.prompt ?? "";
    assert.ok(notice.includes(`SPEC MAPPING NOTICE: OSA checked ${NEXT_SPEC} against the locked PRD`));
    assert.ok(notice.includes("AC5"));
    const ledger = await readTurnLedger(dir, RUN_ID);
    assert.deepEqual(
      ledger?.entries.filter((entry) => entry.purpose === "spec_fix").map((entry) => entry.turn_index),
      [3],
    );
  } finally {
    await cleanup(dir);
  }
});

test("reviewer-time check: the corrective attempt does not fix it, so the phase stops with exit 27 and no third reviewer attempt", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const check = scriptedSpecCheck([UNMAPPED_AC5]);
    const result = await runDispatch(baseConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: specRunner(dir), preflightFn: fakeHealthyPreflight, specCheck: check.check });

    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.AC_MAPPING_INCOMPLETE);
    assert.match(result.problems[0] ?? "", /unmapped \(AC5\)/);
    assert.equal(check.calls.length, 2);
    assert.equal(claude.seenRequests.length, 3, "the corrective attempt is the only extra reviewer attempt");
  } finally {
    await cleanup(dir);
  }
});

test("reviewer-time check: a reviewer slot whose continuity retry is already spent gets no corrective attempt", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const seeded = (turnIndex: number): TurnLedgerEntry => ({
      phase: 1,
      phase_run_id: RUN_ID,
      turn_index: turnIndex,
      slot_index: 2,
      archetype: "reviewer",
      provider: "claude-code",
      session: { support: "none", id: null, mode: "none" },
      state: "completed",
      head_before: "a".repeat(40),
      commits: [],
      handoff_path: "x",
      failure_kind: null,
      started_at: "2026-08-16T10:00:00Z",
      ended_at: null,
    });
    await upsertTurnLedgerEntry(dir, RUN_ID, seeded(90));
    await upsertTurnLedgerEntry(dir, RUN_ID, seeded(91));
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const check = scriptedSpecCheck([UNMAPPED_AC5]);
    const result = await runDispatch(baseConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: specRunner(dir), preflightFn: fakeHealthyPreflight, specCheck: check.check });

    assert.equal(result.exitCode, ExitCode.AC_MAPPING_INCOMPLETE);
    assert.equal(check.calls.length, 1);
    assert.equal(claude.seenRequests.length, 2, "no corrective reviewer attempt was made");
  } finally {
    await cleanup(dir);
  }
});

test("reviewer-time check: with no check given, the run makes no corrective attempt and finishes as before", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const result = await runDispatch(baseConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: specRunner(dir), preflightFn: fakeHealthyPreflight });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(claude.seenRequests.length, 2);
  } finally {
    await cleanup(dir);
  }
});

test("reviewer-time check: a run stopped with exit 27 is carried on after the spec is fixed by hand, with no new reviewer attempt", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const stopped = await runDispatch(baseConfig(dir), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: specRunner(dir),
      preflightFn: fakeHealthyPreflight,
      specCheck: scriptedSpecCheck([UNMAPPED_AC5]).check,
    });
    assert.equal(stopped.exitCode, ExitCode.AC_MAPPING_INCOMPLETE);

    await commitFile(dir, NEXT_SPEC, "phase 2 spec, fixed by hand\n", "hand fix");
    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(baseConfig(dir)) }));
    const check = scriptedSpecCheck([{ ok: true }]);
    const carried = await runDispatch(baseConfig(dir), {
      adapters: adaptersFor(claude, codex),
      runProcessFn: specRunner(dir),
      preflightFn: fakeHealthyPreflight,
      specCheck: check.check,
      turnResume,
    });

    assert.equal(carried.ok, true, carried.problems.join("; "));
    assert.equal(check.calls.length, 1);
    assert.equal(claude.seenRequests.length, 3, "no new reviewer attempt");
  } finally {
    await cleanup(dir);
  }
});

test("reviewer-time check: a carried-on run that is still unmapped stops again with no second corrective attempt", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    await runDispatch(baseConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: specRunner(dir), preflightFn: fakeHealthyPreflight, specCheck: scriptedSpecCheck([UNMAPPED_AC5]).check });

    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(baseConfig(dir)) }));
    const check = scriptedSpecCheck([UNMAPPED_AC5]);
    const carried = await runDispatch(baseConfig(dir), { adapters: adaptersFor(claude, codex), runProcessFn: specRunner(dir), preflightFn: fakeHealthyPreflight, specCheck: check.check, turnResume });

    assert.equal(carried.exitCode, ExitCode.AC_MAPPING_INCOMPLETE);
    assert.equal(check.calls.length, 1);
    assert.equal(claude.seenRequests.length, 3, "no second corrective attempt");
  } finally {
    await cleanup(dir);
  }
});

test("reviewer-time check: the final phase has no next spec, so the check is never called", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    const check = scriptedSpecCheck([UNMAPPED_AC5]);
    const earlier = specRunner(dir);
    let call = 0;
    const runProcessFn: typeof runProcess = async (options) => {
      const step = call;
      call += 1;
      if (step < 2) return earlier(options);
      const refs = await looprRefs(dir);
      await commitFile(dir, "BUILD_COMPLETE.md", "done\n", "turn2");
      await writeHandoffRecord(
        handoffPath(dir, RUN_ID, 1, 2, "reviewer", "claude-code"),
        draft({ role: "reviewer", artifactsRead: [refs.babyPrd, refs.context, refs.spec, { path: "bar.txt", sha256: "a".repeat(64) }], artifactsWritten: [{ path: "BUILD_COMPLETE.md", sha256: await sha256File(`${dir}/BUILD_COMPLETE.md`) }] }),
      );
      return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
    };
    const result = await runDispatch(baseConfig(dir, { is_final_phase: true }), { adapters: adaptersFor(claude, codex), runProcessFn, preflightFn: fakeHealthyPreflight, specCheck: check.check });

    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(check.calls.length, 0);
  } finally {
    await cleanup(dir);
  }
});
