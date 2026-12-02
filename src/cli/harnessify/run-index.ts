// Where a foreground run lives, so watch/status/resume/cancel find it from any cwd.
//
// Why an index and not a --repo-dir flag on the verbs: PHASE_1_SPEC.md fixes verb routing to `<verb> <run-id>` plus that verb's allowed
// flags (--json, --notify, --accept-risky), and a word after the id that is not one of them makes the command a usage error. Adding
// --repo-dir would widen routing and the usage lines the spec states. Instead the foreground run (main.ts, the `osa` case) writes one small
// file per run, <home>/.osa/harnessify/runs/<run-id>.json = {runId, repoDir}, next to the user's other OSA storage (~/.osa/cbm,
// ~/.osa/memory.db). The verbs look in <cwd>/.osa/runs first, exactly as before; only when that folder does not exist is the index read,
// and its entry is used only when the indexed run folder exists. Anything else (unknown id, invalid id, missing or unreadable index)
// resolves to cwd, so the unknown-run path and its exit code 1 are unchanged. Run files are never modified; the index is best effort and
// a failed write is a warning only. Runs started through MCP (osa_plan/osa_build) are not indexed: they already name their repo_dir.

import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { isValidRunId } from "./route.ts";

export interface RunLocation {
  repoDir: string;
  runsDir: string;
}

type Writer = { write(chunk: string): void };

export function defaultRunIndexDir(home: string = homedir()): string {
  return join(home, ".osa", "harnessify", "runs");
}

function runsDirOf(repoDir: string): string {
  return resolve(repoDir, ".osa", "runs");
}

async function isDir(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** Records the repo dir of a foreground run. An invalid id writes nothing; a write failure prints one warning to err. */
export async function recordRunLocation(indexDir: string, runId: string, repoDir: string, err: Writer): Promise<void> {
  if (!isValidRunId(runId)) return;
  try {
    await mkdir(indexDir, { recursive: true });
    await writeFile(join(indexDir, `${runId}.json`), JSON.stringify({ runId, repoDir: resolve(repoDir) }) + "\n", "utf8");
  } catch (e) {
    err.write(`warning: could not record the location of run ${runId}: ${e instanceof Error ? e.message : String(e)}\n`);
  }
}

/** The repo dir and runs root for a run id: cwd when its run folder is there (or nothing better is known), else the indexed repo dir. */
export async function resolveRunLocation(cwd: string, indexDir: string, runId: string): Promise<RunLocation> {
  const here: RunLocation = { repoDir: resolve(cwd), runsDir: runsDirOf(cwd) };
  if (!isValidRunId(runId)) return here;
  if (await isDir(join(here.runsDir, runId))) return here;
  let entry: unknown;
  try {
    entry = JSON.parse(await readFile(join(indexDir, `${runId}.json`), "utf8"));
  } catch {
    return here;
  }
  if (typeof entry !== "object" || entry === null) return here;
  const { runId: id, repoDir } = entry as Record<string, unknown>;
  if (id !== runId || typeof repoDir !== "string" || repoDir === "") return here;
  const there: RunLocation = { repoDir: resolve(repoDir), runsDir: runsDirOf(repoDir) };
  return (await isDir(join(there.runsDir, runId))) ? there : here;
}
