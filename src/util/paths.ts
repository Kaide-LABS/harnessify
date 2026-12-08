// Implements PHASE_1_SPEC.md §6.3
//
// Repo-relative POSIX path helpers and the `.osa/` on-disk layout resolver. This is a
// Windows-hosted project: `toRepoRelPosix` converts `\` to `/` unconditionally rather than
// splitting on `node:path`'s host-specific `sep`, so its output does not depend on which platform
// it runs on.
//
// `isSafeRepoRelPath` implements exactly the three `RepoRelPath` refinements from
// `src/domain/relay.ts` §3.4 (not absolute, no backslash separators, no `..` traversal segment)
// and is what that schema's single `.refine()` calls, so the safety rule is defined in exactly
// one place rather than duplicated between the schema and the path layer (PHASE_1_SPEC.md §6.3).

import { relative, win32 } from "node:path";

/**
 * Converts an absolute filesystem path to a POSIX-separated, repo-relative path. Always replaces
 * `\` with `/` regardless of host platform.
 */
export function toRepoRelPosix(repoDir: string, absPath: string): string {
  // Two Windows-style paths are related with Windows semantics even on a POSIX host (where `relative` would treat "C:\\repo" as a relative name).
  const windows = /^(?:[A-Za-z]:[\\/]|\\\\)/;
  const rel = windows.test(repoDir) && windows.test(absPath) ? win32.relative(repoDir, absPath) : relative(repoDir, absPath);
  return rel.replace(/\\/g, "/");
}

/**
 * True iff `p` is a safe repo-relative path: not absolute (POSIX `/` or Windows drive-letter
 * form), contains no backslash separators, and has no `..` traversal segment. This is the single
 * source of truth for repo-relative path safety; `src/domain/relay.ts`'s `RepoRelPath` schema
 * calls this function rather than re-implementing the check.
 */
export function isSafeRepoRelPath(p: string): boolean {
  if (p.startsWith("/") || /^[A-Za-z]:/.test(p)) {
    return false;
  }
  if (p.includes("\\")) {
    return false;
  }
  if (p.split("/").includes("..")) {
    return false;
  }
  return true;
}

/**
 * The repo-root-relative name of the directory OSA owns within a repo. Exported as its own
 * constant (rather than only being embedded in {@link osaDir}) because callers that need it
 * as a *git pathspec* -- e.g. excluding OSA's own bookkeeping from a working-tree scan --
 * need the relative name, not the absolute path {@link osaDir} returns.
 */
export const OSA_DIR_NAME = ".osa";

/** The `.osa/` directory OSA owns within a repo. */
export function osaDir(repoDir: string): string {
  return `${repoDir}/${OSA_DIR_NAME}`;
}

/** The exclusive run-lock file path (`src/util/lock.ts`, PRD §9 FM6). */
export function runLockPath(repoDir: string): string {
  return `${osaDir(repoDir)}/run.lock`;
}

/**
 * Resolves a repo-relative POSIX path (already known-safe, i.e. it has passed
 * `isSafeRepoRelPath`/`RepoRelPath`) to an absolute path. Straight concatenation is correct and
 * sufficient here (not `node:path.join`/`resolve`) precisely because the input is already
 * constrained: no leading `/`, no drive letter, no `..` segment, POSIX separators only -- the same
 * safety guarantee every other path-builder in this file already relies on. Implements
 * PHASE_3_SPEC.md §1.5.
 */
export function repoRelToAbs(repoDir: string, repoRelPath: string): string {
  return `${repoDir}/${repoRelPath}`;
}

/**
 * The path a given turn's `HandoffRecord` is written to:
 * `<repoDir>/.osa/runs/<runId>/handoff/<phase>/<turnIndex>-<role>-<provider>.json`, with
 * `turnIndex` zero-padded to 3 digits so lexical order equals numeric order.
 */
export function handoffPath(
  repoDir: string,
  runId: string,
  phase: number,
  turnIndex: number,
  role: string,
  provider: string,
): string {
  const paddedTurnIndex = String(turnIndex).padStart(3, "0");
  return `${osaDir(repoDir)}/runs/${runId}/handoff/${phase}/${paddedTurnIndex}-${role}-${provider}.json`;
}

/** The append-only dispatch-log path for one driver invocation (PHASE_6_SPEC.md §3.5/§3.6, AC7). Mirrors {@link handoffPath}'s own `.osa/runs/<id>/...` convention, one directory level up from any individual phase's handoff records (which live under a phase-specific `RunConfig.run_id`, never `driver_run_id`). */
export function driverLogPath(repoDir: string, driverRunId: string): string {
  return `${osaDir(repoDir)}/runs/${driverRunId}/driver-log.jsonl`;
}

/** The durable build-turn ledger of one OSA run (`src/dispatch/turn-ledger.ts`), next to its `resume-state.json`. */
export function buildTurnsPath(repoDir: string, osaRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/build-turns.json`;
}

/** The per-run measurement record (`src/osa/measurements.ts`), next to the turn ledger. Local and never committed. */
export function measurementsPath(repoDir: string, osaRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/measurements.json`;
}

/** The approved test command of one OSA run (`src/osa/test-command.ts`), next to its turn ledger. Local and never committed. */
export function testCommandPath(repoDir: string, osaRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/test-command.json`;
}

/** The durable registry of every part worktree one OSA run creates (`src/dispatch/worktree-registry.ts`). Local and never committed. */
export function worktreeRegistryPath(repoDir: string, osaRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/worktrees.json`;
}

