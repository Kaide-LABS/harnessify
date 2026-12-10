import type { Arm } from "./arms.ts";
import type { ExecResult, PilotTask } from "./types.ts";

/** One review to run. `repoDir` is a fresh copy the reviewer may change; it holds no checker and no answer file. */
export interface ReviewJob {
  readonly task: PilotTask;
  readonly arm: Arm;
  readonly repoDir: string;
  readonly prompt: string;
  /** Where the reviewer is told to write its hand-over record; outside `repoDir`. */
  readonly handoffAbsPath: string;
  readonly timeoutMs: number;
}

export interface Executor {
  readonly mode: "fake" | "real";
  review(job: ReviewJob): Promise<ExecResult>;
}

/** Prefix of the temporary folder a review runs in. The real executor looks for other folders with this prefix in a reviewer's output. */
export const WORK_DIR_PREFIX = "rpv-";
