import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main } from "../src/cli.js";

const env = async () => ({ cwd: await mkdtemp(join(tmpdir(), "notes-")) });
test("add, list, done, rm", async () => {
  const e = await env();
  assert.deepEqual(await main(["add", "buy", "milk"], e), { code: 0, out: "added 1" });
  await main(["add", "call"], e);
  assert.equal((await main(["done", "1"], e)).out, "done 1");
  assert.equal((await main(["list"], e)).out, "1 [x] buy milk\n2 [ ] call");
  assert.equal((await main(["list", "--open"], e)).out, "2 [ ] call");
  assert.equal((await main(["rm", "2"], e)).out, "removed 2");
  assert.equal((await main(["add", "again"], e)).out, "added 3");
});
test("errors", async () => {
  const e = await env();
  assert.deepEqual(await main(["done", "9"], e), { code: 1, out: "no such note: 9" });
  assert.equal((await main(["nope"], e)).code, 1);
});
