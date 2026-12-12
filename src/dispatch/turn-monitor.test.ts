// Build-turn monitoring end to end through runTurn: a fake provider CLI (a Node script started with process.execPath), a real temp git repo
// with the loopr artifacts committed, the real default activity probes and short injected windows. Windows and fake durations are stretched
// together by `loadScale()` (1 on an idle machine) so a slow process start under the parallel suite is not mistaken for a stall.

import { test } from "node:test";
import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InternalError, MissingHandoffError, TurnTimeoutError } from "../domain/errors.ts";
import type { RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { repoTemplate } from "../util/repo-template.test.ts";
import { encodeClaudeProjectDir } from "./activity.ts";
import { appendEvery, commitEvery, commitScale, initRepo, loadScale, longestSilenceMs, measureBoot, measureLoad, printEvery, silentAfterHello, silentChild, STRETCHED_TEST_MS, WindowTooShort, withStretchRetries, writeFilesEvery, writeScript } from "./fake-provider-kit.test.ts";
import { defaultActivityProbes } from "./activity.ts";
import type { ActivityProbeInput } from "./activity.ts";
import { runTurn } from "./turn.ts";
import type { RunTurnResult } from "./turn.ts";

const POLL_MS = 50;

// The real commit, file-change and session-log probes. The process-table probe shells out to PowerShell on Windows, which under the
// parallel suite takes seconds a round, so only the child-process case (AC5) keeps it.
const withoutProcessTree = (input: ActivityProbeInput) => defaultActivityProbes(input).filter((p) => p.kind !== "child_process");
const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/;

class FakeCliAdapter implements ProviderAdapter {
  readonly id = "claude-code" as const;
  readonly script: string;
  readonly env: Record<string, string>;
  constructor(script: string, env: Record<string, string> = {}) {
    this.script = script;
    this.env = env;
  }
  preflight(): Promise<PreflightReport> {
    throw new Error("not used in this test");
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    // The test runner's NODE_TEST_CONTEXT makes a child `node` swallow its own stdout; blank it so a fake's output reaches the watchdog.
    return { command: process.execPath, args: [this.script], env: { NODE_TEST_CONTEXT: "", ...this.env }, cwd: req.repoDir, stdin: null };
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

// The repository every test starts from: built with git once, copied for each test.
const artifactRepo = repoTemplate(async (repo) => {
  await initRepo(repo);
  await writeFile(join(repo, "baby_prd.md"), "baby prd\n", "utf8");
  await writeFile(join(repo, "context.md"), "context\n", "utf8");
  await writeFile(join(repo, "PHASE_1_SPEC.md"), "spec\n", "utf8");
  await git(repo, ["add", "baby_prd.md", "context.md", "PHASE_1_SPEC.md"]);
  await git(repo, ["commit", "-q", "-m", "add the loopr artifacts"]);
});

async function withRepo<T>(fn: (root: string, repo: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "osa-turn-monitor-"));
  const repo = join(root, "repo");
  try {
    await mkdir(repo);
    await artifactRepo.copyInto(repo);
    return await fn(root, repo);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function req(repo: string, timeoutMs: number, stallMs: number): TurnRequest {
  return {
    runId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    phase: 1,
    turnIndex: 0,
    archetype: "executor",
    provider: "claude-code",
    tier: "high-volume-low-effort",
    modelOverride: null,
    repoDir: repo,
    specRef: { path: "PHASE_1_SPEC.md", sha256: "9".repeat(64) },
    priorRecord: null,
    prompt: "do the work",
    timeoutMs,
    monitor: { stallMs, pollMs: POLL_MS },
    babyPrdPath: "baby_prd.md",
    contextPath: "context.md",
    expectedArtifactPath: null,
    chatLogId: "run-1",
    chatLogGitignored: true,
  };
}

function failureOf(r: RunTurnResult): Error & { details?: Record<string, unknown> } {
  assert.equal(r.outcome.ok, false);
  assert.ok(r.outcome.failure !== null);
  return r.outcome.failure as Error & { details?: Record<string, unknown> };
}

test("AC1 (runTurn): a silent provider is stopped as stalled and the message names the last sign of life and its time", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale({ git: true });
  await withRepo(async (root, repo) => {
    const script = await writeScript(root, "silent.mjs", silentAfterHello(60_000));
    const t0 = Date.now();
    const result = await runTurn(req(repo, 15_000, 400 * k), { adapter: new FakeCliAdapter(script), activityProbesFn: withoutProcessTree });
    const failure = failureOf(result);
    assert.ok(failure instanceof TurnTimeoutError);
    assert.match(failure.message, /^claude-code: The build turn stalled/);
    assert.match(failure.message, /Last sign of life: .* at \d{4}-/);
    assert.match(failure.message, ISO);
    assert.equal(failure.details?.["failureKind"], "stalled");
    assert.ok(Date.now() - t0 < 14_000, "stopped by the stall window, not the ceiling");
  });
});

test("AC2 (runTurn): a provider that only changes files is stopped at the ceiling, not before, and its files stay on disk", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale({ git: true });
  await withRepo(async (root, repo) => {
    const ceilingMs = 2500 * k;
    const script = await writeScript(root, "files.mjs", writeFilesEvery(repo, 100, 60_000));
    const t0 = Date.now();
    const result = await runTurn(req(repo, ceilingMs, 400 * k), { adapter: new FakeCliAdapter(script), activityProbesFn: withoutProcessTree });
    const elapsed = Date.now() - t0;
    const failure = failureOf(result);
    assert.equal(failure.details?.["failureKind"], "ceiling");
    assert.ok(elapsed >= ceilingMs, `stopped after ${String(elapsed)} ms, before the ceiling of ${String(ceilingMs)} ms`);
    await access(join(repo, "work-0.txt"));
  });
});

test("AC3 (runTurn): a provider whose only activity is a growing session log is not stalled", { timeout: STRETCHED_TEST_MS }, async () => {
  const { k, bootMs } = await measureBoot({ git: true });
  // The stall clock starts at spawn, and the fake's first append can only come after node has booted. A window shorter than that boot (a loaded
  // machine) would be a true stall, not a false one, so the window is at least three boots long; the run lasts well over three windows.
  const stallMs = Math.min(3000, Math.max(400 * k, 3 * bootMs));
  await withRepo(async (root, repo) => {
    const configDir = join(root, "claude-config");
    const sessionId = "00000000-0000-4000-8000-000000000003";
    // The narrowed Claude target (<session-id>.jsonl), not the whole project directory.
    const log = join(configDir, "projects", encodeClaudeProjectDir(repo), `${sessionId}.jsonl`);
    const script = await writeScript(root, "log.mjs", appendEvery(log, 100, Math.round(stallMs * 3.5)));
    const result = await runTurn({ ...req(repo, 15_000, stallMs), session: { id: sessionId, mode: "create" } }, { adapter: new FakeCliAdapter(script, { CLAUDE_CONFIG_DIR: configDir }), activityProbesFn: withoutProcessTree });
    assert.ok(failureOf(result) instanceof MissingHandoffError, "ran to completion, then failed only for the missing hand-over record");
  });
});

test("AC4 (runTurn): a provider that only makes commits is not stalled, and its commits stay in git log", { timeout: STRETCHED_TEST_MS }, async () => {
  await withRepo(async (root, repo) => {
    const k0 = await commitScale(repo);
    await withStretchRetries(k0, async (k) => {
      const before = (await git(repo, ["rev-parse", "HEAD"])).trim();
      const ticks = join(root, `ticks-${String(k)}`);
      const script = await writeScript(root, `commits-${String(k)}.mjs`, commitEvery(repo, 200, 1500 * k, ticks));
      const t0 = Date.now();
      const result = await runTurn(req(repo, 15_000, 400 * k), { adapter: new FakeCliAdapter(script), activityProbesFn: withoutProcessTree });
      // If the fake's own commits were as far apart as the stall window, the machine was slower than measured: try again with a longer window.
      if (!(result.outcome.failure instanceof MissingHandoffError) && (await longestSilenceMs(ticks, t0)) >= 400 * k) throw new WindowTooShort(`the fake's commits were as far apart as the stall window at k=${String(k)}`);
      assert.ok(failureOf(result) instanceof MissingHandoffError);
      const count = Number((await git(repo, ["rev-list", "--count", `${before}..HEAD`])).trim());
      assert.ok(count >= 2, `the fake's commits are still there (${String(count)})`);
    });
  });
});

test("a stalled provider's commits are not rolled back", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withRepo(async (root, repo) => {
    const before = (await git(repo, ["rev-parse", "HEAD"])).trim();
    const script = await writeScript(root, "commit-then-silent.mjs", commitEvery(repo, 60_000, 120_000));
    const result = await runTurn(req(repo, 15_000, 400 * k), { adapter: new FakeCliAdapter(script), activityProbesFn: withoutProcessTree });
    assert.equal(failureOf(result).details?.["failureKind"], "stalled");
    const head = (await git(repo, ["rev-parse", "HEAD"])).trim();
    assert.notEqual(head, before);
  });
});

test("AC5 (runTurn): a silent child process longer than the stall window but within the idle-child window does not stall the turn", { timeout: STRETCHED_TEST_MS }, async () => {
  // The one test here that runs the real process-tree probe: its rounds last a whole process-table snapshot, and the child must still be alive for one.
  const { k } = await measureLoad();
  await withRepo(async (root, repo) => {
    const script = await writeScript(root, "child.mjs", silentChild(900 * k));
    const result = await runTurn(req(repo, 15_000, 400 * k), { adapter: new FakeCliAdapter(script) });
    assert.ok(failureOf(result) instanceof MissingHandoffError, failureOf(result).message);
  });
});

test("AC6 (runTurn): a provider that keeps printing hits the hard ceiling, naming process output", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withRepo(async (root, repo) => {
    const script = await writeScript(root, "print.mjs", printEvery(100));
    const result = await runTurn(req(repo, 1500 * k, 400 * k), { adapter: new FakeCliAdapter(script), activityProbesFn: withoutProcessTree });
    const failure = failureOf(result);
    assert.match(failure.message, /hit the hard ceiling/);
    assert.match(failure.message, /Last sign of life: process output/);
    assert.equal(failure.details?.["failureKind"], "ceiling");
  });
});
