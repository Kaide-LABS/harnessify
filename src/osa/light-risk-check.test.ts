// The light-run risky-area check on real git history (PHASE_5_SPEC.md, B2, tests 3 and 4): a risky path, a path outside the declared paths and an
// escaping path stop the phase; OSA's own `runs/` files do not; an acknowledged path does not stop it again.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname } from "node:path";
import { runProcess } from "../util/exec.ts";
import { buildLightRiskCheck } from "./light-risk-check.ts";

const GIT_TIMEOUT_MS = 120_000;

async function git(repoDir: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd: repoDir, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  return result.stdout;
}

async function commitFile(dir: string, relPath: string, content: string): Promise<void> {
  await writeFile(`${dir}/${relPath}`, content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", `add ${relPath}`]);
}

/** A repository with one commit, then one commit holding `files`; returns the base and head commits. */
async function repoWithChange(files: readonly string[]): Promise<{ dir: string; base: string; head: string }> {
  const dir = await mkdtemp(`${tmpdir()}/osa-light-risk-`);
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  await commitFile(dir, "README.md", "start\n");
  const base = (await git(dir, ["rev-parse", "HEAD"])).trim();
  for (const file of files) {
    await mkdir(dirname(`${dir}/${file}`), { recursive: true });
    await writeFile(`${dir}/${file}`, "change\n", "utf8");
  }
  await git(dir, ["add", "-A"]);
  await git(dir, ["commit", "--quiet", "-m", "change"]);
  const head = (await git(dir, ["rev-parse", "HEAD"])).trim();
  return { dir, base, head };
}

async function withRepo(files: readonly string[], run: (dir: string, base: string, head: string) => Promise<void>): Promise<void> {
  const { dir, base, head } = await repoWithChange(files);
  try {
    await run(dir, base, head);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test("light risk check: a migration file stops the phase and names the path", async () => {
  await withRepo(["migrations/001.sql"], async (dir, base, head) => {
    const check = buildLightRiskCheck({ repoDir: dir, riskyPaths: [], declaredPaths: ["migrations/**"], acknowledgedPaths: new Set() });
    const result = await check.check({ phase: 1, baseSha: base, headSha: head });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.deepEqual([...result.paths], ["migrations/001.sql"]);
      assert.match(result.problem, /migrations\/001\.sql/);
    }
  });
});

test("light risk check: the stop names osa_build for carrying on, not the command-line flags", async () => {
  await withRepo(["migrations/001.sql"], async (dir, base, head) => {
    const check = buildLightRiskCheck({ repoDir: dir, riskyPaths: [], declaredPaths: ["migrations/**"], acknowledgedPaths: new Set() });
    const result = await check.check({ phase: 1, baseSha: base, headSha: head });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.problem, /osa_build with level "full"/);
      assert.match(result.problem, /osa_build with accept_light_risk: true/);
      assert.doesNotMatch(result.problem, /--accept-light-risk|--level full/);
    }
  });
});

test("light risk check: a changed file outside the declared paths stops the phase", async () => {
  await withRepo(["docs/notes.md"], async (dir, base, head) => {
    const check = buildLightRiskCheck({ repoDir: dir, riskyPaths: [], declaredPaths: ["src/**"], acknowledgedPaths: new Set() });
    const result = await check.check({ phase: 2, baseSha: base, headSha: head });
    assert.equal(result.ok, false);
    if (!result.ok) assert.deepEqual([...result.paths], ["docs/notes.md"]);
  });
});

test("light risk check: a file under runs/ does not stop the phase, and a declared, non-risky file passes", async () => {
  await withRepo(["runs/x/notes.md", "src/feature.ts"], async (dir, base, head) => {
    const check = buildLightRiskCheck({ repoDir: dir, riskyPaths: [], declaredPaths: ["src/**"], acknowledgedPaths: new Set() });
    assert.deepEqual(await check.check({ phase: 1, baseSha: base, headSha: head }), { ok: true });
  });
});

test("light risk check: an acknowledged path does not stop the phase again", async () => {
  await withRepo(["migrations/001.sql"], async (dir, base, head) => {
    const check = buildLightRiskCheck({ repoDir: dir, riskyPaths: [], declaredPaths: ["migrations/**"], acknowledgedPaths: new Set(["migrations/001.sql"]) });
    assert.deepEqual(await check.check({ phase: 1, baseSha: base, headSha: head }), { ok: true });
  });
});

test("light risk check: a built-in risky pattern is risky even when the path is declared", async () => {
  await withRepo(["package.json"], async (dir, base, head) => {
    const check = buildLightRiskCheck({ repoDir: dir, riskyPaths: [], declaredPaths: ["package.json"], acknowledgedPaths: new Set() });
    const result = await check.check({ phase: 1, baseSha: base, headSha: head });
    assert.equal(result.ok, false);
  });
});
