// Whether a phase runs its review and its test suite at the same time, kept per phase.
//
// `build.reviewDuringSuite` is read from the configuration when a phase starts. The value is written to `.osa/runs/<run-id>/review-during-suite.json` at that
// moment, and a resumed phase reads its own value back, so changing the setting between an interruption and the resume never changes how a phase in flight
// runs (the same rule `build.testScope` follows, see `test-scope.ts`). A resume with no record is a phase that began before the setting existed: false.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { osaDir } from "../util/paths.ts";

const Record = z.strictObject({ schema_version: z.literal(1), phases: z.record(z.string(), z.boolean()) });
type Record = z.infer<typeof Record>;

/** Where the per-phase values of a run live. */
export function reviewDuringSuitePath(repoDir: string, runId: string): string {
  return `${osaDir(repoDir)}/runs/${runId}/review-during-suite.json`;
}

async function readRecord(repoDir: string, runId: string): Promise<Record | null> {
  try {
    return Record.parse(JSON.parse(await readFile(reviewDuringSuitePath(repoDir, runId), "utf8")));
  } catch {
    return null;
  }
}

/** The value phase `phase` keeps: the recorded one, else `configured` (which is then recorded; `inFlightWithoutRecord` makes it false). A record that cannot be written does not stop the build. */
export async function resolvePhaseReviewDuringSuite(repoDir: string, runId: string, phase: number, configured: boolean, inFlightWithoutRecord = false): Promise<boolean> {
  const record = await readRecord(repoDir, runId);
  const recorded = record?.phases[String(phase)];
  if (recorded !== undefined) return recorded;
  if (inFlightWithoutRecord) configured = false;
  // Nothing is written for the default: a build that never turns the setting on leaves no new file.
  if (!configured) return false;
  try {
    const path = reviewDuringSuitePath(repoDir, runId);
    await mkdir(dirname(path), { recursive: true });
    const next: Record = { schema_version: 1, phases: { ...(record?.phases ?? {}), [String(phase)]: configured } };
    await writeFile(`${path}.tmp`, JSON.stringify(next, null, 2) + "\n", "utf8");
    await rename(`${path}.tmp`, path);
  } catch {
    // Not recorded: the phase still uses the configured value for this process.
  }
  return configured;
}
