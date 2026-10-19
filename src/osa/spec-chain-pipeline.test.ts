// WS9 inside the whole pipeline: the chain replaces the single spec author and the single lateral-architecture agent, the implication agent runs after
// Step 7 against the Ultimate PRD, a halting verdict is a modelled stop (exit 23, no build), and the locked PRD never changes.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { ExitCode } from "../domain/errors.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import type { RunConfig } from "../domain/run.ts";
import type { RunResult } from "../dispatch/run-loop.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import type { ChainFakeOptions } from "../spec-chain/fixtures.test.ts";
import { MemoryEventSink } from "./events.ts";
import { fakeModel, researchFetch, tempGitRepo } from "./fixtures.test.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaDeps } from "./pipeline.ts";
import type { LockIO } from "./lock.ts";

const RUN_ID = "dededede-dede-4ede-8ede-dededededede";
const io: LockIO = { show: () => undefined, choose: () => Promise.resolve("lock"), edit: () => Promise.resolve() };
const ok: RunResult = { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };
const git = (cwd: string, ...a: string[]): string => execFileSync("git", a, { cwd }).toString().trim();

function dispatcher(repoDir: string, dispatched: string[]) {
  return async (rc: RunConfig): Promise<RunResult> => {
    dispatched.push(rc.spec_path);
    const specDir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
    await mkdir(`${repoDir}/${specDir}`, { recursive: true });
    await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${specDir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "next\n", "utf8");
    return ok;
  };
}

function deps(repoDir: string, dispatched: string[], over: Partial<OsaDeps> = {}): OsaDeps {
  return {
    events: new MemoryEventSink(RUN_ID),
    io,
    interactive: true,
    runId: RUN_ID,
    config: OsaConfig.parse({}), // the defaults: specChain.depth "full"
    textCall: fakeModel().call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive: { runDispatchFn: dispatcher(repoDir, dispatched) as never },
    ...over,
  };
}
const opts = (repoDir: string, build = true) => ({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build });
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");

async function run(chain: ChainFakeOptions | undefined, config: OsaConfig = OsaConfig.parse({}), build = true) {
  const repoDir = await tempGitRepo();
  const model = fakeModel(chain === undefined ? {} : { chain });
  const events = new MemoryEventSink(RUN_ID);
  const dispatched: string[] = [];
  const report = await runOsaCommand(opts(repoDir, build), deps(repoDir, dispatched, { textCall: model.call, events, config }));
  return { repoDir, model, events, dispatched, report };
}

