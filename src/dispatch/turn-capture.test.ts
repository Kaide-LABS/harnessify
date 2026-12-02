// OSA backlog item 6e (J5): the capture commit stages only what the turn itself changed. Real git in a temp repo; the provider is faked.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { InternalError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { RawInvocationResult, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import { changedPaths } from "../verify/git.ts";
import { StatusUnreadableError, UNREADABLE, commitExactPaths, digestOf, pathsChangedByTurn, snapshotWorkingTree } from "../verify/turn-capture.ts";
import { runTurn } from "./turn.ts";
import type { RunTurnDeps, RunTurnResult } from "./turn.ts";

async function git(repoDir: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd: repoDir, timeoutMs: 120_000 });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  }
  return result.stdout;
}

async function write(dir: string, relPath: string, content: string): Promise<void> {
  const slash = relPath.lastIndexOf("/");
  if (slash !== -1) await mkdir(`${dir}/${relPath.slice(0, slash)}`, { recursive: true });
  await writeFile(`${dir}/${relPath}`, content, "utf8");
}

async function commitAll(dir: string, paths: readonly string[], message: string): Promise<void> {
  await git(dir, ["add", ...paths]);
  await git(dir, ["commit", "--quiet", "-m", message]);
}

class FakeAdapter implements ProviderAdapter {
  readonly id = "claude-code" as const;
  preflight(): Promise<PreflightReport> {
    throw new Error("not used in this test");
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    return { command: "fake-cli", args: ["--noop"], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError("fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

function baseReq(overrides: Partial<TurnRequest> = {}): TurnRequest {
  return {
    runId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    phase: 1,
    turnIndex: 0,
    archetype: "executor",
    provider: "claude-code",
    tier: "high-volume-low-effort",
    modelOverride: null,
    repoDir: "unused",
    specRef: { path: "PHASE_1_SPEC.md", sha256: "9".repeat(64) },
    priorRecord: null,
    prompt: "do the work",
    timeoutMs: 30_000,
    babyPrdPath: "baby_prd.md",
    contextPath: "context.md",
    expectedArtifactPath: null,
    chatLogId: "run-1",
    chatLogGitignored: true,
    ...overrides,
  };
}

function draftFor(req: TurnRequest, head: string, artifactsRead: readonly FileRef[], artifactsWritten: readonly FileRef[] = []): HandoffRecord {
  return {
    schema_version: 1,
    run_id: req.runId,
    phase: req.phase,
    turn_index: req.turnIndex,
    role: req.archetype === "reviewer" ? "reviewer" : "executor",
    provider: "claude-code",
    model_tier: req.tier,
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "main", head_before: head, head_after: head, commits: [] },
    spec_ref: { path: "WRONG.md", sha256: "0".repeat(64) },
    artifacts_read: [...artifactsRead],
    artifacts_written: [...artifactsWritten],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

interface Scenario {
  /** Files committed before anything else (all clean at the start of the turn). */
  readonly committed?: Readonly<Record<string, string>>;
  /** What is on disk, uncommitted, when the turn starts. */
  readonly before?: (dir: string) => Promise<void>;
  /** What the turn does to the tree (it never runs git). */
  readonly turn: (dir: string) => Promise<void>;
  readonly req?: Partial<TurnRequest>;
  readonly specPath?: string;
  readonly writtenByTurn?: readonly string[];
  readonly deps?: Partial<RunTurnDeps>;
}

interface Outcome {
  readonly dir: string;
  readonly result: RunTurnResult;
  /** The paths in the capture commit (head_before..head_after), sorted. */
  readonly captured: readonly string[];
  /** `git status --porcelain` lines left behind, outside .osa. */
  readonly leftBehind: readonly string[];
}

async function inRepo(s: Scenario, check: (o: Outcome) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(`${tmpdir()}/osa-capture-test-`);
  try {
    await git(dir, ["init", "--quiet", "-b", "main"]);
    await git(dir, ["config", "user.email", "test@example.com"]);
    await git(dir, ["config", "user.name", "Test"]);
    const specPath = s.specPath ?? "PHASE_1_SPEC.md";
    const files: Record<string, string> = { "baby_prd.md": "baby prd content\n", "context.md": "context content\n", [specPath]: "spec content\n", "foo.txt": "v0\n", ...s.committed };
    for (const [path, content] of Object.entries(files)) await write(dir, path, content);
    await commitAll(dir, Object.keys(files), "initial");
    const head = (await git(dir, ["rev-parse", "HEAD"])).trim();
    const read: FileRef[] = [];
    for (const path of ["baby_prd.md", "context.md", specPath]) read.push({ path, sha256: await sha256File(`${dir}/${path}`) });

    await s.before?.(dir);

    const req = baseReq({ repoDir: dir, specRef: { path: specPath, sha256: "9".repeat(64) }, ...s.req });
    const path = handoffPath(dir, req.runId, req.phase, req.turnIndex, req.archetype, req.provider);
    const fakeRunProcess: typeof runProcess = async () => {
      await s.turn(dir);
      const written: FileRef[] = [];
      for (const p of s.writtenByTurn ?? []) written.push({ path: p, sha256: await sha256File(`${dir}/${p}`) });
      await writeHandoffRecord(path, draftFor(req, head, read, written));
      return { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };
    };
    const result = await runTurn(req, { adapter: new FakeAdapter(), runProcessFn: fakeRunProcess, ...s.deps });
    assert.equal(result.outcome.ok, true);
    const after = result.record?.repo.head_after ?? head;
    const captured = after === head ? [] : [...(await changedPaths(dir, head, after))].sort();
    const status = (await git(dir, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", ":(top)", ":(exclude,top).osa"])).split("\0").filter((l) => l !== "");
    await check({ dir, result, captured, leftBehind: status });
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const CONFIG = '{"seats":{}}\n';

test("capture: an untracked osa.config.json, .vscode/ and .idea/ present before the turn are not in the capture commit", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "osa.config.json", CONFIG);
        await write(dir, ".vscode/settings.json", "{}\n");
        await write(dir, ".idea/x.xml", "<x/>\n");
      },
      turn: async (dir) => {
        await write(dir, "src/app.ts", "export const a = 1;\n");
      },
    },
    async ({ dir, captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["src/app.ts"]);
      assert.deepStrictEqual([...leftBehind].sort(), ["?? .idea/x.xml", "?? .vscode/settings.json", "?? osa.config.json"]);
      assert.equal(await readFile(`${dir}/osa.config.json`, "utf8"), CONFIG);
    },
  );
});

test("capture: a file the turn creates inside a new folder is in the capture commit, and the tree is left clean", async () => {
  await inRepo(
    {
      turn: async (dir) => {
        await write(dir, "pkg/deep/er/mod.ts", "export {};\n");
        await write(dir, "pkg/readme.txt", "hi\n");
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["pkg/deep/er/mod.ts", "pkg/readme.txt"]);
      assert.deepStrictEqual(leftBehind, []);
    },
  );
});

test("capture: a file the turn edits that was clean before is in the capture commit", async () => {
  await inRepo(
    {
      turn: async (dir) => {
        await write(dir, "foo.txt", "v1 edited by the turn\n");
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["foo.txt"]);
      assert.deepStrictEqual(leftBehind, []);
    },
  );
});

test("capture: a tracked file that was already dirty before the turn and is untouched by it is not in the capture commit", async () => {
  await inRepo(
    {
      committed: { "wip.txt": "committed\n" },
      before: async (dir) => {
        await write(dir, "wip.txt", "someone's unfinished edit\n");
      },
      turn: async (dir) => {
        await write(dir, "foo.txt", "v1\n");
      },
    },
    async ({ dir, captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["foo.txt"]);
      assert.deepStrictEqual(leftBehind, [" M wip.txt"]);
      assert.equal(await readFile(`${dir}/wip.txt`, "utf8"), "someone's unfinished edit\n");
    },
  );
});

test("capture: a file that was already dirty before the turn and that the turn then changes again is captured", async () => {
  await inRepo(
    {
      committed: { "wip.txt": "committed\n" },
      before: async (dir) => {
        await write(dir, "wip.txt", "edit before the turn\n");
      },
      turn: async (dir) => {
        await write(dir, "wip.txt", "edit by the turn\n");
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["wip.txt"]);
      assert.deepStrictEqual(leftBehind, []);
    },
  );
});

test("capture: a file the turn deletes is captured as a deletion", async () => {
  const { rm: removeFile } = await import("node:fs/promises");
  await inRepo(
    {
      committed: { "old/gone.txt": "bye\n" },
      turn: async (dir) => {
        await removeFile(`${dir}/old/gone.txt`);
        await write(dir, "foo.txt", "v1\n");
      },
    },
    async ({ dir, captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["foo.txt", "old/gone.txt"]);
      assert.deepStrictEqual(leftBehind, []);
      assert.equal((await git(dir, ["ls-tree", "-r", "--name-only", "HEAD"])).includes("old/gone.txt"), false);
    },
  );
});

test("capture: the reviewer's next phase spec under runs/<id>/spec/ is captured, while an untracked osa.config.json beside it is not", async () => {
  const runDir = "runs/3fa85f64-5717-4562-b3fc-2c963f66afa6/spec";
  const next = `${runDir}/PHASE_2_SPEC.md`;
  await inRepo(
    {
      specPath: `${runDir}/PHASE_1_SPEC.md`,
      before: async (dir) => {
        await write(dir, "osa.config.json", CONFIG);
      },
      turn: async (dir) => {
        await write(dir, next, "# phase 2\n");
      },
      req: { archetype: "reviewer", expectedArtifactPath: next },
      writtenByTurn: [next],
    },
    async ({ captured, leftBehind, result }) => {
      assert.deepStrictEqual(captured, [next]);
      assert.deepStrictEqual(leftBehind, ["?? osa.config.json"]);
      assert.ok(result.record !== null);
    },
  );
});

test("capture: osa.config.json is captured when the turn itself changes it", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "osa.config.json", CONFIG);
      },
      turn: async (dir) => {
        await write(dir, "osa.config.json", '{"seats":{"a":1}}\n');
      },
    },
    async ({ captured }) => {
      assert.deepStrictEqual(captured, ["osa.config.json"]);
    },
  );
});

