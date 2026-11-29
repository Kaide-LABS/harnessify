// A turn that was cut off AFTER committing, resumed through runDispatch with a recording runProcess. The cut-off turn here edits a file the previous
// turn's record lists in artifacts_written, which used to make every resumed attempt fail continuity check C5. The turn is stopped for real (a hung
// fake provider and a short stall window), so the ledger is written by the code under test. Covered: the proven case works with no extra step and the
// record covers the whole turn; unproven cases (crash, HEAD moved after the stop, no ledger) are not counted unless a person accepted them; a retry
// after a continuity failure keeps the cut-off turn's commits and files and is reconciled from where the turn started; a second interruption; slot 0;
// and a cut-off turn that made no commits is unchanged.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import { ClaudeCodeAdapter } from "../adapters/claude-code.ts";
import { InternalError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import type { RepoTemplate } from "../util/repo-template.test.ts";
import { repoTemplate } from "../util/repo-template.test.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { initRepo, withoutProcessTreeProbe } from "./fake-provider-kit.test.ts";
import { planTurnSequence } from "./plan.ts";
import { runDispatch } from "./run-loop.ts";
import type { TurnLedgerEntry } from "./turn-ledger.ts";
import { readTurnLedger, upsertTurnLedgerEntry } from "./turn-ledger.ts";
import type { TurnResumeStart } from "./turn-resume.ts";
import { planTurnResumeFromLedger, planTurnResumeFromRecords } from "./turn-resume.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OSA_RUN_ID = "9b2f1c3e-0a4d-4f6e-8c11-5d7a2e9b3f40";
const ALL_PROVIDERS: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const MONITOR = { stallMs: 700, pollMs: 50, ceilingMs: 15_000 };
const HANG = ["-e", "setTimeout(() => undefined, 60000)"];

// The cut-off phases are prepared once (see `before` below), so a test only copies one. One that then runs a dispatch (or two) does about a hundred git
// calls, each a process start; the others plan and refuse, a dozen calls. Limits are four times what they take where a start takes twice as long as idle.
const DISPATCH_TEST_MS = 45_000;
const NO_DISPATCH_TEST_MS = 30_000;

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: ALL_PROVIDERS.map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

class RecordingAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  private readonly real: ProviderAdapter | null;
  private readonly log: TurnRequest[];
  constructor(id: ProviderId, real: ProviderAdapter | null, log: TurnRequest[]) {
    this.id = id;
    this.real = real;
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
    return this.real !== null ? this.real.buildInvocation(req) : { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed", {}) };
    return { ok: true, record: null, failure: null };
  }
}

async function git(dir: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 60_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout.trim();
}

async function commitFile(dir: string, rel: string, content: string, message: string): Promise<string> {
  await writeFile(join(dir, rel), content, "utf8");
  await git(dir, ["add", "--", rel]);
  await git(dir, ["commit", "--quiet", "-m", message]);
  return git(dir, ["rev-parse", "HEAD"]);
}

function config(repo: string): RunConfig {
  return {
    run_id: RUN_ID,
    repo_dir: repo,
    executor_providers: ["codex-cli", "claude-code"],
    reviewer_provider: null,
    turn_timeout_ms: 60_000,
    phase: 1,
    spec_path: "PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    is_final_phase: false,
    chat_log_gitignored: true,
    ledger_run_id: OSA_RUN_ID,
  };
}

function handoff(o: { turnIndex: number; role: "executor" | "reviewer"; provider: ProviderId; read: readonly FileRef[]; written: readonly FileRef[] }): HandoffRecord {
  return {
    schema_version: 1,
    run_id: RUN_ID,
    phase: 1,
    turn_index: o.turnIndex,
    role: o.role,
    provider: o.provider,
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...o.read],
    artifacts_written: [...o.written],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

const ref = async (repo: string, path: string): Promise<FileRef> => ({ path, sha256: await sha256File(join(repo, path)) });
const readRecord = async (repo: string, turnIndex: number, archetype: "executor" | "reviewer", provider: ProviderId): Promise<HandoffRecord> =>
  JSON.parse(await readFile(handoffPath(repo, RUN_ID, 1, turnIndex, archetype, provider), "utf8")) as HandoffRecord;

interface Call {
  readonly req: TurnRequest;
  readonly args: readonly string[];
}

/** What the next attempts of the claude-code slot do. */
type Attempt = "stall" | "stall-more" | "good" | "bad" | "stall-no-commit";

/**
 * One fake world: slot 0 (codex-cli) writes a.txt; slot 1 (claude-code) does what `script` says, attempt by attempt (the last one repeats); the
 * reviewer writes the next spec. With `stallSlot0` the first codex-cli executor attempt commits a.txt and a loose file and then hangs instead.
 */
class World {
  readonly log: TurnRequest[] = [];
  readonly calls: Call[] = [];
  readonly repo: string;
  private attempts: Attempt[] = ["good"];
  stallSlot0 = false;
  baseRefs: FileRef[] = [];
  aRef: FileRef | null = null;
  private slot1Calls = 0;

  /** What the claude-code slot does from now on, attempt by attempt (the last one repeats). */
  set script(attempts: Attempt[]) {
    this.attempts = attempts;
    this.slot1Calls = 0;
  }
  /** How many times slot 0 has been called (a copy of a finished phase carries on counting from the original's value). */
  slot0Calls = 0;

  constructor(repo: string) {
    this.repo = repo;
  }

  adapters() {
    return { "codex-cli": new RecordingAdapter("codex-cli", null, this.log), "claude-code": new RecordingAdapter("claude-code", new ClaudeCodeAdapter(), this.log) };
  }

  deps(turnResume?: TurnResumeStart) {
    return { adapters: this.adapters(), runProcessFn: this.process, preflightFn: healthyPreflight, monitorOverride: MONITOR, ...(turnResume !== undefined ? { turnResume } : {}) };
  }

  readonly process: typeof runProcess = async (o) => {
    const req = this.log.at(-1) as TurnRequest;
    this.calls.push({ req, args: [...o.args] });
    const ok: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
    const repo = this.repo;
    const hang = () => runProcess(withoutProcessTreeProbe({ ...o, command: process.execPath, args: HANG }));
    if (req.archetype === "reviewer") {
      await commitFile(repo, "PHASE_2_SPEC.md", "# phase 2\n", `turn ${String(req.turnIndex)}`);
      const next = await ref(repo, "PHASE_2_SPEC.md");
      await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "reviewer", req.provider), handoff({ turnIndex: req.turnIndex, role: "reviewer", provider: req.provider, read: [...this.baseRefs, await ref(repo, "b.txt")], written: [next] }));
      return ok;
    }
    if (req.provider === "codex-cli") {
      this.slot0Calls += 1;
      if (this.stallSlot0 && this.slot0Calls === 1) {
        await commitFile(repo, "a.txt", "a\n", "turn 0 part");
        await writeFile(join(repo, "loose0.txt"), "uncommitted work of turn 0\n", "utf8");
        return hang();
      }
      const head = await commitFile(repo, "a.txt", this.stallSlot0 ? "a, finished\n" : "a\n", `turn ${String(req.turnIndex)}`);
      void head;
      this.aRef = await ref(repo, "a.txt");
      await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "executor", req.provider), handoff({ turnIndex: req.turnIndex, role: "executor", provider: req.provider, read: this.baseRefs, written: [this.aRef] }));
      return ok;
    }
    const attempt = this.attempts[Math.min(this.slot1Calls, this.attempts.length - 1)] as Attempt;
    this.slot1Calls += 1;
    if (attempt === "stall" || attempt === "stall-more" || attempt === "stall-no-commit") {
      if (attempt === "stall") {
        await commitFile(repo, "a.txt", "a\nedited by the cut-off turn\n", "turn 1 edits a.txt");
        await commitFile(repo, "half.txt", "half of turn 1\n", "turn 1 part");
      }
      if (attempt === "stall-more") await commitFile(repo, "round2.txt", "committed by the resumed attempt before it was stopped\n", "turn 2 part");
      await writeFile(join(repo, "loose.txt"), "uncommitted work of turn 1\n", "utf8");
      return hang();
    }
    await commitFile(repo, "b.txt", `b ${String(this.slot1Calls)}\n`, `turn ${String(req.turnIndex)}`);
    const read = attempt === "good" ? [...this.baseRefs, this.aRef as FileRef] : [...this.baseRefs];
    await writeHandoffRecord(handoffPath(repo, RUN_ID, 1, req.turnIndex, "executor", req.provider), handoff({ turnIndex: req.turnIndex, role: "executor", provider: req.provider, read, written: [await ref(repo, "b.txt")] }));
    return ok;
  };
}

