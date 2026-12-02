// The `osa "<prompt>"` pipeline. Stages run in a fixed order; the lock is the only human touchpoint:
//
//   intake -> [lock] -> commit locked artifacts -> (spec -> build -> verify -> summarise: later workstreams)
//
// Every collaborator that touches the outside world (model calls, terminal, clock) is injected, so the
// whole pipeline is testable with fakes and no provider CLI.

import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { ExitCode, PrdLockViolationError, UsageError } from "../domain/errors.ts";
import type { BabyPrd, ProcessAssessment } from "../domain/intake.ts";
import { resolvePool } from "../domain/osa-config.ts";
import type { OsaConfig, SeatChoice } from "../domain/osa-config.ts";
import { createScheduler } from "../dispatch/scheduler.ts";
import type { Scheduler } from "../dispatch/scheduler.ts";
import { buildProcessLevelRecord, capLightResearch, classifyProcessLevel, decideProcessLevel, processLevelTldrLines, readProcessLevel, switchLevelAtGate, writeProcessLevel } from "./process-level.ts";
import type { LevelRequest, ProcessLevel, ProcessLevelRecord } from "./process-level.ts";
import { buildLightRiskCheck, guardedRiskCheck, recordedRiskStop } from "./light-risk-check.ts";
import type { PhaseRiskCheck } from "../dispatch/risk-check-types.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { makeTextCall } from "../dispatch/text-call.ts";
import { commitPaths, commitSummaries, gitVersion, isAncestor, revParse } from "../verify/git.ts";
import { packageRoot, type BuildStamp } from "../verify/build-stamp.ts";
import { cpus } from "node:os";
import { loadOsaConfig } from "../util/config-file.ts";
import { NO_EXPLICIT_KEYS, applyFeatureFlags, describeFeatures } from "../features/features.ts";
import type { FeatureFlags } from "../features/features.ts";
import { agentTestReportPath, combinePath, repoRelToAbs } from "../util/paths.ts";
import { readTurnLedger } from "../dispatch/turn-ledger.ts";
import { readPartsIndex } from "../dispatch/parts-index.ts";
import { runDispatch } from "../dispatch/run-loop.ts";
import type { RunDispatchDeps, RunResult } from "../dispatch/run-loop.ts";
import { readHandoffRecord } from "../domain/relay.ts";
import { repositoryHasSubmodules, resolveWorktreeRoot, type RootResolution } from "../verify/worktree.ts";
import { GATE_NOT_PASSED, checkParallelGate, runningBuildStamp } from "./parallel-gate.ts";
import type { ParallelGateCheck } from "./parallel-gate.ts";
import { decideParallel } from "./parallel-decision.ts";
import type { ParallelDecision } from "./parallel-decision.ts";
import { reviewAttemptRunIds, runParallelPhase } from "./parallel-phase.ts";
import type { TurnResumeStart } from "../dispatch/turn-resume.ts";
import type { TurnLedgerEntry } from "../dispatch/turn-ledger.ts";
import { MEASUREMENT_STAGES, MeasurementRecorder, readAgentTestReport } from "./measurements.ts";
import type { MeasurementDeps, MeasurementEnvironment, MeasurementSeats, MeasurementSessionKind } from "./measurements.ts";
import { parseBabyPrd, renderBabyPrd } from "./baby-prd.ts";
import { FileEventSink } from "./events.ts";
import type { EventSink } from "./events.ts";
import { InjectionTracker } from "./untrusted.ts";
import { runProcess } from "../util/exec.ts";
import { TOKEN_CATEGORIES, TokenAccountant, accountedRunProcess, accountedTextCall } from "./tokens.ts";
import { screenHits } from "../code-index/guard.ts";
import { runIntake } from "./intake.ts";
import type { IntakeFile } from "./intake.ts";
import { assertPrdUnchanged, autoLockBabyPrd, exitCodeForLockOutcome, gateIoFromLockIo, runGate, exitCodeForGateOutcome } from "./lock.ts";
import type { LockIO, LockOutcome, GateIO, GateMode } from "./lock.ts";
import { makeTerminalGateIO, makeTerminalNudgeIO, NUDGE_TEXT } from "./terminal.ts";
import type { NudgeIO } from "./terminal.ts";
import { writeSpecGate, verifyApprovedSpecIntact, verifySpecGate } from "./spec-gate.ts";
import type { SpecGateRecord } from "./spec-gate.ts";
import { planBuildResume } from "./build-resume.ts";
import { archiveStaleBuildMarker } from "./stale-marker.ts";
import { readResumeState, writeResumeState } from "./resume-state.ts";
import type { ResumeState } from "./resume-state.ts";
import { buildApprovalTldr } from "./tldr.ts";
import { buildPhaseRunConfig, runDrive } from "../dispatch/driver-loop.ts";
import type { TurnPlan } from "../dispatch/plan.ts";
import { planTurnSequence } from "../dispatch/plan.ts";
import type { DriveDispatchDeps, DrivePhaseHooks } from "../dispatch/driver-loop.ts";
import { DriveConfig } from "../domain/driver.ts";
import { trimText } from "../trim/handoff.ts";
import type { HandoffDeps } from "../trim/handoff.ts";
import { resolveTrimmerLazily } from "../trim/resolve.ts";
import type { ResolvedTrimmer } from "../trim/resolve.ts";
import { briefOf, runResearchStage } from "../research/stage.ts";
import { chooseLateralProvider, renderAlternatives, runLateralArchitectureAgent } from "../agents/lateral-architecture.ts";
import { runImplicationAgent } from "../agents/implication.ts";
import { applicationNotes, chooseApplicationProvider, runApplicationAgent, writeApplicationReport } from "../agents/application.ts";
import type { ApplicationVerdict, Sandbox } from "../agents/application.ts";
import { ADAPTER_REGISTRY } from "../adapters/registry.ts";
import { isTextCapable } from "../ports/text-provider.ts";
import type { ProviderId, RunConfig } from "../domain/run.ts";
import type { ResearchStageInput, ResearchStageResult } from "../research/stage.ts";
import { runArchitectureDecision, runSpecStage, specDirRel } from "./spec.ts";
import { buildPhaseSpecCheck } from "./spec-mapping-check.ts";
import type { SpecStageResult } from "./spec.ts";
import { assumptionCorrectionBlock, executorContextRel, initialExecutorContext, runStep14, step14DirRel } from "./step14.ts";
import type { CombineBase } from "./step14.ts";
import type { TestsMode } from "./step14.ts";
import { writeRunSummary } from "./summary.ts";
import { plainChoices } from "./plain-choices.ts";
import { caveatFor, createCodeSearcher } from "../code-index/searcher.ts";
import { rewriteSeatFor } from "../code-index/rewrite-seat.ts";
import type { CodeSearchEngine } from "../code-index/engine.ts";
import { writeRunMemory } from "../memory/derive.ts";
import type { PhaseRecord, RunRecord } from "../memory/derive.ts";
import { readMemoryForPrompt } from "../memory/store.ts";
import { renderIndexContext } from "../code-index/search.ts";
import { nextPhaseSpecPath } from "../dispatch/artifacts.ts";
import type { StageNote } from "./summary.ts";
import { applySeatPlan, healthyProviders, liveProbe, modelFor, planSeats, plannerSeatOf, probeProviders, seatKey } from "./seats.ts";
import { DEFAULT_ROLE_PROBE, describeRoleSeats, resolveRoles } from "./roles.ts";
import { loadRedTeamTemplate, runRedTeamAgent } from "../agents/red-team.ts";
import type { ProviderProbe } from "./seats.ts";
import { describeIndependence } from "../domain/independence.ts";
import type { Seat } from "../domain/independence.ts";
import { runPreflight } from "../verify/preflight.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { isReusableSpec, markProgress } from "./progress.ts";
import { approvePin, checkTestCommandDrift, createPin, describeTestCommand, readPin, resolveTestCommand, writePin } from "./test-command.ts";
import type { TestCommandPin } from "./test-command.ts";
import { readSuiteRuns, runTestSuite } from "./test-runner.ts";
import type { RunTestSuiteInput, TestSuiteOutcome } from "./test-runner.ts";
import { createSuiteGate } from "./suite-gate.ts";
import type { SuiteGate } from "./suite-gate.ts";
import type { SuiteRunEntry, SuiteRunStore } from "./test-runner.ts";

/** Flags of `osa "<prompt>"`. */
export interface OsaCommandOptions {
  readonly prompt: string;
  /** `--file`: paths (absolute or relative to `repoDir`) inlined into intake. */
  readonly files: readonly string[];
  readonly repoDir: string;
  /** `--yes`: unattended; auto-lock only with zero risky assumptions. */
  readonly yes: boolean;
  readonly json: boolean;
  /** `false` (`--spec-only`) stops after the spec; default is to build. */
  readonly build?: boolean;
  /** Per-run overrides of the optional plug-ins (`--index-engine`, `--trim` / `--no-trim`, `--quote-stated-rules`); they win over `osa.config.json`. */
  readonly features?: FeatureFlags;
  /**
   * Stop right after intake: the draft plan is written to `runs/<id>/baby-prd.md` and the report says stage "intake", lock "not-reached". Nothing is
   * locked or run. This is the first half of the two-step flow the MCP tools use (`osa_plan`), where the person confirms in their own chat.
   */
  readonly stopAfterPlan?: boolean;
  /**
   * Continue from the draft plan already at `runs/<id>/baby-prd.md` (the run id comes from `deps.runId`) instead of running intake again, so the
   * plan that is locked is exactly the plan the person was shown. The second half of the two-step flow (`osa_build`).
   */
  readonly fromDraft?: boolean;
  /**
   * Stop right after the spec is written and spec-gate.json is committed. The report says stage "spec" with `spec_gate` populated.
   * No build, no gate. The deterministic TL;DR is assembled and returned in the report.
   */
  readonly stopAfterSpec?: boolean;
  /**
   * Skip intake/research/spec and carry on from the post-spec gate: verify the spec-gate hashes, load the state saved when the run reached the gate
   * (`.osa/runs/<id>/resume-state.json`), then gate and build as usual. Used with `fromDraft` and the run id in `deps.runId`, by `osa_build` for a
   * run whose server was restarted while it waited for approval. Requires `prd.lock.json`, `spec-gate.json` and `resume-state.json` for the run.
   */
  readonly fromSpec?: boolean;
  /**
   * With `fromSpec`: the build had already begun when the run was lost. Carry it on from the phase after the last one that finished (see
   * build-resume.ts) instead of from phase 1: the phases already built are kept, and the interrupted phase is folded back and redone.
   */
  readonly resumeBuild?: boolean;
  /** With `resumeBuild`: a provider session id to reopen for the unfinished build turn (for a run recorded without one). Unused when the build is not carried on at a turn. */
  readonly resumeSessionId?: string;
  /**
   * With `resumeBuild`: the full HEAD commit id a person reviewed and accepts as the unfinished turn's own work, for commits OSA cannot show belong to
   * it (see `../dispatch/cut-off-work.ts`). Unused, and the warnings say so, when there is nothing to accept.
   */
  readonly resumeAcceptHead?: string;
  /**
   * For the post-spec gate: proceed only if zero risky assumptions (default --yes behaviour); with this flag, proceed regardless
   * of risky items and record them in the report/summary. `--accept-risky` without `--yes` is a usage error (exit 2).
   */
  readonly acceptRisky?: boolean;
  /** Answers to intake's recommended questions, keyed by the question text. */
  readonly answers?: Readonly<Record<string, string>>;
  readonly acceptedAssumptions?: readonly string[];
  readonly assumptionCorrections?: readonly { readonly assumption: string; readonly correction: string }[];
  readonly stopAfterPhase?: number;
  /** `--level light|full` (MCP `level`): overrides the classifier before research; wins over `process.level`. */
  readonly level?: ProcessLevel;
  /** `--accept-light-risk` (MCP `accept_light_risk`): acknowledges light for work flagged as risky. Only meaningful with `level: "light"`. */
  readonly acceptLightRisk?: boolean;
  /** Who gave the acknowledgement, recorded with it. Defaults to the command line. */
  readonly acceptLightRiskBy?: "flag" | "mcp";
  /** A level chosen at the approval gate (MCP osa_build); applied once the gate approves, before the build reads the level. */
  readonly gateLevel?: { readonly level: ProcessLevel; readonly acceptLightRisk: boolean };
}

