// A carried-on build's risky-area stop (PHASE_6_SPEC.md, carry-overs 2 and 3): the recorded stop is accepted only for its own phase and its own
// paths, every later check stays strict, a carry-on with the flag but no stop acknowledges nothing, and a carried-to-full resumed light phase is
// still checked unless it is the phase that stopped.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PhaseRiskCheck, PhaseRiskCheckResult } from "../dispatch/risk-check-types.ts";
import { ProcessLevelRecord, processLevelPath, readProcessLevel, writeProcessLevel } from "./process-level.ts";
import { guardedRiskCheck, RISK_PATH_SIGNAL_PREFIX } from "./light-risk-check.ts";

const RUN = "99999999-1111-4222-8333-444444444444";

function fakeInner(results: Record<number, PhaseRiskCheckResult>): PhaseRiskCheck & { readonly calls: number[] } {
  const calls: number[] = [];
  return {
    calls,
    async check({ phase }) {
      calls.push(phase);
      return results[phase] ?? { ok: true };
    },
  };
}

function failing(paths: string[]): PhaseRiskCheckResult {
  return { ok: false, paths, problem: `risky: ${paths.join(", ")}` };
}

async function seedRecord(repoDir: string, over: Partial<ProcessLevelRecord> = {}): Promise<void> {
  const record: ProcessLevelRecord = {
    schema_version: 1,
    run_id: RUN,
    classified: "light",
    level: "light",
    source: "classifier",
    reasons: [],
    signals: [],
    acknowledgement: null,
    limits: { maxResearchItems: 3, maxDocsTargets: 3, maxSourcesPerTarget: 3, maxPhases: 2, maxCriteria: 10, maxInScope: 6 },
    declared_paths: ["src/**"],
    decided_at: "2026-01-01T00:00:00.000Z",
    ...over,
  };
  await writeProcessLevel(repoDir, record);
}

async function freshRepo(): Promise<string> {
  return mkdtemp(join(tmpdir(), "osa-risk-guard-"));
}

test("an accepted stop covers exactly its paths for its phase, and a later phase with a new risky path stops again", async () => {
  const repoDir = await freshRepo();
  await seedRecord(repoDir, { risk_stop: { phase: 1, paths: ["migrations/001.sql"], at: "2026-01-01T00:00:01.000Z" } });
  const inner = fakeInner({ 1: failing(["migrations/001.sql"]), 2: failing(["package.json"]) });
  const check = guardedRiskCheck({ inner, repoDir, runId: RUN, stop: { phase: 1, paths: ["migrations/001.sql"], at: "x" }, accept: true, skipStopPhase: false, by: "mcp" });

  assert.deepEqual(await check.check({ phase: 1, baseSha: "a", headSha: "b" }), { ok: true });
  const afterAccept = await readProcessLevel(repoDir, RUN);
  assert.ok(afterAccept.kind === "ok" && afterAccept.record.risk_stop === undefined, "the stop is cleared once accepted");
  assert.ok(afterAccept.kind === "ok" && afterAccept.record.acknowledgement?.signals.includes(`${RISK_PATH_SIGNAL_PREFIX}migrations/001.sql`), "the accepted path is recorded");

  const second = await check.check({ phase: 2, baseSha: "b", headSha: "c" });
  assert.equal(second.ok, false, "a later phase's new risky path is not accepted by the earlier stop");
  const stopped = await readProcessLevel(repoDir, RUN);
  assert.ok(stopped.kind === "ok" && stopped.record.risk_stop?.phase === 2, "the new stop is recorded for phase 2");
  assert.deepEqual(inner.calls, [1, 2]);
});

