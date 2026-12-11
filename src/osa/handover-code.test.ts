// `build.parallel.handover` (src/dispatch/handover.ts): the hand-over note of the turn after a deterministic seam check, written in code.
//
// Real git worktrees, a real combine, the real combined review and run loop, with fake provider adapters and a fake suite gate (as in
// tail-overlap-resume.test.ts). Nothing here calls a model or spends anything.
//
//  - "model" is today's behaviour: the prompt and the persisted record are compared with the text recorded from the code before this change
//    (handover-model.golden.json). Re-record ONLY on a commit where the sequential/narrowed turn is meant to change: OSA_RECORD_HANDOVER_GOLDEN=1.
//  - "code", last phase: no model turn; the artifact, the commit and the record are made by Harnessify.
//  - "code", other phases: a model turn that is told what is already written and asked for the next spec only; the record is made by Harnessify.
//  - Every check of a model-written record still applies to the code-written one.
//  - A kill and a resume around the step, a fact the code cannot establish (fall back to the model turn, with an event), hostile text.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
import { HandoffRecord, readHandoffRecord, writeHandoffRecord } from "../domain/relay.ts";
import { RunConfig, type ProviderId, type RawInvocationResult, type TurnOutcome, type TurnRequest } from "../domain/run.ts";
import { partName, type PartLetter } from "../dispatch/parts-index.ts";
import type { PartOutcome, PartsRunInput, PartsRunResult } from "../dispatch/parts-swarm.ts";
import type { PartReviewOutcome } from "../dispatch/part-reviewer.ts";
import type { TurnAttemptSummary } from "../dispatch/run-loop.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import type { PhaseSuiteGate } from "../dispatch/suite-gate-types.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { createPartWorktree } from "../verify/worktree.ts";
import { currentRunSignal, runProcess } from "../util/exec.ts";
import { sha256File, sha256String } from "../util/hash.ts";
import { combinePath, combineReviewPath, handoffPath, partCopyDir } from "../util/paths.ts";
import { MemoryEventSink } from "./events.ts";
import { runParallelPhase, type ParallelPhaseDeps, type ParallelPhaseInput } from "./parallel-phase.ts";

const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const REVIEW_RUN = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const SPEC = "runs/6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e/spec/PHASE_1_SPEC.md";
const NEXT_SPEC = "runs/6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e/spec/PHASE_2_SPEC.md";
const COMPLETE = "BUILD_COMPLETE.md";
const PRD = "runs/x/baby-prd.md";
const CONTEXT = "runs/x/spec/context.md";
const GIT_TIMEOUT = 120_000;
const GOLDEN = join(dirname(fileURLToPath(import.meta.url)), "handover-model.golden.json");
const RECORDING = process.env["OSA_RECORD_HANDOVER_GOLDEN"] === "1";

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" }, timeout: GIT_TIMEOUT }).trim();
}

const TEMPLATE = RunConfig.parse({
  run_id: REVIEW_RUN,
  repo_dir: "/template/unused",
  executor_providers: ["codex-cli", "claude-code"],
  turn_timeout_ms: 60_000,
  phase: 1,
  spec_path: SPEC,
  baby_prd_path: PRD,
  context_path: CONTEXT,
});

interface PartSpec {
  readonly note: string;
  readonly nextSteps: readonly string[];
  readonly openQuestions: readonly string[];
  readonly commitMessage: string;
}

const DEFAULT_PARTS: Record<PartLetter, PartSpec> = {
  A: { note: "built part A: parser and its tests; ran node --test src/a.test.ts, 4 passed", nextSteps: ["wire the parser into the CLI"], openQuestions: [], commitMessage: "feat: part A parser" },
  B: { note: "built part B: renderer and its tests; ran node --test src/b.test.ts, 3 passed", nextSteps: [], openQuestions: ["should the renderer escape angle brackets?"], commitMessage: "feat: part B renderer" },
  C: { note: "", nextSteps: [], openQuestions: [], commitMessage: "" },
  D: { note: "", nextSteps: [], openQuestions: [], commitMessage: "" },
  E: { note: "", nextSteps: [], openQuestions: [], commitMessage: "" },
};

