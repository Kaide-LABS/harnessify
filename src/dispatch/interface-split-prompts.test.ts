// `build.parallel.interfaceSplit`: what each builder of a part is told about the interfaces of the spec, through `runParts` with real git worktrees and a fake
// provider. The parts depend on each other (A to B to C) and are all started at once: every fake turn waits until every part's turn is in flight, so the test
// fails (by timeout) if a dependent part were made to wait for its provider.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { InternalError, TurnTimeoutError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import { RunConfig as RunConfigSchema } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import { runParts, type PartsRunDeps, type PartsRunInput } from "./parts-swarm.ts";

const GIT_TIMEOUT_MS = 120_000;
const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const IDS = ["3fa85f64-5717-4562-b3fc-2c963f66afa1", "3fa85f64-5717-4562-b3fc-2c963f66afa2", "3fa85f64-5717-4562-b3fc-2c963f66afa3", "3fa85f64-5717-4562-b3fc-2c963f66afa4", "3fa85f64-5717-4562-b3fc-2c963f66afa5"] as const;
const LETTERS = ["A", "B", "C", "D", "E"] as const;
const EXIT_OK: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
const TEMPLATE = RunConfigSchema.parse({
  run_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  repo_dir: "/template/unused",
  executor_providers: ["claude-code", "codex-cli"],
  turn_timeout_ms: 60_000,
  phase: 1,
  spec_path: "PHASE_1_SPEC.md",
  baby_prd_path: "baby_prd.md",
  context_path: "context.md",
});

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  return result.stdout;
}

async function commitFile(dir: string, relPath: string, content: string, message: string): Promise<void> {
  await writeFile(join(dir, relPath), content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}


const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "..", "osa", "interface-split-fixtures");
const fixture = (name: string): string => readFileSync(join(FIXTURES, `${name}.md`), "utf8").replace(/\r\n/g, "\n");

async function makeRepo(spec: string): Promise<{ repoDir: string; baseSha: string; rootDir: string }> {
  const repoDir = await realpath(await mkdtemp(join(tmpdir(), "osa-is-prompts-repo-")));
  const rootDir = await realpath(await mkdtemp(join(tmpdir(), "osa-is-prompts-root-")));
  await git(repoDir, ["init", "--quiet", "-b", "main"]);
  await git(repoDir, ["config", "user.email", "test@example.com"]);
  await git(repoDir, ["config", "user.name", "Test"]);
  await commitFile(repoDir, ".gitignore", "node_modules/\n", "ignore");
  await commitFile(repoDir, "PHASE_1_SPEC.md", spec, "add spec");
  await commitFile(repoDir, "baby_prd.md", "baby prd content\n", "add baby_prd.md");
  await commitFile(repoDir, "context.md", "context content\n", "add context.md");
  return { repoDir, baseSha: (await git(repoDir, ["rev-parse", "HEAD"])).trim(), rootDir };
}

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: [
      { provider: "claude-code", cliFound: true, version: "2.1.211", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] },
      { provider: "codex-cli", cliFound: true, version: "0.128.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] },
    ],
    ok: true,
    problems: [],
  });
}

class FakeAdapter implements ProviderAdapter {
  readonly id: ProviderId;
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
    return { command: "fake-cli", args: [req.provider], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.timedOut) return { ok: false, record: null, failure: new TurnTimeoutError("fake-cli timed out") };
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

function draft(runId: string, reads: readonly FileRef[], written: readonly FileRef[]): HandoffRecord {
  return {
    schema_version: 1,
    run_id: runId,
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "claude-code",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...reads],
    artifacts_written: [...written],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

interface Seen {
  readonly part: string;
  readonly prompt: string;
  readonly hasNodeModules: boolean;
}

/** A fake provider: each turn commits one file in the worktree and writes the hand-over record. `seen` logs what the builder was told and whether it had node_modules. */
function provider(runIdOf: (part: string) => string, expected: number) {
  const seen: Seen[] = [];
  let open: () => void = () => undefined;
  const allStarted = new Promise<void>((resolve) => {
    open = resolve;
  });
  const runProcessFn: typeof runProcess = async (o) => {
    const part = basename(o.cwd);
    const prompt = o.stdin ?? "";
    seen.push({ part, prompt, hasNodeModules: existsSync(join(o.cwd, "node_modules")) });
    if (seen.length >= expected) open();
    // Every part's first turn must be in flight before any of them finishes: a dependent part is not made to wait for its provider.
    let timer: NodeJS.Timeout | undefined;
    const never = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("the other parts' turns never started")), 20_000);
    });
    await Promise.race([allStarted, never]).finally(() => clearTimeout(timer));
    const file = `${part}.txt`;
    await commitFile(o.cwd, file, `${file}\n`, `${part} turn`);
    const reads: FileRef[] = [
      { path: "baby_prd.md", sha256: await sha256File(join(o.cwd, "baby_prd.md")) },
      { path: "context.md", sha256: await sha256File(join(o.cwd, "context.md")) },
      { path: "PHASE_1_SPEC.md", sha256: await sha256File(join(o.cwd, "PHASE_1_SPEC.md")) },
    ];
    await writeHandoffRecord(handoffPath(o.cwd, runIdOf(part), 1, 0, "executor", o.args[0] as ProviderId), draft(runIdOf(part), reads, [{ path: file, sha256: "a".repeat(64) }]));
    return EXIT_OK;
  };
  return { seen, runProcessFn };
}

