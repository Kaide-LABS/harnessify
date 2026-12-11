// The reviewer's throwaway-file guard (`scratch-guard.ts`) beside concurrent part worktrees and the shared install (`install-share.ts`). Real git worktrees,
// created at the same time as `build.parallel.concurrentWorktrees` does; the install is a closure that writes a small `node_modules` that includes the npm
// packages `tmp` and `debug`, whose file names look like a reviewer's script. No package manager runs and no provider is spawned.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runProcess } from "../util/exec.ts";
import { createPartWorktree } from "../verify/worktree.ts";
import type { InstallStepResult } from "./install-command.ts";
import { createInstallShare, WARM_DIR_NAME, type InstallShare } from "./install-share.ts";
import { looksLikeScratch, reviewerScratchDir, setAsideScratchFiles } from "./scratch-guard.ts";

const RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const PART_RUN = (letter: string): string => `3fa85f64-5717-4562-b3fc-2c963f66afa${letter}`;
const NPM_CI = ["npm", "ci"] as const;

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: 120_000 });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout.trim();
}

interface Setup {
  readonly repo: string;
  readonly root: string;
  readonly base: string;
  readonly dirs: readonly string[];
}

/** A repository and three part worktrees created at the same time, the registry reads and writes going through one gate as the swarm does. */
async function setup(t: { after: (fn: () => Promise<void>) => void }, gitignore: string): Promise<Setup> {
  const repo = await realpath(await mkdtemp(join(tmpdir(), "osa-scratch-parts-repo-")));
  const root = await realpath(await mkdtemp(join(tmpdir(), "osa-scratch-parts-root-")));
  t.after(async () => {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  await git(repo, ["init", "--quiet", "-b", "main"]);
  await git(repo, ["config", "user.email", "t@example.com"]);
  await git(repo, ["config", "user.name", "t"]);
  await writeFile(join(repo, ".gitignore"), gitignore, "utf8");
  await writeFile(join(repo, "package.json"), '{"name":"fixture"}\n', "utf8");
  await writeFile(join(repo, "a.txt"), "a\n", "utf8");
  await git(repo, ["add", "-A"]);
  await git(repo, ["commit", "--quiet", "-m", "base"]);
  const base = await git(repo, ["rev-parse", "HEAD"]);
  let chain: Promise<unknown> = Promise.resolve();
  const serialize = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.catch(() => undefined);
    return next;
  };
  const created = await Promise.all(["a", "b", "c"].map((letter) => createPartWorktree({ repoDir: repo, root: join(root, "wt"), runId: RUN, part: `p1-${letter}`, baseSha: base }, { serialize })));
  const dirs = created.map((c) => {
    if (!c.created) throw new Error(c.reason);
    return c.path;
  });
  return { repo, root: join(root, "wt"), base, dirs };
}

async function fakeInstall(dir: string): Promise<InstallStepResult> {
  const modules = join(dir, "node_modules");
  for (const [rel, text] of [
    ["tmp/index.js", "module.exports = 'tmp';\n"],
    ["tmp/lib/tmp.js", "module.exports = 'tmp lib';\n"],
    ["debug/src/debug.js", "module.exports = 'debug';\n"],
    ["left-pad/index.js", "module.exports = (s) => s;\n"],
    [".package-lock.json", '{"lockfileVersion":3}\n'],
  ] as const) {
    await mkdir(join(modules, rel, ".."), { recursive: true });
    await writeFile(join(modules, rel), text, "utf8");
  }
  return { ran: true, ok: true, alreadyInstalled: false, command: "npm ci", exitCode: 0, durationMs: 1, outputTail: "", reason: null };
}

async function listFiles(dir: string): Promise<string[]> {
  return (await readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1)).sort();
}

test("looksLikeScratch: a file inside node_modules is never a throwaway script, even when its package is called tmp or debug", () => {
  for (const path of ["node_modules/tmp/index.js", "node_modules/debug/src/debug.js", "node_modules/temp/lib/temp.js", "packages/app/node_modules/tmp/tmp.js"]) assert.equal(looksLikeScratch(path), false, path);
  assert.equal(looksLikeScratch("repro.mjs"), true);
  assert.equal(looksLikeScratch("src/tmp/x.ts"), true, "a tmp folder of the project's own is still scratch");
});

