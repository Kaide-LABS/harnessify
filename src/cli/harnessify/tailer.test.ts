import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

test("CRLF lines have the trailing CR removed", async (t) => {
  const log = await tempLog(t);
  await writeFile(log, "a\r\nb\r\n", "utf8");
  assert.deepEqual(await new EventTailer(log).poll(), ["a", "b"]);
});

test("a multi-byte UTF-8 character split across two appends is decoded correctly", async (t) => {
  const log = await tempLog(t);
  const bytes = Buffer.from("h\u00e9llo \u20ac\n", "utf8");
  const euro = bytes.indexOf(0xe2);
  await writeFile(log, bytes.subarray(0, euro + 1));
  const tail = new EventTailer(log);
  assert.deepEqual(await tail.poll(), []);
  await writeFile(log, bytes.subarray(euro + 1), { flag: "a" });
  assert.deepEqual(await tail.poll(), ["h\u00e9llo \u20ac"]);
});

test("a file that shrinks warns, keeps the offset and is not modified", async (t) => {
  const log = await tempLog(t);
  await writeFile(log, "one\ntwo\n", "utf8");
  const warnings: string[] = [];
  const tail = new EventTailer(log, (m) => warnings.push(m));
  assert.deepEqual(await tail.poll(), ["one", "two"]);
  await writeFile(log, "x\n", "utf8");
  assert.deepEqual(await tail.poll(), []);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] as string, /shrank/);
  assert.equal(await readFile(log, "utf8"), "x\n");
  await writeFile(log, "y".repeat(7) + "\nnew\n", "utf8");
  assert.deepEqual(await tail.poll(), ["new"]);
});


test("F4: a shrink produces one warning across several polls, and warns again only after a later shrink", async (t) => {
  const log = await tempLog(t);
  await writeFile(log, "one\ntwo\n", "utf8");
  const warnings: string[] = [];
  const tail = new EventTailer(log, (m) => warnings.push(m));
  assert.deepEqual(await tail.poll(), ["one", "two"]);
  await writeFile(log, "x\n", "utf8");
  for (let i = 0; i < 5; i += 1) assert.deepEqual(await tail.poll(), []);
  assert.equal(warnings.length, 1);
  await writeFile(log, "y".repeat(7) + "\nnew\n", "utf8");
  assert.deepEqual(await tail.poll(), ["new"]);
  await writeFile(log, "z\n", "utf8");
  await tail.poll();
  await tail.poll();
  assert.equal(warnings.length, 2);
});