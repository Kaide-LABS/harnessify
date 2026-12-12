// A turn stopped by a no-progress window (its child processes were the only sign of life for a whole window) in the swarm, with fake providers and a
// fake process (the watchdog's own kill is tested in no-progress-stop.test.ts): the stalled part is run again once in its kept worktree, resumed from its
// own turn record and told why it was stopped, while the other part finishes; a second stop fails the part and keeps everything; a cancel is never retried.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { NoProgressStop, ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import { RunConfig as RunConfigSchema } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { MemoryEventSink } from "../osa/events.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import { withLiveContext } from "./live-turn.ts";
import { readPartsIndex } from "./parts-index.ts";
import { retryableCause, runParts, type PartsRunDeps, type PartsRunInput } from "./parts-swarm.ts";
import { readTurnLedger } from "./turn-ledger.ts";

const GIT_TIMEOUT_MS = 120_000;
const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const RUN_A = "3fa85f64-5717-4562-b3fc-2c963f66afa1";
const RUN_B = "3fa85f64-5717-4562-b3fc-2c963f66afa2";
const TEMPLATE_RUN = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const RUN_IDS: Readonly<Record<string, string>> = { "p1-a": RUN_A, "p1-b": RUN_B };
const PARTS = [
  { letter: "A", phaseRunId: RUN_A },
  { letter: "B", phaseRunId: RUN_B },
] as const;
const EXIT_OK: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
const PAIR_LIMITS = { "claude-code": 1, "codex-cli": 1 } as const;
const OPEN_LIMITS = { "claude-code": 2, "codex-cli": 2 } as const;

const TEMPLATE: RunConfig = RunConfigSchema.parse({
  run_id: TEMPLATE_RUN,
  repo_dir: "/template/unused",
  executor_providers: ["claude-code", "codex-cli"],
  turn_timeout_ms: 60_000,
  phase: 1,
  spec_path: "PHASE_1_SPEC.md",
  baby_prd_path: "baby_prd.md",
  context_path: "context.md",
});

const NO_PROGRESS: NoProgressStop = {
  cause: "cpu",
  setting: "providers.turnBusyChildMs",
  windowMs: 2_400_000,
  sinceMs: 2_400_000,
  lastProgress: { kind: "output", at: 1_000, detail: "stdout (+10 bytes)" },
  pids: [27396, 27714, 27717],
};
/** What the watchdog hands back for a turn it stopped on a no-progress window. */
const STOPPED: RawInvocationResult = {
  exitCode: null,
  signal: "SIGTERM",
  stdout: "",
  stderr: "",
  durationMs: 1,
  timedOut: true,
  stop: { reason: "stall", startedAt: 0, stoppedAt: 2_500_000, stallMs: 600_000, ceilingMs: 7_200_000, lastActivity: null, probeErrors: [], noProgress: NO_PROGRESS },
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function indexStates(repoDir: string): Promise<Record<string, string>> {
  const entries = (await readPartsIndex(repoDir, OSA_RUN))?.entries ?? [];
  return Object.fromEntries(entries.map((e) => [e.name, e.state]));
}

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  return result.stdout;
}

