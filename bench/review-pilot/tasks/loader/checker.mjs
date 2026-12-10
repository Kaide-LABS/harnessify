import assert from "node:assert/strict";
import { repoArg, load as loadModule, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { createLoader } = await loadModule(repo, "src/loader.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function slow(ms = 15, failFirst = false) {
  const calls = [];
  let n = 0;
  const fn = async (key) => {
    calls.push(key);
    n += 1;
    await sleep(ms);
    if (failFirst && n === 1) throw new Error("boom");
    return `v${n}:${key}`;
  };
  return { fn, calls };
}

await runChecks([
  ["AC1/AC2 sequential", async () => {
    const { fn, calls } = slow(1);
    const l = createLoader(fn);
    assert.equal(await l.get("a"), "v1:a");
    assert.equal(await l.get("a"), "v1:a");
    assert.deepEqual(calls, ["a"]);
  }],
  ["AC3 concurrent callers share one load", async () => {
    const { fn, calls } = slow();
    const l = createLoader(fn);
    const [x, y, z] = await Promise.all([l.get("a"), l.get("a"), l.get("a")]);
    assert.deepEqual(calls, ["a"]);
    assert.equal(x, y);
    assert.equal(y, z);
  }],
  ["AC3 a caller that arrives mid-load shares it", async () => {
    const { fn, calls } = slow(30);
    const l = createLoader(fn);
    const first = l.get("a");
    await sleep(10);
    const second = l.get("a");
    assert.equal(await first, await second);
    assert.deepEqual(calls, ["a"]);
  }],
  ["AC4 keys independent while loading", async () => {
    const { fn, calls } = slow();
    const l = createLoader(fn);
    await Promise.all([l.get("a"), l.get("b"), l.get("a"), l.get("b")]);
    assert.deepEqual([...calls].sort(), ["a", "b"]);
  }],
  ["AC5 concurrent callers all see the failure, then it retries", async () => {
    const { fn, calls } = slow(10, true);
    const l = createLoader(fn);
    const results = await Promise.allSettled([l.get("a"), l.get("a")]);
    assert.deepEqual(results.map((r) => r.status), ["rejected", "rejected"]);
    assert.equal(l.size, 0);
    assert.equal(await l.get("a"), "v2:a");
    assert.deepEqual(calls, ["a", "a"]);
  }],
  ["AC6 invalidate and clear", async () => {
    const { fn, calls } = slow(1);
    const l = createLoader(fn);
    await l.get("a");
    l.invalidate("a");
    await l.get("a");
    l.clear();
    await l.get("a");
    assert.deepEqual(calls, ["a", "a", "a"]);
  }],
  ["AC7 size counts loading keys", async () => {
    const { fn } = slow(20);
    const l = createLoader(fn);
    const p = l.get("a");
    assert.equal(l.size, 1);
    await p;
    assert.equal(l.size, 1);
  }],
]);
