// Build-turn monitoring through runDispatch: a stall or ceiling stop ends the run with the turn-timeout exit code, is never retried as a
// network outage, leaves the repository as the fake made it, and the configured stall window reaches the TurnRequest.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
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

test("runDispatch: a stalled first turn ends the run with the turn-timeout exit code, is not retried, and leaves HEAD alone", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withRepo(async (root, repo) => {
    const script = await writeScript(root, "silent.mjs", silentAfterHello(60_000));
    const claude = new FakeCliAdapter("claude-code", script);
    const codex = new FakeCliAdapter("codex-cli", script);
    const adapters: Partial<AdapterRegistry> = { "claude-code": claude, "codex-cli": codex };
    const sleeps: number[] = [];
    const headBefore = (await git(repo, ["rev-parse", "HEAD"])).trim();

    // The process-table probe shells out to PowerShell on Windows, which is slow under the parallel suite and is not what this test is about.
    const runProcessFn: typeof runProcess = (o) =>
      runProcess(o.activity === undefined ? o : { ...o, activity: { ...o.activity, probes: o.activity.probes.filter((p) => p.kind !== "child_process") } });

    const result = await runDispatch(config(repo), {
      adapters,
      runProcessFn,
      preflightFn: healthyPreflight,
      sleepFn: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
      monitorOverride: { stallMs: 400 * k, pollMs: 50, ceilingMs: 12_000 },
    });

    assert.equal(result.ok, false);
    assert.equal(result.exitCode, ExitCode.TURN_TIMEOUT);
    assert.match(result.problems[0] ?? "", /stalled/);
    assert.deepStrictEqual(sleeps, [], "a stall is never retried as a network outage");
    assert.equal(claude.invocations + codex.invocations, 1, "only one provider invocation");
    assert.equal((await git(repo, ["rev-parse", "HEAD"])).trim(), headBefore);
  });
});

test("runDispatch: turn_stall_ms from the config reaches TurnRequest.monitor and the spawn's activity window", { timeout: 20_000 }, async () => {
  await withRepo(async (_root, repo) => {
    const claude = new FakeCliAdapter("claude-code", "unused");
    const codex = new FakeCliAdapter("codex-cli", "unused");
    const seen: { stallMs: number; pollMs: number; timeoutMs: number }[] = [];
    const runProcessFn: typeof runProcess = (o) => {
      if (o.activity !== undefined) seen.push({ stallMs: o.activity.stallMs, pollMs: o.activity.pollMs, timeoutMs: o.timeoutMs });
      return Promise.resolve({ exitCode: 1, signal: null, stdout: "", stderr: "canned failure", durationMs: 1, timedOut: false });
    };

    await runDispatch(config(repo, { turn_stall_ms: 120_000, turn_timeout_ms: 900_000 }), {
      adapters: { "claude-code": claude, "codex-cli": codex },
      preflightFn: healthyPreflight,
      runProcessFn,
    });

    assert.ok(seen.length >= 1);
    assert.deepStrictEqual(seen[0], { stallMs: 120_000, pollMs: 5000, timeoutMs: 900_000 });
    assert.deepStrictEqual(claude.requests[0]?.monitor, { stallMs: 120_000, pollMs: 5000 });
    assert.equal(claude.requests[0]?.timeoutMs, 900_000);
  });
});
