// Resuming a phase at its unfinished turn, through runDispatch with a recording runProcess: the finished slot is not dispatched again, the
// unfinished claude-code turn reopens its recorded conversation with the cut-off note, a refused reopen re-runs only that turn in a new
// session, and nothing the cut-off turn committed or left in the working tree is reset away.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClaudeCodeAdapter } from "../adapters/claude-code.ts";
import { InternalError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath, toRepoRelPosix } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { initRepo } from "./fake-provider-kit.test.ts";
import { planTurnSequence } from "./plan.ts";
import { runDispatch } from "./run-loop.ts";
import type { TurnLedgerEntry } from "./turn-ledger.ts";
import { readTurnLedger, upsertTurnLedgerEntry } from "./turn-ledger.ts";
import type { TurnResumeStart } from "./turn-resume.ts";
import { planTurnResumeFromLedger } from "./turn-resume.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OSA_RUN_ID = "9b2f1c3e-0a4d-4f6e-8c11-5d7a2e9b3f40";
const RECORDED = "00000000-0000-4000-8000-0000000000aa";
const PROVIDERS = ["codex-cli", "claude-code"] as const;
const ALL_PROVIDERS: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const MONITOR = { stallMs: 5_000, pollMs: 50, ceilingMs: 15_000 };

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: ALL_PROVIDERS.map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

function sequentialIds(): (format: "uuid" | "opencode") => string {
  let n = 0;
  return (format) => {
    n += 1;
    const d = String(n).padStart(2, "0");
    return format === "uuid" ? `00000000-0000-4000-8000-0000000000${d}` : `ses_${"a".repeat(24)}${d}`;
  };
}

/** Argv from the real adapter (or a stub); a generic result reading, with Claude's "no conversation found" text marked as a refused session. */
class RecordingAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  private readonly real: ProviderAdapter | null;
  private readonly log: TurnRequest[];
  constructor(id: ProviderId, real: ProviderAdapter | null, log: TurnRequest[]) {
    this.id = id;
    this.real = real;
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
    return this.real !== null ? this.real.buildInvocation(req) : { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.exitCode !== 0) {
      const rejected = /No conversation found with session ID/.test(raw.stderr);
      return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed", rejected ? { sessionRejected: true } : {}) };
    }
    return { ok: true, record: null, failure: null };
  }
}

async function git(dir: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 60_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout.trim();
}

async function commitFile(dir: string, rel: string, content: string, message: string): Promise<string> {
  await writeFile(join(dir, rel), content, "utf8");
  await git(dir, ["add", "--", rel]);
  await git(dir, ["commit", "--quiet", "-m", message]);
  return git(dir, ["rev-parse", "HEAD"]);
}

function config(repo: string): RunConfig {
  return {
    run_id: RUN_ID,
    repo_dir: repo,
    executor_providers: [PROVIDERS[0], PROVIDERS[1]],
    reviewer_provider: null,
    turn_timeout_ms: 60_000,
    phase: 1,
    spec_path: "PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    is_final_phase: false,
    chat_log_gitignored: true,
    ledger_run_id: OSA_RUN_ID,
  };
}

function ok(): RawInvocationResult {
  return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
}

