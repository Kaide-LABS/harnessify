// The measurement record through the real pipeline: the real per-phase dispatch (runDispatch) with fake adapters and a fake process runner that
// commits and writes hand-over records, so no provider is called. Checks the record's contents, that no prompt, secret or test output reaches it,
// that a record which cannot be written never fails the build, and that an existing record gains a session.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { ClaudeCodeAdapter } from "../adapters/claude-code.ts";
import { runDispatch } from "../dispatch/run-loop.ts";
import type { RunDispatchDeps } from "../dispatch/run-loop.ts";
import { readTurnLedger } from "../dispatch/turn-ledger.ts";
import type { TurnLedgerEntry } from "../dispatch/turn-ledger.ts";
import { InternalError } from "../domain/errors.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File, sha256String } from "../util/hash.ts";
import { agentTestReportPath, handoffPath, measurementsPath } from "../util/paths.ts";
import { blobContentAt } from "../verify/git.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { MeasurementRecord, MeasurementRecorder, NOT_OBSERVABLE } from "./measurements.ts";
import { MemoryEventSink } from "./events.ts";
import type { OsaCommandOptions } from "./pipeline.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaDeps } from "./pipeline.ts";
import { FAKE_SPEC_REPLY, fakeModel, researchFetch, tempGitRepo } from "./fixtures.test.ts";

const ALL_PROVIDERS: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const RUN_ID = "bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc";
const PROMPT_MARKER = "PROMPT-MARKER-7f3a9e";
const SECRET_MARKER = "SECRET-MARKER-9c1e4b";
const TEST_OUTPUT_MARKER = "TEST-OUTPUT-MARKER-4d2b87";
const ONE_PHASE = FAKE_SPEC_REPLY.replace("=== TOTAL_PHASES ===\n2\n", "=== TOTAL_PHASES ===\n1\n");
const E2E_TEST_MS = 240_000;
const GIT_ENV = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" };
const CONFIG = OsaConfig.parse({
  providers: { pair: ["codex-cli", "claude-code"] },
  agents: { application: false },
  memory: { global: { capture: false, reuse: { enabled: false } } },
});

function git(repo: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, ...GIT_ENV } }).trim();
}

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: ALL_PROVIDERS.map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

/** Records every turn request the real dispatch builds; the codex slot is a stub, the claude-code slot uses the real argv builder. */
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
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

class FakeWorld {
  readonly log: TurnRequest[] = [];
  readonly prompts = new Map<string, string>();
  readonly aRefs = new Map<number, FileRef>();
  readonly bRefs = new Map<number, FileRef>();
  repo = "";
  writeSelfReport = true;
  private ids = 0;

  readonly sessionIdFn = (format: "uuid" | "opencode"): string => {
    this.ids += 1;
    const d = String(this.ids).padStart(2, "0");
    return format === "uuid" ? `00000000-0000-4000-8000-0000000000${d}` : `ses_${"a".repeat(24)}${d}`;
  };

  private async commitFile(rel: string, content: string, message: string): Promise<void> {
    await mkdir(dirname(`${this.repo}/${rel}`), { recursive: true });
    await writeFile(`${this.repo}/${rel}`, content, "utf8");
    git(this.repo, "add", "--", rel);
    git(this.repo, "commit", "-q", "-m", message);
  }

  private async baseRefs(req: TurnRequest): Promise<FileRef[]> {
    const head = git(this.repo, "rev-parse", "HEAD");
    const refs: FileRef[] = [];
    for (const path of [req.babyPrdPath, req.contextPath, req.specRef.path]) {
      refs.push({ path, sha256: sha256String((await blobContentAt(this.repo, head, path)) ?? "") });
    }
    return refs;
  }

  private async record(req: TurnRequest, read: readonly FileRef[], written: readonly FileRef[]): Promise<void> {
    const rec: HandoffRecord = {
      schema_version: 1,
      run_id: req.runId,
      phase: req.phase,
      turn_index: req.turnIndex,
      role: req.archetype as "executor" | "reviewer",
      provider: req.provider,
      model_tier: "high-volume-low-effort",
      started_at: "2026-08-16T10:00:00Z",
      completed_at: "2026-08-16T10:05:00Z",
      repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
      spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
      artifacts_read: [...read],
      artifacts_written: [...written],
      status: "completed",
      work_done: `did work; ${TEST_OUTPUT_MARKER}`,
      next_steps: [],
      open_questions: [],
      halt: null,
    };
    await writeHandoffRecord(handoffPath(this.repo, req.runId, req.phase, req.turnIndex, req.archetype, req.provider), rec);
  }

