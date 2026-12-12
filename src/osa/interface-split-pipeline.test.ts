// `build.parallel.interfaceSplit` through the real pipeline, with a fake provider: the setting reaches the planner's shape, the decision, the builders' prompts and the
// check after the combine. A spec whose parts depend on each other and write the interface down is built in parts and the interface is checked; a vague one is
// built one part at a time with the reason; the setting false builds the same spec as it always did, with no interface event. The gate record is a temporary one set
// through OSA_PARALLEL_GATE, as in parallel-pipeline.test.ts. Each fake builder writes its own text (the part's name is in every file).

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClaudeCodeAdapter } from "../adapters/claude-code.ts";
import { runDispatch } from "../dispatch/run-loop.ts";
import type { RunDispatchDeps } from "../dispatch/run-loop.ts";
import { partsIndexPath, worktreeRegistryPath, combinePath, handoffPath } from "../util/paths.ts";
import { InternalError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import type { BabyPrd } from "../domain/intake.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import type { BuildStamp } from "../verify/build-stamp.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File, sha256String } from "../util/hash.ts";
import { blobContentAt } from "../verify/git.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { FAKE_LIGHT_SPEC_REPLY, FAKE_SPEC_REPLY, fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { MemoryEventSink } from "./events.ts";
import type { GateIO } from "./lock.ts";
import { writeParallelGate } from "./parallel-gate.ts";
import type { ParallelGate } from "./parallel-gate.ts";
import { phaseStartedSequentially, runOsaCommand } from "./pipeline.ts";
import type { OsaCommandOptions, OsaDeps, OsaRunReport } from "./pipeline.ts";
import { TurnLedgerEntry, upsertTurnLedgerEntry, writeDurably } from "../dispatch/turn-ledger.ts";
import type { TurnResumeStart } from "../dispatch/turn-resume.ts";
import { buildTurnsPath, combineReviewPath } from "../util/paths.ts";

const RUN_ID = "efefefef-efef-4fef-8fef-efefefefefef";
const ALL_PROVIDERS: readonly ProviderId[] = ["claude-code", "codex-cli", "antigravity-cli", "opencode-cli", "copilot-cli"];
const GIT_ENV = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" };
const E2E_TEST_MS = 360_000;
/** The build this test process pretends to be: its stamp's hash is what a passed gate must carry. */
const GATE_HASH = "e".repeat(64);
const STAMP: BuildStamp = { schema_version: 1, source_hash: GATE_HASH, built_at: "2026-12-01T09:00:00.000Z", file_count: 200 };
/**
 * Every warning that talks about parallel parts or sequential building, whatever its words (the tests count all of them, not one prefix). The
 * path-length notice on a long worktree root names the build.parallel setting but is not about parallel building; it appears on CI, where
 * temporary folders are long.
 */
const PARALLEL_LINE = /^(?!The worktree root is )(?=[\s\S]*(?:parallel|sequential|one part at a time))/i;

let gateHome = "";
let savedGateEnv: string | undefined;

before(async () => {
  gateHome = await mkdtemp(join(tmpdir(), "osa-pp-gate-"));
  savedGateEnv = process.env["OSA_PARALLEL_GATE"];
  process.env["OSA_PARALLEL_GATE"] = join(gateHome, "parallel-gate.json");
});

