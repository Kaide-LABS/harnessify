// Unit tests for the measurement record: fresh and resumed recorders, fail-soft writes, span timing, ledger turns,
// agent self-reports and OSA suite-run entries. Temporary directories and an injected clock; no git, no providers.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TurnLedgerEntry } from "../dispatch/turn-ledger.ts";
import { writeDurably } from "../dispatch/turn-ledger.ts";
import { measurementsPath } from "../util/paths.ts";
import {
  MeasurementRecord,
  MeasurementRecorder,
  NOT_OBSERVABLE,
  parseAgentTestReport,
  readAgentTestReport,
  turnsFromLedger,
} from "./measurements.ts";

const RUN_ID = "22222222-2222-4222-8222-222222222222";
const PHASE_RUN_ID = "33333333-3333-4333-8333-333333333333";
const HEX = "a".repeat(40);
const T0 = "2026-01-01T00:00:00.000Z";

function clock(startIso: string): { now: () => Date; advance: (ms: number) => void } {
  let t = Date.parse(startIso);
  return {
    now: () => new Date(t),
    advance: (ms) => {
      t += ms;
    },
  };
}

async function tempRepo(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "osa-measurements-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function readRecord(repoDir: string): Promise<MeasurementRecord> {
  return MeasurementRecord.parse(JSON.parse(await readFile(measurementsPath(repoDir, RUN_ID), "utf8")));
}

function ledgerEntry(overrides: Partial<TurnLedgerEntry> = {}): TurnLedgerEntry {
  return {
    phase: 1,
    phase_run_id: PHASE_RUN_ID,
    turn_index: 0,
    slot_index: 0,
    archetype: "executor",
    provider: "claude-code",
    session: { support: "none", id: null, mode: "none" },
    state: "completed",
    head_before: HEX,
    head_after: HEX,
    commits: [],
    handoff_path: ".osa/runs/x/handoff/1/000-executor-claude-code.json",
    failure_kind: null,
    started_at: "2026-01-01T00:00:00.000Z",
    ended_at: "2026-01-01T00:00:02.500Z",
    ...overrides,
  };
}

const ENVIRONMENT = { platform: "win32", arch: "x64", node_version: "22.0.0", git_version: "git version 2.45.0", osa_version: "0.5.0", cpu_count: 8 };

test("a fresh recorder writes nothing until the first mutating call", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  assert.equal(recorder.disabled, false);
  await assert.rejects(readFile(measurementsPath(repo, RUN_ID), "utf8"));

  await recorder.setEnvironment(ENVIRONMENT);
  const record = await readRecord(repo);
  assert.equal(record.schema_version, 1);
  assert.equal(record.sessions.length, 1);
  assert.equal(record.sessions[0]?.kind, "new");
  assert.deepEqual(record.not_observable, [...NOT_OBSERVABLE]);
  assert.deepEqual(record.osa_process, { level: "full", per_phase_full_suite: false, parallel_parts: false });
});

test("reopening an existing valid record appends a session and keeps earlier data", async (t) => {
  const repo = await tempRepo(t);
  const first = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  await first.startStage("intake");
  await first.syncTurns([ledgerEntry()]);
  await first.flush();

  const second = await MeasurementRecorder.open(repo, RUN_ID, "resume_build", { now: clock("2026-01-02T00:00:00.000Z").now });
  await second.startStage("build");
  const record = await readRecord(repo);
  assert.equal(record.sessions.length, 2);
  assert.equal(record.sessions[1]?.kind, "resume_build");
  assert.deepEqual(
    record.stages.map((s) => s.stage),
    ["intake", "build"],
  );
  assert.equal(record.turns.length, 1);
});