interface Cut {
  readonly world: World;
  readonly repo: string;
  /** HEAD before the phase started (the phase's first slot began here). */
  readonly base: string;
  /** Slot 0's head_after (the previous turn's head_after when slot 1 is the cut-off turn). */
  readonly slot0Head: string | null;
  /** HEAD when the cut-off turn was stopped. */
  readonly stoppedAt: string;
}

async function withRoot<T>(fn: (root: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "osa-cut-off-resume-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

interface CutOffOptions {
  readonly script?: Attempt[];
  readonly stallSlot0?: boolean;
}

type CutFacts = Omit<Cut, "world" | "repo"> & { readonly baseRefs: readonly FileRef[]; readonly aRef: FileRef | null; readonly slot0Calls: number };

/**
 * Each kind of cut-off phase is stopped for real (a hung fake provider and the stall watchdog) once per test process, in a template directory;
 * every test works on its own copy of the resulting repository, which is plain files, and on a fresh world that carries on from the same state.
 */
const cutOffTemplates = new Map<string, { readonly template: RepoTemplate; readonly facts: { value?: CutFacts } }>();

function cutOffTemplate(o: CutOffOptions): { readonly template: RepoTemplate; readonly facts: { value?: CutFacts } } {
  const key = JSON.stringify([o.script ?? ["stall"], o.stallSlot0 === true]);
  let prepared = cutOffTemplates.get(key);
  if (prepared === undefined) {
    const facts: { value?: CutFacts } = {};
    prepared = {
      facts,
      template: repoTemplate(async (dir) => {
        const built = await stopCutOffPhase(dir, o);
        facts.value = { base: built.cut.base, slot0Head: built.cut.slot0Head, stoppedAt: built.cut.stoppedAt, baseRefs: built.cut.world.baseRefs, aRef: built.cut.world.aRef, slot0Calls: built.cut.world.slot0Calls };
      }),
    };
    cutOffTemplates.set(key, prepared);
  }
  return prepared;
}

/** The three kinds of cut-off phase the tests start from. */
const KINDS: readonly CutOffOptions[] = [{}, { stallSlot0: true }, { script: ["stall-no-commit"] }];

// Stopping a hung process for real (the watchdog, then the process-tree kill) is the slow part of this file, so the three kinds are prepared here, under
// their own limit, and no test's limit has to cover it. A kind that could not be prepared here is tried again by the first test that needs it.
before(
  async () => {
    for (const kind of KINDS) await cutOffTemplate(kind).template.warm().catch(() => undefined);
  },
  { timeout: 180_000 },
);

/** The phase until the cut-off turn is stopped by the stall watchdog: slot 1 (default) or slot 0. A private copy for the caller. */
async function cutOffPhase(root: string, o: CutOffOptions = {}): Promise<Cut> {
  const prepared = cutOffTemplate(o);
  const repo = join(root, "repo");
  await mkdir(repo);
  await prepared.template.copyInto(repo);
  const { baseRefs, aRef, slot0Calls, ...cut } = prepared.facts.value as CutFacts;
  const world = new World(repo);
  world.baseRefs = [...baseRefs];
  world.aRef = aRef;
  world.slot0Calls = slot0Calls;
  world.script = o.script ?? ["stall"];
  world.stallSlot0 = o.stallSlot0 === true;
  return { ...cut, world, repo };
}

async function stopCutOffPhase(repo: string, o: CutOffOptions): Promise<{ readonly cut: Cut }> {
  await initRepo(repo);
  await writeFile(join(repo, ".gitignore"), ".osa/\n", "utf8");
  for (const f of ["PHASE_1_SPEC.md", "baby_prd.md", "context.md"]) await writeFile(join(repo, f), `${f}\n`, "utf8");
  await git(repo, ["add", "."]);
  await git(repo, ["commit", "-q", "-m", "add the loopr artifacts"]);
  const base = await git(repo, ["rev-parse", "HEAD"]);
  const world = new World(repo);
  for (const f of ["baby_prd.md", "context.md", "PHASE_1_SPEC.md"]) world.baseRefs.push(await ref(repo, f));
  world.script = o.script ?? ["stall"];
  world.stallSlot0 = o.stallSlot0 === true;
  const first = await runDispatch(config(repo), world.deps());
  assert.equal(first.ok, false, "the first run is stopped by the stall watchdog");
  const entries = (await readTurnLedger(repo, OSA_RUN_ID))?.entries ?? [];
  const stalled = entries.find((e) => e.state === "stopped");
  assert.equal(stalled?.failure_kind, "stalled");
  const slot0 = entries.find((e) => e.slot_index === 0 && e.state === "completed");
  return { cut: { world, repo, base, slot0Head: slot0?.head_after ?? null, stoppedAt: await git(repo, ["rev-parse", "HEAD"]) } };
}

async function plan(repo: string): Promise<TurnResumeStart> {
  const planned = await planTurnResumeFromLedger({ repoDir: repo, osaRunId: OSA_RUN_ID, phase: 1, plan: planTurnSequence(config(repo)) });
  assert.ok(planned !== null && !("refused" in planned), JSON.stringify(planned));
  return planned;
}

/** What a crash leaves in the ledger: the attempt's entry as it was written before the spawn, never closed. */
async function asIfCrashed(repo: string, state: "started" | "stopped" = "started"): Promise<void> {
  const ledger = await readTurnLedger(repo, OSA_RUN_ID);
  const entry = ledger?.entries.find((e) => e.state === "stopped") as TurnLedgerEntry;
  const { head_after: _gone, ...rest } = entry;
  await upsertTurnLedgerEntry(repo, OSA_RUN_ID, { ...rest, state, failure_kind: null, ended_at: null });
}

const revList = async (repo: string, from: string, to: string): Promise<string[]> => (await git(repo, ["rev-list", "--reverse", `${from}..${to}`])).split("\n").filter((l) => l !== "");

async function reflogCount(repo: string): Promise<number> {
  return (await git(repo, ["reflog", "--format=%H"])).split("\n").filter((l) => l !== "").length;
}

async function resetsSince(repo: string, count: number): Promise<string[]> {
  const all = (await git(repo, ["reflog", "--format=%gs"])).split("\n").filter((l) => l !== "");
  return all.slice(0, all.length - count).filter((m) => /^reset\b/.test(m));
}

async function repoState(repo: string): Promise<string> {
  return [await git(repo, ["rev-parse", "HEAD"]), await git(repo, ["rev-parse", "--all"]), await git(repo, ["status", "--porcelain", "--untracked-files=all"])].join("\n");
}

test("the ledger records HEAD when a stalled attempt stops", { timeout: NO_DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root);
    const entries = (await readTurnLedger(cut.repo, OSA_RUN_ID))?.entries ?? [];
    const stalled = entries.find((e) => e.state === "stopped");
    assert.equal(stalled?.head_after, cut.stoppedAt);
    assert.notEqual(stalled?.head_after, stalled?.head_before);
    assert.equal(entries.find((e) => e.slot_index === 0)?.head_after, cut.slot0Head, "a completed attempt records it too");
  });
});

