// The read-only resume-safety check: each unsafe repository state gives exactly its own reason and leaves HEAD, every ref, the index and the
// working tree exactly as they were; a clean repository passes.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { initConfiguredRepo, repoTemplate } from "../util/repo-template.test.ts";
import { workingTreeFingerprint } from "../verify/git.ts";
import { tempGitRepo } from "./fixtures.test.ts";
import { checkResumeSafety } from "./resume-safety.ts";

const git = (repo: string, ...args: string[]): string => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
/** A git command that is expected to fail (a conflicted merge, rebase or cherry-pick). */
const gitMayFail = (repo: string, ...args: string[]): void => {
  spawnSync("git", args, { cwd: repo, stdio: "ignore" });
};

async function commit(repo: string, file: string, text: string, message: string): Promise<string> {
  await writeFile(join(repo, file), text, "utf8");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

interface Snapshot {
  readonly head: string;
  readonly refs: string;
  readonly index: string;
  readonly tree: string;
}

async function snapshot(repo: string): Promise<Snapshot> {
  let index = "absent";
  try {
    index = createHash("sha256").update(await readFile(join(repo, ".git", "index"))).digest("hex");
  } catch {
    // no index file yet
  }
  let head = "";
  try {
    head = git(repo, "rev-parse", "HEAD");
  } catch {
    head = "unborn";
  }
  return { head, refs: git(repo, "rev-parse", "--all"), index, tree: await workingTreeFingerprint(repo) };
}

/** A repository whose `main` and `side` branches change the same line of `f.txt`, so merging, rebasing or cherry-picking conflicts. */
async function conflictingRepo(): Promise<{ repo: string; sideTip: string }> {
  // Built with git once (about a dozen process starts), then a private copy per test.
  return { repo: await conflictTemplate.copyToTemp("osa-resume-safety-"), sideTip: preparedSideTip };
}

let preparedSideTip = "";
const conflictTemplate = repoTemplate(
  async (repo) => {
    await initConfiguredRepo(repo, { email: "osa-test@example.com", name: "osa-test", readme: "# fixture\n" });
    git(repo, "branch", "-M", "main");
    await commit(repo, "f.txt", "base\n", "base");
    git(repo, "checkout", "-q", "-b", "side");
    preparedSideTip = await commit(repo, "f.txt", "side\n", "side change");
    git(repo, "checkout", "-q", "main");
    await commit(repo, "f.txt", "main\n", "main change");
  },
  { refreshIndex: true },
);

async function expectOnly(repo: string, pattern: RegExp, requiredAncestors: readonly string[] = []): Promise<void> {
  const before = await snapshot(repo);
  const result = await checkResumeSafety({ repoDir: repo, requiredAncestors });
  assert.equal(result.ok, false);
  const reasons = result.ok ? [] : result.reasons;
  assert.equal(reasons.length, 1, `exactly one reason: ${reasons.join(" | ")}`);
  assert.match(reasons[0] ?? "", pattern);
  assert.deepStrictEqual(await snapshot(repo), before, "HEAD, refs, index and working tree are unchanged");
}

test("a clean repository on a branch, containing every required commit, passes", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  const first = git(repo, "rev-parse", "HEAD");
  await commit(repo, "a.txt", "a\n", "a");
  await writeFile(join(repo, "loose.txt"), "uncommitted work is fine\n", "utf8");
  assert.deepStrictEqual(await checkResumeSafety({ repoDir: repo, requiredAncestors: [first, git(repo, "rev-parse", "HEAD")] }), { ok: true });
});

test("a merge stopped on a conflict is reported (and its unmerged files are reported separately)", { timeout: 20_000 }, async () => {
  const { repo } = await conflictingRepo();
  gitMayFail(repo, "merge", "side");
  const before = await snapshot(repo);
  const result = await checkResumeSafety({ repoDir: repo, requiredAncestors: [] });
  assert.equal(result.ok, false);
  const reasons = result.ok ? [] : result.reasons;
  assert.ok(reasons.some((r) => /a merge is in progress/.test(r)), reasons.join(" | "));
  assert.ok(reasons.some((r) => /unmerged files/.test(r)), reasons.join(" | "));
  assert.equal(reasons.length, 2, "two conditions at once give two reasons");
  assert.deepStrictEqual(await snapshot(repo), before);
});

