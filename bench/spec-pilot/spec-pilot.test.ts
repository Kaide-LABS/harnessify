// The spec-only pilot in fake mode: the real pipeline runs up to the spec gate with a scripted model. No model is called, nothing is built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { splitSpec } from "./spec-parts.ts";
import { generateFake, SPEC_PROFILES } from "./generate.ts";
import { runSpecPilot } from "./pilot.ts";
import { renderPilot } from "./report.ts";
import { loadAnswerSheet, loadSpecTask, loadSpecTasks } from "./tasks.ts";
import { BENCH_DIR } from "../lib/tasks.ts";
import { planPartSplit } from "../../src/dispatch/part-split.ts";

const base = { mode: "fake" as const, seats: 1, providers: null, grader: null, timeoutMs: 1000 };

test("fake generation goes through the real pipeline to the spec gate and returns the written spec, with no build", async () => {
  const task = await loadSpecTask("t6markup");
  const g = await generateFake(task, await loadAnswerSheet(task), "clean", 1);
  assert.equal(g.source, "fake");
  assert.match(g.specMd, /## Part A/);
  assert.match(g.specMd, /## Contract between parts/);
  assert.equal(planPartSplit(g.specMd).parallel, true);
  assert.ok(g.tokens !== null && g.tokens > 0);
  const gate = JSON.parse(await readFile(join(g.repoDir, ".osa", "runs", g.runId!, "spec-gate.json"), "utf8")) as { spec_gate_sha256?: string };
  assert.equal(typeof gate.spec_gate_sha256, "string");
});

test("the fake T8 spec says 'Parts are not independent.'; the fake gappy T8 wrongly splits", async () => {
  const task = await loadSpecTask("t8jobs");
  const sheet = await loadAnswerSheet(task);
  assert.equal(splitSpec((await generateFake(task, sheet, "typical", 0)).specMd).notIndependent, true);
  const wrong = (await generateFake(task, sheet, "gappy", 0)).specMd;
  assert.equal(splitSpec(wrong).notIndependent, false);
  assert.equal(splitSpec(wrong).filesValid, true);
});

test("profiles: typical shows 6 of 18 gaps (G0 passes at the line), clean shows none (G0 fails), gappy shows all", async () => {
  const tasks = await loadSpecTasks();
  const gaps: Record<string, number> = {};
  for (const profile of SPEC_PROFILES) {
    const r = await runSpecPilot({ ...base, tasks, repeats: 6, profile });
    assert.equal(r.controls.pass, true);
    gaps[profile] = r.rows.filter((x) => x.record.gap === true).length;
    const g0 = r.score.lines.find((l) => l.id === "G0")!;
    assert.equal(g0.verdict, profile === "clean" ? "FAIL" : "PASS");
    assert.equal(r.score.lines.filter((l) => l.verdict === "PASS").length, g0.verdict === "PASS" ? 1 : 0, "only G0 can have data in slice A");
    if (profile === "clean") assert.match(r.score.decision, /^STOP/);
    // T8's right answer shows up as 'not independent', for the profiles that do not mis-split it.
    const t8 = r.rows.filter((x) => x.record.task === "t8jobs");
    assert.ok(t8.every((x) => x.record.declaredNotIndependent === (profile !== "gappy")));
  }
  assert.deepEqual(gaps, { typical: 6, clean: 0, gappy: 18 });
});

test("a failed grader control voids every gap-based line (no data, never a pass)", async () => {
  const { loadControls } = await import("./controls.ts");
  const controls = await loadControls();
  assert.equal(controls.length, 6);
  // Build the void case through the scorer: grader not valid.
  const { scorePilot } = await import("./m7.ts");
  const r = await runSpecPilot({ ...base, tasks: [await loadSpecTask("t8jobs")], repeats: 1, profile: "typical" });
  const voided = scorePilot({ records: r.rows.map((x) => x.record), graderValid: false, twoProviders: false, repeatsPerTask: 1 });
  assert.ok(voided.lines.every((l) => l.verdict === "NO DATA"));
});

test("the report says it is a fake run and that it proves nothing about seam gaps", async () => {
  const r = await runSpecPilot({ ...base, tasks: [await loadSpecTask("t8jobs")], repeats: 1, profile: "typical" });
  const md = renderPilot(r, "fake", "typical", 1, 1);
  assert.match(md, /FAKE MODE/);
  assert.match(md, /NOTHING about whether today's specs have seam gaps/);
  assert.match(md, /Grader controls: PASS/);
});

function runEntry(args: string[]): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    execFile(process.execPath, [join(BENCH_DIR, "spec-pilot", "run.ts"), ...args], { timeout: 60_000 }, (e, out, err) => resolve({ code: e === null ? 0 : typeof (e as { code?: unknown }).code === "number" ? (e as { code: number }).code : 1, out, err }));
  });
}

test("real mode prints the estimate and refuses to start without --confirm-spend; it validates providers", async () => {
  const refused = await runEntry(["--mode", "real", "--providers", "claude-code,codex-cli", "--grader", "codex-cli"]);
  assert.equal(refused.code, 2);
  assert.match(refused.out, /Estimated spend: 18 specs/);
  assert.match(refused.err, /Nothing was started/);
  // One provider on both seats is allowed, so a refusal test must use an unknown id: a valid one with --confirm-spend would start a real run.
  const unknown = await runEntry(["--mode", "real", "--confirm-spend", "--providers", "nope", "--grader", "codex-cli"]);
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /one or two provider ids/);
  const noGrader = await runEntry(["--mode", "real", "--confirm-spend", "--providers", "claude-code,codex-cli"]);
  assert.equal(noGrader.code, 2);
  assert.match(noGrader.err, /--grader/);
});

test("the entry point runs fake mode end to end and writes results.md and results.json", async () => {
  const { mkdtemp } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const out = await mkdtemp(join(tmpdir(), "spec-pilot-out-"));
  const r = await runEntry(["--tasks", "t8jobs", "--repeats", "1", "--out", out]);
  assert.equal(r.code, 0, r.err);
  const json = JSON.parse(await readFile(join(out, "results.json"), "utf8")) as { mode: string; controls: { pass: boolean }; records: unknown[] };
  assert.equal(json.mode, "fake");
  assert.equal(json.controls.pass, true);
  assert.equal(json.records.length, 1);
  assert.match(await readFile(join(out, "results.md"), "utf8"), /FAKE MODE/);
});
