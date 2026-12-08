// The test-suite time limit: explicit versus default config, the limit scaled from a measured baseline, the cap, the fallback, the plan warning,
// the carry-on re-read, and that a limit edit never touches the command pin or its approval.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DEFAULT_TEST_TIMEOUT_MS, MAX_TEST_TIMEOUT_MS, OsaConfig } from "../domain/osa-config.ts";
import { suiteRunsPath } from "../util/paths.ts";
import { checkTestCommandDrift, createPin, describeTestCommand, readPin, writePin, type TestCommandPin } from "./test-command.ts";
import { lastKnownSuiteMs, LIMIT_WARN_SHARE, phaseLimit, pinForPhaseRun, refreshPinLimit, suiteLimitWarning } from "./test-limit.ts";
import { appendEntry, type SuiteRunEntry } from "./test-runner.ts";

const RUN_ID = "88888888-8888-4888-8888-888888888888";
const OTHER_RUN_ID = "99999999-9999-4999-8999-999999999999";
const NOW = new Date("2026-01-01T00:00:00.000Z");
const MIN = 60_000;
const SHA = "a".repeat(64);

async function dirFor(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "osa-limit-")));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
}

function pinWith(tests: Record<string, unknown>, runId = RUN_ID): TestCommandPin {
  const config = OsaConfig.parse({ tests });
  const base = createPin(runId, { status: "configured", argv: ["node", "suite.js"], source: "config", script: null }, config, NOW);
  return { ...base, approved: true, approved_at: NOW.toISOString() };
}

function baselineEntry(durationMs: number | null, result: SuiteRunEntry["result"] = "passed", extra: Partial<SuiteRunEntry> = {}): SuiteRunEntry {
  return {
    id: crypto.randomUUID(),
    kind: "baseline",
    phase: 0,
    phase_run_id: null,
    tested_commit: "b".repeat(40),
    result,
    exit_code: result === "passed" ? 0 : 1,
    duration_ms: durationMs,
    started_at: NOW.toISOString(),
    ended_at: NOW.toISOString(),
    command_sha256: createPin(RUN_ID, { status: "configured", argv: ["node", "suite.js"], source: "config", script: null }, OsaConfig.parse({}), NOW).command_sha256,
    output_log: null,
    ...extra,
  };
}

test("config: tests.timeoutMs is absent by default and kept when set; the bounds still apply", () => {
  assert.equal(OsaConfig.parse({}).tests.timeoutMs, undefined);
  assert.equal(OsaConfig.parse({ tests: { baseline: false } }).tests.timeoutMs, undefined);
  assert.equal(OsaConfig.parse({ tests: { timeoutMs: 600_000 } }).tests.timeoutMs, 600_000);
  assert.equal(OsaConfig.parse({ tests: { timeoutMs: MAX_TEST_TIMEOUT_MS } }).tests.timeoutMs, MAX_TEST_TIMEOUT_MS);
  assert.throws(() => OsaConfig.parse({ tests: { timeoutMs: 5_000 } }));
  assert.throws(() => OsaConfig.parse({ tests: { timeoutMs: MAX_TEST_TIMEOUT_MS + 1 } }));
});

test("pin: the source is recorded; an explicit limit and a default one differ only in timeout_source", () => {
  const dflt = pinWith({});
  assert.equal(dflt.timeout_ms, DEFAULT_TEST_TIMEOUT_MS);
  assert.equal(dflt.timeout_source, "default");
  const explicit = pinWith({ timeoutMs: 900_000 });
  assert.equal(explicit.timeout_ms, 900_000);
  assert.equal(explicit.timeout_source, "config");
});

test("existing config unchanged: an explicit limit is used as is, whatever the baseline measured", () => {
  const pin = pinWith({ timeoutMs: 600_000 });
  const slow = [baselineEntry(50 * MIN)];
  assert.deepEqual(phaseLimit(pin, slow), { timeoutMs: 600_000, scaled: false, fallbackReason: null });
  // An explicit value equal to the default is still explicit.
  assert.equal(phaseLimit(pinWith({ timeoutMs: DEFAULT_TEST_TIMEOUT_MS }), slow).timeoutMs, DEFAULT_TEST_TIMEOUT_MS);
});

