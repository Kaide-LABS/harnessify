import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InternalError } from "../domain/errors.ts";
import { partsIndexPath } from "../util/paths.ts";
import { MAX_PARTS, PART_LETTERS, PartsIndex, partName, readPartsIndex, upsertPart, type PartsIndexEntry } from "./parts-index.ts";
import { WorktreeEntry } from "./worktree-registry.ts";

const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const RUN_1 = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const RUN_2 = "2b3c4d5e-6f7a-4b2c-9d3e-4f5a6b7c8d9e";
const RUN_3 = "3c4d5e6f-7a8b-4c3d-8e4f-5a6b7c8d9e0f";
const RUN_4 = "4d5e6f7a-8b9c-4d4e-8f5a-6b7c8d9e0f1a";
const RUN_5 = "5e6f7a8b-9c0d-4e5f-8a6b-7c8d9e0f1a2b";
const RUN_6 = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

function entry(overrides: Partial<PartsIndexEntry> = {}): PartsIndexEntry {
  return {
    phase: 1,
    part: "A",
    name: "p1-a",
    phase_run_id: RUN_1,
    state: "pending",
    updated_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

async function withRepo(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "osa-parts-"));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("a part name includes its phase, so the same letter in two phases gives two names", () => {
  assert.equal(partName(1, "A"), "p1-a");
  assert.equal(partName(2, "A"), "p2-a");
  assert.notEqual(partName(1, "B"), partName(2, "B"));
});

test("every part name is accepted by the worktree registry's name rule", () => {
  for (const phase of [1, 9, 12]) {
    for (const letter of PART_LETTERS) {
      const name = partName(phase, letter);
      const check = WorktreeEntry.shape.part.safeParse(name);
      assert.ok(check.success, `${name} is a valid worktree part name`);
    }
  }
});

test("only parts A to E exist, and at most five per phase", () => {
  assert.deepEqual([...PART_LETTERS], ["A", "B", "C", "D", "E"]);
  assert.equal(MAX_PARTS, 5);
  assert.throws(() => partName(1, "F" as never), InternalError);
  assert.throws(() => partName(0, "A"), InternalError);
  assert.throws(() => partName(1.5, "A"), InternalError);
});

test("the index path is .osa/runs/<id>/parts.json", () => {
  assert.equal(partsIndexPath("/repo", OSA_RUN), `/repo/.osa/runs/${OSA_RUN}/parts.json`);
});

test("readPartsIndex returns null when the index is absent", async () => {
  await withRepo(async (dir) => {
    assert.equal(await readPartsIndex(dir, OSA_RUN), null);
  });
});

test("an upserted part round-trips through parts.json", async () => {
  await withRepo(async (dir) => {
    const e = entry();
    await upsertPart(dir, OSA_RUN, e);
    const index = await readPartsIndex(dir, OSA_RUN);
    assert.deepEqual(index, { schema_version: 1, osa_run_id: OSA_RUN, entries: [e] });
    assert.ok(PartsIndex.safeParse(JSON.parse(await readFile(partsIndexPath(dir, OSA_RUN), "utf8"))).success);
  });
});

test("upsert replaces the entry with the same name in place and keeps the others", async () => {
  await withRepo(async (dir) => {
    await upsertPart(dir, OSA_RUN, entry());
    await upsertPart(dir, OSA_RUN, entry({ part: "B", name: "p1-b", phase_run_id: RUN_2 }));
    await upsertPart(dir, OSA_RUN, entry({ state: "running", updated_at: "2026-12-01T10:30:00.000Z" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "built", updated_at: "2026-12-01T11:00:00.000Z" }));
    const index = await readPartsIndex(dir, OSA_RUN);
    assert.deepEqual(
      index?.entries.map((e) => [e.name, e.state]),
      [["p1-a", "built"], ["p1-b", "pending"]],
    );
  });
});

test("parts of two phases coexist, each with its own phase run id", async () => {
  await withRepo(async (dir) => {
    await upsertPart(dir, OSA_RUN, entry());
    await upsertPart(dir, OSA_RUN, entry({ phase: 2, name: "p2-a", phase_run_id: RUN_2 }));
    const index = await readPartsIndex(dir, OSA_RUN);
    assert.deepEqual(index?.entries.map((e) => e.name), ["p1-a", "p2-a"]);
  });
});

test("a corrupt parts.json is refused, never read as empty, and never overwritten", async () => {
  await withRepo(async (dir) => {
    await mkdir(join(dir, ".osa", "runs", OSA_RUN), { recursive: true });
    const path = partsIndexPath(dir, OSA_RUN);
    await writeFile(path, "{ not json", "utf8");
    await assert.rejects(readPartsIndex(dir, OSA_RUN), InternalError);
    await assert.rejects(upsertPart(dir, OSA_RUN, entry()), InternalError);
    assert.equal(await readFile(path, "utf8"), "{ not json");
  });
});

test("a parts.json that does not match the schema is refused and left untouched", async () => {
  await withRepo(async (dir) => {
    await mkdir(join(dir, ".osa", "runs", OSA_RUN), { recursive: true });
    const path = partsIndexPath(dir, OSA_RUN);
    const bad = JSON.stringify({ schema_version: 1, osa_run_id: OSA_RUN, entries: [], extra: true });
    await writeFile(path, bad, "utf8");
    await assert.rejects(readPartsIndex(dir, OSA_RUN), InternalError);
    assert.equal(await readFile(path, "utf8"), bad);
  });
});

test("a parts.json that belongs to another run is refused", async () => {
  await withRepo(async (dir) => {
    await mkdir(join(dir, ".osa", "runs", OSA_RUN), { recursive: true });
    await writeFile(partsIndexPath(dir, OSA_RUN), JSON.stringify({ schema_version: 1, osa_run_id: RUN_3, entries: [] }), "utf8");
    await assert.rejects(readPartsIndex(dir, OSA_RUN), InternalError);
  });
});

test("the schema refuses a part name that does not match its phase and letter", () => {
  assert.equal(PartsIndex.safeParse({ schema_version: 1, osa_run_id: OSA_RUN, entries: [entry({ name: "p2-a" })] }).success, false);
  assert.equal(PartsIndex.safeParse({ schema_version: 1, osa_run_id: OSA_RUN, entries: [entry({ name: "p1-b" })] }).success, false);
  assert.equal(PartsIndex.safeParse({ schema_version: 1, osa_run_id: OSA_RUN, entries: [entry({ part: "F" as never, name: "p1-f" })] }).success, false);
});

test("the schema refuses two entries with the same name or the same phase run id", () => {
  const dupName = { schema_version: 1, osa_run_id: OSA_RUN, entries: [entry(), entry({ phase_run_id: RUN_2 })] };
  const dupRun = { schema_version: 1, osa_run_id: OSA_RUN, entries: [entry(), entry({ part: "B", name: "p1-b" })] };
  assert.equal(PartsIndex.safeParse(dupName).success, false);
  assert.equal(PartsIndex.safeParse(dupRun).success, false);
});

test("upsert refuses an entry that does not match the schema and writes nothing", async () => {
  await withRepo(async (dir) => {
    await assert.rejects(upsertPart(dir, OSA_RUN, entry({ state: "done" as never })), InternalError);
    assert.equal(await readPartsIndex(dir, OSA_RUN), null);
  });
});

test("a write leaves no temporary file behind", async () => {
  await withRepo(async (dir) => {
    await upsertPart(dir, OSA_RUN, entry());
    const names = await readdir(join(dir, ".osa", "runs", OSA_RUN));
    assert.deepEqual(names, ["parts.json"]);
  });
});

test("five parts of one phase are accepted; a sixth is not possible", async () => {
  await withRepo(async (dir) => {
    for (const [i, letter] of PART_LETTERS.entries()) {
      await upsertPart(dir, OSA_RUN, entry({ part: letter, name: partName(1, letter), phase_run_id: [RUN_1, RUN_2, RUN_3, RUN_4, RUN_5][i] as string }));
    }
    const index = await readPartsIndex(dir, OSA_RUN);
    assert.equal(index?.entries.length, 5);
  });
});

test("a sixth part of a phase is refused, and the five already recorded are kept", async () => {
  await withRepo(async (dir) => {
    for (const [i, letter] of PART_LETTERS.entries()) {
      await upsertPart(dir, OSA_RUN, entry({ part: letter, name: partName(1, letter), phase_run_id: [RUN_1, RUN_2, RUN_3, RUN_4, RUN_5][i] as string }));
    }
    const before = await readFile(partsIndexPath(dir, OSA_RUN), "utf8");
    await assert.rejects(upsertPart(dir, OSA_RUN, entry({ part: "F" as never, name: "p1-f", phase_run_id: RUN_6 })), InternalError);
    await assert.rejects(upsertPart(dir, OSA_RUN, entry({ phase_run_id: RUN_5 })), InternalError, "a part keeps the phase run id it was given");
    assert.equal(await readFile(partsIndexPath(dir, OSA_RUN), "utf8"), before);
  });
});

test("a part moves forward only: pending, running, then built, failed, or stopped; a stopped part runs again", async () => {
  await withRepo(async (dir) => {
    await upsertPart(dir, OSA_RUN, entry());
    await upsertPart(dir, OSA_RUN, entry({ state: "running" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "stopped" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "running" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "built" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "built", updated_at: "2026-12-01T12:00:00.000Z" }));
    assert.equal((await readPartsIndex(dir, OSA_RUN))?.entries[0]?.state, "built");
  });
});

test("a backward or out-of-order state change is refused and nothing is written", async () => {
  await withRepo(async (dir) => {
    await upsertPart(dir, OSA_RUN, entry());
    await assert.rejects(upsertPart(dir, OSA_RUN, entry({ state: "stopped" })), InternalError, "pending cannot be stopped without running first");
    await upsertPart(dir, OSA_RUN, entry({ state: "running" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "built" }));
    const before = await readFile(partsIndexPath(dir, OSA_RUN), "utf8");
    for (const state of ["pending", "running", "stopped", "failed"] as const) {
      await assert.rejects(upsertPart(dir, OSA_RUN, entry({ state })), InternalError, `built to ${state}`);
    }
    assert.equal(await readFile(partsIndexPath(dir, OSA_RUN), "utf8"), before);
  });
});

test("a new part starts pending, and a failed part does not run again", async () => {
  await withRepo(async (dir) => {
    await assert.rejects(upsertPart(dir, OSA_RUN, entry({ state: "built" })), InternalError);
    assert.equal(await readPartsIndex(dir, OSA_RUN), null);
    await upsertPart(dir, OSA_RUN, entry());
    await upsertPart(dir, OSA_RUN, entry({ state: "running" }));
    await upsertPart(dir, OSA_RUN, entry({ state: "failed" }));
    await assert.rejects(upsertPart(dir, OSA_RUN, entry({ state: "running" })), InternalError);
  });
});

test("two parts upserted at the same time are both kept", async () => {
  await withRepo(async (dir) => {
    await Promise.all([upsertPart(dir, OSA_RUN, entry()), upsertPart(dir, OSA_RUN, entry({ part: "B", name: "p1-b", phase_run_id: RUN_2 }))]);
    const index = await readPartsIndex(dir, OSA_RUN);
    assert.deepEqual(index?.entries.map((e) => e.name).sort(), ["p1-a", "p1-b"]);
  });
});
