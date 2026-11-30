// The reviewer-time check's builder (PHASE_4_SPEC.md, B3): no check for a run whose context.md has no mapping section, and a check that names
// only the unmapped IDs and reports the bytes of the spec it read.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildPhaseSpecCheck } from "./spec-mapping-check.ts";

const CONTEXT_MAPPED = ["# Context", "", "## Acceptance-criteria mapping", "| Criterion | Phase |", "|---|---|", "| AC1 | 1 |", "| AC2 | 2 |", ""].join("\n");
const PHASE_1 = ["# Phase 1", "## Acceptance-criteria mapping", "- AC1: the counter prints the count", ""].join("\n");

async function repoWith(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "osa-spec-mapping-"));
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(dirname(join(dir, rel)), { recursive: true });
    await writeFile(join(dir, rel), text, "utf8");
  }
  return dir;
}

test("no mapping section in context.md: no check is built, so the run gets none", async () => {
  const dir = await repoWith({ "runs/x/spec/context.md": "# Context\nno table here\n", "runs/x/spec/PHASE_1_SPEC.md": PHASE_1 });
  try {
    const check = await buildPhaseSpecCheck({ repoDir: dir, specPath: "runs/x/spec/PHASE_1_SPEC.md", contextPath: "runs/x/spec/context.md", criteriaCount: 2, totalPhases: 2 });
    assert.equal(check, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a next spec that maps every criterion passes and its byte size is reported, never its text", async () => {
  const next = ["# Phase 2", "## Acceptance-criteria mapping", "- AC2: the count is printed to a file", ""].join("\n");
  const dir = await repoWith({ "runs/x/spec/context.md": CONTEXT_MAPPED, "runs/x/spec/PHASE_1_SPEC.md": PHASE_1, "runs/x/spec/PHASE_2_SPEC.md": next });
  try {
    const sizes: [number, number][] = [];
    const check = await buildPhaseSpecCheck({
      repoDir: dir,
      specPath: "runs/x/spec/PHASE_1_SPEC.md",
      contextPath: "runs/x/spec/context.md",
      criteriaCount: 2,
      totalPhases: 2,
      onSpecSize: (phase, bytes) => sizes.push([phase, bytes]),
    });
    assert.ok(check !== null);
    assert.deepEqual(await check.check({ phase: 1, nextSpecPath: "runs/x/spec/PHASE_2_SPEC.md" }), { ok: true });
    assert.deepEqual(sizes, [[2, Buffer.byteLength(next, "utf8")]]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a next spec that drops a criterion names only its ID", async () => {
  const next = ["# Phase 2", "## Acceptance-criteria mapping", "- nothing relevant here", ""].join("\n");
  const dir = await repoWith({ "runs/x/spec/context.md": CONTEXT_MAPPED, "runs/x/spec/PHASE_1_SPEC.md": PHASE_1, "runs/x/spec/PHASE_2_SPEC.md": next });
  try {
    const check = await buildPhaseSpecCheck({ repoDir: dir, specPath: "runs/x/spec/PHASE_1_SPEC.md", contextPath: "runs/x/spec/context.md", criteriaCount: 2, totalPhases: 2 });
    assert.ok(check !== null);
    const result = await check.check({ phase: 1, nextSpecPath: "runs/x/spec/PHASE_2_SPEC.md" });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.deepEqual(result.unmapped, ["AC2"]);
    assert.match(result.problem, /unmapped \(AC2\)/);
    assert.equal(result.problem.includes("the count is printed"), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