test("a merge in progress without unmerged files gives only its own reason", { timeout: 20_000 }, async () => {
  const { repo } = await conflictingRepo();
  gitMayFail(repo, "merge", "side");
  await writeFile(join(repo, "f.txt"), "resolved\n", "utf8");
  git(repo, "add", "f.txt");
  await expectOnly(repo, /a merge is in progress/);
});

test("a rebase stopped on a conflict is reported", { timeout: 20_000 }, async () => {
  const { repo } = await conflictingRepo();
  gitMayFail(repo, "rebase", "side");
  const result = await checkResumeSafety({ repoDir: repo, requiredAncestors: [] });
  assert.equal(result.ok, false);
  const reasons = result.ok ? [] : result.reasons;
  assert.ok(reasons.some((r) => /a rebase is in progress/.test(r)), reasons.join(" | "));
});

test("a cherry-pick in progress (conflict resolved in the index) gives only its own reason", { timeout: 20_000 }, async () => {
  const { repo, sideTip } = await conflictingRepo();
  gitMayFail(repo, "cherry-pick", sideTip);
  await writeFile(join(repo, "f.txt"), "resolved\n", "utf8");
  git(repo, "add", "f.txt");
  await expectOnly(repo, /a cherry-pick is in progress/);
});

test("an index.lock is reported, and OSA does not delete it", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  const lock = join(repo, ".git", "index.lock");
  await writeFile(lock, "", "utf8");
  await expectOnly(repo, /index\.lock/);
  await readFile(lock);
  await rm(lock);
});

test("unmerged index entries alone are reported", { timeout: 20_000 }, async () => {
  const { repo } = await conflictingRepo();
  gitMayFail(repo, "merge", "side");
  // Leaves the unmerged entries but removes the merge sentinel, so only the unmerged condition holds.
  await rm(join(repo, ".git", "MERGE_HEAD"));
  await expectOnly(repo, /unmerged files/);
});

test("a detached HEAD is reported", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  git(repo, "checkout", "-q", "--detach");
  await expectOnly(repo, /HEAD is detached/);
});

test("a required commit no longer on the branch is reported by its short id", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  const base = git(repo, "rev-parse", "HEAD");
  const lost = await commit(repo, "a.txt", "a\n", "turn work");
  git(repo, "reset", "-q", "--hard", base);
  await expectOnly(repo, new RegExp(`${lost.slice(0, 12)}.*reset or switched`), [base, lost]);
});

test("an unknown required object is reported, not thrown", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  await expectOnly(repo, /no longer contains commit/, ["f".repeat(40)]);
});

test("a missing directory gives one reason and nothing else is checked", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  const missing = join(repo, "does-not-exist");
  const result = await checkResumeSafety({ repoDir: missing, requiredAncestors: ["a".repeat(40)] });
  assert.equal(result.ok, false);
  assert.deepStrictEqual(result.ok ? [] : result.reasons.length, 1);
  assert.match(result.ok ? "" : (result.reasons[0] ?? ""), /missing or is not a git working tree/);
});

test("two unsafe conditions at once give two reasons", { timeout: 20_000 }, async () => {
  const repo = await tempGitRepo("osa-resume-safety-");
  git(repo, "checkout", "-q", "--detach");
  await writeFile(join(repo, ".git", "index.lock"), "", "utf8");
  const before = await snapshot(repo);
  const result = await checkResumeSafety({ repoDir: repo, requiredAncestors: [] });
  assert.equal(result.ok, false);
  assert.equal(result.ok ? 0 : result.reasons.length, 2);
  assert.deepStrictEqual(await snapshot(repo), before);
});
