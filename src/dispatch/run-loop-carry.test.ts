// Which attempts of a phase tell the capture commit to keep an earlier attempt's uncommitted work (`TurnRequest.carriesWork`): every attempt of a
// resumed slot and the attempt after a soft rewind, and NO first attempt, fix turn or spec-fix turn. Real temporary git repositories and fake provider
// adapters (as in run-loop-light.test.ts and run-loop-spec-check.test.ts); no real provider is spawned. These are small runs, not the run-loop suite.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { InternalError, TurnTimeoutError } from "../domain/errors.ts";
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
import type { PhaseSuiteGate, SuiteVerdict } from "./suite-gate-types.ts";
import { planTurnSequence } from "./plan.ts";
import type { TurnResumeStart } from "./turn-resume.ts";
import { planTurnResumeFromLedger } from "./turn-resume.ts";

const GIT_TIMEOUT_MS = 120_000;
const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const NEXT_SPEC = "PHASE_2_SPEC.md";
const OK: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };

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
  const dir = await mkdtemp(`${tmpdir()}/osa-carry-test-`);
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  await commitFile(dir, "PHASE_1_SPEC.md", "spec content\n", "add spec");
  await commitFile(dir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(dir, "context.md", "context content\n", "add context.md");
  await commitFile(dir, "foo.txt", "v0\n", "add foo.txt");
  return dir;
}

async function cleanup(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

function config(dir: string, light: boolean): RunConfig {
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
    ...(light ? { process_level: "light" as const } : {}),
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

function adaptersFor(claude: RecordingFakeAdapter, codex: RecordingFakeAdapter): Partial<AdapterRegistry> {
  return { "claude-code": claude, "codex-cli": codex };
}

function draft(overrides: { readonly role?: "executor" | "reviewer"; readonly provider?: ProviderId; readonly artifactsRead?: readonly FileRef[]; readonly artifactsWritten?: readonly FileRef[] }): HandoffRecord {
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

async function looprRefs(dir: string): Promise<FileRef[]> {
  return [
    { path: "baby_prd.md", sha256: await sha256File(`${dir}/baby_prd.md`) },
    { path: "context.md", sha256: await sha256File(`${dir}/context.md`) },
    { path: "PHASE_1_SPEC.md", sha256: await sha256File(`${dir}/PHASE_1_SPEC.md`) },
  ];
}

const A = "a".repeat(64);
const file = (path: string): FileRef => ({ path, sha256: A });

/** The reviewer's turn: it writes the next phase spec and reads what the executors wrote. */
async function reviewerTurn(dir: string, turnIndex: number, read: readonly FileRef[]): Promise<void> {
  await commitFile(dir, NEXT_SPEC, `phase 2 spec, turn ${String(turnIndex)}\n`, `turn${String(turnIndex)}`);
  await writeHandoffRecord(
    handoffPath(dir, RUN_ID, 1, turnIndex, "reviewer", "claude-code"),
    draft({ role: "reviewer", provider: "claude-code", artifactsRead: [...(await looprRefs(dir)), ...read], artifactsWritten: [{ path: NEXT_SPEC, sha256: await sha256File(`${dir}/${NEXT_SPEC}`) }] }),
  );
}

async function executorTurn(dir: string, turnIndex: number, path: string, read: readonly FileRef[], commit: boolean, provider: ProviderId = "codex-cli"): Promise<void> {
  if (commit) await commitFile(dir, path, "v1\n", `turn${String(turnIndex)}`);
  await writeHandoffRecord(handoffPath(dir, RUN_ID, 1, turnIndex, "executor", provider), draft({ provider, artifactsRead: [...(await looprRefs(dir)), ...read], artifactsWritten: [file(path)] }));
}

function scriptedGate(before_review: readonly SuiteVerdict[]): PhaseSuiteGate {
  const passed: SuiteVerdict = { kind: "passed", testedCommit: "c".repeat(40), reused: false, entryId: "entry-1", durationMs: 10 };
  let seen = 0;
  return {
    verify: ({ point }) => {
      if (point === "acceptance") return Promise.resolve(passed);
      const verdict = before_review[Math.min(seen, before_review.length - 1)] as SuiteVerdict;
      seen += 1;
      return Promise.resolve(verdict);
    },
  };
}

const PASSED: SuiteVerdict = { kind: "passed", testedCommit: "c".repeat(40), reused: false, entryId: "entry-1", durationMs: 10 };
const FAILED: SuiteVerdict = { kind: "not_passed", testedCommit: "b".repeat(40), result: "failed", entryId: "entry-0", logPath: null, baseline: "new" };

function asResumeStart(result: Awaited<ReturnType<typeof planTurnResumeFromLedger>>): TurnResumeStart {
  assert.ok(result !== null && !("refused" in result), `expected a resume plan, got ${JSON.stringify(result)}`);
  return result;
}

const carries = (requests: readonly TurnRequest[]): (boolean | undefined)[] => requests.map((r) => r.carriesWork);

test("carriesWork: an ordinary first attempt and a fix turn (which has a retry note) do not carry work", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    let call = 0;
    const runner: typeof runProcess = async () => {
      const step = call;
      call += 1;
      if (step === 0) await executorTurn(dir, 0, "bar.txt", [], true);
      else if (step === 1) await executorTurn(dir, 1, "baz.txt", [file("bar.txt")], true);
      else await reviewerTurn(dir, 2, [file("bar.txt"), file("baz.txt")]);
      return OK;
    };
    const result = await runDispatch(config(dir, true), { adapters: adaptersFor(claude, codex), runProcessFn: runner, preflightFn: fakeHealthyPreflight, suiteGate: scriptedGate([FAILED, PASSED]) });
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(codex.seenRequests.length, 2, "the first executor attempt and the fix turn");
    assert.match(codex.seenRequests[1]?.prompt ?? "", /./, "the fix turn is a real attempt");
    assert.deepStrictEqual(carries(codex.seenRequests), [undefined, undefined]);
    assert.deepStrictEqual(carries(claude.seenRequests), [undefined]);
  } finally {
    await cleanup(dir);
  }
});

test("carriesWork: the first attempt of a spec-fix turn does not carry work", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    let call = 0;
    const runner: typeof runProcess = async () => {
      const step = call;
      call += 1;
      if (step === 0) await executorTurn(dir, 0, "foo.txt", [], true, "claude-code");
      else if (step === 1) await executorTurn(dir, 1, "bar.txt", [file("foo.txt")], true);
      else await reviewerTurn(dir, step, [file(step === 2 ? "bar.txt" : NEXT_SPEC)]);
      return OK;
    };
    const unmapped: PhaseSpecCheckResult = { ok: false, unmapped: ["AC5"], problem: "Phase 1: the next phase spec leaves acceptance criteria unmapped (AC5)." };
    let checks = 0;
    const specCheck: PhaseSpecCheck = {
      check: () => {
        checks += 1;
        return Promise.resolve(checks === 1 ? unmapped : { ok: true });
      },
    };
    const result = await runDispatch(config(dir, false), { adapters: adaptersFor(claude, codex), runProcessFn: runner, preflightFn: fakeHealthyPreflight, specCheck });
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(claude.seenRequests.length, 3, "the first executor, the reviewer and its spec-fix attempt");
    assert.match(claude.seenRequests[2]?.prompt ?? "", /SPEC MAPPING NOTICE/);
    assert.deepStrictEqual(carries([...claude.seenRequests, ...codex.seenRequests]), [undefined, undefined, undefined, undefined]);
  } finally {
    await cleanup(dir);
  }
});

