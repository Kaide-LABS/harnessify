// The freeze: a build turn used to be kept alive by ANY running child process, so a test watcher, a dev server or an open prompt that the agent
// left behind held the turn until the 2-hour hard ceiling. A child now counts as a sign of life only when it shows progress (it was just started,
// or it uses CPU); children that are only there are "idle" and get a longer stall window (3 x the stall window) instead of an unlimited one.
// The process table is a fake here (scripted rows with scripted CPU time); the provider is a silent node script.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IDLE_CHILD_STALL_FACTOR, runProcess } from "../util/exec.ts";
import type { ActivityProbe, ProbeContext } from "../util/exec.ts";
import type { ProcessRow } from "../util/process-tree.ts";
import { parseCpuTime } from "../util/process-tree.ts";
import type { ProcessStop } from "../domain/run.ts";
import { CHILD_CPU_MIN_MS, CHILD_CPU_SHARE, processTreeProbe } from "./activity.ts";
import { describeStop } from "./failure-kind.ts";
import { fakeEnv, loadScale, silentAfterHello, STRETCHED_TEST_MS, writeScript } from "./fake-provider-kit.test.ts";

const POLL_MS = 50;
const ROOT = 100;

function ctx(): ProbeContext {
  return { pid: ROOT, viaCmdShim: false, startedAt: 0 };
}

/** A probe over a scripted process table: `rows()` gives the children of ROOT, the clock is `clock.now`. */
function scripted(rows: () => readonly { pid: number; cpuMs?: number }[], clock: { now: number }) {
  return processTreeProbe(
    () => Promise.resolve({ rows: [{ pid: ROOT, ppid: 1 } as ProcessRow, ...rows().map((r) => ({ pid: r.pid, ppid: ROOT, ...(r.cpuMs !== undefined ? { cpuMs: r.cpuMs } : {}) }))] }),
    () => clock.now,
  );
}

test("parseCpuTime reads Linux and macOS ps times, and nothing else", () => {
  assert.equal(parseCpuTime("00:00:01"), 1000);
  assert.equal(parseCpuTime("01:02:03"), 3_723_000);
  assert.equal(parseCpuTime("2-00:00:00"), 172_800_000);
  assert.equal(parseCpuTime("0:01.50"), 1500);
  assert.equal(parseCpuTime("12:34.56"), 754_560);
  assert.equal(parseCpuTime("-"), null);
  assert.equal(parseCpuTime(""), null);
});

test("processTreeProbe: a child seen for the first time is a sign of life; the same child with no CPU is idle, not busy", async () => {
  const clock = { now: 0 };
  const probe = scripted(() => [{ pid: 200, cpuMs: 50 }], clock);
  const first = await probe.sample(ctx());
  assert.ok(first !== null && "busy" in first, "a new child is progress");
  clock.now = 60_000;
  const second = await probe.sample(ctx());
  assert.ok(second !== null && "idle" in second, `an unchanged child is idle, got ${JSON.stringify(second)}`);
  clock.now = 3_600_000;
  const hour = await probe.sample(ctx());
  assert.ok(hour !== null && "idle" in hour, "an hour later it is still idle: it never turns into a sign of life by waiting");
  assert.match(probe.summary?.() ?? "", /not counted as work/);
});

test("processTreeProbe: CPU use at or above the share and the minimum is progress, and resets the measuring window", async () => {
  const clock = { now: 0 };
  let cpu = 0;
  const probe = scripted(() => [{ pid: 200, cpuMs: cpu }], clock);
  await probe.sample(ctx());
  // A watcher polling now and then: 2 s of CPU in 100 s is 2%, below the share.
  clock.now = 100_000;
  cpu = 2000;
  assert.ok("idle" in ((await probe.sample(ctx())) as object), "2% of a core is not work");
  // Real work: 60 s of CPU over the next 100 s counts (the window is measured from the last progress, here the start).
  clock.now = 200_000;
  cpu = 62_000;
  const busy = await probe.sample(ctx());
  assert.ok(busy !== null && "busy" in busy);
  // The window restarted there: no CPU after it is idle again.
  clock.now = 300_000;
  assert.ok("idle" in ((await probe.sample(ctx())) as object));
  assert.ok(CHILD_CPU_SHARE > 0 && CHILD_CPU_MIN_MS >= 1000);
});