/** Collaborators; every field defaults to the real thing. */
export interface OsaDeps {
  /**
   * Test seam: the build stamp the parallel-parts gate compares with (default: the running build's `dist/build-stamp.json`, see `runningBuildStamp`).
   * Null = no stamp, so the gate refuses.
   */
  readonly buildStamp?: BuildStamp | null;
  /** Test seam: which providers are usable (default: a real preflight of every provider). Only consulted when the config file sets no `providers.pair`. */
  readonly preflightFn?: () => Promise<Pick<PreflightSummary, "providers">>;
  /**
   * Test seam: asks one provider a tiny question; null = it answered. When OSA chooses the providers itself it probes each candidate first (a provider can
   * be installed and signed in yet fail every call). Default: a real call; skipped when a fake `textCall` is injected and no probe is.
   */
  readonly probeProvider?: ProviderProbe;
  readonly textCall?: TextCall;
  readonly io?: LockIO;
  readonly gateIo?: GateIO;
  readonly events?: EventSink;
  /** Whether a human can answer the lock prompt. Default: both stdin and stdout are TTYs. */
  readonly interactive?: boolean;
  /** The terminal side of the intake nudge (tests supply a fake). Absent = the real terminal when OSA itself decides the run is interactive. */
  readonly nudgeIo?: NudgeIO;
  readonly runId?: string;
  /** Project memory block for intake (WS8). */
  readonly readMemory?: (repoDir: string) => Promise<string | null>;
  /** Config override (tests); default: loaded from `osa.config.json`. */
  readonly config?: OsaConfig;
  /** Test seams for the research stage (fake HTTP, limiter, environment, capability table). */
  readonly research?: Partial<Pick<ResearchStageInput, "http" | "arxivLimiter" | "env" | "hasWebSearch" | "nowIso">>;
  /** Trimmer override (tests); default: resolved from `trim` config (trim-1 if installed, else no-op). */
  readonly trimmer?: ResolvedTrimmer;
  /** Test seams for the build driver (fake dispatch, adapters, preflight). */
  readonly drive?: Omit<DriveDispatchDeps, "hooks">;
  /** Whether a provider can run commands in a text call (default: the adapter registry's declared capability). */
  readonly canExecute?: (p: ProviderId) => boolean;
  /** Test seam: replaces the git-clone sandbox of the application check. */
  readonly sandboxFactory?: (repoDir: string) => Promise<Sandbox>;
  /** Test seam: replaces opening the codebase-memory-mcp engine (only ever called when `index.engine` is "cbm"). */
  readonly openCbm?: () => Promise<CodeSearchEngine>;
  /** Test seam: the process runner trim-1 is probed and run with (only ever called when `trim.enabled` is true). */
  readonly trimSpawn?: typeof runProcess;
  /** Test seam for the measurement record's file access (`src/osa/measurements.ts`); production uses the real file. `flushWaitMs` bounds the final flush. */
  readonly measurements?: MeasurementDeps & { readonly flushWaitMs?: number };
  /** Test seam: replaces `runTestSuite` for the baseline run and the per-phase gate. Production runs the approved command itself. */
  readonly runTestSuiteFn?: (input: RunTestSuiteInput) => Promise<TestSuiteOutcome>;
  /** Test seam: the run's dispatch scheduler. Default: created once per run from the seat plan and `providers.pool`. */
  readonly scheduler?: Scheduler;
}

/** Shown to the person when the locked PRD changed mid-build; the raw message (path, hashes) goes under "For engineers" via the run's problems. */
const PRD_CHANGED_PLAIN = "The locked PRD file changed after it was locked, so the build was stopped to protect what you approved.";

function defaultCanExecute(p: ProviderId): boolean {
  const a = ADAPTER_REGISTRY[p];
  return isTextCapable(a) && a.textCapabilities.execute;
}

/** How far the pipeline got. */
export type OsaStage = "intake" | "lock" | "research" | "spec" | "build" | "verify" | "done";

/** The result of {@link runOsaCommand}. */
export interface OsaRunReport {
  readonly schema_version: 1;
  readonly generated_at: string;
  readonly run_id: string;
  readonly ok: boolean;
  readonly exit_code: number;
  readonly stage: OsaStage;
  readonly lock: "locked" | "cancelled" | "refused" | "not-reached";
  readonly prd_path: string | null;
  readonly prd_sha256: string | null;
  readonly assumptions: { readonly risky: number; readonly safe: number; readonly defaulted: number };
  readonly acceptedAssumptions?: readonly string[];
  readonly assumptionCorrections?: readonly { readonly assumption: string; readonly correction: string }[];
  /** Research summary, `null` until the research stage has run. */
  readonly research: { readonly skipped: boolean; readonly items: number; readonly docSources: number; readonly papers: number; readonly repos: number; readonly crossChecked: boolean } | null;
  /** Spec artifacts, `null` until the spec stage has run. */
  readonly spec: { readonly spec_path: string; readonly context_path: string; readonly total_phases: number; readonly assumptions: number } | null;
  /** Spec gate record: holds prd_sha256 and spec_gate_sha256, null until the spec gate is written. */
  readonly spec_gate: { readonly spec_gate_sha256: string; readonly prd_sha256: string } | null;
  /** Deterministic TL;DR assembled for the post-spec approval gate, null until assembled. */
  readonly tldr: readonly string[] | null;
  /** Build summary, `null` until the build stage has run (or when `--spec-only`). */
  readonly build: { readonly ok: boolean; readonly exit_code: number; readonly phases_run: number; readonly final_state: string } | null;
  readonly paused_after_phase?: number | null;
  /** What the agents between spec and build, and the application check, did; `null` until they have run. */
  readonly agents: {
    readonly architecture: { readonly chosen: string; readonly why: string; readonly provider: string } | null;
    readonly implications: { readonly acceptanceAdded: number; readonly outOfScopeAdded: number } | null;
    readonly application: { readonly passed: boolean; readonly met: number; readonly unmet: number; readonly could_not_run: string | null } | null;
  } | null;
  /** Who wrote and who reviewed, and how independent the review was (the person can act on a weak one). */
  readonly review?: { readonly author: string; readonly reviewer: string; readonly level: string; readonly text: string };
  /** Repo-relative path of the plain-language run summary, or `null`. */
  readonly summary_path: string | null;
  readonly warnings: readonly string[];
  readonly problems: readonly string[];
}

/** Repo-relative directory holding one run's tracked artifacts. */
export function runDirRel(runId: string): string {
  return `runs/${runId}`;
}

/** Repo-relative path of the baby PRD for `runId`. */
export function babyPrdRelPath(runId: string): string {
  return `${runDirRel(runId)}/baby-prd.md`;
}

async function readAttachments(repoDir: string, files: readonly string[]): Promise<IntakeFile[]> {
  const out: IntakeFile[] = [];
  for (const f of files) {
    const abs = /^([a-zA-Z]:[\\/]|\/)/.test(f) ? f : `${repoDir}/${f}`;
    try {
      out.push({ path: f, content: await readFile(abs, "utf8") });
    } catch (err) {
      throw new UsageError(`Cannot read --file "${f}": ${err instanceof Error ? err.message : String(err)}`, { file: f });
    }
  }
  return out;
}

function counts(prd: BabyPrd): { risky: number; safe: number; defaulted: number } {
  const risky = prd.assumptions.filter((a) => a.risk === "risky").length;
  const defaulted = prd.assumptions.filter((a) => a.risk === "defaulted").length;
  const safe = prd.assumptions.length - risky - defaulted;
  return { risky, safe, defaulted };
}

function lockLabel(outcome: LockOutcome): OsaRunReport["lock"] {
  return outcome.kind;
}

/**
 * Runs intake and the lock (and, in later workstreams, everything after). Returns a report; a modelled
 * stop (cancel, refused auto-lock) is a normal return with a non-zero `exit_code`, while a broken
 * invariant (provider failure at intake, PRD tampering) throws a `OsaError`.
 */
export async function runOsaCommand(opts: OsaCommandOptions, deps: OsaDeps = {}): Promise<OsaRunReport> {
  const track: StopTracker = {
    config: null,
    events: null,
    runId: null,
    prdGenerated: null,
    prdLocked: null,
    stage: "research",
    recorded: false,
    measurements: null,
    warnings: null,
    flushWaitMs: deps.measurements?.flushWaitMs ?? MEASUREMENT_FLUSH_WAIT_MS,
  };
  try {
    const report = await runOsaCommandInner(opts, deps, track);
    await closeMeasurements(track);
    return report;
  } catch (err) {
    // A run that stops by an exception after the lock (a tampered PRD, a failed research or spec stage) is the most useful thing to remember,
    // so it is captured too -- fail-soft, and the original error is what the caller sees.
    await captureThrownStop(opts.repoDir, track, err).catch(() => undefined);
    await closeMeasurements(track);
    throw err;
  }
}

/** What the wrapper needs to remember a run that ended by exception: filled in as the run passes each point. */
interface StopTracker {
  config: OsaConfig | null;
  events: EventSink | null;
  runId: string | null;
  prdGenerated: BabyPrd | null;
  prdLocked: BabyPrd | null;
  stage: "research" | "spec" | "build";
  /** True once the normal end-of-run memory write has been reached (so the wrapper never records the same run twice). */
  recorded: boolean;
  measurements: MeasurementRecorder | null;
  /** The run's warnings array, shared with the report, so a warning pushed while flushing still reaches the caller. */
  warnings: string[] | null;
  flushWaitMs: number;
}

const MEASUREMENT_FLUSH_WAIT_MS = 5_000;
const MEASUREMENT_FLUSH_TIMEOUT_WARNING = "OSA could not finish writing this run's measurement record in time; the build itself was not affected.";

/** Ends every stage still open as stopped, then waits a bounded time for pending measurement writes; a hung write never holds up the run. */
async function closeMeasurements(track: StopTracker): Promise<void> {
  const recorder = track.measurements;
  if (recorder === null) return;
  try {
    for (const stage of MEASUREMENT_STAGES) void recorder.endStage(stage, "stopped");
    const waited = new Promise<"timed_out">((resolve) => setTimeout(() => resolve("timed_out"), track.flushWaitMs).unref());
    const flushed = recorder.flush().then(() => "flushed" as const);
    const outcome = await Promise.race([flushed, waited]);
    const warnings = track.warnings;
    if (outcome === "timed_out" && warnings !== null && !warnings.some((w) => w.includes("measurement record"))) warnings.push(MEASUREMENT_FLUSH_TIMEOUT_WARNING);
  } catch {
    // Measurements are a side channel: they never change the report or the error the caller sees.
  }
}

async function reportTestCommandDrift(repoDir: string, pin: TestCommandPin, config: OsaConfig, events: EventSink, warnings: string[], phase: number): Promise<void> {
  try {
    for (const drift of await checkTestCommandDrift(repoDir, pin, config, phase)) {
      warnings.push(`The approved test command or the script it runs changed during the build (${drift.kind}, phase ${String(phase)}); OSA keeps using the approved command.`);
      await events.emit("test_command_changed", { kind: drift.kind, phase });
    }
  } catch {
    // A drift check never changes the build's control flow.
  }
}

async function pinTestCommand(repoDir: string, runId: string, config: OsaConfig, events: EventSink): Promise<TestCommandPin> {
  const pin = createPin(runId, await resolveTestCommand(repoDir, config), config, new Date());
  await writePin(repoDir, pin);
  await events.emit("test_command_pinned", { status: pin.status, source: pin.source });
  return pin;
}

/** The pin saved for a run carried on from its gate. Null (with one warning) when the run predates the pin or the pin cannot be read; never re-detected. */
async function loadSavedTestPin(repoDir: string, runId: string, warnings: string[], unreadable: { value: boolean }): Promise<TestCommandPin | null> {
  try {
    const pin = await readPin(repoDir, runId);
    if (pin !== null) return pin;
  } catch {
    unreadable.value = true;
    warnings.push("The test command saved for this run could not be read, so its tests are unverified; the saved file was left unchanged.");
    return null;
  }
  warnings.push("This run was started by an earlier OSA version and has no saved test command, so its tests are unverified.");
  return null;
}

function mirrorSuiteRun(measurements: MeasurementRecorder, entry: SuiteRunEntry): void {
  void measurements.recordSuiteRun({
    id: entry.id,
    kind: entry.kind,
    phase: entry.phase,
    phase_run_id: entry.phase_run_id,
    tested_commit: entry.tested_commit,
    result: entry.result,
    duration_ms: entry.duration_ms,
    started_at: entry.started_at,
    stale: false,
  });
}

/** The per-provider slot limits a run's scheduler is built with: each provider of the resolved pool with its `maxConcurrent`. A config error throws as `resolvePool` does. */
export function schedulerLimitsFor(config: OsaConfig, plan: SeatChoice): Partial<Record<ProviderId, number>> {
  const limits: Partial<Record<ProviderId, number>> = {};
  for (const seat of resolvePool(config, plan)) limits[seat.provider] = seat.maxConcurrent;
  return limits;
}

/**
 * The slots of the pool that can run BUILDER turns: each pool provider's `maxConcurrent`, except a provider pinned to the reviewer role, whose slots
 * only ever run reviews. A parallel phase needs builder slots, so only these count.
 */
export function builderSlotsFor(config: OsaConfig, plan: SeatChoice): number {
  return resolvePool(config, plan).reduce((n, seat) => n + (config.providers.rolePins?.[seat.provider] === "reviewer" ? 0 : seat.maxConcurrent), 0);
}

/** The run id the combine record of a phase built in parts carries, or null when the phase has no combine record. */
async function combineRunIdOf(repoDir: string, osaRunId: string, phase: number): Promise<string | null> {
  try {
    return (await readHandoffRecord(combinePath(repoDir, osaRunId, phase))).run_id;
  } catch {
    return null;
  }
}

/**
 * The commit a phase starts from, found in the run's history: the initial phase context commit for phase 1 (the phase starts at it), and the step 14
 * handoff commit of the phase before for a later phase. Null when the history does not show it.
 */
async function phaseStartCommit(repoDir: string, osaRunId: string, phase: number): Promise<string | null> {
  const subject = phase === 1 ? `chore: initial phase context for OSA run ${osaRunId}` : `chore: step 14 handoff for phase ${String(phase - 1)} of OSA run ${osaRunId}`;
  const found = await runProcess({ command: "git", args: ["log", "-1", "--format=%H", "--fixed-strings", `--grep=${subject}`, "HEAD"], cwd: repoDir, timeoutMs: 60_000 });
  const sha = found.stdout.trim();
  return found.exitCode === 0 && /^[0-9a-f]{40}$/.test(sha) ? sha : null;
}

/**
 * Whether a phase already started building one part at a time. It counts as started when ANY of these holds: a ledger entry of the phase that is not
 * part-owned (a part's, or a combined review attempt's, turn is not sequential); its turn-level resume is defined for it; HEAD is past the commit the
 * phase started from (a run from before the ledger existed shows this in its history). An unreadable ledger or index counts as started, so the phase
 * stays sequential rather than being guessed at.
 */
export async function phaseStartedSequentially(repoDir: string, osaRunId: string, phase: number, turnResume: TurnResumeStart | undefined): Promise<boolean> {
  try {
    if (turnResume !== undefined && turnResume.phase === phase) return true;
    const entries = (await readTurnLedger(repoDir, osaRunId))?.entries ?? [];
    const owned = new Set((await readPartsIndex(repoDir, osaRunId))?.entries.map((e) => e.phase_run_id) ?? []);
    const combined = await combineRunIdOf(repoDir, osaRunId, phase);
    if (combined !== null) owned.add(combined);
    for (const id of await reviewAttemptRunIds(repoDir, osaRunId, phase)) owned.add(id);
    if (entries.some((e) => e.phase === phase && e.part === undefined && !owned.has(e.phase_run_id))) return true;
    const start = await phaseStartCommit(repoDir, osaRunId, phase);
    const head = await revParse(repoDir, "HEAD");
    return start !== null && head !== start && (await isAncestor(repoDir, start, head));
  } catch {
    return true;
  }
}

