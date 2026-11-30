// Process level (B2): the classifier, the risky-path matcher, the level decision, the decision record, the light research and spec caps,
// the process config section and the intake assessment. The pipeline-level behaviour is in process-level-pipeline.test.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StageError } from "../domain/errors.ts";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { OsaConfig, defaultOsaConfig } from "../domain/osa-config.ts";
import type { LightLimits } from "../domain/osa-config.ts";
import { buildOutline } from "../research/outline.ts";
import type { DocsReport } from "../research/docs.ts";
import { MemoryEventSink } from "./events.ts";
import { FAKE_SPEC_REPLY, samplePrd, scriptedTextCall, tempGitRepo } from "./fixtures.test.ts";
import { parseIntakeReplyFull } from "./intake.ts";
import {
  BUILT_IN_RISKY_PATHS,
  buildProcessLevelRecord,
  capLightResearch,
  classifyProcessLevel,
  decideProcessLevel,
  escapesRepo,
  globToRegExp,
  matchRiskyPath,
  processLevelPath,
  processLevelTldrLines,
  readProcessLevel,
  writeProcessLevel,
} from "./process-level.ts";
import { runSpecStage } from "./spec.ts";

const LIMITS: LightLimits = OsaConfig.parse({ process: {} }).process.light;

const LIGHT: ProcessAssessment = {
  level: "light",
  smallSize: true,
  easyToReverse: true,
  riskyAreas: [],
  declaredPaths: ["src/word-count.ts", "test/word-count.test.ts"],
  reason: "one small file and its test",
};

/** The sample PRD with no risky assumption, so only the cases under test change the outcome. */
function prd(over: Partial<BabyPrd> = {}): BabyPrd {
  return { ...samplePrd(), assumptions: [], ...over };
}

function signalIds(c: ReturnType<typeof classifyProcessLevel>): string[] {
  return c.signals.map((s) => s.id);
}

test("a fully evidenced small task is light and its evidence is listed", () => {
  const c = classifyProcessLevel({ prd: prd(), assessment: LIGHT, riskyPaths: [], limits: LIMITS, caseInsensitive: false });
  assert.equal(c.level, "light");
  assert.ok(signalIds(c).includes("assessment_small_reversible"));
  assert.ok(signalIds(c).includes("narrow_request"));
  assert.ok(signalIds(c).includes("paths_outside_risk"));
  assert.ok(c.signals.every((s) => s.points === "light"), "a light result carries evidence only");
});

test("a prompt with no risk keywords and no assessment is full, and the absence of keywords is not evidence", () => {
  const c = classifyProcessLevel({ prd: prd(), assessment: null, riskyPaths: [], limits: LIMITS });
  assert.equal(c.level, "full");
  assert.deepEqual(signalIds(c), ["no_assessment"]);
  assert.ok(c.signals.every((s) => s.points === "full"));
});

test("each single failing condition gives full with a reason that names it", () => {
  const cases: { label: string; id: string; prd?: Partial<BabyPrd>; assessment?: Partial<ProcessAssessment>; limits?: Partial<LightLimits> }[] = [
    { label: "a risky assumption", id: "risky_assumption", prd: { assumptions: [{ text: "Keeps state between runs", risk: "risky" }] } },
    { label: "a broad scope", id: "scope_broad", prd: { scope: "broad" } },
    { label: "too many acceptance criteria", id: "too_many_criteria", limits: { maxCriteria: 1 } },
    { label: "too many in-scope lines", id: "too_many_in_scope", limits: { maxInScope: 1 } },
    { label: "the keyword migration", id: "risk_keyword", prd: { acceptanceCriteria: ["Adds a migration for the new column."] } },
    { label: "a declared path under migrations/", id: "risky_path", assessment: { declaredPaths: ["migrations/001.sql"] } },
    { label: "a path with ..", id: "path_escapes_repo", assessment: { declaredPaths: ["src/../../outside.ts"] } },
    { label: "an assessment that says full", id: "assessment_full", assessment: { level: "full" } },
    { label: "an assessment light but not easy to reverse", id: "assessment_not_reversible", assessment: { easyToReverse: false } },
    { label: "an assessment naming a risky area", id: "assessment_risky_areas", assessment: { riskyAreas: ["data"] } },
  ];
  for (const c of cases) {
    const result = classifyProcessLevel({
      prd: prd(c.prd),
      assessment: { ...LIGHT, ...c.assessment },
      riskyPaths: [],
      limits: { ...LIMITS, ...c.limits },
    });
    assert.equal(result.level, "full", c.label);
    assert.ok(result.signals.some((s) => s.id === c.id && s.points === "full"), `${c.label} names ${c.id}`);
    assert.ok(result.reasons.length > 0, c.label);
  }
});

