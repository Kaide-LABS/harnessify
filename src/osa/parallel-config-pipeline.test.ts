// `build.parallel.enabled` through the pipeline (PHASE_6_SPEC.md, B4a): exactly one warning that the build still runs sequentially, and none when off.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OsaConfig } from "../domain/osa-config.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { MemoryEventSink } from "./events.ts";
import { fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { SEQUENTIAL_BUILD_WARNING, runOsaCommand } from "./pipeline.ts";
import type { OsaDeps } from "./pipeline.ts";

const RUN_ID = "77777777-7777-4777-8777-777777777777";

let gateHome = "";
let savedGateEnv: string | undefined;

before(async () => {
  gateHome = await mkdtemp(join(tmpdir(), "osa-cfg-gate-"));
  savedGateEnv = process.env["OSA_PARALLEL_GATE"];
  process.env["OSA_PARALLEL_GATE"] = join(gateHome, "parallel-gate.json");
});

after(async () => {
  if (savedGateEnv === undefined) delete process.env["OSA_PARALLEL_GATE"];
  else process.env["OSA_PARALLEL_GATE"] = savedGateEnv;
  await rm(gateHome, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function deps(config: OsaConfig, events: MemoryEventSink): OsaDeps {
  return {
    events,
    io: { show: () => undefined, choose: () => Promise.resolve("cancel" as const), edit: () => Promise.resolve() },
    interactive: false,
    runId: RUN_ID,
    config,
    textCall: fakeModel({ prd: samplePrd() }).call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive: { runDispatchFn: () => Promise.reject(new Error("this test must not reach the build stage")) },
  };
}

test("build.parallel.enabled adds exactly one warning that the build runs sequentially", async () => {
  const repoDir = await tempGitRepo();
  const config = OsaConfig.parse({ build: { parallel: { enabled: true } } });
  const report = await runOsaCommand({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: false, stopAfterPlan: true }, deps(config, new MemoryEventSink(RUN_ID)));
  assert.equal(report.warnings.filter((w) => w === SEQUENTIAL_BUILD_WARNING).length, 1);
});

test("with parallel parts off (the default) no such warning is given", async () => {
  const repoDir = await tempGitRepo();
  const report = await runOsaCommand({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: false, stopAfterPlan: true }, deps(OsaConfig.parse({}), new MemoryEventSink(RUN_ID)));
  assert.equal(report.warnings.some((w) => w === SEQUENTIAL_BUILD_WARNING), false);
});