function handoff(o: { turnIndex: number; role: "executor" | "reviewer"; provider: ProviderId; read: readonly FileRef[]; written: readonly FileRef[]; repo?: HandoffRecord["repo"]; spec?: FileRef }): HandoffRecord {
  return {
    schema_version: 1,
    run_id: RUN_ID,
    phase: 1,
    turn_index: o.turnIndex,
    role: o.role,
    provider: o.provider,
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: o.repo ?? { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: o.spec ?? { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...o.read],
    artifacts_written: [...o.written],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

interface Interrupted {
  readonly repo: string;
  readonly base: string;
  readonly slot0Head: string;
  /** The commit the cut-off slot-1 turn made before it stalled. */
  readonly cutOffCommit: string;
  readonly baseRefs: readonly FileRef[];
  readonly aRef: FileRef;
  readonly turnResume: TurnResumeStart;
}

/** A phase whose slot 0 (codex-cli) finished and whose slot 1 (claude-code, session RECORDED) stalled after one commit and one loose file. */
async function interruptedPhase(root: string): Promise<Interrupted> {
  const repo = join(root, "repo");
  await mkdir(repo);
  await initRepo(repo);
  await writeFile(join(repo, ".gitignore"), ".osa/\n", "utf8");
  for (const f of ["PHASE_1_SPEC.md", "baby_prd.md", "context.md"]) await writeFile(join(repo, f), `${f}\n`, "utf8");
  await git(repo, ["add", "."]);
  await git(repo, ["commit", "-q", "-m", "add the loopr artifacts"]);
  const base = await git(repo, ["rev-parse", "HEAD"]);
  const baseRefs: FileRef[] = [];
  for (const f of ["baby_prd.md", "context.md", "PHASE_1_SPEC.md"]) baseRefs.push({ path: f, sha256: await sha256File(join(repo, f)) });
  const spec = baseRefs[2] as FileRef;

  const slot0Head = await commitFile(repo, "a.txt", "a\n", "turn 0");
  const aRef = { path: "a.txt", sha256: await sha256File(join(repo, "a.txt")) };
  const slot0Path = handoffPath(repo, RUN_ID, 1, 0, "executor", "codex-cli");
  await writeHandoffRecord(
    slot0Path,
    handoff({ turnIndex: 0, role: "executor", provider: "codex-cli", read: baseRefs, written: [aRef], spec, repo: { branch: "master", head_before: base, head_after: slot0Head, commits: [slot0Head] } }),
  );
  const common = { phase: 1, phase_run_id: RUN_ID, archetype: "executor" as const, failure_kind: null, ended_at: "2026-08-16T10:05:00.000Z" };
  await upsertTurnLedgerEntry(repo, OSA_RUN_ID, {
    ...common,
    turn_index: 0,
    slot_index: 0,
    provider: "codex-cli",
    session: { support: "none", id: null, mode: "none" },
    state: "completed",
    head_before: base,
    commits: [slot0Head],
    handoff_path: toRepoRelPosix(repo, slot0Path),
    started_at: "2026-08-16T10:00:00.000Z",
  });

  const cutOffCommit = await commitFile(repo, "half.txt", "half of turn 1\n", "turn 1 part");
  await writeFile(join(repo, "loose.txt"), "uncommitted work of turn 1\n", "utf8");
  const stalled: TurnLedgerEntry = {
    ...common,
    turn_index: 1,
    slot_index: 1,
    provider: "claude-code",
    session: { support: "caller-chosen", id: RECORDED, mode: "create" },
    state: "stopped",
    head_before: slot0Head,
    commits: [cutOffCommit],
    handoff_path: toRepoRelPosix(repo, handoffPath(repo, RUN_ID, 1, 1, "executor", "claude-code")),
    failure_kind: "stalled",
    started_at: "2026-08-16T10:06:00.000Z",
    ended_at: "2026-08-16T10:20:00.000Z",
  };
  await upsertTurnLedgerEntry(repo, OSA_RUN_ID, stalled);

  const planned = await planTurnResumeFromLedger({ repoDir: repo, osaRunId: OSA_RUN_ID, phase: 1, plan: planTurnSequence(config(repo)) });
  assert.ok(planned !== null && !("refused" in planned));
  return { repo, base, slot0Head, cutOffCommit, baseRefs, aRef, turnResume: planned };
}

async function withRoot<T>(fn: (root: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "osa-run-loop-resume-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

interface Call {
  readonly req: TurnRequest;
  readonly args: readonly string[];
  readonly stdin: string | null;
}

/**
 * A recording runProcess playing the resumed slot 1 and the reviewer. `slot1` decides, per slot-1 attempt (0-based), what it does: "good"
 * commits b.txt and writes a record that reads a.txt; "bad" does the same but does not read a.txt (fails continuity C5); "refuse" fails with
 * Claude's unknown-session text and changes nothing.
 */
function resumedProcess(it: Interrupted, log: TurnRequest[], calls: Call[], slot1: readonly ("good" | "bad" | "refuse")[]): typeof runProcess {
  let slot1Attempts = 0;
  return async (o) => {
    const req = log.at(-1) as TurnRequest;
    calls.push({ req, args: [...o.args], stdin: typeof o.stdin === "string" ? o.stdin : null });
    const repo = it.repo;
    if (req.archetype === "executor") {
      const mode = slot1[slot1Attempts] ?? "good";
      slot1Attempts += 1;
      if (mode === "refuse") return { exitCode: 1, signal: null, stdout: "", stderr: `No conversation found with session ID: ${RECORDED}`, durationMs: 1, timedOut: false };
      await commitFile(repo, "b.txt", `b ${String(slot1Attempts)}\n`, `turn ${String(req.turnIndex)}`);
      const bRef = { path: "b.txt", sha256: await sha256File(join(repo, "b.txt")) };
      const read = mode === "good" ? [...it.baseRefs, it.aRef] : [...it.baseRefs];
      await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "executor", req.provider), handoff({ turnIndex: req.turnIndex, role: "executor", provider: req.provider, read, written: [bRef] }));
      return ok();
    }
    await commitFile(repo, "PHASE_2_SPEC.md", "# phase 2\n", `turn ${String(req.turnIndex)}`);
    const next = { path: "PHASE_2_SPEC.md", sha256: await sha256File(join(repo, "PHASE_2_SPEC.md")) };
    const bRef = { path: "b.txt", sha256: await sha256File(join(repo, "b.txt")) };
    await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "reviewer", req.provider), handoff({ turnIndex: req.turnIndex, role: "reviewer", provider: req.provider, read: [...it.baseRefs, bRef], written: [next] }));
    return ok();
  };
}

function adjacent(args: readonly string[], flag: string, value: string): boolean {
  return args.some((a, i) => a === flag && args[i + 1] === value);
}

async function reflogCount(repo: string): Promise<number> {
  return (await git(repo, ["reflog", "--format=%H"])).split("\n").filter((l) => l !== "").length;
}

async function reflogSince(repo: string, count: number): Promise<string[]> {
  const all = (await git(repo, ["reflog", "--format=%gs"])).split("\n").filter((l) => l !== "");
  return all.slice(0, all.length - count);
}

function deps(it: Interrupted, log: TurnRequest[], runProcessFn: typeof runProcess) {
  return {
    adapters: { "codex-cli": new RecordingAdapter("codex-cli", null, log), "claude-code": new RecordingAdapter("claude-code", new ClaudeCodeAdapter(), log) },
    runProcessFn,
    preflightFn: healthyPreflight,
    sessionIdFn: sequentialIds(),
    monitorOverride: MONITOR,
    turnResume: it.turnResume,
  };
}

test("AC12/AC13/AC17: resume dispatches slot 1 first with --resume <recorded id> and the cut-off note; slot 0 is not run; nothing is reset", { timeout: 20_000 }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    assert.equal(it.turnResume.nextTurnIndex, 2);
    const log: TurnRequest[] = [];
    const calls: Call[] = [];
    const reflogBefore = await reflogCount(it.repo);
    const result = await runDispatch(config(it.repo), deps(it, log, resumedProcess(it, log, calls, ["good"])));
    assert.equal(result.ok, true, result.problems.join("; "));

    assert.equal(calls.length, 2, "slot 1 and the reviewer only");
    const first = calls[0] as Call;
    assert.equal(first.req.archetype, "executor");
    assert.equal(first.req.provider, "claude-code");
    assert.equal(first.req.turnIndex, it.turnResume.nextTurnIndex);
    assert.ok(adjacent(first.args, "--resume", RECORDED), `argv has --resume ${RECORDED}: ${first.args.join(" ")}`);
    assert.ok(!first.args.includes("--session-id"));
    assert.match(first.stdin ?? "", /RESUME NOTICE: this turn was cut off before it finished \(it stalled\)\. Your earlier conversation has been reopened\./);
    assert.ok(!log.some((r) => r.provider === "codex-cli" && r.archetype === "executor"), "slot 0 is never dispatched");

    const reviewer = calls[1] as Call;
    assert.equal(reviewer.req.archetype, "reviewer");
    assert.match(reviewer.req.prompt, /a\.txt/, "the reviewer's diff starts before slot 0 (firstSlotHeadBefore)");
    assert.ok(!reviewer.req.prompt.includes("RESUME NOTICE"));

    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.archetype, t.provider, t.status, t.continuityVerdict]), [
      [0, "executor", "codex-cli", "completed", null],
      [2, "executor", "claude-code", "completed", "CONTINUED"],
      [3, "reviewer", "codex-cli", "completed", "CONTINUED"],
    ]);

    const entries = (await readTurnLedger(it.repo, OSA_RUN_ID))?.entries ?? [];
    const reopened = entries.find((e) => e.turn_index === 2);
    assert.deepStrictEqual(reopened?.session, { support: "caller-chosen", id: RECORDED, mode: "reopen" });
    assert.equal(reopened?.state, "completed");
    assert.equal(entries.find((e) => e.turn_index === 1)?.state, "stopped", "the cut-off attempt's entry is kept as it was");

    // AC17: the cut-off turn's commit and its loose file survive, and the resume made no reset or checkout.
    await git(it.repo, ["merge-base", "--is-ancestor", it.cutOffCommit, "HEAD"]);
    assert.equal(await readFile(join(it.repo, "loose.txt"), "utf8"), "uncommitted work of turn 1\n");
    const moves = await reflogSince(it.repo, reflogBefore);
    assert.ok(moves.length > 0);
    assert.ok(moves.every((m) => !/^(reset|checkout)\b/.test(m)), `no reset or checkout during the resume: ${moves.join(" | ")}`);
    assert.ok(calls.every((c) => !["reset", "clean", "checkout"].includes(c.args[0] ?? "")), "no reset/clean/checkout argv reached runProcess");
  });
});