async function commitFile(dir: string, relPath: string, content: string, message: string): Promise<void> {
  await writeFile(join(dir, relPath), content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}

async function makeRepo(): Promise<{ repoDir: string; baseSha: string; rootDir: string }> {
  // The real path: macOS temp folders sit behind a symlink (/var -> /private/var) and Windows may give short names; git reports the real one.
  const repoDir = await realpath(await mkdtemp(join(tmpdir(), "osa-parts-limits-repo-")));
  const rootDir = await realpath(await mkdtemp(join(tmpdir(), "osa-parts-limits-root-")));
  await git(repoDir, ["init", "--quiet", "-b", "main"]);
  await git(repoDir, ["config", "user.email", "test@example.com"]);
  await git(repoDir, ["config", "user.name", "Test"]);
  await commitFile(repoDir, "PHASE_1_SPEC.md", "spec content\n", "add spec");
  await commitFile(repoDir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(repoDir, "context.md", "context content\n", "add context.md");
  return { repoDir, baseSha: (await git(repoDir, ["rev-parse", "HEAD"])).trim(), rootDir };
}

async function cleanup(...dirs: string[]): Promise<void> {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

function healthyPreflight(): Promise<PreflightSummary> {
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

class FakeAdapter implements ProviderAdapter {
  readonly id: ProviderId;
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
    return { command: "fake-cli", args: [req.provider], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("fake-cli timed out") };
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

function adapters(): Partial<Record<ProviderId, ProviderAdapter>> {
  return { "claude-code": new FakeAdapter("claude-code"), "codex-cli": new FakeAdapter("codex-cli") };
}

function draft(runId: string, reads: readonly FileRef[], written: readonly FileRef[]): HandoffRecord {
  return {
    schema_version: 1,
    run_id: runId,
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "claude-code",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...reads],
    artifacts_written: [...written],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

interface TurnCtx {
  readonly part: string;
  readonly provider: ProviderId;
  /** The attempt's index within this worktree (0 for the first process a part starts). */
  readonly n: number;
  readonly cwd: string;
  readonly prompt: string;
}

type Ok = (stdout?: string) => Promise<RawInvocationResult>;
type Script = (ctx: TurnCtx, ok: Ok) => Promise<RawInvocationResult>;

interface Harness {
  readonly runProcessFn: typeof runProcess;
  readonly log: readonly TurnCtx[];
  /** The most provider processes of one provider that were running at once. */
  readonly peak: (provider: ProviderId) => number;
}

/**
 * A fake provider process: `script` decides the outcome; `ok()` commits one file in the worktree and writes the turn's handoff record, the same
 * shape the continuity checks accept in run-loop-takeover.test.ts. The provider is passed as the invocation's argument.
 */
function harness(runIdOf: (part: string) => string, script: Script = (_ctx, ok) => ok()): Harness {
  const counts = new Map<string, number>();
  const lastWritten = new Map<string, FileRef>();
  const log: TurnCtx[] = [];
  const inFlight = new Map<ProviderId, number>();
  const peaks = new Map<ProviderId, number>();
  const runProcessFn: typeof runProcess = async (o) => {
    const part = basename(o.cwd);
    const provider = o.args[0] as ProviderId;
    const n = counts.get(o.cwd) ?? 0;
    counts.set(o.cwd, n + 1);
    const ctx: TurnCtx = { part, provider, n, cwd: o.cwd, prompt: o.stdin ?? "" };
    log.push(ctx);
    const running = (inFlight.get(provider) ?? 0) + 1;
    inFlight.set(provider, running);
    peaks.set(provider, Math.max(peaks.get(provider) ?? 0, running));
    try {
      const ok: Ok = async (stdout) => {
        const file = `${part}-${String(n)}.txt`;
        await commitFile(o.cwd, file, `${file} ${String(n)}\n`, `${part} turn ${String(n)}`);
        const written: FileRef = { path: file, sha256: "a".repeat(64) };
        const reads: FileRef[] = [
          { path: "baby_prd.md", sha256: await sha256File(join(o.cwd, "baby_prd.md")) },
          { path: "context.md", sha256: await sha256File(join(o.cwd, "context.md")) },
          { path: "PHASE_1_SPEC.md", sha256: await sha256File(join(o.cwd, "PHASE_1_SPEC.md")) },
        ];
        const prev = lastWritten.get(o.cwd);
        await writeHandoffRecord(handoffPath(o.cwd, runIdOf(part), 1, n, "executor", provider), draft(runIdOf(part), prev ? [...reads, prev] : reads, [written]));
        lastWritten.set(o.cwd, written);
        return stdout === undefined ? EXIT_OK : { ...EXIT_OK, stdout };
      };
      return await script(ctx, ok);
    } finally {
      inFlight.set(provider, (inFlight.get(provider) ?? 1) - 1);
    }
  };
  return { runProcessFn, log, peak: (provider) => peaks.get(provider) ?? 0 };
}

function swarmInput(repoDir: string, baseSha: string, rootDir: string, overrides: Partial<PartsRunInput> = {}): PartsRunInput {
  return { repoDir, osaRunId: OSA_RUN, phase: 1, baseSha, baseConfig: TEMPLATE, worktreeRoot: join(rootDir, "worktrees"), parts: PARTS, secondPass: "always", ...overrides };
}

function swarmDeps(h: Harness, overrides: Partial<PartsRunDeps> = {}): PartsRunDeps {
  return {
    limits: PAIR_LIMITS,
    dispatchDeps: { adapters: adapters(), runProcessFn: h.runProcessFn, preflightFn: healthyPreflight, sleepFn: () => Promise.resolve(), networkRetryDelaysMs: [] },
    ...overrides,
  };
}

function recordingEvents(): { readonly sink: NonNullable<PartsRunDeps["events"]>; readonly emitted: { readonly event: string; readonly data: Readonly<Record<string, unknown>> | undefined }[] } {
  const emitted: { event: string; data: Readonly<Record<string, unknown>> | undefined }[] = [];
  return { sink: { emit: (event, data) => { emitted.push({ event, data }); return Promise.resolve(); } }, emitted };
}

const STOP_NOTE = /WHY THE LAST ATTEMPT WAS STOPPED/;

test("a part stopped on a no-progress window while the other part finishes: it is run again once, resumed from its own record and told why; the phase is built", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const events = new MemoryEventSink(OSA_RUN);
    const h = harness((part) => RUN_IDS[part] ?? RUN_A, async (ctx, ok) => {
      if (ctx.part === "p1-a" && ctx.n === 0) {
        // The other part is done well before this one's stop arrives.
        await sleep(300);
        return STOPPED;
      }
      return ok();
    });
    const out = await withLiveContext({ repoDir, osaRunId: OSA_RUN, events, stallSeconds: 120, noTimers: true }, () =>
      runParts(swarmInput(repoDir, baseSha, rootDir), swarmDeps(h, { limits: OPEN_LIMITS, events })),
    );
    assert.deepEqual(out.parts.map((p) => p.state), ["built", "built"], out.reason ?? "");
    assert.equal(out.halted, false);
    assert.equal(out.parts[0]?.retry?.recovered, true);
    assert.match(out.parts[0]?.retry?.cause ?? "", /kept using CPU for 40m 0s with no other progress/);
    assert.equal(out.parts[1]?.retry, undefined, "the other part was not retried");
    assert.equal(h.log.filter((c) => c.part === "p1-b").length, 2, "the other part ran its own turns once");

    const retried = events.events.filter((e) => e.event === "part_retried");
    assert.equal(retried.length, 1);
    assert.equal(retried[0]?.data["part"], "p1-a");
    assert.deepEqual(retried[0]?.data["no_progress"], { cause: "cpu", setting: "providers.turnBusyChildMs", window_ms: 2_400_000, since_ms: 2_400_000, killed_pids: [27396, 27714, 27717] });
    const logged = events.events.filter((e) => e.event === "turn_no_progress");
    assert.equal(logged.length, 1, "the stop is logged once, on its own, with the reason");
    assert.equal(logged[0]?.data["part"], "p1-a");
    assert.equal(logged[0]?.data["window_ms"], 2_400_000);
    assert.deepEqual(logged[0]?.data["killed_pids"], [27396, 27714, 27717]);

    // Kill and resume: the stopped turn is kept in the part's own ledger as stopped, and the retry resumes from it rather than from the start.
    const ledger = (await readTurnLedger(out.parts[0]?.worktreePath ?? "", OSA_RUN))?.entries ?? [];
    const stopped = ledger.filter((e) => e.state === "stopped");
    assert.equal(stopped.length, 1);
    assert.equal(stopped[0]?.failure_kind, "stalled");
    const retryTurn = h.log.find((c) => c.part === "p1-a" && c.n === 1);
    assert.match(retryTurn?.prompt ?? "", /RESUME NOTICE: this turn was cut off before it finished \(it stalled\)/);
    assert.match(retryTurn?.prompt ?? "", STOP_NOTE);
    assert.match(retryTurn?.prompt ?? "", /timeout 120/);
    assert.doesNotMatch(h.log.find((c) => c.part === "p1-b")?.prompt ?? "", STOP_NOTE, "the other part's turns are not told");
    assert.doesNotMatch(h.log.find((c) => c.part === "p1-a" && c.n === 2)?.prompt ?? "", STOP_NOTE, "only the turn that resumes is told, not the one after it");
    assert.deepEqual(await indexStates(repoDir), { "p1-a": "built", "p1-b": "built" });
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

test("a part stopped twice fails with both reasons and is never run a third time; the other part stays built and every worktree is kept", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const events = new MemoryEventSink(OSA_RUN);
    const h = harness((part) => RUN_IDS[part] ?? RUN_A, async (ctx, ok) => (ctx.part === "p1-a" ? STOPPED : ok()));
    const out = await withLiveContext({ repoDir, osaRunId: OSA_RUN, events, stallSeconds: 120, noTimers: true }, () =>
      runParts(swarmInput(repoDir, baseSha, rootDir), swarmDeps(h, { limits: OPEN_LIMITS, events })),
    );
    assert.deepEqual(out.parts.map((p) => p.state), ["failed", "built"]);
    assert.equal(h.log.filter((c) => c.part === "p1-a").length, 2, "one turn and one retry, no more");
    assert.equal(out.halted, true);
    assert.match(out.reason ?? "", /Part p1-a failed: .*made no real progress/);
    assert.match(out.reason ?? "", /had already failed once and was run again: .*made no real progress/);
    assert.equal(events.events.filter((e) => e.event === "turn_no_progress").length, 2);
    assert.deepEqual(await indexStates(repoDir), { "p1-a": "failed", "p1-b": "built" });
    assert.notEqual(out.parts[0]?.worktreePath, null, "the stopped part's worktree is kept");
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

test("a part that stalled with no no-progress mark (the plain stall rule) is retried as before, with the earlier cause and no extra note", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const events = new MemoryEventSink(OSA_RUN);
    const plain: RawInvocationResult = { ...STOPPED, stop: { reason: "stall", startedAt: 0, stoppedAt: 600_000, stallMs: 600_000, ceilingMs: 7_200_000, lastActivity: null, probeErrors: [] } };
    const h = harness((part) => RUN_IDS[part] ?? RUN_A, async (ctx, ok) => (ctx.part === "p1-a" && ctx.n === 0 ? plain : ok()));
    const out = await runParts(swarmInput(repoDir, baseSha, rootDir), swarmDeps(h, { limits: OPEN_LIMITS, events }));
    assert.deepEqual(out.parts.map((p) => p.state), ["built", "built"]);
    assert.equal(out.parts[0]?.retry?.cause, "its provider timed out or stalled");
    const retried = events.events.find((e) => e.event === "part_retried");
    assert.equal(retried?.data["no_progress"], undefined);
    assert.doesNotMatch(h.log.find((c) => c.part === "p1-a" && c.n === 1)?.prompt ?? "", STOP_NOTE);
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

test("cancel: a part whose turn was stopped as the run was cancelled is not run again, and nothing more starts", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const controller = new AbortController();
    const events = new MemoryEventSink(OSA_RUN);
    const h = harness((part) => RUN_IDS[part] ?? RUN_A, async (ctx, ok) => {
      if (ctx.part === "p1-a" && ctx.n === 0) {
        controller.abort();
        return STOPPED;
      }
      return ok();
    });
    const out = await runParts(swarmInput(repoDir, baseSha, rootDir), swarmDeps(h, { limits: OPEN_LIMITS, signal: controller.signal, events }));
    assert.equal(h.log.filter((c) => c.part === "p1-a").length, 1, "no retry after a cancel");
    assert.equal(events.events.filter((e) => e.event === "part_retried").length, 0);
    assert.equal(out.halted, true);
    assert.match(out.reason ?? "", /cancel/i);
    assert.notEqual(out.parts[0]?.state, "built");
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

test("retryableCause: a no-progress stop is retryable with its own cause; any other timeout keeps the earlier one", () => {
  const stopped = (noProgress?: NoProgressStop) => ({
    state: "failed" as const,
    worktreePath: "/w",
    runResult: { ok: false, exitCode: ExitCode.TURN_TIMEOUT, turns: [], halt: null, problems: ["x"], warnings: [], ...(noProgress !== undefined ? { noProgress } : {}) },
  });
  assert.equal(retryableCause(stopped()), "its provider timed out or stalled");
  assert.match(retryableCause(stopped(NO_PROGRESS)) ?? "", /kept using CPU for 40m 0s with no other progress, so its turn was stopped \(providers\.turnBusyChildMs\)/);
  assert.match(retryableCause(stopped({ ...NO_PROGRESS, cause: "child_activity", setting: "providers.turnChildChurnMs" })) ?? "", /kept starting and ending/);
});
