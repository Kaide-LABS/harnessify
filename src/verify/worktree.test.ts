// Part worktrees (PHASE_6_SPEC.md, B4a): roots, creation and its refusals, the crash window, junction-safe removal (AC32), unsafe removal,
// submodules, reconcile and a registry that does not parse.

import { test } from "node:test";
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { tempGitRepo } from "../osa/fixtures.test.ts";
import { readWorktreeRegistry } from "../dispatch/worktree-registry.ts";
import { runProcess } from "../util/exec.ts";
import { worktreeRunPrefix } from "../util/paths.ts";
import { createPartWorktree, listWorktrees, reconcileWorktrees, removePartWorktree, repositoryHasSubmodules, resolveWorktreeRoot } from "./worktree.ts";

const RUN = "11111111-2222-4333-8444-555555555555";

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: 60_000 });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout.trim();
}

async function fixture(): Promise<{ repoDir: string; scratch: string; baseSha: string; phaseBranch: string }> {
  const repoDir = await tempGitRepo();
  const scratch = await mkdtemp(join(tmpdir(), "osa-wt-scratch-"));
  return {
    repoDir,
    scratch,
    baseSha: await git(repoDir, ["rev-parse", "HEAD"]),
    phaseBranch: await git(repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]),
  };
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

test("a root inside the repository is refused, and so is a repository inside the root", async () => {
  const { repoDir } = await fixture();
  const inside = await resolveWorktreeRoot({ repoDir, runId: RUN, configuredRoot: join(repoDir, "wt") });
  assert.equal(inside.ok, false);
  assert.match(inside.ok ? "" : inside.reason, /inside the main working tree/);
  const containing = await resolveWorktreeRoot({ repoDir, runId: RUN, configuredRoot: dirname(repoDir) });
  assert.equal(containing.ok, false);
  assert.match(containing.ok ? "" : containing.reason, /is inside the worktree root/);
  assert.equal(await readWorktreeRegistry(repoDir, RUN), null, "a refused root records nothing");
});

test("the default root is under the temp directory and carries the run's 8-character prefix; a second call reuses the recorded root", async () => {
  const { repoDir, scratch } = await fixture();
  const tempDir = join(scratch, "tmp");
  await mkdir(tempDir, { recursive: true });
  const first = await resolveWorktreeRoot({ repoDir, runId: RUN, tempDir });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.match(basename(first.root), /^11111111$/);
  assert.match(first.root, /osa-wt/);
  const registry = await readWorktreeRegistry(repoDir, RUN);
  assert.equal(registry?.root, first.root, "the root is recorded before first use");

  const second = await resolveWorktreeRoot({ repoDir, runId: RUN, configuredRoot: join(scratch, "other") });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.root, first.root, "a later call uses the recorded root");
  assert.equal(second.warnings.length, 1, "the configured root that is not used is reported");
});

test("creating a part worktree gives the recorded commit on the run's branch, records it, and creates no node_modules", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  const root = join(scratch, "wt");
  const created = await createPartWorktree({ repoDir, root, runId: RUN, part: "part-a", baseSha });
  assert.equal(created.created, true, created.created ? "" : created.reason);
  if (!created.created) return;
  assert.equal(created.branch, "osa/11111111/part-part-a");
  assert.equal(await git(created.path, ["rev-parse", "HEAD"]), baseSha);
  assert.equal(await exists(join(created.path, "node_modules")), false);
  const registry = await readWorktreeRegistry(repoDir, RUN);
  assert.equal(registry?.entries.find((e) => e.part === "part-a")?.state, "created");

  const again = await createPartWorktree({ repoDir, root, runId: RUN, part: "part-a", baseSha });
  assert.equal(again.created, false, "a second create of the same part is refused");
  assert.equal(await exists(created.path), true, "the first worktree is left intact");
  assert.equal(await git(created.path, ["rev-parse", "HEAD"]), baseSha);
});

