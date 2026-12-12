// What the swarm says and does when a turn was stopped by a no-progress window (`providers.turnBusyChildMs`, `providers.turnChildChurnMs`): the plain cause
// of the stop, the note the run again turn is given, and the event data. Pure; nothing here starts or stops a process (the watchdog in `src/util/exec.ts`
// kills the turn's process group and the descendants it saw).

import type { NoProgressStop } from "../domain/run.ts";
import { formatDuration } from "./failure-kind.ts";

/** The plain cause of a part that is run again after a no-progress stop (the `part_retried` event and the failure text carry it). */
export function noProgressCause(np: NoProgressStop): string {
  return `a command its provider started kept ${np.cause === "cpu" ? "using CPU" : "starting and ending"} for ${formatDuration(np.sinceMs)} with no other progress, so its turn was stopped (${np.setting})`;
}

/**
 * What a turn that follows a no-progress stop is told. The stopped turn's work is still in the repository, and so is whatever it ran, so the new turn
 * must not simply run the same thing again.
 */
export function noProgressNote(np: NoProgressStop): string {
  const what = np.cause === "cpu" ? "kept using CPU" : "kept starting and ending commands";
  return [
    `WHY THE LAST ATTEMPT WAS STOPPED: a command it ran ${what} for ${formatDuration(np.sinceMs)} with no output and no change to any file, so Harnessify stopped the turn and killed that command.`,
    "Do not run that command again as it was. Put a time limit on any command that might not end (for example `timeout 120 <command>`), do not start a watcher, a server or an interactive program, and if a test or a script does not finish, find out why instead of waiting for it.",
  ].join(" ");
}

/** The data of a `part_retried` or `combined_review_retried` event about the stop that caused it. */
export function noProgressEventData(np: NoProgressStop): Readonly<Record<string, unknown>> {
  return { cause: np.cause, setting: np.setting, window_ms: np.windowMs, since_ms: np.sinceMs, killed_pids: np.pids };
}
