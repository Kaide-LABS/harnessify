import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LedgerError } from "../domain/errors.ts";
import { buildTurnsPath } from "../util/paths.ts";
import type { TurnLedgerEntry } from "./turn-ledger.ts";
import { BuildTurnLedger, readTurnLedger, RENAME_BUDGET_MS, renameWithRetry, upsertTurnLedgerEntry, writeDurably } from "./turn-ledger.ts";

const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const PHASE_RUN = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";

function entry(overrides: Partial<TurnLedgerEntry> = {}): TurnLedgerEntry {
  return {
    phase: 1,
    phase_run_id: PHASE_RUN,
    turn_index: 0,
    slot_index: 0,
    archetype: "executor",
    provider: "claude-code",
    session: { support: "caller-chosen", id: "0f8e2c1a-7b3d-4e5f-9a6b-1c2d3e4f5a6b", mode: "create" },
    state: "started",
    head_before: "a".repeat(40),
    commits: [],
    handoff_path: `.osa/runs/${PHASE_RUN}/handoff/1/000-executor-claude-code.json`,
    failure_kind: null,
    started_at: "2026-11-29T10:00:00.000Z",
    ended_at: null,
    ...overrides,
  };
}

async function withRepo(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "osa-ledger-"));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("readTurnLedger returns null when the file is absent", async () => {
  await withRepo(async (dir) => {
    assert.equal(await readTurnLedger(dir, OSA_RUN), null);
  });
});

test("an upserted entry round-trips through the file", async () => {
  await withRepo(async (dir) => {
    const e = entry();
    await upsertTurnLedgerEntry(dir, OSA_RUN, e);
    const ledger = await readTurnLedger(dir, OSA_RUN);
    assert.deepEqual(ledger, { schema_version: 1, osa_run_id: OSA_RUN, entries: [e] });
    assert.ok(BuildTurnLedger.safeParse(JSON.parse(await readFile(buildTurnsPath(dir, OSA_RUN), "utf8"))).success);
  });
});

test("upsert replaces the entry with the same (phase_run_id, turn_index) in place and keeps the others", async () => {
  await withRepo(async (dir) => {
    const other = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
    await upsertTurnLedgerEntry(dir, OSA_RUN, entry({ turn_index: 0 }));
    await upsertTurnLedgerEntry(dir, OSA_RUN, entry({ turn_index: 1, slot_index: 1 }));
    await upsertTurnLedgerEntry(dir, OSA_RUN, entry({ phase_run_id: other, phase: 2, turn_index: 0 }));
    await upsertTurnLedgerEntry(dir, OSA_RUN, entry({ turn_index: 0, state: "completed", commits: ["b".repeat(40)], ended_at: "2026-11-29T10:05:00.000Z" }));
    const ledger = await readTurnLedger(dir, OSA_RUN);
    assert.equal(ledger?.entries.length, 3);
    assert.deepEqual(ledger?.entries.map((e) => [e.phase_run_id, e.turn_index, e.state]), [
      [PHASE_RUN, 0, "completed"],
      [PHASE_RUN, 1, "started"],
      [other, 0, "started"],
    ]);
    assert.deepEqual(ledger?.entries[0]?.commits, ["b".repeat(40)]);
  });
});

test("20 concurrent upserts all land (no lost write) and leave no .tmp file", async () => {
  await withRepo(async (dir) => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => upsertTurnLedgerEntry(dir, OSA_RUN, entry({ turn_index: i }))));
    const ledger = await readTurnLedger(dir, OSA_RUN);
    assert.deepEqual(ledger?.entries.map((e) => e.turn_index).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
    const files = await readdir(join(dir, ".osa", "runs", OSA_RUN));
    assert.deepEqual(files, ["build-turns.json"]);
  });
});

test("a corrupt ledger is never overwritten: read and upsert both throw LedgerError naming the path", async () => {
  await withRepo(async (dir) => {
    const path = buildTurnsPath(dir, OSA_RUN);
    await mkdir(join(dir, ".osa", "runs", OSA_RUN), { recursive: true });
    for (const corrupt of ["{not json", JSON.stringify({ schema_version: 2, osa_run_id: OSA_RUN, entries: [] })]) {
      await writeFile(path, corrupt, "utf8");
      await assert.rejects(readTurnLedger(dir, OSA_RUN), (err: unknown) => err instanceof LedgerError && err.message.includes(path));
      await assert.rejects(upsertTurnLedgerEntry(dir, OSA_RUN, entry()), (err: unknown) => err instanceof LedgerError && err.message.includes(path));
      assert.equal(await readFile(path, "utf8"), corrupt);
    }
    assert.deepEqual(await readdir(join(dir, ".osa", "runs", OSA_RUN)), ["build-turns.json"]);
  });
});

test("an upsert that cannot create the ledger directory throws LedgerError", async () => {
  await withRepo(async (dir) => {
    await mkdir(join(dir, ".osa", "runs"), { recursive: true });
    await writeFile(join(dir, ".osa", "runs", OSA_RUN), "a file where the run directory should be", "utf8");
    await assert.rejects(upsertTurnLedgerEntry(dir, OSA_RUN, entry()), LedgerError);
  });
});

