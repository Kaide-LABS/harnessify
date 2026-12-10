import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { withTempDir, listFiles } = await load(repo, "src/workdir.js");

await runChecks([
  ["AC1 result and absolute folder", async () => {
    let dir;
    const r = await withTempDir(async (d) => { dir = d; return "ok"; });
    assert.equal(r, "ok");
    assert.ok(isAbsolute(dir));
    assert.match(basename(dir), /^work-/);
  }],
  ["AC2 removed after success and failure", async () => {
    let a, b;
    await withTempDir(async (d) => { a = d; });
    await withTempDir(async (d) => { b = d; throw new Error("x"); }).catch(() => {});
    assert.equal(existsSync(a), false);
    assert.equal(existsSync(b), false);
  }],
  ["AC3 same error", async () => {
    const e = new TypeError("t");
    await assert.rejects(() => withTempDir(() => { throw e; }), (err) => err === e);
  }],
  ["AC4 cleanup failure never wins", async () => {
    const remove = () => { throw new Error("sync failure"); };
    assert.equal(await withTempDir(async () => 1, { remove }), 1);
    const e = new Error("mine");
    await assert.rejects(() => withTempDir(async () => { throw e; }, { remove }), (err) => err === e);
  }],
  ["AC5 remove gets the folder path", async () => {
    let got, made;
    await withTempDir(async (d) => { made = d; }, { remove: async (d) => { got = d; } });
    assert.equal(got, made);
    await rm(made, { recursive: true, force: true });
  }],
  ["AC6 sorted", async () => {
    await withTempDir(async (d) => {
      const { writeFile } = await import("node:fs/promises");
      await writeFile(`${d}/z`, "");
      await writeFile(`${d}/a`, "");
      assert.deepEqual(await listFiles(d), ["a", "z"]);
    });
  }],
]);
