// The outcomes of one full test-suite attempt. Shared by the decision-side runner and the measurement record, so the runner never has to
// import the measurement module (Phase 1 rule R3).

export const SUITE_RESULTS = ["passed", "failed", "timed_out", "cancelled", "could_not_start", "no_command"] as const;
export type SuiteRunResult = (typeof SUITE_RESULTS)[number];