test("the session refinements: none support carries no id, mode none exactly when id is null, a caller-chosen provider may run without an id", async () => {
  await withRepo(async (dir) => {
    await upsertTurnLedgerEntry(dir, OSA_RUN, entry({ provider: "codex-cli", session: { support: "none", id: null, mode: "none" } }));
    for (const session of [
      { support: "none", id: "x", mode: "create" },
      { support: "none", id: null, mode: "create" },
      { support: "caller-chosen", id: null, mode: "create" },
      { support: "caller-chosen", id: null, mode: "reopen" },
      { support: "caller-chosen", id: "x", mode: "none" },
    ] as const) {
      await assert.rejects(upsertTurnLedgerEntry(dir, OSA_RUN, entry({ turn_index: 5, session })), LedgerError, JSON.stringify(session));
    }
    assert.equal((await readTurnLedger(dir, OSA_RUN))?.entries.length, 1);
    // The re-run after a refused created id (OpenCode 1.x) is a caller-chosen provider running without a session.
    await upsertTurnLedgerEntry(dir, OSA_RUN, entry({ turn_index: 6, session: { support: "caller-chosen", id: null, mode: "none" } }));
    assert.equal((await readTurnLedger(dir, OSA_RUN))?.entries.length, 2);
  });
});

test("head_after and reconcile_from are optional: an entry without them still loads, one with them round-trips, a bad one is refused", async () => {
  await withRepo(async (dir) => {
    const older = entry();
    assert.equal("head_after" in older, false);
    await upsertTurnLedgerEntry(dir, OSA_RUN, older);
    assert.deepEqual((await readTurnLedger(dir, OSA_RUN))?.entries, [older], "an entry from before the fields existed loads as it was");
    const closed = entry({ state: "stopped", head_after: "b".repeat(40), reconcile_from: "c".repeat(40) });
    await upsertTurnLedgerEntry(dir, OSA_RUN, closed);
    assert.deepEqual((await readTurnLedger(dir, OSA_RUN))?.entries, [closed]);
    await assert.rejects(upsertTurnLedgerEntry(dir, OSA_RUN, entry({ head_after: "not-a-commit" })), (err: unknown) => err instanceof LedgerError);
  });
});

// RR1: on Windows another process can hold build-turns.json open for a while, and the rename onto it is refused until it lets go.
// The lock is simulated by a rename that fails with EPERM until a virtual clock (advanced only by the injected sleep) passes `heldMs`.
function lockedRename(heldMs: number): { rename: (from: string, to: string) => Promise<void>; sleep: (ms: number) => Promise<void>; tries: () => number; waited: () => number } {
  let now = 0;
  let tries = 0;
  return {
    rename: async (from, to) => {
      tries += 1;
      if (now < heldMs) throw Object.assign(new Error(`EPERM: operation not permitted, rename '${from}' -> '${to}'`), { code: "EPERM" });
      await rename(from, to);
    },
    sleep: (ms) => {
      now += ms;
      return Promise.resolve();
    },
    tries: () => tries,
    waited: () => now,
  };
}

test("RR1: a ledger write survives another process holding the file for several seconds, and retries within a bounded budget", async () => {
  const dir = await mkdtemp(join(tmpdir(), "osa-writedurably-"));
  try {
    const path = join(dir, "build-turns.json");
    await writeFile(path, "old\n", "utf8");
    const lock = lockedRename(3_000);
    await writeDurably(path, "new\n", { ...lock, retry: true });
    assert.equal(await readFile(path, "utf8"), "new\n", "the new content landed once the lock was let go");
    assert.ok(lock.tries() > 5, `more than the old five tries (${String(lock.tries())})`);
    assert.ok(lock.waited() >= 3_000 && lock.waited() < 4_000, `it waited only as long as it had to (${String(lock.waited())} ms)`);
    assert.deepEqual((await readdir(dir)).sort(), ["build-turns.json"], "no temp file is left behind");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("RR1: a lock that is never let go fails the write after the whole budget, with the old file intact and no temp file left", async () => {
  const dir = await mkdtemp(join(tmpdir(), "osa-writedurably-"));
  try {
    const path = join(dir, "build-turns.json");
    await writeFile(path, "old\n", "utf8");
    const lock = lockedRename(Number.POSITIVE_INFINITY);
    await assert.rejects(writeDurably(path, "new\n", { ...lock, retry: true }), /EPERM/);
    assert.equal(await readFile(path, "utf8"), "old\n");
    assert.deepEqual((await readdir(dir)).sort(), ["build-turns.json"]);
    assert.equal(lock.waited(), RENAME_BUDGET_MS);
    assert.ok(RENAME_BUDGET_MS >= 5_000 && RENAME_BUDGET_MS <= 15_000, `a budget of seconds, not forever (${String(RENAME_BUDGET_MS)} ms)`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("RR1: an error that is not a lock (ENOENT, or any error off Windows) is thrown at once, not retried", async () => {
  const calls = { n: 0 };
  const failWith = (code: string) => () => {
    calls.n += 1;
    return Promise.reject(Object.assign(new Error(code), { code }));
  };
  const noSleep = () => Promise.reject(new Error("must not sleep"));
  await assert.rejects(renameWithRetry("a", "b", { rename: failWith("ENOENT"), sleep: noSleep, retry: true }), /ENOENT/);
  await assert.rejects(renameWithRetry("a", "b", { rename: failWith("EPERM"), sleep: noSleep, retry: false }), /EPERM/);
  assert.equal(calls.n, 2);
});
