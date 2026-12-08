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
import { repoTemplate } from "../util/repo-template.test.ts";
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
import { checkResumeSafety } from "../osa/resume-safety.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OSA_RUN_ID = "9b2f1c3e-0a4d-4f6e-8c11-5d7a2e9b3f40";
const RECORDED = "00000000-0000-4000-8000-0000000000aa";
const PROVIDERS = ["codex-cli", "claude-code"] as const;
const ALL_PROVIDERS: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const MONITOR = { stallMs: 5_000, pollMs: 50, ceilingMs: 15_000 };

// A test that runs a whole dispatch (some of them twice) does about a hundred git calls, each a process start: 7 to 16 s where a start takes twice as long as
// on an idle machine. The limit is four times that, for the parallel suite on a loaded machine.
const DISPATCH_TEST_MS = 60_000;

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

/**
 * A phase whose slot 0 (codex-cli) finished and whose slot 1 (claude-code, session RECORDED) stalled after one commit and one loose file. It is
 * built with git once, in the template directory, and every test works on its own copy: the history, files, ledger and records are plain files,
 * and the plan holds only commit ids and records (no paths), so the same facts hold for each copy.
 */
let preparedFacts: Omit<Interrupted, "repo"> | undefined;
const interruptedTemplate = repoTemplate(async (dir) => {
  const { repo: _built, ...facts } = await buildInterruptedPhase(dir);
  preparedFacts = facts;
});

async function interruptedPhase(root: string): Promise<Interrupted> {
  const repo = join(root, "repo");
  await mkdir(repo);
  await interruptedTemplate.copyInto(repo);
  return { ...(preparedFacts as Omit<Interrupted, "repo">), repo };
}