test("C5: a cut-off turn that committed an edit to a file the previous turn wrote is resumed, and its record covers the whole turn", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root);
    const planned = await plan(cut.repo);
    assert.equal(planned.cutOff?.base, cut.slot0Head);
    assert.equal(planned.cutOff?.commits.length, 2);
    assert.deepStrictEqual(planned.cutOff?.unproven, [], "the ledger shows both commits are the turn's");
    cut.world.script = ["good"];
    cut.world.calls.length = 0;
    const result = await runDispatch(config(cut.repo), cut.world.deps(planned));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.continuityVerdict]), [[0, null], [2, "CONTINUED"], [3, "CONTINUED"]]);

    const record = await readRecord(cut.repo, 2, "executor", "claude-code");
    assert.equal(record.repo.head_before, cut.slot0Head, "reconciled from where the turn first started");
    assert.deepStrictEqual(record.repo.commits, await revList(cut.repo, cut.slot0Head as string, record.repo.head_after), "every commit since the turn started");
    assert.ok(record.repo.commits.length >= 3, "the two commits of the cut-off attempt and the resumed attempt's own");
    assert.ok(record.repo.commits.includes(cut.stoppedAt));
    assert.equal((cut.world.calls[0] as Call).req.reconcileFrom, cut.slot0Head);
    assert.equal(await readFile(join(cut.repo, "loose.txt"), "utf8"), "uncommitted work of turn 1\n");
    const entry = ((await readTurnLedger(cut.repo, OSA_RUN_ID))?.entries ?? []).find((e) => e.turn_index === 2);
    assert.equal(entry?.reconcile_from, cut.slot0Head);
    assert.match((cut.world.calls[1] as Call).req.prompt, /half\.txt/, "the reviewer's diff covers the cut-off turn's commits");
  });
});

