import { test } from "node:test";
import assert from "node:assert/strict";
import { Job } from "../src/job.js";

test("a job runs maxRetries + 1 times, then fails", () => {
  const j = new Job({ maxRetries: 2 });
  for (let i = 1; i <= 3; i++) { j.start(); assert.equal(j.attempts, i); j.fail(); }
  assert.equal(j.state, "failed");
});
test("a failed attempt goes back to queued while retries remain", () => {
  const j = new Job({ maxRetries: 1 });
  j.start(); j.fail();
  assert.equal(j.state, "queued");
});
test("maxRetries must be an integer of at least 0", () => {
  for (const n of [-1, 1.5, "2"]) assert.throws(() => new Job({ maxRetries: n }), RangeError);
});
