// The spec chain's provider policy, kept free of heavy imports so `osa doctor` can use it: what to warn about, and where a failed step goes next.

import type { OsaConfig } from "../domain/osa-config.ts";
import type { ProviderId } from "../domain/run.ts";

/** Shown by doctor and written to the run log whenever Antigravity is configured anywhere in the chain. */
export const ANTIGRAVITY_WARNING = "Antigravity: no web search, long-output timeouts observed";

/** One warning per chain slot that names Antigravity (it is allowed only when set explicitly). Pure. */
export function chainWarnings(cfg: OsaConfig["specChain"]): string[] {
  if (cfg.depth === "off") return [];
  const slots: [string, ProviderId][] = [["step 6", cfg.step6Provider], ["step 7", cfg.step7Provider], ["step 8", cfg.step8Provider], ...cfg.fallbackProviders.map((p): [string, ProviderId] => ["a fallback", p])];
  return slots.filter(([, p]) => p === "antigravity-cli").map(([where]) => `${ANTIGRAVITY_WARNING} (specChain: ${where})`);
}

/**
 * The provider a step retries on once `failed` has failed it: the first of `candidates` that is not `failed`, satisfies `allowed` and (when given)
 * `prefer`. `null` when none does. Pure.
 */
export function pickFallback(candidates: readonly ProviderId[], failed: ProviderId, allowed: (q: ProviderId) => boolean, prefer?: (q: ProviderId) => boolean): ProviderId | null {
  const ok = candidates.filter((q) => q !== failed && allowed(q));
  return (prefer === undefined ? undefined : ok.find(prefer)) ?? ok[0] ?? null;
}