/** Whether the parts index holds parts of this phase. Throws when the index cannot be read; the caller then treats the phase as built in parts. */
async function phaseIsInParts(repoDir: string, osaRunId: string, phase: number): Promise<boolean> {
  return ((await readPartsIndex(repoDir, osaRunId))?.entries ?? []).some((e) => e.phase === phase);
}

/** One baseline run on the starting commit, once per run. Never stops the build: a result that is not a pass becomes one warning. */
async function runBaseline(repoDir: string, runId: string, pin: TestCommandPin, config: OsaConfig, events: EventSink, measurements: MeasurementRecorder, warnings: string[], runSuite: (input: RunTestSuiteInput) => Promise<TestSuiteOutcome> = runTestSuite): Promise<void> {
  if (!pin.approved || pin.argv === null || !pin.baseline_enabled) return;
  let store: SuiteRunStore | null;
  try {
    store = await readSuiteRuns(repoDir, runId);
  } catch {
    warnings.push("The test-suite record for this run could not be read, so the baseline test run was skipped.");
    return;
  }
  if (store?.runs.some((r) => r.kind === "baseline") === true) return;

  await reportTestCommandDrift(repoDir, pin, config, events, warnings, 0);
  void measurements.startStage("baseline");
  try {
    const { entry, changedPaths } = await runSuite({ repoDir, osaRunId: runId, pin, kind: "baseline", phase: 0, phaseRunId: null });
    mirrorSuiteRun(measurements, entry);
    if (changedPaths > 0) warnings.push(`The test command changed ${String(changedPaths)} file(s) outside .osa/ while it ran; they were left in place.`);
    await events.emit("test_suite_run", { kind: "baseline", phase: 0, result: entry.result, duration_ms: entry.duration_ms });
    if (entry.result === "failed") {
      warnings.push(`The test suite was already failing before the build (baseline at ${(entry.tested_commit ?? "unknown").slice(0, 12)}).`);
    } else if (entry.result !== "passed") {
      warnings.push(`OSA could not tell whether tests were failing before the build (${entry.result}).`);
    }
    void measurements.endStage("baseline", "ok");
  } catch {
    void measurements.endStage("baseline", "stopped");
    warnings.push("The baseline test run could not be recorded, so the build continues without it.");
  }
}

function measurementSessionKind(opts: OsaCommandOptions): MeasurementSessionKind {
  if (opts.resumeBuild === true) return "resume_build";
  if (opts.fromSpec === true) return "from_spec";
  if (opts.fromDraft === true) return "from_draft";
  return "new";
}

async function measurementEnvironment(repoDir: string): Promise<MeasurementEnvironment> {
  const git = await gitVersion(repoDir).catch(() => null);
  let osaVersion: string | null = null;
  try {
    const pkg = JSON.parse(await readFile(`${packageRoot()}/package.json`, "utf8")) as { version?: unknown };
    osaVersion = typeof pkg.version === "string" ? pkg.version : null;
  } catch {
    osaVersion = null;
  }
  return { platform: process.platform, arch: process.arch, node_version: process.version, git_version: git, osa_version: osaVersion, cpu_count: cpus().length };
}

async function openMeasurements(opts: OsaCommandOptions, runId: string, config: OsaConfig, warnings: string[], events: EventSink, mdeps: MeasurementDeps | undefined): Promise<MeasurementRecorder> {
  const recorder = await MeasurementRecorder.open(opts.repoDir, runId, measurementSessionKind(opts), {
    ...(mdeps ?? {}),
    onFailure: (message) => {
      warnings.push(`OSA could not write this run's measurement record (${message}); the build itself was not affected.`);
      void events.emit("measurements_write_failed", { reason: message });
    },
  });
  const [executorA, executorB] = config.providers.pair;
  const seats: MeasurementSeats = {
    executor_providers: [executorA, executorB],
    seat_models: [config.providers.seatModels[0] ?? null, config.providers.seatModels[1] ?? null],
    builder_model: config.providers.builderModel ?? null,
    reviewer_model: config.providers.reviewerModel ?? null,
  };
  void recorder.setEnvironment(await measurementEnvironment(opts.repoDir));
  void recorder.setSeats(seats);
  return recorder;
}

/** Reads the durable ledger into the measurement record. A ledger that cannot be read is simply not measured. */
async function syncMeasurementTurns(repoDir: string, runId: string, recorder: MeasurementRecorder): Promise<readonly TurnLedgerEntry[]> {
  try {
    const entries = (await readTurnLedger(repoDir, runId))?.entries ?? [];
    void recorder.syncTurns(entries);
    return entries;
  } catch {
    return [];
  }
}

async function closePhaseMeasurements(repoDir: string, runId: string, recorder: MeasurementRecorder, phase: number, phaseRunId: string): Promise<void> {
  const entries = await syncMeasurementTurns(repoDir, runId, recorder);
  for (const entry of entries.filter((e) => e.phase_run_id === phaseRunId && e.phase === phase)) {
    const report = await readAgentTestReport(agentTestReportPath(repoDir, phaseRunId, phase, entry.turn_index, entry.archetype, entry.provider));
    void recorder.recordAgentReport(phase, phaseRunId, entry.turn_index, report);
  }
  void recorder.endPhase(phase, phaseRunId);
}

/** Saves a run's record to the global store and reports it as one event. Fail-soft: a failure becomes `global_memory_failed` with a class, nothing else. */
async function captureGlobally(repoDir: string, record: RunRecord, events: EventSink): Promise<void> {
  let classify: (e: unknown) => string = () => "other";
  try {
    const capture = await import("../memory/global/capture.ts"); // dynamic: the feature-off static import graph never reaches node:sqlite
    classify = capture.classifyFailure;
    const res = await capture.captureRun(record, repoDir);
    await events.emit("global_memory_written", { saved: res.saved, deduped: res.deduped, refused: res.refused, redacted: res.redacted, reasons: res.reasons, truncated: res.truncated });
  } catch (err) {
    await events.emit("global_memory_failed", { reason: classify(err) });
  }
}

/** Records a run that ended by exception. Only the fixed words below ever describe why: no error message, so no user text or path reaches memory. */
async function captureThrownStop(repoDir: string, t: StopTracker, err: unknown): Promise<void> {
  if (t.recorded || t.prdLocked === null || t.config === null || t.events === null || t.runId === null) return;
  if (!t.config.memory.enabled || !t.config.memory.global.capture) return;
  const because = err instanceof PrdLockViolationError ? "The run was stopped because the locked PRD was changed after the lock." : `The run stopped during ${t.stage} (an error ended it before it finished).`;
  const record: RunRecord = {
    runId: t.runId,
    date: new Date().toISOString().slice(0, 10),
    prdGenerated: t.prdGenerated ?? t.prdLocked,
    prdLocked: t.prdLocked,
    outcome: "stopped",
    stoppedBecause: because,
    specAssumptions: [],
    architecture: null,
    flaggedClaims: [],
    failedResearchItems: [],
    phases: [],
    applicationUnmet: [],
    applicationCouldNotRun: null,
    built: false,
  };
  await captureGlobally(repoDir, record, t.events);
}

/**
 * The process level for this run. A fresh intake classifies, applies the flag, config and acknowledgement rules, and writes the record once;
 * a run carried on from its draft or gate reads the record back. No record means full (older runs). Throws UsageError to refuse light.
 */
async function settleProcessLevel(input: {
  readonly repoDir: string;
  readonly runId: string;
  readonly prd: BabyPrd;
  readonly assessment: ProcessAssessment | null;
  readonly config: OsaConfig;
  readonly events: EventSink;
  readonly decide: boolean;
  readonly request: LevelRequest;
}): Promise<{ readonly record: ProcessLevelRecord | null; readonly carriedFrom: ProcessLevel | null }> {
  if (!input.decide) {
    const read = await readProcessLevel(input.repoDir, input.runId);
    if (read.kind === "unreadable") throw new Error(`${read.path} exists but cannot be read (${read.message}); the run stops rather than guess its process level.`);
    return read.kind === "ok" ? carryOnProcessLevel(input, read.record) : { record: null, carriedFrom: null };
  }
  const classification = classifyProcessLevel({ prd: input.prd, assessment: input.assessment, riskyPaths: input.config.process.riskyPaths, limits: input.config.process.light });
  const decision = decideProcessLevel(classification, input.request);
  if (!decision.ok) throw new UsageError(decision.message, { flag: "--accept-light-risk" });
  const record = buildProcessLevelRecord({
    runId: input.runId,
    classification,
    decision,
    limits: input.config.process.light,
    declaredPaths: input.assessment?.declaredPaths ?? [],
    decidedAt: new Date().toISOString(),
  });
  await writeProcessLevel(input.repoDir, record);
  await input.events.emit("process_level_decided", { level: record.level, classified: record.classified, source: record.source, signals: record.signals.map((s) => s.id) });
  return { record, carriedFrom: null };
}

/**
 * A build carried on from a stop may switch its rest to full, never to light midway. Switching records `source: "gate"` and reports the level the
 * carried-on phase started under, so that phase keeps its own slot plan.
 */
async function carryOnProcessLevel(
  input: { readonly repoDir: string; readonly events: EventSink; readonly request: LevelRequest },
  record: ProcessLevelRecord,
): Promise<{ readonly record: ProcessLevelRecord; readonly carriedFrom: ProcessLevel | null }> {
  if (input.request.flag === null || input.request.flag === record.level) return { record, carriedFrom: null };
  if (input.request.flag === "light") {
    throw new UsageError("A build already under way cannot switch to light. Carry on with --level full, or start a new run for light.", { flag: "--level" });
  }
  const updated: ProcessLevelRecord = { ...record, level: "full", source: "gate" };
  await writeProcessLevel(input.repoDir, updated);
  await input.events.emit("process_level_decided", { level: updated.level, classified: updated.classified, source: updated.source, signals: updated.signals.map((s) => s.id) });
  return { record: updated, carriedFrom: record.level };
}

