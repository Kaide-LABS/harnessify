// The light-run risky-area check of one phase (PHASE_5_SPEC.md, B2). A changed file is risky when it matches a risky pattern, when it matches none of
// the paths the intake declared, or when it escapes the repository. Files under `runs/` and `.osa/` are OSA's own bookkeeping and are not checked.

import type { PhaseRiskCheck, PhaseRiskCheckResult } from "../dispatch/risk-check-types.ts";
import { changedPaths } from "../verify/git.ts";
import { BUILT_IN_RISKY_PATHS, escapesRepo, matchRiskyPath } from "./process-level.ts";
import type { ProcessLevelRecord } from "./process-level.ts";

const NOT_CHECKED_PREFIXES: readonly string[] = ["runs/", ".osa/"];
const MAX_NAMED_PATHS = 20;

/** The prefix of the acknowledgement signal that records one path accepted at a risky-area stop. */
export const RISK_PATH_SIGNAL_PREFIX = "risk-path:";

export function acknowledgedRiskPaths(record: ProcessLevelRecord | null): Set<string> {
  const signals = record?.acknowledgement?.signals ?? [];
  return new Set(signals.filter((signal) => signal.startsWith(RISK_PATH_SIGNAL_PREFIX)).map((signal) => signal.slice(RISK_PATH_SIGNAL_PREFIX.length)));
}

export interface LightRiskCheckInput {
  readonly repoDir: string;
  /** Extra risky patterns from config; added to the built-in list, never replacing it. */
  readonly riskyPaths: readonly string[];
  /** The intake's declared paths. A changed file that matches none of them is risky. */
  readonly declaredPaths: readonly string[];
  /** Paths a person accepted at an earlier stop; they do not stop the run again. */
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
          `${named}${more}. The phase is not accepted and all work is kept. Carry on with full (--level full), or accept these paths (--accept-light-risk).`,
      };
    },
  };
}
