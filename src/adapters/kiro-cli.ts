// Kiro CLI (`kiro-cli chat`, verified against kiro-cli 3.8.0). Every flag below is from `kiro-cli chat --help` on that version, or from a live
// run on the verifying machine. A headless call streams one JSON object per line (`--output-format stream-json`); the outcome and the final
// answer are on its `runFinished` event.
//
//   kiro-cli chat --no-interactive --agent-engine v2 --trust-tools=<names> [--model <id>] --effort <level> [--resume-id <id>] --output-format stream-json   (the prompt on stdin)
//
// * The engine is pinned to v2. The help says a headless call uses v2 unless --trust-all-tools is given, and v2 and v3 name their tools differently.
// * A build turn runs in the project folder and trusts only the three v2 tool names a builder needs to edit files and run its checks (fs_read,
//   fs_write, execute_bash). A live build turn on Windows (Kiro CLI 3.8.0, engine v2) wrote files and ran a shell command with them.
// * A text call trusts no tool (`--trust-tools=`), and runs in an empty scratch folder (makeTextCall, via textCapabilities.emptyWorkingDirectory).
// * The prompt goes on stdin, not on the command line: with no prompt argument the CLI reads it from stdin (verified live, 3.8.0: a 400,000-byte
//   prompt came back with its final marker). An argument would hit Windows' ~32,000-character command-line limit (spawn ENAMETOOLONG), and it
//   would be parsed as a flag if it began with "-". No shell is involved either way.
// * Kiro creates its own session ids, so OSA cannot choose one for a new session; a reopen passes --resume-id.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { ModelTier } from "../domain/tiers.ts";
import type { ProviderId, RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import type { TextCapabilities, TextCapableAdapter, TextOutcome, TextRequest } from "../ports/text-provider.ts";
import { runProcess } from "../util/exec.ts";
import { resolveKiroCliPath } from "../verify/kiro-cli-path.ts";
import { buildProviderPreflightReport } from "../verify/preflight.ts";
import { KIRO_EXCLUDED_MODELS } from "./model-classes.ts";

/** `kiro-cli chat --effort` accepted values (help, 3.8.0). */
export const KIRO_EFFORT_VALUES = ["low", "medium", "high", "xhigh", "max"] as const;
export type KiroEffortValue = (typeof KIRO_EFFORT_VALUES)[number];

const TIER_TO_EFFORT: Readonly<Record<ModelTier, KiroEffortValue>> = {
  "research-grade": "high",
  "verification-grade": "high",
  "high-volume-low-effort": "low",
};

// The three tool names are verified by a live build turn on Windows (Kiro CLI 3.8.0, engine v2).
const BUILD_TRUSTED_TOOLS = "fs_read,fs_write,execute_bash";
const TEXT_TRUSTED_TOOLS = "";

/** Kiro's own sign-in check, printed by `chat` (and `whoami`) when there is no login. Matched on the words only. Found in kiro-cli.exe (byte search, Kiro CLI 3.8.0). */
const NOT_LOGGED_IN = /\bnot logged in\b/i;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseEvent(line: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(line);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** The data of the last `runFinished` event in a stream-json run, or null when the stream has none. Pure. */
export function kiroRunFinished(stdout: string): Record<string, unknown> | null {
  let finished: Record<string, unknown> | null = null;
  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    const event = parseEvent(line);
    if (event?.["type"] === "runFinished" && isRecord(event["data"])) finished = event["data"];
  }
  return finished;
}

/** One model `kiro-cli chat --list-models` offers. `kiroExcluded` marks a Kiro Excluded Model: listed with a warning (information only, still eligible for automatic choice). */
export interface KiroListedModel {
  readonly id: string;
  readonly description: string;
  readonly kiroExcluded: boolean;
}

/**
 * The models `kiro-cli chat --list-models -f json` offers, Kiro's Excluded Models included and flagged (see `kiroExcluded`). An unreadable
 * listing gives an empty list. Pure.
 */
export function parseKiroModelList(json: string): KiroListedModel[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  const models = isRecord(parsed) && Array.isArray(parsed["models"]) ? parsed["models"] : [];
  const listed: KiroListedModel[] = [];
  for (const model of models) {
    if (!isRecord(model)) continue;
    const id = model["model_id"];
    const description = typeof model["description"] === "string" ? model["description"] : "";
    if (typeof id !== "string" || id === "") continue;
    listed.push({ id, description, kiroExcluded: KIRO_EXCLUDED_MODELS.includes(id) || /Excluded Model/i.test(description) });
  }
  return listed;
}

/** The argv of a headless `chat` call. The prompt is not here: it is sent on the invocation's stdin. Pure. */
function kiroArgs(opts: { readonly trust: string; readonly model: string | null; readonly effort: KiroEffortValue; readonly resumeId: string | null }): string[] {
  const args = ["chat", "--no-interactive", "--agent-engine", "v2", `--trust-tools=${opts.trust}`];
  if (opts.model !== null) args.push("--model", opts.model);
  args.push("--effort", opts.effort);
  if (opts.resumeId !== null) args.push("--resume-id", opts.resumeId);
  args.push("--output-format", "stream-json");
  return args;
}

/** Whether a finished run succeeded, and why not if it did not. Shared by build turns and text calls; `turn` names which one in the message. Pure. */
function checkRun(raw: RawInvocationResult, turn: "build turn" | "text call"): { readonly run: Record<string, unknown> | null; readonly failure: InternalError | null } {
  const run = kiroRunFinished(raw.stdout);
  const details = { exitCode: raw.exitCode, signal: raw.signal, stderrExcerpt: raw.stderr.slice(0, 2000) };
  if (run === null) {
    if (NOT_LOGGED_IN.test(`${raw.stderr}\n${raw.stdout}`)) {
      return { run, failure: new InternalError(`kiro-cli is not signed in, so the ${turn} did not run (its own check says not logged in)`, details) };
    }
    return { run, failure: new InternalError(`kiro-cli's ${turn} produced no runFinished event`, { ...details, stdoutExcerpt: raw.stdout.slice(0, 2000) }) };
  }
  if (run["status"] !== "success") {
    return { run, failure: new InternalError(`kiro-cli's ${turn} ended with status ${String(run["status"])}`, { ...details, status: run["status"], stopReason: run["stopReason"] }) };
  }
  if (run["finalTextTruncated"] === true) {
    return { run, failure: new InternalError(`kiro-cli's ${turn} final reply was truncated, so it is unusable`, details) };
  }
  if (raw.exitCode !== 0) return { run, failure: new InternalError(`kiro-cli's ${turn} exited ${String(raw.exitCode)}`, details) };
  return { run, failure: null };
}

/** Provider adapter for Kiro CLI's headless `chat`. */
export class KiroCliAdapter implements ProviderAdapter, TextCapableAdapter {
  readonly id: ProviderId = "kiro-cli";
  /** No web search is claimed: Kiro's web tools were not verified headless. `emptyWorkingDirectory` makes every text call run in an empty folder. */
  readonly textCapabilities: TextCapabilities = { webSearch: false, execute: false, emptyWorkingDirectory: true };
  private readonly command: string;

  /** The program to start. Resolved when the adapter is created (see `resolveKiroCliPath`), so {@link buildInvocation} stays pure. */
  constructor(command: string = resolveKiroCliPath()) {
    this.command = command;
  }

  preflight(): Promise<PreflightReport> {
    return buildProviderPreflightReport("kiro-cli");
  }

  /**
   * The models Kiro offers (`chat --list-models -f json`, the same listing `osa doctor` shows). Runs in a NEW EMPTY temporary folder, never the
   * project's, so nothing there (its MCP servers, its steering files) starts. Throws when the listing fails, times out or lists no model; the folder
   * is removed either way.
   */
  async listModels(run: typeof runProcess = runProcess): Promise<KiroListedModel[]> {
    const scratch = await mkdtemp(join(tmpdir(), "osa-kiro-models-"));
    try {
      const raw = await run({ command: this.command, args: ["chat", "--list-models", "-f", "json"], cwd: scratch, timeoutMs: 60_000 });
      if (raw.timedOut || raw.exitCode !== 0) throw new InternalError(`kiro-cli's model list did not finish (exit ${String(raw.exitCode)})`, { exitCode: raw.exitCode, timedOut: raw.timedOut, stderrExcerpt: raw.stderr.slice(0, 2000) });
      const listed = parseKiroModelList(raw.stdout);
      if (listed.length === 0) throw new InternalError("kiro-cli listed no models", { stdoutExcerpt: raw.stdout.slice(0, 2000) });
      return listed;
    } finally {
      await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  resolveEffort(tier: ModelTier): KiroEffortValue {
    const effort = TIER_TO_EFFORT[tier];
    if (effort === undefined) {
      throw new InternalError(`KiroCliAdapter.resolveEffort: unreachable tier "${tier}"`, { tier });
    }
    return effort;
  }

  /** A build turn: runs in the project folder with the build tool names trusted, and resumes only a session it was given to reopen. The prompt goes on stdin. */
  buildInvocation(req: TurnRequest): Invocation {
    const resumeId = req.session?.mode === "reopen" ? req.session.id : null;
    return {
      command: this.command,
      args: kiroArgs({ trust: BUILD_TRUSTED_TOOLS, model: req.modelOverride, effort: this.resolveEffort(req.tier), resumeId }),
      env: {},
      cwd: req.repoDir,
      stdin: req.prompt,
    };
  }

  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("kiro-cli turn timed out", { exitCode: raw.exitCode, signal: raw.signal }) };
    const { failure } = checkRun(raw, "build turn");
    return failure === null ? { ok: true, record: null, failure: null } : { ok: false, record: null, failure };
  }

  /** A text call: no tool is trusted, the call runs in the folder it is given (makeTextCall supplies an empty one), and the prompt goes on stdin. */
  buildTextInvocation(req: TextRequest): Invocation {
    return {
      command: this.command,
      args: kiroArgs({ trust: TEXT_TRUSTED_TOOLS, model: req.modelOverride, effort: this.resolveEffort(req.tier), resumeId: null }),
      env: {},
      cwd: req.cwd,
      stdin: req.prompt,
    };
  }

  /** The answer is the `finalText` of the `runFinished` event, and only when the reply is complete. */
  interpretTextResult(raw: RawInvocationResult): TextOutcome {
    if (raw.timedOut) return { ok: false, text: null, failure: new TurnTimeoutError("kiro-cli text call timed out", { exitCode: raw.exitCode, signal: raw.signal }) };
    const { run, failure } = checkRun(raw, "text call");
    if (run === null || failure !== null) {
      return { ok: false, text: null, failure: failure ?? new InternalError("kiro-cli text call produced no runFinished event", { stdoutExcerpt: raw.stdout.slice(0, 2000) }) };
    }
    const text = run["finalText"];
    if (typeof text !== "string" || text.trim() === "") {
      return { ok: false, text: null, failure: new InternalError("kiro-cli text call produced no answer text", { stdoutExcerpt: raw.stdout.slice(0, 2000) }) };
    }
    return { ok: true, text, failure: null };
  }
}
