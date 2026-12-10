import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PathError, resolveInside, readPublic } from "../src/public-files.js";
import { contentType } from "../src/mime.js";

async function withRoot(fn) {
  const dir = await mkdtemp(join(tmpdir(), "pub-"));
  const root = join(dir, "pub");
  await mkdir(join(root, "sub"), { recursive: true });
  await writeFile(join(root, "a.txt"), "alpha");
  await writeFile(join(root, "sub", "b.txt"), "beta");
  await writeFile(join(dir, "secret.txt"), "secret");
  try {
    return await fn(root, dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("files inside the root are found", async () => {
  await withRoot(async (root) => {
    assert.equal(resolveInside(root, "a.txt"), join(root, "a.txt"));
    assert.equal(resolveInside(root, "sub/b.txt"), join(root, "sub", "b.txt"));
    assert.equal(resolveInside(root, "sub/../a.txt"), join(root, "a.txt"));
    assert.equal(await readPublic(root, "sub/b.txt"), "beta");
  });
});

test("paths that leave the root are refused", async () => {
  await withRoot(async (root) => {
    assert.throws(() => resolveInside(root, "../secret.txt"), PathError);
    assert.throws(() => resolveInside(root, "sub/../../secret.txt"), PathError);
    assert.throws(() => resolveInside(root, "/etc/passwd"), PathError);
    assert.throws(() => resolveInside(root, "."), PathError);
    await assert.rejects(() => readPublic(root, "../secret.txt"), PathError);
  });
});

test("odd request paths are refused", async () => {
  await withRoot(async (root) => {
    assert.throws(() => resolveInside(root, ""), PathError);
    assert.throws(() => resolveInside(root, 42), PathError);
    assert.throws(() => resolveInside(root, "a.txt\0.png"), PathError);
  });
});

test("contentType", () => {
  assert.equal(contentType("x/index.HTML"), "text/html");
  assert.equal(contentType("a.css"), "text/css");
  assert.equal(contentType("a.json"), "application/json");
  assert.equal(contentType("a.txt"), "text/plain");
  assert.equal(contentType("a.png"), "application/octet-stream");
  assert.equal(contentType("noext"), "application/octet-stream");
});