test("assessment light and a PRD keyword present is disagreement and gives full", () => {
  const c = classifyProcessLevel({ prd: prd({ inScope: ["Stores the login token in a file"] }), assessment: LIGHT, riskyPaths: [], limits: LIMITS });
  assert.equal(c.level, "full");
  assert.ok(signalIds(c).includes("risk_keyword"));
});

test("the config's extra risky paths can only add risk", () => {
  const withExtra = classifyProcessLevel({ prd: prd(), assessment: { ...LIGHT, declaredPaths: ["tools/build.ts"] }, riskyPaths: ["tools/*.ts"], limits: LIMITS });
  assert.equal(withExtra.level, "full");
  assert.ok(signalIds(withExtra).includes("risky_path"));
  const withoutExtra = classifyProcessLevel({ prd: prd(), assessment: { ...LIGHT, declaredPaths: ["tools/build.ts"] }, riskyPaths: [], limits: LIMITS });
  assert.equal(withoutExtra.level, "light");
});

test("glob matching: ** crosses directories, * stays in one segment, backslashes count as separators on paths", () => {
  assert.ok(globToRegExp("**/migrations/**", false).test("migrations/001.sql"));
  assert.ok(globToRegExp("**/migrations/**", false).test("db/migrations/002.sql"));
  assert.ok(!globToRegExp("src/*.ts", false).test("src/a/b.ts"));
  assert.ok(globToRegExp("**/*.sql", false).test("x.sql"));
  assert.ok(globToRegExp("AUTH*", true).test("auth.ts"));
  assert.equal(matchRiskyPath("src\\osa\\lock.ts", BUILT_IN_RISKY_PATHS, false), "**/*lock*");
  assert.equal(matchRiskyPath("docs/notes.md", BUILT_IN_RISKY_PATHS, false), null);
});

test("escapesRepo catches ..", () => {
  assert.equal(escapesRepo("../x"), true);
  assert.equal(escapesRepo("a/../../x"), true);
  assert.equal(escapesRepo("/etc/passwd"), true);
  assert.equal(escapesRepo("C:/Windows/x"), true);
  assert.equal(escapesRepo("src/x.ts"), false);
});

test("a light decision over a flagged full needs an acknowledgement, and the refusal names the signal", () => {
  const flagged = classifyProcessLevel({ prd: prd({ assumptions: [{ text: "x", risk: "risky" }] }), assessment: LIGHT, riskyPaths: [], limits: LIMITS });
  const refused = decideProcessLevel(flagged, { flag: "light", config: "auto", acceptLightRisk: false, acknowledgedBy: "flag" });
  assert.equal(refused.ok, false);
  if (!refused.ok) {
    assert.match(refused.message, /flagged as risky/);
    assert.deepEqual(refused.flagged, ["risky_assumption"]);
  }
  const acknowledged = decideProcessLevel(flagged, { flag: "light", config: "auto", acceptLightRisk: true, acknowledgedBy: "mcp" });
  assert.deepEqual(acknowledged, { ok: true, level: "light", source: "flag", acknowledgement: { by: "mcp", signals: ["risky_assumption"] } });
});

