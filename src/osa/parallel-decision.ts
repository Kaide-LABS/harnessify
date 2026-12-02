// Decides, for one phase, whether its parts may be built at once (SW5 build plan, section 3, step 10). Pure: the caller reads the spec, the ledger,
// the submodules, the worktree root and the pool, and passes the results in. The checks run in the order of section 3; the first one that fails gives
// the reason, as one plain sentence. Nothing is decided here that a later check would have to undo.

import { planPartSplit, type PartDeclaration } from "../dispatch/part-split.ts";
import type { ParallelGateCheck } from "./parallel-gate.ts";

const MIN_FREE_SLOTS = 2;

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
  /** The slots that can run builder turns in the pool (reviewer-only providers do not count). See `builderSlotsFor` in pipeline.ts. */
  readonly freeSlots: number;
  /** The phase spec's text, which declares each part's files. */
  readonly specMd: string;
  readonly submodules: boolean;
  readonly worktreeRoot: { readonly ok: true } | { readonly ok: false; readonly reason: string };
  /** True when the run has a test-suite gate, which the combined review needs. */
  readonly suiteGate: boolean;
  /** True when the run has a token cap. The cap counts only the turns of one part run, so parts are not used with it. */
  readonly tokenCap: boolean;
}

export type ParallelDecision = { readonly parallel: true; readonly parts: readonly PartDeclaration[] } | { readonly parallel: false; readonly reason: string };

/** The decision for one phase. Pure. */
export function decideParallel(input: ParallelDecisionInput): ParallelDecision {
  const no = (reason: string): ParallelDecision => ({ parallel: false, reason });
  if (!input.setting) return no("Parallel parts are switched off in the configuration.");
  if (!input.gate.allowed) return no(`Parallel parts are not used because ${input.gate.reason}.`);
  if (input.light) return no("Parallel parts are not used on a light run.");
  if (input.startedSequentially) return no(`Phase ${String(input.phase)} already started building one part at a time, so it stays sequential.`);
  if (input.freeSlots < MIN_FREE_SLOTS) return no(`Parallel parts need at least ${String(MIN_FREE_SLOTS)} free provider slots, and the pool has ${String(input.freeSlots)}.`);
  const split = planPartSplit(input.specMd);
  if (!split.parallel) return no(`Parallel parts are not used: ${split.reason}`);
  if (input.submodules) return no("Parallel parts are not used because the repository has submodules.");
  if (!input.worktreeRoot.ok) return no(`Parallel parts are not used: ${input.worktreeRoot.reason}`);
  if (split.parts.length > input.maxParts) return no(`The phase has ${String(split.parts.length)} parts, more than build.parallel.maxParts (${String(input.maxParts)}).`);
  if (!input.suiteGate) return no("Parallel parts are not used because the run has no test-suite gate to check the combined work.");
  if (input.tokenCap) return no("Parallel parts are not used on a run with a token cap, because the cap counts each part's turns only.");
  return { parallel: true, parts: split.parts };
}
