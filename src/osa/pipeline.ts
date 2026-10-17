// The `osa "<prompt>"` pipeline. Stages run in a fixed order; the lock is the only human touchpoint:
//
//   intake -> [lock] -> commit locked artifacts -> (spec -> build -> verify -> summarise: later workstreams)
//
// Every collaborator that touches the outside world (model calls, terminal, clock) is injected, so the
// whole pipeline is testable with fakes and no provider CLI.

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { ExitCode, UsageError } from "../domain/errors.ts";
import type { BabyPrd } from "../domain/intake.ts";
import type { OsaConfig } from "../domain/osa-config.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { makeTextCall } from "../dispatch/text-call.ts";
import { commitPaths, revParse } from "../verify/git.ts";
import { loadOsaConfig } from "../util/config-file.ts";
import { repoRelToAbs } from "../util/paths.ts";
import { renderBabyPrd } from "./baby-prd.ts";
import { FileEventSink } from "./events.ts";
import type { EventSink } from "./events.ts";
import { runIntake } from "./intake.ts";
import type { IntakeFile } from "./intake.ts";
import { assertPrdUnchanged, exitCodeForLockOutcome, lockBabyPrd } from "./lock.ts";
import type { LockIO, LockOutcome } from "./lock.ts";
import { makeTerminalLockIO } from "./terminal.ts";
import { runResearchStage } from "../research/stage.ts";
import type { ResearchStageInput, ResearchStageResult } from "../research/stage.ts";
import { runSpecStage, specDirRel } from "./spec.ts";
import type { SpecStageResult } from "./spec.ts";

/** Flags of `osa "<prompt>"`. */
export interface OsaCommandOptions {
  readonly prompt: string;
  /** `--file`: paths (absolute or relative to `repoDir`) inlined into intake. */
  readonly files: readonly string[];
  readonly repoDir: string;
  /** `--yes`: unattended; auto-lock only with zero risky assumptions. */
  readonly yes: boolean;
  readonly json: boolean;
}

/** Collaborators; every field defaults to the real thing. */
export interface OsaDeps {
  readonly textCall?: TextCall;
  readonly io?: LockIO;
  readonly events?: EventSink;
  /** Whether a human can answer the lock prompt. Default: both stdin and stdout are TTYs. */
  readonly interactive?: boolean;
  readonly runId?: string;
  /** Project memory block for intake (WS8). */
  readonly readMemory?: (repoDir: string) => Promise<string | null>;
  /** Config override (tests); default: loaded from `osa.config.json`. */
  readonly config?: OsaConfig;
  /** Test seams for the research stage (fake HTTP, limiter, environment, capability table). */
  readonly research?: Partial<Pick<ResearchStageInput, "http" | "arxivLimiter" | "env" | "hasWebSearch" | "nowIso">>;
}

/** How far the pipeline got. */
export type OsaStage = "intake" | "lock" | "research" | "spec" | "done";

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
  readonly assumptions: { readonly risky: number; readonly safe: number };
  /** Research summary, `null` until the research stage has run. */
  readonly research: { readonly skipped: boolean; readonly items: number; readonly docSources: number; readonly papers: number; readonly repos: number; readonly crossChecked: boolean } | null;
  /** Spec artifacts, `null` until the spec stage has run. */
  readonly spec: { readonly spec_path: string; readonly context_path: string; readonly total_phases: number; readonly assumptions: number } | null;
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

function counts(prd: BabyPrd): { risky: number; safe: number } {
  const risky = prd.assumptions.filter((a) => a.risk === "risky").length;
  return { risky, safe: prd.assumptions.length - risky };
}

function lockLabel(outcome: LockOutcome): OsaRunReport["lock"] {
  return outcome.kind;
}

/**
 * Runs intake and the lock (and, in later workstreams, everything after). Returns a report; a modelled
 * stop (cancel, refused auto-lock) is a normal return with a non-zero `exit_code`, while a broken
 * invariant (provider failure at intake, PRD tampering) throws a `MultiLooprError`.
 */
