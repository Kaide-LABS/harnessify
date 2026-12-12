// The seam between `runTurn` and a turn whose hand-over note Harnessify writes itself (`build.parallel.handover: "code"`, `./handover.ts`).
//
// Kept apart from `handover.ts` so `turn.ts` can name these two things without importing the module that reads git and the part records.

import { ExitCode, OsaError } from "../domain/errors.ts";
import type { HandoffRecord } from "../domain/relay.ts";
import type { TurnRequest } from "../domain/run.ts";

/**
 * Thrown by a code-made turn when it finds, before it has changed anything that stays, that it cannot do what it was asked to (for example the
 * commit was refused). The run loop then runs the model turn as it is today and says so in an event. Never thrown once the turn's commit exists.
 */
export class HandoverFallbackError extends OsaError {
  readonly exitCode = ExitCode.INTERNAL;
  readonly code = "HANDOVER_FALLBACK";
}

/** What the record builder is told about the turn it writes for. */
export interface CodeRecordContext {
  readonly req: TurnRequest;
  readonly branch: string;
  /** Where the turn started (the merge, for a combined review). */
  readonly headBefore: string;
  /** HEAD once the turn's own work, and anything it left uncommitted, is committed. */
  readonly headAfter: string;
  /** The turn's own clock. */
  readonly startedAt: string;
  readonly completedAt: string;
}

/** A turn whose record, and possibly whose work, is made by Harnessify. See `RunTurnDeps.codeTurn`. */
export interface CodeTurn {
  /**
   * Replaces the provider call: writes and commits what the turn writes. Absent = the provider runs (it writes the artifact only) and just the record is
   * made by `record`. May throw {@link HandoverFallbackError}, only before anything it did is left in the repository.
   */
  readonly work?: (req: TurnRequest) => Promise<void>;
  /** The draft hand-over record the turn would have written. `repo`, `spec_ref` and every file hash in it are replaced by ground truth afterwards, as for a model-written draft. */
  readonly record: (ctx: CodeRecordContext) => Promise<HandoffRecord>;
}