test("a pin saved before timeout_source existed: the default value counts as default, any other value as set by the user", () => {
  const { timeout_source: _drop, ...legacyDefault } = pinWith({});
  const { timeout_source: _drop2, ...legacyExplicit } = pinWith({ timeoutMs: 900_000 });
  assert.equal(phaseLimit(legacyDefault, [baselineEntry(25 * MIN)]).timeoutMs, 50 * MIN);
  assert.equal(phaseLimit(legacyExplicit, [baselineEntry(25 * MIN)]).timeoutMs, 900_000);
});

test("default limit: the phase limit is max(30 minutes, 2 x the baseline), capped at the maximum", () => {
  const pin = pinWith({});
  assert.deepEqual(phaseLimit(pin, [baselineEntry(28 * MIN)]), { timeoutMs: 56 * MIN, scaled: true, fallbackReason: null });
  // A quick suite never lowers the limit.
  assert.deepEqual(phaseLimit(pin, [baselineEntry(5 * MIN)]), { timeoutMs: DEFAULT_TEST_TIMEOUT_MS, scaled: false, fallbackReason: null });
  assert.equal(phaseLimit(pin, [baselineEntry(15 * MIN)]).timeoutMs, DEFAULT_TEST_TIMEOUT_MS);
  // The cap.
  assert.equal(phaseLimit(pin, [baselineEntry(MAX_TEST_TIMEOUT_MS)]).timeoutMs, MAX_TEST_TIMEOUT_MS);
  assert.equal(phaseLimit(pin, [baselineEntry(MAX_TEST_TIMEOUT_MS / 2 + 1)]).timeoutMs, MAX_TEST_TIMEOUT_MS);
  // A failing baseline still measured the duration.
  assert.equal(phaseLimit(pin, [baselineEntry(28 * MIN, "failed")]).timeoutMs, 56 * MIN);
});

test("default limit: no baseline, or one that did not finish, falls back to the flat default and says why", () => {
  const pin = pinWith({});
  for (const runs of [null, [], [baselineEntry(null, "could_not_start")], [baselineEntry(30 * MIN, "timed_out")], [baselineEntry(1000, "cancelled")]]) {
    const limit = phaseLimit(pin, runs);
    assert.equal(limit.timeoutMs, DEFAULT_TEST_TIMEOUT_MS);
    assert.equal(limit.scaled, false);
    assert.match(limit.fallbackReason ?? "", /baseline/);
  }
  // A baseline of a different command is not used.
  assert.equal(phaseLimit(pin, [baselineEntry(28 * MIN, "passed", { command_sha256: SHA })]).timeoutMs, DEFAULT_TEST_TIMEOUT_MS);
});

test("pinForPhaseRun reads the saved baseline: the phase run gets the scaled limit, the stored pin is not changed", async (t) => {
  const dir = await dirFor(t);
  const pin = pinWith({});
  await writePin(dir, pin);
  assert.equal((await pinForPhaseRun(dir, RUN_ID, pin)).timeout_ms, DEFAULT_TEST_TIMEOUT_MS, "no store yet: the flat default");
  await appendEntry(dir, RUN_ID, baselineEntry(40 * MIN));
  const phasePin = await pinForPhaseRun(dir, RUN_ID, pin);
  assert.equal(phasePin.timeout_ms, 80 * MIN);
  assert.equal(phasePin.command_sha256, pin.command_sha256);
  assert.equal((await readPin(dir, RUN_ID))?.timeout_ms, DEFAULT_TEST_TIMEOUT_MS);
  // An explicit limit is returned untouched.
  const explicit = pinWith({ timeoutMs: 600_000 });
  assert.equal(await pinForPhaseRun(dir, RUN_ID, explicit), explicit);
});

test("plan warning: shown at 60% of the limit and above, not below, and not without a known duration", () => {
  const limit = DEFAULT_TEST_TIMEOUT_MS;
  const at = Math.ceil(limit * LIMIT_WARN_SHARE);
  const warning = suiteLimitWarning(at, limit);
  assert.ok(warning !== null && warning.includes("tests.timeoutMs") && warning.includes("too short"), String(warning));
  assert.ok(suiteLimitWarning(limit, limit) !== null);
  assert.equal(suiteLimitWarning(at - 1, limit), null);
  assert.equal(suiteLimitWarning(1000, limit), null);
  assert.equal(suiteLimitWarning(null, limit), null);
});

