// Repository handling for one review: a fresh git copy for the reviewer, the checker and the test run, and the comparison of what the
// reviewer left behind with what it was given. Every child process goes through the codebase's single process wrapper (`runProcess`).
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { runProcess } from "../../../src/util/exec.ts";
import type { PilotTask } from "./types.ts";
import { checkerPath } from "./tasks.ts";

/** The environment for child processes that are not the reviewer: the parent's, without the marker `node --test` sets (a nested `node --test` would otherwise behave as a child of the outer run). */
function cleanEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && k !== "NODE_TEST_CONTEXT") env[k] = v;
  return env;
}

const GIT_IDENTITY = ["-c", "user.name=builder", "-c", "user.email=builder@example.invalid", "-c", "commit.gpgsign=false"];

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args: [...GIT_IDENTITY, ...args], cwd, env: cleanEnv(), timeoutMs: 60_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (${String(r.exitCode)}): ${r.stderr.slice(0, 300)}`);
  return r.stdout.trim();
}

export interface GitCopy {
  readonly baseSha: string;
  readonly builderSha: string;
  /** `git diff base builder`: what the builder added, as the reviewer prompt shows it. */
  readonly diff: string;
}

/** Turns the copied repository into a git repository with two commits: an empty base, then the builder's work. */
export async function initBuilderRepo(dir: string): Promise<GitCopy> {
  await git(dir, ["init", "-q", "-b", "main"]);
  await git(dir, ["commit", "-q", "--allow-empty", "-m", "base"]);
  const baseSha = await git(dir, ["rev-parse", "HEAD"]);
  await git(dir, ["add", "-A"]);
  await git(dir, ["commit", "-q", "-m", "Implement the phase spec and its tests"]);
  const builderSha = await git(dir, ["rev-parse", "HEAD"]);
  const diff = await git(dir, ["diff", baseSha, builderSha]);
  return { baseSha, builderSha, diff };
}

export async function listTree(dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  async function walk(d: string): Promise<void> {
    for (const e of await readdir(d, { withFileTypes: true })) {
      if (e.name === ".git" || e.name === "node_modules") continue;
      const full = join(d, e.name);
      if (e.isDirectory()) await walk(full);
      else if (e.isFile()) out.set(relative(dir, full).split("\\").join("/"), createHash("sha256").update(await readFile(full)).digest("hex"));
    }
  }
  await walk(dir);
  return out;
}

/** A path the reviewer may change without it counting as touching source: tests, docs (its own completion record), and hidden tooling folders. */
export function isTestOrDoc(path: string): boolean {
  return /^(test|tests)\//.test(path) || /\.test\.[cm]?[jt]s$/.test(path) || path.startsWith("docs/");
}

export interface TreeChanges {
  readonly changed: readonly string[];
  readonly added: readonly string[];
  readonly deleted: readonly string[];
}

export function diffTrees(before: Map<string, string>, after: Map<string, string>): TreeChanges {
  const changed: string[] = [];
  const added: string[] = [];
  const deleted: string[] = [];
  for (const [path, hash] of after) {
    const was = before.get(path);
    if (was === undefined) added.push(path);
    else if (was !== hash) changed.push(path);
  }
  for (const path of before.keys()) if (!after.has(path)) deleted.push(path);
  return { changed: changed.sort(), added: added.sort(), deleted: deleted.sort() };
}

/**
 * The non-test source files the reviewer modified or deleted, plus any file it added under `src/`. A new file elsewhere (a scratch script
 * left in the repository root) is not counted as a source change.
 */
export function sourceChanges(changes: TreeChanges): string[] {
  return [
    ...changes.changed.filter((p) => !isTestOrDoc(p)),
    ...changes.deleted.filter((p) => !isTestOrDoc(p)),
    ...changes.added.filter((p) => p.startsWith("src/")),
  ].sort();
}

export interface CheckerResult {
  readonly pass: boolean;
  readonly checks: readonly { readonly name: string; readonly ok: boolean; readonly detail: string }[];
  readonly raw: string;
}

/** Runs the task's hidden checker against a repository directory. A checker that crashes counts as not passing. */
export async function runChecker(task: PilotTask, repoDir: string): Promise<CheckerResult> {
  const r = await runProcess({ command: process.execPath, args: [checkerPath(task), repoDir], cwd: repoDir, env: cleanEnv(), timeoutMs: 60_000 });
  try {
    const parsed = JSON.parse(r.stdout.trim().split("\n").pop() ?? "") as { pass?: boolean; checks?: CheckerResult["checks"] };
    return { pass: parsed.pass === true && r.exitCode === 0, checks: parsed.checks ?? [], raw: r.stdout };
  } catch {
    return { pass: false, checks: [{ name: "checker crashed", ok: false, detail: (r.stderr || r.stdout).slice(0, 300) }], raw: r.stdout };
  }
}

/** Runs the repository's own tests (`node --test`). */
export async function runRepoTests(repoDir: string): Promise<{ readonly pass: boolean; readonly output: string }> {
  const r = await runProcess({ command: process.execPath, args: ["--test"], cwd: repoDir, env: cleanEnv(), timeoutMs: 120_000 });
  return { pass: r.exitCode === 0 && !r.timedOut, output: `${r.stdout}\n${r.stderr}`.slice(-2000) };
}

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}