test("processTreeProbe: low CPU is added up over time, so a slow honest task is not idle for ever but a 1% poller never counts", async () => {
  const clock = { now: 0 };
  let cpu = 0;
  const probe = scripted(() => [{ pid: 200, cpuMs: cpu }], clock);
  await probe.sample(ctx());
  let credited = false;
  // 1% of a core for an hour.
  for (let minute = 1; minute <= 60; minute++) {
    clock.now = minute * 60_000;
    cpu = minute * 600;
    const r = await probe.sample(ctx());
    if (r !== null && "busy" in r) credited = true;
  }
  assert.equal(credited, false);
  // 10% of a core is above the share and is credited once the minimum has accumulated.
  const heavy = scripted(() => [{ pid: 300, cpuMs: Math.floor(clock.now * 0.1) }], clock);
  clock.now = 0;
  await heavy.sample(ctx());
  clock.now = 30_000;
  const r = await heavy.sample(ctx());
  assert.ok(r !== null && "busy" in r);
});

test("processTreeProbe: a command that ends while an idle child stays is progress (an ending process is work, not only the last one)", async () => {
  const clock = { now: 0 };
  let children = [{ pid: 200, cpuMs: 10 }, { pid: 201, cpuMs: 10 }];
  const probe = scripted(() => children, clock);
  await probe.sample(ctx());
  for (let t = 5_000; t <= 600_000; t += 5_000) {
    clock.now = t;
    assert.ok("idle" in ((await probe.sample(ctx())) as object), "both are idle while nothing happens");
  }
  children = [{ pid: 200, cpuMs: 10 }];
  clock.now = 605_000;
  const r = await probe.sample(ctx());
  assert.ok(r !== null && "busy" in r && /1 child process\(es\) ended/.test(r.detail), JSON.stringify(r));
  clock.now = 610_000;
  assert.ok("idle" in ((await probe.sample(ctx())) as object), "the window restarts at the end: the remaining child is idle again");
});

test("processTreeProbe: a child that was idle for a long time and then uses 20% of a core is work, not judged against the whole idle time", async () => {
  const clock = { now: 0 };
  let cpu = 1000;
  const probe = scripted(() => [{ pid: 200, cpuMs: cpu }], clock);
  await probe.sample(ctx());
  // 25 minutes idle, polled every 5 s.
  for (let t = 5_000; t <= 25 * 60_000; t += 5_000) {
    clock.now = t;
    assert.ok("idle" in ((await probe.sample(ctx())) as object));
  }
  // Then 20% of a core (whole CPU seconds, as `ps` reports them). It must count within a few minutes, long before the idle window of 30 minutes ends.
  const start = clock.now;
  let creditedAfter: number | null = null;
  for (let t = 5_000; t <= 10 * 60_000 && creditedAfter === null; t += 5_000) {
    clock.now = start + t;
    cpu = 1000 + Math.floor((t * 0.2) / 1000) * 1000;
    const r = await probe.sample(ctx());
    if (r !== null && "busy" in r) creditedAfter = t;
  }
  assert.ok(creditedAfter !== null && creditedAfter <= 4 * 60_000, `credited after ${String(creditedAfter)} ms of 20% CPU`);
});

test("processTreeProbe: a descendant that was not there before is progress, even when the others are idle", async () => {
  const clock = { now: 0 };
  let children = [{ pid: 200, cpuMs: 10 }];
  const probe = scripted(() => children, clock);
  await probe.sample(ctx());
  clock.now = 10_000;
  assert.ok("idle" in ((await probe.sample(ctx())) as object));
  children = [...children, { pid: 201, cpuMs: 0 }];
  clock.now = 20_000;
  const r = await probe.sample(ctx());
  assert.ok(r !== null && "busy" in r && /1 new child process/.test(r.detail), JSON.stringify(r));
});

test("processTreeProbe: with no CPU figure for any child it cannot tell, so the children count as busy, as before", async () => {
  const clock = { now: 0 };
  const probe = scripted(() => [{ pid: 200 }], clock);
  await probe.sample(ctx());
  clock.now = 600_000;
  const r = await probe.sample(ctx());
  assert.ok(r !== null && "busy" in r);
  assert.equal(probe.summary?.() ?? null, null);
});

