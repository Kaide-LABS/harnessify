// The build-turn activity watchdog in runProcess, exercised with fake provider CLIs and short injected windows (stall 400 ms, poll 50 ms):
// a silent process stalls, every kind of sign of life keeps a turn alive, and the hard ceiling stops a process that always looks busy.
// On a loaded machine (the full suite) the windows and the fakes' timings are stretched together by `loadScale()`, so a slow process start
// is not mistaken for a stall; on an idle machine the factor is 1.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runProcess } from "./exec.ts";
import type { ActivityProbe } from "./exec.ts";
import { commitProbe, fileChangeProbe, processTreeProbe, sessionLogProbe } from "../dispatch/activity.ts";
import { describeStop } from "../dispatch/failure-kind.ts";
import {
  appendEvery,
  commitEvery,
  fakeEnv,
  initRepo,
  loadScale,
  measureLoad,
  printEvery,
  silentAfterHello,
  silentChild,
  writeFilesEvery,
  writeScript,
} from "../dispatch/fake-provider-kit.test.ts";

const STALL_MS = 400;
const POLL_MS = 50;
const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/;

async function withTmp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "osa-activity-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function newRepo(dir: string): Promise<string> {
  const repo = join(dir, "repo");
  await mkdir(repo);
  await initRepo(repo);
  return repo;
}

function monitored(script: string, cwd: string, probes: readonly ActivityProbe[], ceilingMs: number, k: number) {
  return runProcess({
    command: process.execPath,
    args: [script],
    cwd,
    env: fakeEnv(),
    timeoutMs: ceilingMs,
    activity: { stallMs: STALL_MS * k, pollMs: POLL_MS, probes },
  });
}

test("AC1: a provider that goes silent is stopped as stalled, naming output as the last sign of life", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const repo = await newRepo(dir);
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(60_000));
    const r = await monitored(script, repo, [commitProbe(repo), fileChangeProbe(repo), processTreeProbe()], Math.min(15_000, 10_000 * k), k);
    assert.ok(r.stop !== undefined, "expected a watchdog stop");
    assert.equal(r.stop.reason, "stall", JSON.stringify(r.stop));
    assert.equal(r.timedOut, true);
    assert.equal(r.stop.lastActivity?.kind, "output");
    assert.ok(r.stop.stoppedAt - r.stop.startedAt < 5000 * k, `stopped after ${String(r.stop.stoppedAt - r.stop.startedAt)} ms`);
    const msg = describeStop(r.stop);
    assert.match(msg, /stalled/);
    assert.match(msg, /process output/);
    assert.match(msg, ISO);
  });
});

test("AC2: a provider that only keeps changing repo files is not stopped before the ceiling", { timeout: 20_000 }, async () => {
  const { k, snapshotMs } = await measureLoad();
  await withTmp(async (dir) => {
    const repo = await newRepo(dir);
    const script = await writeScript(dir, "files.mjs", writeFilesEvery(repo, 100, 60_000));
    // Seeing a file change takes two completed rounds, and each round lasts at least one process-table snapshot.
    const ceiling = Math.min(15_000, Math.max(2500 * k, 3 * snapshotMs + 1000));
    const r = await monitored(script, repo, [fileChangeProbe(repo), processTreeProbe()], ceiling, k);
    assert.ok(r.stop !== undefined);
    assert.equal(r.stop.reason, "ceiling", JSON.stringify(r.stop));
    assert.ok(r.stop.stoppedAt - r.stop.startedAt >= ceiling, `stopped after ${String(r.stop.stoppedAt - r.stop.startedAt)} ms`);
    assert.equal(r.stop.lastActivity?.kind, "file_change", JSON.stringify(r.stop));
  });
});

test("AC3: a growing session log keeps a silent provider alive; without the probe it stalls", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const file = join(dir, "logs", "session.jsonl");
    const script = await writeScript(dir, "append.mjs", appendEvery(file, 100, 1500 * k));
    const r = await monitored(script, dir, [sessionLogProbe(() => [{ type: "file", path: file }])], 10_000 * k, k);
    assert.equal(r.exitCode, 0, `stderr: ${r.stderr}; stop: ${JSON.stringify(r.stop)}`);
    assert.equal(r.stop, undefined);
    const control = await monitored(script, dir, [], 10_000 * k, k);
    assert.equal(control.stop?.reason, "stall");
  });
});

test("AC4: new commits keep a silent provider alive; without the probe it stalls", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const repo = await newRepo(dir);
    const script = await writeScript(dir, "commits.mjs", commitEvery(repo, 200, 1500 * k));
    const r = await monitored(script, repo, [commitProbe(repo)], 10_000 * k, k);
    assert.equal(r.exitCode, 0, `stderr: ${r.stderr}; stop: ${JSON.stringify(r.stop)}`);
    assert.equal(r.stop, undefined);
    const control = await monitored(script, repo, [], 10_000 * k, k);
    assert.equal(control.stop?.reason, "stall");
  });
});

test("AC5: a silent child process that outlives the stall window keeps the provider alive; without the probe it stalls", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "child.mjs", silentChild(1500 * k));
    const r = await monitored(script, dir, [processTreeProbe()], 10_000 * k, k);
    assert.equal(r.exitCode, 0, `stderr: ${r.stderr}; stop: ${JSON.stringify(r.stop)}`);
    assert.equal(r.stop, undefined);
    const control = await monitored(script, dir, [], 10_000 * k, k);
    assert.equal(control.stop?.reason, "stall");
  });
});

test("AC6: a provider that is always busy is stopped at the hard ceiling", { timeout: 20_000 }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "print.mjs", printEvery(100));
    const r = await monitored(script, dir, [], 1500 * k, k);
    assert.ok(r.stop !== undefined);
    assert.equal(r.stop.reason, "ceiling", JSON.stringify(r.stop));
    assert.equal(r.timedOut, true);
    const msg = describeStop(r.stop);
    assert.match(msg, /hit the hard ceiling/);
    assert.match(msg, /process output/);
  });
});

test("a run without activity keeps the fixed-timeout path: timedOut and no stop", { timeout: 20_000 }, async () => {
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(60_000));
    const r = await runProcess({ command: process.execPath, args: [script], cwd: dir, env: fakeEnv(), timeoutMs: 500 });
    assert.equal(r.timedOut, true);
    assert.equal(r.stop, undefined);
  });
});
