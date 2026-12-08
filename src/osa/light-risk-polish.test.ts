// MM2, MM5, MM6 plumbing: the area flag survives the plan file, tests for the touched area are found by file name, and the MCP plan keeps a refused light plan.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { OsaConfig } from "../domain/osa-config.ts";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { planOsaRun } from "../mcp/tools/osa.ts";
import type { OsaToolDeps } from "../mcp/tools/osa.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { applyRiskBackstop, parseBabyPrd, renderBabyPrd } from "./baby-prd.ts";
import { fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { isTestPath, testEvidenceFor } from "./test-evidence.ts";

async function put(root: string, rel: string): Promise<void> {
  const abs = join(root, rel);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, "x\n", "utf8");
}

test("MM6: the area flag is kept in the plan file and through the risk backstop; a plain [risky] stays a plain attention tag", () => {
  const prd: BabyPrd = {
    ...samplePrd(),
    assumptions: [
      { text: "Stores the token in a keychain", risk: "risky", riskyArea: true },
      { text: "Keeps a counter between runs", risk: "risky" },
      { text: "Uses UTF-8", risk: "safe" },
    ],
  };
  const text = renderBabyPrd(prd);
  assert.match(text, /- \[risky area\] Stores the token in a keychain/);
  assert.match(text, /- \[risky\] Keeps a counter between runs/);
  const back = parseBabyPrd(text);
  assert.equal(back.assumptions.find((a) => a.text.startsWith("Stores"))?.riskyArea, true);
  assert.equal(back.assumptions.find((a) => a.text.startsWith("Keeps"))?.riskyArea, undefined);
  const upgraded = applyRiskBackstop({ ...prd, assumptions: [{ text: "Deletes old rows", risk: "safe", riskyArea: true }] });
  assert.equal(upgraded.prd.assumptions[0]?.riskyArea, true, "an upgrade to risky keeps the area flag");
});

test("MM2: tests for the touched area are found by file name, folder or a path that is itself a test", async () => {
  const root = await mkdtemp(join(tmpdir(), "osa-testev-"));
  try {
    await put(root, "src/a.ts");
    await put(root, "src/a.test.ts");
    await put(root, "src/b.ts");
    await put(root, "lib/c.ts");
    assert.equal(await testEvidenceFor(root, ["src/a.ts"]), "all");
    assert.equal(await testEvidenceFor(root, ["src/a.ts", "lib/c.ts"]), "some");
    assert.equal(await testEvidenceFor(root, ["lib/c.ts"]), "none");
    assert.equal(await testEvidenceFor(root, ["src/a.test.ts"]), "all");
    assert.equal(await testEvidenceFor(root, []), "unknown");
    assert.equal(isTestPath("test/x.py"), true);
    assert.equal(isTestPath("src/x.py"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

function mcpDeps(assessment: ProcessAssessment, over: Partial<ReturnType<typeof OsaConfig.parse>> = {}): OsaToolDeps {
  const reply = { ...samplePrd({ risky: false }), processAssessment: assessment } as unknown as BabyPrd;
  return {
    pipeline: {
      config: OsaConfig.parse(over),
      textCall: fakeModel({ prd: reply }).call,
      research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
      trimmer: { trimmer: new NoopTrimmer("noop"), note: null },
    },
  };
}
const LIGHT: ProcessAssessment = { level: "light", smallSize: true, easyToReverse: true, riskyAreas: [], declaredPaths: ["src/word-count.ts"], reason: "small" };

test("MM5 (MCP): osa_plan with level light over a hard-list path returns the finished plan with the risk note instead of an error", async () => {
  const repoDir = await tempGitRepo();
  const plan = await planOsaRun({ repo_dir: repoDir, prompt: "make a word counter", files: [], answers: {}, level: "light" }, mcpDeps({ ...LIGHT, declaredPaths: [".github/workflows/ci.yml"] }));
  assert.ok(plan.plan_markdown.length > 0, "the plan is returned");
  assert.equal(plan.light_risk?.refused, true);
  assert.equal(plan.light_risk?.hard, true);
  assert.ok((plan.light_risk?.reasons ?? []).some((r) => /CI or release/.test(r)));
  assert.match(plan.next_step, /accept_light_risk/);
});

test("MM5 (MCP): the same plan with accept_light_risk continues as light and still shows what it accepted", async () => {
  const repoDir = await tempGitRepo();
  const plan = await planOsaRun({ repo_dir: repoDir, prompt: "make a word counter", files: [], answers: {}, level: "light", accept_light_risk: true }, mcpDeps({ ...LIGHT, declaredPaths: [".github/workflows/ci.yml"] }));
  assert.equal(plan.light_risk?.refused, false, "not refused; the reasons it accepted are still shown");
});

test("MM1 (MCP): the default warns and proceeds: a risky declared path shows its reasons and is not refused", async () => {
  const repoDir = await tempGitRepo();
  const plan = await planOsaRun({ repo_dir: repoDir, prompt: "make a word counter", files: [], answers: {}, level: "light" }, mcpDeps({ ...LIGHT, declaredPaths: ["src/osa/pipeline.ts"] }));
  assert.equal(plan.light_risk?.refused, false);
  assert.ok((plan.light_risk?.reasons ?? []).some((r) => /risky area/.test(r)));
});

test("MM4 (MCP): level.lightRisk refuse returns the plan with a refusal note for the same risky path", async () => {
  const repoDir = await tempGitRepo();
  const plan = await planOsaRun({ repo_dir: repoDir, prompt: "make a word counter", files: [], answers: {}, level: "light" }, mcpDeps({ ...LIGHT, declaredPaths: ["src/osa/pipeline.ts"] }, { level: { lightRisk: "refuse" } }));
  assert.equal(plan.light_risk?.refused, true);
  assert.ok(plan.plan_markdown.length > 0);
});