after(async () => {
  if (savedGateEnv === undefined) delete process.env["OSA_PARALLEL_GATE"];
  else process.env["OSA_PARALLEL_GATE"] = savedGateEnv;
  await rm(gateHome, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function gatePath(): string {
  return join(gateHome, "parallel-gate.json");
}

/** Sets the gate record of this test: a record, a text as found on disk, or nothing (the record is removed). */
async function setGate(record: ParallelGate | null, text: string | null = null): Promise<void> {
  await rm(gatePath(), { force: true });
  if (text !== null) await writeFile(gatePath(), text, "utf8");
  else if (record !== null) await writeParallelGate(gatePath(), record);
}
const BLOCK = (decl: string): string =>
  [
    "## Contract between parts",
    "### Interface: Part A provides to Part B",
    "Provider: Part A",
    "Consumer: Part B",
    "File: src/store.js",
    "Relies on: signature only",
    "Exports:",
    decl,
    "- `export async function save(filePath: string, data: string[]): Promise<void>` throws: rejects with the file system error when the write fails",
    "",
    "",
  ].join("\n");
const specWith = (decl: string): string =>
  FAKE_SPEC_REPLY.replace("=== TOTAL_PHASES ===\n2\n", "=== TOTAL_PHASES ===\n1\n")
    .replace("## Part A (first agent)\n", `${BLOCK(decl)}## Part A (first agent)\nFiles: src/store.js\n`)
    .replace("## Part B (second agent)\n", "## Part B (second agent)\nFiles: src/cli.js\n");
/** Part B imports what Part A provides, so the parts are not independent; the interface is written down completely. */
const INTERFACE_SPEC = specWith("- `export async function load(filePath: string): Promise<string[]>` throws: rejects with the file system error when the file cannot be read");
const VAGUE_SPEC = specWith("- `export async function load(filePath)` throws: see Part A");

function git(repo: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, ...GIT_ENV } }).trim();
}

function configWith(enabled: boolean, tests: Record<string, unknown>, worktreeRoot?: string, secondPass?: string, premortem: Record<string, unknown> = { mode: "off" }, interfaceSplit?: boolean): OsaConfig {
  return OsaConfig.parse({
    providers: { pair: ["codex-cli", "claude-code"] },
    agents: { application: false },
    memory: { global: { capture: false, reuse: { enabled: false } } },
    build: { parallel: { enabled, ...(worktreeRoot !== undefined ? { worktreeRoot } : {}), ...(secondPass !== undefined ? { secondPass } : {}), ...(interfaceSplit !== undefined ? { interfaceSplit } : {}) } },
    // These tests were written before the pre-mortem existed and count warnings and turns; the pre-mortem's own cases are asked for with `options.premortem`.
    premortem,
    tests,
  });
}

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: ALL_PROVIDERS.map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

