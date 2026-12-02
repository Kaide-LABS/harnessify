import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRunSnapshot } from "./run-store.ts";
import { makeFakeRun } from "./fixtures.ts";

test("an unknown id returns null", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "harnessify-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.equal(await readRunSnapshot(dir, "nope"), null);
});

test("a folder with no events is running with eventCount 0", async (t) => {
  const run = await makeFakeRun();
  t.after(() => run.cleanup());
  const s = await readRunSnapshot(run.runsDir, run.runId);
  assert.ok(s);
  assert.equal(s.status, "running");
  assert.equal(s.eventCount, 0);
  assert.equal(s.lastEventType, null);
  assert.equal(s.folder, run.folder);
});

test("events plus a completed final state give completed", async (t) => {
  const run = await makeFakeRun();
  t.after(() => run.cleanup());
  await run.appendEvent("run_started");
  await run.appendEvent("seats_resolved");
  await run.suite("passed");
  await run.finish({ ok: true, review: "different model family", stage: "summary" });
  const s = await readRunSnapshot(run.runsDir, run.runId);
  assert.ok(s);
  assert.equal(s.status, "completed");
  assert.equal(s.eventCount, 2);
  assert.equal(s.lastEventType, "seats_resolved");
  assert.equal(s.stage, "summary");
  assert.deepEqual(s.verification, { tests: "passed", typecheck: "not recorded", reviewVerdict: "different model family" });
});

test("a failed final state gives failed, and an error or cancel is recognised", async (t) => {
  const run = await makeFakeRun();
  t.after(() => run.cleanup());
  await run.finish({ ok: false });
  assert.equal((await readRunSnapshot(run.runsDir, run.runId))?.status, "failed");
  await run.finish({ error: "boom" });
  assert.equal((await readRunSnapshot(run.runsDir, run.runId))?.status, "failed");
  await run.finish({ cancelled: true });
  assert.equal((await readRunSnapshot(run.runsDir, run.runId))?.status, "cancelled");
});

test("missing verification gives not recorded", async (t) => {
  const run = await makeFakeRun();
  t.after(() => run.cleanup());
  await run.finish({ ok: true });
  const s = await readRunSnapshot(run.runsDir, run.runId);
  assert.deepEqual(s?.verification, { tests: "not recorded", typecheck: "not recorded", reviewVerdict: "not recorded" });
});
