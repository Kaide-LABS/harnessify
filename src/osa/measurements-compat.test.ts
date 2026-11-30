// Backward-compatible reading of the measurement record (a literal Phase 1 record, kept for every later schema change), starting_commit,
// and the suite-run rule that only the stale flag may change once an entry is stored.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { measurementsPath } from "../util/paths.ts";
import { MeasurementRecord, MeasurementRecorder, NOT_OBSERVABLE } from "./measurements.ts";

const RUN_ID = "88888888-8888-4888-8888-888888888888";
const PHASE_RUN_ID = "99999999-9999-4999-8999-999999999999";
const HEX = "b".repeat(40);
const T0 = "2026-01-01T00:00:00.000Z";
const T1 = "2026-01-01T00:00:05.000Z";

async function tempRepo(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "osa-measure-compat-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

// Exactly the shape Phase 1 writes: no starting_commit, one stage, one phase, no turns.
function phase1Record(): Record<string, unknown> {
  return {
    schema_version: 1,
    osa_run_id: RUN_ID,
    created_at: T0,
    updated_at: T1,
    sessions: [{ started_at: T0, kind: "new" }],
    environment: null,
    seats: null,
    osa_process: { level: "full", per_phase_full_suite: false, parallel_parts: false },
    stages: [{ stage: "intake", started_at: T0, ended_at: T1, wall_ms: 5000, outcome: "ok" }],
    phases: [
      {
        phase: 1,
        phase_run_id: PHASE_RUN_ID,
        resumed: false,
        started_at: T0,
        dispatch_ended_at: null,
        dispatch_wall_ms: null,
        ended_at: null,
        wall_ms: null,
        ok: null,
        exit_code: null,
      },
    ],
    turns: [],
    osa_suite_runs: [],
    agent_test_reports: [],
    agent_reported_test_runs: [],
    not_observable: [...NOT_OBSERVABLE],
  };
}

test("R5: a Phase 1 record opens without disabling the recorder, gains a session, keeps every earlier stage and phase, and takes starting_commit", async (t) => {
  const repo = await tempRepo(t);
  await mkdir(join(repo, ".osa", "runs", RUN_ID), { recursive: true });
  await writeFile(measurementsPath(repo, RUN_ID), `${JSON.stringify(phase1Record(), null, 2)}\n`, "utf8");

  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "resume_build", { now: () => new Date(T1) });
  assert.equal(recorder.disabled, false);
  await recorder.setStartingCommit(HEX);
  await recorder.flush();

  const record = MeasurementRecord.parse(JSON.parse(await readFile(measurementsPath(repo, RUN_ID), "utf8")));
  assert.equal(record.starting_commit, HEX);
  assert.equal(record.sessions.length, 2);
  assert.equal(record.sessions[1]?.kind, "resume_build");
  assert.equal(record.stages[0]?.stage, "intake");
  assert.equal(record.phases[0]?.phase_run_id, PHASE_RUN_ID);
});

test("starting_commit is set only once, and a value that is not a full commit id is refused", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: () => new Date(T0) });
  await recorder.setStartingCommit(HEX);
  await recorder.setStartingCommit("c".repeat(40));
  await recorder.flush();
  assert.equal((await readRecord(repo)).starting_commit, HEX);

  const fresh = await tempRepo(t);
  const invalid = await MeasurementRecorder.open(fresh, RUN_ID, "new", { now: () => new Date(T0) });
  await invalid.setStartingCommit("not-a-commit");
  await invalid.flush();
  assert.notEqual(invalid.lastError, null);
  await assert.rejects(readFile(measurementsPath(fresh, RUN_ID), "utf8"));
});

test("the baseline stage is a recorded stage name", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: () => new Date(T0) });
  await recorder.startStage("baseline");
  await recorder.endStage("baseline", "ok");
  await recorder.flush();
  assert.equal((await readRecord(repo)).stages[0]?.stage, "baseline");
});

test("R4: changing tested_commit, duration_ms, kind or phase of a stored suite run is rejected and the stored entry stays unchanged", async (t) => {
  const repo = await tempRepo(t);
  const recorder = await MeasurementRecorder.open(repo, RUN_ID, "new", { now: () => new Date(T0) });
  const entry = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    kind: "phase" as const,
    phase: 1,
    phase_run_id: PHASE_RUN_ID,
    tested_commit: HEX,
    result: "passed" as const,
    duration_ms: 1200,
    started_at: T0,
    stale: false,
  };
  await recorder.recordSuiteRun(entry);
  await recorder.flush();
  const before = await readFile(measurementsPath(repo, RUN_ID), "utf8");

  const changes = [{ tested_commit: "c".repeat(40) }, { duration_ms: 9999 }, { kind: "baseline" as const }, { phase: 2 }];
  for (const change of changes) {
    await recorder.recordSuiteRun({ ...entry, ...change });
    await recorder.flush();
    assert.ok(recorder.lastError?.includes("already has different data"), JSON.stringify(change));
  }
  assert.equal(await readFile(measurementsPath(repo, RUN_ID), "utf8"), before);
});

async function readRecord(repo: string): Promise<MeasurementRecord> {
  return MeasurementRecord.parse(JSON.parse(await readFile(measurementsPath(repo, RUN_ID), "utf8")));
}
