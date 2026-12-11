// The backstop for the adversarial review mode: a reviewer is told to keep its throwaway scripts outside the repository, and Harnessify must not commit one
// that it left inside anyway. See `captureTurnLeftovers` in turn.ts.

import { access, mkdir, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { OSA_DIR_NAME } from "../util/paths.ts";
import { workingTreeChanges } from "../verify/git.ts";

// ---- Throwaway files -------------------------------------------------------------------------------------------------------------------------------
//
// The section tells the reviewer to keep its scripts outside the repository. Harnessify commits whatever a turn leaves uncommitted (`captureTurnLeftovers`
// in turn.ts), so a script left in the repository would be committed under the project's name. This is the backstop: a NEW, uncommitted file that looks
// like a throwaway is moved under `.osa/runs/<id>/reviewer-scratch/` (never deleted, never committed) before that commit. Files the reviewer's fix
// legitimately adds (source and test files) are never matched: the test is on the name, and a test file name is exempt.

const SCRATCH_STEM = /^[._]*(repro|reproduce|reproduction|poc|probe|scratch|throwaway|tmp|temp|debug|demo|exploit|defect|adversarial|demonstrate)([-_.]|\d|$)/i;
const SCRATCH_DIR = /^(scratch|tmp|temp|throwaway|repro|adversarial)$/i;
const TEST_BASE = /[._-](test|spec)([._-]|$)|^test[_-]/i;
const TEST_DIR = /^(__tests__|tests?)$/i;

/** True for a path that looks like a reviewer's throwaway script. Pure. */
export function looksLikeScratch(relPath: string): boolean {
  const parts = relPath.split("/");
  const base = parts[parts.length - 1] ?? "";
  if (TEST_BASE.test(base) || parts.slice(0, -1).some((dir) => TEST_DIR.test(dir))) return false;
  if (parts.slice(0, -1).some((dir) => SCRATCH_DIR.test(dir))) return true;
  return SCRATCH_STEM.test(base);
}

/** Where a run keeps what was set aside from the repository. */
export function reviewerScratchDir(repoDir: string, runId: string): string {
  return `${repoDir}/${OSA_DIR_NAME}/runs/${runId}/reviewer-scratch`;
}

/**
 * Moves every new, uncommitted file that {@link looksLikeScratch} out of the working tree into {@link reviewerScratchDir}, and returns the repo-relative
 * paths it moved. Only files git does not track and does not ignore are looked at, so nothing the project has committed can be moved, and nothing is deleted.
 * `failed` lists files that looked like scratch but could not be moved (they stay in place). Call it before the commit of a turn's leftovers.
 */
export async function setAsideScratchFiles(repoDir: string, runId: string): Promise<{ readonly moved: string[]; readonly failed: string[] }> {
  const { untracked } = await workingTreeChanges(repoDir, [OSA_DIR_NAME]);
  const moved: string[] = [];
  const failed: string[] = [];
  const root = reviewerScratchDir(repoDir, runId);
  for (const rel of untracked.filter(looksLikeScratch)) {
    try {
      let target = join(root, rel);
      for (let n = 1; await exists(target); n += 1) target = join(root, `${rel}.${String(n)}`);
      await mkdir(dirname(target), { recursive: true });
      await rename(join(repoDir, rel), target);
      moved.push(rel);
    } catch {
      // A file that could not be moved stays where it is, and the caller says so: the turn must not fail over a throwaway script.
      failed.push(rel);
    }
  }
  return { moved, failed };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
