// The real mode's spend estimate: paper numbers from docs/osa/spec-discussion-v2.md section 8.3, NOT measurements.
export const A0_SPEC_TOKENS = 45_000; // v1's guess for today's spec stage; the pilot's own A0 numbers replace it (design F-24).
export const GRADER_TOKENS_PER_SPEC = 80_000; // two cold readers plus their reasoning and any repo reads; the design's 1.4M for 54 graded specs is about 26k each; this is a safe ceiling for A0 only.

export interface SpecPilotEstimate {
  readonly specs: number;
  readonly tokens: number;
  readonly usd: number;
  readonly usdPerMTok: number;
}

export function estimateSpecPilot(tasks: number, repeats: number, usdPerMTok: number): SpecPilotEstimate {
  const specs = tasks * repeats;
  const tokens = specs * (A0_SPEC_TOKENS + GRADER_TOKENS_PER_SPEC) + 12 * 20_000; // plus the grader controls: 12 reader calls
  return { specs, tokens, usd: (tokens / 1_000_000) * usdPerMTok, usdPerMTok };
}

export function renderSpecEstimate(e: SpecPilotEstimate): string {
  return [
    `Estimated spend: ${String(e.specs)} specs from arm A0 (no builds), about ${e.tokens.toLocaleString("en-US")} tokens, about $${e.usd.toFixed(2)} at an assumed $${String(e.usdPerMTok)} per million tokens.`,
    "Paper numbers (design section 8.3: A0 about 45k tokens a spec, unverified; graders about 80k a spec as a ceiling), NOT a measurement. With 6 repeats and 3 tasks (18 specs) the design expects about 1 to 3 million tokens for G0.",
    "Provider plans that bill by subscription use instead of tokens will show it as usage, not dollars.",
  ].join("\n");
}
