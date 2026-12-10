// The spec-only pilot in fake mode: the real pipeline runs up to the spec gate with a scripted model. No model is called, nothing is built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { splitSpec } from "./spec-parts.ts";
import { generateFake, SPEC_PROFILES } from "./generate.ts";
import type { SpecProfile } from "./generate.ts";
import type { TaskDef } from "../lib/types.ts";
import { firstLine, runSpecPilot } from "./pilot.ts";
import type { PilotResult } from "./pilot.ts";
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
  const out = await mkdtemp(join(tmpdir(), "spec-pilot-out-"));
  const r = await runEntry(["--tasks", "t8jobs", "--repeats", "1", "--out", out]);
  assert.equal(r.code, 0, r.err);
  const json = JSON.parse(await readFile(join(out, "results.json"), "utf8")) as { mode: string; controls: { pass: boolean }; records: unknown[] };
  assert.equal(json.mode, "fake");
  assert.equal(json.controls.pass, true);
  assert.equal(json.records.length, 1);
  assert.match(await readFile(join(out, "results.md"), "utf8"), /FAKE MODE/);
  assert.deepEqual(await readdir(join(out, "specs")), ["t8jobs-1.md"]);
  assert.equal((JSON.parse(await readFile(join(out, "controls.json"), "utf8")) as { pass: boolean }).pass, true);
  assert.ok(!(await readdir(out)).some((f) => f.endsWith(".tmp")), "no half-written file is left");
});

// ---- one failed spec does not lose the pilot ----

/** The fake generator, except that the listed (task, repeat) pairs throw. A real provider is never started: the mode is fake and `generate` is replaced. */
function failing(profile: SpecProfile, bad: readonly string[], message = "osa --spec-only exited 23: The spec could not be written: context.md does not list these acceptance criteria in its mapping section: AC2, AC3.\nsecond line\n") {
  return async (task: TaskDef, repeat: number) => {
    if (bad.includes(`${task.id}#${String(repeat)}`)) throw new Error(message);
    return generateFake(task, await loadAnswerSheet(task), profile, repeat);
  };
}
const g0Of = (r: PilotResult) => r.score.lines.find((l) => l.id === "G0")!;

test("firstLine: the first non-empty line of the message, trimmed", () => {
  assert.equal(firstLine(new Error("\n  boom: x \nmore")), "boom: x");
  assert.equal(firstLine("plain"), "plain");
  assert.equal(firstLine(new Error("")), "unknown error");
});