test("a bad part identifier is refused before anything is recorded or created", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  for (const part of ["../escape", "Part_A", "a".repeat(33), ""]) {
    const refused = await createPartWorktree({ repoDir, root: join(scratch, "wt"), runId: RUN, part, baseSha });
    assert.equal(refused.created, false, `part "${part}" is refused`);
  }
  assert.equal(await readWorktreeRegistry(repoDir, RUN), null);
});

test("a crash between the intent and the creation leaves an intended entry that reconcile reports as missing", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  const root = join(scratch, "wt");
  await assert.rejects(
    createPartWorktree({ repoDir, root, runId: RUN, part: "part-b", baseSha }, { afterIntent: () => Promise.reject(new Error("simulated crash")) }),
    /simulated crash/,
  );
  const registry = await readWorktreeRegistry(repoDir, RUN);
  assert.equal(registry?.entries.find((e) => e.part === "part-b")?.state, "intended", "the intent is kept, so a worktree that may exist is recorded");
  assert.equal(await exists(join(root, "part-b")), false);
  const reconciled = await reconcileWorktrees(repoDir, RUN);
  assert.ok(reconciled.recordedMissing.some((e) => e.part === "part-b"));
});

test("a base commit that is not in the repository is refused before anything is recorded", async () => {
  const { repoDir, scratch } = await fixture();
  const refused = await createPartWorktree({ repoDir, root: join(scratch, "wt"), runId: RUN, part: "part-c", baseSha: "f".repeat(40) });
  assert.equal(refused.created, false);
  assert.equal(await readWorktreeRegistry(repoDir, RUN), null);
});

test("a worktree whose directory holds a sentinel junction (Windows) or directory symlink (POSIX) is removed and the sentinel survives (AC32)", async () => {
  const { repoDir, scratch, phaseBranch } = await fixture();
  await writeFile(join(repoDir, ".gitignore"), "link\n", "utf8");
  await git(repoDir, ["add", ".gitignore"]);
  await git(repoDir, ["commit", "-m", "ignore link"]);
  const baseSha = await git(repoDir, ["rev-parse", "HEAD"]);
  const root = join(scratch, "wt");
  const created = await createPartWorktree({ repoDir, root, runId: RUN, part: "sent", baseSha });
  assert.equal(created.created, true, created.created ? "" : created.reason);
  if (!created.created) return;

  const sentinelDir = join(scratch, "sentinel");
  await mkdir(sentinelDir, { recursive: true });
  const sentinelFile = join(sentinelDir, "keep.txt");
  await writeFile(sentinelFile, "must survive\n", "utf8");
  await symlink(sentinelDir, join(created.path, "link"), process.platform === "win32" ? "junction" : "dir");

  const removed = await removePartWorktree({ repoDir, runId: RUN, path: created.path, branch: created.branch, phaseBranch });
  assert.equal(removed.removed, true, removed.removed ? "" : removed.reason);
  assert.equal(await exists(created.path), false, "the worktree is gone");
  assert.equal(await readFile(sentinelFile, "utf8"), "must survive\n", "the sentinel directory and its file are untouched");
  assert.equal((await readWorktreeRegistry(repoDir, RUN))?.entries.find((e) => e.part === "sent")?.state, "removed");
});

test("the same sentinel check holds when the link is nested two directories deep", async () => {
  const { repoDir, scratch, phaseBranch } = await fixture();
  await writeFile(join(repoDir, ".gitignore"), "link\n", "utf8");
  await git(repoDir, ["add", ".gitignore"]);
  await git(repoDir, ["commit", "-m", "ignore link"]);
  const baseSha = await git(repoDir, ["rev-parse", "HEAD"]);
  const created = await createPartWorktree({ repoDir, root: join(scratch, "wt"), runId: RUN, part: "nest", baseSha });
  assert.equal(created.created, true, created.created ? "" : created.reason);
  if (!created.created) return;
  const sentinelDir = join(scratch, "sentinel-nested");
  await mkdir(sentinelDir, { recursive: true });
  await writeFile(join(sentinelDir, "keep.txt"), "still here\n", "utf8");
  await mkdir(join(created.path, "a", "b"), { recursive: true });
  await symlink(sentinelDir, join(created.path, "a", "b", "link"), process.platform === "win32" ? "junction" : "dir");

  const removed = await removePartWorktree({ repoDir, runId: RUN, path: created.path, branch: created.branch, phaseBranch });
  assert.equal(removed.removed, true, removed.removed ? "" : removed.reason);
  assert.equal(await readFile(join(sentinelDir, "keep.txt"), "utf8"), "still here\n");
});

