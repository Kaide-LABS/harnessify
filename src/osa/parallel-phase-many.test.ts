// A phase built in MORE than two parts (`build.parallel.maxParts` 3 to 5), through the real parts runner, real git worktrees, the real combine, commit,
// combine record and seal. The providers are fake processes (a script decides each turn's outcome and commits one file in the part's worktree); only the
// combined review after the merge is a fake. Covered: the parts really overlap (3 and 5), the pool limits hold when they cannot all start together, a part
// that fails, a seam conflict between parts 2 and 3 (an undeclared change, and a real octopus merge conflict), the seam checks over N parts, and a resume
// after the run was killed with one part unfinished.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
import { type FileRef, type HandoffRecord, writeHandoffRecord } from "../domain/relay.ts";
import { RunConfig as RunConfigSchema } from "../domain/run.ts";
import type { ProviderId, RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { combinePath } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { combineParts, mergeBranches, mergeInProgress, type CombinePart } from "../dispatch/parts-combine.ts";
import { PART_LETTERS, type PartLetter, partName, readPartsIndex } from "../dispatch/parts-index.ts";
import { runSeamChecks } from "../dispatch/seam-check.ts";
import { runParts, type PartsRunInput, type PartsRunResult } from "../dispatch/parts-swarm.ts";
import { readWorktreeRegistry } from "../dispatch/worktree-registry.ts";
import type { PhaseSuiteGate } from "../dispatch/suite-gate-types.ts";
import { MemoryEventSink } from "./events.ts";
import { runParallelPhase, type ParallelPhaseDeps, type ParallelPhaseInput } from "./parallel-phase.ts";

const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const TEMPLATE_RUN = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const GIT_TIMEOUT_MS = 120_000;
const EXIT_OK: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
const BOOM: RawInvocationResult = { exitCode: 1, signal: null, stdout: "", stderr: "boom", durationMs: 1, timedOut: false };
const RUN_IDS: Readonly<Record<PartLetter, string>> = {
  A: "3fa85f64-5717-4562-b3fc-2c963f66afa1",
  B: "3fa85f64-5717-4562-b3fc-2c963f66afa2",
  C: "3fa85f64-5717-4562-b3fc-2c963f66afa3",
  D: "3fa85f64-5717-4562-b3fc-2c963f66afa4",
  E: "3fa85f64-5717-4562-b3fc-2c963f66afa5",
};

const TEMPLATE = RunConfigSchema.parse({
  run_id: TEMPLATE_RUN,
  repo_dir: "/template/unused",
  executor_providers: ["claude-code", "codex-cli"],
  turn_timeout_ms: 60_000,
  phase: 1,
  spec_path: "PHASE_1_SPEC.md",
  baby_prd_path: "baby_prd.md",
  context_path: "context.md",
});

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The first `n` parts, each with the one file its fake builder commits (`<part name>-0.txt`). */
function partsOf(n: number): readonly { readonly letter: PartLetter; readonly phaseRunId: string; readonly files: readonly string[] }[] {
  return PART_LETTERS.slice(0, n).map((letter) => ({ letter, phaseRunId: RUN_IDS[letter], files: [`${partName(1, letter)}-0.txt`] }));
}

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  return result.stdout.trim();
}

