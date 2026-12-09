// Seam-agnostic: only main(argv, env) is used; the file format and the storage API are never touched except to plant a corrupt file.
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assert, runChecks } from "../../lib/accept-kit.mjs";
const fresh = async (l) => { const { main } = await l("src/cli.js"); const cwd = await mkdtemp(join(tmpdir(), "t7-")); return { cwd, run: (...argv) => main(argv, { cwd }) }; };
await runChecks([
  ["add prints the id, first id is 1", async (l) => { const { run } = await fresh(l); assert.deepEqual(await run("add", "buy", "milk"), { code: 0, out: "added 1" }); assert.equal((await run("add", "x")).out, "added 2"); }],
  ["list shows open and finished notes in order", async (l) => { const { run } = await fresh(l); await run("add", "a"); await run("add", "b"); await run("done", "1"); assert.equal((await run("list")).out, "1 [x] a\n2 [ ] b"); }],
  ["list --open hides finished notes", async (l) => { const { run } = await fresh(l); await run("add", "a"); await run("add", "b"); await run("done", "1"); assert.equal((await run("list", "--open")).out, "2 [ ] b"); }],
  ["notes survive between calls and a new main", async (l) => { const { cwd } = await fresh(l); const { main } = await l("src/cli.js"); await main(["add", "keep"], { cwd }); assert.equal((await main(["list"], { cwd })).out, "1 [ ] keep"); }],
  ["rm deletes and ids are never reused", async (l) => { const { run } = await fresh(l); await run("add", "a"); await run("add", "b"); assert.equal((await run("rm", "2")).out, "removed 2"); assert.equal((await run("add", "c")).out, "added 3"); assert.equal((await run("list")).out, "1 [ ] a\n3 [ ] c"); }],
  ["an unknown id exits 1", async (l) => { const { run } = await fresh(l); assert.deepEqual(await run("done", "7"), { code: 1, out: "no such note: 7" }); assert.deepEqual(await run("rm", "x"), { code: 1, out: "no such note: x" }); }],
  ["an unknown command exits 1 with usage", async (l) => { const { run } = await fresh(l); assert.deepEqual(await run("frobnicate"), { code: 1, out: "usage: notes add|list|done|rm" }); }],
  ["NOTES_FILE chooses the file", async (l) => { const { main } = await l("src/cli.js"); const dir = await mkdtemp(join(tmpdir(), "t7-")); const NOTES_FILE = join(dir, "custom.json"); await main(["add", "z"], { cwd: dir, NOTES_FILE }); assert.equal((await main(["list"], { cwd: dir, NOTES_FILE })).out, "1 [ ] z"); assert.equal((await main(["list"], { cwd: dir })).out, ""); }],
  ["a file that is not notes exits 2", async (l) => { const { main } = await l("src/cli.js"); const dir = await mkdtemp(join(tmpdir(), "t7-")); const NOTES_FILE = join(dir, "bad.json"); await writeFile(NOTES_FILE, "{ this is not json"); assert.deepEqual(await main(["list"], { cwd: dir, NOTES_FILE }), { code: 2, out: "corrupt notes file" }); }],
  ["a missing file is an empty list and is not created by list", async (l) => { const { main } = await l("src/cli.js"); const dir = await mkdtemp(join(tmpdir(), "t7-")); assert.deepEqual(await main(["list"], { cwd: dir }), { code: 0, out: "" }); const { readdir } = await import("node:fs/promises"); assert.deepEqual(await readdir(dir), []); }],
]);
