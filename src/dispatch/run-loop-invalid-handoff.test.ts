// A hand-over record that fails validation (here: the required `halt` key is missing) gets one repair re-ask naming the field, then the run goes on.
// Fake providers and fake processes only.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { InternalError } from "../domain/errors.ts";
import type { HandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { runDispatch } from "./run-loop.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OK_RAW: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };

async function git(dir: string, args: readonly string[]): Promise<void> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 120_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
}
async function commitFile(dir: string, rel: string, content: string): Promise<void> {
  await writeFile(`${dir}/${rel}`, content, "utf8");
  await git(dir, ["add", rel]);
  await git(dir, ["commit", "--quiet", "-m", `add ${rel}`]);
}

class FakeAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  readonly seen: TurnRequest[] = [];
  constructor(id: ProviderId) {
    this.id = id;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.seen.push(req);
    return { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    return raw.exitCode === 0 ? { ok: true, record: null, failure: null } : { ok: false, record: null, failure: new InternalError("failed") };
  }
}

function healthyPreflight(): Promise<PreflightSummary> {
  const p = (provider: "claude-code" | "codex-cli") => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] });
  return Promise.resolve({ node: { found: true, version: "24.15.0", inRange: true }, git: { found: true, version: "2.54.0", inRange: true }, providers: [p("claude-code"), p("codex-cli")], ok: true, problems: [] } as unknown as PreflightSummary);
}

test("an executor record without the required halt key is repaired in the same turn slot: the retry names the field, the phase completes", async () => {
  const dir = await mkdtemp(`${tmpdir()}/osa-invalid-handoff-`);
  try {
    await git(dir, ["init", "--quiet", "-b", "main"]);
    await git(dir, ["config", "user.email", "t@example.com"]);
    await git(dir, ["config", "user.name", "T"]);
    await commitFile(dir, "PHASE_1_SPEC.md", "spec\n");
    await commitFile(dir, "baby_prd.md", "prd\n");
    await commitFile(dir, "context.md", "ctx\n");
    const refs = [
      { path: "baby_prd.md", sha256: await sha256File(`${dir}/baby_prd.md`) },
      { path: "context.md", sha256: await sha256File(`${dir}/context.md`) },
      { path: "PHASE_1_SPEC.md", sha256: await sha256File(`${dir}/PHASE_1_SPEC.md`) },
    ];
    const claude = new FakeAdapter("claude-code");
    const codex = new FakeAdapter("codex-cli");
    const adapters: Partial<AdapterRegistry> = { "claude-code": claude, "codex-cli": codex };
    const config: RunConfig = {
      run_id: RUN_ID, repo_dir: dir, executor_providers: ["claude-code", "codex-cli"], reviewer_provider: null, turn_timeout_ms: 60_000,
      phase: 1, spec_path: "PHASE_1_SPEC.md", baby_prd_path: "baby_prd.md", context_path: "context.md", is_final_phase: false, chat_log_gitignored: true,
    };
    const all = () => [...claude.seen, ...codex.seen].sort((a, b) => a.turnIndex - b.turnIndex);
    let breakFirst = true;
    const runProcessFn: typeof runProcess = async () => {
      const req = all().at(-1) as TurnRequest;
      const path = handoffPath(dir, RUN_ID, 1, req.turnIndex, req.archetype, req.provider);
      const file = `${req.archetype}-${String(req.turnIndex)}.txt`;
      await commitFile(dir, req.archetype === "reviewer" ? "PHASE_2_SPEC.md" : file, "x\n");
      const written = req.archetype === "reviewer" ? [{ path: "PHASE_2_SPEC.md", sha256: await sha256File(`${dir}/PHASE_2_SPEC.md`) }] : [];
      const record = {
        schema_version: 1, run_id: RUN_ID, phase: 1, turn_index: req.turnIndex, role: req.archetype, provider: req.provider, model_tier: "high-volume-low-effort",
        started_at: "2026-08-16T10:00:00Z", completed_at: "2026-08-16T10:05:00Z",
        repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
        spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) }, artifacts_read: refs, artifacts_written: written,
        status: "completed", work_done: "did work", next_steps: [], open_questions: [], halt: null,
      } as unknown as Record<string, unknown> & HandoffRecord;
      if (breakFirst) {
        breakFirst = false;
        delete (record as Record<string, unknown>)["halt"];
      }
      const { mkdir } = await import("node:fs/promises");
      const { dirname } = await import("node:path");
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, "utf8");
      return OK_RAW;
    };

    const result = await runDispatch(config, { adapters, runProcessFn, preflightFn: healthyPreflight });
    assert.equal(result.ok, true, result.problems.join("; "));
    const first = all()[0] as TurnRequest;
    const second = all()[1] as TurnRequest;
    assert.equal(first.turnIndex, 0);
    assert.equal(second.turnIndex, 1);
    assert.equal(second.archetype, "executor");
    assert.match(second.prompt, /RETRY NOTICE: your prior attempt wrote a hand-over record that OSA could not accept/);
    assert.match(second.prompt, /halt/);
    assert.match(second.prompt, /"halt": null/);
    assert.ok(result.turns.some((t) => t.status === "failed"), "the rejected attempt is listed as failed");
    await readFile(handoffPath(dir, RUN_ID, 1, 1, "executor", second.provider), "utf8");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