async function commitFile(dir: string, relPath: string, content: string, message: string): Promise<void> {
  await writeFile(join(dir, relPath), content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}

async function makeRepo(): Promise<{ repoDir: string; baseSha: string; rootDir: string }> {
  const repoDir = await realpath(await mkdtemp(join(tmpdir(), "osa-many-repo-")));
  const rootDir = await realpath(await mkdtemp(join(tmpdir(), "osa-many-root-")));
  await git(repoDir, ["init", "--quiet", "-b", "main"]);
  await git(repoDir, ["config", "user.email", "test@example.com"]);
  await git(repoDir, ["config", "user.name", "Test"]);
  await commitFile(repoDir, "PHASE_1_SPEC.md", "spec content\n", "add spec");
  await commitFile(repoDir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(repoDir, "context.md", "context content\n", "add context.md");
  return { repoDir, baseSha: await git(repoDir, ["rev-parse", "HEAD"]), rootDir };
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
  readonly n: number;
  readonly cwd: string;
}
type Ok = () => Promise<RawInvocationResult>;
type Script = (ctx: TurnCtx, ok: Ok) => Promise<RawInvocationResult>;

interface Harness {
  readonly runProcessFn: typeof runProcess;
  readonly log: readonly TurnCtx[];
  /** The most provider processes (of any provider) that were running at the same moment. */
  readonly peakTotal: () => number;
  /** The most processes of one provider running at the same moment. */
  readonly peak: (provider: ProviderId) => number;
}

/** A fake provider process: `script` decides the outcome; `ok()` commits `<part>-<n>.txt` in the worktree and writes the turn's hand-over record. */
function harness(script: Script = (_ctx, ok) => ok()): Harness {
  const counts = new Map<string, number>();
  const log: TurnCtx[] = [];
  const inFlight = new Map<ProviderId, number>();
  const peaks = new Map<ProviderId, number>();
  let total = 0;
  let peakTotal = 0;
  const runProcessFn: typeof runProcess = async (o) => {
    const part = basename(o.cwd);
    const provider = o.args[0] as ProviderId;
    const n = counts.get(o.cwd) ?? 0;
    counts.set(o.cwd, n + 1);
    const ctx: TurnCtx = { part, provider, n, cwd: o.cwd };
    log.push(ctx);
    const running = (inFlight.get(provider) ?? 0) + 1;
    inFlight.set(provider, running);
    peaks.set(provider, Math.max(peaks.get(provider) ?? 0, running));
    total += 1;
    peakTotal = Math.max(peakTotal, total);
    try {
      const ok: Ok = async () => {
        const file = `${part}-${String(n)}.txt`;
        // Each file has its own text: parts that commit at the same moment must not write the same blob into the shared object store at once (on Windows
        // git can fail that race with exit 128, which says nothing about the code under test).
        await commitFile(o.cwd, file, `${file} ${String(n)}\n`, `${part} turn ${String(n)}`);
        // The turn's prompt names the exact path its hand-over record must be written to (its turn index and its phase run id are the run loop's choice).
        const target = /exact path "([^"]+[\\/]handoff[\\/]\d+[\\/]\d{3}-executor-[a-z-]+\.json)"/.exec(o.stdin ?? "")?.[1];
        if (target === undefined) throw new Error("the prompt does not name the hand-over record path");
        const runId = /runs[\\/]([0-9a-f-]{36})[\\/]handoff/.exec(target)?.[1] ?? "";
        const reads: FileRef[] = [
          { path: "baby_prd.md", sha256: await sha256File(join(o.cwd, "baby_prd.md")) },
          { path: "context.md", sha256: await sha256File(join(o.cwd, "context.md")) },
          { path: "PHASE_1_SPEC.md", sha256: await sha256File(join(o.cwd, "PHASE_1_SPEC.md")) },
        ];
        await writeHandoffRecord(target, draft(runId, reads, [{ path: file, sha256: "a".repeat(64) }]));
        return EXIT_OK;
      };
      return await script(ctx, ok);
    } finally {
      total -= 1;
      inFlight.set(provider, (inFlight.get(provider) ?? 1) - 1);
    }
  };
  return { runProcessFn, log, peakTotal: () => peakTotal, peak: (provider) => peaks.get(provider) ?? 0 };
}

function dispatchDeps(h: Harness) {
  return { adapters: adapters(), runProcessFn: h.runProcessFn, preflightFn: healthyPreflight, sleepFn: () => Promise.resolve(), networkRetryDelaysMs: [] } as const;
}

function swarmInput(repoDir: string, baseSha: string, rootDir: string, n: number): PartsRunInput {
  return { repoDir, osaRunId: OSA_RUN, phase: 1, baseSha, baseConfig: TEMPLATE, worktreeRoot: join(rootDir, "worktrees"), parts: partsOf(n), secondPass: "never" };
}

/** Resolves once `parties` have arrived, or after `waitMs`. */
function barrier(parties: number, waitMs: number) {
  let arrived = 0;
  let open: () => void = () => undefined;
  const all = new Promise<void>((resolve) => {
    open = resolve;
  });
  return {
    arrive(): void {
      arrived += 1;
      if (arrived >= parties) open();
    },
    wait: async (): Promise<void> => {
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([all, new Promise<void>((resolve) => (timer = setTimeout(resolve, waitMs)))]);
      } finally {
        clearTimeout(timer);
      }
    },
    arrived: (): number => arrived,
  };
}

