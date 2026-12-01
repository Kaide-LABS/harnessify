import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { ExitCode, StageError } from "../domain/errors.ts";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import type { OsaConfig } from "../domain/osa-config.ts";
import { createScheduler } from "../dispatch/scheduler.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { MemoryEventSink } from "./events.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaDeps } from "./pipeline.ts";
import type { LockChoice, LockIO } from "./lock.ts";
import { FAKE_SPEC_REPLY, fakeModel, researchFetch, tempGitRepo } from "./fixtures.test.ts";
import type { Recorded } from "./fixtures.test.ts";

const RUN_ID = "11111111-1111-4111-8111-111111111111";
const GOLDEN_SPEC_GATE_SHA = "9383f51b8f846e06ecc92f7efc7a450ff5c963239b1849f363daae9368867c60";
const GOLDEN_PURPOSES = [
  "intake",
  "github-lookup-summary",
  "research:node-cli-conventions",
  "research:docs-node-js",
  "research:tokenization-prior-art",
  "research-crosscheck",
  "spec",
  "lateral-architecture",
  "architecture-decision",
  "implication",
];
const CRITIC_PURPOSES = ["lateral-architecture", "implication", "fidelity"];
const NO_POOL_EVENTS: string[] = [
  "academic_query", "assumptions_generated", "config_loaded", "feature_state", "feature_state", "feature_state", "github_lookup", "global_memory_failed",
  "implication_done", "lateral_arch_done", "memory_written", "prd_integrity_verified", "prd_integrity_verified", "prd_integrity_verified", "prd_locked",
  "process_level_decided", "progress_marked", "progress_marked", "progress_marked", "research_crosscheck", "research_docs_checked", "research_item_done",
  "research_item_done", "research_item_done", "research_reuse_failed", "research_reuse_failed", "research_validated", "review_independence", "review_independence",
  "run_started", "seats_resolved", "spec_assumption", "spec_assumption", "spec_assumption", "spec_written", "test_command_pinned", "trim_skipped",
];

const FIDELITY_FINDING = JSON.stringify({ findings: [{ kind: "missing", requirement: "Count words", detail: "The spec does not say how the total is printed." }] });
const MERGED = ["=== ARCHITECTURE_DECISION ===", "Chosen: planned", "Why: The planned architecture is simpler and meets every criterion.", "=== FIDELITY_DISPOSITIONS ===", "F1: addressed: Behaviour section, the total is printed on its own line.", FAKE_SPEC_REPLY].join("\n");
const RISKY_ADDED = "[risky] Writes the count to a file next to the input.";
const MERGED_RISKY = MERGED.replace("- Nothing from the unconfirmed claims was relied on.", `- Nothing from the unconfirmed claims was relied on.\n- ${RISKY_ADDED}`);

function io(choices: LockChoice[]): LockIO {
  const q = [...choices];
  return { show: () => undefined, choose: () => Promise.resolve(q.shift() ?? "cancel"), edit: () => Promise.resolve() };
}

function deps(over: Partial<OsaDeps> = {}): OsaDeps {
  return {
    events: new MemoryEventSink(RUN_ID),
    io: io([]),
    interactive: false,
    runId: RUN_ID,
    config: defaultOsaConfig(),
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive: { runDispatchFn: () => Promise.reject(new Error("this test must not reach the build stage")) },
    ...over,
  };
}

/** The default config with a provider pool: Claude Code (the planner) and Codex CLI. */
function poolConfig(): OsaConfig {
  const base = defaultOsaConfig();
  return { ...base, providers: { ...base.providers, pool: [{ provider: "claude-code", maxConcurrent: 1 }, { provider: "codex-cli", maxConcurrent: 1 }] } };
}

