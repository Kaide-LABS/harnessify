// The outcomes of one full test-suite attempt. Shared by the decision-side runner and the measurement record, so the runner never has to
// import the measurement module (Phase 1 rule R3).
//
// `flaky` is its own result: the suite failed, and only the failed tests were run again and passed. It is never a pass.

export const SUITE_RESULTS = ["passed", "flaky", "failed", "timed_out", "cancelled", "could_not_start", "no_command"] as const;
export type SuiteRunResult = (typeof SUITE_RESULTS)[number];