interface Harness {
  readonly repo: string;
  readonly root: string;
  readonly base: string;
  readonly worktrees: Record<PartLetter, { readonly path: string; readonly branch: string }>;
  readonly parts: Record<PartLetter, PartSpec>;
}

async function harness(t: { after: (fn: () => Promise<void>) => void }, parts: Partial<Record<PartLetter, Partial<PartSpec>>> = {}): Promise<Harness> {
  const repo = await mkdtemp(join(tmpdir(), "osa-ho-repo-"));
  const root = await mkdtemp(join(tmpdir(), "osa-ho-root-"));
  t.after(async () => {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  git(repo, "init", "-q", "-b", "main");
  await mkdir(join(repo, "runs", "x", "spec"), { recursive: true });
  await mkdir(join(repo, "runs", OSA_RUN, "spec"), { recursive: true });
  await writeFile(join(repo, "README.md"), "# fixture\n", "utf8");
  await writeFile(join(repo, PRD), "baby prd\n", "utf8");
  await writeFile(join(repo, CONTEXT), "context\n", "utf8");
  await writeFile(join(repo, SPEC), "# Phase 1\n\n## Part A\nFiles: src/a.ts\n\n## Part B\nFiles: src/b.ts\n", "utf8");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "base");
  const base = git(repo, "rev-parse", "HEAD");
  const worktrees = {} as Record<PartLetter, { path: string; branch: string }>;
  for (const letter of ["A", "B"] as const) {
    const created = await createPartWorktree({ repoDir: repo, root: join(root, "wt"), runId: OSA_RUN, part: partName(1, letter).toLowerCase(), baseSha: base });
    if (!created.created) throw new Error(`the test worktree was not created: ${created.reason}`);
    worktrees[letter] = { path: created.path, branch: created.branch };
  }
  return { repo, root, base, worktrees, parts: { A: { ...DEFAULT_PARTS.A, ...parts.A }, B: { ...DEFAULT_PARTS.B, ...parts.B }, C: DEFAULT_PARTS.C, D: DEFAULT_PARTS.D, E: DEFAULT_PARTS.E } };
}

async function buildPart(h: Harness, letter: PartLetter, phaseRunId: string): Promise<void> {
  const wt = h.worktrees[letter].path;
  const spec = h.parts[letter];
  const file = letter === "A" ? "src/a.ts" : "src/b.ts";
  await mkdir(join(wt, "src"), { recursive: true });
  await writeFile(join(wt, file), `export const ${file.replace(/[^a-z]/g, "")} = 1;\n`, "utf8");
  git(wt, "add", "--", file);
  git(wt, "commit", "-q", "-m", spec.commitMessage);
  const tip = git(wt, "rev-parse", "HEAD");
  const record: HandoffRecord = {
    schema_version: 1,
    run_id: phaseRunId,
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "codex-cli",
    model_tier: "high-volume-low-effort",
    started_at: "2026-12-01T10:00:00Z",
    completed_at: "2026-12-01T10:05:00Z",
    repo: { branch: h.worktrees[letter].branch, head_before: h.base, head_after: tip, commits: [tip] },
    spec_ref: { path: SPEC, sha256: await sha256File(join(wt, SPEC)) },
    artifacts_read: [],
    artifacts_written: [{ path: file, sha256: sha256String(await readFile(join(wt, file), "utf8")) }],
    status: "completed",
    work_done: spec.note,
    next_steps: [...spec.nextSteps],
    open_questions: [...spec.openQuestions],
    halt: null,
  };
  await writeHandoffRecord(handoffPath(wt, phaseRunId, 1, 0, "executor", "codex-cli"), record);
}

function turn(archetype: "executor" | "reviewer", provider: "codex-cli" | "claude-code"): TurnAttemptSummary {
  return { turnIndex: 0, archetype, provider, status: "completed", continuityVerdict: null, retried: false };
}

const done = (letter: PartLetter, over: Partial<Extract<PartReviewOutcome, { kind: "done" }>> = {}): PartReviewOutcome => ({
  kind: "done",
  letter,
  part: partName(1, letter),
  complete: true,
  reason: null,
  reviewer: "claude-code",
  runId: "r",
  findings: [],
  fixed: [],
  startedAt: 0,
  endedAt: 1,
  ...over,
});

/** The parts runner of a phase: builds both parts for real, in their worktrees, where a real builder leaves its records. The combine copies them into `.osa/`. */
function fakeParts(h: Harness, reviews: readonly PartReviewOutcome[]): NonNullable<ParallelPhaseDeps["runPartsFn"]> {
  return async (partsInput: PartsRunInput): Promise<PartsRunResult> => {
    const outcomes: PartOutcome[] = [];
    for (const part of partsInput.parts) {
      const dir = h.worktrees[part.letter];
      await buildPart(h, part.letter, part.phaseRunId);
      outcomes.push({
        letter: part.letter,
        name: partName(1, part.letter),
        state: "built",
        worktreePath: dir.path,
        branch: dir.branch,
        runResult: { ok: true, exitCode: ExitCode.OK, turns: [turn("executor", "codex-cli")], halt: null, problems: [], warnings: [] },
        reason: null,
      });
    }
    return { parts: outcomes, halted: false, resumable: false, reason: null, tokens: { cap: null, used: 0, capReached: false, overshootTurns: 0, overshootTokens: 0, startedAfterCap: 0 }, partReviews: reviews };
  };
}

function alreadyBuilt(h: Harness, reviews: readonly PartReviewOutcome[] = [done("A"), done("B")]): NonNullable<ParallelPhaseDeps["runPartsFn"]> {
  return async (partsInput) => {
    const outcomes: PartOutcome[] = partsInput.parts.map((p) => ({
      letter: p.letter,
      name: partName(1, p.letter),
      state: "built",
      worktreePath: h.worktrees[p.letter].path,
      branch: h.worktrees[p.letter].branch,
      runResult: { ok: true, exitCode: ExitCode.OK, turns: [turn("executor", "codex-cli")], halt: null, problems: [], warnings: [] },
      reason: null,
    }));
    return { parts: outcomes, halted: false, resumable: false, reason: null, tokens: { cap: null, used: 0, capReached: false, overshootTurns: 0, overshootTokens: 0, startedAfterCap: 0 }, partReviews: reviews };
  };
}

// ---- the real combined review and run loop, with fake provider adapters ----

class SharedAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  readonly log: TurnRequest[];
  constructor(id: ProviderId, log: TurnRequest[]) {
    this.id = id;
    this.log = log;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.log.push(req);
    return { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("fake-cli timed out") };
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

function healthy(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: [
      { provider: "claude-code", cliFound: true, version: "2.1.211", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] },
      { provider: "codex-cli", cliFound: true, version: "0.128.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] },
    ],
    ok: true,
    problems: [],
  });
}