test("lastKnownSuiteMs: the run's own baseline first, else the newest baseline of another run, else null", async (t) => {
  const dir = await dirFor(t);
  assert.equal(await lastKnownSuiteMs(dir, RUN_ID), null);
  await appendEntry(dir, OTHER_RUN_ID, baselineEntry(10 * MIN, "passed", { started_at: "2026-01-01T00:00:00.000Z" }));
  await appendEntry(dir, OTHER_RUN_ID, baselineEntry(20 * MIN, "passed", { started_at: "2026-02-01T00:00:00.000Z" }));
  await appendEntry(dir, OTHER_RUN_ID, baselineEntry(99 * MIN, "timed_out", { started_at: "2026-03-01T00:00:00.000Z" }));
  assert.equal(await lastKnownSuiteMs(dir, RUN_ID), 20 * MIN);
  await appendEntry(dir, RUN_ID, baselineEntry(5 * MIN));
  assert.equal(await lastKnownSuiteMs(dir, RUN_ID), 5 * MIN);
  // A broken record of another run is skipped, never thrown.
  const broken = suiteRunsPath(dir, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  await mkdir(dirname(broken), { recursive: true });
  await writeFile(broken, "{", "utf8");
  assert.equal(await lastKnownSuiteMs(dir, RUN_ID), 5 * MIN);
});

test("describeTestCommand: a default limit says it scales; an explicit one states the flat limit", () => {
  const scaled = describeTestCommand(pinWith({})).join(" ");
  assert.match(scaled, /twice the baseline/);
  assert.match(scaled, /tests\.timeoutMs/);
  const flat = describeTestCommand(pinWith({ timeoutMs: 600_000 })).join(" ");
  assert.match(flat, /limits each run to 10 minutes/);
  assert.doesNotMatch(flat, /twice/);
});

test("carry-on: an edited tests.timeoutMs is re-read and returned as a change; the command pin and approval are untouched", async (t) => {
  const dir = await dirFor(t);
  const pin = pinWith({ timeoutMs: 600_000 });
  await writePin(dir, pin);
  const edited = await refreshPinLimit(dir, pin, OsaConfig.parse({ tests: { timeoutMs: 1_200_000 } }));
  assert.deepEqual(edited.change, { old: 600_000, new: 1_200_000 });
  const saved = await readPin(dir, RUN_ID);
  assert.equal(saved?.timeout_ms, 1_200_000);
  assert.equal(saved?.timeout_source, "config");
  assert.equal(saved?.approved, true);
  assert.equal(saved?.approved_at, pin.approved_at);
  assert.equal(saved?.command_sha256, pin.command_sha256);
  assert.deepEqual(saved?.argv, pin.argv);
  assert.deepEqual(saved?.drift, []);
  // The drift check sees nothing: a limit edit is not a command change.
  assert.deepEqual(await checkTestCommandDrift(dir, edited.pin, OsaConfig.parse({ tests: { command: ["node", "suite.js"], timeoutMs: 1_200_000 } }), 1), []);
});

test("carry-on: nothing changed means no change and no write; removing the explicit limit goes back to the default", async (t) => {
  const dir = await dirFor(t);
  const pin = pinWith({ timeoutMs: 600_000 });
  await writePin(dir, pin);
  const same = await refreshPinLimit(dir, pin, OsaConfig.parse({ tests: { timeoutMs: 600_000 } }));
  assert.equal(same.change, null);
  assert.equal(same.pin, pin);
  const dflt = pinWith({});
  const stillDefault = await refreshPinLimit(dir, dflt, OsaConfig.parse({}));
  assert.equal(stillDefault.change, null);
  const removed = await refreshPinLimit(dir, pin, OsaConfig.parse({}));
  assert.deepEqual(removed.change, { old: 600_000, new: DEFAULT_TEST_TIMEOUT_MS });
  assert.equal(removed.pin.timeout_source, "default");
  const added = await refreshPinLimit(dir, dflt, OsaConfig.parse({ tests: { timeoutMs: 900_000 } }));
  assert.deepEqual(added.change, { old: DEFAULT_TEST_TIMEOUT_MS, new: 900_000 });
});
