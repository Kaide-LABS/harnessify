// `agents.reviewer.style` reaches every phase's run config through the pipeline: adversarial unless the config says "standard".

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { OsaConfig, defaultOsaConfig } from "../domain/osa-config.ts";
import type { RunConfig } from "../domain/run.ts";
import type { RunResult } from "../dispatch/run-loop.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { MemoryEventSink } from "./events.ts";
import { fakeModel, researchFetch, tempGitRepo } from "./fixtures.test.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaDeps } from "./pipeline.ts";
import type { LockIO } from "./lock.ts";

const RUN_ID = "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd";
const io: LockIO = { show: () => undefined, choose: () => Promise.resolve("lock"), edit: () => Promise.resolve() };
const ok: RunResult = { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };

async function styles(config: OsaConfig): Promise<(string | undefined)[]> {
  const repoDir = await tempGitRepo();
  const seen: (string | undefined)[] = [];
  const dispatch = async (rc: RunConfig): Promise<RunResult> => {
    seen.push(rc.reviewer_style);
    const specDir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
    await mkdir(`${repoDir}/${specDir}`, { recursive: true });
    await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${specDir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "next\n", "utf8");
    return ok;
  };
  const deps: OsaDeps = {
    events: new MemoryEventSink(RUN_ID),
    io,
    interactive: true,
    runId: RUN_ID,
    config,
    textCall: fakeModel().call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive: { runDispatchFn: dispatch as never },
  };
  const report = await runOsaCommand({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false }, deps);
  assert.equal(report.ok, true, report.problems.join("; "));
  return seen;
}

test("by default every phase of the build is dispatched with the adversarial reviewer", async () => {
  const seen = await styles(defaultOsaConfig());
  assert.ok(seen.length >= 1);
  assert.deepEqual([...new Set(seen)], ["adversarial"]);
});

test('agents.reviewer.style "standard" reaches every phase', async () => {
  const seen = await styles(OsaConfig.parse({ agents: { reviewer: { style: "standard" } } }));
  assert.ok(seen.length >= 1);
  assert.deepEqual([...new Set(seen)], ["standard"]);
});