async function buildInterruptedPhase(repo: string): Promise<Interrupted> {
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
    head_after: cutOffCommit,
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

/**
 * More commits by the cut-off turn after the phase was planned: its ledger entry is told where it really stopped, and the phase is planned again,
 * so the commits are the turn's (a plan made at another HEAD is not run).
 */
async function stoppedLater(it: Interrupted): Promise<Interrupted> {
  const ledger = await readTurnLedger(it.repo, OSA_RUN_ID);
  const stalled = ledger?.entries.find((e) => e.turn_index === 1) as TurnLedgerEntry;
  const head = await git(it.repo, ["rev-parse", "HEAD"]);
  await upsertTurnLedgerEntry(it.repo, OSA_RUN_ID, { ...stalled, head_after: head, commits: [...stalled.commits, head] });
  const planned = await planTurnResumeFromLedger({ repoDir: it.repo, osaRunId: OSA_RUN_ID, phase: 1, plan: planTurnSequence(config(it.repo)) });
  assert.ok(planned !== null && !("refused" in planned));
  return { ...it, turnResume: planned };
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
function resumedProcess(it: Interrupted, log: TurnRequest[], calls: Call[], slot1: readonly ("good" | "bad" | "refuse" | "fail")[]): typeof runProcess {
  let slot1Attempts = 0;
  return async (o) => {
    const req = log.at(-1) as TurnRequest;
    calls.push({ req, args: [...o.args], stdin: typeof o.stdin === "string" ? o.stdin : null });
    const repo = it.repo;
    if (req.archetype === "executor") {
      const mode = slot1[slot1Attempts] ?? "good";
      slot1Attempts += 1;
      if (mode === "fail") return { exitCode: 1, signal: null, stdout: "", stderr: "claude: the model returned an unexpected error", durationMs: 1, timedOut: false };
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

test("AC12/AC13/AC17: resume dispatches slot 1 first with --resume <recorded id> and the cut-off note; slot 0 is not run; nothing is reset", { timeout: DISPATCH_TEST_MS }, async () => {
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

test("AC14: a refused reopen re-runs only that turn in a new session with the 'could not be reopened' note; the reviewer runs normally", { timeout: DISPATCH_TEST_MS }, async () => {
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
    assert.match(calls[1]?.stdin ?? "", new RegExp(`could not be reopened \\(the provider could not find the earlier conversation ${RECORDED}\\), so this is a new session`));
    const named = result.warnings.filter((w) => w.includes(RECORDED));
    assert.equal(named.length, 1, `one warning names the old id: ${result.warnings.join(" | ")}`);
    assert.match(named[0] ?? "", /turn 2 of phase 1/i);
    assert.ok((named[0] ?? "").includes(fresh), "and the new session");
    assert.match(named[0] ?? "", /build-turns\.json/);
    assert.match(named[0] ?? "", /session_id/);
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

test("a reopen that fails for any other reason is not marked as a refused session: no new session is started, and the same id is offered again", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    const log: TurnRequest[] = [];
    const calls: Call[] = [];
    const result = await runDispatch(config(it.repo), deps(it, log, resumedProcess(it, log, calls, ["fail"])));
    assert.equal(result.ok, false);
    assert.equal(calls.length, 1, "no fallback to a new session");
    assert.ok(adjacent(calls[0]?.args ?? [], "--resume", RECORDED));
    assert.ok(result.warnings.every((w) => !w.includes("could not find")), result.warnings.join(" | "));
    const entries = (await readTurnLedger(it.repo, OSA_RUN_ID))?.entries ?? [];
    const failed = entries.find((e) => e.turn_index === 2);
    assert.equal(failed?.state, "failed");
    assert.notEqual(failed?.failure_kind, "session_rejected");
    assert.deepStrictEqual(failed?.session, { support: "caller-chosen", id: RECORDED, mode: "reopen" });
    const again = await planTurnResumeFromLedger({ repoDir: it.repo, osaRunId: OSA_RUN_ID, phase: 1, plan: planTurnSequence(config(it.repo)) });
    assert.ok(again !== null && !("refused" in again));
    assert.deepStrictEqual(again.unfinished?.reopen, { id: RECORDED, mode: "reopen" });
  });
});

test("AC17: a continuity failure of the resumed attempt resets only to where the resume began; the cut-off turn's commit stays", { timeout: DISPATCH_TEST_MS }, async () => {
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
    // The failed attempt's leftover capture committed loose.txt; the reset took it out, and the snapshot put it back for the retry.
    assert.equal(await readOrNull(join(it.repo, "loose.txt")), "uncommitted work of turn 1\n");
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

/** What a scripted slot-1 attempt does: the records it reads (it then commits b.txt), or "fail" for a provider failure. */
type Slot1Step = (repo: string, req: TurnRequest) => Promise<{ read: readonly FileRef[] } | "fail">;

/** A runProcess that plays each slot-1 attempt from `steps`, in order (the last step repeats), and the reviewer as {@link resumedProcess} does. */
function scriptedProcess(it: Interrupted, log: TurnRequest[], calls: Call[], steps: readonly Slot1Step[]): typeof runProcess {
  let n = 0;
  return async (o) => {
    const req = log.at(-1) as TurnRequest;
    calls.push({ req, args: [...o.args], stdin: typeof o.stdin === "string" ? o.stdin : null });
    const repo = it.repo;
    if (req.archetype === "executor") {
      const step = (steps[n] ?? steps.at(-1)) as Slot1Step;
      n += 1;
      const done = await step(repo, req);
      if (done === "fail") return { exitCode: 1, signal: null, stdout: "", stderr: "the provider failed", durationMs: 1, timedOut: false };
      await commitFile(repo, "b.txt", `b ${String(n)}\n`, `turn ${String(req.turnIndex)}`);
      const bRef = { path: "b.txt", sha256: await sha256File(join(repo, "b.txt")) };
      await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "executor", req.provider), handoff({ turnIndex: req.turnIndex, role: "executor", provider: req.provider, read: done.read, written: [bRef] }));
      return ok();
    }
    await commitFile(repo, "PHASE_2_SPEC.md", "# phase 2\n", `turn ${String(req.turnIndex)}`);
    const next = { path: "PHASE_2_SPEC.md", sha256: await sha256File(join(repo, "PHASE_2_SPEC.md")) };
    const bRef = { path: "b.txt", sha256: await sha256File(join(repo, "b.txt")) };
    await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "reviewer", req.provider), handoff({ turnIndex: req.turnIndex, role: "reviewer", provider: req.provider, read: [...it.baseRefs, bRef], written: [next] }));
    return ok();
  };
}

/** A file's text with CRLF read as LF (a hard reset rewrites files in the checkout's line endings, e.g. under core.autocrlf), or null. */
async function readOrNull(path: string): Promise<string | null> {
  try {
    return (await readFile(path, "utf8")).replace(/\r\n/g, "\n");
  } catch {
    return null;
  }
}

const HALF_DIRTY = "half of turn 1, and more that was not committed\n";
const LOOSE = "uncommitted work of turn 1\n";
const A_DIRTY = "a, edited by the cut-off turn\n";

test("AC17: after a continuity failure of the resumed attempt, the retry sees every uncommitted change the cut-off turn left, as it was", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const planned0 = await interruptedPhase(root);
    // Besides its commit and loose.txt, the cut-off turn committed gone.txt and then deleted it, and left uncommitted edits to half.txt and
    // to a.txt (which the previous turn's record lists in artifacts_written). A file git ignores and OSA's own .osa/ files sit next to them
    // and must be neither committed nor destroyed.
    await commitFile(planned0.repo, "gone.txt", "deleted by the cut-off turn\n", "turn 1 part 2");
    const it = await stoppedLater(planned0);
    await rm(join(it.repo, "gone.txt"));
    await writeFile(join(it.repo, "half.txt"), HALF_DIRTY, "utf8");
    await writeFile(join(it.repo, "a.txt"), A_DIRTY, "utf8");
    await writeFile(join(it.repo, ".git", "info", "exclude"), "*.log\n", "utf8");
    await writeFile(join(it.repo, "build.log"), "ignored output\n", "utf8");
    await mkdir(join(it.repo, ".osa", "scratch"), { recursive: true });
    await writeFile(join(it.repo, ".osa", "scratch", "keep.txt"), "osa bookkeeping\n", "utf8");
    const resumeBaseline = await git(it.repo, ["rev-parse", "HEAD"]);

    const seen: Record<string, string | null>[] = [];
    const bad: Slot1Step = async (repo) => {
      // The failed attempt overwrites the cut-off turn's files, brings gone.txt back, adds one of its own and commits it all; it does not
      // read a.txt, so C5 fails.
      await writeFile(join(repo, "half.txt"), "overwritten by the failed attempt\n", "utf8");
      await writeFile(join(repo, "loose.txt"), "overwritten by the failed attempt\n", "utf8");
      await writeFile(join(repo, "a.txt"), "overwritten by the failed attempt\n", "utf8");
      await writeFile(join(repo, "gone.txt"), "brought back by the failed attempt\n", "utf8");
      await writeFile(join(repo, "bad.txt"), "the failed attempt's own file\n", "utf8");
      await git(repo, ["add", "-A"]);
      await git(repo, ["commit", "-q", "-m", "failed attempt"]);
      return { read: [...it.baseRefs] };
    };
    const good: Slot1Step = async (repo) => {
      const files: Record<string, string | null> = {};
      for (const f of ["half.txt", "loose.txt", "a.txt", "gone.txt", "bad.txt"]) files[f] = await readOrNull(join(repo, f));
      seen.push(files);
      return { read: [...it.baseRefs, it.aRef] };
    };
    const log: TurnRequest[] = [];
    const calls: Call[] = [];
    const result = await runDispatch(config(it.repo), deps(it, log, scriptedProcess(it, log, calls, [bad, good])));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.continuityVerdict, t.retried]), [
      [0, null, false],
      [2, "IGNORED", false],
      [3, "CONTINUED", true],
      [4, "CONTINUED", false],
    ]);
    assert.deepStrictEqual(
      seen,
      [{ "half.txt": HALF_DIRTY, "loose.txt": LOOSE, "a.txt": A_DIRTY, "gone.txt": null, "bad.txt": null }],
      "the retry starts from the cut-off turn's files as they were when the resume began, without the failed attempt's",
    );
    assert.match(calls[1]?.stdin ?? "", /work from before the interruption is kept/);

    // The retry's record is reconciled from where the turn first started (the previous turn's head_after), so the cut-off turn's commit is part of
    // it; the reset above still stopped at where the resume began, which is why that commit is still there.
    const retryRecord = JSON.parse(await readFile(handoffPath(it.repo, RUN_ID, 1, 3, "executor", "claude-code"), "utf8")) as HandoffRecord;
    assert.equal(retryRecord.repo.head_before, it.slot0Head);
    assert.notEqual(it.slot0Head, resumeBaseline);
    assert.ok(retryRecord.repo.commits.includes(it.cutOffCommit));

    // The reviewer's diff covers the restored work; ignored files and .osa/ were never committed and are still there.
    const reviewer = calls.at(-1) as Call;
    assert.equal(reviewer.req.archetype, "reviewer");
    assert.match(reviewer.req.prompt, /loose\.txt/);
    assert.match(reviewer.req.prompt, /and more that was not committed/);
    assert.equal(await readFile(join(it.repo, "build.log"), "utf8"), "ignored output\n");
    assert.equal(await readFile(join(it.repo, ".osa", "scratch", "keep.txt"), "utf8"), "osa bookkeeping\n");
    assert.equal(await git(it.repo, ["log", "--all", "--format=%H", "--", "build.log", ".osa"]), "", "ignored files and .osa/ are in no commit");
  });
});

