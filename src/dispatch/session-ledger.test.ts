// Build-turn session ids and the turn ledger, end to end through runDispatch: the ledger entry (with the session id) is on disk before the
// provider is spawned, the session flag reaches the argv, providers without a caller-chosen id run without one, and a turn's final state
// is recorded when it ends (or stays `started` when OSA never saw it end).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AntigravityCliAdapter } from "../adapters/antigravity-cli.ts";
import { ClaudeCodeAdapter } from "../adapters/claude-code.ts";
import { CodexCliAdapter } from "../adapters/codex-cli.ts";
import { CopilotCliAdapter } from "../adapters/copilot-cli.ts";
import { OpenCodeCliAdapter } from "../adapters/opencode-cli.ts";
import { ExitCode, InternalError, LedgerError, TurnTimeoutError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { repoTemplate } from "../util/repo-template.test.ts";
import { sha256File } from "../util/hash.ts";
import { buildTurnsPath, chatLogPath, handoffPath } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { fakeEnv, initRepo, loadScale, STRETCHED_TEST_MS, withoutProcessTreeProbe, writeScript } from "./fake-provider-kit.test.ts";
import { runDispatch } from "./run-loop.ts";
import { readTurnLedger, upsertTurnLedgerEntry } from "./turn-ledger.ts";
import type { TurnLedgerEntry } from "./turn-ledger.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const RUN_ID_2 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const OSA_RUN_ID = "9b2f1c3e-0a4d-4f6e-8c11-5d7a2e9b3f40";
const ALL_PROVIDERS: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const SESSION_FLAGS = ["--session", "--session-id", "--resume", "--conversation", "--continue"];
const OPENCODE_FINISHED = '{"type":"step_finish","part":{"reason":"stop"}}\n';

// A test that runs a whole phase (or two) does tens of git calls, each a process start, and takes 8 to 11 s where a start takes twice as long as on an
// idle machine; the limit leaves room for the parallel suite on a loaded one.
const PHASE_TEST_MS = 45_000;

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: ALL_PROVIDERS.map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

/** Distinct, valid ids for each format, in call order. */
function sequentialIds(): (format: "uuid" | "opencode") => string {
  let n = 0;
  return (format) => {
    n += 1;
    const d = String(n).padStart(2, "0");
    return format === "uuid" ? `00000000-0000-4000-8000-0000000000${d}` : `ses_${"a".repeat(24)}${d}`;
  };
}

/** Takes its argv from a real adapter and interprets results generically (or with the real adapter's own `interpretResult`). */
class DelegatingAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  readonly requests: TurnRequest[] = [];
  private readonly real: ProviderAdapter | null;
  private readonly useRealInterpret: boolean;
  constructor(id: ProviderId, real: ProviderAdapter | null, useRealInterpret = false) {
    this.id = id;
    this.real = real;
    this.useRealInterpret = useRealInterpret;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.requests.push(req);
    return this.real !== null ? this.real.buildInvocation(req) : { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (this.useRealInterpret && this.real !== null) return this.real.interpretResult(raw);
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("fake-cli timed out") };
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

async function git(dir: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 60_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

async function commitFile(dir: string, rel: string, content: string, message: string): Promise<void> {
  await writeFile(join(dir, rel), content, "utf8");
  await git(dir, ["add", rel]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}

// The repository every test starts from: built with git once, copied for each test.
const artifactRepo = repoTemplate(async (repo) => {
  await initRepo(repo);
  for (const f of ["PHASE_1_SPEC.md", "baby_prd.md", "context.md"]) await writeFile(join(repo, f), `${f}\n`, "utf8");
  await git(repo, ["add", "."]);
  await git(repo, ["commit", "-q", "-m", "add the loopr artifacts"]);
});

async function withRepo<T>(fn: (repo: string, root: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "osa-session-ledger-"));
  const repo = join(root, "repo");
  try {
    await mkdir(repo);
    await artifactRepo.copyInto(repo);
    return await fn(repo, root);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function config(repo: string, providers: readonly [ProviderId, ProviderId], overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    run_id: RUN_ID,
    repo_dir: repo,
    executor_providers: [providers[0], providers[1]],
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

function ok(): RawInvocationResult {
  return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
}

function failed(stderr: string, stdout = ""): RawInvocationResult {
  return { exitCode: 1, signal: null, stdout, stderr, durationMs: 1, timedOut: false };
}

function draft(runId: string, phase: number, role: "executor" | "reviewer", read: readonly FileRef[], written: readonly FileRef[]): HandoffRecord {
  return {
    schema_version: 1,
    run_id: runId,
    phase,
    turn_index: 0,
    role,
    provider: "claude-code",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...read],
    artifacts_written: [...written],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

interface PhaseOpts {
  readonly runId: string;
  readonly phase: number;
  readonly specPath: string;
  readonly nextSpecPath: string;
  readonly providers: readonly [ProviderId, ProviderId];
  /** Added to the spawn count to get the turn index (a refused first attempt shifts every later turn by one). */
  readonly firstTurnIndex?: number;
}

/** A fake `runProcess` that plays the three slots of one phase: two executors, then the reviewer, each committing real work. */
function phaseProcess(repo: string, o: PhaseOpts): typeof runProcess {
  let step = 0;
  return async () => {
    const s = step;
    step += 1;
    const turnIndex = s + (o.firstTurnIndex ?? 0);
    const base: FileRef[] = [
      { path: "baby_prd.md", sha256: await sha256File(join(repo, "baby_prd.md")) },
      { path: "context.md", sha256: await sha256File(join(repo, "context.md")) },
      { path: o.specPath, sha256: await sha256File(join(repo, o.specPath)) },
    ];
    const a = `p${String(o.phase)}-a.txt`;
    const b = `p${String(o.phase)}-b.txt`;
    const aRef = { path: a, sha256: "a".repeat(64) };
    const bRef = { path: b, sha256: "a".repeat(64) };
    if (s === 0) {
      await commitFile(repo, a, "a\n", `turn ${String(turnIndex)}`);
      await writeHandoffRecord(handoffPath(repo, o.runId, o.phase, turnIndex, "executor", o.providers[0]), draft(o.runId, o.phase, "executor", base, [aRef]));
    } else if (s === 1) {
      await commitFile(repo, b, "b\n", `turn ${String(turnIndex)}`);
      await writeHandoffRecord(handoffPath(repo, o.runId, o.phase, turnIndex, "executor", o.providers[1]), draft(o.runId, o.phase, "executor", [...base, aRef], [bRef]));
    } else {
      await commitFile(repo, o.nextSpecPath, `${o.nextSpecPath}\n`, `turn ${String(turnIndex)}`);
      const next = { path: o.nextSpecPath, sha256: await sha256File(join(repo, o.nextSpecPath)) };
      await writeHandoffRecord(handoffPath(repo, o.runId, o.phase, turnIndex, "reviewer", o.providers[0]), draft(o.runId, o.phase, "reviewer", [...base, bRef], [next]));
    }
    return ok();
  };
}

function phaseOpts(providers: readonly [ProviderId, ProviderId], extra: Partial<PhaseOpts> = {}): PhaseOpts {
  return { runId: RUN_ID, phase: 1, specPath: "PHASE_1_SPEC.md", nextSpecPath: "PHASE_2_SPEC.md", providers, ...extra };
}

async function entriesOf(repo: string, id: string): Promise<readonly TurnLedgerEntry[]> {
  const ledger = await readTurnLedger(repo, id);
  assert.notEqual(ledger, null, `no ledger for ${id}`);
  return (ledger as { entries: TurnLedgerEntry[] }).entries;
}

function adjacent(args: readonly string[], flag: string, value: string): boolean {
  return args.some((a, i) => a === flag && args[i + 1] === value);
}

test("AC9: a claude-code turn's session uuid is in the ledger, state started, before runProcess is called, and the argv has --session-id <uuid>", { timeout: 20_000 }, async () => {
  await withRepo(async (repo) => {
    const claude = new DelegatingAdapter("claude-code", new ClaudeCodeAdapter());
    const codex = new DelegatingAdapter("codex-cli", null);
    const ids = sequentialIds();
    const seen: { args: readonly string[]; entries: readonly TurnLedgerEntry[] }[] = [];
    const runProcessFn: typeof runProcess = async (o) => {
      seen.push({ args: o.args, entries: await entriesOf(repo, RUN_ID) });
      return failed("stop here");
    };
    const result = await runDispatch(config(repo, ["claude-code", "codex-cli"]), {
      adapters: { "claude-code": claude, "codex-cli": codex },
      runProcessFn,
      preflightFn: healthyPreflight,
      sessionIdFn: ids,
    });
    assert.equal(result.ok, false);
    assert.equal(seen.length, 1);
    const uuid = "00000000-0000-4000-8000-000000000001";
    const entry = seen[0]?.entries.find((e) => e.turn_index === 0);
    assert.ok(entry !== undefined, "the entry exists when the process is called");
    assert.equal(entry.state, "started");
    assert.deepStrictEqual(entry.session, { support: "caller-chosen", id: uuid, mode: "create" });
    assert.equal(entry.provider, "claude-code");
    assert.equal(entry.slot_index, 0);
    assert.match(entry.head_before, /^[0-9a-f]{40}$/);
    assert.ok(adjacent(seen[0]?.args ?? [], "--session-id", uuid), `argv has --session-id ${uuid}: ${(seen[0]?.args ?? []).join(" ")}`);
    assert.deepStrictEqual(claude.requests[0]?.session, { id: uuid, mode: "create" });
    const after = await entriesOf(repo, RUN_ID);
    assert.equal(after[0]?.state, "failed", "the entry is updated when the turn ends");
  });
});

test("AC10: an opencode-cli turn's ses_ id is in the ledger before runProcess is called, and the argv has --session <id>", { timeout: 20_000 }, async () => {
  await withRepo(async (repo) => {
    const opencode = new DelegatingAdapter("opencode-cli", new OpenCodeCliAdapter());
    const codex = new DelegatingAdapter("codex-cli", null);
    const seen: { args: readonly string[]; entries: readonly TurnLedgerEntry[] }[] = [];
    const runProcessFn: typeof runProcess = async (o) => {
      seen.push({ args: o.args, entries: await entriesOf(repo, RUN_ID) });
      return failed("stop here");
    };
    await runDispatch(config(repo, ["opencode-cli", "codex-cli"]), {
      adapters: { "opencode-cli": opencode, "codex-cli": codex },
      runProcessFn,
      preflightFn: healthyPreflight,
      sessionIdFn: sequentialIds(),
    });
    const id = `ses_${"a".repeat(24)}01`;
    const entry = seen[0]?.entries.find((e) => e.turn_index === 0);
    assert.equal(entry?.state, "started");
    assert.deepStrictEqual(entry?.session, { support: "caller-chosen", id, mode: "create" });
    assert.ok(adjacent(seen[0]?.args ?? [], "--session", id), `argv has --session ${id}: ${(seen[0]?.args ?? []).join(" ")}`);
  });
});

for (const [id, real] of [
  ["codex-cli", new CodexCliAdapter()],
  ["copilot-cli", new CopilotCliAdapter()],
  ["antigravity-cli", new AntigravityCliAdapter()],
] as const) {
  test(`AC11: ${id} has no caller-chosen session: ledger records none, no TurnRequest.session, no session flag in the argv`, { timeout: 20_000 }, async () => {
    await withRepo(async (repo) => {
      const adapter = new DelegatingAdapter(id, real);
      const claude = new DelegatingAdapter("claude-code", null);
      const args: string[][] = [];
      const runProcessFn: typeof runProcess = (o) => {
        args.push([...o.args]);
        return Promise.resolve(failed("stop here"));
      };
      await runDispatch(config(repo, [id, "claude-code"]), {
        adapters: { [id]: adapter, "claude-code": claude },
        runProcessFn,
        preflightFn: healthyPreflight,
        sessionIdFn: () => {
          throw new Error("a provider without caller-chosen sessions must not be given an id");
        },
      });
      const entries = await entriesOf(repo, RUN_ID);
      assert.deepStrictEqual(entries[0]?.session, { support: "none", id: null, mode: "none" });
      assert.equal(adapter.requests[0]?.session, undefined);
      assert.equal(args.length, 1);
      for (const flag of SESSION_FLAGS) assert.ok(!(args[0] ?? []).includes(flag), `${id} argv must not contain ${flag}`);
    });
  });
}

test("a three-slot phase records three completed entries with their commits; ledger_run_id puts the file under that id", { timeout: PHASE_TEST_MS }, async () => {
  await withRepo(async (repo) => {
    const claude = new DelegatingAdapter("claude-code", new ClaudeCodeAdapter());
    const codex = new DelegatingAdapter("codex-cli", new CodexCliAdapter());
    const result = await runDispatch(config(repo, ["claude-code", "codex-cli"], { ledger_run_id: OSA_RUN_ID }), {
      adapters: { "claude-code": claude, "codex-cli": codex },
      runProcessFn: phaseProcess(repo, phaseOpts(["claude-code", "codex-cli"])),
      preflightFn: healthyPreflight,
      sessionIdFn: sequentialIds(),
    });
    assert.equal(result.ok, true, result.problems.join("; "));
    const entries = await entriesOf(repo, OSA_RUN_ID);
    assert.deepStrictEqual(
      entries.map((e) => [e.slot_index, e.turn_index, e.archetype, e.provider, e.state, e.commits.length]),
      [
        [0, 0, "executor", "claude-code", "completed", 1],
        [1, 1, "executor", "codex-cli", "completed", 1],
        [2, 2, "reviewer", "claude-code", "completed", 1],
      ],
    );
    assert.equal(entries[0]?.session.id, "00000000-0000-4000-8000-000000000001");
    assert.deepStrictEqual(entries[1]?.session, { support: "none", id: null, mode: "none" });
    assert.equal(entries[2]?.session.id, "00000000-0000-4000-8000-000000000002", "the reviewer's own session, not the first executor's");
    assert.equal(entries[0]?.failure_kind, null);
    assert.ok(entries.every((e) => e.ended_at !== null && e.handoff_path.startsWith(".osa/runs/")));
    await assert.rejects(stat(buildTurnsPath(repo, RUN_ID)), "the file is under ledger_run_id, not under the phase run id");

    const claudeId = entries[0]?.session.id as string;
    const chat = await readFile(chatLogPath(repo, RUN_ID), "utf8");
    assert.ok(chat.split(claudeId).length - 1 <= 1, "the session id appears at most once in the chat log");
    const record = await readFile(handoffPath(repo, RUN_ID, 1, 0, "executor", "claude-code"), "utf8");
    assert.ok(!record.includes(claudeId), "the hand-over record does not carry the session id");
  });
});

test("two phases of one drive append to one ledger, keeping a pre-existing entry and the first phase's entries", { timeout: PHASE_TEST_MS }, async () => {
  await withRepo(async (repo) => {
    const providers = ["claude-code", "codex-cli"] as const;
    const adapters: Partial<AdapterRegistry> = { "claude-code": new DelegatingAdapter("claude-code", new ClaudeCodeAdapter()), "codex-cli": new DelegatingAdapter("codex-cli", null) };
    const seed: TurnLedgerEntry = {
      phase: 1,
      phase_run_id: "11111111-1111-4111-8111-111111111111",
      turn_index: 0,
      slot_index: 0,
      archetype: "executor",
      provider: "claude-code",
      session: { support: "caller-chosen", id: "00000000-0000-4000-8000-0000000000aa", mode: "create" },
      state: "started",
      head_before: "a".repeat(40),
      commits: [],
      handoff_path: ".osa/runs/earlier/handoff.json",
      failure_kind: null,
      started_at: "2026-08-16T09:00:00.000Z",
      ended_at: null,
    };
    await upsertTurnLedgerEntry(repo, OSA_RUN_ID, seed);
    const ids = sequentialIds();

    const first = await runDispatch(config(repo, providers, { ledger_run_id: OSA_RUN_ID }), {
      adapters,
      runProcessFn: phaseProcess(repo, phaseOpts(providers)),
      preflightFn: healthyPreflight,
      sessionIdFn: ids,
    });
    assert.equal(first.ok, true, first.problems.join("; "));
    const afterFirst = await entriesOf(repo, OSA_RUN_ID);
    assert.equal(afterFirst.length, 4);

    const second = await runDispatch(
      config(repo, providers, { ledger_run_id: OSA_RUN_ID, run_id: RUN_ID_2, phase: 2, spec_path: "PHASE_2_SPEC.md" }),
      {
        adapters,
        runProcessFn: phaseProcess(repo, phaseOpts(providers, { runId: RUN_ID_2, phase: 2, specPath: "PHASE_2_SPEC.md", nextSpecPath: "PHASE_3_SPEC.md" })),
        preflightFn: healthyPreflight,
        sessionIdFn: ids,
      },
    );
    assert.equal(second.ok, true, second.problems.join("; "));
    const all = await entriesOf(repo, OSA_RUN_ID);
    assert.equal(all.length, 7);
    assert.deepStrictEqual(all.slice(0, 4), afterFirst, "earlier entries are untouched");
    assert.deepStrictEqual(all[0], seed);
    assert.deepStrictEqual(all.slice(4).map((e) => [e.phase, e.phase_run_id]), [[2, RUN_ID_2], [2, RUN_ID_2], [2, RUN_ID_2]]);
  });
});

test("a stalled turn leaves its entry stopped with failure_kind stalled and the commits it made", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale({ git: true });
  await withRepo(async (repo, root) => {
    const script = await writeScript(
      root,
      "commit-then-silent.mjs",
      [
        `import { execFileSync } from "node:child_process";`,
        `execFileSync("git", ["commit", "-q", "--allow-empty", "-m", "fake work"], { cwd: ${JSON.stringify(repo)}, stdio: "ignore" });`,
        `process.stdout.write("hello\\n");`,
        `await new Promise((r) => setTimeout(r, 60000));`,
        "",
      ].join("\n"),
    );
    class ScriptAdapter extends DelegatingAdapter {
      override buildInvocation(req: TurnRequest): Invocation {
        super.buildInvocation(req);
        return { command: process.execPath, args: [script], env: fakeEnv(), cwd: req.repoDir, stdin: null };
      }
    }
    const claude = new ScriptAdapter("claude-code", null);
    const headBefore = (await git(repo, ["rev-parse", "HEAD"])).trim();
    // The process-table probe shells out to PowerShell on Windows and is not what this test is about.
    const runProcessFn: typeof runProcess = (o) => runProcess(withoutProcessTreeProbe(o));
    const result = await runDispatch(config(repo, ["claude-code", "codex-cli"]), {
      adapters: { "claude-code": claude, "codex-cli": new DelegatingAdapter("codex-cli", null) },
      runProcessFn,
      preflightFn: healthyPreflight,
      sessionIdFn: sequentialIds(),
      monitorOverride: { stallMs: 400 * k, pollMs: 50, ceilingMs: 12_000 },
    });
    assert.equal(result.exitCode, ExitCode.TURN_TIMEOUT);
    const entries = await entriesOf(repo, RUN_ID);
    assert.equal(entries.length, 1);
    const entry = entries[0] as TurnLedgerEntry;
    assert.equal(entry.state, "stopped");
    assert.equal(entry.failure_kind, "stalled");
    assert.equal(entry.head_before, headBefore);
    assert.deepStrictEqual(entry.commits, [(await git(repo, ["rev-parse", "HEAD"])).trim()], "the commit made before the stall is listed and kept");
    assert.notEqual(entry.ended_at, null);
  });
});

test("an unexpected error from the spawn leaves the entry failed and propagates; inside the spawn the entry is still started", { timeout: PHASE_TEST_MS }, async () => {
  await withRepo(async (repo) => {
    let insideState: string | undefined;
    const runProcessFn: typeof runProcess = async () => {
      insideState = (await entriesOf(repo, RUN_ID))[0]?.state;
      throw new Error("boom");
    };
    await assert.rejects(
      runDispatch(config(repo, ["claude-code", "codex-cli"]), {
        adapters: { "claude-code": new DelegatingAdapter("claude-code", new ClaudeCodeAdapter()), "codex-cli": new DelegatingAdapter("codex-cli", null) },
        runProcessFn,
        preflightFn: healthyPreflight,
        sessionIdFn: sequentialIds(),
      }),
      /boom/,
    );
    assert.equal(insideState, "started", "a killed OSA leaves exactly this state behind");
    const entries = await entriesOf(repo, RUN_ID);
    assert.equal(entries[0]?.state, "failed");
    assert.equal(entries[0]?.failure_kind, "Error");
  });
});

test("a ledger that cannot be written means the provider is never spawned", { timeout: PHASE_TEST_MS }, async () => {
  await withRepo(async (repo) => {
    await mkdir(join(repo, ".osa", "runs"), { recursive: true });
    await writeFile(join(repo, ".osa", "runs", OSA_RUN_ID), "not a directory", "utf8");
    let spawns = 0;
    const runProcessFn: typeof runProcess = () => {
      spawns += 1;
      return Promise.resolve(ok());
    };
    await assert.rejects(
      runDispatch(config(repo, ["claude-code", "codex-cli"], { ledger_run_id: OSA_RUN_ID }), {
        adapters: { "claude-code": new DelegatingAdapter("claude-code", null), "codex-cli": new DelegatingAdapter("codex-cli", null) },
        runProcessFn,
        preflightFn: healthyPreflight,
      }),
      (err: unknown) => err instanceof LedgerError,
    );
    assert.equal(spawns, 0);
  });
});

test("OpenCode refusing a created session before doing any work: re-run once without a session; the refused entry is failed/session_rejected", { timeout: PHASE_TEST_MS }, async () => {
  await withRepo(async (repo) => {
    const opencode = new DelegatingAdapter("opencode-cli", new OpenCodeCliAdapter(), true);
    const codex = new DelegatingAdapter("codex-cli", null);
    const phase = phaseProcess(repo, phaseOpts(["opencode-cli", "codex-cli"], { firstTurnIndex: 1 }));
    const argvs: string[][] = [];
    let calls = 0;
    const runProcessFn: typeof runProcess = async (o) => {
      argvs.push([...o.args]);
      calls += 1;
      if (calls === 1) return failed("", '{"type":"error","error":{"message":"Session not found"}}\n');
      const raw = await phase(o);
      return o.command === "opencode" ? { ...raw, stdout: OPENCODE_FINISHED } : raw;
    };
    const result = await runDispatch(config(repo, ["opencode-cli", "codex-cli"]), {
      adapters: { "opencode-cli": opencode, "codex-cli": codex },
      runProcessFn,
      preflightFn: healthyPreflight,
      sessionIdFn: sequentialIds(),
    });
    assert.equal(result.ok, true, result.problems.join("; "));
    const entries = await entriesOf(repo, RUN_ID);
    assert.deepStrictEqual(
      entries.map((e) => [e.turn_index, e.slot_index, e.state, e.failure_kind]),
      [
        [0, 0, "failed", "session_rejected"],
        [1, 0, "completed", null],
        [2, 1, "completed", null],
        [3, 2, "completed", null],
      ],
    );
    assert.deepStrictEqual(entries[0]?.session, { support: "caller-chosen", id: `ses_${"a".repeat(24)}01`, mode: "create" });
    assert.deepStrictEqual(entries[1]?.session, { support: "caller-chosen", id: null, mode: "none" });
    assert.ok((argvs[0] ?? []).includes("--session"));
    assert.ok(!(argvs[1] ?? []).includes("--session"), "the re-run carries no session flag");
    assert.equal(opencode.requests[1]?.session, undefined);
    assert.deepStrictEqual(entries[3]?.session, { support: "caller-chosen", id: `ses_${"a".repeat(24)}02`, mode: "create" }, "the next slot tries a session again");
  });
});

test("a refused session after the provider already changed files is not re-run", { timeout: PHASE_TEST_MS }, async () => {
  await withRepo(async (repo) => {
    const opencode = new DelegatingAdapter("opencode-cli", new OpenCodeCliAdapter(), true);
    let calls = 0;
    const runProcessFn: typeof runProcess = async () => {
      calls += 1;
      await writeFile(join(repo, "half-done.txt"), "work\n", "utf8");
      return failed("", '{"type":"error","error":{"message":"Session not found"}}\n');
    };
    const result = await runDispatch(config(repo, ["opencode-cli", "codex-cli"]), {
      adapters: { "opencode-cli": opencode, "codex-cli": new DelegatingAdapter("codex-cli", null) },
      runProcessFn,
      preflightFn: healthyPreflight,
      sessionIdFn: sequentialIds(),
    });
    assert.equal(result.ok, false);
    assert.equal(calls, 1);
    const entries = await entriesOf(repo, RUN_ID);
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.state, "failed");
    assert.notEqual(entries[0]?.failure_kind, "session_rejected");
  });
});