/** The fake model, with the two spec-swarm calls answered: the fidelity critic and the final writer. Records every call it sees. */
function swarmModel(replies: { fidelity?: string; merge?: readonly string[] } = {}): { call: TextCall; log: Recorded[] } {
  const base = fakeModel();
  const merges = [...(replies.merge ?? [MERGED])];
  const log: Recorded[] = [];
  const call: TextCall = (provider, req, purpose) => {
    log.push({ provider, purpose, req });
    if (purpose === "fidelity") return Promise.resolve({ provider, outcome: { ok: true, text: replies.fidelity ?? FIDELITY_FINDING, failure: null }, durationMs: 1 });
    if (purpose === "spec-merge") {
      const text = merges.length > 1 ? (merges.shift() as string) : (merges[0] ?? MERGED);
      return Promise.resolve({ provider, outcome: { ok: true, text, failure: null }, durationMs: 1 });
    }
    return base.call(provider, req, purpose);
  };
  return { call, log };
}

const git = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd }).toString().trim();
const PROMPT = "make me a word counter";

test("without a pool: the calls, the spec hash and the events are exactly today's (no swarm events, no fidelity, no merge)", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel();
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ textCall: model.call, events }));
  assert.equal(report.ok, true);
  const purposes = model.log.map((l) => l.purpose);
  const notResearch = (list: readonly string[]) => list.filter((p) => !p.startsWith("research:"));
  assert.deepEqual(notResearch(purposes), notResearch(GOLDEN_PURPOSES), "the same calls, in the same order");
  assert.deepEqual(purposes.filter((p) => p.startsWith("research:")).sort(), GOLDEN_PURPOSES.filter((p) => p.startsWith("research:")).sort(), "the same research calls (their order is concurrent)");
  assert.equal(report.spec_gate?.spec_gate_sha256, GOLDEN_SPEC_GATE_SHA, "the spec hash is unchanged");
  assert.deepEqual([...events.names()].sort(), [...NO_POOL_EVENTS].sort(), "the full event list is exactly today's (sorted: research items finish concurrently)");
  await assert.rejects(stat(`${repoDir}/runs/${RUN_ID}/spec-swarm`), "no swarm notes are written");
});

test("with a pool: the critics run on the other provider, the single final writer merges them, and the merged spec carries the code-added findings", async () => {
  const repoDir = await tempGitRepo();
  const model = swarmModel();
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: model.call, events }));
  assert.equal(report.ok, true, report.problems.join(" | "));

  const purposes = model.log.map((l) => l.purpose);
  const specAt = purposes.indexOf("spec");
  const mergeAt = purposes.indexOf("spec-merge");
  assert.ok(specAt >= 0 && mergeAt > specAt, "the merge comes after the draft");
  for (const p of CRITIC_PURPOSES) assert.ok(purposes.indexOf(p) > specAt && purposes.indexOf(p) < mergeAt, `${p} runs after the draft and before the merge`);
  assert.ok(!purposes.includes("architecture-decision"), "the merge replaces the separate decision call");
  for (const l of model.log.filter((x) => CRITIC_PURPOSES.includes(x.purpose))) assert.equal(l.provider, "codex-cli", "critics never run on the planner's provider");
  assert.equal(model.log.find((x) => x.purpose === "spec-merge")?.provider, "claude-code", "the final writer is the planner");

  const names = events.names();
  assert.ok(names.includes("spec_swarm_started"));
  assert.equal(names.filter((n) => n === "spec_critic_done").length, 3);
  assert.ok(names.includes("spec_swarm_merged"));

  const spec = await readFile(`${repoDir}/runs/${RUN_ID}/spec/PHASE_1_SPEC.md`, "utf8");
  assert.match(spec, /^## Implications$/m, "the implication findings are added by code");
  assert.match(spec, /^S1\. /m);
  assert.match(spec, /^## Part A \(first agent\)$/m);
  assert.match(spec, /^## Spec assumptions$/m);
  assert.ok(spec.indexOf("## Implications") < spec.indexOf("## Spec assumptions"), "code findings before the spec assumptions");

  for (const f of ["fidelity.json", "architecture.json", "implication.json", "merge.json", "fidelity-dispositions.json"]) {
    assert.equal(git(repoDir, "ls-files", `runs/${RUN_ID}/spec-swarm/${f}`), `runs/${RUN_ID}/spec-swarm/${f}`, `${f} is committed outside the spec folder`);
  }
});

test("with a pool, a critic that fails does not stop the run: it is reported, the merge still runs, and the run goes on", async () => {
  const repoDir = await tempGitRepo();
  const model = swarmModel({ fidelity: "{}" });
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: model.call, events }));
  assert.equal(report.ok, true, report.problems.join(" | "));
  assert.equal(model.log.filter((l) => l.purpose === "fidelity").length, 2, "the critic's own one retry, no more");
  assert.equal(model.log.filter((l) => l.purpose === "spec-merge").length, 1, "the merge still ran");
  assert.match(report.warnings.join(" "), /request-fidelity review .* could not be completed/);
  assert.ok(events.names().includes("spec_critic_done"));
});