/** What the fake provider does in its turn. "record": writes the artifact only (the code writes the record). "model": writes the artifact and the record. */
type Behaviour = "model" | "artifact-only" | "artifact-only-uncommitted" | "kill";

interface Kit {
  readonly requests: TurnRequest[];
  readonly suiteRuns: string[];
  readonly gate: PhaseSuiteGate;
  readonly suiteStarted: Promise<void>;
  readonly suiteStopped: () => boolean;
  readonly runner: typeof runProcess;
  readonly adapters: Partial<AdapterRegistry>;
  readonly artifact: string;
}

function kit(h: Harness, behaviour: Behaviour, opts: { readonly final?: boolean; readonly suiteHangs?: boolean } = {}): Kit {
  const artifact = opts.final === true ? COMPLETE : NEXT_SPEC;
  const requests: TurnRequest[] = [];
  const suiteRuns: string[] = [];
  let startedResolve!: () => void;
  const suiteStarted = new Promise<void>((r) => {
    startedResolve = r;
  });
  let stopped = false;
  const gate: PhaseSuiteGate = {
    willRun: () => true,
    sameCodeState: async (a, b) => a === b || git(h.repo, "diff", "--name-only", `${a}..${b}`) === artifact,
    verify: async () => {
      const head = git(h.repo, "rev-parse", "HEAD");
      startedResolve();
      if (opts.suiteHangs === true) {
        const signal = currentRunSignal();
        await new Promise<void>((resolve) => {
          if (signal?.aborted === true) resolve();
          signal?.addEventListener("abort", () => resolve(), { once: true });
        });
        stopped = true;
        return { kind: "not_passed", testedCommit: head, result: "cancelled", entryId: "cancelled", logPath: null, baseline: "new" };
      }
      suiteRuns.push(head);
      return { kind: "passed", testedCommit: head, reused: false, entryId: "pass", durationMs: 1 };
    },
  };
  const runner: typeof runProcess = async () => {
    const req = requests.at(-1) as TurnRequest;
    if (behaviour === "kill") throw new Error("the process was killed during the tail");
    git(h.repo, "checkout", "-q", "--", ".");
    await writeFile(join(h.repo, artifact), `# ${artifact} written by the fake provider for turn ${String(req.turnIndex)}\n`, "utf8");
    if (behaviour !== "artifact-only-uncommitted") {
      git(h.repo, "add", artifact);
      git(h.repo, "commit", "-q", "-m", "next spec");
    }
    if (behaviour === "model") {
      const combine = await readHandoffRecord(combinePath(h.repo, OSA_RUN, 1));
      const reads = [PRD, CONTEXT, SPEC].map(async (path) => ({ path, sha256: await sha256File(join(h.repo, path)) }));
      const record: HandoffRecord = {
        schema_version: 1,
        run_id: req.runId,
        phase: 1,
        turn_index: req.turnIndex,
        role: "reviewer",
        provider: req.provider,
        model_tier: "high-volume-low-effort",
        started_at: "2026-12-01T10:00:00Z",
        completed_at: "2026-12-01T10:05:00Z",
        repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
        spec_ref: combine.spec_ref,
        artifacts_read: [...(await Promise.all(reads)), ...combine.artifacts_written],
        artifacts_written: [{ path: artifact, sha256: await sha256File(join(h.repo, artifact)) }],
        status: "completed",
        work_done: "the seam check was done by Harnessify; wrote the artifact; changed no code",
        next_steps: [],
        open_questions: [],
        halt: null,
      };
      await writeHandoffRecord(handoffPath(h.repo, req.runId, 1, req.turnIndex, "reviewer", req.provider), record);
    }
    return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
  };
  return {
    requests,
    suiteRuns,
    gate,
    suiteStarted,
    suiteStopped: () => stopped,
    runner,
    adapters: { "claude-code": new SharedAdapter("claude-code", requests), "codex-cli": new SharedAdapter("codex-cli", requests) },
    artifact,
  };
}

