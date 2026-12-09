import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadNotes, saveNotes } from "../src/store.js";

const tmp = async () => join(await mkdtemp(join(tmpdir(), "notes-")), "n.json");
test("a missing file is an empty list", async () => assert.deepEqual(await loadNotes(await tmp()), { nextId: 1, notes: [] }));
test("what is saved is loaded back", async () => {
  const p = await tmp();
  const s = { nextId: 3, notes: [{ id: 2, text: "x", done: true }] };
  await saveNotes(p, s);
  assert.deepEqual(await loadNotes(p), s);
});
test("an unreadable file is refused", async () => {
  const p = await tmp();
  await writeFile(p, "{nope");
  await assert.rejects(loadNotes(p), /corrupt/);
});