test("an unparseable or wrong-shaped existing record disables the recorder and is left unchanged", async (t) => {
  for (const [label, content] of [
    ["invalid JSON", "{not json"],
    ["wrong shape", JSON.stringify({ schema_version: 1 })],
  ] as const) {
    const repo = await tempRepo(t);
    const path = measurementsPath(repo, RUN_ID);
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, content, "utf8");
    const before = await readFile(path);
    const messages: string[] = [];
    const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { onFailure: (m) => messages.push(m), write: () => Promise.reject(new Error("must not write")) });
    assert.equal(recorder.disabled, true, label);
    assert.equal(messages.length, 1, label);
    await recorder.setEnvironment(ENVIRONMENT);
    await recorder.startStage("intake");
    await recorder.syncTurns([ledgerEntry()]);
    await recorder.flush();
    assert.deepEqual(await readFile(path), before, label);
  }
});

test("a write that always fails never rejects, reports once, and recovers with the full record", async (t) => {
  const repo = await tempRepo(t);
  let failing = true;
  const messages: string[] = [];
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", {
    now: clock(T0).now,
    onFailure: (m) => messages.push(m),
    write: async (path, content) => {
      if (failing) throw new Error("disk full");
      await writeDurably(path, content);
    },
  });
  await recorder.setEnvironment(ENVIRONMENT);
  await recorder.setSeats({ executor_providers: ["claude-code", "codex-cli"], seat_models: [null, null], builder_model: null, reviewer_model: null });
  await recorder.startStage("intake");
  await recorder.endStage("intake", "ok");
  await recorder.syncTurns([ledgerEntry()]);
  assert.equal(messages.length, 1);
  assert.match(recorder.lastError ?? "", /disk full/);

  failing = false;
  await recorder.startStage("spec");
  const record = await readRecord(repo);
  assert.deepEqual(record.environment, ENVIRONMENT);
  assert.equal(record.stages.length, 2);
  assert.equal(record.turns.length, 1);
});

test("stage spans give exact wall times, and endStage without an open span changes nothing", async (t) => {
  const repo = await tempRepo(t);
  const clk = clock(T0);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clk.now });
  await recorder.startStage("intake");
  clk.advance(1500);
  await recorder.endStage("intake", "ok");
  await recorder.startStage("research");
  await recorder.startStage("spec");
  clk.advance(700);
  await recorder.endStage("research", "stopped");
  await recorder.endStage("summary", "ok");
  await recorder.flush();

  const stages = (await readRecord(repo)).stages;
  assert.equal(stages.length, 3);
  assert.equal(stages[0]?.wall_ms, 1500);
  assert.equal(stages[0]?.outcome, "ok");
  assert.equal(stages[1]?.wall_ms, 700);
  assert.equal(stages[1]?.outcome, "stopped");
  assert.equal(stages[2]?.ended_at, null);
});

test("phase spans record dispatch and whole-phase wall times, and a second start appends a span", async (t) => {
  const repo = await tempRepo(t);
  const clk = clock(T0);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clk.now });
  await recorder.startPhase(1, PHASE_RUN_ID, true);
  clk.advance(4000);
  await recorder.phaseDispatchEnded(1, PHASE_RUN_ID, true, 0);
  clk.advance(1000);
  await recorder.endPhase(1, PHASE_RUN_ID);
  await recorder.startPhase(1, PHASE_RUN_ID, false);
  await recorder.flush();

  const phases = (await readRecord(repo)).phases;
  assert.equal(phases.length, 2);
  assert.equal(phases[0]?.resumed, true);
  assert.equal(phases[0]?.dispatch_wall_ms, 4000);
  assert.equal(phases[0]?.wall_ms, 5000);
  assert.equal(phases[0]?.ok, true);
  assert.equal(phases[0]?.exit_code, 0);
  assert.equal(phases[1]?.ended_at, null);
});