test("a retry after a continuity failure of the resumed attempt keeps the cut-off turn's commits and files, and is reconciled from where the turn started", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root);
    const planned = await plan(cut.repo);
    cut.world.script = ["bad", "good"];
    cut.world.calls.length = 0;
    const reflogBefore = await reflogCount(cut.repo);
    const result = await runDispatch(config(cut.repo), cut.world.deps(planned));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.deepStrictEqual(result.turns.map((t) => [t.turnIndex, t.continuityVerdict, t.retried]), [[0, null, false], [2, "IGNORED", false], [3, "CONTINUED", true], [4, "CONTINUED", false]]);

    const resets = await resetsSince(cut.repo, reflogBefore);
    assert.equal(resets.length, 1, resets.join(" | "));
    assert.match(resets[0] as string, new RegExp(`moving to ${cut.stoppedAt}`), "the reset target is where the resume began, never the turn's base");
    await git(cut.repo, ["merge-base", "--is-ancestor", cut.stoppedAt, "HEAD"]);
    assert.equal((await readFile(join(cut.repo, "a.txt"), "utf8")).replace(/\r\n/g, "\n"), "a\nedited by the cut-off turn\n");
    assert.equal((await readFile(join(cut.repo, "loose.txt"), "utf8")).replace(/\r\n/g, "\n"), "uncommitted work of turn 1\n", "the snapshot put the loose file back");

    const retry = await readRecord(cut.repo, 3, "executor", "claude-code");
    assert.equal(retry.repo.head_before, cut.slot0Head, "the retry's record starts where the turn first started");
    assert.ok(retry.repo.commits.includes(cut.stoppedAt));
    assert.equal((cut.world.calls[1] as Call).req.reconcileFrom, cut.slot0Head);
    assert.match((cut.world.calls[1] as Call).req.prompt, /work from before the interruption is kept/);
  });
});

