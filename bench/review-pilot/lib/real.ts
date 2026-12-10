// The real executor: one reviewer turn through Kiro CLI, built by the harness's own adapter (`KiroCliAdapter.buildInvocation`), so the
// flags, the trusted tools and the effort level are the harness's. It spends money. Two locks keep it from starting by accident:
//   1. it cannot be created without `confirmSpend: true`, which only the command line sets, from `--confirm-spend`;
//   2. it cannot be created, and so cannot start a process, inside a `node --test` run (NODE_TEST_CONTEXT is set there).
import { randomUUID } from "node:crypto";
import { KiroCliAdapter, kiroRunFinished } from "../../../src/adapters/kiro-cli.ts";
import type { TurnRequest } from "../../../src/domain/run.ts";
import { runProcess } from "../../../src/util/exec.ts";
import { WORK_DIR_PREFIX } from "./executor.ts";
import type { Executor, ReviewJob } from "./executor.ts";
import { BABY_PRD_PATH, COMPLETION_PATH, CONTEXT_PATH, SPEC_PATH } from "./prompt-input.ts";
import type { ExecResult, Usage } from "./types.ts";

export const REAL_MODEL = "claude-sonnet-5.5";
/** The context window Kiro lists for claude-sonnet-5.5 (`kiro-cli chat --list-models`), used to turn its percentage into tokens. */
export const CONTEXT_WINDOW_TOKENS = 1_000_000;
/** Text that only appears in an output if the reviewer went looking outside its repository for the pilot's hidden files. */
export const HIDDEN_MARKERS: readonly RegExp[] = [/review-pilot/i, /checker\.mjs/i, /\/fixed\/(?:src|test)\b/, /task\.json/];

export class RealRunRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RealRunRefused";
  }
}

export interface RealOptions {
  /** Must be the literal `true`. */
  readonly confirmSpend: boolean;
  readonly model?: string;
}

export function createRealExecutor(o: RealOptions): Executor {
  if (process.env["NODE_TEST_CONTEXT"] !== undefined) {
    throw new RealRunRefused("the real reviewer cannot be created inside a node --test run");
  }
  if (o.confirmSpend !== true) throw new RealRunRefused("a real review spends money and needs --confirm-spend");
  const model = o.model ?? REAL_MODEL;
  const adapter = new KiroCliAdapter();
  return {
    mode: "real",
    async review(job: ReviewJob): Promise<ExecResult> {
      const runId = randomUUID();
      const req: TurnRequest = {
        runId,
        phase: 1,
        turnIndex: 1,
        archetype: "reviewer",
        provider: "kiro-cli",
        tier: "verification-grade",
        modelOverride: model,
        repoDir: job.repoDir,
        specRef: { path: SPEC_PATH, sha256: "0".repeat(64) },
        priorRecord: null,
        prompt: job.prompt,
        timeoutMs: job.timeoutMs,
        babyPrdPath: BABY_PRD_PATH,
        contextPath: CONTEXT_PATH,
        expectedArtifactPath: COMPLETION_PATH,
        chatLogId: runId,
        chatLogGitignored: true,
      };
      const inv = adapter.buildInvocation(req);
      const t0 = Date.now();
      const raw = await runProcess({
        command: inv.command,
        args: inv.args,
        cwd: inv.cwd,
        stdin: inv.stdin ?? null,
        timeoutMs: job.timeoutMs,
        killTree: true,
        maxOutputBytes: 50_000_000,
      });
      const wallMs = Date.now() - t0;
      const outcome = adapter.interpretResult(raw);
      const stats = parseKiroStream(raw.stdout);
      const finished = kiroRunFinished(raw.stdout);
      const finalText = typeof finished?.["finalText"] === "string" ? finished["finalText"] : "";
      const usage: Usage = { credits: stats.credits, contextTokensPeak: stats.contextTokensPeak, estTokens: Math.round((job.prompt.length + raw.stdout.length) / 4) };
      const peeked = sawHiddenMaterial(raw.stdout, job.repoDir);
      if (!outcome.ok) {
        return { ok: false, failure: outcome.failure?.message ?? "the call failed", timedOut: raw.timedOut, wallMs, finalText, usage, peeked };
      }
      return { ok: true, failure: null, timedOut: false, wallMs, finalText, usage, peeked };
    },
  };
}

export interface KiroStreamStats {
  readonly credits: number | null;
  readonly contextTokensPeak: number | null;
  readonly meteringEvents: number;
}

/**
 * Reads a Kiro `stream-json` run. `meteringUsage` entries on `metadata` events are credits; they are summed over the run (each event
 * reports its own step). `contextUsagePercentage` is the context window's fill; the peak is kept and turned into tokens. Pure.
 */
export function parseKiroStream(stdout: string): KiroStreamStats {
  let credits = 0;
  let metered = 0;
  let peakPct: number | null = null;
  for (const line of stdout.split("\n")) {
    if (!line.startsWith("{")) continue;
    let ev: unknown;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof ev !== "object" || ev === null) continue;
    const data = (ev as { data?: unknown }).data;
    if (typeof data !== "object" || data === null) continue;
    const d = data as { meteringUsage?: unknown; contextUsagePercentage?: unknown };
    if (typeof d.contextUsagePercentage === "number" && (peakPct === null || d.contextUsagePercentage > peakPct)) peakPct = d.contextUsagePercentage;
    if (Array.isArray(d.meteringUsage)) {
      let any = false;
      for (const m of d.meteringUsage) {
        const v = (m as { value?: unknown } | null)?.value;
        if (typeof v === "number") {
          credits += v;
          any = true;
        }
      }
      if (any) metered += 1;
    }
  }
  return { credits: metered > 0 ? credits : null, contextTokensPeak: peakPct === null ? null : Math.round((peakPct / 100) * CONTEXT_WINDOW_TOKENS), meteringEvents: metered };
}

/** True when the output names a hidden pilot file, or another review's working folder than `repoDir`'s own. Pure. */
export function sawHiddenMaterial(output: string, repoDir: string): boolean {
  if (HIDDEN_MARKERS.some((re) => re.test(output))) return true;
  const own = repoDir.split("/").filter((p) => p.startsWith(WORK_DIR_PREFIX));
  const seen = output.match(new RegExp(`${WORK_DIR_PREFIX}[A-Za-z0-9]{4,}`, "g")) ?? [];
  return seen.some((name) => !own.includes(name));
}
