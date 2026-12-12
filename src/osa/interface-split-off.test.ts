// `build.parallel.interfaceSplit` false (the default): every prompt and every decision is what it was before the setting existed. The golden was recorded
// from the code before the setting was added (OSA_RECORD_INTERFACE_GOLDEN=1 rewrites it; do that only on a commit that does not have the setting). Compared:
// the spec author's prompt and the next-spec instructions for four shapes, the declaration rules, a part builder's prompt, the part reviewer's and seam check's
// paragraphs, `decideParallel` and `fixableDeclarationProblem` for nine specs (three of them with interface blocks in the contract, which today are only text).
// Each variant is run with the setting absent and with the setting false: both must equal the golden.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { declarationRules, nextPhasePartLines, phaseShape } from "../dispatch/phase-shape.ts";
import { buildArtifactProductionInstructions, buildExecutorPrompt, partReviewerParagraph, seamCheckParagraph } from "../dispatch/prompt.ts";
import { fixableDeclarationProblem } from "../dispatch/part-split.ts";
import { decideParallel, type ParallelDecisionInput } from "./parallel-decision.ts";
import { buildSpecPrompt } from "./spec.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const GOLDEN = join(HERE, "interface-split-off.golden.json");
const FIXTURES = ["complete-2", "complete-3-chain", "complete-3-fan", "vague", "cycle", "same-file", "behaviour", "independent", "not-independent"] as const;

const sha = (text: string): string => createHash("sha256").update(text.replace(/UNTRUSTED-DATA [0-9a-f]{12}/g, "UNTRUSTED-DATA x")).digest("hex");
const fixture = (name: string): string => readFileSync(join(HERE, "interface-split-fixtures", `${name}.md`), "utf8").replace(/\r\n/g, "\n");

type ShapeInput = Parameters<typeof phaseShape>[0];
const SHAPES: Record<string, ShapeInput> = {
  full_parallel: { level: "full", parallelEnabled: true },
  full_parallel_many_balanced: { level: "full", parallelEnabled: true, maxParts: 3, balanced: true },
  full_no_parallel: { level: "full", parallelEnabled: false },
  light: { level: "light", parallelEnabled: true },
};

const base = { prdMarkdown: "prd", acceptanceCriteria: ["AC1"], reportMarkdown: "r", flaggedClaims: [], docs: { sources: [] } as never };

function decisionInput(specMd: string, over: Partial<ParallelDecisionInput> = {}): ParallelDecisionInput {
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
    ...over,
  };
}

/** Everything compared, computed with the setting absent (`withSetting` undefined) or set false. */
function fingerprint(withSetting: false | undefined): Record<string, unknown> {
  const extra = withSetting === false ? { interfaceSplit: false } : {};
  const out: Record<string, Record<string, unknown>> = { specPrompt: {}, nextSpec: {}, rules: {}, decisions: {}, fixable: {}, builder: {}, reviewer: {} };
  out["specPrompt"]!["default"] = sha(buildSpecPrompt({ ...base }));
  for (const [name, shape] of Object.entries(SHAPES)) {
    const s = phaseShape({ ...shape, ...extra } as ShapeInput);
    out["specPrompt"]![name] = sha(buildSpecPrompt({ ...base, shape: s }));
    out["nextSpec"]![name] = sha(buildArtifactProductionInstructions("PHASE_2_SPEC.md", false, s));
    out["rules"]![name] = sha(JSON.stringify([declarationRules(s), nextPhasePartLines(s)]));
  }
  for (const name of FIXTURES) {
    const spec = fixture(name);
    const d = decideParallel(decisionInput(spec, extra));
    out["decisions"]![name] = d.parallel ? { parallel: true, parts: d.parts, warning: d.warning ?? null } : { parallel: false, reason: d.reason };
    out["decisions"]![`${name}:maxParts2`] = (() => {
      const two = decideParallel(decisionInput(spec, { maxParts: 2, ...extra }));
      return two.parallel ? { parallel: true, parts: two.parts } : { parallel: false, reason: two.reason };
    })();
    out["fixable"]![name] = fixableDeclarationProblem(spec);
  }
  for (const letter of ["A", "B"]) {
    for (const secondPass of ["always", "when-blocked", "never"] as const) {
      for (const position of ["first", "second"] as const) {
        out["builder"]![`${letter}:${secondPass}:${position}`] = sha(
          buildExecutorPrompt({
            role: "executor",
            specRepoRelPath: "PHASE_1_SPEC.md",
            handoffAbsPath: "/repo/handoff.json",
            babyPrdRepoRelPath: "baby_prd.md",
            contextRepoRelPath: "context.md",
            priorRecord: null,
            retryNote: null,
            builder: { position, partSplit: true, part: { letter, files: letter === "A" ? ["src/store.js", "test/store.test.js"] : ["src/cli.js"], secondPass } },
            runId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
          }),
        );
      }
    }
  }
  out["reviewer"]!["part"] = sha(partReviewerParagraph("B", ["src/cli.js", "test/cli.test.js"]));
  out["reviewer"]!["seam"] = sha(seamCheckParagraph({ parts: [{ letter: "A", files: ["src/store.js"] }, { letter: "B", files: ["src/cli.js"] }] }));
  out["reviewer"]!["seam_verified"] = sha(seamCheckParagraph({ parts: [{ letter: "A", files: ["src/store.js"] }], verified: ["part_files: passed - ok"] }));
  return out;
}

if (process.env["OSA_RECORD_INTERFACE_GOLDEN"] === "1") {
  writeFileSync(GOLDEN, `${JSON.stringify(fingerprint(undefined), null, 2)}\n`);
}

for (const variant of [undefined, false] as const) {
  test(`interfaceSplit ${variant === undefined ? "absent" : "false"}: prompts and decisions are exactly the recorded ones`, () => {
    const golden = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, Record<string, unknown>>;
    const now = fingerprint(variant) as Record<string, Record<string, unknown>>;
    assert.deepEqual(Object.keys(now), Object.keys(golden));
    for (const section of Object.keys(golden)) {
      assert.deepEqual(now[section], golden[section], `section ${section} changed`);
    }
  });
}