interface Tail {
  readonly result: Awaited<ReturnType<typeof runParallelPhase>>;
  readonly sink: MemoryEventSink;
  readonly loopEvents: [string, Readonly<Record<string, unknown>>][];
}

async function runTail(h: Harness, k: Kit, parts: NonNullable<ParallelPhaseDeps["runPartsFn"]>, opts: { readonly handover?: "code" | "model"; readonly final?: boolean; readonly deps?: ParallelPhaseDeps; readonly dispatchDeps?: Partial<ParallelPhaseInput["review"]["dispatchDeps"]>; readonly sink?: MemoryEventSink } = {}): Promise<Tail> {
  const sink = opts.sink ?? new MemoryEventSink(OSA_RUN);
  const loopEvents: [string, Readonly<Record<string, unknown>>][] = [];
  const input: ParallelPhaseInput = {
    repoDir: h.repo,
    osaRunId: OSA_RUN,
    runConfig: RunConfig.parse({ ...TEMPLATE, repo_dir: h.repo, ...(opts.final === true ? { is_final_phase: true } : {}) }),
    parts: [
      { letter: "A", files: ["src/a.ts"] },
      { letter: "B", files: ["src/b.ts"] },
    ],
    worktreeRoot: join(h.root, "wt"),
    limits: { "codex-cli": 2, "claude-code": 2 },
    partDeps: {},
    review: {
      suiteGate: k.gate,
      dispatchDeps: {
        adapters: k.adapters,
        runProcessFn: k.runner,
        preflightFn: healthy,
        onReviewDuringSuite: (event, data) => {
          loopEvents.push([event, data]);
          return Promise.resolve();
        },
        ...opts.dispatchDeps,
      },
    },
    events: sink,
    partReviewers: true,
    ...(opts.handover !== undefined ? { handover: opts.handover } : {}),
  };
  const result = await runParallelPhase(input, { runPartsFn: parts, ...opts.deps });
  return { result, sink, loopEvents };
}

function eventsNamed(sink: MemoryEventSink, name: string): Record<string, unknown>[] {
  return sink.events.filter((e) => e.event === name).map((e) => e.data as Record<string, unknown>);
}

