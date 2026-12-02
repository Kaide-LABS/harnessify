// A run cancelled AFTER a builder turn has already committed (osa_cancel, or the swarm gate's abort): the turn's closing ledger entry must still say
// where HEAD was and which commits the turn made, so the resume can PROVE them as the turn's own work and reopen it instead of refusing.
// Real git in a temporary repository, a recording fake provider that commits and then aborts the run's cancel signal before it returns. The
// closing path reads HEAD and the commits with git; once the cancel scope is aborted `runProcess` refuses every call (read-only ones included),
// so the reads must run outside the scope (`outsideCancelScope`).

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClaudeCodeAdapter } from "../adapters/claude-code.ts";
import { InternalError } from "../domain/errors.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runCancelScope, type runProcess } from "../util/exec.ts";
import { repoTemplate } from "../util/repo-template.test.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { initRepo } from "./fake-provider-kit.test.ts";
import { partName, upsertPart } from "./parts-index.ts";
import { planTurnSequence } from "./plan.ts";
import { runDispatch } from "./run-loop.ts";
import { readTurnLedger } from "./turn-ledger.ts";
import { planTurnResumeFromLedger } from "./turn-resume.ts";
import { planPartsResume } from "./turn-resume-parts.ts";

const OSA_RUN = "9b2f1c3e-0a4d-4f6e-8c11-5d7a2e9b3f40";
const SEQ_RUN = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const PART_RUN = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ALL: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const TEST_MS = 60_000;

const git = (dir: string, ...args: string[]): string => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();

let preparedBase = "";
const baseRepo = repoTemplate(async (dir) => {
  await initRepo(dir);
  await writeFile(join(dir, ".gitignore"), ".osa/\n", "utf8");
  for (const f of ["PHASE_1_SPEC.md", "baby_prd.md", "context.md"]) await writeFile(join(dir, f), `${f}\n`, "utf8");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "add the loopr artifacts");
  preparedBase = git(dir, "rev-parse", "HEAD");
});

class RecordingAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  private readonly log: TurnRequest[];
  constructor(id: ProviderId, log: TurnRequest[]) {
    this.id = id;
    this.log = log;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.log.push(req);
    return this.id === "claude-code" ? new ClaudeCodeAdapter().buildInvocation(req) : { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: ALL.map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

function configFor(dir: string, o: { readonly runId: string; readonly part: boolean }): RunConfig {
  return {
    run_id: o.runId,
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
    ledger_run_id: OSA_RUN,
    ...(o.part ? { builder_only: true } : {}),
  };
}

/** The builder makes a commit and then the run is cancelled before the provider returns: its process "was killed" at that moment. */
function committingThenCancelled(dir: string, controller: AbortController): typeof runProcess {
  return (o) => {
    if (o.command !== "fake-cli" && !/claude/.test(o.command)) throw new Error(`unexpected command ${o.command}`);
    commitInDir(dir);
    controller.abort();
    return Promise.resolve({ exitCode: null, signal: "SIGKILL", stdout: "", stderr: "killed", durationMs: 1, timedOut: false } as RawInvocationResult);
  };
}

function commitInDir(dir: string): void {
  execFileSync("git", ["-C", dir, "commit", "-q", "--allow-empty", "-m", "turn work"], { encoding: "utf8" });
}

async function cancelledAfterCommit(dir: string, config: RunConfig, partLabel?: { readonly name: string; readonly worktree: string }): Promise<void> {
  const controller = new AbortController();
  const log: TurnRequest[] = [];
  const deps = {
    adapters: { "claude-code": new RecordingAdapter("claude-code", log), "codex-cli": new RecordingAdapter("codex-cli", log) },
    runProcessFn: committingThenCancelled(dir, controller),
    preflightFn: healthyPreflight,
    monitorOverride: { stallMs: 5_000, pollMs: 50, ceilingMs: 15_000 },
    ...(partLabel !== undefined ? { partLabel } : {}),
  };
  const outcome = await runCancelScope(controller.signal, () => runDispatch(config, deps)).then(
    (r) => r,
    (e: unknown) => e,
  );
  assert.ok(controller.signal.aborted, "the cancel fired");
  assert.ok(!(outcome as { ok?: boolean }).ok, "a cancelled dispatch is not a success");
}

async function withRoot<T>(fn: (root: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "osa-cancel-commit-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

test("sequential build cancelled after its turn committed: the cut-off entry has head_after and the commit, and the resume proves it and reopens the turn", { timeout: TEST_MS }, async () => {
  await withRoot(async (root) => {
    const repo = join(root, "repo");
    await mkdir(repo);
    await baseRepo.copyInto(repo);
    await cancelledAfterCommit(repo, configFor(repo, { runId: SEQ_RUN, part: false }));

    const committed = git(repo, "rev-parse", "HEAD");
    assert.notEqual(committed, preparedBase, "the fake builder committed");
    const entries = (await readTurnLedger(repo, OSA_RUN))?.entries ?? [];
    assert.equal(entries.length, 1);
    const cut = entries[0];
    assert.equal(cut?.head_before, preparedBase);
    assert.equal(cut?.head_after, committed, "the closing entry says where HEAD was");
    assert.deepStrictEqual(cut?.commits, [committed], "and lists the commit the turn made");
    assert.notEqual(cut?.state, "completed");

    const plan = await planTurnResumeFromLedger({ repoDir: repo, osaRunId: OSA_RUN, phase: 1, plan: planTurnSequence(configFor(repo, { runId: SEQ_RUN, part: false })) });
    assert.ok(plan !== null && !("refused" in plan), `the resume is planned, not refused: ${JSON.stringify(plan)}`);
    assert.equal(plan.unfinished?.slotIndex, 0);
    assert.deepStrictEqual(plan.cutOff?.commits, [committed]);
    assert.deepStrictEqual(plan.cutOff?.unproven, [], "the commit is proven as the turn's own work");
  });
});

test("part build cancelled after its turn committed: the cut-off entry has head_after and the commit, and planPartsResume proves it and reopens the part", { timeout: TEST_MS }, async () => {
  await withRoot(async (root) => {
    const repo = join(root, "repo");
    await mkdir(repo);
    await baseRepo.copyInto(repo);
    const name = partName(1, "A");
    const branch = `osa/9b2f1c3e/part-${name}`;
    const dir = join(root, name);
    git(repo, "worktree", "add", "-q", "-b", branch, dir, preparedBase);
    await upsertPart(repo, OSA_RUN, { phase: 1, part: "A", name, phase_run_id: PART_RUN, state: "pending", updated_at: "2026-08-16T10:00:00.000Z" });
    await cancelledAfterCommit(dir, configFor(dir, { runId: PART_RUN, part: true }), { name, worktree: dir });
    await upsertPart(repo, OSA_RUN, { phase: 1, part: "A", name, phase_run_id: PART_RUN, state: "running", updated_at: "2026-08-16T10:00:30.000Z" });
    await upsertPart(repo, OSA_RUN, { phase: 1, part: "A", name, phase_run_id: PART_RUN, state: "stopped", updated_at: "2026-08-16T10:01:00.000Z" });

    const committed = git(dir, "rev-parse", "HEAD");
    assert.notEqual(committed, preparedBase);
    const entries = (await readTurnLedger(dir, OSA_RUN))?.entries ?? [];
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.part, name);
    assert.equal(entries[0]?.head_after, committed);
    assert.deepStrictEqual(entries[0]?.commits, [committed]);

    const plan = await planPartsResume({
      repoDir: repo,
      osaRunId: OSA_RUN,
      phase: 1,
      parts: [{ name, phaseRunId: PART_RUN, branch, worktreeDir: dir, boundary: preparedBase, plan: planTurnSequence(configFor(dir, { runId: PART_RUN, part: true })) }],
    });
    assert.ok(!("refused" in plan), `the part is planned, not refused: ${"refused" in plan ? plan.refused : ""}`);
    const part = plan.parts[0];
    assert.equal(part?.plan.unfinished?.slotIndex, 0);
    assert.deepStrictEqual(part?.plan.cutOff?.commits, [committed]);
    assert.deepStrictEqual(part?.plan.cutOff?.unproven, []);
  });
});
