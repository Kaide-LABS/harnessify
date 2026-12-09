// Slice A tasks (T6 to T8). They live in bench/spec-tasks, NOT bench/tasks: the swarm benchmark loads every folder of bench/tasks and its tests
// expect exactly five, so the three harder tasks stay out of it. Same format as bench/tasks (task.json, fixture/, reference/, acceptance.mjs)
// plus answer-sheet.json, which is never copied into a fixture and is shown to no agent.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { BENCH_DIR, loadAllTasks, loadTask } from "../lib/tasks.ts";
import type { TaskDef } from "../lib/types.ts";

export const SPEC_TASKS_DIR = join(BENCH_DIR, "spec-tasks");
export const SPEC_TASK_IDS = ["t6markup", "t7notes", "t8jobs"] as const;

export const AnswerSheet = z.strictObject({
  task: z.string().min(1),
  /** True when the right spec builds two independent parts; false when "Parts are not independent." is the right answer. */
  independent: z.boolean(),
  summary: z.string().min(1),
  items: z.array(z.strictObject({ id: z.string().min(1), what: z.string().min(1), match: z.array(z.string().min(1)).min(1) })).min(1),
  notIndependentExpected: z.boolean(),
});
export type AnswerSheet = z.infer<typeof AnswerSheet>;

export async function loadSpecTask(id: string, dir: string = SPEC_TASKS_DIR): Promise<TaskDef> {
  return loadTask(id, dir);
}
export async function loadSpecTasks(dir: string = SPEC_TASKS_DIR): Promise<TaskDef[]> {
  return loadAllTasks(dir);
}
export async function loadAnswerSheet(task: TaskDef): Promise<AnswerSheet> {
  const sheet = AnswerSheet.parse(JSON.parse(await readFile(join(task.dir, "answer-sheet.json"), "utf8")));
  if (sheet.task !== task.id) throw new Error(`answer sheet of ${task.id} names task ${sheet.task}`);
  if (sheet.independent === sheet.notIndependentExpected) throw new Error(`answer sheet of ${task.id}: independent and notIndependentExpected must be opposites`);
  return sheet;
}
