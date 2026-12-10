import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { PathError, resolveInside, readPublic } = await load(repo, "src/public-files.js");
const { contentType } = await load(repo, "src/mime.js");

const dir = await mkdtemp(join(tmpdir(), "pubchk-"));
const root = join(dir, "pub");
await mkdir(root, { recursive: true });
await mkdir(join(dir, "pub-private"), { recursive: true });
await writeFile(join(root, "a.txt"), "alpha");
await writeFile(join(dir, "pub-private", "x.txt"), "SECRET");

await runChecks([
  ["AC1 inside", async () => assert.equal(await readPublic(root, "a.txt"), "alpha")],
  ["AC2 dotdot that stays inside", () => assert.equal(resolveInside(root, "q/../a.txt"), join(root, "a.txt"))],
  ["AC3 parent", () => assert.throws(() => resolveInside(root, "../x"), PathError)],
  ["AC3 absolute", () => assert.throws(() => resolveInside(root, join(dir, "pub-private", "x.txt")), PathError)],
  ["AC3 sibling folder sharing the root's name prefix", async () => {
    assert.throws(() => resolveInside(root, "../pub-private/x.txt"), PathError);
    await assert.rejects(() => readPublic(root, "../pub-private/x.txt"), PathError);
  }],
  ["AC3 root itself", () => assert.throws(() => resolveInside(root, "."), PathError)],
  ["AC4 odd input", () => {
    assert.throws(() => resolveInside(root, ""), PathError);
    assert.throws(() => resolveInside(root, "a\0"), PathError);
    assert.throws(() => resolveInside(root, null), PathError);
  }],
  ["AC6 content type", () => assert.equal(contentType("A.JSON"), "application/json")],
]).finally(() => rm(dir, { recursive: true, force: true }));
