import type { ProviderId } from "../../domain/run.ts";

export interface ProviderNote {
  readonly optIn: boolean;
  readonly caveat: string | null;
}

export const KIRO_TERMS_NOTE =
  "Kiro's pricing page says third-party automation harnesses that route requests outside Kiro's native interfaces are not permitted. Confirm Kiro's terms before relying on it.";

/**
 * Maintained by hand, not read from the adapter registry: opt-in status and caveats are harnessify's own statement.
 * A test compares the keys with the registry's provider ids; a new provider needs a row here to be warned about.
 */
export const PROVIDER_NOTES: Readonly<Record<ProviderId, ProviderNote>> = Object.freeze({
  "claude-code": { optIn: false, caveat: null },
  "codex-cli": { optIn: false, caveat: null },
  "antigravity-cli": { optIn: false, caveat: null },
  "opencode-cli": { optIn: false, caveat: null },
  "copilot-cli": { optIn: false, caveat: "copilot-cli is experimental: it was written from GitHub's documentation and not yet run against the real CLI." },
  "kiro-cli": { optIn: true, caveat: KIRO_TERMS_NOTE },
});
