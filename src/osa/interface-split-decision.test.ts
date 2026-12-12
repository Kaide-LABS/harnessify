// `build.parallel.interfaceSplit` true: the decision for one phase, the planner's prompts, and the setting's path to every phase's run config. The nine fixtures
// are specs as a planner would write them (src/osa/interface-split-fixtures). The setting false is compared with the recorded old behaviour in
// interface-split-off.test.ts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPhaseRunConfig } from "../dispatch/driver-loop.ts";
import { fixableDeclarationProblem } from "../dispatch/part-split.ts";
import { phaseShape } from "../dispatch/phase-shape.ts";
import { buildArtifactProductionInstructions } from "../dispatch/prompt.ts";
import { DriveConfig } from "../domain/driver.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import { planPartSplit } from "../dispatch/part-split.ts";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import { MemoryEventSink } from "./events.ts";
import { FAKE_SPEC_REPLY, scriptedTextCall, tempGitRepo } from "./fixtures.test.ts";
import { decideParallel, type ParallelDecisionInput } from "./parallel-decision.ts";
import { buildSpecPrompt, runSpecStage } from "./spec.ts";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "interface-split-fixtures");
const fixture = (name: string): string => readFileSync(join(FIXTURES, `${name}.md`), "utf8").replace(/\r\n/g, "\n");

function input(specMd: string, over: Partial<ParallelDecisionInput> = {}): ParallelDecisionInput {
  return {
    phase: 1,
    setting: true,
    maxParts: 3,
    gate: { allowed: true },
    light: false,
    startedSequentially: false,
    partProviders: ["claude-code", "codex-cli", "claude-code", "codex-cli", "claude-code"],
    limits: { "claude-code": 2, "codex-cli": 2 },
    specMd,
    submodules: false,
    worktreeRoot: { ok: true },
    suiteGate: true,
    tokenCap: false,
    interfaceSplit: true,
    ...over,
  };
}

function refused(name: string, over: Partial<ParallelDecisionInput> = {}): { reason: string; interfaceRefused: boolean } {
  const d = decideParallel(input(fixture(name), over));
  assert.equal(d.parallel, false, `${name} should be refused`);
  return d.parallel ? { reason: "", interfaceRefused: false } : { reason: d.reason, interfaceRefused: d.interfaceRefused === true };
}

test("a complete interface splits: two parts, a chain of three, and one provider with two consumers; the decision carries the interfaces", () => {
  const two = decideParallel(input(fixture("complete-2")));
  assert.ok(two.parallel);
  assert.deepEqual(two.parts.map((p) => p.letter), ["A", "B"]);
  assert.equal(two.interfaces?.length, 1);
  assert.equal(two.interfaces?.[0]?.exports.length, 4);
  const chain = decideParallel(input(fixture("complete-3-chain")));
  assert.ok(chain.parallel);
  assert.deepEqual(chain.parts.map((p) => p.letter), ["A", "B", "C"]);
  assert.deepEqual(chain.interfaces?.map((i) => `${i.provider}->${i.consumer}`), ["A->B", "B->C"]);
  const fan = decideParallel(input(fixture("complete-3-fan")));
  assert.ok(fan.parallel);
  assert.deepEqual(fan.interfaces?.map((i) => `${i.provider}->${i.consumer}`), ["A->B", "A->C"]);
});

test("independent parts still split with the setting on, with no interfaces", () => {
  const d = decideParallel(input(fixture("independent")));
  assert.ok(d.parallel);
  assert.deepEqual(d.interfaces, []);
});

test("a vague interface, a cycle and behaviour that is not in the signature are refused, each with its reason, and the refusal is marked as an interface refusal", () => {
  const vague = refused("vague");
  assert.equal(vague.interfaceRefused, true);
  assert.match(vague.reason, /^Parallel parts are not used: The interface between the parts is not written down completely/);
  const cycle = refused("cycle");
  assert.equal(cycle.interfaceRefused, true);
  assert.match(cycle.reason, /cycle \(Part A -> Part B -> Part A\)/);
  const behaviour = refused("behaviour");
  assert.equal(behaviour.interfaceRefused, true);
  assert.match(behaviour.reason, /behaviour that is not in the signature/);
});