test("AC14: a refused reopen re-runs only that turn in a new session with the 'could not be reopened' note; the reviewer runs normally", { timeout: 20_000 }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    const log: TurnRequest[] = [];
    const calls: Call[] = [];
    const result = await runDispatch(config(it.repo), deps(it, log, resumedProcess(it, log, calls, ["refuse", "good"])));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(calls.length, 3);
    assert.ok(adjacent(calls[0]?.args ?? [], "--resume", RECORDED));
    const fresh = "00000000-0000-4000-8000-000000000001";
    assert.ok(adjacent(calls[1]?.args ?? [], "--session-id", fresh), `the re-run creates a new session: ${(calls[1]?.args ?? []).join(" ")}`);
    assert.ok(!(calls[1]?.args ?? []).includes("--resume"));
    assert.match(calls[1]?.stdin ?? "", /could not be reopened \(the provider could not find the earlier conversation\), so this is a new session/);
    assert.equal(calls[2]?.req.archetype, "reviewer");
    assert.ok(!(calls[2]?.req.prompt ?? "").includes("RESUME NOTICE"));

    const entries = (await readTurnLedger(it.repo, OSA_RUN_ID))?.entries ?? [];
    const refused = entries.find((e) => e.turn_index === 2);
    assert.equal(refused?.state, "failed");
    assert.equal(refused?.failure_kind, "session_rejected");
    assert.deepStrictEqual(refused?.session, { support: "caller-chosen", id: RECORDED, mode: "reopen" });
    assert.deepStrictEqual(entries.find((e) => e.turn_index === 3)?.session, { support: "caller-chosen", id: fresh, mode: "create" });
    assert.equal(entries.find((e) => e.turn_index === 3)?.state, "completed");
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.status]), [[0, "completed"], [2, "failed"], [3, "completed"], [4, "completed"]]);
  });
});

