// The build-turn stall window and hard ceiling, and how they are resolved from config. The defaults live here and only here: the
// `turn_stall_ms` fields of RunConfig and DriveConfig are optional with no schema default, so hand-built fixtures keep typechecking and
// there is a single place that decides what "absent" means.

/** Default stall window: a build turn with no sign of life for this long is stopped. */
export const DEFAULT_TURN_STALL_MS = 600_000;
/** Default hard ceiling on one build turn's total time. */
export const DEFAULT_TURN_CEILING_MS = 7_200_000;

/** The resolved monitoring windows of one build turn. */
export interface TurnLimits {
  readonly ceilingMs: number;
  readonly stallMs: number;
  readonly pollMs: number;
}

/** min(5000, max(50, floor(stallMs / 4))): about four probe rounds per stall window, never more often than every 50 ms or rarer than 5 s. */
export function derivePollMs(stallMs: number): number {
  return Math.min(5000, Math.max(50, Math.floor(stallMs / 4)));
}

/** A stall window longer than the ceiling is clamped to it, so the ceiling decides. Pure. */
export function resolveTurnLimits(i: { readonly timeoutMs: number; readonly stallMs?: number | undefined }): TurnLimits {
  const stallMs = Math.min(i.stallMs ?? DEFAULT_TURN_STALL_MS, i.timeoutMs);
  return { ceilingMs: i.timeoutMs, stallMs, pollMs: derivePollMs(stallMs) };
}

/** The limits a parsed `OsaConfig.providers` block gives. */
export function effectiveTurnLimits(p: { readonly turnTimeoutMs: number; readonly turnStallMs: number }): TurnLimits {
  return resolveTurnLimits({ timeoutMs: p.turnTimeoutMs, stallMs: p.turnStallMs });
}