test("processTreeProbe: when the children are gone the state is forgotten, so a new one starts as progress", async () => {
  const clock = { now: 0 };
  let children: { pid: number; cpuMs: number }[] = [{ pid: 200, cpuMs: 0 }];
  const probe = scripted(() => children, clock);
  await probe.sample(ctx());
  clock.now = 1000;
  await probe.sample(ctx());
  children = [];
  clock.now = 2000;
  const ended = await probe.sample(ctx());
  assert.ok(ended !== null && "busy" in ended && /ended/.test(ended.detail), "a command that finished is a sign of life, once");
  clock.now = 2500;
  assert.equal(await probe.sample(ctx()), null);
  assert.equal(probe.summary?.() ?? null, null);
  children = [{ pid: 200, cpuMs: 0 }];
  clock.now = 3000;
  const r = await probe.sample(ctx());
  assert.ok(r !== null && "busy" in r, "the same pid after a gap is seen as new");
});

/**
 * The watchdog over a real silent provider with a scripted process table: the table says ROOT's pid has children whose CPU time is `cpuAt(ms since
 * the start)`. The probe is wrapped so the fake table learns the provider's real pid from the probe context.
 */
function runWithFakeChildren(opts: { script: string; cwd: string; stallMs: number; idleChildMs?: number; ceilingMs: number; children: (elapsedMs: number) => readonly { pid: number; cpuMs?: number }[] }) {
  const startedAt = Date.now();
  let provider = 0;
  const inner = processTreeProbe(
    () => Promise.resolve({ rows: [{ pid: provider, ppid: 1 }, ...opts.children(Date.now() - startedAt).map((c) => ({ pid: c.pid, ppid: provider, ...(c.cpuMs !== undefined ? { cpuMs: c.cpuMs } : {}) }))] }),
  );
  const probe: ActivityProbe = {
    kind: "child_process",
    sample(c) {
      provider = c.pid ?? 0;
      return inner.sample(c);
    },
    summary: () => inner.summary?.() ?? null,
  };
  return runProcess({
    command: process.execPath,
    args: [opts.script],
    cwd: opts.cwd,
    env: fakeEnv(),
    timeoutMs: opts.ceilingMs,
    activity: { stallMs: opts.stallMs, pollMs: POLL_MS, probes: [probe], ...(opts.idleChildMs !== undefined ? { idleChildMs: opts.idleChildMs } : {}) },
  });
}

async function withTmp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "osa-idle-children-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

test("idle children (a watcher, a dev server, an open prompt) no longer hold a silent turn to the ceiling: it is stalled after 3 stall windows", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(60_000));
    const stallMs = 300 * k;
    const ceilingMs = 30_000 * k;
    const raw = await runWithFakeChildren({ script, cwd: dir, stallMs, ceilingMs, children: () => [{ pid: 9001, cpuMs: 120 }, { pid: 9002, cpuMs: 4 }, { pid: 9003, cpuMs: 0 }] });
    const stop = raw.stop as ProcessStop;
    assert.equal(stop.reason, "stall", JSON.stringify(stop));
    assert.equal(stop.idleChildMs, stallMs * IDLE_CHILD_STALL_FACTOR);
    const lastAt = stop.lastActivity?.at ?? stop.startedAt;
    assert.ok(stop.stoppedAt - lastAt >= stallMs * IDLE_CHILD_STALL_FACTOR, `the longer window was kept: silent for ${String(stop.stoppedAt - lastAt)} ms`);
    assert.ok(stop.stoppedAt - stop.startedAt < ceilingMs / 4, "stopped long before the ceiling");
    const text = describeStop(stop);
    assert.match(text, /The build turn stalled/);
    assert.match(text, /while child processes were running but idle/);
    assert.match(text, /3 running child process\(es\)/);
    assert.match(text, /not counted as work/);
  });
});