function only(sink: MemoryEventSink, name: string): Record<string, unknown> {
  const found = eventsNamed(sink, name);
  assert.equal(found.length, 1, `exactly one ${name} event (saw ${found.length}; events: ${sink.names().join(", ")})`);
  return found[0] as Record<string, unknown>;
}

async function attemptStates(h: Harness): Promise<string[]> {
  const file = JSON.parse(await readFile(combineReviewPath(h.repo, OSA_RUN, 1), "utf8")) as { attempts: { state: string }[] };
  return file.attempts.map((a) => a.state);
}

/** The reviewer record the review attempt persisted (the last file under the phase's handoff folder of a reviewer turn). */
async function reviewerRecords(h: Harness, k: Kit): Promise<HandoffRecord[]> {
  const out: HandoffRecord[] = [];
  const runIds = (JSON.parse(await readFile(combineReviewPath(h.repo, OSA_RUN, 1), "utf8")) as { attempts: { run_id: string }[] }).attempts.map((a) => a.run_id);
  for (const runId of runIds) {
    const dir = dirname(handoffPath(h.repo, runId, 1, 0, "reviewer", "claude-code"));
    const names = existsSync(dir) ? (await readdir(dir)).filter((n) => n.includes("reviewer")).sort() : [];
    for (const name of names) out.push(await readHandoffRecord(join(dir, name)));
  }
  void k;
  return out;
}

// ---- normalising, for the golden ----

function normalise(text: string, h: Harness): string {
  return text
    .split(h.repo).join("<repo>")
    .split(h.root).join("<root>")
    .replace(/\b[0-9a-f]{64}\b/g, "<hash>")
    .replace(/\b[0-9a-f]{40}\b/g, "<sha>")
    .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g, "<time>");
}

interface Golden {
  readonly prompt: string;
  readonly record: unknown;
  readonly turns: unknown;
  readonly artifact: string;
}

async function goldenOf(h: Harness, k: Kit, tail: Tail): Promise<Golden> {
  const records = await reviewerRecords(h, k);
  const last = records.at(-1);
  assert.ok(last !== undefined, "a reviewer record was persisted");
  return {
    prompt: normalise(k.requests[0]?.prompt ?? "", h),
    record: JSON.parse(normalise(JSON.stringify(last), h)),
    turns: (tail.result.turns ?? []).map((t) => `${t.archetype}/${t.provider}/${t.status}/${String(t.continuityVerdict)}`),
    artifact: git(h.repo, "log", "-1", "--format=%s", "--", k.artifact).length > 0 ? "committed" : "not committed",
  };
}

const RECORDED: Record<string, Golden> = existsSync(GOLDEN) ? (JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, Golden>) : {};
const recordedNow: Record<string, Golden> = {};

test.after(async () => {
  if (RECORDING) await writeFile(GOLDEN, `${JSON.stringify(recordedNow, null, 2)}\n`, "utf8");
});

for (const final of [false, true]) {
  test(`handover "model" is today's turn: the ${final ? "last" : "other"} phase's prompt, record and turns equal the ones recorded before this change`, async (t) => {
    const h = await harness(t);
    const k = kit(h, "model", { final });
    const tail = await runTail(h, k, fakeParts(h, [done("A"), done("B")]), { handover: "model", final });
    assert.equal(tail.result.ok, true, tail.result.problems.join("; "));
    assert.equal(k.requests.length, 1, "one model turn, as before");
    const got = await goldenOf(h, k, tail);
    const key = final ? "model_last_phase" : "model_other_phase";
    if (RECORDING) {
      recordedNow[key] = got;
      return;
    }
    const want = RECORDED[key];
    assert.ok(want !== undefined, `${key} is recorded in handover-model.golden.json`);
    assert.equal(got.prompt, want.prompt);
    assert.deepEqual(got.record, want.record);
    assert.deepEqual(got.turns, want.turns);
    assert.equal(got.artifact, want.artifact);
    // The new events are the only addition, and "model" adds no step: no code-made facts and no fallback.
    assert.deepEqual(eventsNamed(tail.sink, "handover_fallback"), []);
    assert.deepEqual(eventsNamed(tail.sink, "handover_facts"), []);
  });
}