test("a second interruption followed by a second resume: both rounds of commits are the turn's, still reconciled from where it first started", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root);
    const planned = await plan(cut.repo);
    cut.world.script = ["stall-more"];
    const second = await runDispatch(config(cut.repo), cut.world.deps(planned));
    assert.equal(second.ok, false, "the resumed attempt is stopped as well");
    const resumedEntry = ((await readTurnLedger(cut.repo, OSA_RUN_ID))?.entries ?? []).find((e) => e.turn_index === 2) as TurnLedgerEntry;
    assert.equal(resumedEntry.state, "stopped");
    assert.equal(resumedEntry.head_after, await git(cut.repo, ["rev-parse", "HEAD"]));

    const again = await plan(cut.repo);
    assert.equal(again.cutOff?.base, cut.slot0Head);
    assert.deepStrictEqual(again.cutOff?.unproven, []);
    assert.ok((again.cutOff?.commits.length ?? 0) >= 3);
    cut.world.script = ["good"];
    const result = await runDispatch(config(cut.repo), cut.world.deps(again));
    assert.equal(result.ok, true, result.problems.join("; "));
    const record = await readRecord(cut.repo, 3, "executor", "claude-code");
    assert.equal(record.repo.head_before, cut.slot0Head);
    assert.deepStrictEqual(record.repo.commits, await revList(cut.repo, cut.slot0Head as string, record.repo.head_after));
    assert.ok(record.repo.commits.length >= 4, "both rounds of the cut-off turn and the last attempt's own");
  });
});

