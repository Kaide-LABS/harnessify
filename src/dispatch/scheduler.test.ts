// Step 1 of SW2 -- the dispatch scheduler: per-provider concurrency limits, one shared slot for the test phase, abort handling and
// token-cap bookkeeping. Everything is in memory; these tests never start a process.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "./scheduler.ts";

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const settled = async (p: Promise<unknown>): Promise<boolean> => {
  let done = false;
  p.then(
    () => {
      done = true;
    },
    () => {
      done = true;
    },
  );
  await tick();
  return done;
};

test("a limit of 1 runs two callers one at a time (the second acquire resolves only after the first lease is released)", async () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  const first = await s.acquire("claude-code");
  const second = s.acquire("claude-code");
  assert.equal(await settled(second), false);
  first.release();
  const lease = await second;
  lease.release();
});

test("a limit of 2 lets two callers run at once", async () => {
  const s = createScheduler({ limits: { "claude-code": 2 } });
  const a = await s.acquire("claude-code");
  const b = await s.acquire("claude-code");
  const third = s.acquire("claude-code");
  assert.equal(await settled(third), false, "a third caller waits");
  a.release();
  (await third).release();
  b.release();
});

test("limits are separate per provider (a full claude-code does not block codex-cli)", async () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  const held = await s.acquire("claude-code");
  const codex = await s.acquire("codex-cli");
  codex.release();
  held.release();
});

test("waiters are served first come, first served", async () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  const granted: string[] = [];
  const run = async (name: string): Promise<{ release(): void }> => {
    const lease = await s.acquire("claude-code");
    granted.push(name);
    return lease;
  };
  const held = await s.acquire("claude-code");
  const pb = run("b");
  const pc = run("c");
  const pd = run("d");
  await tick();
  assert.deepEqual(granted, []);
  held.release();
  const lb = await pb;
  assert.deepEqual(granted, ["b"]);
  lb.release();
  const lc = await pc;
  assert.deepEqual(granted, ["b", "c"]);
  lc.release();
  (await pd).release();
  assert.deepEqual(granted, ["b", "c", "d"]);
});

test("releasing a lease twice is harmless", async () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  const a = await s.acquire("claude-code");
  const b = s.acquire("claude-code");
  a.release();
  a.release();
  const lb = await b;
  const c = s.acquire("claude-code");
  assert.equal(await settled(c), false, "a second release must not free a second slot");
  lb.release();
  (await c).release();
});

test("abort rejects waiting acquire calls and they give back their place in line", async () => {
  const ctrl = new AbortController();
  const s = createScheduler({ limits: { "claude-code": 1 }, signal: ctrl.signal });
  const holder = await s.acquire("claude-code");
  const w1 = s.acquire("claude-code");
  const w2 = s.acquire("claude-code");
  ctrl.abort();
  await Promise.all([assert.rejects(w1, { name: "AbortError" }), assert.rejects(w2, { name: "AbortError" })]);
  holder.release();
  await assert.rejects(s.acquire("claude-code"), { name: "AbortError" }, "the scheduler-wide signal is a kill switch: later calls still fail");
});

test("a per-call abort gives back the caller's place: a later acquire and a later runTests succeed", { timeout: 2_000 }, async () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  const holder = await s.acquire("claude-code");
  const ctrl = new AbortController();
  const w1 = s.acquire("claude-code", { signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(w1, { name: "AbortError" });
  holder.release();
  const later = await s.acquire("claude-code");
  later.release();
  assert.equal(await s.runTests(async () => "later", 60_000), "later");
});

test("a per-call abort rejects only that caller; the next waiter in line still gets the slot", { timeout: 2_000 }, async () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  const holder = await s.acquire("claude-code");
  const ctrl = new AbortController();
  const w1 = s.acquire("claude-code", { signal: ctrl.signal });
  const w2 = s.acquire("claude-code");
  ctrl.abort();
  await assert.rejects(w1, { name: "AbortError" });
  assert.equal(await settled(w2), false, "w2 still waits behind the holder");
  holder.release();
  const lease = await w2;
  lease.release();
});

test("a running lease survives a scheduler-wide abort: it is still held and release() still works", { timeout: 2_000 }, async () => {
  const ctrl = new AbortController();
  const s = createScheduler({ limits: { "claude-code": 1 }, signal: ctrl.signal });
  const holder = await s.acquire("claude-code");
  const queued = s.acquire("claude-code");
  ctrl.abort();
  await assert.rejects(queued, { name: "AbortError" }, "the queued caller is rejected while the holder still occupies the only slot");
  assert.doesNotThrow(() => holder.release());
  holder.release();
});

