// The light-run risky-area check of one phase (PHASE_5_SPEC.md, B2). A changed file is risky when it matches a risky pattern, when it matches none of
// the paths the intake declared, or when it escapes the repository. Files under `runs/` and `.osa/` are OSA's own bookkeeping and are not checked.
//
// A stop is recorded in `process-level.json` as `risk_stop`. A carry-on may accept exactly the recorded paths of the recorded phase; every other
// check stays strict (PHASE_6_SPEC.md, carry-over 2).

import type { PhaseRiskCheck, PhaseRiskCheckResult } from "../dispatch/risk-check-types.ts";
import { changedPaths } from "../verify/git.ts";
import { BUILT_IN_RISKY_PATHS, escapesRepo, matchRiskyPath, readProcessLevel, writeProcessLevel } from "./process-level.ts";
import type { ProcessLevelRecord } from "./process-level.ts";

const NOT_CHECKED_PREFIXES: readonly string[] = ["runs/", ".osa/"];
const MAX_NAMED_PATHS = 20;

/** The prefix of the acknowledgement signal that records one path accepted at a risky-area stop. */
export const RISK_PATH_SIGNAL_PREFIX = "risk-path:";

export interface LightRiskCheckInput {
  readonly repoDir: string;
  /** Extra risky patterns from config; added to the built-in list, never replacing it. */
  readonly riskyPaths: readonly string[];
  /** The intake's declared paths. A changed file that matches none of them is risky. */
  readonly declaredPaths: readonly string[];
  /** Paths this check does not report. A run passes an empty set; a carried-on stop is handled by {@link guardedRiskCheck}. */
  readonly acknowledgedPaths: ReadonlySet<string>;
}

export function buildLightRiskCheck(input: LightRiskCheckInput): PhaseRiskCheck {
  const riskyPatterns = [...BUILT_IN_RISKY_PATHS, ...input.riskyPaths];
  return {
    async check({ phase, baseSha, headSha }): Promise<PhaseRiskCheckResult> {
      const changed = (await changedPaths(input.repoDir, baseSha, headSha)).filter((path) => !NOT_CHECKED_PREFIXES.some((prefix) => path.startsWith(prefix)));
      const offending = changed.filter((path) => {
        if (input.acknowledgedPaths.has(path)) return false;
        if (escapesRepo(path) || matchRiskyPath(path, riskyPatterns) !== null) return true;
        return matchRiskyPath(path, input.declaredPaths) === null;
      });
      if (offending.length === 0) return { ok: true };
      const named = offending.slice(0, MAX_NAMED_PATHS).join(", ");
      const more = offending.length > MAX_NAMED_PATHS ? ` and ${String(offending.length - MAX_NAMED_PATHS)} more` : "";
      return {
        ok: false,
        paths: offending,
        problem:
          `Phase ${String(phase)} was built as a light run, and it changed ${String(offending.length)} file(s) in a risky area or outside the paths its intake declared: ` +
          `${named}${more}. The phase is not accepted and all work is kept. Carry on with full (osa_build with level "full"), or accept these paths (osa_build with accept_light_risk: true).`,
      };
    },
  };
}

/** The unresolved stop of a light phase, as recorded in process-level.json. */
export interface RiskStop {
  readonly phase: number;
  readonly paths: string[];
  readonly at: string;
}

export interface GuardedRiskCheckInput {
  readonly inner: PhaseRiskCheck;
  readonly repoDir: string;
  readonly runId: string;
  /** The stop recorded for this run, or null. It applies to its own phase only. */
  readonly stop: RiskStop | null;
  /** `--accept-light-risk` on a carry-on: the recorded stop's paths are accepted for its phase. */
  readonly accept: boolean;
  /** Carried on to full: the recorded stop's phase is not checked again, because the person chose full for that stop. */
  readonly skipStopPhase: boolean;
  readonly by: "flag" | "mcp";
}

/**
 * Wraps a phase's risk check for a carried-on build. The recorded stop is consumed by the first check of its own phase. Every other check is the
 * inner check unchanged, and any new stop is recorded before it is returned, so a later carry-on can resolve it.
 */
export function guardedRiskCheck(input: GuardedRiskCheckInput): PhaseRiskCheck {
  let pending: RiskStop | null = input.stop;
  return {
    async check(checkInput): Promise<PhaseRiskCheckResult> {
      const stop = pending !== null && pending.phase === checkInput.phase ? pending : null;
      if (stop !== null) pending = null;
      if (stop !== null && input.skipStopPhase && !input.accept) {
        await updateRiskRecord(input.repoDir, input.runId, { clearStop: true });
        return { ok: true };
      }
      const result = await input.inner.check(checkInput);
      if (result.ok) {
        if (stop !== null) await updateRiskRecord(input.repoDir, input.runId, { clearStop: true });
        return result;
      }
      if (stop !== null && input.accept && result.paths.every((path) => stop.paths.includes(path))) {
        await updateRiskRecord(input.repoDir, input.runId, { clearStop: true, acknowledge: { paths: result.paths, by: input.by } });
        return { ok: true };
      }
      await updateRiskRecord(input.repoDir, input.runId, { stop: { phase: checkInput.phase, paths: [...result.paths], at: new Date().toISOString() } });
      return result;
    },
  };
}

/** The stop recorded for the run, or null. A missing or unreadable record has no stop. */
export async function recordedRiskStop(repoDir: string, runId: string): Promise<RiskStop | null> {
  const read = await readProcessLevel(repoDir, runId);
  return read.kind === "ok" ? (read.record.risk_stop ?? null) : null;
}

/** Sets or clears the recorded stop and, for an accepted stop, adds the acknowledgement signals that name its paths. Does nothing without a record. */
export async function updateRiskRecord(
  repoDir: string,
  runId: string,
  change: { readonly stop?: RiskStop; readonly clearStop?: boolean; readonly acknowledge?: { readonly paths: readonly string[]; readonly by: "flag" | "mcp" } },
): Promise<void> {
  const read = await readProcessLevel(repoDir, runId);
  if (read.kind !== "ok") return;
  const record = read.record;
  const { risk_stop: _cleared, ...withoutStop } = record;
  const acknowledgement = change.acknowledge === undefined
    ? record.acknowledgement
    : {
        at: new Date().toISOString(),
        by: change.acknowledge.by,
        signals: [...(record.acknowledgement?.signals ?? []), ...change.acknowledge.paths.map((path) => `${RISK_PATH_SIGNAL_PREFIX}${path}`)],
      };
  const next: ProcessLevelRecord = {
    ...(change.clearStop === true ? withoutStop : record),
    ...(change.stop !== undefined ? { risk_stop: change.stop } : {}),
    acknowledgement,
  };
  await writeProcessLevel(repoDir, next);
}
