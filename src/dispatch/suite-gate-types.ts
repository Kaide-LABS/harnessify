// Types for the per-phase test-suite gate. The run loop calls a gate it is given and never imports the code that implements it (`src/osa/suite-gate.ts`), so
// dispatch keeps importing only types from `src/osa/`.

export type BaselineLabel = "pre_existing" | "new" | "cannot_tell";

export type SuiteVerdict =
  | { readonly kind: "passed"; readonly testedCommit: string; readonly reused: boolean; readonly entryId: string; readonly durationMs: number | null }
  | {
      readonly kind: "not_passed";
      readonly testedCommit: string | null;
      readonly result: "failed" | "timed_out" | "cancelled" | "could_not_start";
      readonly entryId: string;
      readonly logPath: string | null;
      readonly baseline: BaselineLabel;
    }
  | { readonly kind: "unverified"; readonly reason: "no_command" | "unknown_command" | "not_approved" | "store_unreadable" | "queue_timeout" };

export interface SuiteGateInput {
  readonly phase: number;
  readonly phaseRunId: string;
  readonly point: "before_review" | "acceptance";
}

export interface PhaseSuiteGate {
  verify(input: SuiteGateInput): Promise<SuiteVerdict>;
}