const states = (out: PartsRunResult): string[] => out.parts.map((p) => p.state);

// ---- the parts overlap ----------------------------------------------------------------------------------------------------------------------

for (const [count, limits] of [
  [3, { "claude-code": 2, "codex-cli": 1 }],
  [5, { "claude-code": 3, "codex-cli": 2 }],
] as const) {
  test(`${String(count)} parts really run at the same time: every first turn is running before any of them ends, one worktree and one ledger each`, { timeout: 120_000 }, async () => {
    const { repoDir, baseSha, rootDir } = await makeRepo();
    try {
      const meet = barrier(count, 60_000);
      const h = harness(async (ctx, ok) => {
        meet.arrive();
        await meet.wait();
        return ok();
      });
      const out = await runParts(swarmInput(repoDir, baseSha, rootDir, count), { limits, dispatchDeps: dispatchDeps(h) });
      assert.equal(meet.arrived(), count);
      assert.equal(h.peakTotal(), count, "all the parts' turns were in flight together (the barrier only opens when they all are)");
      assert.deepEqual(states(out), Array(count).fill("built"));
      assert.equal(out.halted, false);
      assert.equal(h.log.length, count, "one builder turn each (secondPass never)");
      assert.equal(new Set(out.parts.map((p) => p.worktreePath)).size, count);
      assert.equal(out.parts.filter((p) => p.worktreePath !== null && existsSync(p.worktreePath)).length, count);
      assert.deepEqual((await readPartsIndex(repoDir, OSA_RUN))?.entries.map((e) => e.state).sort(), Array(count).fill("built"));
      assert.equal(await git(repoDir, ["rev-parse", "HEAD"]), baseSha, "the parts runner merges nothing");
    } finally {
      await cleanup(repoDir, rootDir);
    }
  });
}

