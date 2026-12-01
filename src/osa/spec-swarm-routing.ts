// SW4 step 1: which seats the spec critics run on. Pure: it only ranks the seats it is given (the resolved pool, resolvePool) and never calls a
// provider. The writer's own provider is left out, so a critic is independent of the spec it reviews. Critics are spread across the other
// providers in turn. A named agents.*Provider always wins. When the writer's provider is the only one left, the critic falls back to it and
// the choice is flagged `weak`, so the caller can warn (the same rule the lateral agent follows).

import { chooseReviewerSeat, describeIndependence, independenceOf, independenceRank } from "../domain/independence.ts";
import type { Independence, ModelClassifier, RankedSeat, Seat } from "../domain/independence.ts";
import { classifyModel } from "../adapters/model-classes.ts";

/** One critic that needs a seat. `named` is the operator's agents.*Provider (and model), if one was set. */
export interface SpecCriticSlot {
  readonly name: string;
  readonly named: Seat | null;
}

/** The seat a critic runs on, and how independent it is from the writer. */
export interface SpecCriticChoice {
  readonly name: string;
  readonly seat: Seat;
  readonly level: Independence;
  readonly sharesPlannerProvider: boolean;
  /** True when the seat is weakly independent of the writer: the fallback to the writer's own provider, or a seat that shares the writer's model (the same rule as chooseLateralProvider). */
  readonly weak: boolean;
  /** Present only when `weak`: advice for the log, never a refusal. */
  readonly warning: string | null;
}

/** The best seat on each other provider, most independent first. Ties keep the pool's order. */
function rankedOtherSeats(pool: readonly Seat[], planner: Seat, classify: ModelClassifier): Seat[] {
  const byProvider = new Map<string, Seat[]>();
  for (const s of pool) {
    if (s.provider === planner.provider) continue;
    byProvider.set(s.provider, [...(byProvider.get(s.provider) ?? []), s]);
  }
  const best = [...byProvider.values()]
    .map((group) => chooseReviewerSeat(planner, group, classify))
    .filter((r): r is RankedSeat => r !== null);
  return best.sort((a, b) => independenceRank(b.level) - independenceRank(a.level)).map((r) => r.seat);
}

function choiceFor(slot: SpecCriticSlot, seat: Seat, planner: Seat, classify: ModelClassifier, fellBack: boolean): SpecCriticChoice {
  const level = independenceOf(planner, seat, classify);
  const weak = fellBack || level === "same-model" || level === "unverified";
  return {
    name: slot.name,
    seat,
    level,
    sharesPlannerProvider: seat.provider === planner.provider,
    weak,
    warning: weak ? `The ${slot.name} review is weakly independent. ${describeIndependence(level, planner, seat)}` : null,
  };
}

/**
 * Chooses a seat for each critic. `pool` is the resolved pool (its seats are structurally `Seat`s). Critics without a named seat take the other
 * providers in turn, most independent first, and wrap around when there are more critics than providers. Pure; never refuses.
 */
export function routeSpecCritics(input: { readonly planner: Seat; readonly pool: readonly Seat[]; readonly critics: readonly SpecCriticSlot[]; readonly classify?: ModelClassifier }): SpecCriticChoice[] {
  const classify = input.classify ?? classifyModel;
  const { planner } = input;
  const others = rankedOtherSeats(input.pool, planner, classify);
  const own = input.pool.filter((s) => s.provider === planner.provider);
  const fallback = chooseReviewerSeat(planner, own.length > 0 ? own : [planner], classify)?.seat ?? planner;
  let turn = 0;
  return input.critics.map((slot) => {
    if (slot.named !== null) return choiceFor(slot, slot.named, planner, classify, false);
    if (others.length === 0) return choiceFor(slot, fallback, planner, classify, true);
    const seat = others[turn % others.length] as Seat;
    turn += 1;
    return choiceFor(slot, seat, planner, classify, false);
  });
}