test("two parts claiming the same file are refused by the declared-files check, as before", () => {
  const same = refused("same-file");
  assert.match(same.reason, /Parts A and B overlap on src\/job\.js/);
  assert.equal(same.interfaceRefused, false);
});

test("a split of three parts is still limited by maxParts, and a spec that says the parts are not independent is respected", () => {
  assert.match(refused("complete-3-chain", { maxParts: 2 }).reason, /more than build\.parallel\.maxParts \(2\)/);
  assert.match(refused("not-independent").reason, /the parts are not independent/);
});

test("the contract section is still required: interface blocks outside it are not a contract", () => {
  const without = fixture("complete-2").replace("## Contract between parts", "## Notes");
  const d = decideParallel(input(without));
  assert.equal(d.parallel, false);
  assert.match(d.parallel ? "" : d.reason, /Contract between parts/);
});

test("every other check of the decision still comes first or after as before: a light run, a token cap, a missing suite gate", () => {
  for (const [over, pattern] of [
    [{ light: true }, /light run/],
    [{ tokenCap: true }, /token cap/],
    [{ suiteGate: false }, /no test-suite gate/],
    [{ setting: false }, /switched off/],
  ] as const) {
    const d = decideParallel(input(fixture("complete-2"), over));
    assert.equal(d.parallel, false);
    assert.match(d.parallel ? "" : d.reason, pattern);
  }
});

test("the setting false (or absent) leaves the same specs as they were: the blocks are only text", () => {
  for (const name of ["complete-2", "vague", "cycle", "behaviour"]) {
    for (const over of [{ interfaceSplit: false }, { interfaceSplit: undefined }]) {
      const d = decideParallel({ ...input(fixture(name)), ...over } as ParallelDecisionInput);
      assert.ok(d.parallel, `${name} splits as it did before`);
      assert.equal("interfaces" in d, false);
    }
  }
});

const BLOCK = (decl: string): string =>
  [
    "## Contract between parts",
    "### Interface: Part A provides to Part B",
    "Provider: Part A",
    "Consumer: Part B",
    "File: src/count.ts",
    "Relies on: signature only",
    "Exports:",
    decl,
    "",
    "",
  ].join("\n");
const specWith = (decl: string): string =>
  FAKE_SPEC_REPLY.replace("## Part A (first agent)\n", `${BLOCK(decl)}## Part A (first agent)\nFiles: src/count.ts, src/count.test.ts\n`).replace("## Part B (second agent)\n", "## Part B (second agent)\nFiles: src/cli.ts, src/cli.test.ts\n");
const GOOD = specWith("- `export function countWords(text: string): number` throws: TypeError when text is not a string");
const VAGUE = specWith("- `export function countWords(text)` throws: see Part A");
const specBase = () => ({
  runId: "77777777-7777-4777-8777-777777777777",
  prdMarkdown: "# Baby PRD\nthe locked text",
  acceptanceCriteria: ["the counter prints the word count", "a missing file exits non-zero"],
  reportMarkdown: "# Research report\nfindings",
  docs: { sources: [{ title: "Node docs", url: "https://nodejs.org/docs", itemSlug: "docs-node-js" }], covered: ["Node.js"], uncovered: [] },
  flaggedClaims: [] as string[],
  config: defaultOsaConfig(),
  events: new MemoryEventSink(),
});

test("the Phase 1 spec stage with the setting: an unusable interface is sent back once with the reason, the corrected spec is used, a complete one needs no second ask", async () => {
  const shape = phaseShape({ level: "full", parallelEnabled: true, interfaceSplit: true });
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink();
  const { call, requests } = scriptedTextCall([VAGUE, GOOD]);
  const r = await runSpecStage({ ...specBase(), events, repoDir, textCall: call, shape });
  assert.equal(requests.length, 2);
  assert.match(requests[1]?.req.prompt ?? "", /YOUR PREVIOUS REPLY WAS REJECTED[\s\S]*The interface between the parts is not written down completely/);
  assert.match(requests[1]?.req.prompt ?? "", /or complete its interface blocks/);
  const saved = await readFile(`${repoDir}/${r.specPath}`, "utf8");
  assert.equal(planPartSplit(saved).parallel, true);
  assert.ok(events.events.some((e) => e.event === "spec_declaration_reasked"));
  const first = scriptedTextCall([GOOD]);
  await runSpecStage({ ...specBase(), repoDir: await tempGitRepo(), textCall: first.call, shape });
  assert.equal(first.requests.length, 1);
  const still = scriptedTextCall([VAGUE, VAGUE]);
  const kept = await runSpecStage({ ...specBase(), repoDir: await tempGitRepo(), textCall: still.call, shape });
  assert.equal(still.requests.length, 2, "asked once more, never twice, and the stage does not fail");
  assert.ok(kept.specPath.length > 0);
});

