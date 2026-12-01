// SW4 step 4: the spec critics, run at the same time. Each critic attempt holds one scheduler lease on its seat for the length of the call.
// A critic that fails with a kind a second provider can fix (cli_missing, auth, rate_limit) is run once more on another pool provider,
// after its first lease is released. A critic never throws into the run, and this module writes no files: the stage that calls it decides
// what to keep.

import type { Seat } from "../domain/independence.ts";
import { FALLBACK_KINDS } from "../dispatch/scheduler.ts";
import type { OsaError } from "../domain/errors.ts";
import type { ProviderId } from "../domain/run.ts";
import type { TextCall, TextRequest, TextCallResult } from "../ports/text-provider.ts";
import type { EventSink } from "./events.ts";
import { routeSpecCritics } from "./spec-swarm-routing.ts";
import type { SpecCriticChoice } from "./spec-swarm-routing.ts";

/** One scheduler lease, released when the critic's attempt is over. */
export interface SwarmLease {
  release(): void;
}

/** The part of the dispatch scheduler the critics use: one lease per attempt, and the token cap check. */
export interface SwarmScheduler {
  acquire(provider: ProviderId): Promise<SwarmLease>;
  capReached(): boolean;
}

/** What one run of a critic produced. `output` is set only when `ok`. */
export interface CriticRun<T> {
  readonly ok: boolean;
  readonly output: T | null;
  readonly failure: string | null;
}

/** One critic. `named` is the operator's seat for it (agents.*Provider), or null to let the routing choose. */
export interface SpecCritic<T> {
  readonly name: string;
  readonly named: Seat | null;
  /** Runs the critic on the seat `choice` names. Model calls must go through `call`, which records the failure kind of the last failed call. */
  run(choice: SpecCriticChoice, call: TextCall): Promise<CriticRun<T>>;
}

/** The result of one critic, after any retry. */
export interface CriticOutcome<T> {
  readonly name: string;
  /** The seat of the final attempt. */
  readonly provider: ProviderId;
  readonly model: string | null;
  readonly ok: boolean;
  readonly output: T | null;
  readonly failure: string | null;
  /** The routing's warning for the seat of the final attempt, when that seat is only weakly independent of the writer. */
  readonly warning: string | null;
  /** Set when the first seat failed with a fallback kind and the critic was run again on this seat. */
  readonly retriedOn: Seat | null;
}

export interface SpecCriticsInput<T> {
  readonly planner: Seat;
  readonly pool: readonly Seat[];
  readonly critics: readonly SpecCritic<T>[];
  readonly scheduler: SwarmScheduler;
  readonly textCall: TextCall;
  readonly events: EventSink;
}

interface Attempt<T> {
  readonly run: CriticRun<T>;
  readonly kind: string | null;
}

function failureKindOf(failure: OsaError | null): string | null {
  const kind = failure?.details["failureKind"];
  return typeof kind === "string" ? kind : null;
}

async function attempt<T>(i: SpecCriticsInput<T>, critic: SpecCritic<T>, choice: SpecCriticChoice): Promise<Attempt<T>> {
  let kind: string | null = null;
  const call: TextCall = async (provider: ProviderId, req: TextRequest, purpose: string): Promise<TextCallResult> => {
    const result = await i.textCall(provider, req, purpose);
    kind = result.outcome.ok ? null : failureKindOf(result.outcome.failure);
    return result;
  };
  const lease = await i.scheduler.acquire(choice.seat.provider);
  let run: CriticRun<T>;
  try {
    run = await critic.run(choice, call);
  } catch (err) {
    run = { ok: false, output: null, failure: `could not run: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    lease.release();
  }
  return { run, kind };
}

async function runOne<T>(i: SpecCriticsInput<T>, critic: SpecCritic<T>, first: SpecCriticChoice): Promise<CriticOutcome<T>> {
  const firstTry = await attempt(i, critic, first);
  let last = firstTry;
  let seat = first.seat;
  let retriedOn: Seat | null = null;
  let warning = first.warning;
  const others = i.pool.filter((s) => s.provider !== first.seat.provider);
  if (!firstTry.run.ok && firstTry.kind !== null && FALLBACK_KINDS.has(firstTry.kind) && others.length > 0) {
    const backup = routeSpecCritics({ planner: i.planner, pool: others, critics: [{ name: critic.name, named: null }] })[0];
    if (backup !== undefined) {
      retriedOn = backup.seat;
      seat = backup.seat;
      warning = backup.warning;
      last = await attempt(i, critic, backup);
    }
  }
  const outcome: CriticOutcome<T> = {
    name: critic.name,
    provider: seat.provider,
    model: seat.model,
    ok: last.run.ok,
    output: last.run.ok ? last.run.output : null,
    failure: last.run.ok ? null : last.run.failure,
    warning,
    retriedOn,
  };
  await i.events.emit("spec_critic_done", {
    critic: critic.name,
    provider: outcome.provider,
    model: outcome.model,
    ok: outcome.ok,
    failure: outcome.failure,
    first_failure_kind: firstTry.kind,
    retried_on: retriedOn?.provider ?? null,
  });
  return outcome;
}

/**
 * Runs every critic at the same time, each on the seat the routing gives it (never the planner's own provider while another provider exists).
 * Outcomes keep the order the critics were given. Never throws for a critic's failure.
 */
export async function runSpecCritics<T>(i: SpecCriticsInput<T>): Promise<CriticOutcome<T>[]> {
  const choices = routeSpecCritics({ planner: i.planner, pool: i.pool, critics: i.critics.map((c) => ({ name: c.name, named: c.named })) });
  return Promise.all(i.critics.map((critic, n) => runOne(i, critic, choices[n] as SpecCriticChoice)));
}
