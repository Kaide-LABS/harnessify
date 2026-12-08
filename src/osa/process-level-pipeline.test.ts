// Process level through the pipeline: the decision after intake, the override and acknowledgement rules, and the approval lines.

import { test } from "node:test";
import assert from "node:assert/strict";
import { access, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { UsageError } from "../domain/errors.ts";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { MemoryEventSink } from "./events.ts";
import { fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { processLevelPath } from "./process-level.ts";
import { resumeStatePath } from "./resume-state.ts";
import { specGateRecordPath, writeSpecGate } from "./spec-gate.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaCommandOptions, OsaDeps } from "./pipeline.ts";

const RUN_ID = "88888888-8888-4888-8888-888888888888";

const LIGHT: ProcessAssessment = {
  level: "light",
  smallSize: true,
  easyToReverse: true,
  riskyAreas: [],
  declaredPaths: ["src/word-count.ts"],
  reason: "one small file",
};

/** The intake reply for a request that earns light: no risky assumption, narrow, and the assessment says so. */
function lightReply(over: Partial<BabyPrd> = {}, assessment: ProcessAssessment | null = LIGHT): BabyPrd {
  const reply = { ...samplePrd(), assumptions: [], ...over, ...(assessment !== null ? { processAssessment: assessment } : {}) };
  return reply as unknown as BabyPrd;
}

function deps(events: MemoryEventSink, model: ReturnType<typeof fakeModel>): OsaDeps {
  return {
    events,
    io: { show: () => undefined, choose: () => Promise.resolve("cancel" as const), edit: () => Promise.resolve() },
    interactive: false,
    runId: RUN_ID,
    config: defaultOsaConfig(),
    textCall: model.call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive: { runDispatchFn: () => Promise.reject(new Error("this test must not reach the build stage")) },
  };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function run(repoDir: string, over: Partial<OsaCommandOptions>, model: ReturnType<typeof fakeModel>, events: MemoryEventSink) {
  return runOsaCommand({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: false, stopAfterSpec: true, ...over }, deps(events, model));
}

test("a request that earns light is decided as light, with its evidence recorded and shown", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply() });
  const report = await run(repoDir, {}, model, events);
  assert.equal(report.ok, true);
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string; classified: string; source: string; acknowledgement: unknown };
  assert.equal(record.level, "light");
  assert.equal(record.classified, "light");
  assert.equal(record.source, "classifier");
  assert.equal(record.acknowledgement, null);
  assert.ok(report.tldr?.includes("**Process level:** light (classifier)"), "the approval lines carry the level");
  assert.ok(events.events.some((e) => e.event === "process_level_decided"));
});

const HARD_ASSESSMENT: ProcessAssessment = { ...LIGHT, declaredPaths: [".github/workflows/ci.yml"] };
const RISKY_ASSESSMENT: ProcessAssessment = { ...LIGHT, declaredPaths: ["src/osa/pipeline.ts"] };

async function readRecord(repoDir: string): Promise<{ level: string; classified: string; source: string; acknowledgement: { by: string; signals: string[] } | null; risk_notes?: string[]; light_refused?: { message: string; hard: boolean } }> {
  return JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as Awaited<ReturnType<typeof readRecord>>;
}

test("a [risky]-tagged assumption alone no longer stops a light run: it only needs the person's attention (MM6)", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({ assumptions: [{ text: "Keeps a lock file", risk: "risky" }] }) });
  const report = await run(repoDir, { level: "light" }, model, events);
  assert.equal(report.ok, true);
  const record = await readRecord(repoDir);
  assert.equal(record.level, "light");
  assert.equal(record.classified, "light");
  assert.equal(record.acknowledgement, null);
});

test("warn (default): --level light over risky declared paths continues, shows the reasons at the confirmation, and approving accepts the risk (MM1)", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, RISKY_ASSESSMENT) });
  const report = await run(repoDir, { level: "light" }, model, events);
  assert.equal(report.ok, true);
  assert.equal(report.light_risk, undefined, "nothing was refused");
  const record = await readRecord(repoDir);
  assert.equal(record.level, "light");
  assert.equal(record.classified, "full", "the classification itself is unchanged");
  assert.equal(record.acknowledgement?.by, "plan");
  assert.ok(record.risk_notes?.some((n) => /risky area/.test(n)));
  assert.ok(report.tldr?.some((l) => l.startsWith("**Risk to confirm")), "the single confirmation shows the reasons");
});

test("level.lightRisk refuse keeps the earlier behaviour, but the finished plan is kept and returned, not thrown away (MM4, MM5)", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, RISKY_ASSESSMENT) });
  const refuseDeps = { ...deps(events, model), config: { ...defaultOsaConfig(), level: { ...defaultOsaConfig().level, lightRisk: "refuse" as const } } };
  const report = await runOsaCommand({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: false, stopAfterSpec: true, level: "light" }, refuseDeps);
  assert.equal(report.ok, false);
  assert.equal(report.light_risk?.refused, true);
  assert.match(report.problems.join(" "), /flagged as risky/);
  assert.match(report.problems.join(" "), /--accept-light-risk/);
  assert.ok(report.prd_path !== null && (await exists(join(repoDir, report.prd_path))), "the plan file is kept");
  const record = await readRecord(repoDir);
  assert.equal(record.level, "full", "nothing is recorded as light");
  assert.ok(record.light_refused !== undefined);
  assert.equal(model.log.filter((l) => l.purpose.startsWith("research:")).length, 0, "no research call was made");
});

