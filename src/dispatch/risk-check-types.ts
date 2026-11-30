// The light-run risky-area check of one phase (PHASE_5_SPEC.md, B2). The run loop calls a check it is given and never imports the code that
// implements it (`src/osa/light-risk-check.ts`, via the pipeline), so dispatch keeps importing only types from `src/osa/`.

export type PhaseRiskCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly paths: readonly string[]; readonly problem: string };

export interface PhaseRiskCheck {
  check(input: { readonly phase: number; readonly baseSha: string; readonly headSha: string }): Promise<PhaseRiskCheckResult>;
}
