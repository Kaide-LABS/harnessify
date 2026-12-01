// Provider routing for research (WS3.2): research runs on the providers' OWN built-in web search, so the
// researcher must be a seat whose provider has one. If the first seat lacks it, route to the other and say so
// (`research_routed`). The reviewer is always the OTHER seat -- a different provider when the pair has two, otherwise a different model of the
// same provider (src/domain/independence.ts ranks how independent that is; it is reported, never refused).

import { StageError } from "../domain/errors.ts";
import type { ProviderId } from "../domain/run.ts";

/** Who researches and who checks, and whether the choice differs from the default. */
export interface ResearchRouting {
  readonly researcher: ProviderId;
  readonly reviewer: ProviderId;
  /** The model each uses (`null` = the provider's default). */
  readonly researcherModel: string | null;
  readonly reviewerModel: string | null;
  /** The researcher is not the first seat because the first seat's provider has no built-in web search (or can read local files while browsing). */
  readonly routedAway: boolean;
  /** The reviewer can open sources itself; if not, its check is consistency-only (reported as degraded). */
  readonly reviewerHasWebSearch: boolean;
  readonly reason: string;
}

/** Optional pins from `research.researcher` / `research.crossChecker`: either side, any provider (the researcher's must have web search). */
export interface ResearchOverrides {
  readonly researcher?: { readonly provider: ProviderId; readonly model: string | null } | undefined;
  readonly reviewer?: { readonly provider: ProviderId; readonly model: string | null } | undefined;
}

/**
 * Chooses researcher and reviewer from the run's two seats. Throws {@link StageError} loudly only when neither seat's provider has web search
 * (research would be unverifiable). When both seats are the same provider, the second seat researches and the first (stronger) seat checks.
 */
export function chooseResearchProviders(
  pair: readonly [ProviderId, ProviderId],
  hasWebSearch: (p: ProviderId) => boolean,
  /** True for a provider whose web-enabled call has NO file access at all (the researcher reads the most untrusted pages). */
  hasNoFileAccess: (p: ProviderId) => boolean = () => false,
  /** The model of each seat. */
  models: readonly [string | null, string | null] = [null, null],
  /** Pins for either side; a pinned side is used as named and is never routed away. */
  overrides: ResearchOverrides = {},
): ResearchRouting {
  const pinR = overrides.researcher;
  const pinC = overrides.reviewer;
  if (pinR !== undefined && !hasWebSearch(pinR.provider)) {
    throw new StageError(
      `research.researcher is ${pinR.provider}, which has no built-in web search, so research cannot be done on a verifiable footing. Name a provider with web search (Claude Code or Codex CLI).`,
      { researcher: pinR.provider },
    );
  }
  if (pinR !== undefined && pinC !== undefined) {
    return {
      researcher: pinR.provider,
      reviewer: pinC.provider,
      researcherModel: pinR.model,
      reviewerModel: pinC.model,
      routedAway: false,
      reviewerHasWebSearch: hasWebSearch(pinC.provider),
      reason: `the researcher (${pinR.provider}) and the cross-checker (${pinC.provider}) are named in the config.`,
    };
  }
  const base = chooseFromPair(pair, hasWebSearch, hasNoFileAccess, models);
  if (pinR === undefined && pinC === undefined) return base;
  const researcher = pinR?.provider ?? base.researcher;
  const reviewer = pinC?.provider ?? base.reviewer;
  return {
    researcher,
    reviewer,
    researcherModel: pinR !== undefined ? pinR.model : base.researcherModel,
    reviewerModel: pinC !== undefined ? pinC.model : base.reviewerModel,
    routedAway: pinR !== undefined ? false : base.routedAway,
    reviewerHasWebSearch: hasWebSearch(reviewer),
    reason: pinR !== undefined || pinC !== undefined ? `${pinR !== undefined ? "the researcher" : "the cross-checker"} is named in the config; the other side is ${base.reason}` : base.reason,
  };
}

/** The facts {@link pickResearchSwarm} needs; the caller reads them from the registry, the pool and the chosen cross-checker. */
export interface ResearchSwarmInput {
  /** The providers of `providers.pool`, in pool order. */
  readonly pool: readonly ProviderId[];
  /** The cross-checker's provider; it is never leased, so the check stays independent of the research. */
  readonly crossChecker: ProviderId;
  readonly hasWebSearch: (p: ProviderId) => boolean;
  /** The same no-file-access check the researcher choice uses; it decides only the warning, not eligibility. */
  readonly hasNoFileAccess: (p: ProviderId) => boolean;
}

/**
 * The providers a research swarm may lease, in pool order: in the pool, with built-in web search, and not the cross-checker's provider. A provider
 * that can read local files while browsing is allowed here because the user listed it in the pool (see {@link swarmFileAccessWarnings}). Null when
 * none remains (the run then does not use a swarm). Pure.
 */
export function pickResearchSwarm(input: ResearchSwarmInput): ProviderId[] | null {
  const eligible = input.pool.filter((p) => p !== input.crossChecker && input.hasWebSearch(p));
  return eligible.length > 0 ? eligible : null;
}

/** Names providers for a sentence: `a`, `a and b`, `a, b and c`. Pure. */
export function joinProviderNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1] ?? ""}`;
}

/** One warning per swarm provider that can read local files while browsing. Pure. */
export function swarmFileAccessWarnings(swarm: readonly ProviderId[], hasNoFileAccess: (p: ProviderId) => boolean): string[] {
  return swarm.filter((p) => !hasNoFileAccess(p)).map((p) => `${p} researches in the swarm because you listed it in providers.pool. It can read files on this machine while browsing the web.`);
}

function chooseFromPair(
  pair: readonly [ProviderId, ProviderId],
  hasWebSearch: (p: ProviderId) => boolean,
  hasNoFileAccess: (p: ProviderId) => boolean,
  models: readonly [string | null, string | null],
): ResearchRouting {
  const [first, second] = pair;
  const withWeb = ([0, 1] as const).filter((i) => hasWebSearch(pair[i]));
  let researcherIdx: 0 | 1;
  if (withWeb.length === 0) {
    throw new StageError(
      `Neither ${first} nor ${second} has a built-in web search tool, so research cannot be done on a verifiable footing. ` +
        "Use a provider with web search (Claude Code or Codex CLI) for at least one seat, or set research.enabled to false.",
      { pair },
    );
  }
  if (first === second) {
    researcherIdx = 1; // the same provider twice: the second seat researches, the first (stronger) seat checks
  } else {
    // Prefer the provider that cannot read local files: it is the one fetching many attacker-controllable pages.
    researcherIdx = withWeb.find((i) => hasNoFileAccess(pair[i])) ?? (withWeb[0] as 0 | 1);
  }
  const reviewerIdx = researcherIdx === 0 ? 1 : 0;
  const researcher = pair[researcherIdx];
  const reviewer = pair[reviewerIdx];
  const routedAway = first !== second && researcherIdx !== 0;
  return {
    researcher,
    reviewer,
    researcherModel: models[researcherIdx],
    reviewerModel: models[reviewerIdx],
    routedAway,
    reviewerHasWebSearch: hasWebSearch(reviewer),
    reason: routedAway
      ? hasWebSearch(first)
        ? `${second} researches because ${first} can read local files while browsing; ${second} cannot.`
        : `${first} has no built-in web search; research routed to ${second}.`
      : `${researcher} has built-in web search.`,
  };
}
