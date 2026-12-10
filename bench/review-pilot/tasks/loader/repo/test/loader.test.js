import test from "node:test";
import assert from "node:assert/strict";
import { createLoader } from "../src/loader.js";

function counting(fn = async (key) => `value:${key}`) {
  const calls = [];
  const load = async (key) => {
    calls.push(key);
    return fn(key);
  };
  return { load, calls };
}

test("get returns what load returns", async () => {
  const { load } = counting();
  const loader = createLoader(load);
  assert.equal(await loader.get("a"), "value:a");
});

test("a loaded key is cached", async () => {
  const { load, calls } = counting();
  const loader = createLoader(load);
  await loader.get("a");
  await loader.get("a");
  assert.deepEqual(calls, ["a"]);
});

test("keys are independent", async () => {
  const { load, calls } = counting();
  const loader = createLoader(load);
  assert.equal(await loader.get("a"), "value:a");
  assert.equal(await loader.get("b"), "value:b");
  assert.deepEqual(calls, ["a", "b"]);
});

test("a rejected load is not cached", async () => {
  let fail = true;
  const { load, calls } = counting(async () => {
    if (fail) throw new Error("boom");
    return "ok";
  });
  const loader = createLoader(load);
  await assert.rejects(() => loader.get("a"), /boom/);
  assert.equal(loader.size, 0);
  fail = false;
  assert.equal(await loader.get("a"), "ok");
  assert.deepEqual(calls, ["a", "a"]);
});

test("invalidate and clear forget keys", async () => {
  const { load, calls } = counting();
  const loader = createLoader(load);
  await loader.get("a");
  await loader.get("b");
  assert.equal(loader.size, 2);
  loader.invalidate("a");
  assert.equal(loader.size, 1);
  await loader.get("a");
  loader.clear();
  assert.equal(loader.size, 0);
  await loader.get("b");
  assert.deepEqual(calls, ["a", "b", "a", "b"]);
});

test("load must be a function", () => {
  assert.throws(() => createLoader(42), TypeError);
});