  readonly runProcessFn: typeof runProcess = async () => {
    const req = this.log.at(-1) as TurnRequest;
    this.prompts.set(`${req.provider}/${req.archetype}/${String(req.turnIndex)}`, req.prompt);
    const ok: RawInvocationResult = { exitCode: 0, signal: null, stdout: TEST_OUTPUT_MARKER, stderr: TEST_OUTPUT_MARKER, durationMs: 1, timedOut: false };
    const p = String(req.phase);
    const base = await this.baseRefs(req);
    if (req.archetype === "reviewer") {
      await this.commitFile(req.expectedArtifactPath as string, "# next\n", `turn ${String(req.turnIndex)}`);
      const next = { path: req.expectedArtifactPath as string, sha256: await sha256File(`${this.repo}/${req.expectedArtifactPath as string}`) };
      await this.record(req, [...base, this.bRefs.get(req.phase) as FileRef], [next]);
      return ok;
    }
    if (req.provider === "codex-cli") {
      await this.commitFile(`a-p${p}.txt`, "a\n", `turn ${String(req.turnIndex)}`);
      const aRef = { path: `a-p${p}.txt`, sha256: await sha256File(`${this.repo}/a-p${p}.txt`) };
      this.aRefs.set(req.phase, aRef);
      await this.record(req, base, [aRef]);
      return ok;
    }
    await this.commitFile(`b-p${p}.txt`, `b ${String(req.turnIndex)}\n`, `turn ${String(req.turnIndex)}`);
    if (this.writeSelfReport) {
      const reportPath = agentTestReportPath(this.repo, req.runId, req.phase, req.turnIndex, req.archetype, req.provider);
      await mkdir(dirname(reportPath), { recursive: true });
      const report = { test_runs: [{ scope: "targeted", result: "passed", duration_seconds: 12, command: SECRET_MARKER, output: TEST_OUTPUT_MARKER }] };
      await writeFile(reportPath, JSON.stringify(report), "utf8");
    }
    const bRef = { path: `b-p${p}.txt`, sha256: await sha256File(`${this.repo}/b-p${p}.txt`) };
    this.bRefs.set(req.phase, bRef);
    const aRef = this.aRefs.get(req.phase) ?? { path: `a-p${p}.txt`, sha256: await sha256File(`${this.repo}/a-p${p}.txt`) };
    await this.record(req, [...base, aRef], [bRef]);
    return ok;
  };

  readonly dispatchFn = (rc: RunConfig, d?: RunDispatchDeps) =>
    runDispatch(rc, {
      ...(d ?? {}),
      adapters: { "codex-cli": new RecordingAdapter("codex-cli", null, this.log), "claude-code": new RecordingAdapter("claude-code", new ClaudeCodeAdapter(), this.log) },
      preflightFn: healthyPreflight,
      sessionIdFn: this.sessionIdFn,
      monitorOverride: { stallMs: 1_500, pollMs: 100, ceilingMs: 20_000 },
    });

  deps(extra: Partial<OsaDeps> = {}): OsaDeps {
    return {
      events: new MemoryEventSink(RUN_ID),
      interactive: true,
      runId: RUN_ID,
      config: CONFIG,
      textCall: fakeModel({ spec: ONE_PHASE }).call,
      research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
      trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
      drive: { runDispatchFn: this.dispatchFn as never, runProcessFn: this.runProcessFn },
      ...extra,
    };
  }
}

function opts(repoDir: string, prompt = "make a word counter"): OsaCommandOptions {
  return { prompt, files: [], repoDir, yes: true, json: false };
}

async function readRecordText(repoDir: string): Promise<string> {
  return readFile(measurementsPath(repoDir, RUN_ID), "utf8");
}

async function readRecord(repoDir: string): Promise<MeasurementRecord> {
  return MeasurementRecord.parse(JSON.parse(await readRecordText(repoDir)));
}

function warningsAbout(warnings: readonly string[]): string[] {
  return warnings.filter((w) => w.includes("could not write this run's measurement record"));
}

test("a finished run writes a measurement record with every turn, phase and stage, and labels the agent's self-report separately", { timeout: E2E_TEST_MS }, async () => {
  const repo = await tempGitRepo();
  const world = new FakeWorld();
  world.repo = repo;
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand(opts(repo), world.deps({ events }));
  assert.equal(report.ok, true, report.problems.join("; "));
  assert.equal(report.stage, "done");

  const record = await readRecord(repo);
  assert.equal(record.schema_version, 1);
  assert.deepEqual(record.not_observable, [...NOT_OBSERVABLE]);
  assert.equal(record.sessions[0]?.kind, "new");
  assert.equal(record.environment?.platform, process.platform);
  assert.equal(record.seats?.executor_providers[0], "codex-cli");
  assert.equal(record.osa_suite_runs.length, 0);

  const ledger = (await readTurnLedger(repo, RUN_ID))?.entries ?? [];
  assert.ok(ledger.length >= 3, "the executor and reviewer turns are in the ledger");
  for (const entry of ledger) {
    const turn = record.turns.find((t) => t.phase_run_id === entry.phase_run_id && t.turn_index === entry.turn_index);
    assert.ok(turn, `turn ${String(entry.turn_index)} is measured`);
    assert.ok(turn.ended_at !== null && turn.wall_ms !== null && turn.wall_ms >= 0);
  }

  const span = record.phases.find((p) => p.phase === 1);
  assert.ok(span, "phase 1 has a span");
  assert.ok(span.dispatch_wall_ms !== null && span.wall_ms !== null);
  assert.ok(span.wall_ms >= span.dispatch_wall_ms);
  assert.equal(span.ok, true);
  for (const stage of ["intake", "research", "spec", "gate", "build"] as const) {
    assert.ok(record.stages.some((s) => s.stage === stage && s.ended_at !== null), `stage ${stage} is closed`);
  }

  const selfReporter = ledger.find((e: TurnLedgerEntry) => e.provider === "claude-code" && e.archetype === "executor");
  assert.ok(selfReporter, "the claude-code executor turn is in the ledger");
  const reportPath = agentTestReportPath(repo, selfReporter.phase_run_id, 1, selfReporter.turn_index, "executor", "claude-code");
  const promptSeen = world.prompts.get(`claude-code/executor/${String(selfReporter.turn_index)}`) ?? "";
  assert.ok(promptSeen.includes(reportPath), "the executor prompt contains the self-report path");
  assert.deepEqual(
    record.agent_reported_test_runs.filter((r) => r.turn_index === selfReporter.turn_index),
    [{ source: "agent-reported", phase: 1, phase_run_id: selfReporter.phase_run_id, turn_index: selfReporter.turn_index, scope: "targeted", result: "passed", duration_ms: 12_000 }],
  );
  for (const entry of ledger) {
    const status = record.agent_test_reports.find((r) => r.turn_index === entry.turn_index)?.status;
    assert.equal(status, entry.turn_index === selfReporter.turn_index ? "present" : "absent", `report status for turn ${String(entry.turn_index)}`);
  }
  assert.equal(events.names().includes("measurements_write_failed"), false);
});

