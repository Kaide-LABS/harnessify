// Light and legacy runs through runOsaCommand (PHASE_6_SPEC.md, carry-over 6): a light build's caps reach research and the spec and every phase is
// dispatched light; a run with no process-level.json resumes full; a carry-on of the Phase 5 paths (level, accepted risk) reaches the pipeline.

import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { MemoryEventSink } from "./events.ts";
import { fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { processLevelPath } from "./process-level.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaCommandOptions, OsaDeps, OsaRunReport } from "./pipeline.ts";

const RUN_ID = "66666666-6666-4666-8666-666666666666";

const LIGHT: ProcessAssessment = { level: "light", smallSize: true, easyToReverse: true, riskyAreas: [], declaredPaths: ["src/word-count.ts"], reason: "one small file" };

function lightPrd(): BabyPrd {
  return { ...samplePrd({ risky: false }), assumptions: [], processAssessment: LIGHT } as unknown as BabyPrd;
}

interface Seen {
  readonly phase: number;
  readonly process_level: string | undefined;
  readonly spec_path: string;
}

/** A build that succeeds without a provider: each phase writes the next phase's spec, the last writes BUILD_COMPLETE.md. Records each phase's run config. */
function fakeDispatch(repoDir: string, seen: Seen[]): NonNullable<OsaDeps["drive"]> {
  return {
    runDispatchFn: (async (rc: { spec_path: string; phase: number; is_final_phase: boolean; process_level?: string }) => {
      seen.push({ phase: rc.phase, process_level: rc.process_level, spec_path: rc.spec_path });
      const dir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
      await mkdir(`${repoDir}/${dir}`, { recursive: true });
      await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${dir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "x\n", "utf8");
      return { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };
    }) as never,
  };
}

function depsFor(model: ReturnType<typeof fakeModel>, events: MemoryEventSink, drive: NonNullable<OsaDeps["drive"]>): OsaDeps {
  return {
    events,
    io: { show: () => undefined, choose: () => Promise.resolve("cancel" as const), edit: () => Promise.resolve() },
    interactive: false,
    runId: RUN_ID,
    config: OsaConfig.parse({}),
    textCall: model.call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive,
  };
}

function base(repoDir: string, over: Partial<OsaCommandOptions>): OsaCommandOptions {
  return { prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: true, ...over };
}

test("a two-phase light run: research is capped, the spec is capped at the light phase limit, and every phase is dispatched light", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  const model = fakeModel({ prd: lightPrd() });
  const report: OsaRunReport = await runOsaCommand(base(repoDir, {}), depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, seen)));
  assert.equal(report.ok, true, JSON.stringify(report.problems));

  const researchPrompts = model.log.filter((l) => l.purpose.startsWith("research:")).map((l) => l.req.prompt);
  assert.ok(researchPrompts.length > 0, "research ran");
  assert.ok(researchPrompts.some((p) => p.includes("Cite at most 3 sources")), "the sources-per-target cap reaches the documentation items");
  assert.ok(model.log.some((l) => l.req.prompt.includes("at most 2 phases")), "the spec is asked for at most the light phase limit");

  assert.ok(seen.length >= 1, "the build dispatched phases");
  assert.ok(seen.every((s) => s.process_level === "light"), "every phase is dispatched at the light process level");
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string };
  assert.equal(record.level, "light");
});

test("a run with no process-level.json (a legacy run) carried on from its spec resumes full: no phase carries a process level", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel({ prd: samplePrd({ risky: false }) });
  const first = await runOsaCommand(base(repoDir, { build: false, stopAfterSpec: true }), depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, [])));
  assert.equal(first.ok, true, JSON.stringify(first.problems));
  await rm(processLevelPath(repoDir, RUN_ID));

  const seen: Seen[] = [];
  const carried = await runOsaCommand(
    base(repoDir, { fromDraft: true, fromSpec: true }),
    depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, seen)),
  );
  assert.ok(seen.length >= 1, `the carried-on build dispatched phases (${JSON.stringify(carried.problems)})`);
  assert.ok(seen.every((s) => s.process_level === undefined), "a legacy run is built with the full slot plan");
});