test("capture: a pre-existing untracked stray file is not captured and is left on disk untouched", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "notes/stray.txt", "not the builder's\r\nline two\r\n");
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
    },
    async ({ dir, captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["built.txt"]);
      assert.deepStrictEqual(leftBehind, ["?? notes/stray.txt"]);
      assert.equal(await readFile(`${dir}/notes/stray.txt`, "utf8"), "not the builder's\r\nline two\r\n");
    },
  );
});

test("capture: an index entry staged before the turn stays staged and out of the capture commit", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "staged.txt", "staged by someone\n");
        await git(dir, ["add", "staged.txt"]);
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["built.txt"]);
      assert.deepStrictEqual(leftBehind, ["A  staged.txt"]);
    },
  );
});

test("capture: a carried-work turn (retry, takeover, resume) also takes the dirty files left by its earlier attempt, but still never osa.config.json or .vscode/", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "partial.txt", "earlier attempt's work\n");
        await write(dir, "osa.config.json", CONFIG);
        await write(dir, ".vscode/settings.json", "{}\n");
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
      req: { carriesWork: true },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["built.txt", "partial.txt"]);
      assert.deepStrictEqual([...leftBehind].sort(), ["?? .vscode/settings.json", "?? osa.config.json"]);
    },
  );
});