test("slot 0: a cut-off first turn that committed is resumed and its record starts where the phase's first turn started", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root, { stallSlot0: true });
    const planned = await plan(cut.repo);
    assert.equal(planned.unfinished?.slotIndex, 0);
    assert.equal(planned.cutOff?.base, cut.base);
    assert.deepStrictEqual(planned.cutOff?.unproven, []);
    cut.world.script = ["good"];
    const result = await runDispatch(config(cut.repo), cut.world.deps(planned));
    assert.equal(result.ok, true, result.problems.join("; "));
    const record = await readRecord(cut.repo, 1, "executor", "codex-cli");
    assert.equal(record.repo.head_before, cut.base);
    assert.deepStrictEqual(record.repo.commits, await revList(cut.repo, cut.base, record.repo.head_after));
    assert.ok(record.repo.commits.length >= 2, "the cut-off attempt's commit and the resumed attempt's own");
  });
});

test("a cut-off turn that made no commits is unchanged: no commits are counted, the record starts at HEAD when the resume began", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root, { script: ["stall-no-commit"] });
    const planned = await plan(cut.repo);
    assert.equal(planned.cutOff, undefined);
    cut.world.script = ["good"];
    cut.world.calls.length = 0;
    const result = await runDispatch(config(cut.repo), cut.world.deps(planned));
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal((cut.world.calls[0] as Call).req.reconcileFrom, undefined);
    const record = await readRecord(cut.repo, 2, "executor", "claude-code");
    assert.equal(record.repo.head_before, cut.slot0Head);
    assert.deepStrictEqual(record.repo.commits, await revList(cut.repo, cut.slot0Head as string, record.repo.head_after));
    assert.equal(((await readTurnLedger(cut.repo, OSA_RUN_ID))?.entries ?? []).find((e) => e.turn_index === 2)?.reconcile_from, undefined);
  });
});

test("an older ledger without head_after and with no commits since the turn started still resumes", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root, { script: ["stall-no-commit"] });
    await asIfCrashed(cut.repo, "stopped");
    const planned = await plan(cut.repo);
    assert.equal(planned.cutOff, undefined, "nothing to prove when HEAD is where the turn started");
    cut.world.script = ["good"];
    const result = await runDispatch(config(cut.repo), cut.world.deps(planned));
    assert.equal(result.ok, true, result.problems.join("; "));
  });
});