test("AC17: a continuity failure of the resumed attempt resets only to where the resume began; the cut-off turn's commit stays", { timeout: 20_000 }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    const log: TurnRequest[] = [];
    const calls: Call[] = [];
    const resumeBaseline = await git(it.repo, ["rev-parse", "HEAD"]);
    const reflogBefore = await reflogCount(it.repo);
    const result = await runDispatch(config(it.repo), deps(it, log, resumedProcess(it, log, calls, ["bad", "good"])));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(calls.length, 3);
    assert.match(calls[1]?.stdin ?? "", /reset to where the resumed turn started/);
    assert.match(calls[1]?.stdin ?? "", /work from before the interruption is kept/);
    await git(it.repo, ["merge-base", "--is-ancestor", it.cutOffCommit, "HEAD"]);
    const resets = (await reflogSince(it.repo, reflogBefore)).filter((m) => /^reset\b/.test(m));
    assert.equal(resets.length, 1, resets.join(" | "));
    assert.match(resets[0] ?? "", new RegExp(`moving to ${resumeBaseline}`));
    assert.equal(await readFile(join(it.repo, "half.txt"), "utf8"), "half of turn 1\n");
  });
});

test("a plan with every slot finished dispatches nothing and lists the three completed turns", { timeout: 20_000 }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    const rec = (it.turnResume.completed[0] as { record: HandoffRecord }).record;
    const allDone: TurnResumeStart = {
      ...it.turnResume,
      completed: [0, 1, 2].map((slotIndex) => ({ slotIndex, turnIndex: slotIndex, record: rec })),
      unfinished: null,
    };
    let spawns = 0;
    const result = await runDispatch(config(it.repo), {
      ...deps(it, [], () => {
        spawns += 1;
        return Promise.resolve(ok());
      }),
      turnResume: allDone,
    });
    assert.equal(result.ok, true);
    assert.equal(spawns, 0);
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.archetype, t.status, t.continuityVerdict]), [
      [0, "executor", "completed", null],
      [1, "executor", "completed", "CONTINUED"],
      [2, "reviewer", "completed", "CONTINUED"],
    ]);
  });
});

test("a plan for another phase or run id is an internal error, not a silent fresh run", { timeout: 20_000 }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    await assert.rejects(
      runDispatch(config(it.repo), { ...deps(it, [], () => Promise.resolve(ok())), turnResume: { ...it.turnResume, phaseRunId: OSA_RUN_ID } }),
      (err: unknown) => err instanceof InternalError,
    );
  });
});
