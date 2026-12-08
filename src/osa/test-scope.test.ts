// The per-phase record of `build.testScope`: a phase keeps the value it started with, a resume does not change it, a later phase takes the current setting.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { tmpdir } from "node:os";
import { resolvePhaseTestScope, testScopePath } from "./test-scope.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

async function withRepo(fn: (repo: string) => Promise<void>): Promise<void> {
  const repo = await realpath(await mkdtemp(`${await realpath(tmpdir())}/osa-test-scope-`));
  try {
    await fn(repo);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
}

test("the first call records the configured value and returns it", async () => {
  await withRepo(async (repo) => {
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 1, "touched"), "touched");
    const record = JSON.parse(await readFile(testScopePath(repo, RUN_ID), "utf8")) as { phases: Record<string, string> };
    assert.deepEqual(record.phases, { "1": "touched" });
  });
});

test("a resume keeps the value the phase started with, even when the setting changed", async () => {
  await withRepo(async (repo) => {
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 2, "touched"), "touched");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 2, "full", true), "touched");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 2, "full"), "touched");
    await resolvePhaseTestScope(repo, RUN_ID, 3, "full");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 3, "touched"), "full");
  });
});

test("a phase with no record yet takes the current setting, and earlier phases are kept", async () => {
  await withRepo(async (repo) => {
    await resolvePhaseTestScope(repo, RUN_ID, 1, "full");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 2, "touched"), "touched");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 1, "touched"), "full");
  });
});

test("a phase under way with no record (a run from before the setting) keeps the earlier wording: full", async () => {
  await withRepo(async (repo) => {
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 1, "touched", true), "full");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 1, "touched"), "full");
  });
});

test("an unreadable record is treated as absent and does not stop the build", async () => {
  await withRepo(async (repo) => {
    const path = testScopePath(repo, RUN_ID);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, "not json", "utf8");
    assert.equal(await resolvePhaseTestScope(repo, RUN_ID, 1, "touched"), "touched");
  });
});