type Unprovable = "crash" | "moved" | "no ledger";
for (const kind of ["crash", "moved", "no ledger"] as const satisfies readonly Unprovable[]) {
  test(`${kind}: commits OSA cannot show are the turn's are listed and never counted; dispatch refuses before any provider and changes nothing`, { timeout: NO_DISPATCH_TEST_MS }, async () => {
    await withRoot(async (root) => {
      const cut = await cutOffPhase(root);
      let planned: TurnResumeStart;
      if (kind === "crash") {
        await asIfCrashed(cut.repo);
        planned = await plan(cut.repo);
      } else if (kind === "moved") {
        await commitFile(cut.repo, "by-hand.txt", "committed by a person after the stop\n", "by hand");
        planned = await plan(cut.repo);
      } else {
        await rm(`${cut.repo}/.osa/runs/${OSA_RUN_ID}/build-turns.json`);
        const records = await planTurnResumeFromRecords({ repoDir: cut.repo, phase: 1, specPath: "PHASE_1_SPEC.md", boundary: cut.base, plan: planTurnSequence(config(cut.repo)) });
        assert.ok(records !== null);
        planned = records;
      }
      const work = planned.cutOff;
      assert.ok(work !== undefined && work.unproven.length > 0, JSON.stringify(work));
      assert.equal(work.acceptedByPerson, false);
      assert.equal(work.base, cut.slot0Head);
      assert.equal(work.head, await git(cut.repo, ["rev-parse", "HEAD"]));
      assert.equal(work.unproven.length, kind === "moved" ? 1 : 2, kind === "moved" ? "only the commit after the recorded stop" : "everything since the turn started");
      assert.ok(work.why !== null && work.why.length > 0);

      cut.world.calls.length = 0;
      const before = await repoState(cut.repo);
      await assert.rejects(runDispatch(config(cut.repo), cut.world.deps(planned)), (err: unknown) => err instanceof InternalError && /cannot show belong to it/.test(err.message));
      assert.equal(cut.world.calls.length, 0, "no provider was called");
      assert.equal(await repoState(cut.repo), before, "nothing changed");
    });
  });
}

test("accepted commits are counted: the resumed record covers them, and the ledger entry records the base", { timeout: DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root);
    await asIfCrashed(cut.repo);
    const planned = await plan(cut.repo);
    const accepted: TurnResumeStart = { ...planned, cutOff: { ...(planned.cutOff as NonNullable<TurnResumeStart["cutOff"]>), acceptedByPerson: true } };
    cut.world.script = ["good"];
    const result = await runDispatch(config(cut.repo), cut.world.deps(accepted));
    assert.equal(result.ok, true, result.problems.join("; "));
    const record = await readRecord(cut.repo, 2, "executor", "claude-code");
    assert.equal(record.repo.head_before, cut.slot0Head);
    assert.ok(record.repo.commits.length >= 3);
    assert.equal(((await readTurnLedger(cut.repo, OSA_RUN_ID))?.entries ?? []).find((e) => e.turn_index === 2)?.reconcile_from, cut.slot0Head);
  });
});

test("a plan made at one HEAD is not run at another: nothing is run", { timeout: NO_DISPATCH_TEST_MS }, async () => {
  await withRoot(async (root) => {
    const cut = await cutOffPhase(root);
    const planned = await plan(cut.repo);
    await commitFile(cut.repo, "by-hand.txt", "committed after the plan\n", "by hand");
    cut.world.calls.length = 0;
    await assert.rejects(runDispatch(config(cut.repo), cut.world.deps(planned)), (err: unknown) => err instanceof InternalError && /resume was planned at/.test(err.message));
    assert.equal(cut.world.calls.length, 0);
  });
});