test("three part reviewers leave a script each in their own worktree, at the same time, beside one shared install: each script goes under its own worktree's .osa, nothing else moves", async (t) => {
  const s = await setup(t, "node_modules/\n");
  const share = createInstallShare({ installCommand: NPM_CI, root: s.root, baseSha: s.base }) as InstallShare;
  const counter: string[] = [];
  const installs = await Promise.all(
    s.dirs.map((dir) =>
      share.run({
        partName: dir.split("/").at(-1) as string,
        worktreeDir: dir,
        install: () => {
          counter.push(dir);
          return fakeInstall(dir);
        },
      }),
    ),
  );
  assert.equal(counter.length, 1, "one real install; the other two parts copied it");
  assert.deepEqual(installs.map((i) => i.how).sort(), ["copied", "copied", "ran"]);

  const modulesBefore = await Promise.all(s.dirs.map((dir) => listFiles(join(dir, "node_modules"))));
  // Each part reviewer leaves a script of the same name; the first also leaves a second one.
  const branchHeads = await Promise.all(s.dirs.map((dir) => git(dir, ["rev-parse", "HEAD"])));
  await Promise.all(s.dirs.map((dir, i) => writeFile(join(dir, "repro.mjs"), `part ${String(i)}\n`, "utf8")));
  await writeFile(join(s.dirs[0] as string, "debug.log"), "a second script\n", "utf8");

  // A resumed reviewer turn takes no snapshot of the untracked files (`untrackedBefore` is empty), so the guard has nothing but the names to go by.
  const results = await Promise.all(s.dirs.map((dir, i) => setAsideScratchFiles(dir, PART_RUN(String(i)))));

  for (const [i, dir] of s.dirs.entries()) {
    const moved = [...(results[i]?.moved ?? [])].sort();
    assert.deepEqual(moved, i === 0 ? ["debug.log", "repro.mjs"] : ["repro.mjs"], `part ${String(i)} moved its own scripts, and only those`);
    assert.deepEqual(results[i]?.failed, []);
    assert.equal(await readFile(join(reviewerScratchDir(dir, PART_RUN(String(i))), "repro.mjs"), "utf8"), `part ${String(i)}\n`, "kept under that worktree's own .osa, with its own content");
    assert.equal(existsSync(join(dir, "repro.mjs")), false, "out of the working tree");
    assert.deepEqual(await listFiles(join(dir, "node_modules")), modulesBefore[i], "the shared install is exactly as it was: nothing in it was taken for a script");
    assert.equal(await git(dir, ["rev-parse", "HEAD"]), branchHeads[i], "nothing was committed by the guard");
    assert.equal(await git(dir, ["status", "--porcelain"]), "?? .osa/", "the worktree holds nothing but OSA's own folder");
    if (installs[i]?.how === "copied") {
      const marker = JSON.parse(await readFile(join(dir, ".osa", "install-step.json"), "utf8")) as { command: string };
      assert.equal(marker.command, "npm ci", "the install marker of a copied install is still there");
    }
  }
  for (const i of [0, 1, 2]) assert.equal(existsSync(reviewerScratchDir(s.repo, PART_RUN(String(i)))), false, "nothing was set aside in the main working tree");
  assert.equal(await git(s.repo, ["status", "--porcelain"]), "?? .osa/", "the main working tree holds nothing but OSA's own folder");
  assert.equal(existsSync(join(s.root, WARM_DIR_NAME)), true, "the warm copy is not a worktree and the guard never looked at it");
  await share.dispose();
  for (const dir of s.dirs) assert.equal(existsSync(join(dir, "node_modules", "tmp", "index.js")), true, "removing the side folder leaves each worktree's own install");
});

test("a project that does not ignore node_modules: every part installs for itself, and a resumed reviewer turn still never moves a package out of it", async (t) => {
  const s = await setup(t, "# nothing ignored\n");
  const share = createInstallShare({ installCommand: NPM_CI, root: s.root, baseSha: s.base }) as InstallShare;
  const installs = await Promise.all(s.dirs.map((dir) => share.run({ partName: dir.split("/").at(-1) as string, worktreeDir: dir, install: () => fakeInstall(dir) })));
  assert.equal(installs.filter((i) => i.how === "copied").length, 0, "an install that leaves untracked files is not copied");
  const dir = s.dirs[1] as string;
  const before = await listFiles(join(dir, "node_modules"));
  await writeFile(join(dir, "scratch.js"), "x\n", "utf8");
  const { moved } = await setAsideScratchFiles(dir, PART_RUN("1"));
  assert.deepEqual(moved, ["scratch.js"]);
  assert.deepEqual(await listFiles(join(dir, "node_modules")), before);
  await share.dispose();
});
