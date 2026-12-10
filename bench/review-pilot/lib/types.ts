import type { Arm } from "./arms.ts";

/** One pilot task: a small repository, its spec, and (for a planted-bug task) the hidden checker and the fix. */
export interface PilotTask {
  readonly id: string;
  readonly title: string;
  /** Bug kind for a planted task, "clean" for a clean one. */
  readonly kind: string;
  readonly planted: boolean;
  /** The task folder. Everything outside `repo/` (checker, fixed/, task.json) is hidden from the reviewer. */
  readonly dir: string;
  /** Planted only. */
  readonly bugFile: string | null;
  readonly bug: string | null;
  /** Planted only: regular expressions, one of which a reply must match (with the file) to count as naming a concrete failing input. */
  readonly failingInputs: readonly string[];
  /** Planted only: one concrete failing call, used by the fake executor's reporting profile. */
  readonly example: string | null;
  /** Clean only: the tempting but correct pattern, as text, and regular expressions that a reply naming it would match. */
  readonly decoy: string | null;
  readonly decoyInputs: readonly string[];
}

/** What an executor hands back for one review. `ok: false` is "no data": the review did not complete. */
export interface ExecResult {
  readonly ok: boolean;
  /** Why the call failed (ok false only). */
  readonly failure: string | null;
  readonly timedOut: boolean;
  readonly wallMs: number;
  /** The reviewer's final reply text (empty when the call failed). */
  readonly finalText: string;
  readonly usage: Usage;
  /** True when the reviewer's output shows it looked at the hidden material (checker or fix files). */
  readonly peeked: boolean;
}

/**
 * What the provider tells about size and cost. kiro-cli reports no token counts. It reports credits (`meteringUsage`) and the context
 * window's fill (`contextUsagePercentage`), so the numbers here are labelled by source.
 */
export interface Usage {
  /** Credits the provider metered for the call, summed over its metering events; null when none was reported. */
  readonly credits: number | null;
  /** The largest context-window fill reported, as tokens (percentage x window); null when none was reported. */
  readonly contextTokensPeak: number | null;
  /** Estimated tokens of everything written to the model and read from the stream: (prompt characters + stream characters) / 4. */
  readonly estTokens: number;
}

export interface HandoffSummary {
  readonly status: string | null;
  readonly workDone: string;
  readonly nextSteps: readonly string[];
  readonly openQuestions: readonly string[];
}

export type Verdict = "caught" | "missed" | "clean" | "false_alarm" | "no_data";

/** The scored result of one review; one line of results.jsonl. */
export interface ReviewRecord {
  readonly key: string;
  readonly task: string;
  readonly kind: string;
  readonly planted: boolean;
  readonly arm: Arm;
  readonly repeat: number;
  readonly mode: "fake" | "real";
  readonly startedAt: string;
  readonly ok: boolean;
  readonly failure: string | null;
  readonly timedOut: boolean;
  readonly verdict: Verdict;
  /** Planted: how it was caught. */
  readonly caughtBy: "fix" | "report" | "both" | null;
  /** Clean: which signals made it a false alarm. */
  readonly signals: readonly string[];
  readonly checkerPass: boolean | null;
  readonly testsPassAfter: boolean | null;
  /** Non-test source files the reviewer added, changed or deleted. */
  readonly sourceChanges: readonly string[];
  readonly handoffWritten: boolean;
  readonly handoffStatus: string | null;
  readonly openQuestions: number;
  readonly defectLines: number;
  readonly saidNoDefects: boolean;
  readonly wallMs: number;
  readonly usage: Usage;
  readonly peeked: boolean;
  /** Where the reply and the after-state diff were saved, relative to the results folder. */
  readonly artifacts: string;
}