test("the measurement record holds no prompt text, secret values or test output", { timeout: E2E_TEST_MS }, async () => {
  const repo = await tempGitRepo();
  const world = new FakeWorld();
  world.repo = repo;
  const previousToken = process.env["OSA_GITHUB_TOKEN"];
  const previousSecret = process.env["X_SECRET_TOKEN"];
  process.env["OSA_GITHUB_TOKEN"] = SECRET_MARKER;
  process.env["X_SECRET_TOKEN"] = SECRET_MARKER;
  try {
    const report = await runOsaCommand(opts(repo, `make a word counter ${PROMPT_MARKER}`), world.deps());
    assert.equal(report.ok, true, report.problems.join("; "));
  } finally {
    if (previousToken === undefined) delete process.env["OSA_GITHUB_TOKEN"];
    else process.env["OSA_GITHUB_TOKEN"] = previousToken;
    if (previousSecret === undefined) delete process.env["X_SECRET_TOKEN"];
    else process.env["X_SECRET_TOKEN"] = previousSecret;
  }
  const text = await readRecordText(repo);
  for (const marker of [PROMPT_MARKER, SECRET_MARKER, TEST_OUTPUT_MARKER]) {
    assert.equal(text.includes(marker), false, `the record does not contain ${marker}`);
  }
});

test("a measurement record that cannot be written leaves the build complete, with one warning and one event", { timeout: E2E_TEST_MS }, async () => {
  const repo = await tempGitRepo();
  const world = new FakeWorld();
  world.repo = repo;
  await mkdir(measurementsPath(repo, RUN_ID), { recursive: true });
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand(opts(repo), world.deps({ events }));
  assert.equal(report.ok, true, report.problems.join("; "));
  assert.equal(report.stage, "done");
  assert.equal(warningsAbout(report.warnings).length, 1);
  assert.equal(events.events.filter((e) => e.event === "measurements_write_failed").length, 1);
});

test("a write that always fails gives one warning and one event, and the build still completes", { timeout: E2E_TEST_MS }, async () => {
  const repo = await tempGitRepo();
  const world = new FakeWorld();
  world.repo = repo;
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand(opts(repo), world.deps({ events, measurements: { write: () => Promise.reject(new Error("disk full")) } }));
  assert.equal(report.ok, true, report.problems.join("; "));
  assert.equal(report.stage, "done");
  assert.equal(warningsAbout(report.warnings).length, 1);
  assert.match(warningsAbout(report.warnings)[0] ?? "", /disk full/);
  assert.equal(events.events.filter((e) => e.event === "measurements_write_failed").length, 1);
});

test("an existing valid record from an earlier session is kept and gains a session", { timeout: E2E_TEST_MS }, async () => {
  const repo = await tempGitRepo();
  const earlier = await MeasurementRecorder.open(repo, RUN_ID, "new");
  await earlier.setEnvironment({ platform: "win32", arch: "x64", node_version: "v22.0.0", git_version: null, osa_version: null, cpu_count: 1 });
  await earlier.startStage("intake");
  await earlier.flush();
  const before = await readRecord(repo);

  const world = new FakeWorld();
  world.repo = repo;
  const report = await runOsaCommand(opts(repo), world.deps());
  assert.equal(report.ok, true, report.problems.join("; "));
  const after = await readRecord(repo);
  assert.equal(after.sessions.length, 2);
  assert.equal(after.sessions[0]?.started_at, before.sessions[0]?.started_at);
  assert.equal(after.stages[0]?.started_at, before.stages[0]?.started_at);
  assert.ok(after.stages.length > before.stages.length);
});