test("a runTests aborted while it waits rejects; the next runTests still runs", { timeout: 2_000 }, async () => {
  const s = createScheduler({ limits: {} });
  let releaseFirst: () => void = () => undefined;
  const first = s.runTests(
    () =>
      new Promise<string>((resolve) => {
        releaseFirst = () => resolve("first");
      }),
    60_000,
  );
  const ctrl = new AbortController();
  const waiting = s.runTests(async () => "never", 60_000, { signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(waiting, { name: "AbortError" });
  releaseFirst();
  assert.equal(await first, "first");
  assert.equal(await s.runTests(async () => "next", 60_000), "next");
});

test("after a runTests timeout, a later runTests and a later acquire still succeed", { timeout: 2_000 }, async () => {
  const s = createScheduler({ limits: {} });
  let releaseFirst: () => void = () => undefined;
  const first = s.runTests(
    () =>
      new Promise<void>((resolve) => {
        releaseFirst = resolve;
      }),
    60_000,
  );
  await assert.rejects(s.runTests(async () => "never", 10), {
    message: "Another test run held the test queue for 0m; this phase's tests were not run.",
  });
  releaseFirst();
  await first;
  assert.equal(await s.runTests(async () => "later", 60_000), "later");
  const lease = await s.acquire("claude-code");
  lease.release();
});

test("a provider with no limit gets exactly 1 (a second acquire waits for codex-cli)", async () => {
  const s = createScheduler({ limits: {} });
  const first = await s.acquire("codex-cli");
  const second = s.acquire("codex-cli");
  assert.equal(await settled(second), false);
  first.release();
  (await second).release();
});

test("createScheduler throws RangeError for a limit that is not a positive integer", () => {
  for (const limit of [0, 1.5, Number.NaN]) {
    assert.throws(() => createScheduler({ limits: { "claude-code": limit } }), RangeError);
  }
});

test("createScheduler throws RangeError for a tokenCap that is not a finite number >= 0", () => {
  for (const tokenCap of [Number.NaN, -1, Number.POSITIVE_INFINITY]) {
    assert.throws(() => createScheduler({ limits: {}, tokenCap }), RangeError);
  }
});

test("runTests rejects with RangeError when waitMs is not a finite number >= 0", async () => {
  const s = createScheduler({ limits: {} });
  for (const waitMs of [Number.NaN, -1, Number.POSITIVE_INFINITY]) {
    await assert.rejects(s.runTests(async () => "never", waitMs), RangeError);
  }
});

test("recordUsage throws RangeError for non-finite or negative tokens", () => {
  const s = createScheduler({ limits: {} });
  for (const tokens of [Number.NaN, -1, Number.POSITIVE_INFINITY]) {
    assert.throws(() => s.recordUsage(tokens), RangeError);
  }
});

test("an already-aborted signal makes acquire fail immediately", async () => {
  const ctrl = new AbortController();
  ctrl.abort();
  const s = createScheduler({ limits: { "claude-code": 1 }, signal: ctrl.signal });
  await assert.rejects(s.acquire("claude-code"), { name: "AbortError" });
  await assert.rejects(s.runTests(async () => "never", 60_000), { name: "AbortError" });
});

test("capReached is false with no cap, and becomes true once recorded usage reaches the cap", () => {
  const uncapped = createScheduler({ limits: {} });
  uncapped.recordUsage(1_000_000_000);
  assert.equal(uncapped.capReached(), false);
  const s = createScheduler({ limits: {}, tokenCap: 100 });
  s.recordUsage(60);
  assert.equal(s.capReached(), false);
  s.recordUsage(40);
  assert.equal(s.capReached(), true);
});

test("a new acquire still works after the cap is reached (acquire is not blocked by the cap in this step)", async () => {
  const s = createScheduler({ limits: {}, tokenCap: 10 });
  s.recordUsage(10);
  assert.equal(s.capReached(), true);
  const lease = await s.acquire("claude-code");
  assert.equal(typeof lease.release, "function");
  lease.release();
});

test("runTests runs one function at a time (the second starts only after the first resolves)", async () => {
  const s = createScheduler({ limits: {} });
  const log: string[] = [];
  let releaseFirst: () => void = () => undefined;
  const first = s.runTests(async () => {
    log.push("first start");
    await new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    log.push("first end");
    return 1;
  }, 60_000);
  const second = s.runTests(async () => {
    log.push("second start");
    return 2;
  }, 60_000);
  await tick();
  assert.deepEqual(log, ["first start"]);
  releaseFirst();
  assert.equal(await first, 1);
  assert.equal(await second, 2);
  assert.deepEqual(log, ["first start", "first end", "second start"]);
});

test("runTests gives the plain message when the wait exceeds waitMs", async () => {
  const s = createScheduler({ limits: {} });
  let releaseFirst: () => void = () => undefined;
  const first = s.runTests(
    () =>
      new Promise<void>((resolve) => {
        releaseFirst = resolve;
      }),
    60_000,
  );
  await assert.rejects(s.runTests(async () => "never", 10), {
    message: "Another test run held the test queue for 0m; this phase's tests were not run.",
  });
  releaseFirst();
  await first;
});

test("runTests releases its slot when the function throws (a second runTests still runs after the first throws)", async () => {
  const s = createScheduler({ limits: {} });
  await assert.rejects(
    s.runTests(async () => {
      throw new Error("boom");
    }, 60_000),
    /boom/,
  );
  assert.equal(await s.runTests(async () => "ok", 60_000), "ok");
});