test("a light build carried on with level full keeps its classification and records the switch from the gate", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel({ prd: lightPrd() });
  const first = await runOsaCommand(base(repoDir, { build: false, stopAfterSpec: true }), depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, [])));
  assert.equal(first.ok, true, JSON.stringify(first.problems));

  const carried = await runOsaCommand(
    base(repoDir, { fromDraft: true, fromSpec: true, level: "full" }),
    depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, [])),
  );
  assert.equal(carried.ok, true, JSON.stringify(carried.problems));
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string; classified: string; source: string };
  assert.equal(record.level, "full");
  assert.equal(record.classified, "light");
  assert.equal(record.source, "gate");
});

test("a carry-on of a build with no recorded history is refused by the safety check, and it acknowledges nothing and invents no stop", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel({ prd: lightPrd() });
  const first = await runOsaCommand(base(repoDir, { build: false, stopAfterSpec: true }), depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, [])));
  assert.equal(first.ok, true, JSON.stringify(first.problems));
  const before = await readFile(processLevelPath(repoDir, RUN_ID), "utf8");

  const carried = await runOsaCommand(
    base(repoDir, { fromDraft: true, fromSpec: true, resumeBuild: true, acceptLightRisk: true, acceptLightRiskBy: "mcp" }),
    depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, [])),
  );
  assert.equal(carried.ok, false);
  assert.match(carried.problems.join(" "), /cannot be carried on safely/);
  assert.equal(await readFile(processLevelPath(repoDir, RUN_ID), "utf8"), before, "the decision record is unchanged");
});

function failingDispatch(): NonNullable<OsaDeps["drive"]> {
  return {
    runDispatchFn: (async () => ({ ok: false, exitCode: 1, turns: [], halt: null, problems: ["stopped for the test"], warnings: [] })) as never,
  };
}

test("a light build stopped at its first phase, then carried on with the flag and no recorded stop, warns and acknowledges nothing", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel({ prd: lightPrd() });
  const stopped = await runOsaCommand(base(repoDir, {}), depsFor(model, new MemoryEventSink(RUN_ID), failingDispatch()));
  assert.equal(stopped.ok, false, "the first build stopped");

  const carried = await runOsaCommand(
    base(repoDir, { fromDraft: true, fromSpec: true, resumeBuild: true, acceptLightRisk: true, acceptLightRiskBy: "mcp" }),
    depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, [])),
  );
  assert.ok(carried.warnings.some((w) => w.includes("accept_light_risk was not used")), JSON.stringify({ problems: carried.problems, warnings: carried.warnings }));
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { acknowledgement: unknown; risk_stop?: unknown };
  assert.equal(record.acknowledgement, null, "nothing was acknowledged");
  assert.equal(record.risk_stop, undefined, "no stop was invented");
});

test("a stopped light build carried on to full with resumeBuild records the switch from the gate and runs its phases", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel({ prd: lightPrd() });
  const stopped = await runOsaCommand(base(repoDir, {}), depsFor(model, new MemoryEventSink(RUN_ID), failingDispatch()));
  assert.equal(stopped.ok, false, "the first build stopped");

  const seen: Seen[] = [];
  const carried = await runOsaCommand(
    base(repoDir, { fromDraft: true, fromSpec: true, resumeBuild: true, level: "full" }),
    depsFor(model, new MemoryEventSink(RUN_ID), fakeDispatch(repoDir, seen)),
  );
  assert.equal(carried.ok, true, JSON.stringify(carried.problems));
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string; classified: string; source: string };
  assert.equal(record.level, "full");
  assert.equal(record.classified, "light");
  assert.equal(record.source, "gate");
  assert.ok(seen.length >= 1, "the carried-on build dispatched its phases");
});
