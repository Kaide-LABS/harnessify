// Shared shapes of the swarm benchmark. One RunRow is one build of one task in one variant.

export type Variant = "sequential" | "swarm";
export type RunSource = "fake" | "real";

export interface CheckResult {
  readonly name: string;
  readonly pass: boolean;
}

export interface RunRow {
  readonly task: string;
  readonly variant: Variant;
  /** 0-based; a sequential and a swarm row with the same task and repeat are a pair. */
  readonly repeat: number;
  readonly source: RunSource;
  /** Wall time of the `build` stage of the measurement record (both variants run the same earlier stages). */
  readonly build_wall_ms: number | null;
  /** First stage start to last stage end. */
  readonly total_wall_ms: number | null;
  /** Tokens of the whole run; `token_source` says where they come from. */
  readonly tokens: number | null;
  readonly token_source: "reported" | "estimated" | "none";
  /** Provider attempts in the turn ledger (builder and reviewer). */
  readonly turns: number;
  /** True when two builder turns of one phase overlapped in time, that is, the swarm really ran parts at once. */
  readonly parallel_engaged: boolean;
  readonly tests_pass: number;
  readonly tests_fail: number;
  readonly checks: readonly CheckResult[];
  readonly osa_run_id: string | null;
  /** Why a run could not be measured or finished, or null. */
  readonly error: string | null;
}

export interface TaskPart {
  readonly name: string;
  readonly files: readonly string[];
}

export interface TaskDef {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly parts: readonly TaskPart[];
  readonly estimate: { readonly sequentialTokens: number };
  /** Absolute folder of the task (task.json, fixture/, reference/, acceptance.mjs). */
  readonly dir: string;
}