test("the Phase 1 spec stage without the setting: the same vague interface is not asked about, and the prompt has no word of it", async () => {
  const shape = phaseShape({ level: "full", parallelEnabled: true });
  assert.equal(fixableDeclarationProblem(fixture("vague")), null, "today's re-ask knows nothing of interfaces");
  const { call, requests } = scriptedTextCall([VAGUE]);
  await runSpecStage({ ...specBase(), repoDir: await tempGitRepo(), textCall: call, shape });
  assert.equal(requests.length, 1);
  assert.doesNotMatch(requests[0]?.req.prompt ?? "", /interface blocks|INTERFACES \(c\)/);
});

test("the spec author and the reviewer that writes the next spec are told rule (c) only with the setting", () => {
  const base = { prdMarkdown: "prd", acceptanceCriteria: ["AC1"], reportMarkdown: "r", flaggedClaims: [], docs: { sources: [] } as never };
  const on = buildSpecPrompt({ ...base, shape: phaseShape({ level: "full", parallelEnabled: true, interfaceSplit: true }) });
  const off = buildSpecPrompt({ ...base, shape: phaseShape({ level: "full", parallelEnabled: true }) });
  assert.match(on, /INTERFACES \(c\)/);
  assert.match(on, /Relies on: signature only/);
  assert.doesNotMatch(off, /INTERFACES \(c\)/);
  const next = buildArtifactProductionInstructions("PHASE_2_SPEC.md", false, { parts: 2, requireFiles: true, interfaces: true });
  assert.match(next, /INTERFACES \(c\)/);
  assert.doesNotMatch(buildArtifactProductionInstructions("PHASE_2_SPEC.md", false, { parts: 2, requireFiles: true }), /INTERFACES \(c\)/);
  assert.doesNotMatch(buildArtifactProductionInstructions("BUILD_COMPLETE.md", true, { parts: 2, requireFiles: true, interfaces: true }), /INTERFACES \(c\)/, "the last phase writes no next spec");
  assert.doesNotMatch(buildArtifactProductionInstructions("PHASE_2_SPEC.md", false, { parts: 1, requireFiles: false, interfaces: true }), /INTERFACES \(c\)/, "a one-part next phase has no interface");
});

test("every phase's run config carries next_phase_interfaces from the drive config, and the key is absent otherwise", () => {
  const drive = (extra: object): DriveConfig =>
    DriveConfig.parse({
      repo_dir: "/repo",
      driver_run_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      starting_spec_path: "PHASE_1_SPEC.md",
      baby_prd_path: "baby_prd.md",
      context_path: "context.md",
      target_total_phases: 2,
      executor_providers: ["claude-code", "codex-cli"],
      turn_timeout_ms: 60_000,
      ledger_run_id: "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e",
      ...extra,
    });
  const withIt = buildPhaseRunConfig(drive({ next_phase_files_required: true, next_phase_interfaces: true }), 1, "PHASE_1_SPEC.md", false);
  assert.equal(withIt.next_phase_interfaces, true);
  const without = buildPhaseRunConfig(drive({ next_phase_files_required: true }), 1, "PHASE_1_SPEC.md", false);
  assert.equal("next_phase_interfaces" in without, false);
});

test("build.parallel.interfaceSplit is an optional boolean: a default config does not have it, and it takes only a boolean", () => {
  assert.equal("interfaceSplit" in OsaConfig.parse({}).build.parallel, false);
  assert.equal(OsaConfig.parse({ build: { parallel: { enabled: true, interfaceSplit: true } } }).build.parallel.interfaceSplit, true);
  assert.equal(OsaConfig.parse({ build: { parallel: { enabled: true, interfaceSplit: false } } }).build.parallel.interfaceSplit, false);
  assert.throws(() => OsaConfig.parse({ build: { parallel: { interfaceSplit: "yes" } } }));
});