test("a worktree with an uncommitted file is kept, and so is one whose branch has a commit the phase branch lacks", async () => {
  const { repoDir, scratch, baseSha, phaseBranch } = await fixture();
  const root = join(scratch, "wt");
  const dirty = await createPartWorktree({ repoDir, root, runId: RUN, part: "dirty", baseSha });
  assert.equal(dirty.created, true);
  if (!dirty.created) return;
  await writeFile(join(dirty.path, "untracked.txt"), "work\n", "utf8");
  const keptDirty = await removePartWorktree({ repoDir, runId: RUN, path: dirty.path, branch: dirty.branch, phaseBranch });
  assert.equal(keptDirty.removed, false);
  assert.match(keptDirty.removed ? "" : keptDirty.reason, /uncommitted/);
  assert.equal(await exists(join(dirty.path, "untracked.txt")), true);

  const ahead = await createPartWorktree({ repoDir, root, runId: RUN, part: "ahead", baseSha });
  assert.equal(ahead.created, true);
  if (!ahead.created) return;
  await writeFile(join(ahead.path, "feature.txt"), "feature\n", "utf8");
  await git(ahead.path, ["add", "feature.txt"]);
  await git(ahead.path, ["commit", "-m", "part work"]);
  const aheadHead = await git(ahead.path, ["rev-parse", "HEAD"]);
  const keptAhead = await removePartWorktree({ repoDir, runId: RUN, path: ahead.path, branch: ahead.branch, phaseBranch });
  assert.equal(keptAhead.removed, false);
  assert.match(keptAhead.removed ? "" : keptAhead.reason, /not on the phase branch/);
  assert.equal(await exists(ahead.path), true);
  assert.equal(await git(repoDir, ["rev-parse", ahead.branch]), aheadHead, "the part's commit still exists");
  const registry = await readWorktreeRegistry(repoDir, RUN);
  assert.equal(registry?.entries.find((e) => e.part === "ahead")?.state, "kept");
});

test("a repository with a .gitmodules file at the base commit is refused for parallel parts and nothing is created", async () => {
  const { repoDir, scratch } = await fixture();
  assert.equal(await repositoryHasSubmodules(repoDir), false);
  await writeFile(join(repoDir, ".gitmodules"), "[submodule \"x\"]\n\tpath = x\n\turl = ../x\n", "utf8");
  await git(repoDir, ["add", ".gitmodules"]);
  await git(repoDir, ["commit", "-m", "add submodule config"]);
  const baseSha = await git(repoDir, ["rev-parse", "HEAD"]);
  assert.equal(await repositoryHasSubmodules(repoDir, baseSha), true);
  const root = join(scratch, "wt");
  const refused = await createPartWorktree({ repoDir, root, runId: RUN, part: "sub", baseSha });
  assert.equal(refused.created, false);
  assert.match(refused.created ? "" : refused.reason, /submodules/);
  assert.equal(await exists(join(root, "sub")), false);
  assert.equal((await listWorktrees(repoDir)).length, 1, "only the main working tree is listed");
});

test("a worktree that plain git created under the root is reported as unrecorded and not touched", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  const root = join(scratch, "wt");
  const ensured = await resolveWorktreeRoot({ repoDir, runId: RUN, configuredRoot: root });
  assert.equal(ensured.ok, true);
  const manual = join(root, "manual");
  await git(repoDir, ["worktree", "add", "-b", "manual-branch", manual, baseSha]);
  const reconciled = await reconcileWorktrees(repoDir, RUN);
  assert.ok(reconciled.unrecorded.some((path) => path.replace(/\\/g, "/").endsWith("/manual")), JSON.stringify(reconciled.unrecorded));
  assert.equal(await exists(manual), true, "reconcile changes nothing");
});