function recordingEvents(): { readonly sink: NonNullable<PartsRunDeps["events"]>; readonly emitted: { readonly event: string; readonly data: Readonly<Record<string, unknown>> }[] } {
  const emitted: { event: string; data: Readonly<Record<string, unknown>> }[] = [];
  return {
    sink: {
      emit: (event, data) => {
        emitted.push({ event, data: data ?? {} });
        return Promise.resolve();
      },
    },
    emitted,
  };
}

const PART_FILES: Record<string, readonly string[]> = {
  A: ["src/store.js", "test/store.test.js"],
  B: ["src/service.js", "test/service.test.js"],
  C: ["src/cli.js", "test/cli.test.js"],
};

function input(repoDir: string, baseSha: string, rootDir: string, count: number, overrides: Partial<PartsRunInput> = {}): PartsRunInput {
  return {
    repoDir,
    osaRunId: OSA_RUN,
    phase: 1,
    baseSha,
    baseConfig: TEMPLATE,
    worktreeRoot: join(rootDir, "worktrees"),
    parts: LETTERS.slice(0, count).map((letter, i) => ({ letter, phaseRunId: IDS[i] as string, files: [...(PART_FILES[letter] ?? [])] })),
    secondPass: "never",
    ...overrides,
  };
}

function deps(p: ReturnType<typeof provider>, events: ReturnType<typeof recordingEvents>): PartsRunDeps {
  const adapters = { "claude-code": new FakeAdapter("claude-code"), "codex-cli": new FakeAdapter("codex-cli") };
  return { limits: { "claude-code": 5, "codex-cli": 5 }, dispatchDeps: { adapters, runProcessFn: p.runProcessFn, preflightFn: healthyPreflight, sleepFn: () => Promise.resolve(), networkRetryDelaysMs: [] }, events: events.sink };
}

const runIdOf = (part: string): string => IDS[LETTERS.findIndex((l) => `p1-${l.toLowerCase()}` === part)] as string;

async function run(spec: string, count: number, overrides: Partial<PartsRunInput>): Promise<{ prompts: Record<string, string>; states: string[] }> {
  const { repoDir, baseSha, rootDir } = await makeRepo(spec);
  try {
    const events = recordingEvents();
    const p = provider(runIdOf, count);
    const out = await runParts(input(repoDir, baseSha, rootDir, count, overrides), deps(p, events));
    return { prompts: Object.fromEntries(p.seen.map((s) => [s.part, s.prompt])), states: out.parts.map((x) => x.state) };
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test("a chain A to B to C, all started at once: A is told what it provides, B what it provides and consumes, C what it consumes, each with the signatures", { timeout: 180_000 }, async () => {
  const { prompts, states } = await run(fixture("complete-3-chain"), 3, { interfaceSplit: true });
  assert.deepEqual(states, ["built", "built", "built"], "every turn waited for the other two to start, so the three ran at the same time");
  const a = prompts["p1-a"] ?? "";
  const b = prompts["p1-b"] ?? "";
  const c = prompts["p1-c"] ?? "";
  assert.match(a, /INTERFACES OF PART A/);
  assert.match(a, /YOU PROVIDE/);
  assert.doesNotMatch(a, /YOU CONSUME/);
  assert.match(a, /To Part B, file src\/store\.js:\n\s+- export function load\(filePath: string\)/);
  assert.match(b, /YOU CONSUME[\s\S]*Part A is being built right now in another worktree\. Its code is NOT in your worktree/);
  assert.match(b, /From Part A, file src\/store\.js/);
  assert.match(b, /YOU PROVIDE[\s\S]*To Part C, file src\/service\.js/);
  assert.match(b, /write a stub or fake that satisfies exactly these signatures, in a file that is one of YOUR files/);
  assert.match(c, /YOU CONSUME/);
  assert.doesNotMatch(c, /YOU PROVIDE/);
  assert.match(c, /export async function addText\(filePath: string, text: string\): Promise<\{ id: number \}>/);
  assert.match(c, /From Part B, file src\/service\.js/);
  // The part's own paragraph about its files and the contract is still there, in the same place.
  assert.match(b, /You may create or change ONLY these files, or files inside these folders: src\/service\.js, test\/service\.test\.js/);
});

test("without the setting (false or absent) no builder is told an interface, and a spec with no interface block has none to tell with the setting on", { timeout: 180_000 }, async () => {
  for (const overrides of [{}, { interfaceSplit: false }] as const) {
    const { prompts } = await run(fixture("complete-3-chain"), 3, overrides);
    for (const prompt of Object.values(prompts)) assert.doesNotMatch(prompt, /INTERFACES OF PART|YOU CONSUME|YOU PROVIDE/);
  }
  const independent = await run(fixture("independent"), 2, { interfaceSplit: true });
  for (const prompt of Object.values(independent.prompts)) assert.doesNotMatch(prompt, /INTERFACES OF PART/);
});

test("an interface that cannot be read (the decision already refuses these) tells no builder anything", { timeout: 180_000 }, async () => {
  const { prompts, states } = await run(fixture("vague"), 2, { interfaceSplit: true });
  assert.deepEqual(states, ["built", "built"]);
  for (const prompt of Object.values(prompts)) assert.doesNotMatch(prompt, /INTERFACES OF PART/);
});