test("turnsFromLedger gives exact wall times, copies only the allowed fields, and syncing twice adds no duplicates", async (t) => {
  const turns = turnsFromLedger([ledgerEntry(), ledgerEntry({ turn_index: 1, ended_at: null, state: "started" })]);
  assert.equal(turns[0]?.wall_ms, 2500);
  assert.equal(turns[1]?.wall_ms, null);
  for (const turn of turns) {
    assert.equal("handoff_path" in turn, false);
    assert.equal("session" in turn, false);
  }

  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  const entries = [ledgerEntry(), ledgerEntry({ turn_index: 1 })];
  await recorder.syncTurns(entries);
  await recorder.syncTurns(entries);
  assert.equal((await readRecord(repo)).turns.length, 2);
});

test("an unparseable or backwards ledger timestamp is stored with null wall time and does not poison later writes", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  await recorder.syncTurns([
    ledgerEntry({ started_at: "not-a-date" }),
    ledgerEntry({ turn_index: 1, started_at: "2026-01-01T00:00:05.000Z", ended_at: "2026-01-01T00:00:01.000Z" }),
    ledgerEntry({ turn_index: 2 }),
  ]);
  await recorder.setEnvironment(ENVIRONMENT);
  await recorder.flush();

  const record = await readRecord(repo);
  assert.equal(record.environment?.platform, "win32");
  assert.deepEqual(
    record.turns.map((turn) => turn.wall_ms),
    [null, null, 2500],
  );
});

test("an unknown ledger failure kind is stored as null", () => {
  const [turn] = turnsFromLedger([ledgerEntry({ state: "failed", failure_kind: "could not parse secret sk-abc123 from the provider" })]);
  assert.equal(turn?.failure_kind, null);
  assert.equal(JSON.stringify(turn).includes("sk-abc123"), false);
});

test("parseAgentTestReport keeps only enum and number values", () => {
  const valid = parseAgentTestReport(JSON.stringify({ test_runs: [{ scope: "targeted", result: "passed", duration_seconds: 12 }] }));
  assert.deepEqual(valid, { status: "present", runs: [{ scope: "targeted", result: "passed", duration_ms: 12000 }] });

  const unknown = parseAgentTestReport(JSON.stringify({ test_runs: [{ scope: "weird", result: "maybe", duration_seconds: 1 }] }));
  assert.deepEqual(unknown.runs, [{ scope: "unknown", result: "unknown", duration_ms: 1000 }]);

  const markers = parseAgentTestReport(
    JSON.stringify({ test_runs: [{ scope: "full", result: "failed", duration_seconds: 2, command: "MARKER_CMD", output: "MARKER_OUT" }] }),
  );
  assert.equal(JSON.stringify(markers).includes("MARKER"), false);

  assert.equal(parseAgentTestReport("not json").status, "unreadable");
  assert.equal(parseAgentTestReport(" ".repeat(65_537)).status, "unreadable");
  assert.equal(parseAgentTestReport(JSON.stringify({ other: 1 })).status, "unreadable");

  const many = parseAgentTestReport(JSON.stringify({ test_runs: Array.from({ length: 60 }, () => ({ scope: "full", result: "passed", duration_seconds: 1 })) }));
  assert.equal(many.runs.length, 50);

  const durations = parseAgentTestReport(
    JSON.stringify({
      test_runs: [
        { scope: "full", result: "passed", duration_seconds: -1 },
        { scope: "full", result: "passed", duration_seconds: 86_401 },
        { scope: "full", result: "passed", duration_seconds: null },
      ],
    }),
  );
  assert.deepEqual(
    durations.runs.map((run) => run.duration_ms),
    [null, null, null],
  );
});

test("readAgentTestReport returns absent for a missing path and unreadable for a directory or an oversized file", async (t) => {
  const repo = await tempRepo(t);
  assert.equal((await readAgentTestReport(join(repo, "missing.json"))).status, "absent");

  const dir = join(repo, "a-directory");
  await mkdir(dir);
  assert.equal((await readAgentTestReport(dir)).status, "unreadable");

  const big = join(repo, "big.json");
  await writeFile(big, " ".repeat(1_100_000), "utf8");
  assert.equal((await readAgentTestReport(big)).status, "unreadable");

  const target = join(repo, "target.json");
  await writeFile(target, JSON.stringify({ test_runs: [] }), "utf8");
  const link = join(repo, "link.json");
  try {
    await symlink(target, link);
  } catch {
    return;
  }
  assert.equal((await readAgentTestReport(link)).status, "unreadable");
});

