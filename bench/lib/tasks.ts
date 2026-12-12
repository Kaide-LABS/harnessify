import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { TaskDef } from "./types.ts";

const TaskFile = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+$/),
  title: z.string().min(1),
  goal: z.string().min(1),
  parts: z.array(z.strictObject({ name: z.string().min(1), files: z.array(z.string().min(1)).min(1) })).length(2),
  estimate: z.strictObject({ sequentialTokens: z.number().int().positive() }),
});

export const BENCH_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
export const TASKS_DIR = join(BENCH_DIR, "tasks");
/** Larger tasks. They are never part of the default run; `--tasks <id>` finds them here when the id is not in TASKS_DIR. */
export const LARGE_TASKS_DIR = join(BENCH_DIR, "tasks-large");
/** The task the proof run uses: the smallest by its estimated sequential tokens (ties by id). */
export function smallestTask(tasks: readonly TaskDef[]): TaskDef {
  const sorted = [...tasks].sort((a, b) => a.estimate.sequentialTokens - b.estimate.sequentialTokens || a.id.localeCompare(b.id));
  const first = sorted[0];
  if (first === undefined) throw new Error("no tasks");
  return first;
}

export async function loadTask(id: string, tasksDir: string = TASKS_DIR): Promise<TaskDef> {
  const dir = join(tasksDir, id);
  const parsed = TaskFile.parse(JSON.parse(await readFile(join(dir, "task.json"), "utf8")));
  if (parsed.id !== id) throw new Error(`task ${id}: task.json has id ${parsed.id}`);
  return { ...parsed, dir };
}

export async function loadAllTasks(tasksDir: string = TASKS_DIR): Promise<TaskDef[]> {
  const ids = (await readdir(tasksDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  return Promise.all(ids.map((id) => loadTask(id, tasksDir)));
}
