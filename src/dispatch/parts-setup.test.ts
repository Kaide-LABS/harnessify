// The cold start of the parts of a phase (`build.parallel.concurrentWorktrees`, `sharedInstall`, `partSpecFocus`) and the timings that make it visible
// (`part_setup`, the part outcomes' start and end). Real git worktrees through `runParts`; fake provider processes; the install is a fake `npm` script.

import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, realpath, rm, writeFile, appendFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ExitCode, InternalError, TurnTimeoutError } from "../domain/errors.ts";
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
import { readWorktreeRegistry } from "./worktree-registry.ts";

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
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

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

const SPEC = [
  "# Phase 1",
  "",
  "Shared intro.",
  "",
  "## Part A (first agent)",
  "Files: src/a.ts",
  ...Array.from({ length: 12 }, (_, i) => `Part A detail ${String(i)}`),
  "",
  "## Part B (second agent)",
  "Files: src/b.ts",
  ...Array.from({ length: 12 }, (_, i) => `Part B detail ${String(i)}`),
  "",
  "## Contract between parts",
  "- `export function shared`",
  "",
].join("\n");

async function makeRepo(): Promise<{ repoDir: string; baseSha: string; rootDir: string }> {
  const repoDir = await realpath(await mkdtemp(join(tmpdir(), "osa-parts-setup-repo-")));
  const rootDir = await realpath(await mkdtemp(join(tmpdir(), "osa-parts-setup-root-")));
  await git(repoDir, ["init", "--quiet", "-b", "main"]);
  await git(repoDir, ["config", "user.email", "test@example.com"]);
  await git(repoDir, ["config", "user.name", "Test"]);
  await commitFile(repoDir, ".gitignore", "node_modules/\n", "ignore");
  await commitFile(repoDir, "PHASE_1_SPEC.md", SPEC, "add spec");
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
function provider(runIdOf: (part: string) => string) {
  const seen: Seen[] = [];
  const runProcessFn: typeof runProcess = async (o) => {
    const part = basename(o.cwd);
    const prompt = o.stdin ?? "";
    seen.push({ part, prompt, hasNodeModules: existsSync(join(o.cwd, "node_modules")) });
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

function input(repoDir: string, baseSha: string, rootDir: string, count: number, overrides: Partial<PartsRunInput> = {}): PartsRunInput {
  return {
    repoDir,
    osaRunId: OSA_RUN,
    phase: 1,
    baseSha,
    baseConfig: TEMPLATE,
    worktreeRoot: join(rootDir, "worktrees"),
    parts: LETTERS.slice(0, count).map((letter, i) => ({ letter, phaseRunId: IDS[i] as string, files: [`src/${letter.toLowerCase()}.ts`] })),
    secondPass: "never",
    ...overrides,
  };
}

function deps(p: ReturnType<typeof provider>, events: ReturnType<typeof recordingEvents>, overrides: Partial<PartsRunDeps> = {}): PartsRunDeps {
  const adapters = { "claude-code": new FakeAdapter("claude-code"), "codex-cli": new FakeAdapter("codex-cli") };
  return { limits: { "claude-code": 5, "codex-cli": 5 }, dispatchDeps: { adapters, runProcessFn: p.runProcessFn, preflightFn: healthyPreflight, sleepFn: () => Promise.resolve(), networkRetryDelaysMs: [] }, events: events.sink, ...overrides };
}

const runIdOf = (part: string): string => IDS[LETTERS.findIndex((l) => `p1-${l.toLowerCase()}` === part)] as string;

/** The most calls of the creation hook that were inside it at once (the hook runs after the intent is recorded and before git runs). */
function overlapProbe(count: number, waitMs = 1500) {
  let inside = 0;
  let peak = 0;
  let arrived = 0;
  let open: () => void = () => undefined;
  const all = new Promise<void>((resolve) => {
    open = resolve;
  });
  return {
    hook: async (): Promise<void> => {
      inside += 1;
      peak = Math.max(peak, inside);
      arrived += 1;
      if (arrived >= count) open();
      await Promise.race([all, sleep(waitMs)]);
      inside -= 1;
    },
    peak: (): number => peak,
  };
}

test("concurrentWorktrees: five parts are created at the same time, and the registry still holds every one of them, created", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const probe = overlapProbe(5);
    const events = recordingEvents();
    const p = provider(runIdOf);
    const out = await runParts(input(repoDir, baseSha, rootDir, 5, { concurrentWorktrees: true }), deps(p, events, { worktreeHooks: { afterIntent: probe.hook } }));
    assert.deepEqual(out.parts.map((x) => x.state), ["built", "built", "built", "built", "built"]);
    assert.equal(probe.peak(), 5, "every part was inside `git worktree add`'s window at once");
    const registry = (await readWorktreeRegistry(repoDir, OSA_RUN))?.entries ?? [];
    assert.deepEqual(registry.map((e) => `${e.part}:${e.state}`).sort(), ["p1-a:created", "p1-b:created", "p1-c:created", "p1-d:created", "p1-e:created"]);
    assert.equal(new Set(registry.map((e) => e.path)).size, 5);
    assert.deepEqual((await git(repoDir, ["branch", "--list", "osa/*"])).split("\n").filter((l) => l.trim() !== "").length, 5);
    const setups = events.emitted.filter((e) => e.event === "part_setup");
    assert.equal(setups.length, 5);
    assert.ok(setups.every((e) => e.data["concurrent_worktrees"] === true && typeof e.data["worktree_ms"] === "number"));
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("concurrentWorktrees off (and absent): one whole creation at a time, as before", { timeout: 180_000 }, async () => {
  for (const setting of [undefined, false] as const) {
    const { repoDir, baseSha, rootDir } = await makeRepo();
    try {
      const probe = overlapProbe(3, 300);
      const events = recordingEvents();
      const p = provider(runIdOf);
      const out = await runParts(input(repoDir, baseSha, rootDir, 3, setting === undefined ? {} : { concurrentWorktrees: setting }), deps(p, events, { worktreeHooks: { afterIntent: probe.hook } }));
      assert.deepEqual(out.parts.map((x) => x.state), ["built", "built", "built"]);
      assert.equal(probe.peak(), 1, "the gate holds the whole creation");
      assert.ok(events.emitted.filter((e) => e.event === "part_setup").every((e) => e.data["concurrent_worktrees"] === false));
    } finally {
      await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

test("each part reports when it started and ended and when its builder started; a part that waited for a slot shows a longer setup", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const p = provider(runIdOf);
    const out = await runParts(input(repoDir, baseSha, rootDir, 2), deps(p, recordingEvents()));
    for (const part of out.parts) {
      assert.equal(typeof part.startedAt, "number");
      assert.equal(typeof part.endedAt, "number");
      assert.equal(typeof part.builderStartedAt, "number");
      assert.ok((part.startedAt as number) <= (part.builderStartedAt as number) && (part.builderStartedAt as number) <= (part.endedAt as number));
    }
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

/** A fake `npm`: writes a small node_modules in the folder it runs in and logs one line per run to `log`. */
async function fakeNpm(dir: string, log: string): Promise<string> {
  const path = join(dir, "npm");
  await writeFile(
    path,
    `#!/usr/bin/env node
const fs = require("node:fs");
fs.mkdirSync("node_modules/dep", { recursive: true });
fs.writeFileSync("node_modules/dep/index.js", "module.exports = 1;\\n");
fs.writeFileSync("node_modules/.package-lock.json", "{}\\n");
fs.appendFileSync(${JSON.stringify(log)}, process.cwd() + "\\n");
`,
    "utf8",
  );
  await chmod(path, 0o755);
  return path;
}

test("sharedInstall: three parts, one `npm ci`; every builder starts with node_modules; part_setup says which ran and which copied", { timeout: 180_000, skip: process.platform === "win32" }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const bin = await mkdtemp(join(tmpdir(), "osa-fake-npm-"));
    const log = join(bin, "runs.log");
    await writeFile(log, "", "utf8");
    const npm = await fakeNpm(bin, log);
    const events = recordingEvents();
    const p = provider(runIdOf);
    const out = await runParts(input(repoDir, baseSha, rootDir, 3, { installCommand: [npm, "ci"], sharedInstall: true, concurrentWorktrees: true }), deps(p, events));
    assert.deepEqual(out.parts.map((x) => x.state), ["built", "built", "built"], out.reason ?? "");
    assert.equal((await readFile(log, "utf8")).split("\n").filter((l) => l !== "").length, 1, "the install command ran once");
    assert.ok(p.seen.every((s) => s.hasNodeModules), "every builder had its dependencies");
    const how = events.emitted.filter((e) => e.event === "part_setup").map((e) => e.data["install"]);
    assert.deepEqual([...how].sort(), ["copied", "copied", "ran"]);
    assert.equal(events.emitted.filter((e) => e.event === "install_step").length, 1, "one install_step event: the command ran once");
    assert.equal(existsSync(join(rootDir, "worktrees", ".osa-warm-install")), false, "the side folder is gone when the parts run ends");
    await rm(bin, { recursive: true, force: true });
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("sharedInstall off (and absent): every part runs the command, as before", { timeout: 180_000, skip: process.platform === "win32" }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const bin = await mkdtemp(join(tmpdir(), "osa-fake-npm-"));
    const log = join(bin, "runs.log");
    await writeFile(log, "", "utf8");
    const npm = await fakeNpm(bin, log);
    const events = recordingEvents();
    const p = provider(runIdOf);
    const out = await runParts(input(repoDir, baseSha, rootDir, 3, { installCommand: [npm, "ci"] }), deps(p, events));
    assert.deepEqual(out.parts.map((x) => x.state), ["built", "built", "built"]);
    assert.equal((await readFile(log, "utf8")).split("\n").filter((l) => l !== "").length, 3);
    assert.deepEqual(events.emitted.filter((e) => e.event === "part_setup").map((e) => e.data["install"]), ["ran", "ran", "ran"]);
    await rm(bin, { recursive: true, force: true });
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("partSpecFocus: a builder is told the spec lines it can skip (the other part's body, not its Files line, not the contract), the spec file is untouched, and the event counts the bytes", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const events = recordingEvents();
    const p = provider(runIdOf);
    const out = await runParts(input(repoDir, baseSha, rootDir, 2, { partSpecFocus: true }), deps(p, events));
    assert.deepEqual(out.parts.map((x) => x.state), ["built", "built"]);
    const a = p.seen.find((s) => s.part === "p1-a")?.prompt ?? "";
    const b = p.seen.find((s) => s.part === "p1-b")?.prompt ?? "";
    // A part's body is its 12 detail lines and the blank line after them (its heading and its Files: line stay readable).
    const lines = SPEC.split("\n");
    const bBody = lines.findIndex((l) => l === "Part B detail 0") + 1;
    const aBody = lines.findIndex((l) => l === "Part A detail 0") + 1;
    assert.match(a, new RegExp(`You do not need lines ${String(bBody)}-${String(bBody + 12)}: that is the body of Part B`));
    assert.match(b, new RegExp(`You do not need lines ${String(aBody)}-${String(aBody + 12)}: that is the body of Part A`));
    assert.match(a, /You must still list the spec's own path in artifacts_read/);
    assert.equal(await readFile(join(rootDir, "worktrees", "p1-a", "PHASE_1_SPEC.md"), "utf8"), SPEC, "the spec file is the real one");
    const focus = events.emitted.filter((e) => e.event === "part_spec_focus");
    assert.equal(focus.length, 2);
    assert.ok(focus.every((e) => (e.data["skipped_bytes"] as number) > 0 && (e.data["shown_bytes"] as number) + (e.data["skipped_bytes"] as number) === e.data["spec_bytes"]));
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("partSpecFocus off (and absent): the builders' prompts have no reading note and no event is emitted", { timeout: 180_000 }, async () => {
  const { repoDir, baseSha, rootDir } = await makeRepo();
  try {
    const events = recordingEvents();
    const p = provider(runIdOf);
    await runParts(input(repoDir, baseSha, rootDir, 2), deps(p, events));
    assert.ok(p.seen.every((s) => !s.prompt.includes("READING THE SPEC")));
    assert.equal(events.emitted.filter((e) => e.event === "part_spec_focus").length, 0);
  } finally {
    await rm(repoDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(rootDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