async function runOsaCommandInner(opts: OsaCommandOptions, deps: OsaDeps, track: StopTracker): Promise<OsaRunReport> {
  const runId = deps.runId ?? randomUUID();
  const loaded = deps.config === undefined ? await loadOsaConfig(opts.repoDir) : { config: deps.config, source: null, warnings: [] as string[], explicit: NO_EXPLICIT_KEYS, pairSet: true };
  // The optional plug-ins (CBM, trim-1, quoted stated rules): config < flag. Each is off unless switched on; nothing of an off feature runs.
  const baseConfig = applyFeatureFlags(loaded.config, opts.features ?? {});
  const featureStates = describeFeatures(baseConfig, loaded.explicit, opts.features ?? {});
  // Who sits where (src/osa/seats.ts): the providers are chosen from what is installed unless the config names a pair, and two seats on
  // one provider get different models. Nothing here refuses a configuration.
  let healthy = loaded.pairSet ? [] : healthyProviders(await (deps.preflightFn ?? (() => runPreflight(opts.repoDir)))());
  let skipped: { provider: ProviderId; reason: string }[] = [];
  if (!loaded.pairSet && healthy.length > 0) {
    const probe = deps.probeProvider ?? (deps.textCall === undefined ? liveProbe({ cwd: opts.repoDir, ...(baseConfig.providers.modelOverrides !== undefined ? { modelOverrides: baseConfig.providers.modelOverrides } : {}) }) : null);
    if (probe !== null) {
      const probed = await probeProviders(healthy, probe);
      healthy = probed.live;
      skipped = probed.skipped;
    }
  }
  const seatPlan = planSeats({ config: baseConfig, pairSet: loaded.pairSet, healthy, skipped });
  const config = applySeatPlan(baseConfig, seatPlan);
  // One dispatch scheduler per run: every provider attempt takes a slot of its provider, and the test runs share one queue.
  const limits = schedulerLimitsFor(config, seatPlan);
  const scheduler = deps.scheduler ?? createScheduler({ limits, ...(config.providers.maxRunTokens !== undefined ? { tokenCap: config.providers.maxRunTokens } : {}) });
  const seatCandidates = seatPlan.candidates;
  // Who does what, as it will really run (role pins and per-role models applied). Reporting only: a failure here must never stop a run.
  let resolvedRoles: ReturnType<typeof resolveRoles> | null = null;
  try {
    resolvedRoles = resolveRoles(config, seatCandidates, { ...DEFAULT_ROLE_PROBE, ...(deps.canExecute !== undefined ? { canExecute: deps.canExecute } : {}) });
  } catch {
    resolvedRoles = null;
  }
  const buildReview = resolvedRoles?.review ?? seatPlan.review;
  // Every stage logs through a tracker so planted-instruction evidence (`injection_flagged`) reaches the cross-check and the summary.
  const events: EventSink = new InjectionTracker(deps.events ?? new FileEventSink(opts.repoDir, runId));
  track.events = events;
  track.runId = runId;
  track.config = config;
  const warnings: string[] = [...loaded.warnings];
  // SW5: the parallel-parts gate is read once per run, here, and its answer is carried through every phase (never re-read). A refusal is named once,
  // here, when it applies to the whole run; a phase refused for its own reason is named by the phase check, and only if nothing was named yet.
  const parallelGate: ParallelGateCheck | null = config.build.parallel.enabled ? await checkParallelGate(undefined, deps.buildStamp !== undefined ? deps.buildStamp : runningBuildStamp()) : null;
  const parallelStartup = parallelGate !== null && !parallelGate.allowed ? parallelGate.reason : null;
  if (parallelStartup !== null) warnings.push(sequentialBuildWarning(parallelStartup));
  track.warnings = warnings;
  const interactive = deps.interactive ?? (process.stdin.isTTY && process.stdout.isTTY);
  const measurements = await openMeasurements(opts, runId, config, warnings, events, deps.measurements);
  track.measurements = measurements;

  if (!opts.yes && !interactive) {
    throw new UsageError(
      "osa needs an interactive terminal to confirm the lock. Re-run in a terminal, or pass --yes for an " +
        "unattended run (it locks automatically only when there are no risky assumptions).",
    );
  }
  let startingCommit: string;
  try {
    startingCommit = await revParse(opts.repoDir, "HEAD");
  } catch {
    throw new UsageError(
      `"${opts.repoDir}" is not a git repository with at least one commit. osa builds inside git (it verifies every ` +
        "phase through git history): run `git init` and make an initial commit, then try again.",
      { repoDir: opts.repoDir },
    );
  }
  void measurements.setStartingCommit(startingCommit);

  await events.emit("run_started", { prompt_chars: opts.prompt.length, files: opts.files.length, unattended: opts.yes });
  await events.emit("config_loaded", { source: loaded.source, warnings: loaded.warnings });
  await events.emit("seats_resolved", { pair: seatPlan.pair, seatModels: seatPlan.seatModels, auto: seatPlan.auto, notes: seatPlan.notes, ...(resolvedRoles !== null ? { roles: describeRoleSeats(resolvedRoles) } : {}) });
  await events.emit("review_independence", { role: "build", author: buildReview.author, reviewer: buildReview.reviewer, level: buildReview.level });
  // The red team's role prompt is read NOW, so a missing or oversized custom template fails in seconds, not after the research stage.
  const redTeamTemplate = config.agents.redTeam ? await loadRedTeamTemplate(opts.repoDir, config.agents.redTeamPrompt) : null;
  const reviewText = describeIndependence(buildReview.level, buildReview.author, buildReview.reviewer);
  if (buildReview.level === "same-model" || buildReview.level === "unverified" || seatPlan.auto) warnings.push(...seatPlan.notes);
  for (const f of featureStates) await events.emit("feature_state", { feature: f.id, state: f.enabled ? "enabled" : "disabled", value: f.value, source: f.source });

  // Token accounting (Suite 7a): every text exchange and every provider process is recorded by category, per phase and per run.
  const acct = new TokenAccountant();
  const rawTextCall = deps.textCall ?? makeTextCall({ events, runProcessFn: accountedRunProcess(runProcess, acct), ...(config.providers.modelOverrides !== undefined ? { modelOverrides: config.providers.modelOverrides } : {}) });
  const textCall = accountedTextCall(rawTextCall, acct);
  const files = await readAttachments(opts.repoDir, opts.files);
  // Project memory (WS8): read at intake so assumptions follow what this project has already decided.
  const readMemory = deps.readMemory ?? ((dir: string) => readMemoryForPrompt(dir, config.memory.readBudgetChars));
  const memory = config.memory.enabled ? await readMemory(opts.repoDir) : null;

  // ---- intake (or, when continuing a confirmed plan, the draft the person was shown) ----
  const prdPath = babyPrdRelPath(runId);
  const prdAbs = repoRelToAbs(opts.repoDir, prdPath);
  void measurements.startStage("intake");
  let prd: BabyPrd;
  let assessment = null as ProcessAssessment | null;
  if (opts.fromDraft === true) {
    prd = parseBabyPrd(await readFile(prdAbs, "utf8"));
  } else {
    const intakeWith = async (answers: Readonly<Record<string, string>> | undefined): Promise<BabyPrd> => {
      const intake = await runIntake(
        { prompt: opts.prompt, files, memory, maxItems: config.research.maxItems, quoteStatedRules: config.intake.quoteStatedRules, ...(answers !== undefined && Object.keys(answers).length > 0 ? { answers } : {}) },
        { textCall, provider: plannerSeatOf(config).provider, model: plannerSeatOf(config).model, cwd: opts.repoDir, timeoutMs: config.providers.textTimeoutMs, events },
      );
      assessment = intake.processAssessment;
      return intake.prd;
    };
    prd = await intakeWith(opts.answers);
    // The nudge (S-11): for a broad request in a real terminal, offer the recommended questions. Never blocking: Enter accepts the suggested answer, and
    // when nothing was answered the plan stands (the suggestions stay as `defaulted` assumptions). Answered questions cost one more intake call.
    const nudge = opts.yes ? undefined : (deps.nudgeIo ?? (deps.interactive === undefined && deps.io === undefined && deps.gateIo === undefined && interactive ? makeTerminalNudgeIO() : undefined)); // --yes never asks
    if (nudge !== undefined && opts.answers === undefined && opts.stopAfterPlan !== true && prd.scope === "broad" && prd.recommendedQuestions.length > 0) {
      nudge.show(NUDGE_TEXT);
      const answers: Record<string, string> = {};
      for (const q of prd.recommendedQuestions) {
        const answer = (await nudge.ask(q.question, q.default)).trim();
        if (answer !== "") answers[q.question] = answer;
      }
      if (Object.keys(answers).length > 0) prd = await intakeWith(answers);
    }
    await mkdir(dirname(prdAbs), { recursive: true });
    await writeFile(prdAbs, renderBabyPrd(prd), "utf8");
  }
  track.prdGenerated = prd;
  void measurements.endStage("intake", "ok");
  const settled = await settleProcessLevel({
    repoDir: opts.repoDir,
    runId,
    prd,
    assessment,
    config,
    events,
    decide: opts.fromDraft !== true,
    request: { flag: opts.level ?? null, config: config.process.level, acceptLightRisk: opts.acceptLightRisk === true, acknowledgedBy: opts.acceptLightRiskBy ?? "flag" },
  });
  let processRecord = settled.record;
  const carriedFrom = settled.carriedFrom;
  let processLevel: ProcessLevel = processRecord?.level ?? "full";
  if (processRecord !== null) void measurements.setProcessLevel({ level: processRecord.level, classified: processRecord.classified, source: processRecord.source });
  if (opts.stopAfterPlan === true) {
    return {
      schema_version: 1,
      generated_at: new Date().toISOString(),
      run_id: runId,
      ok: true,
      exit_code: ExitCode.OK,
      stage: "intake",
      lock: "not-reached",
      prd_path: prdPath,
      prd_sha256: null,
      assumptions: counts(prd),
      research: null,
      spec: null,
      spec_gate: null,
      tldr: null,
      build: null,
      agents: null,
      review: { author: seatKey(buildReview.author), reviewer: seatKey(buildReview.reviewer), level: buildReview.level, text: reviewText },
      summary_path: null,
      warnings,
      problems: [],
    };
  }

  // ---- lock (now auto-lock before research, no prompt; risky gate moves to post-spec) ----
  // Auto-lock the PRD with no prompt; the gate moved the risky-refusal to the post-spec gate.
  const outcome = await autoLockBabyPrd({ repoDir: opts.repoDir, runId, prdPath, events, unattended: opts.yes });

  if (outcome.kind !== "locked") {
    // This should never happen in auto-lock mode (unattended always locks), but handle it for safety.
    return {
      schema_version: 1,
      generated_at: new Date().toISOString(),
      run_id: runId,
      ok: false,
      exit_code: exitCodeForLockOutcome(outcome),
      stage: "lock",
      lock: lockLabel(outcome),
      prd_path: prdPath,
      prd_sha256: null,
      assumptions: counts(prd),
      research: null,
      spec: null,
      spec_gate: null,
      tldr: null,
      build: null,
      agents: null,
      summary_path: null,
      warnings,
      problems: outcome.kind === "refused" ? [outcome.message] : ["Cancelled at the lock; nothing was run."],
    };
  }

  // Pin the locked hash in THIS process's memory. The on-disk lock record sits in the repository beside the PRD, so an agent that
  // rewrites the PRD could rewrite the record to match; only this copy is out of its reach (Suite 4).
  const pinned = { sha256: outcome.record.sha256, prd_path: outcome.record.prd_path };
  track.prdLocked = outcome.prd; // from here on a stop by exception is worth remembering

  // The harness hashes artifacts_read at head_before, so the locked PRD must be committed before dispatch.
  await commitPaths(opts.repoDir, `chore: lock baby PRD for OSA run ${runId}`, [prdPath]);

  // ---- trimming engine, resolved once: used for every handoff from here on ----
  const resolved = deps.trimmer ?? (await resolveTrimmerLazily(config.trim, { cwd: opts.repoDir, ...(deps.trimSpawn !== undefined ? { runProcessFn: deps.trimSpawn } : {}) }));
  const trimDeps: HandoffDeps = { trimmer: resolved.trimmer, events, defaultBudgetTokens: config.trim.budgetTokens, engineNote: resolved.note };

  // ---- research, spec and the agents between them -- or, for a run carried on from its gate, what was saved there ----
  const agentTimeout = config.providers.textTimeoutMs;
  const planner = plannerSeatOf(config).provider;
  const stoppedAtSpec = (problems: readonly string[]): OsaRunReport => ({
    schema_version: 1,
    generated_at: new Date().toISOString(),
    run_id: runId,
    ok: false,
    exit_code: ExitCode.STAGE_FAILED,
    stage: "spec",
    lock: "locked",
    prd_path: prdPath,
    prd_sha256: outcome.record.sha256,
    assumptions: counts(prd),
    research: null,
    spec: null,
    spec_gate: null,
    tldr: null,
    build: null,
    paused_after_phase: null,
    agents: null,
    review: { author: seatKey(buildReview.author), reviewer: seatKey(buildReview.reviewer), level: buildReview.level, text: reviewText },
    summary_path: null,
    warnings,
    problems,
  });
  let carried: Pick<ResumeState, "spec" | "research" | "architecture" | "implications" | "tldr">;
  let specGateRecord: SpecGateRecord;
  let testPin: TestCommandPin | null = null;
  const savedPinUnreadable = { value: false };
  const reusable = opts.fromSpec === true ? null : await isReusableSpec(opts.repoDir, runId, outcome.record.sha256);
  if (opts.fromSpec === true || reusable?.reusable === true) {
    const saved = await readResumeState(opts.repoDir, runId);
    if (saved === null) {
      return stoppedAtSpec(["There is no saved state for this run to carry on from (resume-state.json is missing or unreadable), so it cannot continue without redoing the research and spec."]);
    }
    try {
      // A build that had begun has added later phases' specs beside the approved ones, so what must still hold is that the approved files are intact.
      specGateRecord = reusable?.reusable === true ? reusable.record : (opts.resumeBuild === true ? await verifyApprovedSpecIntact(opts.repoDir, runId, outcome.record.sha256) : await verifySpecGate(opts.repoDir, runId, outcome.record.sha256));
    } catch (err) {
      return stoppedAtSpec([err instanceof Error ? err.message : String(err)]);
    }
    carried = { spec: saved.spec, research: saved.research, architecture: saved.architecture, implications: saved.implications, tldr: saved.tldr };
    testPin = await loadSavedTestPin(opts.repoDir, runId, warnings, savedPinUnreadable);
    track.stage = "spec";
    warnings.push("This run was carried on from its saved spec: intake, research and spec were not repeated.");
    await events.emit("run_resumed", { spec_gate_sha256: specGateRecord.spec_gate_sha256 });
    if (reusable?.reusable === true) await events.emit("spec_reused", { spec_gate_sha256: specGateRecord.spec_gate_sha256, totalPhases: saved.spec.totalPhases });
  } else {
    // ---- research (unattended from here on; the locked PRD is re-verified between every stage) ----
    await assertPrdUnchanged(opts.repoDir, runId, "before research", events, pinned);
    void measurements.startStage("research");
    const lightResearch = processLevel === "light" ? capLightResearch(outcome.prd, config.process.light) : null;
    warnings.push(...(lightResearch?.warnings ?? []));
    const research: ResearchStageResult = await runResearchStage({
      repoDir: opts.repoDir,
      runId,
      prd: lightResearch?.prd ?? outcome.prd,
      config,
      textCall,
      events,
      scheduler,
      ...(processLevel === "light" ? { maxSourcesPerTarget: config.process.light.maxSourcesPerTarget } : {}),
      ...(deps.research ?? {}),
    });
    warnings.push(...research.warnings);
    void measurements.endStage("research", "ok");
    await assertPrdUnchanged(opts.repoDir, runId, "after research", events, pinned);
    try { await markProgress(opts.repoDir, runId, "research", new Date().toISOString()); await events.emit("progress_marked", { stage: "research" }); } catch (err) { warnings.push(`Could not persist research progress: ${err instanceof Error ? err.message : String(err)}`); }

    // ---- spec (research output -> spec input is a trimmed handoff; the PRD itself is passed verbatim) ----
    track.stage = "spec";
    void measurements.startStage("spec");
    const prdMarkdown = await readFile(prdAbs, "utf8");
    const reportForSpec = await trimText("research-report", research.reportMd, briefOf(outcome.prd), trimDeps);
    const spec: SpecStageResult = await runSpecStage({
      repoDir: opts.repoDir,
      runId,
      prdMarkdown,
      acceptanceCriteria: outcome.prd.acceptanceCriteria,
      reportMarkdown: reportForSpec,
      docs: research.docs,
      flaggedClaims: (research.crosscheck?.flagged ?? []).map((c) => c.claim),
      ...(memory !== null ? { extraSections: [{ title: "Project memory (earlier runs on this project)", body: memory }] } : {}),
      ...(processLevel === "light" ? { maxPhases: config.process.light.maxPhases } : {}),
      config,
      textCall,
      events,
    });
    let architecture: { chosen: string; why: string; provider: string } | null = null;
    let implications: { acceptanceAdded: number; outOfScopeAdded: number } | null = null;
    // ---- agents between spec and build (each config-gated; a failure of an ADVISORY agent is warned, never silent) ----
    const specAbs = repoRelToAbs(opts.repoDir, spec.specPath);
    const contextAbs = repoRelToAbs(opts.repoDir, spec.contextPath);
    const plannerSeat: Seat = plannerSeatOf(config);

    if (config.agents.lateralArchitecture) {
      const choice = chooseLateralProvider(config.agents, plannerSeat, seatCandidates);
      if (choice.warning !== null) warnings.push(choice.warning);
      const lateral = await runLateralArchitectureAgent({
        prdMarkdown,
        contextMarkdown: await readFile(contextAbs, "utf8"),
        researchDigest: reportForSpec,
        choice,
        textCall,
        events,
        cwd: opts.repoDir,
        timeoutMs: agentTimeout,
        modelOverride: choice.model ?? config.providers.modelOverrides?.[choice.provider] ?? null,
      });
      if (lateral.report !== null) {
        const decision = await runArchitectureDecision({
          repoDir: opts.repoDir,
          runId,
          prdMarkdown,
          contextMarkdown: await readFile(contextAbs, "utf8"),
          specMarkdown: await readFile(specAbs, "utf8"),
          alternativesText: renderAlternatives(lateral.report),
          alternativeNames: lateral.report.alternatives.map((a) => a.name),
          docs: research.docs,
          acceptanceCriteria: outcome.prd.acceptanceCriteria,
          totalPhases: spec.totalPhases,
          config,
          textCall,
          events,
          specPath: spec.specPath,
          contextPath: spec.contextPath,
        });
        architecture = { chosen: decision.chosen, why: decision.why, provider: seatKey({ provider: choice.provider, model: choice.model }) };
      } else {
        warnings.push(`The independent architecture review (${choice.provider}) could not be completed (${lateral.failure ?? "unknown reason"}); ${planner}'s plan was not challenged.`);
      }
    }

    if (config.agents.implication) {
      const provider = config.agents.implicationProvider ?? config.providers.pair[1];
      const implication = await runImplicationAgent({
        prdMarkdown,
        contextMarkdown: await readFile(contextAbs, "utf8"),
        specMarkdown: await readFile(specAbs, "utf8"),
        provider,
        textCall,
        events,
        cwd: opts.repoDir,
        timeoutMs: agentTimeout,
        modelOverride: config.agents.implicationModel ?? modelFor(config, provider, 1),
      });
      if (implication.ok) {
        await writeFile(specAbs, implication.specMarkdown, "utf8");
        implications = { acceptanceAdded: implication.acceptanceAdded, outOfScopeAdded: implication.outOfScopeAdded };
      } else {
        warnings.push(`The implication review (${provider}) could not be completed (${implication.failure ?? "unknown reason"}); the spec was built without it.`);
      }
    }

    if (config.agents.redTeam && redTeamTemplate !== null) {
      const provider = config.agents.redTeamProvider ?? config.providers.pair[1];
      const redTeam = await runRedTeamAgent({
        prdMarkdown,
        contextMarkdown: await readFile(contextAbs, "utf8"),
        specMarkdown: await readFile(specAbs, "utf8"),
        template: redTeamTemplate,
        focus: config.agents.redTeamPrompt.focus,
        extraInstructions: config.agents.redTeamPrompt.extraInstructions,
        customTemplate: config.agents.redTeamPrompt.templateFile !== undefined,
        provider,
        textCall,
        events,
        cwd: opts.repoDir,
        timeoutMs: agentTimeout,
        modelOverride: config.agents.redTeamModel ?? modelFor(config, provider, 1),
      });
      if (redTeam.ok) {
        await writeFile(specAbs, redTeam.specMarkdown, "utf8");
      } else {
        warnings.push(`The red-team review (${provider}) could not be completed (${redTeam.failure ?? "unknown reason"}); the spec was built without it.`);
      }
    }

    await commitPaths(opts.repoDir, `chore: spec for OSA run ${runId}`, [specDirRel(runId)]);
    await assertPrdUnchanged(opts.repoDir, runId, "after spec", events, pinned);
    try { await markProgress(opts.repoDir, runId, "spec", new Date().toISOString()); await events.emit("progress_marked", { stage: "spec" }); } catch (err) { warnings.push(`Could not persist spec progress: ${err instanceof Error ? err.message : String(err)}`); }

    // Write spec-gate.json after the spec is finalized (not committed, per AC 15).
    specGateRecord = await writeSpecGate(opts.repoDir, runId, outcome.record.sha256);
    void measurements.endStage("spec", "ok");
    try {
      void measurements.recordSpecSize(1, (await stat(repoRelToAbs(opts.repoDir, spec.specPath))).size);
    } catch {
      // A size that cannot be read is simply not measured; the build goes on.
    }
    const pin = await pinTestCommand(opts.repoDir, runId, config, events);
    testPin = pin;

    const researchSummary: NonNullable<OsaRunReport["research"]> = {
      skipped: research.skipped,
      items: research.outcomes.length,
      docSources: research.docs.sources.length,
      papers: research.academic?.papers.length ?? 0,
      repos: research.priorArt?.repos.length ?? 0,
      crossChecked: research.crosscheck !== null,
    };
    const specSummary: NonNullable<OsaRunReport["spec"]> = {
      spec_path: spec.specPath,
      context_path: spec.contextPath,
      total_phases: spec.totalPhases,
      assumptions: spec.specAssumptions.length,
    };

    // Build the deterministic approval TL;DR from existing artifacts.
    const tldrResult = buildApprovalTldr({
      prd: outcome.prd,
      specAssumptions: spec.specAssumptions,
      totalPhases: spec.totalPhases,
      risky: outcome.prd.assumptions.filter((a) => a.risk === "risky"),
      defaulted: outcome.prd.assumptions.filter((a) => a.risk === "defaulted"),
      researchSkipped: research.skipped,
      flaggedClaims: (research.crosscheck?.flagged ?? []).map((c) => c.claim),
      reviewText,
      testCommandLines: describeTestCommand(pin),
      processLevelLines: [...processLevelTldrLines(processRecord), ...(parallelStartup !== null ? [sequentialBuildWarning(parallelStartup)] : [])],
    });

    if ("stop" in tldrResult) {
      // Cannot assemble a readable TL;DR: report the failure and stop.
      // (recordMemory not called for this early failure; it's a critical pipeline error)
      return {
        schema_version: 1,
        generated_at: new Date().toISOString(),
        run_id: runId,
        ok: false,
        exit_code: ExitCode.STAGE_FAILED,
        stage: "spec",
        lock: "locked",
        prd_path: prdPath,
        prd_sha256: outcome.record.sha256,
        assumptions: counts(outcome.prd),
        research: researchSummary,
        spec: specSummary,
        spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
        tldr: null,
        build: null,
        agents: { architecture, implications, application: null },
        review: { author: seatKey(buildReview.author), reviewer: seatKey(buildReview.reviewer), level: buildReview.level, text: reviewText },
        summary_path: null,
        warnings,
        problems: [tldrResult.stop],
      };
    }

    const tldrLines = tldrResult.lines;

    carried = {
      spec: { specPath: spec.specPath, contextPath: spec.contextPath, totalPhases: spec.totalPhases, specAssumptions: [...spec.specAssumptions] },
      research: {
        ...researchSummary,
        degradedCheck: research.crosscheck?.degraded ?? false,
        flaggedClaims: (research.crosscheck?.flagged ?? []).map((c) => c.claim),
        failedItems: research.outcomes.filter((o) => o.status === "failed").map((o) => ({ slug: o.slug, problem: o.problems[0] ?? "unknown" })),
      },
      architecture,
      implications,
      tldr: [...tldrLines],
    };
    // Saved now, at the gate, so a server restart while the person decides does not cost the research and spec (see resume-state.ts).
    await writeResumeState(opts.repoDir, {
      schema_version: 1,
      run_id: runId,
      ...carried,
      ...(processRecord !== null ? { process_level: { level: processRecord.level, classified: processRecord.classified, source: processRecord.source } } : {}),
      created_at: new Date().toISOString(),
    });
  }
  try { await markProgress(opts.repoDir, runId, "agents", new Date().toISOString()); await events.emit("progress_marked", { stage: "agents" }); } catch (err) { warnings.push(`Could not persist agents progress: ${err instanceof Error ? err.message : String(err)}`); }
  const { architecture, implications } = carried;
  const tldrLines = carried.tldr;
  const specAbs = repoRelToAbs(opts.repoDir, carried.spec.specPath);
  const researchSummary: NonNullable<OsaRunReport["research"]> = {
    skipped: carried.research.skipped,
    items: carried.research.items,
    docSources: carried.research.docSources,
    papers: carried.research.papers,
    repos: carried.research.repos,
    crossChecked: carried.research.crossChecked,
  };
  const specSummary: NonNullable<OsaRunReport["spec"]> = {
    spec_path: carried.spec.specPath,
    context_path: carried.spec.contextPath,
    total_phases: carried.spec.totalPhases,
    assumptions: carried.spec.specAssumptions.length,
  };

  const base = {
    review: { author: seatKey(buildReview.author), reviewer: seatKey(buildReview.reviewer), level: buildReview.level, text: reviewText },
    schema_version: 1 as const,
    run_id: runId,
    lock: "locked" as const,
    prd_path: prdPath,
    prd_sha256: outcome.record.sha256,
    assumptions: counts(outcome.prd),
    research: researchSummary,
    spec: specSummary,
  };

  // ---- project memory: written from the run's record (never mid-run chatter) at EVERY run end ----
  const phaseRecords: PhaseRecord[] = [];
  const recordMemory = async (end: { outcome: "finished" | "stopped"; stoppedBecause: string | null; application: ApplicationVerdict | null }): Promise<void> => {
    track.recorded = true;
    if (!config.memory.enabled) return;
    const record: RunRecord = {
      runId,
      date: new Date().toISOString().slice(0, 10),
      prdGenerated: prd,
      prdLocked: outcome.prd,
      outcome: end.outcome,
      stoppedBecause: end.stoppedBecause,
      specAssumptions: carried.spec.specAssumptions,
      architecture: architecture !== null ? { chosen: architecture.chosen, why: architecture.why } : null,
      flaggedClaims: carried.research.flaggedClaims,
      failedResearchItems: carried.research.failedItems,
      phases: phaseRecords,
      applicationUnmet: end.application?.unmet.map((u) => ({ text: u.text, reason: u.reason })) ?? [],
      applicationCouldNotRun: end.application?.couldNotRun ?? null,
      built: opts.build !== false,
      applicationChecked: end.application !== null,
    };
    try {
      await writeRunMemory(opts.repoDir, record, { maxFacts: config.memory.maxFactsPerFile, events });
    } catch (err) {
      warnings.push(`Project memory could not be written (${err instanceof Error ? err.message : String(err)}); the run itself is unaffected.`);
    }
    // Global memory capture: dynamic import() only (so the feature-off static import graph never reaches node:sqlite),
    // and fail-soft -- an unreachable, locked or corrupt database becomes a single global_memory_failed event and nothing
    // else. It runs after the project write, sees the same record, and can never change the run's outcome or timing.
    if (config.memory.global.capture) await captureGlobally(opts.repoDir, record, events);
  };

  // stopAfterSpec returns early with the spec-gate written but no gate/build.
  if (opts.stopAfterSpec === true) {
    await recordMemory({ outcome: "finished", stoppedBecause: null, application: null });
    return {
      ...base,
      generated_at: new Date().toISOString(),
      ok: true,
      exit_code: ExitCode.OK,
      stage: "spec",
      spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
      tldr: tldrLines,
      build: null,
      agents: { architecture, implications, application: null },
      summary_path: null,
      warnings,
      problems: [],
    };
  }

  if (opts.build === false) {
    await recordMemory({ outcome: "finished", stoppedBecause: null, application: null });
    return {
      ...base,
      generated_at: new Date().toISOString(),
      ok: true,
      exit_code: ExitCode.OK,
      stage: "spec",
      spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
      tldr: tldrLines,
      build: null,
      agents: { architecture, implications, application: null },
      summary_path: null,
      warnings,
      problems: [],
    };
  }

  // ---- post-spec gate: confirm before build ----
  // Map CLI intent to GateMode.
  const gateMode: GateMode = opts.yes
    ? { kind: "unattended", acceptRisky: opts.acceptRisky ?? false }
    : { kind: "interactive" };

  // Prepare the gate IO (real terminal, or test fake injected via deps).
  // A caller that supplies only the older lock IO (tests, scripted runs): its "lock" choice is the approval, "cancel" the refusal.
  const gateIo: GateIO = deps.gateIo ?? (deps.io !== undefined ? gateIoFromLockIo(deps.io) : makeTerminalGateIO());

  // Show the TL;DR to the person first.
  void measurements.startStage("gate");
  gateIo.show(tldrLines.join("\n"));

  // Run the gate (confirms in interactive mode, or decides unattended).
  const gateOutcome = await runGate({
    repoDir: opts.repoDir,
    runId,
    artifactPath: prdPath,
    risky: outcome.prd.assumptions.filter((a) => a.risk === "risky"),
    io: gateIo,
    events,
    mode: gateMode,
  });

  void measurements.endStage("gate", gateOutcome.kind === "locked" ? "ok" : "stopped");
  if (gateOutcome.kind === "refused") {
    await recordMemory({ outcome: "stopped", stoppedBecause: "Build not approved: risky assumptions need a human decision.", application: null });
    return {
      ...base,
      generated_at: new Date().toISOString(),
      ok: false,
      exit_code: exitCodeForGateOutcome(gateOutcome),
      stage: "spec",
      spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
      tldr: tldrLines,
      build: null,
      agents: { architecture, implications, application: null },
      summary_path: null,
      warnings,
      problems: [gateOutcome.message],
    };
  }

  if (gateOutcome.kind === "cancelled") {
    await recordMemory({ outcome: "stopped", stoppedBecause: "Build cancelled at approval.", application: null });
    const redirect = "To change direction, refine your prompt or supply answers to the recommended questions, then run again.";
    return {
      ...base,
      generated_at: new Date().toISOString(),
      ok: false,
      exit_code: exitCodeForGateOutcome(gateOutcome),
      stage: "spec",
      spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
      tldr: tldrLines,
      build: null,
      agents: { architecture, implications, application: null },
      summary_path: null,
      warnings,
      problems: [redirect],
    };
  }

  // A level chosen at the gate applies to the build only: research and spec are not redone, and the slot plan and risk check read the new level.
  if (opts.gateLevel !== undefined && processRecord !== null && opts.gateLevel.level !== processRecord.level) {
    const switched = switchLevelAtGate(processRecord, { level: opts.gateLevel.level, acceptLightRisk: opts.gateLevel.acceptLightRisk, at: new Date().toISOString(), limits: config.process.light });
    if (!switched.ok) throw new UsageError(switched.message, { flag: "--level" });
    await writeProcessLevel(opts.repoDir, switched.record);
    await events.emit("process_level_decided", { level: switched.record.level, classified: switched.record.classified, source: switched.record.source, signals: switched.record.signals.map((s) => s.id) });
    processRecord = switched.record;
    processLevel = switched.record.level;
    void measurements.setProcessLevel({ level: switched.record.level, classified: switched.record.classified, source: switched.record.source });
    const specPhases = carried.spec.totalPhases;
    if (switched.record.level === "light" && specPhases > config.process.light.maxPhases) {
      warnings.push(`The spec has ${String(specPhases)} phases, more than the light limit of ${String(config.process.light.maxPhases)} (process.light.maxPhases). The spec is not redone, so all ${String(specPhases)} phases run light.`);
    }
  }
  if (processLevel === "light" && (processRecord?.declared_paths ?? []).length === 0) warnings.push(LIGHT_NO_PATHS_WARNING);

  // The person approved the spec, and with it the test command shown in the TL;DR. Nothing executes it before this point.
  if (testPin !== null && testPin.argv !== null && !testPin.approved) {
    testPin = await approvePin(opts.repoDir, testPin, new Date());
    await events.emit("test_command_approved", { status: testPin.status });
  }
  const runSuite = deps.runTestSuiteFn ?? runTestSuite;
  if (testPin !== null && testPin.approved) await runBaseline(opts.repoDir, runId, testPin, config, events, measurements, warnings, (suiteInput) => scheduler.runTests(() => runSuite(suiteInput), config.tests.queueWaitMs));

  // One test-suite run per code state for every phase, gated before the review. A run with no saved test command (an earlier OSA version, or a pin that
  // cannot be read) gets no gate and keeps its original process; a pin of `none` or `unknown` gets a gate that only reports the tests as unverified.
  const suiteGate: SuiteGate | null =
    testPin === null
      ? null
      : createSuiteGate({ repoDir: opts.repoDir, osaRunId: runId, pin: testPin, measurements: { recordSuiteRun: async (entry) => measurements.recordSuiteRun(entry) }, events, ...(deps.runTestSuiteFn !== undefined ? { runTestSuiteFn: deps.runTestSuiteFn } : {}), testQueue: { runTests: scheduler.runTests }, testQueueWaitMs: config.tests.queueWaitMs });
  if (suiteGate !== null) void measurements.setPerPhaseFullSuite(true);
  const testsMode: TestsMode = suiteGate !== null ? "gate" : savedPinUnreadable.value ? "unreadable" : "legacy";
  const testLines: { phase: number; line: string }[] = [];

  // ---- build: the existing cross-provider driver, with PRD-integrity and step-14 hooks around every phase ----
  await events.emit("build_started", {});
  void measurements.startStage("build");
  if (opts.acceptedAssumptions !== undefined) await events.emit("assumption_accepted", { count: opts.acceptedAssumptions.length, assumptions: [...opts.acceptedAssumptions] });
  if (opts.assumptionCorrections !== undefined) for (const c of opts.assumptionCorrections) await events.emit("assumption_corrected", { assumption: c.assumption, correction: c.correction });
  track.stage = "build";
  const stageNotes: StageNote[] = [];
  const oneLiners: string[] = [];
  const ctxRel = executorContextRel(runId);
  await mkdir(repoRelToAbs(opts.repoDir, step14DirRel(runId)), { recursive: true });
  // The semantic code index (WS7): refresh it and hand the build agents a ranked "where to look first" list.
  const searcher = createCodeSearcher({ repoDir: opts.repoDir, index: config.index, events, rewriteSeat: rewriteSeatFor(config), textCall, ...(deps.openCbm !== undefined ? { openCbm: deps.openCbm } : {}) });
  const indexContextFor = async (queryText: string): Promise<string> => {
    if (!config.index.enabled) return "";
    try {
      const answer = await searcher.search(queryText.slice(0, 1500), { k: config.index.topK, purpose: "agent-context" });
      const hits = answer.hits;
      const screened = screenHits(hits);
      if (screened.flags.length > 0) {
        await events.emit("injection_flagged", {
          kind: "code snippet",
          source: "code index (auto-inserted agent context)",
          removedLines: screened.flags.length,
          hiddenItems: 0,
          scrubbed: [],
          rules: [...new Set(screened.flags.map((f) => f.rule))],
          flags: screened.flags.slice(0, 5),
        });
      }
      return renderIndexContext(hits, 4, caveatFor(answer));
    } catch (err) {
      warnings.push(`The code index could not be updated (${err instanceof Error ? err.message : String(err)}); agents fall back to grep.`);
      return "";
    }
  };
  // A build carried on after an interruption keeps the context the finished phases already handed on; only a new build starts it.
  // The settings every phase of the drive shares; the slot plan for a turn-level resume is built from exactly these.
  const sharedDriveSettings = {
    repo_dir: opts.repoDir,
    baby_prd_path: prdPath,
    context_path: carried.spec.contextPath,
    target_total_phases: carried.spec.totalPhases,
    executor_providers: config.providers.pair,
    seat_models: config.providers.seatModels,
    turn_timeout_ms: config.providers.turnTimeoutMs,
    turn_stall_ms: config.providers.turnStallMs,
    ledger_run_id: runId,
    executor_prompt_path: ctxRel,
    reviewer_prompt_path: ctxRel,
    ...(config.providers.rolePins !== undefined ? { role_pins: config.providers.rolePins } : {}),
    ...(config.providers.builderModel !== undefined ? { builder_model: config.providers.builderModel } : {}),
    ...(config.providers.reviewerModel !== undefined ? { reviewer_model: config.providers.reviewerModel } : {}),
    ...(config.providers.modelOverrides !== undefined ? { model_overrides: config.providers.modelOverrides } : {}),
    ...(opts.stopAfterPhase !== undefined ? { stop_after_phase: opts.stopAfterPhase } : {}),
    ...(processLevel === "light" ? { process_level: "light" as const } : {}),
  };
  const slotPlan = (): readonly TurnPlan[] =>
    planTurnSequence(
      buildPhaseRunConfig(
        DriveConfig.parse({
          ...sharedDriveSettings,
          ...(carriedFrom === "light" ? { process_level: "light" as const } : {}),
          driver_run_id: randomUUID(),
          starting_phase: 1,
          starting_spec_path: carried.spec.specPath,
        }),
        1,
        carried.spec.specPath,
        false,
      ),
    );
  const buildResume =
    opts.resumeBuild === true
      ? await planBuildResume({
          repoDir: opts.repoDir,
          runId,
          specPath: carried.spec.specPath,
          totalPhases: carried.spec.totalPhases,
          plan: slotPlan(),
          ...(config.providers.modelOverrides !== undefined ? { modelOverrides: config.providers.modelOverrides } : {}),
          ...(opts.resumeSessionId !== undefined ? { sessionId: opts.resumeSessionId } : {}),
          ...(opts.resumeAcceptHead !== undefined ? { acceptCutOffHead: opts.resumeAcceptHead } : {}),
          ...(config.build.parallel.enabled ? { partsAllowed: true } : {}),
        })
      : null;
  let turnResume = buildResume?.kind === "drive" ? buildResume.turnResume : undefined;
  if (opts.resumeSessionId !== undefined && buildResume !== null && buildResume.kind !== "refused" && (turnResume === undefined || turnResume.unfinished === null)) {
    warnings.push("The session id you gave was not used: the build was not carried on at an unfinished turn, so there was no conversation to reopen.");
  }
  if (opts.resumeAcceptHead !== undefined && buildResume !== null && buildResume.kind !== "refused" && turnResume?.cutOff?.acceptedByPerson !== true) {
    warnings.push("The commit id you accepted was not used: the build had no commits of an unfinished turn that OSA could not show were that turn's own.");
  }
  if (buildResume === null) {
    try {
      const firstQuery = `${outcome.prd.tldr.join(" ")} ${await readFile(specAbs, "utf8")}`;
      await writeFile(repoRelToAbs(opts.repoDir, ctxRel), initialExecutorContext(await indexContextFor(firstQuery)) + assumptionCorrectionBlock(opts.assumptionCorrections), "utf8");
      await commitPaths(opts.repoDir, `chore: initial phase context for OSA run ${runId}`, [step14DirRel(runId)]);
    } catch (err) {
      await searcher.close();
      throw err;
    }
  } else if (buildResume.kind === "refused") {
    await searcher.close();
    // Recorded so the run stays resumable: the person can fix what the refusal names, or accept the commits it lists, and call osa_build again.
    await events.emit("build_resume_refused", { reason: buildResume.reason });
    return {
      ...base,
      generated_at: new Date().toISOString(),
      ok: false,
      exit_code: ExitCode.STAGE_FAILED,
      stage: "build",
      spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
      tldr: tldrLines,
      build: null,
      agents: { architecture, implications, application: null },
      summary_path: null,
      warnings,
      problems: [buildResume.reason],
    };
  } else {
    // Corrections given now, when the build is carried on, must reach the phases still to be built: the context file the finished phases left was
    // written without them, so they are added to it (once) before the next phase is dispatched.
    const carriedCorrections = assumptionCorrectionBlock(opts.assumptionCorrections);
    if (carriedCorrections !== "" && buildResume.kind === "drive") {
      try {
        const existing = await readFile(repoRelToAbs(opts.repoDir, ctxRel), "utf8");
        if (!existing.includes(carriedCorrections.trim())) {
          await writeFile(repoRelToAbs(opts.repoDir, ctxRel), existing.trimEnd() + carriedCorrections, "utf8");
          const headBefore = await revParse(opts.repoDir, "HEAD");
          const headAfter = await commitPaths(opts.repoDir, `chore: assumption corrections added to the phase context for OSA run ${runId}`, [step14DirRel(runId)]);
          // OSA's own commit moved HEAD after the resume was planned; the plan follows it so the counted commits still end at HEAD.
          const planned = turnResume?.cutOff;
          if (turnResume !== undefined && planned !== undefined && planned.head === headBefore && headAfter !== headBefore) {
            turnResume = { ...turnResume, cutOff: { ...planned, head: headAfter, commits: [...planned.commits, headAfter] } };
          }
        }
      } catch (err) {
        warnings.push(`The assumption corrections could not be added to the phase context (${err instanceof Error ? err.message : String(err)}); the builder may not see them.`);
      }
    }
    // The phases already built: their notes feed the summary and the recap each later phase is given, and the project memory.
    for (let p = 1; p <= buildResume.lastFinishedPhase; p++) {
      let text = "";
      try {
        text = await readFile(repoRelToAbs(opts.repoDir, `${step14DirRel(runId)}/phase-${String(p)}-summary.md`), "utf8");
      } catch {
        text = "";
      }
      const summary = text.replace(/^# Stage[^\n]*\n+/, "").trim();
      const keptTestsLine = text.match(/^Tests: .+$/m)?.[0];
      if (keptTestsLine !== undefined) testLines.push({ phase: p, line: keptTestsLine });
      stageNotes.push({ phase: p, ok: true, summary: summary === "" ? "(this phase finished before the build was interrupted; its note was not kept)" : summary });
      oneLiners.push(`phase ${String(p)}: ${firstBullet(summary)}`);
      phaseRecords.push({ phase: p, ok: true, retriedTurns: 0, problems: [] });
    }
    if (turnResume !== undefined) {
      const k = buildResume.lastFinishedPhase;
      const kept = `phases 1 to ${String(k)} and ${String(turnResume.completed.length)} finished turn(s) of phase ${String(k + 1)} were kept, and nothing was reset.`;
      const unfinished = turnResume.unfinished;
      if (unfinished === null) {
        warnings.push(`The build was carried on after every turn of phase ${String(k + 1)} had finished: ${kept}`);
      } else {
        const reopened = unfinished.reopen !== null;
        const cutOff = turnResume.cutOff;
        const counted =
          cutOff === undefined
            ? ""
            : cutOff.acceptedByPerson
              ? ` ${String(cutOff.commits.length)} commit(s) since the turn first started are counted as its work.`
              : ` ${String(cutOff.commits.length)} commit(s) since the turn first started are counted as its work: OSA's record of where each attempt stopped shows they are the turn's own.`;
        if (cutOff?.acceptedByPerson === true) {
          const accepted = await commitSummaries(opts.repoDir, cutOff.unproven);
          const list = accepted.map((c) => `${c.id} ${c.subject}`).join("; ");
          warnings.push(
            `A person accepted ${String(accepted.length)} commit(s) as the work of the cut-off turn ${String(unfinished.slotIndex + 1)} of phase ${String(k + 1)}, because OSA could not show they were its own (${cutOff.why ?? "unproven"}): ${list}. ` +
              `They were accepted by naming HEAD ${cutOff.unproven.at(-1) ?? cutOff.head}; the turn's record, checks and reviewer diff start at ${cutOff.base}.`,
          );
          await events.emit("build_turn_commits_accepted", { phase: k + 1, slot_index: unfinished.slotIndex, accepted_by: "person", head: cutOff.unproven.at(-1) ?? cutOff.head, base: cutOff.base, commits: [...cutOff.unproven], why: cutOff.why });
        }
        const reason = reopened ? unfinished.cutOffReason : (unfinished.notReopenedReason ?? "the turn had not started");
        warnings.push(
          `The build was carried on at turn ${String(unfinished.slotIndex + 1)} of phase ${String(k + 1)}: ${kept}${counted} ` +
            (reopened ? "The unfinished turn reopened its earlier conversation." : `The unfinished turn ran in a new session: ${reason}.`),
        );
        await events.emit("build_turn_resumed", { phase: k + 1, slot_index: unfinished.slotIndex, reopened, reason });
      }
    } else {
      warnings.push(
        buildResume.kind === "finished"
          ? `The build was carried on after it had finished all ${String(carried.spec.totalPhases)} phases: only the final check and the summary were still to do.`
          : `The build was carried on from phase ${String(buildResume.startingPhase)}: phases 1 to ${String(buildResume.lastFinishedPhase)} were already finished and kept.${buildResume.foldedCommits > 0 ? ` ${String(buildResume.foldedCommits)} commit(s) from the interrupted attempt were folded back into the working tree so the reviewer still sees that work.` : ""}`,
      );
    }
  }

  // A finished build's completion marker, already committed, would stop the driver before phase 1: before the first phase is dispatched (a new build, or one
  // carried on with no phase finished) it is moved aside and kept in docs/previous-builds. Once any phase has finished, a marker is not a leftover.
  // A turn-level resume already started this phase (the marker was dealt with then), and a marker its cut-off turn wrote must not be moved.
  if (buildResume === null || (buildResume.kind === "drive" && buildResume.lastFinishedPhase === 0 && turnResume === undefined)) {
    try {
      const marker = await archiveStaleBuildMarker({ repoDir: opts.repoDir, markerRel: "BUILD_COMPLETE.md", runId });
      if (marker.kind === "archived") {
        await events.emit("stale_build_marker_archived", { from: marker.from, to: marker.to });
        warnings.push(`An earlier build had left "${marker.from}" in the repository; it was moved to "${marker.to}" (and committed) so this build could start.`);
      }
    } catch (err) {
      warnings.push(`An earlier build's completion marker could not be moved aside (${err instanceof Error ? err.message : String(err)}); the build may stop at the start.`);
    }
  }

  const driveConfig = DriveConfig.parse({
    ...sharedDriveSettings,
    driver_run_id: randomUUID(),
    starting_phase: buildResume?.kind === "drive" ? buildResume.startingPhase : 1,
    starting_spec_path: buildResume?.kind === "drive" ? buildResume.startingSpecPath : carried.spec.specPath,
  });

  const hooks: DrivePhaseHooks = {
    beforePhase: async (ctx) => {
      acct.setPhase(ctx.phase);
      void measurements.startPhase(ctx.phase, ctx.runConfig.run_id, turnResume?.phase === ctx.phase);
      await assertPrdUnchanged(opts.repoDir, runId, `before phase ${String(ctx.phase)}`, events, pinned);
    },
    afterPhase: async (ctx, result) => {
      void measurements.phaseDispatchEnded(ctx.phase, ctx.runConfig.run_id, result.ok, result.exitCode);
      try {
        // A tampered PRD is a hard failure -- but step 14 still reports the phase first, so the person is told.
        let violation: unknown = null;
        try {
          await assertPrdUnchanged(opts.repoDir, runId, `after phase ${String(ctx.phase)}`, events, pinned);
        } catch (err) {
          violation = err;
        }
        if (testPin !== null) await reportTestCommandDrift(opts.repoDir, testPin, config, events, warnings, ctx.phase);
        // A phase built in parts that STOPPED is not finished: step 14 would commit a handoff and move HEAD past the base its parts were made from (or past
        // the merge), which blocks the carry-on. Nothing is lost: the handoff is for the next phase, and this phase is carried on first.
        if (!result.ok && stoppedInParts.has(ctx.phase)) {
          const why = result.stopReason ?? (result.problems.length > 0 ? result.problems.join(" ") : "it did not finish");
          stageNotes.push({ phase: ctx.phase, ok: false, summary: `Phase ${String(ctx.phase)} was built in parts and stopped: ${why} Its hand-over note was not written, because the phase is not finished; a build carried on from here picks the phase up again.` });
          phaseRecords.push({ phase: ctx.phase, ok: false, retriedTurns: result.turns.filter((t) => t.retried).length, problems: [...result.problems] });
          await acct.emit(events, ctx.phase);
          acct.setPhase(null);
          if (violation !== null) throw violation;
          return;
        }
        let nextSpecText = "";
        try {
          nextSpecText = await readFile(repoRelToAbs(opts.repoDir, nextPhaseSpecPath(ctx.specPath, ctx.phase, false)), "utf8");
        } catch {
          // final phase, or the reviewer wrote no next spec: query by the PRD alone
        }
        const indexContext = await indexContextFor(`${outcome.prd.tldr.join(" ")} ${nextSpecText}`);
        const combined = combinedPhases.get(ctx.phase);
        const s14 = await runStep14({
          indexContext,
          repoDir: opts.repoDir,
          runId,
          phaseRunId: combined?.runId ?? ctx.runConfig.run_id,
          ...(combined !== undefined ? { combine: combined.base } : {}),
          phase: ctx.phase,
          isFinalPhase: ctx.isFinalPhase,
          result,
          prd: outcome.prd,
          config,
          textCall,
          events,
          trim: trimDeps,
          earlier: oneLiners,
          ...(opts.assumptionCorrections !== undefined ? { assumptionCorrections: opts.assumptionCorrections } : {}),
          ...(violation !== null ? { extraProblems: [PRD_CHANGED_PLAIN] } : {}),
          testsMode,
        });
        if (s14.testsLine !== null) testLines.push({ phase: ctx.phase, line: s14.testsLine });
        stageNotes.push({ phase: ctx.phase, ok: result.ok, summary: s14.summary });
        phaseRecords.push({ phase: ctx.phase, ok: result.ok, retriedTurns: result.turns.filter((t) => t.retried).length, problems: [...result.problems] });
        oneLiners.push(`phase ${String(ctx.phase)}: ${firstBullet(s14.summary)}`);
        await acct.emit(events, ctx.phase);
        acct.setPhase(null);
        if (violation !== null) throw violation;
      } finally {
        await closePhaseMeasurements(opts.repoDir, runId, measurements, ctx.phase, ctx.runConfig.run_id);
      }
    },
  };

  const specCheck = await buildPhaseSpecCheck({
    repoDir: opts.repoDir,
    specPath: carried.spec.specPath,
    contextPath: carried.spec.contextPath,
    criteriaCount: outcome.prd.acceptanceCriteria.length,
    totalPhases: carried.spec.totalPhases,
    onSpecSize: (phase, bytes) => void measurements.recordSpecSize(phase, bytes),
  });
  if (specCheck === null) {
    warnings.push("This run's context has no acceptance-criteria mapping (it started before OSA checked it), so later phase specs are not checked.");
  }

  const carriedOn = opts.resumeBuild === true;
  const recordedStop = carriedOn ? await recordedRiskStop(opts.repoDir, runId) : null;
  if (carriedOn && opts.acceptLightRisk === true && recordedStop === null) {
    warnings.push("accept_light_risk was not used: no risky-area stop is recorded for this run, so nothing was acknowledged.");
  }
  // A check runs for every light phase; a carried-on build's resumed light phase is checked even when the rest of the build is full.
  const riskInner =
    (processLevel === "light" || carriedFrom === "light") && processRecord !== null
      ? buildLightRiskCheck({ repoDir: opts.repoDir, riskyPaths: config.process.riskyPaths, declaredPaths: processRecord.declared_paths ?? [], acknowledgedPaths: new Set() })
      : null;
  const riskCheck: PhaseRiskCheck | null =
    riskInner === null
      ? null
      : guardedRiskCheck({
          inner: riskInner,
          repoDir: opts.repoDir,
          runId,
          stop: recordedStop,
          accept: carriedOn && opts.acceptLightRisk === true,
          skipStopPhase: carriedFrom === "light",
          by: opts.acceptLightRiskBy ?? "flag",
        });

  // SW5 (step 10): with build.parallel.enabled, every phase is decided before it is dispatched. A phase the rules allow is built in parts; any other
  // phase runs exactly as before, and one warning gives the reason. With the setting off none of this is installed.
  const parallelEnabled = config.build.parallel.enabled;
  const combinedPhases = new Map<number, { readonly base: CombineBase; readonly runId: string }>();
  // The phases of this run decided to be built in parts, or already built so, that STOPPED: step 14 does not run for them (see afterPhase).
  const stoppedInParts = new Set<number>();
  const stopInParts = (phase: number, reason: string): RunResult => {
    stoppedInParts.add(phase);
    return { ok: false, exitCode: ExitCode.RUN_HALTED, turns: [], halt: null, problems: [reason], warnings: [], stopReason: reason };
  };
  // One warning per run for a refusal: the startup refusal already named it, otherwise the first refused phase does.
  let parallelReasonWarned = parallelStartup !== null;
  const sequentialDispatch = deps.drive?.runDispatchFn ?? runDispatch;
  const gateForPhases: ParallelGateCheck = parallelGate ?? { allowed: false, reason: GATE_NOT_PASSED };
  const builderSlots = parallelEnabled ? builderSlotsFor(config, seatPlan) : 0;
  const worktreeRootOf = (record: boolean): Promise<RootResolution> =>
    resolveWorktreeRoot({ repoDir: opts.repoDir, runId, ...(config.build.parallel.worktreeRoot !== undefined ? { configuredRoot: config.build.parallel.worktreeRoot } : {}), record }).catch((err: unknown) => ({
      ok: false as const,
      reason: err instanceof Error ? err.message : String(err),
    }));
  const dispatchPhase = async (runConfig: RunConfig, phaseDeps?: RunDispatchDeps): Promise<RunResult> => {
    const phase = runConfig.phase;
    const inParts = await phaseIsInParts(opts.repoDir, runId, phase).catch(() => true);
    const root = await worktreeRootOf(false);
    const decision: ParallelDecision = decideParallel({
      phase,
      setting: parallelEnabled,
      maxParts: config.build.parallel.maxParts,
      gate: gateForPhases,
      light: processLevel === "light" || carriedFrom === "light",
      startedSequentially: inParts ? false : await phaseStartedSequentially(opts.repoDir, runId, phase, phaseDeps?.turnResume),
      freeSlots: builderSlots,
      specMd: await readFile(repoRelToAbs(opts.repoDir, runConfig.spec_path), "utf8").catch(() => ""),
      submodules: await repositoryHasSubmodules(opts.repoDir).catch(() => true),
      worktreeRoot: root.ok ? { ok: true } : { ok: false, reason: root.reason },
      suiteGate: suiteGate !== null,
      tokenCap: config.providers.maxRunTokens !== undefined,
    });
    await events.emit("parallel_decided", { phase, parallel: decision.parallel, reason: decision.parallel ? null : decision.reason });
    if (!decision.parallel) {
      if (inParts) return stopInParts(phase, `Phase ${String(phase)} was built in parts, so it cannot go on one part at a time: ${decision.reason}`);
      if (!parallelReasonWarned) {
        parallelReasonWarned = true;
        warnings.push(`Parallel parts were not used for phase ${String(phase)}: ${decision.reason}`);
      }
      return sequentialDispatch(runConfig, phaseDeps);
    }
    // A decision to build in parts already checked the worktree root and the suite gate: this can only stop a phase that is in parts, never send it
    // one part at a time.
    const recorded = await worktreeRootOf(true);
    if (!recorded.ok || suiteGate === null) {
      return stopInParts(phase, `Phase ${String(phase)} cannot be built in parts: the worktree root or the test-suite gate is not available, so the build stops with every part kept.`);
    }
    for (const w of recorded.warnings) if (!warnings.includes(w)) warnings.push(w);
    const base: RunDispatchDeps = phaseDeps ?? {};
    const { suiteGate: _suite, scheduler: _sched, maxRunTokens: _cap, fallback: _fallback, partLabel: _label, turnResume: _resume, combineSeed: _seed, extraWriterProviders: _writers, specCheck: _spec, riskCheck: _risk, ...partDeps } = base;
    const { suiteGate: _reviewSuite, combineSeed: _reviewSeed, extraWriterProviders: _reviewWriters, turnResume: _reviewResume, ...reviewDeps } = base;
    const built = await runParallelPhase(
      {
        repoDir: opts.repoDir,
        osaRunId: runId,
        runConfig,
        parts: decision.parts,
        worktreeRoot: recorded.root,
        limits,
        fallback: config.providers.fallback,
        ...(config.build.parallel.installCommand !== undefined ? { installCommand: config.build.parallel.installCommand } : {}),
        partDeps,
        review: { suiteGate, dispatchDeps: reviewDeps },
        events,
      },
      { onCombined: (combine, combineRunId) => combinedPhases.set(phase, { base: combine, runId: combineRunId }) },
    );
    if (!built.ok) stoppedInParts.add(phase);
    return built;
  };

  let driven: Awaited<ReturnType<typeof runDrive>>;
  try {
    driven =
      buildResume?.kind === "finished"
        ? { ok: true, exitCode: ExitCode.OK, finalStateId: "D3_BUILD_COMPLETE_PRESENT", phases: [], problems: [], warnings: [], pausedAfterPhase: null }
        : await runDrive(driveConfig, {
            ...(deps.drive ?? {}),
            ...(parallelEnabled ? { runDispatchFn: dispatchPhase } : {}),
            ...(suiteGate !== null ? { suiteGate } : {}),
            ...(specCheck !== null ? { specCheck } : {}),
            ...(riskCheck !== null ? { riskCheck } : {}),
            scheduler,
            fallback: config.providers.fallback,
            ...(config.providers.maxRunTokens !== undefined ? { maxRunTokens: config.providers.maxRunTokens } : {}),
            ...(carriedFrom === "light" ? { resumedPhaseProcessLevel: "light" as const } : {}),
            runProcessFn: accountedRunProcess(deps.drive?.runProcessFn ?? runProcess, acct),
            hooks,
            ...(turnResume !== undefined ? { turnResume } : {}),
          });
  } finally {
    // The semantic index (when index.engine is "cbm") holds a child process; it never outlives the build.
    await searcher.close();
    await syncMeasurementTurns(opts.repoDir, runId, measurements);
  }
  warnings.push(...driven.warnings);
  if (suiteGate !== null) warnings.push(...suiteGate.warnings);
  void measurements.endStage("build", driven.ok ? "ok" : "stopped");

  // ---- application check: only a build that finished can be exercised; unmet criteria FAIL the run ----
  let application: ApplicationVerdict | null = null;
  if (driven.pausedAfterPhase !== null) {
    await events.emit("build_paused", { phase: driven.pausedAfterPhase, totalPhases: carried.spec.totalPhases });
  }
  if (driven.ok && driven.pausedAfterPhase === null && config.agents.application) {
    const canExecute = deps.canExecute ?? defaultCanExecute;
    const provider = chooseApplicationProvider(config.agents, config.providers.pair, canExecute);
    void measurements.startStage("application");
    application = await runApplicationAgent({
      repoDir: opts.repoDir,
      prd: outcome.prd,
      specMarkdown: await readFile(specAbs, "utf8"),
      prdPath,
      specPath: carried.spec.specPath,
      contextPath: carried.spec.contextPath,
      provider,
      textCall,
      events,
      timeoutMs: agentTimeout,
      modelOverride: config.agents.applicationModel ?? modelFor(config, provider, 1),
      ...(deps.sandboxFactory !== undefined ? { sandboxFactory: deps.sandboxFactory } : {}),
    });
    const appDir = await writeApplicationReport(opts.repoDir, runId, application);
    await commitPaths(opts.repoDir, `chore: application check for OSA run ${runId}`, [appDir]);
    void measurements.endStage("application", "ok");
  } else if (driven.ok && driven.pausedAfterPhase === null) {
    warnings.push("The application check is switched off (agents.application is false): nobody ran the finished project against the acceptance criteria.");
  }
  const applicationFailed = application !== null && !application.passed;

  // The spec's decisions are engineering text: rewrite the ones that matter to the person in plain words, and keep the raw
  // list for the summary's "For engineers" section only.
  const rawDecisions = [
    ...carried.spec.specAssumptions,
    ...(architecture !== null ? [`Architecture: ${architecture.chosen === "planned" ? "kept the original plan" : `switched to "${architecture.chosen}"`} after an independent review -- ${architecture.why}`] : []),
  ];
  void measurements.startStage("summary");
  const plain = await plainChoices({
    decisions: rawDecisions,
    textCall,
    provider: planner,
    cwd: opts.repoDir,
    timeoutMs: agentTimeout,
    modelOverride: plannerSeatOf(config).model,
  });

  await acct.emit(events, null);
  const tb = acct.breakdown(null);
  const summaryPath = await writeRunSummary(opts.repoDir, runId, {
    prd: outcome.prd,
    outcome: driven.ok && driven.pausedAfterPhase === null && !applicationFailed ? "finished" : "stopped",
    stoppedBecause: driven.pausedAfterPhase !== null ? `The build paused after phase ${String(driven.pausedAfterPhase)}.` : !driven.ok ? plainStop(driven.problems, driven.exitCode, driven.stopReason) : applicationFailed ? "The finished project did not pass the final check against the requirements." : null,
    stages: stageNotes,
    testLines,
    ...(testsMode === "legacy" ? { testsLegacy: true } : {}),
    lockedRiskyAssumptions: outcome.prd.assumptions.filter((a) => a.risk === "risky").map((a) => a.text),
    ...(opts.acceptRisky === true ? { lockedDefaultedAssumptions: outcome.prd.assumptions.filter((a) => a.risk === "defaulted").map((a) => a.text) } : {}),
    specDecisions: plain.rewritten ? plain.bullets : [`${String(rawDecisions.length)} technical decision(s) were made while writing the spec; they are listed under "For engineers" at the end.`],
    research: { ...researchSummary, degradedCheck: carried.research.degradedCheck },
    warnings,
    technicalDetail: [...driven.problems, ...rawDecisions.map((d) => `decision: ${d}`), `tokens (estimated): ${String(tb.total)} total -- ${TOKEN_CATEGORIES.map((c) => `${c} ${String(Math.round(tb.shares[c] * 100))}%`).join(", ")}`],
    ...(application !== null ? { applicationNotes: applicationNotes(application) } : {}),
  }, stoppedInParts.size > 0 ? ".osa/runs" : "runs");
  // A build that stopped with a phase built in parts keeps its summary under .osa/ and commits nothing: a commit would move HEAD past the base or the merge
  // the carry-on looks for, and a loose file would count as work left behind. The carry-on writes and commits the summary in the usual place when it ends.
  if (stoppedInParts.size === 0) await commitPaths(opts.repoDir, `chore: run summary for OSA run ${runId}`, [summaryPath]);
  void measurements.endStage("summary", "ok");
  await assertPrdUnchanged(opts.repoDir, runId, "end of run", events, pinned);

  // A deliberate pause is not an outcome: recording it as "stopped" would put a planned stop into the project and global memory as a failure.
  if (driven.pausedAfterPhase === null) await recordMemory({
    outcome: driven.ok && !applicationFailed ? "finished" : "stopped",
    stoppedBecause: driven.pausedAfterPhase !== null ? `The build paused after phase ${String(driven.pausedAfterPhase)}.` : !driven.ok ? plainStop(driven.problems, driven.exitCode, driven.stopReason) : applicationFailed ? "The finished project did not pass the final check." : null,
    application,
  });

  const exitCode = !driven.ok ? driven.exitCode : applicationFailed ? ExitCode.APPLICATION_CHECK_FAILED : ExitCode.OK;
  return {
    ...base,
    generated_at: new Date().toISOString(),
    ok: driven.ok && driven.pausedAfterPhase === null && !applicationFailed,
    exit_code: exitCode,
    stage: !driven.ok || driven.pausedAfterPhase !== null ? "build" : applicationFailed ? "verify" : "done",
    spec_gate: { spec_gate_sha256: specGateRecord.spec_gate_sha256, prd_sha256: specGateRecord.prd_sha256 },
    acceptedAssumptions: opts.acceptedAssumptions ?? [],
    assumptionCorrections: opts.assumptionCorrections ?? [],
    tldr: tldrLines,
    build: { ok: driven.ok, exit_code: driven.exitCode, phases_run: new Set(driven.phases.map((p) => p.dispatched_run_id).filter((id): id is string => id !== null)).size, final_state: driven.finalStateId },
    paused_after_phase: driven.pausedAfterPhase,
    agents: {
      architecture,
      implications,
      application:
        application === null
          ? null
          : { passed: application.passed, met: application.results.filter((r) => r.status === "met").length, unmet: application.unmet.length, could_not_run: application.couldNotRun },
    },
    summary_path: summaryPath,
    warnings,
    problems: !driven.ok ? driven.problems : applicationFailed ? applicationNotes(application as ApplicationVerdict) : [],
  };
}

/** First bullet of a summary's "What was built" section, trimmed, for one-line phase recaps. Pure. */
export function firstBullet(summary: string): string {
  const m = summary.match(/^##\s+What was built\s*\r?\n+\s*(?:[-*]\s*)?(.+)$/m);
  return (m?.[1] ?? "see the stage summary").trim().slice(0, 200);
}

/**
 * The one line that says parallel parts are not used, and why. Given with `build.parallel.enabled` only when parallel parts are refused: never when they
 * are allowed for the run, so no line claims a feature is unavailable when it is in use.
 */
export function sequentialBuildWarning(reason: string): string {
  return `Parallel parts are not used in this build, so it runs one phase at a time: ${reason}.`;
}

/** The line for a build whose parallel-parts gate has not been passed (the common refusal, and the one the existing tests name). */
export const SEQUENTIAL_BUILD_WARNING = sequentialBuildWarning(GATE_NOT_PASSED);

const LIGHT_NO_PATHS_WARNING = "This light build declares no paths, so the first phase that changes any file will stop for the person at the risky-area check.";

/**
 * A plain-language reason for a stopped build, chosen by what KIND of failure it was (the exit code), never by pasting
 * the raw error: paths, JSON fragments and stack text belong in the summary's "For engineers" section. A stop that carries its own
 * `stopReason` (the token cap) is shown as that reason instead. Pure.
 */
export function plainStop(_problems: readonly string[], exitCode: number, stopReason?: string): string {
  if (stopReason !== undefined) return stopReason;
  switch (exitCode) {
    case ExitCode.PREFLIGHT_FAILED:
      return "One of the AI tools needed for the build was not ready (missing, out of date, or not signed in), so nothing could be built.";
    case ExitCode.RELAY_SCHEMA_INVALID:
      return "One AI tool's hand-over note to the next could not be read, so the build was stopped rather than carry on from a possibly wrong state.";
    case ExitCode.ISOLATION_LEAK:
      return "One AI tool passed along its private reasoning instead of just its results, which the build forbids, so it was stopped.";
    case ExitCode.TESTS_NOT_PASSED:
      return "The project's tests did not pass for a finished stage, even after one fix attempt, so the build stopped with its tests unverified. All work is kept and the build can be carried on.";
    case ExitCode.LIGHT_RISK_STOP:
      return "This build runs light, and a file changed in a risky area or outside the paths its intake declared, so the stage was not accepted and the build stopped. All work is kept. Carry the build on from osa_build with level full, or with accept_light_risk to accept those paths.";
    case ExitCode.AC_MAPPING_INCOMPLETE:
      return "The next stage's plan did not cover every acceptance criterion, even after one corrective attempt, so the build stopped. All work is kept and the build can be carried on once the plan is fixed.";
    case ExitCode.CONTINUITY_FAILED:
      return "The second AI tool could not confirm that the first one's work had been carried on correctly, even after a second try.";
    case ExitCode.BOUNDARY_VIOLATION:
      return "A change broke one of the project's hard safety rules, so the build was stopped.";
    case ExitCode.LOCK_HELD:
      return "Another build was already running in this folder.";
    case ExitCode.TURN_TIMEOUT:
      return "An AI tool took too long on a step and was stopped.";
    case ExitCode.RUN_HALTED:
      return "One of the AI tools stopped the build on purpose and said it should not continue.";
    case ExitCode.LOOPR_ARTIFACT_BYPASSED:
      return "An AI tool did not actually read the plan it was given, or did not produce the next plan, so the stage was rejected.";
    case ExitCode.DRIVER_HALTED_AMBIGUOUS:
    case ExitCode.DRIVER_HALTED_INCOHERENT:
      return "After a stage finished, the project folder was in a state the build could not interpret, so it stopped instead of guessing.";
    case ExitCode.DRIVER_HALTED_MAX_PHASES:
      return "The build used up its allowed number of stages without finishing.";
    case ExitCode.DRIVER_START_INCOHERENT:
      return "This folder already looks like a finished build, so a new one was not started on top of it.";
    default:
      return "The build stopped before it was finished.";
  }
}

/** Plain-language rendering of an {@link OsaRunReport}. */
export function renderOsaRunReport(report: OsaRunReport): string {
  const lines: string[] = [];
  const state =
    report.lock === "locked"
      ? "locked"
      : report.lock === "cancelled"
        ? "cancelled at the lock"
        : report.lock === "refused"
          ? "stopped at the lock (risky assumptions need a human)"
          : "not started";
  lines.push(`osa run -- ${report.ok ? "OK" : "STOPPED"} (${state}, run ${report.run_id})`);
  if (report.prd_path !== null) lines.push(`PRD: ${report.prd_path}${report.prd_sha256 !== null ? ` (sha256 ${report.prd_sha256.slice(0, 12)}...)` : ""}`);
  lines.push(`Assumptions: ${String(report.assumptions.risky)} risky, ${String(report.assumptions.safe)} safe${report.assumptions.defaulted > 0 ? `, ${String(report.assumptions.defaulted)} defaulted` : ""}`);
  if (report.research !== null) {
    const r = report.research;
    lines.push(
      r.skipped
        ? "Research: skipped (disabled in the configuration)"
        : `Research: ${String(r.items)} topic(s) investigated, ${String(r.docSources)} documentation source(s), ${String(r.papers)} academic paper(s), ${String(r.repos)} prior-art repo(s)${r.crossChecked ? ", independently checked by a second AI" : ", NOT independently checked"}`,
    );
  }
  if (report.review !== undefined) lines.push(`Review: ${report.review.text}`);
  if (report.spec !== null) lines.push(`Spec: ${report.spec.spec_path} (${String(report.spec.total_phases)} build phase(s) planned, ${String(report.spec.assumptions)} spec decision(s) logged)`);
  if (report.agents?.architecture != null) {
    const a = report.agents.architecture;
    lines.push(`Architecture: ${a.chosen === "planned" ? "kept the original plan" : `switched to "${a.chosen}"`} after an independent review by ${a.provider}`);
  }
  if (report.agents?.implications != null) {
    const m = report.agents.implications;
    lines.push(`Spec review: ${String(m.acceptanceAdded)} extra requirement(s) and ${String(m.outOfScopeAdded)} out-of-scope line(s) added to the spec`);
  }
  if (report.build !== null) lines.push(`Build: ${report.build.ok ? "finished" : "STOPPED"} after ${String(report.build.phases_run)} phase(s) (${report.build.final_state})`);
  if (report.agents?.application != null) {
    const a = report.agents.application;
    lines.push(a.could_not_run !== null ? `Final check: COULD NOT RUN (${a.could_not_run})` : a.passed ? `Final check: passed (${String(a.met)} requirement(s) seen working)` : `Final check: FAILED (${String(a.unmet)} requirement(s) not met)`);
  }
  if (report.summary_path !== null) lines.push(`Summary for you: ${report.summary_path}`);
  if (report.warnings.length > 0) lines.push("", "Warnings:", ...report.warnings.map((w) => `  - ${w}`));
  if (report.problems.length > 0) lines.push("", "Problems:", ...report.problems.map((p) => `  - ${p}`));
  return lines.join("\n") + "\n";
}