test("an accepted stop does not cover a new path on the same phase", async () => {
  const repoDir = await freshRepo();
  await seedRecord(repoDir, { risk_stop: { phase: 1, paths: ["migrations/001.sql"], at: "t" } });
  const inner = fakeInner({ 1: failing(["migrations/001.sql", "package.json"]) });
  const check = guardedRiskCheck({ inner, repoDir, runId: RUN, stop: { phase: 1, paths: ["migrations/001.sql"], at: "t" }, accept: true, skipStopPhase: false, by: "mcp" });
  const result = await check.check({ phase: 1, baseSha: "a", headSha: "b" });
  assert.equal(result.ok, false, "a path the person did not see stops the phase again");
});

test("a carry-on with the flag but no recorded stop acknowledges nothing", async () => {
  const repoDir = await freshRepo();
  await seedRecord(repoDir);
  const inner = fakeInner({ 1: failing(["package.json"]) });
  const check = guardedRiskCheck({ inner, repoDir, runId: RUN, stop: null, accept: true, skipStopPhase: false, by: "flag" });
  assert.equal((await check.check({ phase: 1, baseSha: "a", headSha: "b" })).ok, false);
  const read = await readProcessLevel(repoDir, RUN);
  assert.ok(read.kind === "ok" && read.record.acknowledgement === null, "nothing was acknowledged");
  assert.ok(read.kind === "ok" && read.record.risk_stop?.phase === 1, "the stop is recorded for the person to resolve");
});

test("carried on to full: the recorded stop's phase is not checked again, and the resumed light phase that did not stop is still checked", async () => {
  const repoDir = await freshRepo();
  await seedRecord(repoDir, { risk_stop: { phase: 1, paths: ["package.json"], at: "t" } });
  const inner = fakeInner({ 2: failing(["package.json"]) });
  const check = guardedRiskCheck({ inner, repoDir, runId: RUN, stop: { phase: 1, paths: ["package.json"], at: "t" }, accept: false, skipStopPhase: true, by: "flag" });

  assert.deepEqual(await check.check({ phase: 1, baseSha: "a", headSha: "b" }), { ok: true });
  assert.deepEqual(inner.calls, [], "the stopped phase was not checked");
  assert.equal((await check.check({ phase: 2, baseSha: "b", headSha: "c" })).ok, false, "a light phase that did not stop is still checked");
  assert.deepEqual(inner.calls, [2]);
});

test("the pending stop is consumed once: a second check of the same phase is strict", async () => {
  const repoDir = await freshRepo();
  await seedRecord(repoDir, { risk_stop: { phase: 1, paths: ["package.json"], at: "t" } });
  const inner = fakeInner({ 1: failing(["package.json"]) });
  const check = guardedRiskCheck({ inner, repoDir, runId: RUN, stop: { phase: 1, paths: ["package.json"], at: "t" }, accept: true, skipStopPhase: false, by: "mcp" });
  assert.equal((await check.check({ phase: 1, baseSha: "a", headSha: "b" })).ok, true);
  assert.equal((await check.check({ phase: 1, baseSha: "a", headSha: "b" })).ok, false, "after the stop was accepted, a new failure stops again");
});

test("a Phase 5 record without declared_paths or risk_stop still parses", () => {
  const phase5 = {
    schema_version: 1,
    run_id: RUN,
    classified: "light",
    level: "light",
    source: "classifier",
    reasons: [],
    signals: [],
    acknowledgement: null,
    limits: null,
    decided_at: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(ProcessLevelRecord.safeParse(phase5).success, true);
});

test("the stop is written to process-level.json in the run's own folder", async () => {
  const repoDir = await freshRepo();
  await seedRecord(repoDir);
  const check = guardedRiskCheck({ inner: fakeInner({ 3: failing(["secret.env"]) }), repoDir, runId: RUN, stop: null, accept: false, skipStopPhase: false, by: "flag" });
  await check.check({ phase: 3, baseSha: "a", headSha: "b" });
  const onDisk = JSON.parse(await readFile(processLevelPath(repoDir, RUN), "utf8")) as { risk_stop: { phase: number; paths: string[] } };
  assert.equal(onDisk.risk_stop.phase, 3);
  assert.deepEqual(onDisk.risk_stop.paths, ["secret.env"]);
});