test("capture: when the status cannot be read, the old behaviour applies (everything outside .osa is committed) and a warning says so", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "osa.config.json", CONFIG);
        await write(dir, "stray.txt", "x\n");
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
      deps: {
        snapshotFn: () => Promise.reject(new InternalError("git status failed")),
      },
    },
    async ({ captured, leftBehind, result }) => {
      assert.deepStrictEqual(captured, ["built.txt", "osa.config.json", "stray.txt"]);
      assert.deepStrictEqual(leftBehind, []);
      assert.equal(result.chatLogWarnings.filter((w) => /could not tell which files this turn changed/.test(w)).length, 1);
    },
  );
});

test("capture: when only the status after the turn cannot be read, the old behaviour applies with a warning that names the cause", async () => {
  let calls = 0;
  await inRepo(
    {
      before: async (dir) => {
        await write(dir, "stray.txt", "x\n");
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
      deps: {
        snapshotFn: (repoDir) => {
          calls += 1;
          return calls === 1 ? snapshotWorkingTree(repoDir) : Promise.reject(new InternalError("status exploded"));
        },
      },
    },
    async ({ captured, result }) => {
      assert.deepStrictEqual(captured, ["built.txt", "stray.txt"]);
      assert.ok(result.chatLogWarnings.some((w) => /after the turn could not be read \(status exploded\)/.test(w)));
    },
  );
});

// ---- review fixes: carried work after a soft rewind, output cap, unreadable files, nested repos, odd names, partial self-commits ----

test("capture: an attempt after a soft rewind (carriesWork) captures the earlier attempt's commit, now staged; without the flag it stays staged", async () => {
  for (const carriesWork of [true, false]) {
    await inRepo(
      {
        before: async (dir) => {
          await write(dir, "early.txt", "the failed attempt's commit\n");
          await commitAll(dir, ["early.txt"], "failed attempt");
          await git(dir, ["reset", "--soft", "HEAD~1"]);
        },
        turn: async (dir) => {
          await write(dir, "built.txt", "built\n");
        },
        req: carriesWork ? { carriesWork: true } : {},
      },
      async ({ captured, leftBehind }) => {
        if (carriesWork) {
          assert.deepStrictEqual(captured, ["built.txt", "early.txt"]);
          assert.deepStrictEqual(leftBehind, []);
        } else {
          assert.deepStrictEqual(captured, ["built.txt"]);
          assert.deepStrictEqual(leftBehind, ["A  early.txt"]);
        }
      },
    );
  }
});

test("capture: a status listing cut at the output cap is not used; the turn falls back to taking everything, with a warning, and no marker becomes a path", async () => {
  await inRepo(
    {
      before: async (dir) => {
        for (const name of ["stray-file-number-one.txt", "stray-file-number-two.txt", "stray-file-number-three.txt"]) await write(dir, name, "x\n");
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
      deps: { snapshotFn: (repoDir, previous) => snapshotWorkingTree(repoDir, previous, { maxOutputBytes: 60 }) },
    },
    async ({ captured, leftBehind, result }) => {
      assert.deepStrictEqual(captured, ["built.txt", "stray-file-number-one.txt", "stray-file-number-three.txt", "stray-file-number-two.txt"]);
      assert.deepStrictEqual(leftBehind, []);
      assert.equal(result.chatLogWarnings.filter((w) => /could not tell which files this turn changed/.test(w)).length, 1);
      assert.ok(!captured.some((p) => p.includes("truncated")));
    },
  );
});

test("capture: the list of staged paths cut at the output cap throws StatusUnreadableError and commits nothing", async () => {
  const dir = await mkdtemp(`${tmpdir()}/osa-capture-test-`);
  try {
    await git(dir, ["init", "--quiet", "-b", "main"]);
    await git(dir, ["config", "user.email", "test@example.com"]);
    await git(dir, ["config", "user.name", "Test"]);
    await write(dir, "a.txt", "a\n");
    await commitAll(dir, ["a.txt"], "initial");
    await write(dir, "b-with-a-long-name.txt", "b\n");
    await assert.rejects(() => commitExactPaths(dir, "msg", ["b-with-a-long-name.txt"], { maxOutputBytes: 10 }), StatusUnreadableError);
    assert.equal((await git(dir, ["rev-list", "--count", "HEAD"])).trim(), "1");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("capture: a dirty file the turn changes but that cannot be read in either snapshot is treated as changed", async () => {
  await inRepo(
    {
      committed: { "locked.txt": "committed\n", "quiet.txt": "committed\n" },
      before: async (dir) => {
        await write(dir, "locked.txt", "dirty before\n");
        await write(dir, "quiet.txt", "dirty before\n");
      },
      turn: async (dir) => {
        await write(dir, "locked.txt", "changed by the turn\n");
        await write(dir, "built.txt", "built\n");
      },
      deps: {
        snapshotFn: (repoDir, previous) =>
          snapshotWorkingTree(repoDir, previous, { digestFn: (abs) => (abs.endsWith("locked.txt") ? Promise.reject(new Error("EBUSY")) : digestOf(abs)) }),
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["built.txt", "locked.txt"]);
      assert.deepStrictEqual(leftBehind, [" M quiet.txt"]);
    },
  );
});

test("pathsChangedByTurn: an unreadable digest never compares equal, even to itself", () => {
  const entry = (digest: string) => ({ status: " M", digest });
  const before = { entries: new Map([["a.txt", entry(UNREADABLE)], ["b.txt", entry("h1")]]) };
  const after = { entries: new Map([["a.txt", entry(UNREADABLE)], ["b.txt", entry("h1")]]) };
  assert.deepStrictEqual(pathsChangedByTurn(before, after), ["a.txt"]);
});

test("snapshotWorkingTree: with a previous snapshot only the paths that were dirty before are hashed", async () => {
  const dir = await mkdtemp(`${tmpdir()}/osa-capture-test-`);
  try {
    await git(dir, ["init", "--quiet", "-b", "main"]);
    await git(dir, ["config", "user.email", "test@example.com"]);
    await git(dir, ["config", "user.name", "Test"]);
    await write(dir, "a.txt", "a\n");
    await commitAll(dir, ["a.txt"], "initial");
    await write(dir, "old-stray.txt", "x\n");
    const before = await snapshotWorkingTree(dir);
    await write(dir, "new-file.txt", "y\n");
    const hashed: string[] = [];
    const after = await snapshotWorkingTree(dir, before, {
      digestFn: (abs) => {
        hashed.push(abs.replace(/\\/g, "/").split("/").pop() as string);
        return digestOf(abs);
      },
    });
    assert.deepStrictEqual(hashed, ["old-stray.txt"]);
    assert.equal(after.entries.get("new-file.txt")?.digest, "new");
    assert.deepStrictEqual(pathsChangedByTurn(before, after), ["new-file.txt"]);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

async function makeNestedRepo(dir: string, path: string): Promise<void> {
  await mkdir(`${dir}/${path}`, { recursive: true });
  await git(`${dir}/${path}`, ["init", "--quiet", "-b", "main"]);
  await git(`${dir}/${path}`, ["config", "user.email", "n@example.com"]);
  await git(`${dir}/${path}`, ["config", "user.name", "Nested"]);
  await write(`${dir}/${path}`, "lib.txt", "v0\n");
  await commitAll(`${dir}/${path}`, ["lib.txt"], "nested initial");
}

test("capture: a nested repository the turn changes is captured; one it leaves alone is not", async () => {
  await inRepo(
    {
      before: async (dir) => {
        await makeNestedRepo(dir, "vendor/touched");
        await makeNestedRepo(dir, "vendor/idle");
      },
      turn: async (dir) => {
        await write(`${dir}/vendor/touched`, "lib.txt", "v1\n");
        await git(`${dir}/vendor/touched`, ["commit", "--quiet", "-am", "nested change"]);
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["vendor/touched"]);
      assert.deepStrictEqual(leftBehind, ["?? vendor/idle/"]);
    },
  );
});

test("capture: paths with spaces, unicode, brackets, a hash sign, a leading dash and (off Windows) ':' and '*' are captured literally", async () => {
  const names = ["with space.txt", "ünï cödé 文件.txt", "a[1].txt", "{b}.txt", "#hash.txt", "-dash.txt", "it's.txt", "dir with space/inner file.txt"];
  if (process.platform !== "win32") names.push("colon:name.txt", "star*.txt");
  await inRepo(
    {
      committed: { "a1.txt": "sibling that a glob would match\n" },
      turn: async (dir) => {
        for (const name of names) await write(dir, name, `content of ${name}\n`);
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, [...names].sort());
      assert.deepStrictEqual(leftBehind, []);
    },
  );
});

test("capture: a turn that commits part of its own work and leaves the rest has the remainder captured too", async () => {
  await inRepo(
    {
      turn: async (dir) => {
        await write(dir, "part1.txt", "committed by the turn\n");
        await commitAll(dir, ["part1.txt"], "the turn's own commit");
        await write(dir, "part2.txt", "left behind\n");
        await write(dir, "foo.txt", "edited after the commit\n");
      },
    },
    async ({ captured, leftBehind, result }) => {
      assert.deepStrictEqual(captured, ["foo.txt", "part1.txt", "part2.txt"]);
      assert.deepStrictEqual(leftBehind, []);
      assert.equal(result.record?.repo.commits.length, 2);
    },
  );
});

test("capture: a tracked, clean osa.config.json that the turn changes is captured; a dirty one it leaves alone is not", async () => {
  await inRepo(
    {
      committed: { "osa.config.json": CONFIG },
      turn: async (dir) => {
        await write(dir, "osa.config.json", '{"seats":{"b":2}}\n');
      },
    },
    async ({ captured }) => {
      assert.deepStrictEqual(captured, ["osa.config.json"]);
    },
  );
  await inRepo(
    {
      committed: { "osa.config.json": CONFIG },
      before: async (dir) => {
        await write(dir, "osa.config.json", '{"seats":{"mine":1}}\n');
      },
      turn: async (dir) => {
        await write(dir, "built.txt", "built\n");
      },
    },
    async ({ captured, leftBehind }) => {
      assert.deepStrictEqual(captured, ["built.txt"]);
      assert.deepStrictEqual(leftBehind, [" M osa.config.json"]);
    },
  );
});