test("light over a full that was full only for missing evidence needs no acknowledgement; full needs none either", () => {
  const noEvidence = classifyProcessLevel({ prd: prd(), assessment: null, riskyPaths: [], limits: LIMITS });
  assert.deepEqual(decideProcessLevel(noEvidence, { flag: "light", config: "auto", acceptLightRisk: false, acknowledgedBy: "flag" }), { ok: true, level: "light", source: "flag", acknowledgement: null });
  const light = classifyProcessLevel({ prd: prd(), assessment: LIGHT, riskyPaths: [], limits: LIMITS });
  assert.deepEqual(decideProcessLevel(light, { flag: "full", config: "auto", acceptLightRisk: false, acknowledgedBy: "flag" }), { ok: true, level: "full", source: "flag", acknowledgement: null });
  assert.deepEqual(decideProcessLevel(light, { flag: null, config: "auto", acceptLightRisk: false, acknowledgedBy: "flag" }), { ok: true, level: "light", source: "classifier", acknowledgement: null });
});

test("a missing decision record reads as absent (full); an unreadable one is never overwritten", async () => {
  const repo = await mkdtemp(join(tmpdir(), "osa-process-level-"));
  const runId = "44444444-4444-4444-8444-444444444444";
  try {
    assert.deepEqual(await readProcessLevel(repo, runId), { kind: "absent" });

    const classification = classifyProcessLevel({ prd: prd(), assessment: LIGHT, riskyPaths: [], limits: LIMITS });
    const decision = decideProcessLevel(classification, { flag: null, config: "auto", acceptLightRisk: false, acknowledgedBy: "flag" });
    assert.equal(decision.ok, true);
    if (!decision.ok) return;
    const record = buildProcessLevelRecord({ runId, classification, decision, limits: LIMITS, decidedAt: "2026-01-01T00:00:00.000Z" });
    await writeProcessLevel(repo, record);
    const read = await readProcessLevel(repo, runId);
    assert.equal(read.kind, "ok");
    if (read.kind === "ok") assert.equal(read.record.level, "light");

    const path = processLevelPath(repo, runId);
    await writeFile(path, "{ not json", "utf8");
    const again = await readProcessLevel(repo, runId);
    assert.equal(again.kind, "unreadable");
    await assert.rejects(writeProcessLevel(repo, record), /cannot be read/);
    assert.equal(await readFile(path, "utf8"), "{ not json", "the unreadable file is left as it was");
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("the approval lines show the level, source and up to five reasons, plus the acknowledgement when given", () => {
  const classification = classifyProcessLevel({ prd: prd({ assumptions: [{ text: "x", risk: "risky" }] }), assessment: LIGHT, riskyPaths: [], limits: LIMITS });
  const decision = decideProcessLevel(classification, { flag: "light", config: "auto", acceptLightRisk: true, acknowledgedBy: "flag" });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  const record = buildProcessLevelRecord({ runId: "55555555-5555-4555-8555-555555555555", classification, decision, limits: LIMITS, decidedAt: "2026-01-01T00:00:00.000Z" });
  const lines = processLevelTldrLines(record);
  assert.equal(lines[0], "**Process level:** light (--level flag)");
  assert.ok(lines.some((l) => l.startsWith("**Acknowledgement:**")));
  assert.deepEqual(processLevelTldrLines(null), ["**Process level:** full (no decision record, so this run keeps the full process)"]);
});

test("a light run caps research: first N free items and documentation targets, with a warning for each cut", () => {
  const base = prd();
  const plan = {
    ...base.researchPlan,
    items: Array.from({ length: 8 }, (_, i) => ({ slug: `item-${String(i)}`, title: `Item ${String(i)}`, question: "q", modules: ["general-web" as const] })),
    docsTargets: Array.from({ length: 6 }, (_, i) => `Library ${String(i)}`),
  };
  const capped = capLightResearch({ ...base, researchPlan: plan }, LIMITS);
  assert.equal(capped.prd.researchPlan.items.length, 3);
  assert.equal(capped.prd.researchPlan.docsTargets.length, 3);
  assert.equal(capped.prd.researchPlan.items[0]?.slug, "item-0", "plan order is kept");
  assert.equal(capped.warnings.length, 2);
  const untouched = capLightResearch(base, LIMITS);
  assert.deepEqual(untouched.warnings, []);
});

test("the light source cap reaches the outline; a full outline has none", () => {
  const light = buildOutline(prd(), defaultOsaConfig(), 3);
  assert.equal(light.execution.maxSourcesPerTarget, 3);
  assert.equal(buildOutline(prd(), defaultOsaConfig()).execution.maxSourcesPerTarget, undefined);
});

test("a light spec reply that plans more phases than allowed is retried once, then the stage fails", async () => {
  const repoDir = await tempGitRepo();
  const over = FAKE_SPEC_REPLY.replace("=== TOTAL_PHASES ===\n2", "=== TOTAL_PHASES ===\n3");
  assert.notEqual(over, FAKE_SPEC_REPLY, "the fixture declares two phases");
  const docs: DocsReport = { sources: [{ title: "Node docs", url: "https://nodejs.org/docs", itemSlug: "docs-node-js" }], covered: ["Node.js"], uncovered: [] };
  const input = (textCall: ReturnType<typeof scriptedTextCall>["call"]) => ({
    repoDir,
    runId: "66666666-6666-4666-8666-666666666666",
    prdMarkdown: "# PRD\n",
    acceptanceCriteria: samplePrd().acceptanceCriteria,
    reportMarkdown: "# Report\n",
    docs,
    flaggedClaims: [],
    config: defaultOsaConfig(),
    textCall,
    events: new MemoryEventSink(),
    maxPhases: 2,
  });
  const retried = scriptedTextCall([over, over]);
  await assert.rejects(runSpecStage(input(retried.call)), (e: unknown) => e instanceof StageError && /at most 2 phases/.test(e.message));
  assert.equal(retried.requests.length, 2, "one retry, then the stage fails");

  const fits = scriptedTextCall([FAKE_SPEC_REPLY]);
  const ok = await runSpecStage(input(fits.call));
  assert.equal(ok.totalPhases, 2);
});

test("the process config section is optional, defaults to auto, and rejects out-of-range limits", () => {
  assert.equal(defaultOsaConfig().process.level, "auto");
  assert.deepEqual(defaultOsaConfig().process.light, { maxResearchItems: 3, maxDocsTargets: 3, maxSourcesPerTarget: 3, maxPhases: 2, maxCriteria: 10, maxInScope: 6 });
  assert.deepEqual(OsaConfig.parse({ intake: {} }).process.riskyPaths, []);
  assert.throws(() => OsaConfig.parse({ process: { light: { maxPhases: 0 } } }));
  assert.throws(() => OsaConfig.parse({ process: { level: "medium" } }));
});

test("a reply without a process assessment still parses, and a malformed one is ignored rather than failing the reply", () => {
  const plain = JSON.stringify(samplePrd());
  assert.equal(parseIntakeReplyFull(plain).assessment, null);

  const malformed = JSON.stringify({ ...samplePrd(), processAssessment: { level: "maybe", smallSize: "yes" } });
  const parsed = parseIntakeReplyFull(malformed);
  assert.equal(parsed.assessment, null);
  assert.equal(parsed.prd.tldr[0], samplePrd().tldr[0]);

  const valid = JSON.stringify({ ...samplePrd(), processAssessment: { ...LIGHT, reason: "r".repeat(500) } });
  const kept = parseIntakeReplyFull(valid).assessment;
  assert.equal(kept?.level, "light");
  assert.equal(kept?.reason.length, 300, "the reason is truncated to 300 characters");
});

test("the process level file lives under the run's .osa directory", () => {
  assert.match(processLevelPath("C:/repo", "77777777-7777-4777-8777-777777777777"), /runs\/77777777-7777-4777-8777-777777777777\/process-level\.json$/);
});

test("the assessment reason and prompt text never reach the classification or the decision record (PHASE_5_SPEC.md, B2 test 7)", () => {
  const marker = "MARKER-REASON-TEXT-5d19a0";
  const classification = classifyProcessLevel({ prd: prd(), assessment: { ...LIGHT, reason: marker }, riskyPaths: [], limits: LIMITS });
  const decision = decideProcessLevel(classification, { flag: null, config: "auto", acceptLightRisk: false, acknowledgedBy: "flag" });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  const record = buildProcessLevelRecord({ runId: "3fa85f64-5717-4562-b3fc-2c963f66afa6", classification, decision, limits: LIMITS, declaredPaths: LIGHT.declaredPaths, decidedAt: "2026-11-30T10:00:00Z" });
  assert.equal(JSON.stringify(record).includes(marker), false);
});
