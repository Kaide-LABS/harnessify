// The reviewer-time acceptance-criterion check (PHASE_4_SPEC.md, B3). It reads the run's context.md and the phase specs on disk and asks the pure
// coverage check in `./criteria-map.ts` whether every locked criterion is still mapped to a phase. It is only built for a run whose context.md has a
// mapping section; a run that started earlier gets no check, and the pipeline says so.

import { readFile } from "node:fs/promises";
import { nextPhaseSpecPath } from "../dispatch/artifacts.ts";
import type { PhaseSpecCheck, PhaseSpecCheckResult } from "../dispatch/spec-check-types.ts";
import { repoRelToAbs } from "../util/paths.ts";
import { checkCoverage, parseMappingSection } from "./criteria-map.ts";

export interface SpecMappingInput {
  readonly repoDir: string;
  /** Repo-relative path of the Phase 1 spec; later phase specs sit beside it. */
  readonly specPath: string;
  readonly contextPath: string;
  readonly criteriaCount: number;
  readonly totalPhases: number;
  /** Receives the byte size of each reviewer-written spec at the check. Bytes only, never text. */
  readonly onSpecSize?: (phase: number, bytes: number) => void;
}

async function readRepoFile(repoDir: string, relPath: string): Promise<string | null> {
  try {
    return await readFile(repoRelToAbs(repoDir, relPath), "utf8");
  } catch {
    return null;
  }
}

/** The check for a run whose context.md has an acceptance-criteria mapping section; null for any other run. */
export async function buildPhaseSpecCheck(input: SpecMappingInput): Promise<PhaseSpecCheck | null> {
  const context = await readRepoFile(input.repoDir, input.contextPath);
  if (context === null || !parseMappingSection(context, "context").found) return null;
  return {
    async check({ phase }): Promise<PhaseSpecCheckResult> {
      const contextText = (await readRepoFile(input.repoDir, input.contextPath)) ?? "";
      const phaseSpecs: { phase: number; text: string }[] = [];
      for (let j = 1; j <= phase + 1; j += 1) {
        const relPath = j === 1 ? input.specPath : nextPhaseSpecPath(input.specPath, j - 1, false);
        const text = await readRepoFile(input.repoDir, relPath);
        if (text !== null) phaseSpecs.push({ phase: j, text });
        if (j === phase + 1 && text !== null) input.onSpecSize?.(j, Buffer.byteLength(text, "utf8"));
      }
      const result = checkCoverage({ criteriaCount: input.criteriaCount, totalPhases: input.totalPhases, context: contextText, phaseSpecs, upTo: phase + 1 });
      if (result.ok) return { ok: true };
      const unmapped = result.unmapped;
      const named = unmapped.length > 0 ? unmapped.join(", ") : "the mapping is incomplete or unreadable";
      return {
        ok: false,
        unmapped,
        problem: `Phase ${String(phase)}: the next phase spec leaves acceptance criteria unmapped (${named}). The run stopped; all work is kept and it can be carried on.`,
      };
    },
  };
}