/** An adapter whose turns are recorded by their prompt, so concurrent turns (the parts) each find their own request. */
class RecordingAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  private readonly real: ProviderAdapter | null;
  private readonly world: FakeBuild;
  constructor(id: ProviderId, real: ProviderAdapter | null, world: FakeBuild) {
    this.id = id;
    this.real = real;
    this.world = world;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.world.remember(req);
    return this.real !== null ? this.real.buildInvocation(req) : { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

/**
 * The fake builder and reviewer. An executor turn in a part's worktree commits that part's declared file (`a-p1.txt` for Part A, `b-p1.txt` for
 * Part B). In the main repository an executor writes the same two files (codex: a, claude: b), so a sequential build ends with the same files. The
 * reviewer commits BUILD_COMPLETE.md and reads what the phase wrote: the combine record's files, or the two files of a sequential build.
 */
class FakeBuild {
  repo = "";
  readonly calls: TurnRequest[] = [];
  /** When each turn started and ended, in the order it happened: `start <part or main> <role>` / `end ...`. */
  readonly order: string[] = [];
  private readonly byPrompt = new Map<string, TurnRequest>();
  private ids = 0;
  /** Stops of a build, all off by default: the reviewer's provider call fails; a builder in this part's worktree halts; a builder also dirties the main folder. */
  failReviewer = false;
  /** Part A's builder exports `loadAll` instead of the `load` the spec promises. */
  renameLoad = false;
  haltPart: "a" | "b" | null = null;
  strayFile: string | null = null;
  /** The first builder turn in this part's worktree ends "blocked", with nothing committed. */
  blockPart: "a" | "b" | null = null;
  /** When set, each part's first turn waits until both have started; the times they started are kept. */
  barrier = false;
  readonly partStarts = new Map<string, number>();
  private bothStarted: () => void = () => undefined;
  private readonly started = new Promise<void>((resolve) => {
    this.bothStarted = resolve;
  });

  remember(req: TurnRequest): void {
    this.calls.push(req);
    this.byPrompt.set(req.prompt, req);
  }

  readonly sessionIdFn = (format: "uuid" | "opencode"): string => {
    this.ids += 1;
    const d = String(this.ids).padStart(2, "0");
    return format === "uuid" ? `00000000-0000-4000-8000-0000000000${d}` : `ses_${"a".repeat(24)}${d}`;
  };

  readonly runProcessFn = async (opts: Parameters<typeof runProcess>[0]): Promise<RawInvocationResult> => {
    const req = this.byPrompt.get(String(opts.stdin ?? ""));
    if (req === undefined) throw new Error("the fake provider got a turn it did not recognise");
    const who = `${req.repoDir === this.repo ? "main" : req.repoDir.slice(-4)} ${req.archetype}`;
    this.order.push(`start ${who}`);
    const result = await this.turn(req);
    this.order.push(`end ${who}`);
    return result;
  };

  private async turn(req: TurnRequest): Promise<RawInvocationResult> {
    const dir = req.repoDir;
    const head = git(dir, "rev-parse", "HEAD");
    const base: FileRef[] = [];
    for (const path of [req.babyPrdPath, req.contextPath, req.specRef.path]) base.push({ path, sha256: sha256String((await blobContentAt(dir, head, path)) ?? "") });
    if (req.archetype === "reviewer" && this.failReviewer) return { exitCode: 1, signal: null, stdout: "", stderr: "the fake reviewer failed", durationMs: 1, timedOut: false };
    if (req.archetype === "reviewer") {
      const expected = req.expectedArtifactPath as string;
      await this.commit(dir, expected, `done ${String(req.phase)} turn ${String(req.turnIndex)}\n`, `review turn ${String(req.turnIndex)}`);
      const next = { path: expected, sha256: await sha256File(join(dir, expected)) };
      await this.record(req, [...base, ...(await this.phaseWrites())], [next], head);
      return ok();
    }
    const inWorktree = dir !== this.repo;
    const letter = inWorktree ? (dir.endsWith("p1-b") ? "b" : "a") : req.provider === "codex-cli" ? "a" : "b";
    const file = letter === "a" ? "src/store.js" : "src/cli.js";
    const content =
      letter === "a"
        ? `// part a, ${req.provider}\nexport async function ${this.renameLoad ? "loadAll" : "load"}(filePath) { return [filePath]; }\nexport async function save(filePath, data) {}\n`
        : `// part b, ${req.provider}\nimport { load, save } from "./store.js";\nexport const main = () => [load, save];\n`;
    if (inWorktree && this.haltPart === letter) {
      await this.halted(req, head, base);
      return ok();
    }
    if (inWorktree && this.strayFile !== null) await writeFile(join(this.repo, this.strayFile), "stray\n", "utf8");
    if (inWorktree && this.barrier && !this.partStarts.has(letter)) {
      this.partStarts.set(letter, Date.now());
      if (this.partStarts.size === 2) this.bothStarted();
      let timer: NodeJS.Timeout | undefined;
      const timedOut = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("the other part's turn never started")), 10_000);
      });
      await Promise.race([this.started, timedOut]).finally(() => clearTimeout(timer));
    }
    if (inWorktree && this.blockPart === letter) {
      this.blockPart = null;
      await this.halted(req, head, base, "blocked");
      return ok();
    }
    const read: FileRef[] = [];
    for (const rel of ["src/store.js", "src/cli.js"]) {
      if (existsSync(join(dir, rel))) read.push({ path: rel, sha256: await sha256File(join(dir, rel)) });
    }
    const written = await this.commit(dir, file, content, `turn ${String(req.turnIndex)}`);
    await this.record(req, [...base, ...read], [written], head);
    return ok();
  }

  /** The hand-over record of a builder that stops by itself: halted, with nothing committed. */
  private async halted(req: TurnRequest, head: string, read: readonly FileRef[], status: "halted" | "blocked" = "halted"): Promise<void> {
    const rec: HandoffRecord = {
      schema_version: 1,
      run_id: req.runId,
      phase: req.phase,
      turn_index: req.turnIndex,
      role: "executor",
      provider: req.provider,
      model_tier: "high-volume-low-effort",
      started_at: "2026-12-01T10:00:00Z",
      completed_at: "2026-12-01T10:05:00Z",
      repo: { branch: git(req.repoDir, "rev-parse", "--abbrev-ref", "HEAD"), head_before: head, head_after: head, commits: [] },
      spec_ref: { path: req.specRef.path, sha256: req.specRef.sha256 },
      artifacts_read: [...read],
      artifacts_written: [],
      status,
      work_done: "the fake builder stopped for the test",
      next_steps: [],
      open_questions: [],
      halt: status === "halted" ? { code: "TEST_HALT", message: "the fake builder halted for the test" } : null,
    };
    await writeHandoffRecord(handoffPath(req.repoDir, req.runId, req.phase, req.turnIndex, req.archetype, req.provider), rec);
  }

  private async commit(dir: string, rel: string, content: string, message: string): Promise<FileRef> {
    await mkdir(join(dir, rel, ".."), { recursive: true });
    await writeFile(join(dir, rel), content, "utf8");
    git(dir, "add", "--", rel);
    git(dir, "commit", "-q", "-m", message);
    return { path: rel, sha256: await sha256File(join(dir, rel)) };
  }

  /** What the phase wrote: the combine record's files when the phase was built in parts, else the two files of a sequential build. */
  private async phaseWrites(): Promise<FileRef[]> {
    try {
      const combine = JSON.parse(await readFile(combinePath(this.repo, RUN_ID, 1), "utf8")) as HandoffRecord;
      return [...combine.artifacts_written];
    } catch {
      const out: FileRef[] = [];
      // A phase with one builder turn writes one of the two files only.
      for (const rel of ["src/store.js", "src/cli.js"]) if (existsSync(join(this.repo, rel))) out.push({ path: rel, sha256: await sha256File(join(this.repo, rel)) });
      return out;
    }
  }

  private async record(req: TurnRequest, read: readonly FileRef[], written: readonly FileRef[], headBefore: string): Promise<void> {
    const after = git(req.repoDir, "rev-parse", "HEAD");
    const rec: HandoffRecord = {
      schema_version: 1,
      run_id: req.runId,
      phase: req.phase,
      turn_index: req.turnIndex,
      role: req.archetype as "executor" | "reviewer",
      provider: req.provider,
      model_tier: "high-volume-low-effort",
      started_at: "2026-12-01T10:00:00Z",
      completed_at: "2026-12-01T10:05:00Z",
      repo: { branch: git(req.repoDir, "rev-parse", "--abbrev-ref", "HEAD"), head_before: headBefore, head_after: after, commits: after === headBefore ? [] : [after] },
      spec_ref: { path: req.specRef.path, sha256: req.specRef.sha256 },
      artifacts_read: [...read],
      artifacts_written: [...written],
      status: "completed",
      work_done: "did work",
      next_steps: [],
      open_questions: [],
      halt: null,
    };
    await writeHandoffRecord(handoffPath(req.repoDir, req.runId, req.phase, req.turnIndex, req.archetype, req.provider), rec);
  }

  readonly dispatchFn = (rc: RunConfig, d?: RunDispatchDeps) =>
    runDispatch(rc, {
      ...(d ?? {}),
      adapters: { "codex-cli": new RecordingAdapter("codex-cli", null, this), "claude-code": new RecordingAdapter("claude-code", new ClaudeCodeAdapter(), this) },
      preflightFn: healthyPreflight,
      sessionIdFn: this.sessionIdFn,
      monitorOverride: { stallMs: 1_500, pollMs: 100, ceilingMs: 20_000 },
    });
}

