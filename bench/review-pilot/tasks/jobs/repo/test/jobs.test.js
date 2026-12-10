import test from "node:test";
import assert from "node:assert/strict";
import { nextJobId, runJobs } from "../src/jobs.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("ids increase by one", () => {
  const a = nextJobId();
  const b = nextJobId();
  assert.equal(b, a + 1);
});

test("jobs run in order, one at a time, and results keep the order", async () => {
  const log = [];
  const make = (name, ms) => async () => {
    log.push(`start ${name}`);
    await sleep(ms);
    log.push(`end ${name}`);
    return name;
  };
  const results = await runJobs([make("a", 20), make("b", 1), make("c", 5)]);
  assert.deepEqual(log, ["start a", "end a", "start b", "end b", "start c", "end c"]);
  assert.deepEqual(results.map((r) => r.value), ["a", "b", "c"]);
});

test("a failing job does not stop the others", async () => {
  const boom = new Error("boom");
  const results = await runJobs([() => 1, () => { throw boom; }, async () => { throw boom; }, () => 4]);
  assert.deepEqual(results.map((r) => r.ok), [true, false, false, true]);
  assert.equal(results[1].error, boom);
  assert.equal(results[3].value, 4);
});

test("each job is given its id, and ids keep increasing across runs", async () => {
  const seen = [];
  const first = await runJobs([(id) => { seen.push(id); }, (id) => { seen.push(id); }]);
  const second = await runJobs([(id) => { seen.push(id); }]);
  assert.deepEqual(first.map((r) => r.id).concat(second.map((r) => r.id)), seen);
  assert.equal(seen[1], seen[0] + 1);
  assert.equal(seen[2], seen[1] + 1);
});

test("empty and invalid input", async () => {
  assert.deepEqual(await runJobs([]), []);
  await assert.rejects(() => runJobs("x"), TypeError);
  let ran = false;
  await assert.rejects(() => runJobs([() => { ran = true; }, 42]), TypeError);
  assert.equal(ran, false);
});
