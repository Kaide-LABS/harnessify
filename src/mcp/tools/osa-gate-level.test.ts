// A level chosen at the approval gate (PHASE_6_SPEC.md, carry-over 4): the switch writes the record with source "gate" and keeps the classification,
// light over flagged work needs the acknowledgement, and the build's phases follow the new level. Research and the spec are not redone.

import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { test } from "node:test";
import type { BabyPrd, ProcessAssessment } from "../../domain/intake.ts";
import { OsaConfig } from "../../domain/osa-config.ts";
import { FAKE_LIGHT_SPEC_REPLY, fakeModel, fakeSpecReply,researchFetch, samplePrd, tempGitRepo } from "../../osa/fixtures.test.ts";
import { processLevelPath } from "../../osa/process-level.ts";
import { MinIntervalLimiter } from "../../research/net/http.ts";
import { NoopTrimmer } from "../../trim/trimmer.ts";
import { osaRunStatus, planOsaRun, runningJobs, startOsaBuild, startOsaSpec, waitForJobs } from "./osa.ts";
import type { OsaToolDeps } from "./osa.ts";

const LIGHT: ProcessAssessment = { level: "light", smallSize: true, easyToReverse: true, riskyAreas: [], declaredPaths: ["src/word-count.ts"], reason: "one small file" };

function prdWith(over: Partial<BabyPrd> & { readonly assessment?: ProcessAssessment | null }): BabyPrd {
  const { assessment, ...rest } = over;
  const base = { ...samplePrd({ risky: false }), assumptions: [], ...rest };
  return (assessment === null || assessment === undefined ? base : { ...base, processAssessment: assessment }) as unknown as BabyPrd;
}

interface Seen {
  readonly phase: number;
  readonly process_level: string | undefined;
}

function depsFor(prd: BabyPrd, repoDir: string, seen: Seen[], spec?: string): OsaToolDeps {
  const runDispatchFn = (async (rc: { spec_path: string; phase: number; is_final_phase: boolean; process_level?: string }) => {
    seen.push({ phase: rc.phase, process_level: rc.process_level });
    const dir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
    await mkdir(`${repoDir}/${dir}`, { recursive: true });
    await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${dir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "x\n", "utf8");
    return { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };
  }) as never;
  return {
    pipeline: {
      config: OsaConfig.parse({}),
      textCall: fakeModel({ prd, ...(spec !== undefined ? { spec } : {}) }).call,
      research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
      trimmer: { trimmer: new NoopTrimmer("noop"), note: null },
      drive: { runDispatchFn },
    },
  };
}