function ok(): RawInvocationResult {
  return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
}

async function fakeSuite(): Promise<string[]> {
  const dir = await mkdtemp(join(tmpdir(), "osa-pp-suite-"));
  const script = join(dir, "suite.cjs");
  await writeFile(script, 'process.exit(0);\n', "utf8");
  return [process.execPath, script];
}

function gate(): GateIO {
  return { show: () => undefined, confirm: () => Promise.resolve(true) };
}

function passedGate(over: Partial<ParallelGate> = {}): ParallelGate {
  return { schema_version: 1, passed_at: "2026-12-01T10:00:00.000Z", osa_build_hash: GATE_HASH, runs_passed: 3, runs_total: 3, resume_checked: true, ...over };
}

interface Built {
  readonly repo: string;
  readonly report: OsaRunReport;
  readonly events: MemoryEventSink;
  readonly world: FakeBuild;
  /** The text calls (intake, research, spec and so on) the run made. */
  readonly model: ReturnType<typeof fakeModel>;
  /** The pre-mortem agent's calls (provider and prompt), when `options.premortem` was given. */
  readonly premortemCalls: { readonly provider: string; readonly prompt: string }[];
}

interface BuildOptions {
  readonly level?: "light";
  /** A gate record written into the project's own `.osa/` folder, as an agent could write it: it must have no effect. */
  readonly projectGateText?: string;
  readonly secondPass?: "never" | "when-blocked" | "always";
  readonly setup?: (world: FakeBuild) => void;
  /** `build.parallel.interfaceSplit`: absent = the key is not in the config. */
  readonly interfaceSplit?: boolean;
  /** Switches the pre-mortem on with this config and a scripted agent that always sends `reply`. */
  readonly premortem?: { readonly config: Record<string, unknown>; readonly reply: string };
}