test("DEFAULT (specChain.depth full): the chain replaces the single spec author and the lateral-architecture agent; the implication agent runs AFTER Step 7 against the Ultimate PRD; the build reads the Ultimate PRD as its spec", async () => {
  const { repoDir, model, events, dispatched, report } = await run(undefined);
  assert.equal(report.ok, true, report.problems.join("; "));
  const purposes = model.log.map((l) => l.purpose);
  for (const gone of ["spec", "lateral-architecture", "architecture-decision"]) assert.ok(!purposes.includes(gone), `${gone} no longer runs`);
  const order = purposes.filter((p) => ["intake", "spec-chain:step6", "spec-chain:step7", "spec-chain:step8", "implication", "application"].includes(p));
  assert.deepEqual(order, ["intake", "spec-chain:step6", "spec-chain:step7", "spec-chain:step8", "implication", "application"]);
  const implication = model.log.find((l) => l.purpose === "implication");
  assert.match(implication?.req.prompt ?? "", /Ultimate PRD \(FIRST-PASS\)[\s\S]*Execution Spec|## Thesis[\s\S]*FIRST-PASS/, "the implication review reads the Ultimate PRD's context and spec");
  const spec = await readFile(`${repoDir}/runs/${RUN_ID}/spec/PHASE_1_SPEC.md`, "utf8");
  assert.match(spec, /^# Phase 1 spec \(from the Ultimate PRD\)[\s\S]*## Part A \(first agent\)[\s\S]*## Part B \(second agent\)/);
  assert.match(spec, /## Implications/, "the implication agent extended the spec after Step 7");
  assert.equal(dispatched[0], `runs/${RUN_ID}/spec/PHASE_1_SPEC.md`, "the build was dispatched from the Ultimate PRD's spec");
  assert.deepEqual(report.agents?.architecture, { chosen: "ultimate-prd", why: "The plan rests on documented behaviour, so it can be built as written.", provider: "antigravity-cli" });
  assert.equal(report.spec?.total_phases, 2);
  const names: string[] = events.events.map((e) => e.event);
  for (const n of ["spec_chain_step", "lateral_prd_written", "ultimate_prd_written", "validation_verdict", "spec_written"]) assert.ok(names.includes(n), n);
  assert.ok(!names.includes("spec_chain_halt"));
  assert.ok(git(repoDir, "log", "--format=%s").includes(`spec for OSA run ${RUN_ID}`), "the spec directory (incl. ULTIMATE_PRD.md and validation_gate.md) is committed before the build");
  assert.ok(git(repoDir, "ls-files", "runs").split("\n").some((f) => f.endsWith("spec/ULTIMATE_PRD.md")) && git(repoDir, "ls-files", "runs").split("\n").some((f) => f.endsWith("spec/validation_gate.md")));
});

test("the LOCKED PRD HASH is the same before the chain, after it, and at the end of the run", async () => {
  const { repoDir, events, report } = await run({ verdicts: ["REPOSITION-REQUIRED", "CLEAR-TO-SHIP"] });
  assert.equal(report.ok, true, report.problems.join("; "));
  const prd = await readFile(`${repoDir}/${report.prd_path as string}`, "utf8");
  assert.equal(sha(prd), report.prd_sha256);
  const verified = events.events.filter((e) => e.event === "prd_integrity_verified");
  assert.ok(verified.some((e) => e.data["where"] === "after the spec chain"), "the PRD was re-verified right after the chain");
  assert.ok(verified.length >= 3 && verified.every((e) => e.data["sha256"] === report.prd_sha256), "every integrity check saw the locked hash");
  assert.match(report.warnings.join(" "), /rewritten once with the audit's feedback and then passed/);
  assert.equal((await readdir(`${repoDir}/runs/${RUN_ID}/spec`)).includes("ULTIMATE_PRD.pass1.md"), true);
});

test("KILL-AND-RESTART is a modelled stop: exit 23 at stage 'spec', validation_gate.md is the explanation, nothing is built, the artifacts are committed, memory records the stop, and nobody is asked anything", async () => {
  const { repoDir, model, events, dispatched, report } = await run({ verdicts: ["KILL-AND-RESTART"] });
  assert.equal(report.ok, false);
  assert.equal(report.exit_code, ExitCode.STAGE_FAILED);
  assert.equal(report.stage, "spec");
  assert.equal(report.lock, "locked");
  assert.equal(report.spec, null);
  assert.deepEqual(dispatched, [], "the build never started");
  assert.equal(report.summary_path, `runs/${RUN_ID}/spec/validation_gate.md`);
  assert.match(report.problems[0] ?? "", /cannot be built as it stands and should be started again[\s\S]*validation_gate\.md/);
  assert.match(await readFile(`${repoDir}/${report.summary_path}`, "utf8"), /KILL-AND-RESTART/);
  assert.ok(git(repoDir, "log", "--format=%s").includes(`spec-chain artifacts for OSA run ${RUN_ID}`));
  assert.ok(events.events.some((e) => e.event === "spec_chain_halt"));
  assert.ok(!model.log.some((l) => l.purpose === "implication" || l.purpose === "application"), "no later agent ran");
  const memory = await readFile(`${repoDir}/.osa/memory/failures.md`, "utf8").catch(() => "");
  const all = (await readdir(`${repoDir}/.osa/memory`).catch(() => [] as string[])).length;
  assert.ok(all > 0 || memory !== "", "project memory was written for the stopped run");
  assert.ok(model.log.every((l) => /Nobody is available to answer questions/.test(l.req.prompt) || l.purpose.startsWith("research:") || l.purpose === "intake" || l.purpose === "github-lookup-summary" || l.purpose === "research-crosscheck"), "every chain prompt tells the model nobody can answer");
});

test("a second failed audit halts the same way (exit 23), after exactly one reposition", async () => {
  const { model, dispatched, report } = await run({ verdicts: ["REPOSITION-REQUIRED", "REPOSITION-REQUIRED"] });
  assert.equal(report.exit_code, ExitCode.STAGE_FAILED);
  assert.deepEqual(dispatched, []);
  assert.equal(model.log.filter((l) => l.purpose === "spec-chain:step7").length, 2);
  assert.match(report.problems[0] ?? "", /repaired once/);
});

test("DEPTH light: one lateral PRD and no simulation; DEPTH off: the pre-chain flow (spec author + lateral architecture agent + decision) and no chain call at all", async () => {
  const light = await run(undefined, OsaConfig.parse({ specChain: { depth: "light" } }));
  assert.equal(light.report.ok, true, light.report.problems.join("; "));
  assert.equal(light.events.events.filter((e) => e.event === "lateral_prd_written").length, 1);
  assert.ok(!/FIVE-MINUTE/.test(light.model.log.find((l) => l.purpose === "spec-chain:step8")?.req.prompt ?? ""));

  const off = await run(undefined, OsaConfig.parse({ specChain: { depth: "off" } }));
  assert.equal(off.report.ok, true, off.report.problems.join("; "));
  const purposes = off.model.log.map((l) => l.purpose);
  assert.ok(purposes.includes("spec") && purposes.includes("lateral-architecture") && purposes.includes("architecture-decision"));
  assert.ok(!purposes.some((p) => p.startsWith("spec-chain:")));
  assert.ok(!off.events.events.some((e) => ["spec_chain_step", "lateral_prd_written", "ultimate_prd_written", "validation_verdict"].includes(e.event)));
});

test("the chain works with trim ON and with trim OFF (lateral PRDs go through the ContextTrimmer; trim-1 is never required)", async () => {
  const repoDir = await tempGitRepo();
  const model = fakeModel({});
  const events = new MemoryEventSink(RUN_ID);
  const spawned: string[] = [];
  const config = OsaConfig.parse({ trim: { enabled: true, binaryPath: "C:/x/trim.exe" } });
  const withoutTrimmer = deps(repoDir, [], { textCall: model.call, events, config, trimSpawn: ((o: { command: string }) => (spawned.push(o.command), Promise.resolve({ exitCode: null, signal: null, stdout: "", stderr: "spawn ENOENT", durationMs: 1, timedOut: false }))) as never });
  delete (withoutTrimmer as { trimmer?: unknown }).trimmer;
  const report = await runOsaCommand(opts(repoDir), withoutTrimmer);
  assert.equal(report.ok, true, report.problems.join("; "));
  assert.ok(spawned.length >= 1, "trim-1 was probed (trim is on)");
  assert.ok(events.events.some((e) => e.event === "trim_skipped" && e.data["label"] === "lateral-prds"), "binary absent: the lateral PRDs passed through the no-op trimmer and the chain went on");
});
