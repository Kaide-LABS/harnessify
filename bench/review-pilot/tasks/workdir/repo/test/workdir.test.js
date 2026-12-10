import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { withTempDir, listFiles } from "../src/workdir.js";

test("fn gets a fresh folder and its result is returned", async () => {
  let seen;
  const result = await withTempDir(async (dir) => {
    seen = dir;
    assert.deepEqual(await listFiles(dir), []);
    await writeFile(join(dir, "b.txt"), "b");
    await writeFile(join(dir, "a.txt"), "a");
    return await listFiles(dir);
  });
  assert.deepEqual(result, ["a.txt", "b.txt"]);
  assert.equal(existsSync(seen), false);
});

test("the folder is removed when fn fails, and the error is passed on", async () => {
  let seen;
  const boom = new Error("boom");
  await assert.rejects(
    () => withTempDir((dir) => { seen = dir; throw boom; }),
    (err) => err === boom,
  );
  assert.equal(existsSync(seen), false);
});

test("a failing removal is ignored", async () => {
  const remove = async () => { throw new Error("cannot remove"); };
  assert.equal(await withTempDir(async () => 42, { remove }), 42);
  const boom = new Error("real error");
  await assert.rejects(() => withTempDir(async () => { throw boom; }, { remove }), (err) => err === boom);
});

test("prefix and remove options", async () => {
  const removed = [];
  let dir;
  await withTempDir(async (d) => { dir = d; }, { prefix: "zz-", remove: async (d) => { removed.push(d); } });
  assert.match(basename(dir), /^zz-/);
  assert.deepEqual(removed, [dir]);
  await (await import("node:fs/promises")).rm(dir, { recursive: true, force: true });
});
