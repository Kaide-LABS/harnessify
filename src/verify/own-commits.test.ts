// The list of commits OSA made itself: appended to by commitPaths only, read back by a resume.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { tempGitRepo } from "../osa/fixtures.test.ts";
import { commitPaths } from "./git.ts";
import { ownCommitsPath, readOwnCommits, recordOwnCommit } from "./own-commits.ts";

const git = (repo: string, ...args: string[]): string => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();

test("commitPaths records the commit it makes, and only that; a hand commit and a no-op commitPaths record nothing", async () => {
  const repo = await tempGitRepo("osa-own-commits-");
  assert.equal((await readOwnCommits(repo)).size, 0, "no file, no commits");
  await mkdir(join(repo, "notes"), { recursive: true });
  await writeFile(join(repo, "notes", "a.md"), "a\n", "utf8");
  const made = await commitPaths(repo, "chore: osa bookkeeping", ["notes"]);
  assert.deepStrictEqual([...(await readOwnCommits(repo))], [made]);
  assert.equal(await commitPaths(repo, "chore: nothing changed", ["notes"]), made, "nothing to commit returns HEAD");
  await writeFile(join(repo, "by-hand.txt"), "x\n", "utf8");
  git(repo, "add", "--", "by-hand.txt");
  git(repo, "commit", "-q", "-m", "by hand");
  assert.deepStrictEqual([...(await readOwnCommits(repo))], [made], "a commit OSA's function did not make is not on the list");
});

test("a damaged line or a malformed id is skipped, and recording never throws", async () => {
  const repo = await tempGitRepo("osa-own-commits-");
  const good = "a".repeat(40);
  await recordOwnCommit(repo, good);
  await writeFile(ownCommitsPath(repo), `${JSON.stringify({ oid: good })}\n{not json\n${JSON.stringify({ oid: "short" })}\n${JSON.stringify({ oid: 5 })}\n`, "utf8");
  assert.deepStrictEqual([...(await readOwnCommits(repo))], [good]);
  await recordOwnCommit(join(repo, "no", "such", "\0dir"), good);
});
