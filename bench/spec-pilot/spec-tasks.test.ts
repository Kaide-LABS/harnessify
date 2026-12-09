// T6 to T8: the reference solutions pass their own tests and acceptance checks, the checks are not vacuous, and the goals leave the seam to the spec.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runAcceptance, parseTapCounts } from "../lib/evaluate.ts";
import { loadAnswerSheet, loadSpecTasks, SPEC_TASK_IDS } from "./tasks.ts";

function nodeTest(cwd: string): Promise<string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && k !== "NODE_TEST_CONTEXT") env[k] = v;
  return new Promise((resolve) => execFile(process.execPath, ["--test", "--test-reporter=tap"], { cwd, env }, (_e, out) => resolve(out)));
}

/** Names the goal must NOT contain: they are the seam, and the spec has to choose them. */
const SEAM_NAMES: Record<string, string[]> = {
  t6markup: ["children", "blocks", "nodes", "kind", "type:", "tree"],
  t7notes: ["loadNotes", "saveNotes", "nextId", "version", "load(", "save(", "schema", "record"],
  t8jobs: [],
};

test("there are three tasks, T6 to T8, outside bench/tasks", async () => {
  const tasks = await loadSpecTasks();
  assert.deepEqual(tasks.map((t) => t.id), [...SPEC_TASK_IDS].sort());
  assert.ok(tasks.every((t) => t.dir.includes("spec-tasks")));
});

test("each answer sheet loads; exactly T8 expects 'not independent'", async () => {
  const tasks = await loadSpecTasks();
  const sheets = await Promise.all(tasks.map(loadAnswerSheet));
  assert.deepEqual(sheets.filter((s) => s.notIndependentExpected).map((s) => s.task), ["t8jobs"]);
  const t8 = sheets.find((s) => s.task === "t8jobs");
  assert.match(t8?.summary ?? "", /Parts are not independent\./);
  assert.ok(sheets.every((s) => s.items.length >= 5));
});

test("the goals of T6 and T7 leave the shared names to the spec", async () => {
  for (const t of await loadSpecTasks()) {
    for (const name of SEAM_NAMES[t.id] ?? []) assert.ok(!t.goal.includes(name), `${t.id}'s goal names the seam: ${name}`);
  }
});

test("T8's two parts both name the same source file (the reason it is not independent)", async () => {
  const t8 = (await loadSpecTasks()).find((t) => t.id === "t8jobs");
  const [a, b] = t8?.parts ?? [];
  assert.ok(a?.files.some((f) => b?.files.includes(f) && f.startsWith("src/")));
});

for (const id of SPEC_TASK_IDS) {
  test(`${id}: the reference solution passes its own tests and every acceptance check; the empty fixture passes none`, async () => {
    const task = (await loadSpecTasks()).find((t) => t.id === id);
    assert.ok(task);
    const empty = await mkdtemp(join(tmpdir(), `spec-task-${id}-empty-`));
    await cp(join(task.dir, "fixture"), empty, { recursive: true });
    const none = await runAcceptance(task, empty);
    assert.ok(none !== null && none.length >= 8 && none.every((c) => !c.pass), "no acceptance check may pass without a solution");

    const ref = await mkdtemp(join(tmpdir(), `spec-task-${id}-ref-`));
    await cp(join(task.dir, "fixture"), ref, { recursive: true });
    await cp(join(task.dir, "reference"), ref, { recursive: true });
    const checks = await runAcceptance(task, ref);
    assert.ok(checks !== null && checks.length >= 8);
    assert.deepEqual(checks.filter((c) => !c.pass).map((c) => c.name), []);
    const counts = parseTapCounts(await nodeTest(ref));
    assert.ok(counts.pass >= 4 && counts.fail === 0, JSON.stringify(counts));
  });
}
