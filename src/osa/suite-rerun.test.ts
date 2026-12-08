// SS2 and SS3 against a real `node --test` project: a failed phase run is judged only after the failed tests alone were run once more; a pass on
// that re-run is `flaky`, never a pass; and "pre-existing" means the same tests failed in the baseline.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OsaConfig } from "../domain/osa-config.ts";
import { runProcess } from "../util/exec.ts";
import { tempGitRepo } from "./fixtures.test.ts";
import { createPin, type TestCommandPin } from "./test-command.ts";
import { readSuiteRuns, runTestSuite, type RunTestSuiteInput } from "./test-runner.ts";
import { createSuiteGate, compareWithBaseline, type SuiteRunMirror } from "./suite-gate.ts";

// This file runs under `node --test`, which marks its children; a nested `node --test` would then report to the parent instead of running. The tests below
// need the real thing, so the pinned command gets an environment without that marker.
const CLEAN_ENV: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== "NODE_TEST_CONTEXT"));
const runClean = (input: RunTestSuiteInput) => runTestSuite({ ...input, env: CLEAN_ENV });

const RUN_ID = "99999999-9999-4999-8999-999999999999";
const NOW = new Date("2026-01-01T00:00:00.000Z");
const CONFIG = OsaConfig.parse({});
const events = { emit: async (): Promise<void> => undefined };

async function repo(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await tempGitRepo();
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
}

async function git(dir: string, args: readonly string[]): Promise<void> {
  const result = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 60_000 });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
}

async function commitFile(dir: string, rel: string, text: string): Promise<void> {
  const abs = join(dir, rel);
  await mkdir(join(abs, ".."), { recursive: true });
  await writeFile(abs, text, "utf8");
  await git(dir, ["add", rel]);
  await git(dir, ["commit", "--quiet", "-m", `change ${rel}`]);
}

/** The repository's own `node --test`, pinned as an argv with no shell. */
function nodeTestPin(file: string): TestCommandPin {
  const base = createPin(RUN_ID, { status: "configured", argv: [process.execPath, "--test", file], source: "config", script: null }, CONFIG, NOW);
  return { ...base, timeout_ms: 60_000, approved: true, approved_at: NOW.toISOString() };
}

function mirror(): { mirrored: { result: string }[]; measurements: SuiteRunMirror } {
  const mirrored: { result: string }[] = [];
  return { mirrored, measurements: { recordSuiteRun: async (entry) => void mirrored.push(entry) } };
}

// A test that fails the first time it runs and passes afterwards, a test that always fails, and one that always passes.
const FLAKY_TEST = `import { test } from "node:test";
import { existsSync, writeFileSync } from "node:fs";
test("flaky one", () => {
  if (!existsSync("seen.flag")) { writeFileSync("seen.flag", "x"); throw new Error("first time"); }
});
test("steady", () => {});
`;
const ALWAYS_A = `import { test } from "node:test";
test("always A", () => { throw new Error("a"); });
test("steady", () => {});
`;
const ALWAYS_AB = `import { test } from "node:test";
test("always A", () => { throw new Error("a"); });
test("always B", () => { throw new Error("b"); });
test("steady", () => {});
`;

test("SS2: a failed test that passes when run again alone is recorded as flaky, not as a pass, and the build carries on with a warning naming it", async (t) => {
  const dir = await repo(t);
  await commitFile(dir, "flaky.test.mjs", FLAKY_TEST);
  const { measurements, mirrored } = mirror();
  const gate = createSuiteGate({ repoDir: dir, osaRunId: RUN_ID, pin: nodeTestPin("flaky.test.mjs"), measurements, events, runTestSuiteFn: runClean });
  const verdict = await gate.verify({ phase: 1, phaseRunId: RUN_ID, point: "before_review" });
  assert.equal(verdict.kind, "flaky");
  if (verdict.kind !== "flaky") return;
  assert.deepEqual(verdict.flakyTests, ["flaky one"]);
  const store = await readSuiteRuns(dir, RUN_ID);
  const entry = store?.runs.at(-1);
  assert.equal(entry?.result, "flaky");
  assert.equal(entry?.rerun?.status, "passed");
  assert.deepEqual(entry?.flaky_tests, ["flaky one"]);
  assert.deepEqual(mirrored.map((m) => m.result), ["flaky"], "the measurement record sees a distinct state");
  assert.ok(gate.warnings.some((w) => /Flaky tests in phase 1: flaky one/.test(w)));
  // The same code state is not run again, and stays flaky rather than turning into a pass.
  const again = await gate.verify({ phase: 1, phaseRunId: RUN_ID, point: "acceptance" });
  assert.equal(again.kind, "flaky");
  assert.equal((await readSuiteRuns(dir, RUN_ID))?.runs.length, 1);
});