async function buildWith(spec: string, enabled: boolean, gateRecord: ParallelGate | null, gateText: string | null = null, options: BuildOptions = {}): Promise<Built> {
  const repo = await tempGitRepo();
  const suite = await fakeSuite();
  const world = new FakeBuild();
  world.repo = repo;
  options.setup?.(world);
  await setGate(gateRecord, gateText);
  if (options.projectGateText !== undefined) {
    await mkdir(join(repo, ".osa"), { recursive: true });
    await writeFile(join(repo, ".osa", "parallel-gate.json"), options.projectGateText, "utf8");
  }
  const events = new MemoryEventSink(RUN_ID);
  const prd = samplePrd({ risky: false });
  // A light run is accepted only for paths its intake declared.
  const light = { level: "light", smallSize: true, easyToReverse: true, riskyAreas: [], declaredPaths: ["**/*.txt", "**/*.md"], reason: "small text change" };
  const model = fakeModel({ prd: options.level === "light" ? ({ ...prd, assumptions: [], processAssessment: light } as unknown as BabyPrd) : prd, spec });
  const worktreeRoot = join(await mkdtemp(join(tmpdir(), "osa-pp-wt-")), "parts");
  const premortemCalls: { provider: string; prompt: string }[] = [];
  const premortemCall: TextCall = (provider, req, purpose) => {
    if (purpose !== "premortem") return model.call(provider, req, purpose);
    premortemCalls.push({ provider, prompt: req.prompt });
    return Promise.resolve({ provider, outcome: { ok: true, text: options.premortem?.reply ?? "{}", failure: null }, durationMs: 1 });
  };
  const deps: OsaDeps = {
    events,
    interactive: true,
    runId: RUN_ID,
    buildStamp: STAMP,
    config: configWith(enabled, { command: suite }, worktreeRoot, options.secondPass, options.premortem?.config, options.interfaceSplit),
    textCall: options.premortem === undefined ? model.call : premortemCall,
    ...(options.premortem === undefined ? {} : { sandboxFactory: async () => ({ dir: await mkdtemp(join(tmpdir(), "osa-pp-sandbox-")), cleanup: () => Promise.resolve() }) }),
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive: {
      runDispatchFn: world.dispatchFn as never,
      runProcessFn: world.runProcessFn,
      adapters: { "codex-cli": new RecordingAdapter("codex-cli", null, world), "claude-code": new RecordingAdapter("claude-code", new ClaudeCodeAdapter(), world) } as never,
      preflightFn: healthyPreflight,
    },
    gateIo: gate(),
  };
  const commandOptions: OsaCommandOptions = { prompt: "make a word counter", files: [], repoDir: repo, yes: false, json: false, ...(options.level !== undefined ? { level: options.level } : {}) };
  const report = await runOsaCommand(commandOptions, deps);
  return { repo, report, events, world, model, premortemCalls };
}