test("a registry that exists but does not parse is never overwritten", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  const registryPath = join(repoDir, ".osa", "runs", RUN, "worktrees.json");
  await mkdir(dirname(registryPath), { recursive: true });
  await writeFile(registryPath, "{ not json", "utf8");
  await assert.rejects(createPartWorktree({ repoDir, root: join(scratch, "wt"), runId: RUN, part: "x", baseSha }), /not valid JSON|not overwritten/);
  assert.equal(await readFile(registryPath, "utf8"), "{ not json");
});

test("a git worktree add that git refuses after the intent is recorded as removed with git's line when nothing is at the path", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  const branch = `osa/${worktreeRunPrefix(RUN)}/part-refused`;
  const refused = await createPartWorktree({ repoDir, root: join(scratch, "wt"), runId: RUN, part: "refused", baseSha }, {
    afterIntent: () => git(repoDir, ["branch", branch, baseSha]).then(() => undefined),
  });
  assert.equal(refused.created, false);
  assert.match(refused.created ? "" : refused.reason, /git worktree add failed: .*already exists/);
  const entry = (await readWorktreeRegistry(repoDir, RUN))?.entries.find((e) => e.part === "refused");
  assert.equal(entry?.state, "removed", "the entry is not left intended");
  assert.match(entry?.reason ?? "", /already exists/);
  assert.equal((await reconcileWorktrees(repoDir, RUN)).recordedMissing.some((e) => e.part === "refused"), false);
  assert.equal(await git(repoDir, ["rev-parse", "--verify", `refs/heads/${branch}`]), baseSha, "the branch that git would not replace is kept");
});

test("a git worktree add that git refuses with something at the path records the entry as kept and deletes nothing", async () => {
  const { repoDir, scratch, baseSha } = await fixture();
  const root = join(scratch, "wt");
  const path = join(root, "blocked");
  const refused = await createPartWorktree({ repoDir, root, runId: RUN, part: "blocked", baseSha }, {
    afterIntent: () => writeFile(path, "someone's file\n", "utf8"),
  });
  assert.equal(refused.created, false);
  assert.match(refused.created ? "" : refused.reason, /git worktree add failed/);
  const entry = (await readWorktreeRegistry(repoDir, RUN))?.entries.find((e) => e.part === "blocked");
  assert.equal(entry?.state, "kept");
  assert.match(entry?.reason ?? "", /already exists|fatal/);
  assert.equal(await readFile(path, "utf8"), "someone's file\n", "nothing at the path is deleted");
});

test("(a) a tracked file symlink in the part's commit is left to git: OSA does not remove it, and the worktree is removed (skipped where git checks symlinks out as plain files)", async (t) => {
  const { repoDir, scratch, phaseBranch } = await fixture();
  await writeFile(join(repoDir, "target.txt"), "the target\n", "utf8");
  try {
    await symlink("target.txt", join(repoDir, "flink"));
  } catch {
    t.skip("this platform refuses to create a symbolic link");
    return;
  }
  await git(repoDir, ["add", "flink", "target.txt"]);
  await git(repoDir, ["commit", "-m", "track a symlink"]);
  const baseSha = await git(repoDir, ["rev-parse", "HEAD"]);
  const created = await createPartWorktree({ repoDir, root: join(scratch, "wt"), runId: RUN, part: "tracked", baseSha });
  assert.equal(created.created, true, created.created ? "" : created.reason);
  if (!created.created) return;
  if (!(await lstat(join(created.path, "flink"))).isSymbolicLink()) {
    t.skip("git checked the symlink out as a plain file on this platform");
    return;
  }
  const removed = await removePartWorktree({ repoDir, runId: RUN, path: created.path, branch: created.branch, phaseBranch });
  assert.equal(removed.removed, true, removed.removed ? "" : removed.reason);
  assert.equal(await exists(created.path), false, "the worktree is gone");
  assert.equal((await readWorktreeRegistry(repoDir, RUN))?.entries.find((e) => e.part === "tracked")?.state, "removed");
  assert.equal(await readFile(join(repoDir, "target.txt"), "utf8"), "the target\n", "the symlink's target is untouched");
});