export async function runOsaCommand(opts: OsaCommandOptions, deps: OsaDeps = {}): Promise<OsaRunReport> {
  const runId = deps.runId ?? randomUUID();
  const loaded = deps.config === undefined ? await loadOsaConfig(opts.repoDir) : { config: deps.config, source: null, warnings: [] as string[] };
  const config = loaded.config;
  const events: EventSink = deps.events ?? new FileEventSink(opts.repoDir, runId);
  const warnings: string[] = [...loaded.warnings];
  const interactive = deps.interactive ?? (process.stdin.isTTY && process.stdout.isTTY);

  if (!opts.yes && !interactive) {
    throw new UsageError(
      "osa needs an interactive terminal to confirm the lock. Re-run in a terminal, or pass --yes for an " +
        "unattended run (it locks automatically only when there are no risky assumptions).",
    );
  }
  try {
    await revParse(opts.repoDir, "HEAD");
  } catch {
    throw new UsageError(
      `"${opts.repoDir}" is not a git repository with at least one commit. osa builds inside git (it verifies every ` +
        "phase through git history): run `git init` and make an initial commit, then try again.",
      { repoDir: opts.repoDir },
    );
  }

  await events.emit("run_started", { prompt_chars: opts.prompt.length, files: opts.files.length, unattended: opts.yes });
  await events.emit("config_loaded", { source: loaded.source, warnings: loaded.warnings });

  const textCall = deps.textCall ?? makeTextCall({ events, ...(config.providers.modelOverrides !== undefined ? { modelOverrides: config.providers.modelOverrides } : {}) });
  const files = await readAttachments(opts.repoDir, opts.files);
  const memory = config.memory.enabled && deps.readMemory !== undefined ? await deps.readMemory(opts.repoDir) : null;

  // ---- intake ----
  const { prd } = await runIntake(
    { prompt: opts.prompt, files, memory, maxItems: config.research.maxItems },
    { textCall, provider: config.providers.pair[0], cwd: opts.repoDir, timeoutMs: config.providers.textTimeoutMs, events },
  );
  const prdPath = babyPrdRelPath(runId);
  const prdAbs = repoRelToAbs(opts.repoDir, prdPath);
  await mkdir(dirname(prdAbs), { recursive: true });
  await writeFile(prdAbs, renderBabyPrd(prd), "utf8");

  // ---- lock ----
  const outcome = await lockBabyPrd({
    repoDir: opts.repoDir,
    runId,
    prdPath,
    io: deps.io ?? makeTerminalLockIO(opts.repoDir),
    events,
    unattended: opts.yes,
    autoLockWhenNoRisky: config.intake.autoLockWhenNoRisky,
  });

  if (outcome.kind !== "locked") {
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
      warnings,
      problems: outcome.kind === "refused" ? [outcome.message] : ["Cancelled at the lock; nothing was run."],
    };
  }

  // The harness hashes artifacts_read at head_before, so the locked PRD must be committed before dispatch.
  await commitPaths(opts.repoDir, `chore: lock baby PRD for OSA run ${runId} (multi-loopr)`, [prdPath]);

  // ---- research (unattended from here on; the locked PRD is re-verified between every stage) ----
  await assertPrdUnchanged(opts.repoDir, runId, "before research", events);
  const research: ResearchStageResult = await runResearchStage({
    repoDir: opts.repoDir,
    runId,
    prd: outcome.prd,
    config,
    textCall,
    events,
    ...(deps.research ?? {}),
  });
  warnings.push(...research.warnings);
  await assertPrdUnchanged(opts.repoDir, runId, "after research", events);

  // ---- spec ----
  const spec: SpecStageResult = await runSpecStage({
    repoDir: opts.repoDir,
    runId,
    prdMarkdown: await readFile(prdAbs, "utf8"),
    reportMarkdown: research.reportMd,
    docs: research.docs,
    flaggedClaims: (research.crosscheck?.flagged ?? []).map((c) => c.claim),
    config,
    textCall,
    events,
  });
  await commitPaths(opts.repoDir, `chore: spec for OSA run ${runId} (multi-loopr)`, [specDirRel(runId)]);
  await assertPrdUnchanged(opts.repoDir, runId, "after spec", events);

  return {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    run_id: runId,
    ok: true,
    exit_code: ExitCode.OK,
    stage: "spec",
    lock: "locked",
    prd_path: prdPath,
    prd_sha256: outcome.record.sha256,
    assumptions: counts(outcome.prd),
    research: {
      skipped: research.skipped,
      items: research.outcomes.length,
      docSources: research.docs.sources.length,
      papers: research.academic?.papers.length ?? 0,
      repos: research.priorArt?.repos.length ?? 0,
      crossChecked: research.crosscheck !== null,
    },
    spec: { spec_path: spec.specPath, context_path: spec.contextPath, total_phases: spec.totalPhases, assumptions: spec.specAssumptions.length },
    warnings,
    problems: [],
  };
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
  lines.push(`Assumptions: ${String(report.assumptions.risky)} risky, ${String(report.assumptions.safe)} safe`);
  if (report.research !== null) {
    const r = report.research;
    lines.push(
      r.skipped
        ? "Research: skipped (disabled in the configuration)"
        : `Research: ${String(r.items)} topic(s) investigated, ${String(r.docSources)} documentation source(s), ${String(r.papers)} academic paper(s), ${String(r.repos)} prior-art repo(s)${r.crossChecked ? ", independently checked by a second AI" : ", NOT independently checked"}`,
    );
  }
  if (report.spec !== null) lines.push(`Spec: ${report.spec.spec_path} (${String(report.spec.total_phases)} build phase(s) planned, ${String(report.spec.assumptions)} spec decision(s) logged)`);
  if (report.warnings.length > 0) lines.push("", "Warnings:", ...report.warnings.map((w) => `  - ${w}`));
  if (report.problems.length > 0) lines.push("", "Problems:", ...report.problems.map((p) => `  - ${p}`));
  return lines.join("\n") + "\n";
}