test("5 parts on providers that allow one turn each: no more than two turns ever run at once, the other three wait their turn, and all five are built", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    // The first two turns (one per provider) meet before either ends, so both are in flight together however slow the machine is (a fixed 40 ms
    // pause was shorter than a Windows runner's git calls, and the second provider's turn started after the first had ended). A third turn that started
    // while they run would still show: every turn then also holds for 40 ms, and the peaks are read at the end.
    const meet = barrier(2, 60_000);
    const h = harness(async (_ctx, ok) => {
      meet.arrive();
      await meet.wait();
      await sleep(40);
      return ok();
    });
    const out = await runParts(swarmInput(repoDir, baseSha, rootDir, 5), { limits: { "claude-code": 1, "codex-cli": 1 }, dispatchDeps: dispatchDeps(h) });
    assert.deepEqual(states(out), ["built", "built", "built", "built", "built"], out.parts.map((p) => p.reason ?? "").join(" | "));
    assert.ok(h.peak("claude-code") <= 1 && h.peak("codex-cli") <= 1, "no provider ran more turns than its limit");
    assert.equal(h.peakTotal(), 2, "the two providers ran one turn each at the same time, and no more");
    assert.equal(h.log.length, 5);
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

// ---- a failing part -------------------------------------------------------------------------------------------------------------------------

test("3 parts, the middle one fails: the others are built and kept, nothing is merged, and the halt names that part and says it cannot be resumed", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const h = harness((ctx, ok) => (ctx.part === "p1-b" ? Promise.resolve(BOOM) : ok()));
    const out = await runParts(swarmInput(repoDir, baseSha, rootDir, 3), { limits: { "claude-code": 2, "codex-cli": 1 }, dispatchDeps: dispatchDeps(h) });
    assert.deepEqual(states(out), ["built", "failed", "built"]);
    assert.equal(h.log.filter((c) => c.part === "p1-b").length, 2, "the failed part was run once more, never a third time");
    assert.equal(out.halted, true);
    assert.equal(out.resumable, false);
    assert.match(out.reason ?? "", /Part p1-b failed/);
    assert.equal(await git(repoDir, ["rev-parse", "HEAD"]), baseSha, "nothing was merged");
    for (const part of out.parts) assert.ok(part.worktreePath !== null && existsSync(part.worktreePath), "every worktree is kept");
    assert.deepEqual(Object.fromEntries((await readPartsIndex(repoDir, OSA_RUN))?.entries.map((e) => [e.name, e.state]) ?? []), { "p1-a": "built", "p1-b": "failed", "p1-c": "built" });
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

test("5 parts, the last one fails while the others finish: the phase stops with the four built parts kept and no merge", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const h = harness((ctx, ok) => (ctx.part === "p1-e" ? Promise.resolve(BOOM) : ok()));
    const events = new MemoryEventSink(OSA_RUN);
    const phase: ParallelPhaseInput = phaseInput(repoDir, rootDir, 5, h, events);
    const result = await runParallelPhase(phase, { runCombinedReviewFn: () => Promise.reject(new Error("the review must not run")) });
    assert.equal(result.ok, false);
    assert.match(result.problems.join(" "), /Part p1-e failed/);
    assert.equal(await git(repoDir, ["rev-parse", "HEAD"]), baseSha, "nothing was combined");
    assert.equal(existsSync(combinePath(repoDir, OSA_RUN, 1)), false, "no combine record was written");
    assert.deepEqual(events.names().filter((n) => n === "combine_done"), []);
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

// ---- the whole phase: combine, commit, record, seal ------------------------------------------------------------------------------------------

function phaseInput(repoDir: string, rootDir: string, n: number, h: Harness, events: MemoryEventSink, limits: Partial<Record<ProviderId, number>> = { "claude-code": 3, "codex-cli": 2 }): ParallelPhaseInput {
  const noSuite = { verify: () => Promise.reject(new Error("the suite gate is not used by these tests")) } as unknown as PhaseSuiteGate;
  return {
    repoDir,
    osaRunId: OSA_RUN,
    runConfig: RunConfigSchema.parse({ ...TEMPLATE, repo_dir: repoDir, run_id: "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d" }),
    parts: partsOf(n).map(({ letter, files }) => ({ letter, files })),
    worktreeRoot: join(rootDir, "worktrees"),
    limits,
    secondPass: "never",
    partDeps: dispatchDeps(h),
    review: { suiteGate: noSuite, dispatchDeps: {} },
    events,
  };
}

const PASSING_REVIEW: ParallelPhaseDeps["runCombinedReviewFn"] = () =>
  Promise.resolve({ ok: true, suite: null, fixTurnUsed: false, review: { ok: true, exitCode: ExitCode.OK, turns: [{ turnIndex: 0, archetype: "reviewer", provider: "claude-code", status: "completed", continuityVerdict: null, retried: false }], halt: null, problems: [], warnings: [] }, reason: null });

for (const count of [3, 5]) {
  test(`a ${String(count)}-part phase: the parts overlap, combine in one merge of ${String(count)} tips, commit, record and seal, and the review runs once`, { timeout: 180_000 }, async () => {
    const { repoDir, baseSha, rootDir } = await makeRepo();
    try {
      const meet = barrier(count, 60_000);
      const h = harness(async (_ctx, ok) => {
        meet.arrive();
        await meet.wait();
        return ok();
      });
      const events = new MemoryEventSink(OSA_RUN);
      const combined: { headBefore: string; headAfter: string }[] = [];
      let reviews = 0;
      const result = await runParallelPhase(phaseInput(repoDir, rootDir, count, h, events), {
        runCombinedReviewFn: (...args) => {
          reviews += 1;
          return (PASSING_REVIEW as NonNullable<typeof PASSING_REVIEW>)(...args);
        },
        onCombined: (combine) => combined.push({ headBefore: combine.headBefore, headAfter: combine.headAfter }),
      });
      assert.equal(result.ok, true, result.problems.join("; "));
      assert.equal(h.peakTotal(), count, "the parts overlapped");
      const head = await git(repoDir, ["rev-parse", "HEAD"]);
      assert.equal((await git(repoDir, ["rev-list", "--parents", "-n", "1", head])).split(" ").length, count + 2, "HEAD is one merge commit: the commit itself, the base and every part's tip");
      for (const { letter } of partsOf(count)) assert.ok(existsSync(join(repoDir, `${partName(1, letter)}-0.txt`)), `part ${letter}'s file is in the main repository`);
      assert.equal(await git(repoDir, ["status", "--porcelain", "--untracked-files=no"]), "", "nothing tracked is left uncommitted");
      assert.equal(await mergeInProgress(repoDir), false);
      const record = JSON.parse(await readFile(combinePath(repoDir, OSA_RUN, 1), "utf8")) as HandoffRecord;
      assert.equal(record.repo.head_before, baseSha);
      assert.equal(record.repo.head_after, head);
      assert.equal(reviews, 1);
      assert.deepEqual(combined, [{ headBefore: baseSha, headAfter: head }]);
      const finished = events.events.find((e) => e.event === "parts_finished");
      assert.deepEqual(Object.keys((finished?.data["states"] ?? {}) as object).sort(), partsOf(count).map((p) => partName(1, p.letter)));
    } finally {
      await cleanup(repoDir, rootDir);
    }
  });
}

// ---- a seam conflict between parts 2 and 3 ----------------------------------------------------------------------------------------------------

test("a seam conflict between parts 2 and 3: part C also changes part B's file, so the combine refuses before any merge, names Part C and the file, and keeps every part", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const h = harness(async (ctx, ok) => {
      if (ctx.part === "p1-c") await commitFile(ctx.cwd, "p1-b-0.txt", "C wrote B's file\n", "C reaches into B");
      return ok();
    });
    const events = new MemoryEventSink(OSA_RUN);
    const result = await runParallelPhase(phaseInput(repoDir, rootDir, 3, h, events), { runCombinedReviewFn: () => Promise.reject(new Error("the review must not run")) });
    assert.equal(result.ok, false);
    assert.match(result.problems.join(" "), /Part C changed p1-b-0\.txt, which is not among its declared files/);
    assert.equal(await git(repoDir, ["rev-parse", "HEAD"]), baseSha, "nothing was merged");
    assert.equal(await mergeInProgress(repoDir), false);
    assert.equal(await git(repoDir, ["status", "--porcelain", "--untracked-files=no"]), "");
    const registry = await readWorktreeRegistry(repoDir, OSA_RUN);
    assert.equal(registry?.entries.filter((e) => e.state === "created" || e.state === "kept").length, 3, "all three worktrees are kept");
    assert.equal(existsSync(combinePath(repoDir, OSA_RUN, 1)), false);
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

/** Three branches off one base: part A its own file, parts B and C both edit `shared.txt` differently. */
async function conflictingBranches(): Promise<{ repoDir: string; baseSha: string; tips: string[]; cleanup: () => Promise<void> }> {
  const repoDir = await realpath(await mkdtemp(join(tmpdir(), "osa-many-conflict-")));
  await git(repoDir, ["init", "--quiet", "-b", "main"]);
  await git(repoDir, ["config", "user.email", "test@example.com"]);
  await git(repoDir, ["config", "user.name", "Test"]);
  await commitFile(repoDir, "shared.txt", "base\n", "base");
  const baseSha = await git(repoDir, ["rev-parse", "HEAD"]);
  const tips: string[] = [];
  for (const [branch, file, text] of [["part-a", "a.txt", "a\n"], ["part-b", "shared.txt", "from B\n"], ["part-c", "shared.txt", "from C\n"]] as const) {
    await git(repoDir, ["checkout", "--quiet", "-b", branch, baseSha]);
    await commitFile(repoDir, file, text, `${branch} work`);
    tips.push(await git(repoDir, ["rev-parse", "HEAD"]));
  }
  await git(repoDir, ["checkout", "--quiet", "main"]);
  return { repoDir, baseSha, tips, cleanup: () => cleanup(repoDir) };
}

test("a real merge conflict between parts 2 and 3 (an octopus merge): the merge is refused with the reason, and the main repository is exactly as it was", { timeout: 120_000 }, async () => {
  const c = await conflictingBranches();
  try {
    const merged = await mergeBranches(c.repoDir, c.baseSha, c.tips);
    assert.equal(merged.ok, false);
    assert.match(merged.ok ? "" : merged.reason, /conflict|failed/i);
    assert.match(merged.ok ? "" : merged.reason, /restored|aborted|as it was/);
    assert.equal(await mergeInProgress(c.repoDir), false, "no merge is left in progress");
    assert.equal(await git(c.repoDir, ["rev-parse", "HEAD"]), c.baseSha);
    assert.equal(await git(c.repoDir, ["status", "--porcelain"]), "", "no file is left changed or staged");
    assert.equal(existsSync(join(c.repoDir, "a.txt")), false, "part A's file did not stay behind from the half-done merge");
    const again = await mergeBranches(c.repoDir, c.baseSha, [c.tips[0] as string, c.tips[1] as string]);
    assert.equal(again.ok, true, "the repository can merge the parts that do not conflict afterwards");
    await git(c.repoDir, ["merge", "--abort"]);
  } finally {
    await c.cleanup();
  }
});

// ---- the seam checks over N parts ------------------------------------------------------------------------------------------------------------

test("the seam checks cover every part: with 3 parts built, the part-files check passes, and fails naming Part C when it changed Part B's file", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const clean = harness((ctx, ok) => (ctx.part === "p1-c" && ctx.n === 99 ? Promise.resolve(BOOM) : ok()));
    const out = await runParts(swarmInput(repoDir, baseSha, rootDir, 3), { limits: { "claude-code": 2, "codex-cli": 1 }, dispatchDeps: dispatchDeps(clean) });
    assert.deepEqual(states(out), ["built", "built", "built"]);
    const registry = (await readWorktreeRegistry(repoDir, OSA_RUN))?.entries ?? [];
    const combineParts3 = (declared: Record<string, readonly string[]>): CombinePart[] =>
      out.parts.map((p) => ({ letter: p.letter, branch: p.branch as string, worktreePath: p.worktreePath as string, declaredFiles: declared[p.letter] ?? [] }));
    const passing = combineParts3({ A: ["p1-a-0.txt"], B: ["p1-b-0.txt"], C: ["p1-c-0.txt"] });
    const suiteOk = () => Promise.resolve({ kind: "passed", testedCommit: baseSha, reused: false } as unknown as Awaited<ReturnType<Parameters<typeof runSeamChecks>[0]["verifySuite"]>>);
    const specMd = "## Contract between parts\nNothing shared in a checkable form.\n";
    const ok = await runSeamChecks({ repoDir, mergeSha: baseSha, specMd, combine: { repoDir, baseSha, parts: passing, registry }, partReviews: [], verifySuite: suiteOk });
    assert.equal(ok.ok, true, JSON.stringify(ok.checks));
    assert.deepEqual(ok.checks.map((x) => x.name), ["part_reviews", "part_files", "contract", "suite"]);

    // Part C declares only its own file, but a change of C that lies in B's declared set is the seam problem: declare B's file for B and C's for C,
    // then let C's worktree change B's file.
    await commitFile(out.parts[2]?.worktreePath as string, "p1-b-0.txt", "C changed B's file\n", "C reaches into B");
    const failing = await runSeamChecks({ repoDir, mergeSha: baseSha, specMd, combine: { repoDir, baseSha, parts: passing, registry }, partReviews: [], verifySuite: suiteOk });
    assert.equal(failing.ok, false);
    assert.equal(failing.failed, "part_files");
    assert.match(failing.checks.find((x) => x.name === "part_files")?.detail ?? "", /Part C changed p1-b-0\.txt/);
    assert.equal(failing.checks.some((x) => x.name === "suite"), false, "the suite is not run once a cheaper check has failed");
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

test("declared files shared by parts 2 and 3, and by 1 and 5, are both named in the combine's refusal (every pair, not only the first)", { timeout: 120_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const h = harness();
    const out = await runParts(swarmInput(repoDir, baseSha, rootDir, 5), { limits: { "claude-code": 3, "codex-cli": 2 }, dispatchDeps: dispatchDeps(h) });
    assert.deepEqual(states(out), Array(5).fill("built"));
    const parts: CombinePart[] = out.parts.map((p) => ({
      letter: p.letter,
      branch: p.branch as string,
      worktreePath: p.worktreePath as string,
      declaredFiles: p.letter === "C" ? ["p1-b-0.txt", "p1-c-0.txt"] : p.letter === "E" ? ["p1-a-0.txt", "p1-e-0.txt"] : [`${p.name}-0.txt`],
    }));
    const refused = await combineParts({ repoDir, baseSha, parts });
    assert.equal(refused.ok, false);
    const reason = refused.ok ? "" : refused.reason;
    assert.match(reason, /Parts B and C overlap on p1-b-0\.txt and p1-b-0\.txt/);
    assert.match(reason, /Parts A and E overlap on p1-a-0\.txt and p1-a-0\.txt/);
    assert.equal(await git(repoDir, ["rev-parse", "HEAD"]), baseSha);
  } finally {
    await cleanup(repoDir, rootDir);
  }
});

// ---- resume after a kill ---------------------------------------------------------------------------------------------------------------------

test("5 parts, the run is killed while part D is still in its turn: the four finished parts stay built, D is stopped, and a second run builds only D, in its own worktree", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const controller = new AbortController();
    const dStarted = barrier(1, 60_000);
    const killed: RawInvocationResult[] = [];
    const first = harness(async (ctx, ok) => {
      if (ctx.part !== "p1-d") return ok();
      dStarted.arrive();
      // A real process that outlives the run: only the cancel can end it.
      const raw = await runProcess({ command: process.execPath, args: ["-e", "setTimeout(() => {}, 60000)"], cwd: ctx.cwd, timeoutMs: 60_000 });
      killed.push(raw);
      return raw;
    });
    const limits = { "claude-code": 3, "codex-cli": 2 };
    const run = runParts(swarmInput(repoDir, baseSha, rootDir, 5), { limits, dispatchDeps: dispatchDeps(first), signal: controller.signal });
    await dStarted.wait();
    // The other four parts finish first: wait for their branches to carry a commit each.
    const deadline = Date.now() + 60_000;
    // "Finished" is the part's entry in the parts index reading "built", written after its commit and its record. (The file existing in its worktree only
    // says the commit has started, and on a slow runner the abort below then caught part E before it had finished.) A read that meets the index while it is
    // being replaced is not an answer yet.
    const done = async (): Promise<boolean> => {
      try {
        const entries = (await readPartsIndex(repoDir, OSA_RUN))?.entries ?? [];
        return (["A", "B", "C", "E"] as const).every((letter) => entries.some((e) => e.name === partName(1, letter) && e.state === "built"));
      } catch {
        return false;
      }
    };
    while (!(await done())) {
      if (Date.now() > deadline) throw new Error("the other parts did not finish");
      await sleep(50);
    }
    await sleep(500);
    controller.abort();
    const out1 = await run;
    assert.equal(killed.length, 1);
    assert.ok((killed[0]?.signal ?? null) !== null || (killed[0]?.exitCode ?? 0) !== 0, "D's process was killed by the cancel");
    assert.deepEqual(states(out1), ["built", "built", "built", "stopped", "built"]);
    assert.equal(out1.halted, true);
    assert.equal(out1.resumable, true, "no part failed, so the run can be resumed");
    assert.deepEqual(Object.fromEntries((await readPartsIndex(repoDir, OSA_RUN))?.entries.map((e) => [e.name, e.state]) ?? []), { "p1-a": "built", "p1-b": "built", "p1-c": "built", "p1-d": "stopped", "p1-e": "built" });

    const second = harness();
    const out2 = await runParts(swarmInput(repoDir, baseSha, rootDir, 5), { limits, dispatchDeps: dispatchDeps(second) });
    assert.deepEqual(states(out2), Array(5).fill("built"), out2.parts.map((p) => p.reason ?? "").join(" | "));
    assert.equal(out2.halted, false);
    assert.deepEqual([...new Set(second.log.map((c) => c.part))], ["p1-d"], "only the part that was not finished ran again");
    assert.equal(out2.parts[3]?.worktreePath, out1.parts[3]?.worktreePath, "D went on in its own worktree");
    const registry = (await readWorktreeRegistry(repoDir, OSA_RUN))?.entries ?? [];
    assert.equal(registry.filter((e) => e.state === "created").length, 5, "each worktree was created once");
    assert.equal(await git(repoDir, ["rev-parse", "HEAD"]), baseSha);
  } finally {
    await cleanup(repoDir, rootDir);
  }
});