test("an explicit idle-child window is used, and is never shorter than the stall window", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(60_000));
    const stallMs = 300 * k;
    const longer = await runWithFakeChildren({ script, cwd: dir, stallMs, idleChildMs: stallMs * 5, ceilingMs: 30_000 * k, children: () => [{ pid: 9001, cpuMs: 1 }] });
    assert.equal(longer.stop?.idleChildMs, stallMs * 5);
    assert.ok((longer.stop?.stoppedAt ?? 0) - (longer.stop?.lastActivity?.at ?? 0) >= stallMs * 5);
    const shorter = await runWithFakeChildren({ script, cwd: dir, stallMs, idleChildMs: 1, ceilingMs: 30_000 * k, children: () => [{ pid: 9001, cpuMs: 1 }] });
    assert.equal(shorter.stop?.reason, "stall");
    assert.equal(shorter.stop?.idleChildMs, stallMs, "an idle window below the stall window is raised to it");
  });
});

test("honest long work is not stopped: children that use CPU keep a silent turn alive for far longer than the idle window", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const stallMs = 300 * k;
    const total = stallMs * 8;
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(total));
    // A busy test run: 5 cores' worth of CPU, one process that keeps changing.
    const raw = await runWithFakeChildren({ script, cwd: dir, stallMs, ceilingMs: 60_000 * k, children: (elapsed) => [{ pid: 9001, cpuMs: Math.floor(elapsed * 5) }] });
    assert.equal(raw.stop, undefined, JSON.stringify(raw.stop));
    assert.equal(raw.exitCode, 0);
    assert.ok(raw.durationMs > stallMs * IDLE_CHILD_STALL_FACTOR, "it ran longer than the idle window");
  });
});

test("honest long work that starts new commands is not stopped either, but the same commands left idle afterwards are", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const stallMs = 300 * k;
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(stallMs * 12));
    // A new process every 2 stall windows for a while (a build running its steps), then the last one stays and does nothing.
    const busyUntil = stallMs * 6;
    const raw = await runWithFakeChildren({
      script,
      cwd: dir,
      stallMs,
      ceilingMs: 60_000 * k,
      children: (elapsed) => [{ pid: 9000 + Math.floor(Math.min(elapsed, busyUntil) / (stallMs * 2)), cpuMs: 0 }],
    });
    assert.equal(raw.stop?.reason, "stall", "after the last new command the idle window ran out");
    assert.ok((raw.stop?.stoppedAt ?? 0) - (raw.stop?.startedAt ?? 0) >= busyUntil, "not before the commands stopped being started");
  });
});

test("an idle child that finishes after more than a stall window is a sign of life: the turn is not stopped in the round right after it ended", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const stallMs = 300 * k;
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(stallMs * 2.6));
    // One idle child (a long download) for 2 stall windows, then it is gone, and the provider goes on a moment later.
    const raw = await runWithFakeChildren({ script, cwd: dir, stallMs, ceilingMs: 60_000 * k, children: (elapsed) => (elapsed < stallMs * 2 ? [{ pid: 9001, cpuMs: 5 }] : []) });
    assert.equal(raw.stop, undefined, JSON.stringify(raw.stop));
    assert.equal(raw.exitCode, 0);
  });
});

test("without the process-table check (a listing error) nothing changes: no stall is declared, only the ceiling stops the turn", { timeout: STRETCHED_TEST_MS }, async () => {
  const k = await loadScale();
  await withTmp(async (dir) => {
    const script = await writeScript(dir, "silent.mjs", silentAfterHello(60_000));
    const raw = await runProcess({
      command: process.execPath,
      args: [script],
      cwd: dir,
      env: fakeEnv(),
      timeoutMs: 1800 * k,
      activity: { stallMs: 300 * k, pollMs: POLL_MS, probes: [processTreeProbe(() => Promise.resolve({ error: "ps: unavailable" }))] },
    });
    assert.equal(raw.stop?.reason, "ceiling");
    assert.equal(raw.stop?.stallHeldBack, true);
    assert.equal(raw.stop?.idleChildMs, undefined);
  });
});

test("describeStop: the plain stall message is unchanged, and the idle-child one names the longer window", () => {
  const base: ProcessStop = { reason: "stall", startedAt: 0, stoppedAt: 600_000, stallMs: 600_000, ceilingMs: 7_200_000, lastActivity: null, probeErrors: [] };
  assert.match(describeStop(base), /\(stall window 10m 0s\), so it was stopped\./);
  const idle = describeStop({ ...base, stoppedAt: 1_800_000, idleChildMs: 1_800_000 });
  assert.match(idle, /no sign of life for 30m 0s \(stall window 10m 0s; 30m 0s while child processes were running but idle\)/);
});