test("AC17: the retry gets the cut-off turn's uncommitted files back byte for byte under core.autocrlf=true and .gitattributes eol rules", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const planned0 = await interruptedPhase(root);
    await git(planned0.repo, ["config", "core.autocrlf", "true"]);
    await commitFile(planned0.repo, ".gitattributes", "*.crlf text eol=crlf\n*.lf text eol=lf\n*.dat binary\n", "turn 1 part 2");
    await commitFile(planned0.repo, "tracked.crlf", "tracked\n", "turn 1 part 3");
    const it = await stoppedLater(planned0);
    const before: Record<string, Buffer> = {
      "loose.txt": Buffer.from("uncommitted work of turn 1\nwith LF endings\n"),
      "half.txt": Buffer.from("half of turn 1\nedited, LF, not committed\n"),
      "staged.txt": Buffer.from("staged, LF\n"),
      "windows.txt": Buffer.from("CRLF line\r\nanother\r\n"),
      "tracked.crlf": Buffer.from("tracked, edited with LF although the rule says crlf\n"),
      "new.lf": Buffer.from("CRLF although the rule says lf\r\n"),
      "blob.dat": Buffer.from([0, 255, 13, 10, 10, 13, 1]),
    };
    for (const [f, bytes] of Object.entries(before)) await writeFile(join(it.repo, f), bytes);
    await git(it.repo, ["add", "--", "staged.txt"]);

    const seen: Record<string, Buffer | null>[] = [];
    const bad: Slot1Step = async (repo) => {
      for (const f of Object.keys(before)) await writeFile(join(repo, f), "overwritten by the failed attempt\n", "utf8");
      await git(repo, ["add", "-A"]);
      await git(repo, ["commit", "-q", "-m", "failed attempt"]);
      return { read: [...it.baseRefs] };
    };
    const good: Slot1Step = async (repo) => {
      const files: Record<string, Buffer | null> = {};
      for (const f of Object.keys(before)) files[f] = await readFile(join(repo, f)).catch(() => null);
      seen.push(files);
      return { read: [...it.baseRefs, it.aRef] };
    };
    const log: TurnRequest[] = [];
    const result = await runDispatch(config(it.repo), deps(it, log, scriptedProcess(it, log, [], [bad, good])));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.continuityVerdict]), [[0, null], [2, "IGNORED"], [3, "CONTINUED"], [4, "CONTINUED"]]);
    assert.deepStrictEqual(seen, [before]);
  });
});

