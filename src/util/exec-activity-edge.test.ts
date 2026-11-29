// Edge cases of the build-turn activity watchdog: slow, throwing and failing probes, a stall window above the ceiling, a process that
// exits while a round is in flight, the cancel scope, and probes that never overlap. Windows are stretched by `loadScale()` (1 when idle).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCancelScope, runProcess } from "./exec.ts";
import { isPidAlive } from "./process-tree.ts";
import type { ActivityProbe } from "./exec.ts";
import { processTreeProbe, sessionLogTargets } from "../dispatch/activity.ts";
import { describeStop } from "../dispatch/failure-kind.ts";
import { resolveTurnLimits } from "../domain/turn-limits.ts";
import { fakeEnv, loadScale, silentAfterHello, writeScript } from "../dispatch/fake-provider-kit.test.ts";

const POLL_MS = 50;

async function withTmp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "osa-activity-edge-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function monitored(script: string, cwd: string, probes: readonly ActivityProbe[], stallMs: number, ceilingMs: number) {
  return runProcess({ command: process.execPath, args: [script], cwd, env: fakeEnv(), timeoutMs: ceilingMs, activity: { stallMs, pollMs: POLL_MS, probes } });
}

test("a probe slower than three stall windows that reports busy does not cause a stall", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(1800 * k));
    const slow: ActivityProbe = {
      kind: "child_process",
      async sample() {
        await new Promise((r) => setTimeout(r, 1000 * k));
        return { busy: true, detail: "slow but alive" };
      },
    };
    const raw = await monitored(script, dir, [slow], 300 * k, 15_000);
    assert.equal(raw.exitCode, 0);
    assert.equal(raw.stop, undefined);
  });
});

test("throwing and failing probes do not crash the run; a silent fake still stalls and at most 3 errors are listed", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(60_000));
    const throwing: ActivityProbe = { kind: "file_change", sample: () => Promise.reject(new Error("boom")) };
    const errors = ["e1", "e2", "e3", "e4"].map((e): ActivityProbe => ({ kind: "session_log", sample: () => Promise.resolve({ error: `probe ${e} failed` }) }));
    const raw = await monitored(script, dir, [throwing, ...errors], 400 * k, 15_000);
    assert.equal(raw.stop?.reason, "stall");
    assert.equal(raw.stop?.probeErrors.length, 3);
    const text = describeStop(raw.stop as NonNullable<typeof raw.stop>);
    assert.match(text, /Some activity checks could not run:/);
    assert.match(text, /boom|probe e1 failed/);
    assert.doesNotMatch(text, /probe e4 failed/);
  });
});

test("a stall window above the ceiling: the ceiling decides, through clamping and directly", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(60_000));
    const limits = resolveTurnLimits({ timeoutMs: 800 * k, stallMs: 5000 * k });
    assert.equal(limits.stallMs, 800 * k);
    const [clamped, direct] = await Promise.all([
      monitored(script, dir, [], limits.stallMs, limits.ceilingMs),
      monitored(script, dir, [], 5000 * k, 800 * k),
    ]);
    assert.equal(clamped.stop?.reason, "ceiling");
    assert.equal(direct.stop?.reason, "ceiling");
  });
});

test("a process that exits while a probe round is in flight settles normally, without an unhandled rejection", { timeout: 20_000 }, async () => {
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "quick.mjs", `process.stdout.write("done\\n");\n`);
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown): void => void rejections.push(reason);
    process.on("unhandledRejection", onRejection);
    try {
      const slow: ActivityProbe = {
        kind: "file_change",
        async sample() {
          await new Promise((r) => setTimeout(r, 400));
          throw new Error("late failure");
        },
      };
      const raw = await monitored(script, dir, [slow], 60_000, 15_000);
      await new Promise((r) => setTimeout(r, 600));
      assert.equal(raw.exitCode, 0);
      assert.equal(raw.stop, undefined);
      assert.deepStrictEqual(rejections, []);
    } finally {
      process.off("unhandledRejection", onRejection);
    }
  });
});

test("probe rounds never overlap, even when a probe is slower than the poll interval", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(1500 * k));
    let inFlight = 0;
    let maxInFlight = 0;
    let calls = 0;
    const slow: ActivityProbe = {
      kind: "child_process",
      async sample() {
        calls += 1;
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 4 * POLL_MS));
        inFlight -= 1;
        return { busy: true, detail: "alive" };
      },
    };
    const raw = await monitored(script, dir, [slow], 400 * k, 15_000);
    assert.equal(raw.exitCode, 0);
    assert.ok(calls >= 2);
    assert.equal(maxInFlight, 1);
  });
});

test("aborting the cancel scope kills a monitored run promptly, with no stop recorded", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(60_000));
    const controller = new AbortController();
    const t0 = Date.now();
    const pending = runCancelScope(controller.signal, () => monitored(script, dir, [], 10_000 * k, 15_000 * k));
    setTimeout(() => controller.abort(), 700 * k);
    const raw = await pending;
    assert.ok(Date.now() - t0 < 12_000, "the result arrives promptly after the abort");
    assert.equal(raw.stop, undefined);
    assert.notEqual(raw.exitCode, 0);
  });
});

test("a process-table listing that fails is no evidence: a silent fake still stalls and the error is kept", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(60_000));
    const probe = processTreeProbe(() => Promise.resolve({ error: "ps: listing unavailable" }));
    const raw = await monitored(script, dir, [probe], 400 * k, 15_000);
    assert.equal(raw.stop?.reason, "stall");
    assert.deepStrictEqual(raw.stop?.probeErrors, ["ps: listing unavailable"]);
  });
});

test("a tracked PID of the test runner itself is never killed by a stop", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "s.mjs", silentAfterHello(60_000));
    const hostile: ActivityProbe = { kind: "child_process", sample: () => Promise.resolve(null), trackedPids: () => [process.pid] };
    const raw = await monitored(script, dir, [hostile], 400 * k, 15_000);
    assert.equal(raw.stop?.reason, "stall");
    assert.ok(isPidAlive(process.pid), "the test runner is still running");
  });
});

test("opencode session-log targets on win32 without LOCALAPPDATA are empty", { skip: process.platform !== "win32" }, () => {
  assert.deepStrictEqual(sessionLogTargets({ provider: "opencode-cli", repoDir: "r", cwd: "r", env: {}, homeDir: "h" }), []);
});
