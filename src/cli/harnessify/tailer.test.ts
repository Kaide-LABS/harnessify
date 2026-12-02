import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EventTailer } from "./tailer.ts";

async function tempLog(t: { after(fn: () => Promise<void>): void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "harnessify-tail-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "events.jsonl");
}

test("a line appended after a poll is returned on the next poll", async (t) => {
  const log = await tempLog(t);
  await writeFile(log, "one\n", "utf8");
  const tail = new EventTailer(log);
  assert.deepEqual(await tail.poll(), ["one"]);
  assert.deepEqual(await tail.poll(), []);
  await writeFile(log, "two\n", { flag: "a" });
  assert.deepEqual(await tail.poll(), ["two"]);
});

test("a partial line is held until its newline arrives", async (t) => {
  const log = await tempLog(t);
  await writeFile(log, "par", "utf8");
  const tail = new EventTailer(log);
  assert.deepEqual(await tail.poll(), []);
  await writeFile(log, "tial\nnext", { flag: "a" });
  assert.deepEqual(await tail.poll(), ["partial"]);
  assert.deepEqual(await tail.flush(), ["next"]);
});

test("a missing file yields no lines", async (t) => {
  const log = await tempLog(t);
  assert.deepEqual(await new EventTailer(log).poll(), []);
});
