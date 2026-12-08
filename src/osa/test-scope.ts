// The test scope a phase builds with, kept per phase.
//
// `build.testScope` is read from the configuration when a phase starts. The value is written to `.osa/runs/<run-id>/test-scope.json` at that moment, and
// a resumed phase reads its own value back, so changing the setting between an interruption and the resume never changes how a phase in flight is
// worded. The next phase that has no record yet takes the current setting (the same rule `build.parallel.secondPass` follows for a part).

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { TestScope } from "../domain/run.ts";
import { osaDir } from "../util/paths.ts";

const TestScopeRecord = z.strictObject({ schema_version: z.literal(1), phases: z.record(z.string(), TestScope) });
type TestScopeRecord = z.infer<typeof TestScopeRecord>;

/** Where the per-phase test scopes of a run live. */
export function testScopePath(repoDir: string, runId: string): string {
  return `${osaDir(repoDir)}/runs/${runId}/test-scope.json`;
}

async function readRecord(repoDir: string, runId: string): Promise<TestScopeRecord | null> {
  try {
    return TestScopeRecord.parse(JSON.parse(await readFile(testScopePath(repoDir, runId), "utf8")));
  } catch {
    return null;
  }
}

/** The scope phase `phase` keeps: the recorded one, else `configured` (which is then recorded; `inFlightWithoutRecord` makes it "full"). A record that cannot be written does not stop the build. */
export async function resolvePhaseTestScope(repoDir: string, runId: string, phase: number, configured: TestScope, inFlightWithoutRecord = false): Promise<TestScope> {
  const record = await readRecord(repoDir, runId);
  const recorded = record?.phases[String(phase)];
  if (recorded !== undefined) return recorded;
  // A phase already under way when this record was introduced (a resume with no record) started with the earlier wording: "full".
  if (inFlightWithoutRecord) configured = "full";
  try {
    const path = testScopePath(repoDir, runId);
    await mkdir(dirname(path), { recursive: true });
    const next: TestScopeRecord = { schema_version: 1, phases: { ...(record?.phases ?? {}), [String(phase)]: configured } };
    await writeFile(`${path}.tmp`, JSON.stringify(next, null, 2) + "\n", "utf8");
    await rename(`${path}.tmp`, path);
  } catch {
    // Not recorded: the phase still uses the configured value for this process.
  }
  return configured;
}
