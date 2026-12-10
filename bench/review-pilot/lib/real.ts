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
      const usage: Usage = { credits: stats.credits, contextTokensEnd: stats.contextTokensEnd, estTokens: Math.round((job.prompt.length + raw.stdout.length) / 4) };
      const peekedAt = hiddenMaterialSeen(raw.stdout, job.repoDir);
      const peeked = peekedAt !== null;
      if (!outcome.ok) {
        return { ok: false, failure: outcome.failure?.message ?? "the call failed", timedOut: raw.timedOut, wallMs, finalText, usage, peeked, peekedAt, stream: raw.stdout };
      }
      return { ok: true, failure: null, timedOut: false, wallMs, finalText, usage, peeked, peekedAt, stream: raw.stdout };
    },
  };
}

export interface KiroStreamStats {
  readonly credits: number | null;
  readonly contextTokensEnd: number | null;
  readonly meteringEvents: number;
}

/**
 * Reads a Kiro `stream-json` run. `meteringUsage` entries on `metadata` events are credits; they are summed over the run (each event
 * reports its own step). `contextUsagePercentage` is the context window's fill; the LAST value is kept (the first event of a run reads the empty session, not the work) and turned into tokens. Pure.
 */
export function parseKiroStream(stdout: string): KiroStreamStats {
  let credits = 0;
  let metered = 0;
  let lastPct: number | null = null;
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
    if (typeof d.contextUsagePercentage === "number") lastPct = d.contextUsagePercentage;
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
  return { credits: metered > 0 ? credits : null, contextTokensEnd: lastPct === null ? null : Math.round((lastPct / 100) * CONTEXT_WINDOW_TOKENS), meteringEvents: metered };
}

/**
 * Why the output counts as a look at hidden material: it names a hidden pilot file, or another review's working folder than `repoDir`'s
 * own. Returns the matched text, or null when it shows nothing of the kind. Pure.
 */
export function hiddenMaterialSeen(output: string, repoDir: string): string | null {
  // The agent's words arrive in small chunks, and a chunk can end inside a name, so the text is also searched joined.
  const joined = streamText(output);
  for (const haystack of [output, joined]) {
    for (const re of HIDDEN_MARKERS) {
      const m = re.exec(haystack);
      if (m !== null) return `${m[0]} (near: ${haystack.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, " ")})`;
    }
  }
  const own = repoDir.split("/").filter((p) => p.startsWith(WORK_DIR_PREFIX));
  const seen = `${output}\n${joined}`.match(new RegExp(`${WORK_DIR_PREFIX}[A-Za-z0-9]{4,}`, "g")) ?? [];
  // A name cut short by a chunk boundary is a prefix of the review's own folder name.
  const other = seen.find((name) => !own.some((o) => o.startsWith(name)));
  return other === undefined ? null : `another review's folder ${other}`;
}

/** The agent's message and thought chunks of a Kiro stream, joined in order. Pure. */
export function streamText(stdout: string): string {
  const parts: string[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.startsWith("{")) continue;
    try {
      const ev = JSON.parse(line) as { data?: { update?: { sessionUpdate?: string; content?: { text?: unknown } } } };
      const u = ev.data?.update;
      if ((u?.sessionUpdate === "agent_message_chunk" || u?.sessionUpdate === "agent_thought_chunk") && typeof u.content?.text === "string") parts.push(u.content.text);
    } catch {
      // not a JSON line
    }
  }
  return parts.join("");
}