test("a spec that fails to generate is a failed row (task, repeat, first line); the rest still run and are graded", async () => {
  const tasks = await loadSpecTasks();
  const r = await runSpecPilot({ ...base, tasks, repeats: 6, profile: "typical", generate: failing("typical", ["t7notes#3"]) });
  assert.equal(r.rows.length, 18);
  const failed = r.rows.filter((x) => x.failure !== undefined);
  assert.equal(failed.length, 1);
  assert.equal(failed[0]?.record.task, "t7notes");
  assert.equal(failed[0]?.record.repeat, 3);
  assert.equal(failed[0]?.failure, "osa --spec-only exited 23: The spec could not be written: context.md does not list these acceptance criteria in its mapping section: AC2, AC3.");
  assert.equal(failed[0]?.record.gap, null, "not graded, never 'no gap'");
  assert.equal(failed[0]?.grade.hasGap, null);
  assert.equal(r.rows.filter((x) => x.failure === undefined && x.record.gap !== null).length, 17);
  assert.match(renderPilot(r, "fake", "typical", 6, 1), /FAILED SPECS: 1 of 18[\s\S]*## Failed specs\n- t7notes repeat 4: osa --spec-only exited 23/);
});

test("G0 stays NO DATA when a failed spec could change the answer, and is not a FAIL on a graded shortfall of 17", async () => {
  const tasks = await loadSpecTasks();
  // clean: no spec has a gap. With all 18 graded G0 FAILS; with one missing it must say NO DATA.
  const whole = await runSpecPilot({ ...base, tasks, repeats: 6, profile: "clean" });
  assert.equal(g0Of(whole).verdict, "FAIL");
  const missing = await runSpecPilot({ ...base, tasks, repeats: 6, profile: "clean", generate: failing("clean", ["t6markup#0"]) });
  assert.equal(g0Of(missing).verdict, "NO DATA");
  assert.match(missing.score.decision, /^NO DECISION/);
  // typical: 6 gaps at the even repeats of T6 and T7. Losing a gap spec leaves 5 and 17 graded: NO DATA, not FAIL and not PASS.
  const lostGap = await runSpecPilot({ ...base, tasks, repeats: 6, profile: "typical", generate: failing("typical", ["t6markup#0"]) });
  assert.equal(g0Of(lostGap).verdict, "NO DATA");
  // Losing a spec without a gap leaves the 6 gaps in place: the existing rule (PASS as soon as 6 gaps are seen) still holds.
  const lostClean = await runSpecPilot({ ...base, tasks, repeats: 6, profile: "typical", generate: failing("typical", ["t6markup#1"]) });
  assert.equal(g0Of(lostClean).verdict, "PASS");
  // every spec failing: nothing graded
  const none = await runSpecPilot({ ...base, tasks: [await loadSpecTask("t8jobs")], repeats: 2, profile: "gappy", generate: () => Promise.reject(new Error("down")) });
  assert.equal(none.rows.length, 2);
  assert.ok(none.rows.every((x) => x.failure === "down" && x.record.gap === null));
  assert.equal(g0Of(none).verdict, "NO DATA");
});

test("the result is handed out after the controls and after every spec, and specs and the controls are saved as they are produced", async () => {
  const tasks = [await loadSpecTask("t6markup"), await loadSpecTask("t8jobs")];
  const out = await mkdtemp(join(tmpdir(), "spec-pilot-ckpt-"));
  const seen: { rows: number; planned: number; specFiles: string[] }[] = [];
  const r = await runSpecPilot({
    ...base,
    tasks,
    repeats: 2,
    profile: "typical",
    outDir: out,
    generate: failing("typical", ["t6markup#1"]),
    onCheckpoint: async (p) => {
      seen.push({ rows: p.rows.length, planned: p.planned, specFiles: (await readdir(join(out, "specs"))).sort() });
      assert.equal((JSON.parse(await readFile(join(out, "controls.json"), "utf8")) as { pass: boolean }).pass, true, "controls are saved before the first spec");
    },
  });
  assert.deepEqual(seen.map((x) => x.rows), [0, 1, 2, 3, 4]);
  assert.ok(seen.every((x) => x.planned === 4));
  assert.deepEqual(seen[2]?.specFiles, ["t6markup-1.md"], "the failed spec has no file");
  assert.deepEqual(seen[4]?.specFiles, ["t6markup-1.md", "t8jobs-1.md", "t8jobs-2.md"]);
  assert.equal(r.rows.length, 4);
  assert.equal(await readFile(join(out, "specs", "t8jobs-2.md"), "utf8"), (await generateFake(tasks[1] as TaskDef, await loadAnswerSheet(tasks[1] as TaskDef), "typical", 1)).specMd);
  // a result saved before the end says so
  const early = renderPilot({ ...r, rows: r.rows.slice(0, 1) }, "fake", "typical", 2, 1);
  assert.match(early, /UNFINISHED: 1 of 4 specs are done/);
});

test("a crash after some specs leaves their files and the last checkpoint on disk", async () => {
  const tasks = [await loadSpecTask("t8jobs")];
  const out = await mkdtemp(join(tmpdir(), "spec-pilot-crash-"));
  let last = 0;
  await assert.rejects(
    runSpecPilot({ ...base, tasks, repeats: 3, profile: "typical", outDir: out, onCheckpoint: (p) => { last = p.rows.length; return last === 2 ? Promise.reject(new Error("disk full")) : Promise.resolve(); } }),
    /disk full/,
  );
  assert.deepEqual((await readdir(join(out, "specs"))).sort(), ["t8jobs-1.md", "t8jobs-2.md"]);
});
