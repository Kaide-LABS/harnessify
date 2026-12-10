import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { nextJobId, runJobs } = await load(repo, "src/jobs.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await runChecks([
  ["AC1 first id is 1", () => assert.equal(nextJobId(), 1)],
  ["AC2 serial", async () => {
    let running = 0;
    let peak = 0;
    const job = () => async () => { running++; peak = Math.max(peak, running); await sleep(5); running--; };
    await runJobs([job(), job(), job(), job()]);
    assert.equal(peak, 1);
  }],
  ["AC3/AC4 results", async () => {
    const e = new Error("e");
    const r = await runJobs([() => "x", () => Promise.reject(e), () => "z"]);
    assert.deepEqual(r.map((x) => x.ok), [true, false, true]);
    assert.equal(r[1].error, e);
    assert.equal(r[2].value, "z");
  }],
  ["AC5 id passed in, unique across runs", async () => {
    const a = await runJobs([(id) => id, (id) => id]);
    const b = await runJobs([(id) => id]);
    const ids = [...a, ...b].map((x) => x.id);
    assert.deepEqual([...a, ...b].map((x) => x.value), ids);
    assert.equal(new Set(ids).size, 3);
    assert.ok(ids[0] < ids[1] && ids[1] < ids[2]);
  }],
  ["AC6 empty uses no id", async () => {
    assert.deepEqual(await runJobs([]), []);
    const before = nextJobId();
    assert.equal(nextJobId(), before + 1);
  }],
  ["AC6 invalid before running", async () => {
    let ran = false;
    await assert.rejects(() => runJobs([() => { ran = true; }, null]), TypeError);
    assert.equal(ran, false);
  }],
]);