test("the hard list is refused with the plan kept; in plan-only mode the plan comes back ok with the risk note (MM1, MM5)", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, HARD_ASSESSMENT) });
  const report = await run(repoDir, { level: "light", stopAfterPlan: true }, model, events);
  assert.equal(report.ok, true, "the plan is returned, not an error");
  assert.equal(report.light_risk?.refused, true);
  assert.equal(report.light_risk?.hard, true);
  assert.ok(report.light_risk?.reasons.some((r) => /CI or release/.test(r)));
  assert.ok(report.warnings.some((w) => /hard list/.test(w)));
  const record = await readRecord(repoDir);
  assert.equal(record.level, "full");
  assert.equal(record.light_refused?.hard, true);
});

test("the hard list with --accept-light-risk continues as light and records the acknowledgement by flag (the flag still works)", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, HARD_ASSESSMENT) });
  const report = await run(repoDir, { level: "light", acceptLightRisk: true, acceptLightRiskBy: "flag" }, model, events);
  assert.equal(report.ok, true);
  const record = await readRecord(repoDir);
  assert.equal(record.level, "light");
  assert.equal(record.classified, "full");
  assert.equal(record.source, "flag");
  assert.equal(record.acknowledgement?.by, "flag");
  assert.ok(record.acknowledgement?.signals.includes("hard_ci"));
  assert.ok(report.tldr?.some((l) => l.startsWith("**Acknowledgement:**")));
});

test("an interactive person is asked once; yes continues the same plan as light (MM5, CLI)", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, HARD_ASSESSMENT) });
  const asked: string[] = [];
  const nudgeIo = { show: () => undefined, ask: (q: string) => { asked.push(q); return Promise.resolve("y"); } };
  const report = await runOsaCommand({ prompt: "make me a word counter", files: [], repoDir, yes: false, json: false, build: false, stopAfterSpec: true, level: "light" }, { ...deps(events, model), interactive: true, nudgeIo });
  assert.equal(asked.length, 1, "one confirmation");
  assert.equal(report.light_risk, undefined);
  const record = await readRecord(repoDir);
  assert.equal(record.level, "light");
  assert.equal(record.acknowledgement?.by, "plan");
});

test("--level full over a light classification needs nothing and is recorded with its source", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply() });
  const report = await run(repoDir, { level: "full" }, model, events);
  assert.equal(report.ok, true);
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string; classified: string; source: string };
  assert.equal(record.level, "full");
  assert.equal(record.classified, "light");
  assert.equal(record.source, "flag");
  assert.ok(report.tldr?.includes("**Process level:** full (--level flag)"));
});

test("a request without an assessment is full, and the approval lines say so", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, null) });
  const report = await run(repoDir, {}, model, events);
  assert.equal(report.ok, true);
  assert.ok(report.tldr?.includes("**Process level:** full (classifier)"));
  const record = JSON.parse(await readFile(processLevelPath(repoDir, RUN_ID), "utf8")) as { level: string; reasons: string[] };
  assert.equal(record.level, "full");
  assert.ok(record.reasons.includes("no intake assessment"));
});

test("a run carried on from a spec with no mapping section warns once and gets no reviewer-time check", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const model = fakeModel({ prd: lightReply({}, null) });
  const first = await run(repoDir, { build: true, stopAfterSpec: true }, model, events);
  assert.equal(first.ok, true);
  const saved = JSON.parse(await readFile(resumeStatePath(repoDir, RUN_ID), "utf8")) as { process_level?: { level: string }; tldr: string[] };
  assert.equal(saved.process_level?.level, "full");
  assert.ok(saved.tldr.includes("**Process level:** full (classifier)"), "a run resumed at the gate shows the same process lines");

  const contextPath = join(repoDir, `runs/${RUN_ID}/spec/context.md`);
  const context = await readFile(contextPath, "utf8");
  const legacy = context.replace(/## Acceptance-criteria mapping[\s\S]*?(?=\n## |$)/, "");
  assert.notEqual(legacy, context, "the fixture context has a mapping section");
  await writeFile(contextPath, legacy, "utf8");
  const gate = JSON.parse(await readFile(specGateRecordPath(repoDir, RUN_ID), "utf8")) as { prd_sha256: string };
  await writeSpecGate(repoDir, RUN_ID, gate.prd_sha256);

  const carried = await runOsaCommand(
    { prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: true, fromDraft: true, fromSpec: true },
    { ...deps(events, model), drive: { runDispatchFn: (() => Promise.resolve({ ok: false, exitCode: 1, turns: [], halt: null, problems: ["stopped for the test"], warnings: [] })) as never } },
  );
  assert.equal(carried.warnings.filter((w) => w.includes("has no acceptance-criteria mapping")).length, 1);
});
