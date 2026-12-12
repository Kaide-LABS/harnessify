// Decides, for one phase, whether its parts may be built at once (SW5 build plan, section 3, step 10). Pure: the caller reads the spec, the ledger,
// the submodules, the worktree root and the pool, and passes the results in. The checks run in the order of section 3; the first one that fails gives
// the reason, as one plain sentence. Nothing is decided here that a later check would have to undo.

import { CONTRACT_MISSING_REASON, hasContractSection, planPartSplit, type PartDeclaration } from "../dispatch/part-split.ts";
import { checkInterfaceSplit, type PartInterface } from "../dispatch/part-interfaces.ts";
import { PART_LETTERS } from "../dispatch/parts-index.ts";
import type { ProviderId } from "../domain/run.ts";
import type { ParallelGateCheck } from "./parallel-gate.ts";

/** "A", "A and B", "A, B and C". */
function joinLetters(letters: readonly string[]): string {
  if (letters.length <= 2) return letters.join(" and ");
  return `${letters.slice(0, -1).join(", ")} and ${letters[letters.length - 1] ?? ""}`;
}

/**
 * Whether the parts' first turns can run at once. Each part's first builder turn needs a slot of its provider (`providers.pool` `maxConcurrent`; no entry
 * means 1). No lease is held when a phase is decided (phases run one at a time), so each provider's limit is free; extra pool providers and fallbacks add nothing.
 * Fewer than two parts able to start together is a refusal: nothing would overlap. Otherwise the phase is built in parts, and when more parts are planned
 * than can start together, `warning` names the parts that wait for a free slot (the scheduler queues them; no limit is ever exceeded).
 */
function queueDecision(phase: number, parts: readonly PartDeclaration[], input: ParallelDecisionInput): { readonly reason: string | null; readonly warning: string | null } {
  const demand = new Map<ProviderId, string[]>();
  for (const part of parts) {
    const provider = input.partProviders[PART_LETTERS.indexOf(part.letter)];
    if (provider === undefined) return { reason: `Parallel parts are not used because Part ${part.letter} has no planned provider.`, warning: null };
    demand.set(provider, [...(demand.get(provider) ?? []), part.letter]);
  }
  let startable = 0;
  for (const [provider, letters] of demand) startable += Math.min(letters.length, input.limits[provider] ?? 1);
  const queued = [...demand].filter(([provider, letters]) => letters.length > (input.limits[provider] ?? 1));
  if (queued.length === 0) return { reason: null, warning: null };
  if (startable < 2) {
    const [provider, letters] = queued[0] as [ProviderId, string[]];
    const slots = input.limits[provider] ?? 1;
    return { reason: `Parallel parts are not used because parts ${joinLetters(letters)} would queue: their first turns all need ${provider}, which has ${String(slots)} slot${slots === 1 ? "" : "s"}.`, warning: null };
  }
  const waiting = [...demand].flatMap(([provider, letters]) => letters.slice(input.limits[provider] ?? 1)).sort();
  const slotText = [...demand.keys()].map((provider) => `${provider}: ${String(input.limits[provider] ?? 1)} slot${(input.limits[provider] ?? 1) === 1 ? "" : "s"}`).join(", ");
  const raise = queued.map(([provider]) => provider).join(" or ");
  return {
    reason: null,
    warning: `Phase ${String(phase)} has ${String(parts.length)} parts but only ${String(startable)} can run at once (${slotText}, from providers.pool maxConcurrent). Part${waiting.length === 1 ? "" : "s"} ${joinLetters(waiting)} ${waiting.length === 1 ? "starts" : "start"} when an earlier turn ends. Raise maxConcurrent for ${raise} in providers.pool to run more at once.`,
  };
}