const E2E = { timeout: E2E_TEST_MS };

/** The builder turns that ran in a part's worktree, by the part's letter. */
function partPrompts(run: Built): Record<string, string> {
  return Object.fromEntries(run.world.calls.filter((c) => c.archetype === "executor" && c.repoDir !== run.repo).map((c) => [c.repoDir.endsWith("p1-b") ? "b" : "a", c.prompt]));
}

const names = (run: Built): string[] => run.events.names();
const eventData = (run: Built, name: string): Record<string, unknown>[] => run.events.events.filter((e) => e.event === name).map((e) => e.data as Record<string, unknown>);

test("interfaceSplit on, parts that depend on each other with the interface written down: built in parts, each builder is told its promise, the interface is checked and counted", E2E, async () => {
  const run = await buildWith(INTERFACE_SPEC, true, passedGate(), null, { interfaceSplit: true });
  assert.equal(run.report.ok, true, JSON.stringify(run.report.problems));
  assert.equal(run.report.warnings.some((w) => PARALLEL_LINE.test(w)), false, JSON.stringify(run.report.warnings));
  assert.deepEqual(eventData(run, "parallel_decided").map((d) => d["parallel"]), [true]);
  assert.deepEqual(eventData(run, "interface_split"), [{ phase: 1, accepted: true, parts: 2, interfaces: 1, exports: 2, reason: null }]);
  const prompts = partPrompts(run);
  assert.match(prompts["a"] ?? "", /YOU PROVIDE[\s\S]*To Part B, file src\/store\.js/);
  assert.doesNotMatch(prompts["a"] ?? "", /YOU CONSUME/);
  assert.match(prompts["b"] ?? "", /YOU CONSUME[\s\S]*From Part A, file src\/store\.js[\s\S]*export async function load\(filePath: string\): Promise<string\[\]>/);
  assert.match(prompts["b"] ?? "", /Its code is NOT in your worktree/);
  assert.deepEqual(eventData(run, "interface_split_done"), [{ phase: 1, interfaces: 1, exports: 2, mismatches: 0, repair_turns: 0, seam_turn_told: false, fix_turn_used: false, mismatches_after: null, not_checked: 0, check_error: null, ok: true }]);
  assert.equal(eventData(run, "interface_mismatch").length, 0);
  assert.ok(names(run).includes("combine_done"));
  assert.match(run.model.log.find((c) => c.purpose === "spec")?.req.prompt ?? "", /INTERFACES \(c\)/, "the spec author was told it may split on an interface");
});

