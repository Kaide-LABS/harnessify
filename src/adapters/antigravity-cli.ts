// Implements PHASE_11_SPEC.md §4 and §6.2.
//
// Drives `agy` only through its print-mode CLI contract. Conversation continuation, interactive
// prompting, and terminal sandboxing flags are never emitted: turns must remain isolated and able
// to use git. The stream-json invocation's flag SHAPE was corrected against a live invocation
// contract rejection from the installed agy v1.1.27 binary (PHASE_11 AC-A5) -- the initial
// argument order placed `--print` immediately before `--input-format`, which agy's own parser
// treated as `--print`'s attached value rather than a separate flag. Not yet re-verified
// end-to-end against a live model response; that remains AC-A5's outstanding requirement.

import { InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { ModelTier } from "../domain/tiers.ts";
import type { ProviderId, RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { buildProviderPreflightReport } from "../verify/preflight.ts";

/** `agy --effort` accepted values. */
export const ANTIGRAVITY_EFFORT_VALUES = ["low", "medium", "high"] as const;
export type AntigravityEffortValue = (typeof ANTIGRAVITY_EFFORT_VALUES)[number];

const TIER_TO_EFFORT: Readonly<Record<ModelTier, AntigravityEffortValue>> = {
  "research-grade": "high",
  "verification-grade": "high",
  "high-volume-low-effort": "low",
};

function buildStreamJsonStdin(prompt: string): string {
  return `${JSON.stringify({ event: "user", message: { content: prompt } })}\n`;
}

function parseEvent(line: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(line);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/** Provider adapter for Antigravity CLI print mode. */
export class AntigravityCliAdapter implements ProviderAdapter {
  readonly id: ProviderId = "antigravity-cli";

  preflight(): Promise<PreflightReport> {
    return buildProviderPreflightReport("antigravity-cli");
  }

  resolveEffort(tier: ModelTier): AntigravityEffortValue {
    const effort = TIER_TO_EFFORT[tier];
    if (effort === undefined) {
      throw new InternalError(`AntigravityCliAdapter.resolveEffort: unreachable tier "${tier}"`, { tier });
    }
    return effort;
  }

  buildInvocation(req: TurnRequest): Invocation {
    // `--print` must never be immediately followed by another flag: agy's own CLI parser treats
    // it as taking an attached value (`--print='...'`) and, when given bare, greedily consumes
    // whatever token comes next on the command line as that value -- even another `--flag` --
    // rather than treating it as a standalone boolean. Reproduced directly against the installed
    // `agy` binary (PHASE_11 AC-A5): `agy --print --input-format text` fails with "agy: --print
    // took \"--input-format\" as its prompt". This adapter supplies the prompt via stdin
    // (stream-json), never on argv, so `--print` is placed last with nothing after it, and no
    // value is ever attached to it.
    const args = [
      "--input-format", "stream-json", "--output-format", "stream-json",
      "--disable-slash-commands", "--dangerously-skip-permissions", "--effort", this.resolveEffort(req.tier),
      "--print-timeout", `${String(req.timeoutMs)}ms`,
    ];
    if (req.modelOverride !== null) args.push("--model", req.modelOverride);
    args.push("--print");
    return { command: "agy", args, env: {}, cwd: req.repoDir, stdin: buildStreamJsonStdin(req.prompt) };
  }

  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("antigravity-cli turn timed out", { exitCode: raw.exitCode, signal: raw.signal }) };
    let result: Record<string, unknown> | null = null;
    for (const line of raw.stdout.split("\n")) {
      if (line.trim() === "") continue;
      const event = parseEvent(line);
      if (event?.["event"] === "result") result = event;
    }
    if (result === null) return { ok: false, record: null, failure: new InternalError("antigravity-cli produced no result event", { stdoutExcerpt: raw.stdout.slice(0, 2000) }) };
    const status = result["status"];
    if (status !== "SUCCESS") {
      const message = status === "WAITING" ? "antigravity-cli reported WAITING; permission handling stalled despite --dangerously-skip-permissions" : `antigravity-cli reported result status ${String(status)}`;
      return { ok: false, record: null, failure: new InternalError(message, { status, error: result["error"], exitCode: raw.exitCode, signal: raw.signal }) };
    }
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(`antigravity-cli exited ${String(raw.exitCode)}`, { exitCode: raw.exitCode, signal: raw.signal, stderrExcerpt: raw.stderr.slice(0, 2000) }) };
    return { ok: true, record: null, failure: null };
  }
}