export interface ParallelDecisionInput {
  readonly phase: number;
  /** `build.parallel.enabled`. */
  readonly setting: boolean;
  /** `build.parallel.maxParts`. */
  readonly maxParts: number;
  readonly gate: ParallelGateCheck;
  /** True for a light run (or a phase carried on light). */
  readonly light: boolean;
  /** True when the phase already has a turn that was built one part at a time (a sequential ledger entry). */
  readonly startedSequentially: boolean;
  /** The provider of each part's first turn, by letter index (A = 0), as `partTurnPlan` plans it. */
  readonly partProviders: readonly ProviderId[];
  /** The per-provider slot limits the parts scheduler is built with. A provider with no entry has 1, as in the scheduler. */
  readonly limits: Partial<Record<ProviderId, number>>;
  /** The phase spec's text, which declares each part's files. */
  readonly specMd: string;
  readonly submodules: boolean;
  readonly worktreeRoot: { readonly ok: true } | { readonly ok: false; readonly reason: string };
  /** True when the run has a test-suite gate, which the combined review needs. */
  readonly suiteGate: boolean;
  /** True when the run has a token cap. The cap counts only the turns of one part run, so parts are not used with it. */
  readonly tokenCap: boolean;
  /**
   * `build.parallel.interfaceSplit`. True: interface blocks in the spec's contract are read, and a split whose interface is incomplete, has a cycle or has two
   * parts claiming one file is refused. Absent or false = the decision is exactly what it was, and the blocks are only text.
   */
  readonly interfaceSplit?: boolean;
}

export type ParallelDecision =
  | {
      readonly parallel: true;
      readonly parts: readonly PartDeclaration[];
      /** Set when the pool limits stop some parts running at once (they wait for a slot). */
      readonly warning?: string;
      /** Only with `interfaceSplit`: the interfaces the spec declared (empty for independent parts). */
      readonly interfaces?: readonly PartInterface[];
    }
  | {
      readonly parallel: false;
      readonly reason: string;
      /** Only with `interfaceSplit`: the split was refused because of its interface (incomplete, a cycle, a file two parts claim). */
      readonly interfaceRefused?: true;
    };

/** The decision for one phase. Pure. */
export function decideParallel(input: ParallelDecisionInput): ParallelDecision {
  const no = (reason: string): ParallelDecision => ({ parallel: false, reason });
  if (!input.setting) return no("Parallel parts are switched off in the configuration.");
  if (!input.gate.allowed) return no(`Parallel parts are not used because ${input.gate.reason}.`);
  if (input.light) return no("Parallel parts are not used on a light run.");
  if (input.startedSequentially) return no(`Phase ${String(input.phase)} already started building one part at a time, so it stays sequential.`);
  const split = planPartSplit(input.specMd);
  if (!split.parallel) return no(`Parallel parts are not used: ${split.reason}`);
  // Two parts built at once work from the spec's contract between parts alone; without one they are built one after another.
  if (!hasContractSection(input.specMd)) return no(`Parallel parts are not used: ${CONTRACT_MISSING_REASON}`);
  let interfaces: readonly PartInterface[] | undefined;
  if (input.interfaceSplit === true) {
    const checked = checkInterfaceSplit(input.specMd, split.parts);
    if (!checked.ok) return { parallel: false, reason: `Parallel parts are not used: ${checked.reason}`, interfaceRefused: true };
    interfaces = checked.interfaces;
  }
  const queue = queueDecision(input.phase, split.parts, input);
  if (queue.reason !== null) return no(queue.reason);
  if (input.submodules) return no("Parallel parts are not used because the repository has submodules.");
  if (!input.worktreeRoot.ok) return no(`Parallel parts are not used: ${input.worktreeRoot.reason}`);
  if (split.parts.length > input.maxParts) return no(`The phase has ${String(split.parts.length)} parts, more than build.parallel.maxParts (${String(input.maxParts)}).`);
  if (!input.suiteGate) return no("Parallel parts are not used because the run has no test-suite gate to check the combined work.");
  if (input.tokenCap) return no("Parallel parts are not used on a run with a token cap, because the cap counts each part's turns only.");
  return { parallel: true, parts: split.parts, ...(queue.warning !== null ? { warning: queue.warning } : {}), ...(interfaces !== undefined ? { interfaces } : {}) };
}
