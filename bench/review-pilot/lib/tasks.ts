import { cp, mkdir, readdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { PilotTask } from "./types.ts";

export const PILOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
export const TASKS_DIR = join(PILOT_DIR, "tasks");

const TaskFile = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+$/),
  title: z.string().min(1),
  kind: z.string().min(1),
  planted: z.boolean(),
  bugFile: z.string().min(1).optional(),
  bug: z.string().min(1).optional(),
  failingInputs: z.array(z.string().min(1)).optional(),
  example: z.string().min(1).optional(),
  decoy: z.string().min(1).optional(),
  decoyInputs: z.array(z.string().min(1)).optional(),
  decoyFile: z.string().min(1).optional(),
});

/** Order in which tasks are listed: the eight planted ones, then the four clean ones. */
export async function loadTasks(tasksDir: string = TASKS_DIR): Promise<PilotTask[]> {
  const ids = (await readdir(tasksDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const tasks: PilotTask[] = [];
  for (const id of ids) {
    const dir = join(tasksDir, id);
    const t = TaskFile.parse(JSON.parse(await readFile(join(dir, "task.json"), "utf8")));
    if (t.id !== id) throw new Error(`task ${id}: task.json has id ${t.id}`);
    if (t.planted && (t.bugFile === undefined || t.bug === undefined || t.failingInputs === undefined || t.example === undefined)) {
      throw new Error(`task ${id}: a planted task needs bugFile, bug, failingInputs and example`);
    }
    tasks.push({
      id,
      title: t.title,
      kind: t.kind,
      planted: t.planted,
      dir,
      bugFile: t.bugFile ?? null,
      bug: t.bug ?? null,
      failingInputs: t.failingInputs ?? [],
      example: t.example ?? null,
      decoy: t.decoy ?? null,
      decoyInputs: t.decoyInputs ?? [],
    });
  }
  return tasks.sort((a, b) => Number(b.planted) - Number(a.planted) || a.id.localeCompare(b.id));
}

/** Copies the task's `repo/` (and only that) to `dest`. */
export async function copyRepo(task: PilotTask, dest: string): Promise<void> {
  await mkdir(dest, { recursive: true });
  await cp(join(task.dir, "repo"), dest, { recursive: true });
}

/** Lays the task's `fixed/` files over a copy of the repository. Only for proving a checker and for the fake executor. */
export async function applyFix(task: PilotTask, dest: string): Promise<boolean> {
  const fixed = join(task.dir, "fixed");
  if (!(await stat(fixed).then((s) => s.isDirectory(), () => false))) return false;
  await cp(fixed, dest, { recursive: true });
  return true;
}

export function checkerPath(task: PilotTask): string {
  return join(task.dir, "checker.mjs");
}
