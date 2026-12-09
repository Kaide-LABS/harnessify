import { test } from "node:test";
import assert from "node:assert/strict";
import { Job } from "../src/job.js";

test("pause and resume do not add an attempt", () => {
  const j = new Job();
  j.start(); j.pause();
  assert.equal(j.state, "paused");
  j.resume();
  assert.equal(j.state, "running");
  assert.equal(j.attempts, 1);
});
test("a cancelled job never runs again, even after a failed attempt", () => {
  const j = new Job({ maxRetries: 3 });
  j.start(); j.fail(); j.cancel();
  assert.equal(j.state, "cancelled");
  assert.throws(() => j.start(), Error);
});
test("a disallowed call throws and changes nothing", () => {
  const j = new Job();
  assert.throws(() => j.complete(), Error);
  assert.equal(j.state, "queued");
  j.start(); j.pause();
  assert.throws(() => j.fail(), Error);
  assert.equal(j.state, "paused");
});
