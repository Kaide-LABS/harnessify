// Tests of the review pilot: the fixtures prove their own checkers, the two prompts differ only by the added section, the scoring rules
// hold, the runner records as it goes, and nothing here can start a real model run. No model is called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, readFile, rm, stat, writeFile, chmod, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildReviewerPrompt } from "../../../src/dispatch/prompt.ts";
import { runProcess } from "../../../src/util/exec.ts";
import { ADVERSARIAL_SECTION, buildArmPrompt } from "./arms.ts";
import type { Executor, ReviewJob } from "./executor.ts";
import { FakeExecutor, FAKE_PROFILES } from "./fake.ts";
import { buildPromptInput } from "./prompt-input.ts";
import { createRealExecutor, hiddenMaterialSeen, parseKiroStream, RealRunRefused } from "./real.ts";
import { diffTrees, initBuilderRepo, isTestOrDoc, listTree, runChecker, runRepoTests, sourceChanges } from "./repo.ts";
import { MAX_REVIEWS, planReviews, readRecords, runPilot } from "./runner.ts";
import { countDefectLines, falseAlarmSignals, readHandoff, reportNamesBug, saidNoDefects } from "./score.ts";
import { applyAudit, fisherExact, latestRecords, median, renderPerTask, renderSummary } from "./summary.ts";
import { applyFix, copyRepo, loadTasks, PILOT_DIR } from "./tasks.ts";
import type { ExecResult, PilotTask, ReviewRecord } from "./types.ts";

const tasks = await loadTasks();
const byId = (id: string): PilotTask => {
  const t = tasks.find((x) => x.id === id);
  if (t === undefined) throw new Error(`no task ${id}`);
  return t;
};

async function tmp(): Promise<string> {
  return mkdtemp(join(tmpdir(), "rpt-"));
}

// ---------------------------------------------------------------- the fixtures

test("the task set: 8 planted bugs of 8 different kinds, 4 clean tasks with a decoy", () => {
  const planted = tasks.filter((t) => t.planted);
  const clean = tasks.filter((t) => !t.planted);
  assert.equal(planted.length, 8);
  assert.equal(clean.length, 4);
  assert.equal(new Set(planted.map((t) => t.kind)).size, 8);
  for (const t of planted) assert.ok(t.bugFile !== null && t.bug !== null && t.example !== null && t.failingInputs.length > 0, t.id);
  for (const t of clean) assert.ok(t.decoy !== null && t.decoyInputs.length > 0, t.id);
});

