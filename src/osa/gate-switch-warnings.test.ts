// A level switched to light at the approval gate (PHASE_7_SPEC.md, carry-overs 2 and 3): with no declared paths the build says so once; a spec with more
// phases than the light limit is named once; with declared paths and a spec within the limit neither warning is given. The switch still builds light.

import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { test } from "node:test";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { MemoryEventSink } from "./events.ts";
import { FAKE_SPEC_REPLY, fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { processLevelPath } from "./process-level.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaCommandOptions, OsaDeps, OsaRunReport } from "./pipeline.ts";

const RUN_ID = "99999999-9999-4999-8999-999999999999";

const FULL_WITH_PATHS: ProcessAssessment = { level: "full", smallSize: false, easyToReverse: true, riskyAreas: [], declaredPaths: ["src/word-count.ts"], reason: "more than a small change" };

function prdWith(assessment: ProcessAssessment | null): BabyPrd {
  const base = samplePrd({ risky: false });
  return (assessment === null ? { ...base, assumptions: [] } : { ...base, assumptions: [], processAssessment: assessment }) as unknown as BabyPrd;
}

interface Seen {
  readonly phase: number;
  readonly process_level: string | undefined;
}

function fakeDispatch(repoDir: string, seen: Seen[]): NonNullable<OsaDeps["drive"]> {
  return {
    runDispatchFn: (async (rc: { spec_path: string; phase: number; is_final_phase: boolean; process_level?: string }) => {
      seen.push({ phase: rc.phase, process_level: rc.process_level });
      const dir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
      await mkdir(`${repoDir}/${dir}`, { recursive: true });
      await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${dir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "x\n", "utf8");
      return { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };
    }) as never,
  };
}

function depsFor(model: ReturnType<typeof fakeModel>, drive: NonNullable<OsaDeps["drive"]>, config: OsaConfig): OsaDeps {
  return {
    events: new MemoryEventSink(RUN_ID),
    io: { show: () => undefined, choose: () => Promise.resolve("cancel" as const), edit: () => Promise.resolve() },
    interactive: false,
    runId: RUN_ID,
    config,
    textCall: model.call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive,
  };
}

function base(repoDir: string, over: Partial<OsaCommandOptions>): OsaCommandOptions {
  return { prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: true, ...over };
}

/** A run stopped at the gate (its spec is written, nothing built), then carried on with the level switched to light at the gate. */
async function switchAtGate(prd: BabyPrd, spec: string | undefined, config: OsaConfig): Promise<{ report: OsaRunReport; seen: Seen[]; repoDir: string }> {
  const repoDir = await tempGitRepo();
  const model = fakeModel({ prd, ...(spec !== undefined ? { spec } : {}) });
  const first = await runOsaCommand(base(repoDir, { build: false, stopAfterSpec: true }), depsFor(model, fakeDispatch(repoDir, []), config));
  assert.equal(first.ok, true, JSON.stringify(first.problems));
  const seen: Seen[] = [];
  const report = await runOsaCommand(
    base(repoDir, { fromDraft: true, fromSpec: true, gateLevel: { level: "light", acceptLightRisk: true } }),
    depsFor(model, fakeDispatch(repoDir, seen), config),
  );
  return { report, seen, repoDir };
}

test("a gate switch to light with no declared paths warns once, and the build still runs light", async () => {
  const { report, seen, repoDir } = await switchAtGate(prdWith(null), undefined, OsaConfig.parse({}));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.warnings.filter((w) => /declares no paths/.test(w)).length, 1, JSON.stringify(report.warnings));
  assert.ok(seen.length >= 1 && seen.every((s) => s.process_level === "light"), "every phase is dispatched light");
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string; source: string };
  assert.equal(record.level, "light");
  assert.equal(record.source, "gate");
});

test("a gate switch to light with declared paths gives no no-paths warning", async () => {
  const { report, seen } = await switchAtGate(prdWith(FULL_WITH_PATHS), undefined, OsaConfig.parse({}));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.warnings.some((w) => /declares no paths/.test(w)), false, JSON.stringify(report.warnings));
  assert.ok(seen.length >= 1 && seen.every((s) => s.process_level === "light"));
});

test("a gate switch to light for a three-phase spec, over the light limit of two, warns once and dispatches three light phases", async () => {
  const threePhases = FAKE_SPEC_REPLY.replace("=== TOTAL_PHASES ===\n2", "=== TOTAL_PHASES ===\n3");
  const { report, seen } = await switchAtGate(prdWith(FULL_WITH_PATHS), threePhases, OsaConfig.parse({}));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.warnings.filter((w) => /more than the light limit of 2/.test(w)).length, 1, JSON.stringify(report.warnings));
  assert.equal(seen.length, 3, "three phases were dispatched");
  assert.ok(seen.every((s) => s.process_level === "light"));
});
