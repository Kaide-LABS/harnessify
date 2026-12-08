// The durable registry of the part worktrees one OSA run creates: `.osa/runs/<osa-run-id>/worktrees.json` (PHASE_6_SPEC.md, B4a).
//
// An entry is written in state `intended` before `git worktree add` runs and changed to `created` after it succeeds, so a crash in between
// leaves a record of a worktree that may exist. Removal moves an entry to `removing`, then `removed` or `kept`. The file is written with
// `writeDurably`, and one that exists but does not parse is never overwritten: the operation stops and names the file.

import { readFile } from "node:fs/promises";
import { z } from "zod";
import { InternalError } from "../domain/errors.ts";
import { worktreeRegistryPath } from "../util/paths.ts";
import { writeDurably } from "./turn-ledger.ts";

export const WORKTREE_STATES = ["intended", "created", "removing", "removed", "kept"] as const;
export type WorktreeState = (typeof WORKTREE_STATES)[number];

const Oid = z.string().regex(/^[0-9a-f]{40,64}$/);

export const WorktreeEntry = z.strictObject({
  part: z.string().regex(/^[a-z0-9-]{1,32}$/),
  path: z.string().min(1),
  branch: z.string().min(1),
  base_sha: Oid,
  state: z.enum(WORKTREE_STATES),
  reason: z.string().nullable(),
  updated_at: z.string().min(1),
});
export type WorktreeEntry = z.infer<typeof WorktreeEntry>;

export const WorktreeRegistry = z.strictObject({
  schema_version: z.literal(1),
  run_id: z.uuid(),
  /** The absolute root the run's part worktrees live under, recorded before the first one. A later process uses this root, never a recomputed one. */
  root: z.string().min(1),
  entries: z.array(WorktreeEntry),
});
export type WorktreeRegistry = z.infer<typeof WorktreeRegistry>;

/** null when the registry is absent; throws when it exists but cannot be read or does not validate (it is then never overwritten). */
export async function readWorktreeRegistry(repoDir: string, runId: string): Promise<WorktreeRegistry | null> {
  const path = worktreeRegistryPath(repoDir, runId);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new InternalError(`The worktree registry ${path} could not be read: ${err instanceof Error ? err.message : String(err)}`, { path });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new InternalError(`The worktree registry ${path} is not valid JSON, so it is not overwritten: ${err instanceof Error ? err.message : String(err)}`, { path });
  }
  const result = WorktreeRegistry.safeParse(parsed);
  if (!result.success) throw new InternalError(`The worktree registry ${path} does not match its schema, so it is not overwritten.`, { path });
  if (result.data.run_id !== runId) throw new InternalError(`The worktree registry ${path} belongs to another run, so it is not overwritten.`, { path });
  return result.data;
}

async function save(repoDir: string, registry: WorktreeRegistry): Promise<void> {
  await writeDurably(worktreeRegistryPath(repoDir, registry.run_id), `${JSON.stringify(registry, null, 2)}\n`);
}

/** The registry, created with `root` when it does not exist yet. An existing registry keeps the root it recorded. */
export async function ensureWorktreeRegistry(repoDir: string, runId: string, root: string): Promise<WorktreeRegistry> {
  const existing = await readWorktreeRegistry(repoDir, runId);
  if (existing !== null) return existing;
  const created: WorktreeRegistry = { schema_version: 1, run_id: runId, root, entries: [] };
  await save(repoDir, created);
  return created;
}

/** Inserts or replaces the entry for `entry.part`, then writes the registry durably. The registry must already exist. */
export async function recordWorktreeEntry(repoDir: string, runId: string, entry: WorktreeEntry): Promise<void> {
  const registry = await readWorktreeRegistry(repoDir, runId);
  if (registry === null) throw new InternalError(`No worktree registry exists for run ${runId}; it is created before any worktree is.`, { runId });
  const checked = WorktreeEntry.parse(entry);
  const entries = registry.entries.some((e) => e.part === checked.part)
    ? registry.entries.map((e) => (e.part === checked.part ? checked : e))
    : [...registry.entries, checked];
  await save(repoDir, { ...registry, entries });
}