test("AC17: a resumed attempt passes continuity when the cut-off turn left an uncommitted edit to a file the previous turn wrote", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    await writeFile(join(it.repo, "a.txt"), "a, edited by the cut-off turn\n", "utf8");
    const good: Slot1Step = () => Promise.resolve({ read: [...it.baseRefs, it.aRef] });
    const log: TurnRequest[] = [];
    const result = await runDispatch(config(it.repo), deps(it, log, scriptedProcess(it, log, [], [good])));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.continuityVerdict, t.retried]), [
      [0, null, false],
      [2, "CONTINUED", false],
      [3, "CONTINUED", false],
    ]);
    assert.equal(await readFile(join(it.repo, "a.txt"), "utf8"), "a, edited by the cut-off turn\n");
  });
});

test("AC17: a second interruption after a restored continuity retry plans the same slot again and keeps both rounds of uncommitted work", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    const bad: Slot1Step = async (repo) => {
      await writeFile(join(repo, "loose.txt"), "overwritten by the failed attempt\n", "utf8");
      await git(repo, ["add", "-A"]);
      await git(repo, ["commit", "-q", "-m", "failed attempt"]);
      return { read: [...it.baseRefs] };
    };
    const cutOffAgain: Slot1Step = async (repo) => {
      await writeFile(join(repo, "second.txt"), "left by the retry\n", "utf8");
      return "fail";
    };
    const log: TurnRequest[] = [];
    const halted = await runDispatch(config(it.repo), deps(it, log, scriptedProcess(it, log, [], [bad, cutOffAgain])));
    assert.equal(halted.ok, false);
    assert.deepStrictEqual(halted.turns.map((t) => [t.turnIndex, t.status, t.continuityVerdict]), [
      [0, "completed", null],
      [2, "completed", "IGNORED"],
      [3, "failed", null],
    ]);
    assert.equal(await readOrNull(join(it.repo, "loose.txt")), LOOSE);
    assert.equal(await readFile(join(it.repo, "second.txt"), "utf8"), "left by the retry\n");

    const again = await planTurnResumeFromLedger({ repoDir: it.repo, osaRunId: OSA_RUN_ID, phase: 1, plan: planTurnSequence(config(it.repo)) });
    assert.ok(again !== null && !("refused" in again));
    assert.equal(again.unfinished?.slotIndex, 1);
    assert.equal(again.unfinished?.lastAttempt?.turn_index, 3);
    assert.equal(again.nextTurnIndex, 4);
    assert.equal(again.firstSlotHeadBefore, it.base);
    const required = [it.base, again.firstSlotHeadBefore, ...again.completed.map((c) => c.record.repo.head_after), again.unfinished?.lastAttempt?.head_before as string];
    assert.deepStrictEqual(await checkResumeSafety({ repoDir: it.repo, requiredAncestors: required }), { ok: true });

    const seen: (string | null)[] = [];
    const good: Slot1Step = async (repo) => {
      seen.push(await readOrNull(join(repo, "loose.txt")), await readOrNull(join(repo, "second.txt")));
      return { read: [...it.baseRefs, it.aRef] };
    };
    const log2: TurnRequest[] = [];
    const result = await runDispatch(config(it.repo), deps({ ...it, turnResume: again }, log2, scriptedProcess(it, log2, [], [good])));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(seen, [LOOSE, "left by the retry\n"]);
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.continuityVerdict]), [
      [0, null],
      [4, "CONTINUED"],
      [5, "CONTINUED"],
    ]);
  });
});

test("a resumed unfinished slot-1 turn is still told it is the second builder (the template spec has no Part A / Part B split, so its assigned work is the whole phase), with no whole-phase completion rule", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const it = await interruptedPhase(root);
    const log: TurnRequest[] = [];
    const calls: Call[] = [];
    const result = await runDispatch(config(it.repo), deps(it, log, resumedProcess(it, log, calls, ["good"])));
    assert.equal(result.ok, true, result.problems.join("; "));

    const resumed = (calls[0] as Call).req.prompt;
    assert.match(resumed, /RESUME NOTICE/);
    assert.ok(resumed.includes("you are the SECOND of the two builder turns"));
    assert.ok(resumed.includes("has no Part A / Part B split, so your assigned work is the whole phase"));
    assert.ok(!/Never report status: "completed" when the phase is not\s+actually done/.test(resumed));
    assert.ok(!resumed.includes("you are the FIRST"));
    assert.match((calls[1] as Call).req.prompt, /Never report status: "completed" when the phase is not\s+actually done/, "the reviewer keeps the whole-phase rule");
  });
});
