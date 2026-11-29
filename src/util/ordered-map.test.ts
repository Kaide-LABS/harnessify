import { test } from "node:test";
import assert from "node:assert/strict";
import { mapOrdered } from "./ordered-map.ts";

const tick = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

test("mapOrdered returns the results in the order of the items, whatever order the calls finish in", async () => {
  const out = await mapOrdered([30, 1, 20, 2, 10], 3, async (ms, i) => {
    await tick(ms);
    return `${String(i)}:${String(ms)}`;
  });
  assert.deepStrictEqual(out, ["0:30", "1:1", "2:20", "3:2", "4:10"]);
});

test("mapOrdered never has more than `limit` calls in flight, and an empty list is an empty result", async () => {
  let inFlight = 0;
  let most = 0;
  const out = await mapOrdered(Array.from({ length: 12 }, (_, i) => i), 4, async (n) => {
    inFlight += 1;
    most = Math.max(most, inFlight);
    await tick(5);
    inFlight -= 1;
    return n * 2;
  });
  assert.equal(most, 4);
  assert.deepStrictEqual(out, Array.from({ length: 12 }, (_, i) => i * 2));
  assert.deepStrictEqual(await mapOrdered([], 4, () => Promise.reject(new Error("never called"))), []);
});

test("mapOrdered throws the error of the lowest-indexed failure, as a sequential loop would, after the other calls have settled", async () => {
  const settled: number[] = [];
  await assert.rejects(
    mapOrdered([0, 1, 2, 3], 4, async (n) => {
      await tick(n === 1 ? 20 : 1);
      settled.push(n);
      if (n === 1 || n === 3) throw new Error(`failed ${String(n)}`);
      return n;
    }),
    /failed 1/,
  );
  assert.deepStrictEqual([...settled].sort(), [0, 1, 2, 3], "every started call had settled when the error was thrown");
});