/** The index of the parts one OSA run builds at once (`src/dispatch/parts-index.ts`). Local and never committed. */
export function partsIndexPath(repoDir: string, osaRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/parts.json`;
}

/** The first 8 hex characters of an OSA run id: the short name a part worktree root and branch use (PHASE_6_SPEC.md, B4a). */
export function worktreeRunPrefix(osaRunId: string): string {
  return osaRunId.replace(/-/g, "").slice(0, 8);
}

/** The default part worktree root for one run: `<tempDir>/osa-wt/<8 hex chars>`, outside the main working tree (PHASE_6_SPEC.md, B4a). */
export function defaultWorktreeRoot(tempDir: string, osaRunId: string): string {
  return `${tempDir.replace(/[\\/]+$/, "")}/osa-wt/${worktreeRunPrefix(osaRunId)}`;
}

/**
 * The combine record of one phase built in parts (`src/dispatch/combine-record.ts`). It lives outside every phase handoff folder, so the readers of
 * `handoff/` (step 14, acceptance, turn resume) never see it as a turn. Local and never committed.
 */
export function combinePath(repoDir: string, osaRunId: string, phase: number): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/combine/phase-${String(phase)}.json`;
}

/** The SHA-256 sidecar of {@link combinePath}: the hash of the record's exact bytes. */
export function combineHashPath(repoDir: string, osaRunId: string, phase: number): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/combine/phase-${String(phase)}.sha256`;
}

/**
 * The folder a part's own handoff records are copied to, for one phase: `.osa/runs/<osaRunId>/parts/<partName>/handoff/<phase>/`. It sits under the
 * OSA run, never under a phase run id, so a copied part record is never read as a turn of a whole phase.
 */
export function partCopyDir(repoDir: string, osaRunId: string, partName: string, phase: number): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/parts/${partName}/handoff/${String(phase)}`;
}

/** The lock a part holds while its builder runs (the same lock format and stale-lock rules as the run lock): `.osa/runs/<osaRunId>/parts/<part>/part.lock`. */
export function partLockPath(repoDir: string, osaRunId: string, partName: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/parts/${partName}/part.lock`;
}

/**
 * The attempts of the combined review of a phase, kept in the combine folder beside the combine record: each attempt's own phase run id and state.
 * Outside every phase handoff folder, like the combine record itself.
 */
export function combineReviewPath(repoDir: string, osaRunId: string, phase: number): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/combine/phase-${String(phase)}-review.json`;
}

/** The durable store of every full test-suite attempt of one OSA run (`src/osa/test-runner.ts`). */
export function suiteRunsPath(repoDir: string, osaRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/suite-runs.json`;
}

/** The local output tail of one suite-run attempt (`src/osa/test-runner.ts`). Never committed. */
export function suiteOutputPath(repoDir: string, osaRunId: string, suiteRunId: string): string {
  return `${osaDir(repoDir)}/runs/${osaRunId}/suite-output/${suiteRunId}.log`;
}

/** Where an agent may write its optional self-report of test runs for one turn (`src/osa/measurements.ts`). */
export function agentTestReportPath(
  repoDir: string,
  phaseRunId: string,
  phase: number,
  turnIndex: number,
  role: string,
  provider: string,
): string {
  const paddedTurnIndex = String(turnIndex).padStart(3, "0");
  return `${osaDir(repoDir)}/runs/${phaseRunId}/test-reports/${phase}/${paddedTurnIndex}-${role}-${provider}.json`;
}

/** Where a resumed turn's uncommitted files are copied before its first attempt (`src/dispatch/resume-snapshot.ts`), one per resume. */
export function resumeSnapshotDir(repoDir: string, runId: string, turnIndex: number): string {
  return `${osaDir(repoDir)}/runs/${runId}/resume-snapshot/${String(turnIndex).padStart(3, "0")}`;
}

/**
 * The repo-root-relative name of the persistent chat log's own directory. A separate directory
 * from `.osa/runs/<id>/` (rather than alongside `driver-log.jsonl` and the handoff
 * records) so its directory-local `.gitignore` (`*`) scopes to exactly the files this feature
 * creates, never newly ignoring a run's own `HandoffRecord`s. Implements PHASE_10_SPEC.md §4.1.
 */
export const CHAT_LOG_DIR_NAME = "chat-log";

/** The `.osa/chat-log/` directory OSA owns within a repo (PHASE_10_SPEC.md §4.1). */
export function chatLogDir(repoDir: string): string {
  return `${osaDir(repoDir)}/${CHAT_LOG_DIR_NAME}`;
}

/**
 * The path one invocation's own persistent chat log is appended to:
 * `<repoDir>/.osa/chat-log/<chatLogId>.jsonl`. `chatLogId` is `RunConfig.chat_log_id ??
 * run_id` for a standalone `run`, or `DriveConfig.driver_run_id` for every phase of one `drive`, so
 * a whole multi-phase drive lands in one ordered file. Implements PHASE_10_SPEC.md §4.1.
 */
export function chatLogPath(repoDir: string, chatLogId: string): string {
  return `${chatLogDir(repoDir)}/${chatLogId}.jsonl`;
}

/** The managed, directory-local `.gitignore` path for the persistent chat log (PHASE_10_SPEC.md §4.1, §4.3). */
export function chatLogGitignorePath(repoDir: string): string {
  return `${chatLogDir(repoDir)}/.gitignore`;
}
