// The run token cap for model calls that are not build turns (backlog "Limit of SW2"). `providers.maxRunTokens` is one cap over a whole run, but the
// scheduler only heard about build turns and the pre-mortem. Every other call goes through the one shared TextCall (spec, research, agents, intake,
// swarm, step-14 notes, application check), so this wraps THAT: a call that ends records its tokens on the scheduler, and once the cap is reached no
// NEW call starts. A call already running is not stopped (the rule of the config comment on `providers.maxRunTokens`).
//
// A refused call comes back as a modelled failure (`TextCall` never throws), so a stage that tolerates a failed call would carry on as if the call had
// merely failed. That is why the guard also remembers that it refused something: the pipeline asks `stopMessage()` at each stage boundary and stops
// there instead of marking the stage complete.

import { InternalError, RunHaltedError, StageError } from "../domain/errors.ts";
import type { Scheduler } from "../dispatch/scheduler.ts";
import type { TextCall, TextCallResult } from "../ports/text-provider.ts";
import { accountedTextCall } from "./tokens.ts";
import type { TokenAccountant } from "./tokens.ts";

export interface TextCapGuard {
  /** The text call to hand to every stage. */
  readonly textCall: TextCall;
  /** Non-null once a call was refused because the cap was reached: the plain sentence to stop the run with. */
  stopMessage(): string | null;
}

/** The plain sentence a run stopped by the cap in `stage` says (the build stage's own wording is "The run stopped before turn N: the token cap of N was reached."). */
export function textCapMessage(cap: number, stage: string): string {
  return `The run stopped before ${stage}: the token cap of ${String(cap)} (providers.maxRunTokens) was reached. Raise or remove providers.maxRunTokens and run it again to carry on.`;
}

/** Whether a result carries a call that ran: a refusal made before anything was sent (no time spent, not ok) sent no prompt, so it counts nothing. */
function ran(r: TextCallResult): boolean {
  return r.outcome.ok || r.durationMs > 0;
}

/**
 * Wraps the raw text call. Only meant for a run WITH a cap: without one the pipeline must use `accountedTextCall` alone, so nothing changes.
 * Usage is the same estimate the summary's token total adds up (`TokenAccountant`), taken per call so concurrent calls are not counted twice.
 */
export function capGuardedTextCall(raw: TextCall, acct: TokenAccountant, scheduler: Pick<Scheduler, "recordUsage" | "capReached">, cap: number, notice: (text: string) => void): TextCapGuard {
  let refused: string | null = null;
  const counted = accountedTextCall(raw, acct, (tokens, result) => {
    if (ran(result)) scheduler.recordUsage(tokens);
  });
  const textCall: TextCall = async (provider, req, purpose) => {
    if (scheduler.capReached()) {
      if (refused === null) {
        refused = textCapMessage(cap, `the call "${purpose}"`);
        notice(refused);
      }
      const outcome = { ok: false, text: null, failure: new InternalError(`The token cap of ${String(cap)} (providers.maxRunTokens) was reached; the call "${purpose}" was not started.`, { provider }) };
      return { provider, outcome, durationMs: 0 };
    }
    return counted(provider, req, purpose);
  };
  return { textCall, stopMessage: () => refused };
}

/**
 * A stage that throws (research with every item failed, a spec that could not be written) because the cap refused its calls did not fail on its own:
 * it stops the run the way the build stage does (exit code RUN_HALTED, the cap named). Any other error, or no refusal, comes back unchanged.
 */
export function capStopFor(err: unknown, refusedMessage: string | null): unknown {
  if (refusedMessage === null || !(err instanceof StageError)) return err;
  return new RunHaltedError(`${refusedMessage} (The stage reported: ${err.message})`, { stageFailure: err.message });
}