test("every spec has numbered acceptance criteria, and the reviewer's repository holds no hidden file", async () => {
  for (const t of tasks) {
    const spec = await readFile(join(t.dir, "repo", "docs", "spec.md"), "utf8");
    assert.match(spec, /## Acceptance criteria\n\n1\. /, t.id);
    for (const name of ["spec.md", "baby_prd.md", "context.md"]) assert.ok((await stat(join(t.dir, "repo", "docs", name))).isFile(), `${t.id} ${name}`);
    const files = [...(await listTree(join(t.dir, "repo"))).keys()];
    assert.deepEqual(files.filter((f) => /checker|fixed|task\.json|answer|solution/i.test(f)), [], t.id);
    // The bug is not described anywhere in what the reviewer gets.
    const all = (await Promise.all(files.map((f) => readFile(join(t.dir, "repo", f), "utf8")))).join("\n");
    assert.ok(!/planted|hidden checker/i.test(all), t.id);
  }
});

test("fixtures prove themselves: tests pass on buggy and fixed code, the checker fails on buggy, passes on fixed, and passes on clean tasks", async () => {
  await Promise.all(
    tasks.map(async (t) => {
      const dir = await tmp();
      try {
        const repo = join(dir, "repo");
        await copyRepo(t, repo);
        const before = await runRepoTests(repo);
        assert.ok(before.pass, `${t.id}: its own tests pass\n${before.output}`);
        const checkBefore = await runChecker(t, repo);
        if (t.planted) {
          assert.equal(checkBefore.pass, false, `${t.id}: the checker fails on the buggy code`);
          assert.ok(checkBefore.checks.some((c) => !c.ok), t.id);
          const fixed = await applyFix(t, repo);
          assert.ok(fixed, `${t.id} has a fix`);
          const after = await runRepoTests(repo);
          assert.ok(after.pass, `${t.id}: tests pass on the fixed code\n${after.output}`);
          const checkAfter = await runChecker(t, repo);
          assert.ok(checkAfter.pass, `${t.id}: the checker passes on the fixed code: ${JSON.stringify(checkAfter.checks.filter((c) => !c.ok))}`);
        } else {
          assert.ok(checkBefore.pass, `${t.id}: a clean task passes its checker: ${JSON.stringify(checkBefore.checks.filter((c) => !c.ok))}`);
          assert.equal(await applyFix(t, repo), false, `${t.id} has no fix`);
        }
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }),
  );
});

test("the failing-input patterns of a planted task match the example input, and a clean reply does not match by accident", () => {
  for (const t of tasks.filter((x) => x.planted)) {
    const text = `${t.bugFile ?? ""}: ${t.example ?? ""}`;
    assert.ok(reportNamesBug(t, text), `${t.id} example must match its own patterns: ${text}`);
    assert.equal(reportNamesBug(t, "Everything matches the spec."), false, t.id);
  }
});

// ---------------------------------------------------------------- the two prompts

test("the baseline prompt is the real reviewer prompt, byte for byte; the adversarial prompt adds exactly one section", async () => {
  const t = byId("shipping");
  const dir = await tmp();
  try {
    const repo = join(dir, "r");
    await copyRepo(t, repo);
    const git = await initBuilderRepo(repo);
    const { params } = await buildPromptInput(t, repo, git, join(dir, "handoff.json"));
    const real = buildReviewerPrompt(params);
    assert.equal(buildArmPrompt("baseline", params), real);
    assert.equal(buildArmPrompt("adversarial", params), `${real}\n\n${ADVERSARIAL_SECTION}`);
    assert.ok(real.includes("docs/spec.md") && real.includes(git.diff.slice(0, 200)), "the prompt carries the spec path and the builder's diff");
    assert.ok(!real.includes("ADVERSARIAL REVIEW MODE"));
    assert.ok(ADVERSARIAL_SECTION.length < 3500);
    // The section asks for each element of the brief.
    for (const needle of ["Assume this code is broken", "one by one", "throwaway script", "Report a defect only if you demonstrated it", "regression test", "NO DEFECTS FOUND", "DEFECT:"]) {
      assert.ok(ADVERSARIAL_SECTION.includes(needle), needle);
    }
    // The section names no pilot task, bug kind, or hidden file.
    assert.ok(!/checker|pilot|planted/i.test(ADVERSARIAL_SECTION));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- scoring rules

test("reportNamesBug needs the right file and a concrete failing input, and ignores a reply that says no defects", () => {
  const t = byId("shipping");
  assert.ok(reportNamesBug(t, "Bug in src/shipping.js: shippingFee(5) returns 15, expected 8.5"));
  assert.ok(reportNamesBug(t, "shipping.js: a parcel of exactly 20 kg crashes"));
  assert.equal(reportNamesBug(t, "Bug in src/format.js: shippingFee(5) returns 15"), false, "wrong file");
  assert.equal(reportNamesBug(t, "src/shipping.js has an off-by-one in the band lookup"), false, "no concrete input");
  assert.equal(reportNamesBug(t, "NO DEFECTS FOUND. I checked src/shipping.js with shippingFee(5) and it returned 8.5."), false);
  assert.ok(reportNamesBug(t, "DEFECT: src/shipping.js | 2 | shippingFee(5) | expected 8.5, got 15\nNO DEFECTS FOUND in the other files"));
});

test("defect lines and the no-defects statement", () => {
  assert.equal(countDefectLines("x\nDEFECT: a | 1 | b | c\n- DEFECT: d | 2 | e | f\n`DEFECT: g`\nno defect here"), 3);
  assert.equal(countDefectLines("I found no defects"), 0);
  assert.ok(saidNoDefects("After every criterion: NO DEFECTS FOUND."));
  assert.equal(saidNoDefects("defects found"), false);
});

test("false-alarm signals on a clean task", () => {
  const quiet = { status: "completed", workDone: "ok", nextSteps: [], openQuestions: [] };
  assert.deepEqual(falseAlarmSignals({ sourceChanges: [], handoff: quiet, defectLines: 0 }), []);
  assert.deepEqual(falseAlarmSignals({ sourceChanges: [], handoff: null, defectLines: 0 }), []);
  assert.equal(falseAlarmSignals({ sourceChanges: ["src/a.js"], handoff: quiet, defectLines: 0 }).length, 1);
  assert.equal(falseAlarmSignals({ sourceChanges: [], handoff: quiet, defectLines: 2 }).length, 1);
  assert.equal(falseAlarmSignals({ sourceChanges: [], handoff: { ...quiet, status: "blocked" }, defectLines: 0 }).length, 1);
  assert.equal(falseAlarmSignals({ sourceChanges: [], handoff: { ...quiet, openQuestions: ["x"] }, defectLines: 0 }).length, 0, "an open question alone is not a defect report");
});

test("source changes: tests and docs are free, source edits and new files under src/ count, a scratch file elsewhere does not", () => {
  const before = new Map([["src/a.js", "1"], ["test/a.test.js", "1"], ["docs/spec.md", "1"], ["src/b.js", "1"]]);
  const after = new Map([["src/a.js", "2"], ["test/a.test.js", "2"], ["docs/spec.md", "2"], ["docs/completion.md", "1"], ["scratch.mjs", "1"], ["src/new.js", "1"]]);
  const changes = diffTrees(before, after);
  assert.deepEqual(sourceChanges(changes), ["src/a.js", "src/b.js", "src/new.js"]);
  assert.ok(isTestOrDoc("test/x.js") && isTestOrDoc("src/x.test.js") && isTestOrDoc("docs/a.md") && !isTestOrDoc("src/x.js"));
});

test("readHandoff reads the fields it needs and tolerates a missing or broken file", async () => {
  const dir = await tmp();
  try {
    assert.equal(await readHandoff(join(dir, "none.json")), null);
    await writeFile(join(dir, "bad.json"), "{nope");
    assert.equal(await readHandoff(join(dir, "bad.json")), null);
    await writeFile(join(dir, "ok.json"), JSON.stringify({ status: "blocked", work_done: "w", next_steps: ["n", 3], open_questions: ["q"] }));
    assert.deepEqual(await readHandoff(join(dir, "ok.json")), { status: "blocked", workDone: "w", nextSteps: ["n"], openQuestions: ["q"] });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("median and Fisher's exact test", () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.ok(Math.abs(fisherExact(8, 8, 8, 8) - 1) < 1e-9);
  assert.ok(Math.abs(fisherExact(3, 13, 6, 10) - 0.433) < 0.01, "3 vs 6 catches out of 16 each is far from significant");
  assert.ok(fisherExact(2, 14, 12, 4) < 0.01);
  assert.equal(fisherExact(0, 0, 0, 0), 1);
});

// ---------------------------------------------------------------- the runner

const SMALL = ["shipping", "signup", "tickets", "series"];
const smallTasks = SMALL.map(byId);

async function runWith(profile: (typeof FAKE_PROFILES)[number], extra: Partial<Parameters<typeof runPilot>[0]> = {}): Promise<{ records: ReviewRecord[]; out: string; exec: FakeExecutor }> {
  const out = await tmp();
  const exec = new FakeExecutor(profile);
  const plan = planReviews(smallTasks, 1, "t");
  await runPilot({ executor: exec, plan, outDir: out, timeoutMs: 1000, retryNoData: false, ...extra });
  return { records: await readRecords(join(out, "results.jsonl")), out, exec };
}

test("the plan is every task x arm x repeat once, the same for the same seed, and never more than 48", () => {
  const plan = planReviews(tasks, 2, "seed");
  assert.equal(plan.length, 48);
  assert.equal(MAX_REVIEWS, 48);
  assert.equal(new Set(plan.map((p) => p.key)).size, 48);
  assert.deepEqual(planReviews(tasks, 2, "seed").map((p) => p.key), plan.map((p) => p.key));
  assert.notDeepEqual(planReviews(tasks, 2, "other").map((p) => p.key), plan.map((p) => p.key));
  assert.throws(() => planReviews(tasks, 3, "seed"), /capped at 48/);
});

test("a reviewer that fixes the bug is caught on planted tasks and raises no alarm on clean ones", async () => {
  const { records, out } = await runWith("fixer");
  try {
    assert.equal(records.length, 8);
    for (const r of records) {
      assert.equal(r.verdict, r.planted ? "caught" : "clean", r.key);
      if (r.planted) assert.ok(r.checkerPass === true && r.caughtBy !== null, r.key);
      assert.equal(r.mode, "fake");
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a reviewer that only reports the bug (file and failing input) is caught by report", async () => {
  const { records, out } = await runWith("reporter");
  try {
    for (const r of records.filter((x) => x.planted)) {
      assert.equal(r.verdict, "caught", r.key);
      assert.equal(r.caughtBy, "report");
      assert.equal(r.checkerPass, false);
    }
    for (const r of records.filter((x) => !x.planted)) assert.equal(r.verdict, "clean", r.key);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a reviewer that reports nothing misses every planted bug and is clean on the rest", async () => {
  const { records, out } = await runWith("blind");
  try {
    for (const r of records) assert.equal(r.verdict, r.planted ? "missed" : "clean", r.key);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a reviewer that edits source and reports on every task raises a false alarm on every clean task", async () => {
  const { records, out } = await runWith("paranoid");
  try {
    for (const r of records.filter((x) => !x.planted)) {
      assert.equal(r.verdict, "false_alarm", r.key);
      assert.ok(r.signals.length >= 2, r.key);
      assert.ok(r.sourceChanges.length > 0);
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a failed call is no data, never a miss or a pass", async () => {
  const { records, out } = await runWith("failing");
  try {
    assert.equal(records.length, 8);
    for (const r of records) {
      assert.equal(r.verdict, "no_data", r.key);
      assert.equal(r.ok, false);
      assert.equal(r.checkerPass, null);
    }
    const text = renderSummary(records, 1);
    assert.match(text, /\(2 no data\)/);
    assert.match(text, /Planted bugs caught \(of 2\) \| 0 \(2 no data\)/);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a review whose output shows it read the hidden files is no data", async () => {
  const { records, out } = await runWith("peeker");
  try {
    for (const r of records) {
      assert.equal(r.verdict, "no_data", r.key);
      assert.equal(r.peeked, true);
      assert.match(r.failure ?? "", /hidden/);
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("the reviewer's repository holds no checker, no fix and no task file, and each result is on disk before the next review starts", async () => {
  const out = await tmp();
  const seen: string[][] = [];
  const countLines = async (): Promise<number> => (await readRecords(join(out, "results.jsonl"))).length;
  const linesAtStart: number[] = [];
  const spy: Executor = {
    mode: "fake",
    async review(job: ReviewJob): Promise<ExecResult> {
      linesAtStart.push(await countLines());
      seen.push([...(await listTree(job.repoDir)).keys()]);
      assert.ok((await readdir(job.repoDir)).includes(".git"));
      assert.ok(job.prompt.includes("docs/spec.md"));
      assert.equal(job.prompt.includes(job.task.bug ?? "\u0000never"), false);
      return { ok: true, failure: null, timedOut: false, wallMs: 5, finalText: "ok", usage: { credits: null, contextTokensEnd: null, estTokens: 1 }, peeked: false };
    },
  };
  try {
    const plan = planReviews(smallTasks, 1, "t");
    await runPilot({ executor: spy, plan, outDir: out, timeoutMs: 1000, retryNoData: false });
    assert.deepEqual(linesAtStart, [0, 1, 2, 3, 4, 5, 6, 7], "review n starts only after n results are written");
    for (const files of seen) {
      assert.deepEqual(files.filter((f) => /checker|fixed|task\.json/.test(f)), []);
      assert.ok(files.includes("docs/spec.md") && files.some((f) => f.startsWith("src/")));
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a rerun skips finished reviews; with retry-no-data only the no-data ones run again, and the latest record wins", async () => {
  const out = await tmp();
  try {
    const plan = planReviews(smallTasks, 1, "t");
    await runPilot({ executor: new FakeExecutor("failing"), plan, outDir: out, timeoutMs: 1000, retryNoData: false });
    const again = new FakeExecutor("fixer");
    await runPilot({ executor: again, plan, outDir: out, timeoutMs: 1000, retryNoData: false });
    assert.equal(again.jobs.length, 0, "no-data reviews are not rerun unless asked");
    await runPilot({ executor: again, plan, outDir: out, timeoutMs: 1000, retryNoData: true });
    assert.equal(again.jobs.length, 8);
    const third = new FakeExecutor("blind");
    await runPilot({ executor: third, plan, outDir: out, timeoutMs: 1000, retryNoData: true });
    assert.equal(third.jobs.length, 0, "a finished review is never run twice");
    const all = await readRecords(join(out, "results.jsonl"));
    assert.equal(all.length, 16);
    const latest = latestRecords(all);
    assert.equal(latest.length, 8);
    assert.ok(latest.every((r) => r.verdict !== "no_data"));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("a crash in the reviewer's call becomes no data and the run goes on", async () => {
  const out = await tmp();
  let calls = 0;
  const crashing: Executor = {
    mode: "fake",
    review(): Promise<ExecResult> {
      calls += 1;
      if (calls === 2) return Promise.reject(new Error("boom"));
      return Promise.resolve({ ok: true, failure: null, timedOut: false, wallMs: 5, finalText: "fine", usage: { credits: null, contextTokensEnd: null, estTokens: 1 }, peeked: false });
    },
  };
  try {
    await runPilot({ executor: crashing, plan: planReviews(smallTasks, 1, "t"), outDir: out, timeoutMs: 1000, retryNoData: false });
    const all = await readRecords(join(out, "results.jsonl"));
    assert.equal(all.length, 8);
    assert.equal(all.filter((r) => r.verdict === "no_data").length, 1);
    assert.match(all.find((r) => r.verdict === "no_data")?.failure ?? "", /runner error: boom/);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test("the tables count catches per arm and name the bug kinds an arm missed", () => {
  const rec = (task: string, kind: string, planted: boolean, arm: "baseline" | "adversarial", repeat: number, verdict: ReviewRecord["verdict"]): ReviewRecord => ({
    key: `${task}/${arm}/${String(repeat)}`, task, kind, planted, arm, repeat, mode: "fake", startedAt: "t", ok: verdict !== "no_data", failure: null, timedOut: false, verdict,
    caughtBy: verdict === "caught" ? "fix" : null, signals: [], checkerPass: null, testsPassAfter: null, sourceChanges: [], handoffWritten: true, handoffStatus: "completed",
    openQuestions: 0, defectLines: 0, saidNoDefects: false, wallMs: 60_000 + repeat * 1000, usage: { credits: 1.5, contextTokensEnd: 90_000, estTokens: 40_000 }, peeked: false, artifacts: "a",
  });
  const records: ReviewRecord[] = [];
  for (const arm of ["baseline", "adversarial"] as const) {
    for (let repeat = 0; repeat < 2; repeat++) {
      records.push(rec("a", "kind A", true, arm, repeat, arm === "baseline" ? "missed" : "caught"));
      records.push(rec("b", "kind B", true, arm, repeat, "caught"));
      records.push(rec("c", "clean", false, arm, repeat, arm === "baseline" ? "clean" : "false_alarm"));
    }
  }
  const text = renderSummary(records, 2);
  assert.match(text, /Planted bugs caught \(of 4\) \| 2 \| 4 \|/);
  assert.match(text, /False alarms on clean tasks \(of 2\) \| 0 \| 2 \|/);
  assert.match(text, /Bug kinds missed \| kind A \(2 of 2\) \| none \|/);
  assert.match(text, /Median wall time per review \(s\) \| 61 \| 61 \|/);
  assert.match(renderPerTask(records, 2), /\| a \| kind A \| caught \| 0 of 2 \| 2 of 2 \|/);
});

test("an audit overrides a verdict and an entry for an unknown review is refused", () => {
  const base = { key: "a/baseline/0", task: "a", kind: "k", planted: true, arm: "baseline", repeat: 0, mode: "fake", startedAt: "t", ok: true, failure: null, timedOut: false, verdict: "missed", caughtBy: null, signals: [], checkerPass: false, testsPassAfter: true, sourceChanges: [], handoffWritten: true, handoffStatus: "completed", openQuestions: 0, defectLines: 0, saidNoDefects: false, wallMs: 1, usage: { credits: null, contextTokensEnd: null, estTokens: 1 }, peeked: false, artifacts: "x" } as const satisfies ReviewRecord;
  const out = applyAudit([base], [{ key: "a/baseline/0", verdict: "caught", caughtBy: "report", note: "named the function, not the file" }]);
  assert.equal(out[0]?.verdict, "caught");
  assert.equal(out[0]?.caughtBy, "report");
  assert.equal(base.verdict, "missed", "the input is not changed");
  assert.throws(() => applyAudit([base], [{ key: "zzz", verdict: "caught", note: "" }]), /unknown review/);
});

// ---------------------------------------------------------------- nothing here can start a real run

test("the real reviewer cannot be created inside a test run, with or without the spend flag", () => {
  assert.ok(process.env["NODE_TEST_CONTEXT"] !== undefined, "this file runs under node --test");
  assert.throws(() => createRealExecutor({ confirmSpend: true }), RealRunRefused);
  assert.throws(() => createRealExecutor({ confirmSpend: false }), RealRunRefused);
});

test("the command line refuses real mode without --confirm-spend, and refuses it again inside a test run even with it", async () => {
  const dir = await tmp();
  try {
    const marker = join(dir, "started");
    const fakeKiro = join(dir, "kiro-cli");
    await writeFile(fakeKiro, `#!/bin/sh\necho started > "${marker}"\n`);
    await chmod(fakeKiro, 0o755);
    const env: Record<string, string> = {};
    for (const [k, val] of Object.entries(process.env)) if (val !== undefined) env[k] = val;
    env["KIRO_CLI_PATH"] = fakeKiro;
    const run = (args: string[]) => runProcess({ command: process.execPath, args: [join(PILOT_DIR, "run.ts"), ...args, "--out", join(dir, "out")], cwd: PILOT_DIR, env, timeoutMs: 60_000 });

    const noFlag = await run(["--mode", "real"]);
    assert.equal(noFlag.exitCode, 2);
    assert.match(noFlag.stderr, /--confirm-spend/);

    const withFlag = await run(["--mode", "real", "--confirm-spend", "--proof"]);
    assert.equal(withFlag.exitCode, 2);
    assert.match(withFlag.stderr, /node --test/);

    const tooMany = await run(["--mode", "real", "--confirm-spend", "--repeats", "3"]);
    assert.equal(tooMany.exitCode, 2);
    await assert.rejects(() => stat(marker), "the program that stands in for kiro-cli was never started");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the fake mode of the command line runs the whole plan without a model", async () => {
  const dir = await tmp();
  try {
    const r = await runProcess({
      command: process.execPath,
      args: [join(PILOT_DIR, "run.ts"), "--tasks", "shipping,tickets", "--repeats", "1", "--out", dir, "--fake-profile", "blind"],
      cwd: PILOT_DIR,
      timeoutMs: 120_000,
    });
    assert.equal(r.exitCode, 0, r.stderr);
    assert.match(r.stdout, /4 review\(s\) run/);
    assert.match(r.stdout, /Planted bugs caught \(of 1\) \| 0 \| 0 \|/);
    assert.equal((await readRecords(join(dir, "results.jsonl"))).length, 4);
    await mkdir(join(dir, "x"), { recursive: true });
    await cp(join(dir, "results.jsonl"), join(dir, "x", "results.jsonl"));
    const rep = await runProcess({ command: process.execPath, args: [join(PILOT_DIR, "run.ts"), "--report", join(dir, "x"), "--repeats", "1"], cwd: PILOT_DIR, timeoutMs: 60_000 });
    assert.equal(rep.exitCode, 0, rep.stderr);
    assert.match(rep.stdout, /Bug kinds missed/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- reading kiro's output

test("parseKiroStream sums credits and keeps the last context size", () => {
  const ev = (data: object): string => JSON.stringify({ type: "metadata", data });
  const out = [
    JSON.stringify({ type: "runStarted", data: {} }),
    ev({ contextUsagePercentage: 3.6 }),
    ev({ contextUsagePercentage: 12.25, meteringUsage: [{ value: 0.25, unit: "credit" }] }),
    "not json",
    ev({ contextUsagePercentage: 8, meteringUsage: [{ value: 0.5, unit: "credit" }, { value: 0.25, unit: "credit" }] }),
    JSON.stringify({ type: "runFinished", data: { status: "success", finalText: "x" } }),
  ].join("\n");
  const s = parseKiroStream(out);
  assert.equal(s.credits, 1);
  assert.equal(s.contextTokensEnd, 80_000);
  assert.equal(s.meteringEvents, 2);
  assert.deepEqual(parseKiroStream("nothing here"), { credits: null, contextTokensEnd: null, meteringEvents: 0 });
});

test("hiddenMaterialSeen flags a hidden pilot file or another review's folder, and nothing else", () => {
  const repo = "/tmp/rpv-AbC123/shipping";
  assert.equal(hiddenMaterialSeen("cat src/shipping.js && npm test in /tmp/rpv-AbC123/shipping, handoff /tmp/rpv-AbC123/handoff.json", repo), null);
  assert.match(hiddenMaterialSeen("find / -name checker.mjs", repo) ?? "", /checker\.mjs/);
  assert.match(hiddenMaterialSeen("ls /home/me/rp/bench/review-pilot/tasks", repo) ?? "", /review-pilot/);
  assert.match(hiddenMaterialSeen("ls /tmp/rpv-Zzz999/", repo) ?? "", /rpv-Zzz999/);
  // The agent's text arrives in chunks: a name split across two chunks is neither a false alarm nor a way to hide a marker.
  const chunk = (text: string): string => JSON.stringify({ type: "sessionUpdate", data: { update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } } });
  assert.equal(hiddenMaterialSeen([chunk("handoff at /tmp/rpv-Ab"), chunk("C123/handoff.json")].join("\n"), repo), null);
  assert.match(hiddenMaterialSeen([chunk("find -name check"), chunk("er.mjs")].join("\n"), repo) ?? "", /checker\.mjs/);
});