test("SS2: a test that fails again on the re-run is a failure with the re-run recorded, and only the failed test was selected", async (t) => {
  const dir = await repo(t);
  await commitFile(dir, "a.test.mjs", ALWAYS_A);
  const { measurements } = mirror();
  const gate = createSuiteGate({ repoDir: dir, osaRunId: RUN_ID, pin: nodeTestPin("a.test.mjs"), measurements, events, runTestSuiteFn: runClean });
  const verdict = await gate.verify({ phase: 1, phaseRunId: RUN_ID, point: "before_review" });
  assert.equal(verdict.kind, "not_passed");
  if (verdict.kind !== "not_passed") return;
  assert.deepEqual(verdict.failedTests, ["always A"]);
  assert.match(verdict.rerunNote ?? "", /run again and they failed again/);
  const entry = (await readSuiteRuns(dir, RUN_ID))?.runs.at(-1);
  assert.equal(entry?.result, "failed");
  assert.equal(entry?.rerun?.status, "failed");
});

test("SS2: where the failed tests cannot be selected the re-run is skipped and the record says so", async (t) => {
  const dir = await repo(t);
  const script = join(dir, "..", `fail-${String(Math.random()).slice(2)}.mjs`);
  await writeFile(script, "process.exit(1);\n", "utf8");
  t.after(() => rm(script, { force: true }));
  const base = createPin(RUN_ID, { status: "configured", argv: [process.execPath, script], source: "config", script: null }, CONFIG, NOW);
  const pin: TestCommandPin = { ...base, timeout_ms: 30_000, approved: true, approved_at: NOW.toISOString() };
  const outcome = await runTestSuite({ repoDir: dir, osaRunId: RUN_ID, pin, kind: "phase", phase: 1, phaseRunId: RUN_ID, env: CLEAN_ENV });
  assert.equal(outcome.entry.result, "failed");
  assert.equal(outcome.entry.rerun?.status, "skipped");
  assert.match(outcome.entry.rerun?.note ?? "", /were not run again/);
  assert.equal(outcome.entry.failed_tests, null, "no test names could be read");
});

test("SS3: only failures present in the baseline are pre-existing; any other failure is new and named", async (t) => {
  const dir = await repo(t);
  await commitFile(dir, "t.test.mjs", ALWAYS_A);
  const pin = nodeTestPin("t.test.mjs");
  const baseline = await runTestSuite({ repoDir: dir, osaRunId: RUN_ID, pin, kind: "baseline", phase: 0, phaseRunId: null, env: CLEAN_ENV });
  assert.equal(baseline.entry.result, "failed");
  assert.deepEqual(baseline.entry.failed_tests, ["always A"]);
  assert.equal(baseline.entry.rerun, undefined, "a baseline is never re-run");

  const { measurements } = mirror();
  const same = createSuiteGate({ repoDir: dir, osaRunId: RUN_ID, pin, measurements, events, runTestSuiteFn: runClean });
  const preExisting = await same.verify({ phase: 1, phaseRunId: RUN_ID, point: "before_review" });
  assert.equal(preExisting.kind === "not_passed" && preExisting.baseline, "pre_existing");

  await commitFile(dir, "t.test.mjs", ALWAYS_AB);
  const next = createSuiteGate({ repoDir: dir, osaRunId: RUN_ID, pin, measurements, events, runTestSuiteFn: runClean });
  const fresh = await next.verify({ phase: 2, phaseRunId: RUN_ID, point: "before_review" });
  assert.equal(fresh.kind, "not_passed");
  if (fresh.kind !== "not_passed") return;
  assert.equal(fresh.baseline, "new", "a different test failing is not pre-existing");
  assert.deepEqual(fresh.newFailures, ["always B"]);
  assert.deepEqual(fresh.failedTests, ["always A", "always B"]);
});

test("SS3: compareWithBaseline says could-not-compare when a side has no names, new when the baseline passed, cannot-tell with no baseline", () => {
  const entry = (over: Record<string, unknown>) => ({
    id: "11111111-1111-4111-8111-111111111111",
    kind: "baseline" as const,
    phase: 0,
    phase_run_id: null,
    tested_commit: "a".repeat(40),
    result: "failed" as const,
    exit_code: 1,
    duration_ms: 1,
    started_at: NOW.toISOString(),
    ended_at: NOW.toISOString(),
    command_sha256: "c".repeat(64),
    output_log: null,
    ...over,
  });
  const sha = "c".repeat(64);
  assert.equal(compareWithBaseline([entry({ failed_tests: ["a"] })], sha, { failedTests: null }).label, "cannot_compare");
  assert.equal(compareWithBaseline([entry({ failed_tests: null })], sha, { failedTests: ["a"] }).label, "cannot_compare");
  assert.equal(compareWithBaseline([entry({})], sha, { failedTests: ["a"] }).label, "cannot_compare", "an old entry with no names");
  assert.equal(compareWithBaseline([entry({ result: "passed" })], sha, { failedTests: ["a"] }).label, "new");
  assert.equal(compareWithBaseline([entry({ result: "timed_out" })], sha, { failedTests: ["a"] }).label, "cannot_tell");
  assert.equal(compareWithBaseline([], sha, { failedTests: ["a"] }).label, "cannot_tell");
  assert.equal(compareWithBaseline([entry({ failed_tests: ["a", "b"] })], sha, { failedTests: ["b"] }).label, "pre_existing");
});
