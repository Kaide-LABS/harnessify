// The reviewer-time check of the next phase spec. The run loop calls a check it is given and never imports the code that implements it
// (`src/osa/criteria-map.ts`, via the pipeline), so dispatch keeps importing only types from `src/osa/`.

export type PhaseSpecCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly problem: string; readonly unmapped: readonly string[] };

export interface PhaseSpecCheck {
  check(input: { readonly phase: number; readonly nextSpecPath: string }): Promise<PhaseSpecCheckResult>;
}