test("with a pool, a merge that fails twice stops the run and nothing is built", async () => {
  const repoDir = await tempGitRepo();
  const model = swarmModel({ merge: ["nonsense", "still nonsense"] });
  const events = new MemoryEventSink(RUN_ID);
  await assert.rejects(
    runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: model.call, events })),
    (e: unknown) => e instanceof StageError && e.exitCode === ExitCode.STAGE_FAILED && /spec merge could not be completed/.test(e.message),
  );
  assert.equal(model.log.filter((l) => l.purpose === "spec-merge").length, 2, "one retry, then stop");
  assert.ok(!events.names().includes("build_started"), "no build was started");
  assert.ok(events.names().includes("spec_swarm_merged"), "the failed merge is logged");
});

test("with a pool, a light run never swarms: the separate decision call runs as it does without a pool", async () => {
  const repoDir = await tempGitRepo();
  const model = swarmModel();
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false, level: "light" }, deps({ config: poolConfig(), textCall: model.call, events }));
  assert.equal(report.ok, true, report.problems.join(" | "));
  const purposes = model.log.map((l) => l.purpose);
  assert.ok(!purposes.includes("fidelity"));
  assert.ok(!purposes.includes("spec-merge"));
  assert.ok(purposes.includes("architecture-decision"));
  assert.ok(!events.names().some((n) => n.startsWith("spec_swarm")));
});

test("with a pool, a spec that is reused takes no swarm: the second run calls no critic and no merge", async () => {
  const repoDir = await tempGitRepo();
  const first = swarmModel();
  await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: first.call }));
  assert.ok(first.log.some((l) => l.purpose === "spec-merge"), "the first run swarmed");

  const second = swarmModel();
  const events = new MemoryEventSink(RUN_ID);
  const r2 = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: second.call, events }));
  assert.equal(r2.stage, "spec");
  assert.ok(events.names().includes("spec_reused"), "the reuse branch was taken");
  assert.deepEqual(second.log.filter((l) => ["fidelity", "spec-merge", "spec", ...CRITIC_PURPOSES].includes(l.purpose)), []);
});

test("with a pool, a run carried on from its saved spec (fromSpec) takes no swarm and no spec call", async () => {
  const repoDir = await tempGitRepo();
  const first = swarmModel();
  await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: first.call }));
  assert.ok(first.log.some((l) => l.purpose === "spec-merge"), "the first run swarmed");

  const carried = swarmModel();
  const events = new MemoryEventSink(RUN_ID);
  const r2 = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false, fromSpec: true }, deps({ config: poolConfig(), textCall: carried.call, events }));
  assert.equal(r2.stage, "spec");
  assert.ok(events.names().includes("run_resumed"), "the run took the carried-state path");
  assert.ok(!events.names().includes("spec_written"), "the spec was not written again");
  assert.deepEqual(carried.log.filter((l) => ["fidelity", "spec-merge", "spec", ...CRITIC_PURPOSES].includes(l.purpose)), []);
});

test("with a pool, a run whose token cap is already reached skips the swarm: the reviews run one at a time as without a pool, and the skip is warned", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel();
  const events = new MemoryEventSink(RUN_ID);
  const capped = { ...createScheduler({ limits: {} }), capReached: () => true };
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: model.call, events, scheduler: capped }));
  assert.equal(report.ok, true, report.problems.join(" | "));
  assert.ok(events.names().includes("spec_swarm_skipped"));
  assert.ok(!events.names().includes("spec_swarm_started"), "no critic was started");
  assert.ok(events.names().includes("spec_written"));
  const purposes = model.log.map((l) => l.purpose).filter((p) => !p.startsWith("research:"));
  assert.deepEqual(purposes, GOLDEN_PURPOSES.filter((p) => !p.startsWith("research:")), "the same calls, in the same order, as without a pool");
  assert.ok(report.warnings.some((w) => /spec swarm was skipped/.test(w) && /token cap/.test(w)), "the skip is warned, not silent");
});