test("interfaceSplit on, a part whose builder breaks the promise (a renamed export): the mismatch is an event with the part names, the review is told, and a repair that does not happen is a warning", E2E, async () => {
  const run = await buildWith(INTERFACE_SPEC, true, passedGate(), null, { interfaceSplit: true, setup: (w) => { w.renameLoad = true; } });
  assert.equal(run.report.ok, true, JSON.stringify(run.report.problems));
  const mismatches = eventData(run, "interface_mismatch");
  assert.equal(mismatches.length, 1);
  assert.equal(mismatches[0]?.["kind"], "missing_export");
  assert.equal(mismatches[0]?.["provider_part"], "p1-a");
  assert.deepEqual(mismatches[0]?.["consumer_parts"], ["p1-b"]);
  assert.deepEqual(mismatches[0]?.["names"], ["load"]);
  const reviewerPrompts = run.world.calls.filter((c) => c.archetype === "reviewer" && c.repoDir === run.repo).map((c) => c.prompt);
  assert.ok(reviewerPrompts.some((p) => p.includes("INTERFACE PROMISES BROKEN") && p.includes("does not export load")), "the combined review was told what to fix");
  const done = eventData(run, "interface_split_done");
  assert.equal(done[0]?.["mismatches"], 1);
  assert.equal(done[0]?.["mismatches_after"], 1, "this fake reviewer repairs nothing");
  assert.ok(run.report.warnings.some((w) => /Phase 1: 1 promise\(s\) between the parts are still broken after the review/.test(w)), JSON.stringify(run.report.warnings));
});

test("interfaceSplit on, an interface that is not written down completely: built one part at a time, the reason names the line, and the refusal is an event", E2E, async () => {
  const run = await buildWith(VAGUE_SPEC, true, passedGate(), null, { interfaceSplit: true });
  assert.equal(run.report.ok, true, JSON.stringify(run.report.problems));
  assert.deepEqual(eventData(run, "parallel_decided").map((d) => d["parallel"]), [false]);
  const warnings = run.report.warnings.filter((w) => PARALLEL_LINE.test(w));
  assert.equal(warnings.length, 1, JSON.stringify(run.report.warnings));
  assert.match(warnings[0] ?? "", /The interface between the parts is not written down completely/);
  assert.match(warnings[0] ?? "", /see Part/);
  const split = eventData(run, "interface_split");
  assert.equal(split.length, 1);
  assert.equal(split[0]?.["accepted"], false);
  assert.match(String(split[0]?.["reason"]), /not written down completely/);
  assert.equal(existsSync(partsIndexPath(run.repo, RUN_ID)), false, "nothing was built in parts");
  assert.equal(run.world.calls.some((c) => c.repoDir !== run.repo), false);
  assert.equal(eventData(run, "interface_split_done").length, 0);
  assert.ok(run.model.log.filter((c) => c.purpose === "spec").length >= 2, "the author was asked once more with the reason before the draft was kept");
});

for (const [label, interfaceSplit] of [["false", false], ["absent", undefined]] as const) {
  test(`interfaceSplit ${label}: the same spec is decided as it always was (the blocks are only text), no builder is told an interface, and there is no interface event`, E2E, async () => {
    const run = await buildWith(INTERFACE_SPEC, true, passedGate(), null, interfaceSplit === undefined ? {} : { interfaceSplit });
    assert.equal(run.report.ok, true, JSON.stringify(run.report.problems));
    assert.deepEqual(eventData(run, "parallel_decided").map((d) => d["parallel"]), [true]);
    for (const prompt of Object.values(partPrompts(run))) assert.doesNotMatch(prompt, /INTERFACES OF PART|YOU CONSUME|YOU PROVIDE/);
    assert.deepEqual(names(run).filter((n) => n.startsWith("interface_")), []);
    assert.doesNotMatch(run.model.log.find((c) => c.purpose === "spec")?.req.prompt ?? "", /INTERFACES \(c\)/);
  });
}

test("interfaceSplit on but parallel parts off: nothing about interfaces happens", E2E, async () => {
  const run = await buildWith(INTERFACE_SPEC, false, null, null, { interfaceSplit: true });
  assert.equal(run.report.ok, true, JSON.stringify(run.report.problems));
  assert.deepEqual(names(run).filter((n) => n.startsWith("interface_") || n === "parallel_decided"), []);
  assert.doesNotMatch(run.model.log.find((c) => c.purpose === "spec")?.req.prompt ?? "", /INTERFACES \(c\)/);
});