test("recordAgentReport labels every run as agent-reported and replaces a turn's runs on upsert", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  const parsed = parseAgentTestReport(
    JSON.stringify({ test_runs: [{ scope: "targeted", result: "passed", duration_seconds: 3 }, { scope: "full", result: "failed", duration_seconds: 9 }] }),
  );
  await recorder.recordAgentReport(1, PHASE_RUN_ID, 0, parsed);
  await recorder.recordAgentReport(1, PHASE_RUN_ID, 0, parsed);
  await recorder.recordAgentReport(1, PHASE_RUN_ID, 1, { status: "absent", runs: [] });
  const record = await readRecord(repo);
  assert.equal(record.agent_reported_test_runs.length, 2);
  assert.ok(record.agent_reported_test_runs.every((run) => run.source === "agent-reported"));
  assert.deepEqual(
    record.agent_test_reports.map((r) => [r.turn_index, r.status]),
    [
      [0, "present"],
      [1, "absent"],
    ],
  );
});

test("recordSuiteRun labels entries as osa, updates only the stale flag, and rejects invalid or changed entries", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  const base = { id: "suite-1", kind: "phase" as const, phase: 1, phase_run_id: PHASE_RUN_ID, tested_commit: HEX, result: "passed" as const, duration_ms: 5000, started_at: T0, stale: false };
  await recorder.recordSuiteRun(base);
  await recorder.recordSuiteRun({ ...base, stale: true });
  await recorder.recordSuiteRun({ ...base, result: "failed" });
  await recorder.recordSuiteRun({ ...base, id: "suite-2", tested_commit: null });
  await recorder.flush();

  assert.match(recorder.lastError ?? "", /suite-2|tested_commit|passed|malformed/);
  const runs = (await readRecord(repo)).osa_suite_runs;
  assert.equal(runs.length, 1);
  assert.equal(runs[0]?.source, "osa");
  assert.equal(runs[0]?.stale, true);
  assert.equal(runs[0]?.result, "passed");
});

test("ten concurrent mutating calls all end up in the final file", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  await Promise.all(Array.from({ length: 10 }, (_, i) => recorder.startPhase(i + 1, PHASE_RUN_ID, false)));
  await recorder.flush();
  assert.equal((await readRecord(repo)).phases.length, 10);
});

test("a phase's spec size is replaced by the newest size, and spec text never reaches the record", async (t) => {
  const repo = await tempRepo(t);
  const marker = "MARKER-SPEC-TEXT-7f3a9c";
  const specText = `# Phase 2\n${marker}\n${"x".repeat(400)}\n`;
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  await recorder.recordSpecSize(1, 1000);
  await recorder.recordSpecSize(2, 500);
  await recorder.recordSpecSize(2, Buffer.byteLength(specText));
  await recorder.flush();
  const record = await readRecord(repo);
  assert.deepEqual(record.spec_sizes, [
    { phase: 1, bytes: 1000 },
    { phase: 2, bytes: Buffer.byteLength(specText) },
  ]);
  assert.equal((await readFile(measurementsPath(repo, RUN_ID), "utf8")).includes(marker), false);
});

test("the process level is recorded in measurements.json with its level, classification and source", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: clock(T0).now });
  await recorder.setProcessLevel({ level: "light", classified: "light", source: "classifier" });
  await recorder.flush();
  const record = await readRecord(repo);
  assert.deepEqual(record.process_level, { level: "light", classified: "light", source: "classifier" });
});