test("with a pool, when no critic produces any output the draft stands, the merge is not called, and the spec is said not to be reviewed", async () => {
  const repoDir = await tempGitRepo();
  const base = fakeModel();
  const log: Recorded[] = [];
  const call: TextCall = (provider, req, purpose) => {
    log.push({ provider, purpose, req });
    if (["lateral-architecture", "implication", "red-team", "fidelity"].includes(purpose)) {
      return Promise.resolve({ provider, outcome: { ok: false, text: null, failure: new StageError("provider down", { failureKind: "timeout" }) }, durationMs: 1 });
    }
    return base.call(provider, req, purpose);
  };
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: call, events }));
  assert.equal(report.ok, true, report.problems.join(" | "));
  assert.equal(log.filter((l) => l.purpose === "spec-merge").length, 0, "no merge was called");
  assert.ok(report.warnings.some((w) => /spec was not reviewed/.test(w)), "the run says plainly that the spec was not reviewed");
  assert.ok(events.names().includes("spec_swarm_skipped"));
  const spec = await readFile(`${repoDir}/runs/${RUN_ID}/spec/PHASE_1_SPEC.md`, "utf8");
  assert.doesNotMatch(spec, /^## Implications$/m, "the draft stands, with no code findings added");
});

test("with a pool, the fidelity dispositions are saved in the spec-swarm folder, and a rejected finding is shown as a warning", async () => {
  const repoDir = await tempGitRepo();
  const rejected = MERGED.replace("F1: addressed: Behaviour section, the total is printed on its own line.", "F1: rejected: the request does not ask for a printed total.");
  const model = swarmModel({ merge: [rejected] });
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: model.call, events }));
  assert.equal(report.ok, true, report.problems.join(" | "));
  assert.ok(report.warnings.some((w) => /request-fidelity finding "Count words" was rejected/.test(w) && /does not ask for a printed total/.test(w)), "the rejected finding is a warning");
  const saved = JSON.parse(await readFile(`${repoDir}/runs/${RUN_ID}/spec-swarm/fidelity-dispositions.json`, "utf8")) as { disposition: string; requirement: string }[];
  assert.deepEqual(saved.map((d) => [d.requirement, d.disposition]), [["Count words", "rejected"]]);
});

test("with a pool, the approval summary, the saved run state, the report and memory all use the merged assumptions, and a risky one the merge added is shown", async () => {
  const repoDir = await tempGitRepo();
  const model = swarmModel({ merge: [MERGED_RISKY] });
  const report = await runOsaCommand({ prompt: PROMPT, files: [], repoDir, yes: true, json: false, build: false }, deps({ config: poolConfig(), textCall: model.call }));
  assert.equal(report.ok, true, report.problems.join(" | "));
  assert.equal(report.spec?.assumptions, 3, "the report counts the draft's two and the merged one");
  const tldr = (report.tldr ?? []).join("\n");
  assert.match(tldr, /3 decision\(s\) logged/, "the approval summary counts the final assumptions");
  assert.match(tldr, /\[risky\] Writes the count to a file next to the input\./, "the risky one the merge added is shown in the approval summary");
  const state = JSON.parse(await readFile(`${repoDir}/.osa/runs/${RUN_ID}/resume-state.json`, "utf8")) as { spec: { specAssumptions: string[] } };
  assert.deepEqual(state.spec.specAssumptions, ["Output uses plain text.", "Nothing from the unconfirmed claims was relied on.", RISKY_ADDED]);
  const spec = await readFile(`${repoDir}/runs/${RUN_ID}/spec/PHASE_1_SPEC.md`, "utf8");
  assert.match(spec, /^## Spec assumptions$[\s\S]*\[risky\] Writes the count to a file next to the input\./m);
  const memory = await readFile(`${repoDir}/.osa/memory/decisions.md`, "utf8");
  assert.match(memory, /Spec decision: \[risky\] Writes the count to a file next to the input\./);
});
