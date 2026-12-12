// The no-progress windows reach the watchdog through the settings: the config's two settings (providers.turnBusyChildMs, providers.turnChildChurnMs) become
// the run config's, the turn request's monitor and the spawn's activity options; 0 leaves the window out (the earlier behaviour exactly); absent gives the
// default; a config that sets none gives a monitor of exactly the stall window and the poll interval. Also the stop's result: a stopped turn ends the run with
// `noProgress` set and the turn-timeout exit code.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import { RunConfig as RunConfigSchema } from "../domain/run.ts";
import { DriveConfig } from "../domain/driver.ts";
import { OsaConfig, defaultOsaConfig } from "../domain/osa-config.ts";
import { buildPhaseRunConfig } from "./driver-loop.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { initRepo, loadScale, silentAfterHello, writeScript } from "./fake-provider-kit.test.ts";
import { runDispatch } from "./run-loop.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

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

class FakeCliAdapter implements ProviderAdapter {
  readonly script: string;
  readonly id: "claude-code" | "codex-cli";
  invocations = 0;
  readonly requests: TurnRequest[] = [];
  constructor(id: "claude-code" | "codex-cli", script: string) {
    this.id = id;
    this.script = script;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.invocations += 1;
    this.requests.push(req);
    return { command: process.execPath, args: [this.script], env: { NODE_TEST_CONTEXT: "" }, cwd: req.repoDir, stdin: null };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("fake-cli timed out") };
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

async function git(dir: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 30_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

async function withRepo<T>(fn: (root: string, repo: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "osa-run-monitor-"));
  const repo = join(root, "repo");
  try {
    await mkdir(repo);
    await initRepo(repo);
    for (const f of ["PHASE_1_SPEC.md", "baby_prd.md", "context.md"]) await writeFile(join(repo, f), `${f}\n`, "utf8");
    await git(repo, ["add", "."]);
    await git(repo, ["commit", "-q", "-m", "add the loopr artifacts"]);
    return await fn(root, repo);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function config(repo: string, overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    run_id: RUN_ID,
    repo_dir: repo,
    executor_providers: ["claude-code", "codex-cli"],
    reviewer_provider: null,
    turn_timeout_ms: 1_800_000,
    phase: 1,
    spec_path: "PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    is_final_phase: false,
    chat_log_gitignored: true,
    ...overrides,
  };
}

const SEEN_DEFAULT = { busyChildMs: 2_400_000, churnChildMs: 3_600_000 };

/** The activity options the first spawn of a run got, and the monitor of its turn request. */
async function spawnedWith(overrides: Partial<RunConfig>): Promise<{ activity: Record<string, unknown>; monitor: unknown }> {
  return withRepo(async (_root, repo) => {
    const claude = new FakeCliAdapter("claude-code", "unused");
    const codex = new FakeCliAdapter("codex-cli", "unused");
    let activity: Record<string, unknown> | undefined;
    const runProcessFn: typeof runProcess = (o) => {
      if (o.activity !== undefined && activity === undefined) {
        const { probes: _probes, now: _now, ...rest } = o.activity;
        activity = rest;
      }
      return Promise.resolve({ exitCode: 1, signal: null, stdout: "", stderr: "canned failure", durationMs: 1, timedOut: false });
    };
    await runDispatch(config(repo, overrides), { adapters: { "claude-code": claude, "codex-cli": codex }, preflightFn: healthyPreflight, runProcessFn });
    assert.ok(activity !== undefined, "a monitored spawn was made");
    return { activity, monitor: claude.requests[0]?.monitor };
  });
}

test("a config that sets no window: the request's monitor is exactly the stall window and the poll interval, and the spawn gets both default windows", { timeout: 30_000 }, async () => {
  const { activity, monitor } = await spawnedWith({ turn_stall_ms: 120_000 });
  assert.deepStrictEqual(monitor, { stallMs: 120_000, pollMs: 5000 });
  assert.deepStrictEqual(activity, { stallMs: 120_000, pollMs: 5000, ...SEEN_DEFAULT });
});

test("the run config's windows reach the request and the spawn; a window below the stall window is raised to it", { timeout: 30_000 }, async () => {
  const set = await spawnedWith({ turn_stall_ms: 120_000, turn_busy_child_ms: 900_000, turn_churn_child_ms: 1_200_000 });
  assert.deepStrictEqual(set.monitor, { stallMs: 120_000, pollMs: 5000, busyChildMs: 900_000, churnChildMs: 1_200_000 });
  assert.deepStrictEqual(set.activity, { stallMs: 120_000, pollMs: 5000, busyChildMs: 900_000, churnChildMs: 1_200_000 });
  const low = await spawnedWith({ turn_stall_ms: 120_000, turn_busy_child_ms: 5000, turn_churn_child_ms: 5000 });
  assert.deepStrictEqual(low.activity, { stallMs: 120_000, pollMs: 5000, busyChildMs: 120_000, churnChildMs: 120_000 });
});

test("0 switches a window off: it is left out of the spawn's options, so the watchdog is the one that existed before the windows", { timeout: 30_000 }, async () => {
  const both = await spawnedWith({ turn_stall_ms: 120_000, turn_busy_child_ms: 0, turn_churn_child_ms: 0 });
  assert.deepStrictEqual(both.activity, { stallMs: 120_000, pollMs: 5000 });
  const one = await spawnedWith({ turn_stall_ms: 120_000, turn_busy_child_ms: 0 });
  assert.deepStrictEqual(one.activity, { stallMs: 120_000, pollMs: 5000, churnChildMs: 3_600_000 });
});

test("settings: the config's defaults, the off switch, the limits, and the threading into a phase's run config", () => {
  const defaults = defaultOsaConfig().providers;
  assert.equal(defaults.turnBusyChildMs, 2_400_000);
  assert.equal(defaults.turnChildChurnMs, 3_600_000);
  for (const ok of [0, 1000, 7_200_000]) assert.equal(OsaConfig.safeParse({ providers: { turnBusyChildMs: ok, turnChildChurnMs: ok } }).success, true, String(ok));
  for (const bad of [1, 999, 7_200_001, -1, 1.5]) {
    assert.equal(OsaConfig.safeParse({ providers: { turnBusyChildMs: bad } }).success, false, `busy ${String(bad)}`);
    assert.equal(OsaConfig.safeParse({ providers: { turnChildChurnMs: bad } }).success, false, `churn ${String(bad)}`);
  }
  const drive = DriveConfig.parse({
    repo_dir: ".",
    driver_run_id: "22222222-2222-4222-8222-222222222222",
    starting_phase: 1,
    starting_spec_path: "spec/PHASE_1_SPEC.md",
    baby_prd_path: "baby-prd.md",
    context_path: "spec/context.md",
    target_total_phases: 2,
    executor_providers: ["claude-code", "codex-cli"],
  });
  const without = buildPhaseRunConfig(drive, 1, "spec/PHASE_1_SPEC.md", false);
  assert.equal("turn_busy_child_ms" in without, false);
  assert.equal("turn_churn_child_ms" in without, false);
  const withBoth = buildPhaseRunConfig(DriveConfig.parse({ ...drive, turn_busy_child_ms: 0, turn_churn_child_ms: 1_800_000 }), 1, "spec/PHASE_1_SPEC.md", false);
  assert.equal(withBoth.turn_busy_child_ms, 0, "an off switch is threaded, not dropped as falsy");
  assert.equal(withBoth.turn_churn_child_ms, 1_800_000);
  assert.equal(RunConfigSchema.safeParse(withBoth).success, true);
});

test("a turn stopped on a no-progress window ends the run with the turn-timeout exit code and the stop in the result", { timeout: 30_000 }, async () => {
  await withRepo(async (_root, repo) => {
    const claude = new FakeCliAdapter("claude-code", "unused");
    const codex = new FakeCliAdapter("codex-cli", "unused");
    const runProcessFn: typeof runProcess = () =>
      Promise.resolve({
        exitCode: null,
        signal: "SIGTERM",
        stdout: "",
        stderr: "",
        durationMs: 1,
        timedOut: true,
        stop: {
          reason: "stall",
          startedAt: 0,
          stoppedAt: 2_500_000,
          stallMs: 600_000,
          ceilingMs: 7_200_000,
          lastActivity: null,
          probeErrors: [],
          noProgress: { cause: "cpu", setting: "providers.turnBusyChildMs", windowMs: 2_400_000, sinceMs: 2_400_000, lastProgress: null, pids: [27396, 27714, 27717] },
        },
      });
    const result = await runDispatch(config(repo), { adapters: { "claude-code": claude, "codex-cli": codex }, preflightFn: healthyPreflight, runProcessFn });
    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.TURN_TIMEOUT);
    assert.equal(result.noProgress?.cause, "cpu");
    assert.deepEqual(result.noProgress?.pids, [27396, 27714, 27717]);
    assert.match(result.problems.join(" "), /made no real progress: its child processes kept using CPU \(pids 27396, 27714, 27717\) for 40m 0s/);
    assert.match(result.problems.join(" "), /limit of 40m 0s \(providers\.turnBusyChildMs\)/);
  });
});