test("carriesWork: every attempt of a resumed slot carries work, and the slots after it do not", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    let cutOff = true;
    let call = 0;
    const runner: typeof runProcess = async () => {
      const step = call;
      call += 1;
      if (cutOff && step === 0) {
        await commitFile(dir, "bar.txt", "v1\n", "executor turn, cut off");
        return { exitCode: 1, signal: null, stdout: "", stderr: "cut off", durationMs: 1, timedOut: false };
      }
      return OK;
    };
    const stopped = await runDispatch(config(dir, true), { adapters: adaptersFor(claude, codex), runProcessFn: runner, preflightFn: fakeHealthyPreflight });
    assert.equal(stopped.ok, false);
    assert.deepStrictEqual(carries(codex.seenRequests), [undefined], "the cut-off attempt was the first attempt of its slot");

    cutOff = false;
    const turnResume = asResumeStart(await planTurnResumeFromLedger({ repoDir: dir, osaRunId: RUN_ID, phase: 1, plan: planTurnSequence(config(dir, true)) }));
    assert.equal(turnResume.unfinished?.slotIndex, 0);
    const resumedIndex = turnResume.nextTurnIndex;
    let resumedCall = 0;
    const resumedRunner: typeof runProcess = async () => {
      const step = resumedCall;
      resumedCall += 1;
      if (step === 0) await executorTurn(dir, resumedIndex, "bar.txt", [], false);
      else await reviewerTurn(dir, resumedIndex + 1, [file("bar.txt")]);
      return OK;
    };
    const resumed = await runDispatch(config(dir, true), { adapters: adaptersFor(claude, codex), runProcessFn: resumedRunner, preflightFn: fakeHealthyPreflight, turnResume });
    assert.equal(resumed.ok, true, resumed.problems.join("; "));
    assert.deepStrictEqual(carries(codex.seenRequests), [undefined, true], "the resumed attempt carries work");
    assert.deepStrictEqual(carries(claude.seenRequests), [undefined], "the reviewer slot after it does not");
  } finally {
    await cleanup(dir);
  }
});

test("carriesWork: the attempt after a missing hand-over record (a soft rewind) carries work, and its capture takes the staged work, so R3 holds", async () => {
  const dir = await freshRepoWithSpec();
  try {
    const claude = new RecordingFakeAdapter("claude-code");
    const codex = new RecordingFakeAdapter("codex-cli");
    let call = 0;
    const runner: typeof runProcess = async () => {
      const step = call;
      call += 1;
      if (step === 0) {
        // The turn did real work but ended without its hand-over record: OSA captures the work, finds no record, and rewinds softly.
        await writeFile(`${dir}/bar.txt`, "v1\n", "utf8");
      } else if (step === 1) {
        // The retry only writes the hand-over record: the work is still in the tree, staged, and only a capture that carries work commits it.
        await executorTurn(dir, 1, "bar.txt", [], false);
      } else {
        await reviewerTurn(dir, 2, [file("bar.txt")]);
      }
      return OK;
    };
    const result = await runDispatch(config(dir, true), { adapters: adaptersFor(claude, codex), runProcessFn: runner, preflightFn: fakeHealthyPreflight });
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(carries(codex.seenRequests), [undefined, true]);
    assert.deepStrictEqual(carries(claude.seenRequests), [undefined]);
    assert.equal((await git(dir, ["ls-tree", "-r", "--name-only", "HEAD"])).split("\n").includes("bar.txt"), true);
  } finally {
    await cleanup(dir);
  }
});