async function awaitingGate(repoDir: string, runId: string): Promise<string> {
  for (let i = 0; i < 600; i++) {
    const st = await osaRunStatus({ repo_dir: repoDir, run_id: runId });
    if (!("refusal" in st) && st.state === "awaiting_confirmation" && st.stage === "spec") return st.spec_sha256 as string;
    if (!("refusal" in st) && (st.state === "stopped" || st.state === "finished")) throw new Error(`the run ended before the gate: ${st.message}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("the run never reached the post-spec gate");
}

async function waitingAtGate(repoDir: string, deps: OsaToolDeps): Promise<{ runId: string; sha: string }> {
  const plan = await planOsaRun({ repo_dir: repoDir, prompt: "make a word counter", files: [], answers: {} }, deps);
  await startOsaSpec({ repo_dir: repoDir, run_id: plan.run_id, plan_sha256: plan.plan_sha256, decision: "go" }, deps);
  return { runId: plan.run_id, sha: await awaitingGate(repoDir, plan.run_id) };
}

async function recordOf(repoDir: string, runId: string): Promise<{ level: string; classified: string; source: string; acknowledgement: { by: string; signals: string[] } | null }> {
  return JSON.parse(await readFile(processLevelPath(repoDir, runId), "utf8")) as never;
}

test("a light run switched to full at the gate: the record says full from the gate, keeps light as classified, and the phases carry no light level", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  const deps = depsFor(prdWith({ assessment: LIGHT }), repoDir, seen);
  const { runId, sha } = await waitingAtGate(repoDir, deps);
  assert.equal((await recordOf(repoDir, runId)).level, "light");

  const released = await startOsaBuild({ repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "lock", accept_risky_assumptions: false, level: "full" }, deps);
  assert.ok(!("refusal" in released) && released.status === "started", JSON.stringify(released));
  await waitForJobs();

  const record = await recordOf(repoDir, runId);
  assert.equal(record.level, "full");
  assert.equal(record.classified, "light", "the classification is not rewritten");
  assert.equal(record.source, "gate");
  assert.ok(seen.length > 0, "the build ran");
  assert.ok(seen.every((s) => s.process_level === undefined), "the phases are built with the full slot plan");
});

test("a full run switched to light at the gate, with no flagged work, gives every phase the light process level", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  const deps = depsFor(prdWith({ assessment: null }), repoDir, seen);
  const { runId, sha } = await waitingAtGate(repoDir, deps);
  assert.equal((await recordOf(repoDir, runId)).level, "full");

  const released = await startOsaBuild({ repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "lock", accept_risky_assumptions: false, level: "light" }, deps);
  assert.ok(!("refusal" in released) && released.status === "started", JSON.stringify(released));
  await waitForJobs();

  const record = await recordOf(repoDir, runId);
  assert.equal(record.level, "light");
  assert.equal(record.source, "gate");
  assert.ok(seen.length > 0 && seen.every((s) => s.process_level === "light"));
});

test("a switch to light over flagged work is refused without the acknowledgement; nothing is built and the run keeps waiting", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  const deps = depsFor(prdWith({ assumptions: [{ text: "Keeps a lock file", risk: "risky" }], assessment: null }), repoDir, seen);
  const { runId, sha } = await waitingAtGate(repoDir, deps);

  const refused = await startOsaBuild({ repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "lock", accept_risky_assumptions: true, level: "light" }, deps);
  assert.ok("refusal" in refused && /flagged as risky/.test(refused.refusal) && /Nothing was built/.test(refused.refusal), JSON.stringify(refused));
  assert.deepEqual(runningJobs(), [runId], "the run is still waiting at the gate");
  assert.equal((await recordOf(repoDir, runId)).level, "full", "the record is unchanged");
  assert.equal(seen.length, 0, "no phase was dispatched");

  const declined = await startOsaBuild({ repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "cancel", accept_risky_assumptions: false }, deps);
  assert.ok(!("refusal" in declined) && declined.status === "cancelled");
  await waitForJobs();
});

test("a gate switch to light uses the config's light limits, and the record written at the gate carries them", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  const shared = depsFor(prdWith({ assessment: null }), repoDir, seen);
  const deps: OsaToolDeps = { pipeline: { ...shared.pipeline, config: OsaConfig.parse({ process: { light: { maxPhases: 1 } } }) } };
  const { runId, sha } = await waitingAtGate(repoDir, deps);

  const released = await startOsaBuild({ repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "lock", accept_risky_assumptions: false, level: "light" }, deps);
  assert.ok(!("refusal" in released) && released.status === "started", JSON.stringify(released));
  await waitForJobs();

  const record = JSON.parse(await readFile(processLevelPath(repoDir, runId), "utf8")) as { level: string; limits: { maxPhases: number } | null };
  assert.equal(record.level, "light");
  assert.equal(record.limits?.maxPhases, 1);
});

test("a light run waits at the gate for the spec's own risky assumption too: no phase starts until it is accepted, and the build then runs light", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  // A light run has one builder turn, so its spec is one part (FAKE_LIGHT_SPEC_REPLY) with the risky assumption of its own.
  const deps = depsFor(prdWith({ assessment: LIGHT }), repoDir, seen, fakeSpecReply(["[risky] Uses a remote word list."], FAKE_LIGHT_SPEC_REPLY));
  const { runId, sha } = await waitingAtGate(repoDir, deps);
  assert.equal((await recordOf(repoDir, runId)).level, "light");
  const base = { repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "lock" as const };

  const refused = await startOsaBuild({ ...base, accept_risky_assumptions: false }, deps);
  assert.ok("refusal" in refused && /remain unaccepted/.test(refused.refusal) && /\(from the spec\) \[risky\] Uses a remote word list\./.test(refused.refusal), JSON.stringify(refused));
  assert.equal(seen.length, 0, "no phase was dispatched");

  const released = await startOsaBuild({ ...base, accept_risky_assumptions: true }, deps);
  assert.ok(!("refusal" in released) && released.status === "started", JSON.stringify(released));
  await waitForJobs();
  assert.ok(seen.length > 0 && seen.every((s) => s.process_level === "light"));
});

test("with the acknowledgement the same switch is recorded with who gave it, and the phases run light", async () => {
  const repoDir = await tempGitRepo();
  const seen: Seen[] = [];
  const deps = depsFor(prdWith({ assumptions: [{ text: "Keeps a lock file", risk: "risky" }], assessment: null }), repoDir, seen);
  const { runId, sha } = await waitingAtGate(repoDir, deps);

  const released = await startOsaBuild({ repo_dir: repoDir, run_id: runId, spec_sha256: sha, decision: "lock", accept_risky_assumptions: true, level: "light", accept_light_risk: true }, deps);
  assert.ok(!("refusal" in released) && released.status === "started", JSON.stringify(released));
  await waitForJobs();

  const record = await recordOf(repoDir, runId);
  assert.equal(record.level, "light");
  assert.equal(record.classified, "full");
  assert.equal(record.source, "gate");
  assert.equal(record.acknowledgement?.by, "mcp");
  assert.ok(record.acknowledgement?.signals.includes("risky_assumption"));
  assert.ok(seen.length > 0 && seen.every((s) => s.process_level === "light"));
});
