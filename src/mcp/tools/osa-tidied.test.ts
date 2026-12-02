// OSA backlog item 7, step 4: a run whose files were tidied out of the git history is never carried on by osa_build or osa_spec, whatever else would
// have allowed it; the same run without the tidy record still carries on. Fake providers only.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { fakeModel, researchFetch, samplePrd, tempGitRepo } from "../../osa/fixtures.test.ts";
import type { OsaDeps } from "../../osa/pipeline.ts";
import { hiddenRunRef, historyRewritePath } from "../../osa/run-files.ts";
import { MinIntervalLimiter } from "../../research/net/http.ts";
import { NoopTrimmer } from "../../trim/trimmer.ts";
import { forgetJobsAsIfRestarted, osaRunStatus, planOsaRun, runningJobs, startOsaBuild, startOsaSpec, waitForJobs } from "./osa.ts";
import type { OsaToolDeps } from "./osa.ts";

function fileDeps(repoDir: string): OsaToolDeps {
  const git = (...args: string[]): string => execFileSync("git", args, { cwd: repoDir, encoding: "utf8" }).trim();
  const runDispatchFn = (async (rc: { spec_path: string; phase: number; is_final_phase: boolean }) => {
    const dir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
    await mkdir(`${repoDir}/${dir}`, { recursive: true });
    await writeFile(`${repoDir}/work-phase${String(rc.phase)}.txt`, `phase ${String(rc.phase)} done\n`, "utf8");
    await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${dir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "x\n", "utf8");
    git("add", "-A");
    git("commit", "-q", "-m", `phase ${String(rc.phase)} work`);
    return { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };
  }) as never;
  const pipeline: Partial<OsaDeps> = {
    textCall: fakeModel({ prd: samplePrd({ risky: false }) }).call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop"), note: null },
    drive: { runDispatchFn },
  };
  return { pipeline };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function awaitGate(repoDir: string, runId: string): Promise<string> {
  for (let i = 0; i < 600; i++) {
    const st = await osaRunStatus({ repo_dir: repoDir, run_id: runId });
    if (!("refusal" in st) && st.state === "awaiting_confirmation" && st.stage === "spec") return st.spec_sha256 as string;
    if (!("refusal" in st) && (st.state === "stopped" || st.state === "finished")) throw new Error(`the run ended before the gate: ${st.message}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("the run never reached the post-spec gate");
}

const TIDIED = /was tidied; its original history is kept at refs\/osa\/runs\/[0-9a-f-]{36}; start a new run/;

test("osa_build and osa_spec refuse a tidied run (record or hidden ref) before touching anything; without the tidy marker the same run is carried on", async () => {
  const repoDir = await tempGitRepo();
  const deps = fileDeps(repoDir);
  const plan = await planOsaRun({ repo_dir: repoDir, prompt: "make a word counter", files: [], answers: {} }, deps);
  await startOsaSpec({ repo_dir: repoDir, run_id: plan.run_id, plan_sha256: plan.plan_sha256, decision: "go" }, deps);
  const specSha = await awaitGate(repoDir, plan.run_id);
  // The server restarted while the run waited at the gate: it is resumable from its saved spec, as long as it is not tidied.
  forgetJobsAsIfRestarted();
  const runDir = `${repoDir}/.osa/runs/${plan.run_id}`;
  const lock = { repo_dir: repoDir, run_id: plan.run_id, spec_sha256: specSha, decision: "lock" as const, accept_risky_assumptions: false };
  const before = (await readdir(runDir)).sort();

  for (const marker of ["record-moved", "record-complete", "hidden-ref"] as const) {
    if (marker === "hidden-ref") {
      await rm(historyRewritePath(repoDir, plan.run_id), { force: true });
      execFileSync("git", ["update-ref", hiddenRunRef(plan.run_id), "HEAD"], { cwd: repoDir });
    } else {
      await writeFile(historyRewritePath(repoDir, plan.run_id), JSON.stringify({ status: marker === "record-moved" ? "moved" : "complete" }), "utf8");
    }
    const build = await startOsaBuild(lock, deps);
    assert.ok("refusal" in build, `${marker}: osa_build must refuse`);
    assert.match(build.refusal, TIDIED, marker);
    const spec = await startOsaSpec({ repo_dir: repoDir, run_id: plan.run_id, plan_sha256: plan.plan_sha256, decision: "go" }, deps);
    assert.ok("refusal" in spec, `${marker}: osa_spec must refuse`);
    assert.match(spec.refusal, TIDIED, marker);
    assert.deepEqual(runningJobs(), [], `${marker}: nothing was launched`);
    assert.ok(!(await exists(`${runDir}/mcp-result.json`)), `${marker}: no result was written over the run`);
    assert.deepEqual((await readdir(runDir)).sort(), before.concat(marker === "hidden-ref" ? [] : ["history-rewrite.json"]).sort(), `${marker}: the run folder is as it was`);
  }

  // A run another run's `osa tidy --allow-other-runs` renumbered is refused with its own message.
  execFileSync("git", ["update-ref", "-d", hiddenRunRef(plan.run_id)], { cwd: repoDir });
  await writeFile(`${runDir}/renumbered-by.json`, JSON.stringify({ by_run_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", at: "2026-12-02T10:00:00.000Z" }), "utf8");
  const renumberedBuild = await startOsaBuild(lock, deps);
  assert.ok("refusal" in renumberedBuild && /renumbered by tidying run aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/.test(renumberedBuild.refusal) && /cannot be resumed/.test(renumberedBuild.refusal), JSON.stringify(renumberedBuild));
  const renumberedSpec = await startOsaSpec({ repo_dir: repoDir, run_id: plan.run_id, plan_sha256: plan.plan_sha256, decision: "go" }, deps);
  assert.ok("refusal" in renumberedSpec && /renumbered by tidying run/.test(renumberedSpec.refusal));
  assert.deepEqual(runningJobs(), []);
  await rm(`${runDir}/renumbered-by.json`);

  // Remove the marker: the run is an ordinary resumable run again, and is carried on.
  execFileSync("git", ["update-ref", "-d", hiddenRunRef(plan.run_id)], { cwd: repoDir });
  await rm(historyRewritePath(repoDir, plan.run_id), { force: true });
  const released = await startOsaBuild(lock, deps);
  if ("refusal" in released) throw new Error(released.refusal);
  assert.equal(released.status, "started");
  await waitForJobs();
  assert.ok(await exists(`${repoDir}/BUILD_COMPLETE.md`), "the un-tidied run was built");
});
