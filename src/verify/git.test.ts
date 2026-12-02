// Implements PHASE_1_SPEC.md §1.6 -- git.test.ts
//
// Direct coverage for the two primitives today's live-run bug chain turned on: `blobContentAt`, the
// commit-based content primitive `src/dispatch/record.ts` reconciles `artifacts_read` through, and
// `resetHard`, which `src/dispatch/run-loop.ts` uses to rewind the repository to the last
// known-good commit before dispatching a continuity retry. Every fixture is a real git repository
// in the test's temp dir, built via the sanctioned `runProcess` (this file never imports
// node:child_process directly -- only src/util/exec.ts may). The other primitives in `git.ts` are
// exercised by `continuity.test.ts` and `commits.test.ts`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { InternalError } from "../domain/errors.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File, sha256String } from "../util/hash.ts";
import { discardResumeSnapshot, restoreResumeSnapshot, takeResumeSnapshot } from "../dispatch/resume-snapshot.ts";
import { blobContentAt, blobOidAt, commitPaths, commitSummaries, resetHard, revParse, stageAllAndCommit, uncommittedPaths } from "./git.ts";
import { atomicRefUpdate, commitReplayProblem, excludeLocally, replayCommit, treeWithout } from "./git.ts";
import { join } from "node:path";

const GIT_TIMEOUT_MS = 120_000;

async function git(repoDir: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd: repoDir, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  }
  return result.stdout;
}

async function initRepo(dir: string): Promise<void> {
  await git(dir, ["init", "--quiet", "-b", "main"]);
  await git(dir, ["config", "user.email", "test@example.com"]);
  await git(dir, ["config", "user.name", "Test"]);
  // Pinned so the byte-for-byte assertions below do not depend on the host's global git config:
  // with `core.autocrlf=true` git would rewrite line endings between the working tree and the
  // object store, and a disk-vs-blob hash comparison would then be testing the host, not this code.
  await git(dir, ["config", "core.autocrlf", "false"]);
}

async function commitFile(dir: string, relPath: string, content: string, message: string): Promise<string> {
  await writeFile(`${dir}/${relPath}`, content, "utf8");
  await git(dir, ["add", relPath]);
  await git(dir, ["commit", "--quiet", "-m", message]);
  return (await git(dir, ["rev-parse", "HEAD"])).trim();
}

async function freshRepo(): Promise<string> {
  const dir = await mkdtemp(`${tmpdir()}/osa-git-test-`);
  await initRepo(dir);
  return dir;
}

test("blobContentAt returns a path's content exactly as it existed at the given commit", async () => {
  const dir = await freshRepo();
  try {
    const v0 = "export const answer = 41;\n";
    const v1 = "export const answer = 42;\n// corrected\n";
    const commit0 = await commitFile(dir, "answer.mjs", v0, "v0");
    const commit1 = await commitFile(dir, "answer.mjs", v1, "v1");

    assert.equal(await blobContentAt(dir, commit0, "answer.mjs"), v0);
    assert.equal(await blobContentAt(dir, commit1, "answer.mjs"), v1);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("blobContentAt reads the historical version even after the working tree has moved on", async () => {
  const dir = await freshRepo();
  try {
    const v0 = "line one\nline two\n";
    const commit0 = await commitFile(dir, "notes.md", v0, "v0");

    // The exact live-run shape: the file is edited *after* the commit whose content we want.
    await writeFile(`${dir}/notes.md`, "line one\nline two\nline three (added later)\n", "utf8");

    assert.equal(await blobContentAt(dir, commit0, "notes.md"), v0);
    assert.notEqual(await sha256File(`${dir}/notes.md`), sha256String(v0));
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("blobContentAt returns null for a path that did not exist at that commit", async () => {
  const dir = await freshRepo();
  try {
    const commit0 = await commitFile(dir, "first.txt", "first\n", "first");
    const commit1 = await commitFile(dir, "second.txt", "second\n", "second");

    // Absent at commit0 (it is created by commit1), present at commit1 -- the `null` return is the
    // same absent signal `blobOidAt` uses, which is what `reconcileHandoffRecord` drops entries on.
    assert.equal(await blobOidAt(dir, commit0, "second.txt"), null);
    assert.equal(await blobContentAt(dir, commit0, "second.txt"), null);
    assert.equal(await blobContentAt(dir, commit1, "second.txt"), "second\n");

    // A path that never existed in the repository at all.
    assert.equal(await blobContentAt(dir, commit1, "never-existed.txt"), null);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("blobContentAt is byte-for-byte faithful: no added newline, no EOL rewriting, non-ASCII preserved", async () => {
  const dir = await freshRepo();
  try {
    // Deliberately awkward: no trailing newline, an embedded CRLF, a tab, and non-ASCII text --
    // exactly the content shapes a `git show`-based or newline-normalising implementation corrupts.
    const content = "no-trailing-newline\r\n\tindented — café 日本語";
    const commit0 = await commitFile(dir, "awkward.txt", content, "awkward");

    const fromCommit = await blobContentAt(dir, commit0, "awkward.txt");
    assert.equal(fromCommit, content);
    assert.notEqual(fromCommit, `${content}\n`);

    // The load-bearing property for reconciliation: hashing the commit-based content with
    // `sha256String` yields exactly the hash `sha256File` computes over the same bytes on disk.
    assert.equal(sha256String(fromCommit as string), await sha256File(`${dir}/awkward.txt`));
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("blobContentAt returns an empty string (not null) for a file that is empty at that commit", async () => {
  const dir = await freshRepo();
  try {
    const commit0 = await commitFile(dir, "empty.txt", "", "empty");
    // `""` and `null` mean different things here: present-but-empty must not be dropped as absent.
    assert.equal(await blobContentAt(dir, commit0, "empty.txt"), "");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("resetHard rewinds the branch ref, the index and the working tree, discarding later commits and staged/unstaged edits", async () => {
  const dir = await freshRepo();
  try {
    const good = await commitFile(dir, "kept.txt", "good\n", "good");
    await commitFile(dir, "kept.txt", "clobbered\n", "bad edit");
    await commitFile(dir, "added-by-bad.txt", "bad\n", "bad addition");
    // Plus residue of the other two kinds: an unstaged edit and a staged-but-uncommitted new file.
    await writeFile(`${dir}/kept.txt`, "dirty working tree\n", "utf8");
    await writeFile(`${dir}/staged.txt`, "staged\n", "utf8");
    await git(dir, ["add", "staged.txt"]);
    // And one genuinely untracked file, standing in for a run's own `.osa/` bookkeeping.
    await writeFile(`${dir}/untracked.txt`, "untracked\n", "utf8");

    await resetHard(dir, good);

    assert.equal((await git(dir, ["rev-parse", "HEAD"])).trim(), good);
    assert.equal(await readFile(`${dir}/kept.txt`, "utf8"), "good\n");
    // A file introduced only by a discarded commit is gone from the working tree, not merely
    // untracked -- `--hard` resets tracked content on both sides of the move.
    await assert.rejects(() => readFile(`${dir}/added-by-bad.txt`, "utf8"));
    // Index and working tree both match HEAD again: nothing staged, nothing modified.
    assert.equal((await git(dir, ["status", "--porcelain", "--untracked-files=no"])).trim(), "");
    // ...but `--hard` is not `git clean`: a file git never tracked survives untouched, which is
    // what keeps a run's `.osa/` bookkeeping (deliberately never committed) intact across a
    // retry rewind.
    assert.equal(await readFile(`${dir}/untracked.txt`, "utf8"), "untracked\n");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("resetHard throws InternalError for a rev that does not resolve, rather than silently leaving HEAD where it was", async () => {
  const dir = await freshRepo();
  try {
    const only = await commitFile(dir, "only.txt", "only\n", "only");
    await assert.rejects(
      () => resetHard(dir, "0".repeat(40)),
      (err: unknown) => {
        assert.ok(err instanceof InternalError);
        return true;
      },
    );
    assert.equal((await git(dir, ["rev-parse", "HEAD"])).trim(), only);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("blobContentAt throws InternalError when the path resolves to a non-blob (a directory/tree)", async () => {
  const dir = await freshRepo();
  try {
    await mkdir(`${dir}/sub`, { recursive: true });
    await writeFile(`${dir}/sub/inner.txt`, "inner\n", "utf8");
    await git(dir, ["add", "sub/inner.txt"]);
    await git(dir, ["commit", "--quiet", "-m", "add subdir"]);
    const commit0 = (await git(dir, ["rev-parse", "HEAD"])).trim();

    // `sub` resolves to a tree, so the absent signal must NOT be used -- this is an unexpected
    // condition, mirroring `sha256File`'s EISDIR raising rather than reporting "missing".
    assert.notEqual(await blobOidAt(dir, commit0, "sub"), null);
    await assert.rejects(
      () => blobContentAt(dir, commit0, "sub"),
      (err: unknown) => {
        assert.ok(err instanceof InternalError);
        return true;
      },
    );
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a resume snapshot changes nothing, and after a hard reset brings back edits, deletions and new files byte for byte (autocrlf, .gitattributes)", async () => {
  const dir = await freshRepo();
  try {
    await git(dir, ["config", "core.autocrlf", "true"]);
    await writeFile(`${dir}/.gitignore`, "*.log\n", "utf8");
    await writeFile(`${dir}/.gitattributes`, "*.crlf text eol=crlf\n*.lf text eol=lf\n", "utf8");
    await git(dir, ["add", ".gitignore", ".gitattributes"]);
    await commitFile(dir, "kept.txt", "kept\n", "kept");
    await commitFile(dir, "edited.txt", "v1\n", "edited");
    await commitFile(dir, "rule.crlf", "rule\n", "rule");
    const base = await commitFile(dir, "deleted.txt", "deleted\n", "deleted");
    assert.deepStrictEqual(await uncommittedPaths(dir, [".osa"]), [], "a clean tree has nothing to keep");
    assert.equal(await takeResumeSnapshot(dir, "run", 7), null);

    const kept: Record<string, Buffer> = {
      "edited.txt": Buffer.from("v2, uncommitted, LF\n"),
      "rule.crlf": Buffer.from("LF although the rule says crlf\n"),
      "new.lf": Buffer.from("CRLF although the rule says lf\r\n"),
      "new [1] \u00e9.txt": Buffer.from("loose \u00e9, LF\n"),
      "staged.txt": Buffer.from("staged, LF\n"),
      "windows.txt": Buffer.from("crlf\r\n"),
      "blob.bin": Buffer.from([0, 255, 13, 10, 10, 13]),
    };
    for (const [f, bytes] of Object.entries(kept)) await writeFile(`${dir}/${f}`, bytes);
    await rm(`${dir}/deleted.txt`);
    await git(dir, ["add", "staged.txt"]);
    await writeFile(`${dir}/build.log`, "ignored\n", "utf8");
    await mkdir(`${dir}/.osa`, { recursive: true });
    await writeFile(`${dir}/.osa/rec.json`, "{}\n", "utf8");
    const statusBefore = await git(dir, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);

    const snapshot = await takeResumeSnapshot(dir, "run", 7);
    assert.ok(snapshot !== null);
    assert.equal(snapshot.base, base);
    assert.equal((await git(dir, ["rev-parse", "HEAD"])).trim(), base);
    assert.equal(await git(dir, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]), statusBefore, "HEAD, index and files unchanged");
    assert.deepStrictEqual(
      snapshot.paths.map((p) => [p.path, p.deleted]).sort(),
      [...Object.keys(kept).map((f) => [f, false]), ["deleted.txt", true]].sort(),
      "no ignored file, no .osa/, the deletion recorded",
    );
    const manifest = JSON.parse(await readFile(`${snapshot.dir}/manifest.json`, "utf8")) as { base: string; how_to_restore: string };
    assert.equal(manifest.base, base);
    assert.match(manifest.how_to_restore, /copy each file under files\//);

    // What a failed attempt would do: commit over everything with a plain `git add -A`, then the hard reset back to where the snapshot was taken.
    for (const f of Object.keys(kept)) await writeFile(`${dir}/${f}`, "failed attempt\n", "utf8");
    await writeFile(`${dir}/deleted.txt`, "back again\n", "utf8");
    await writeFile(`${dir}/kept.txt`, "changed by the failed attempt\n", "utf8");
    await git(dir, ["add", "-A", "--", ".", ":(exclude).osa/rec.json"]);
    assert.equal(await git(dir, ["ls-files", "--", ".osa/runs"]), "", "the snapshot's own .gitignore keeps it out of an agent's git add -A");
    await git(dir, ["commit", "--quiet", "-m", "failed attempt"]);
    await resetHard(dir, base);
    await assert.rejects(readFile(`${dir}/new [1] \u00e9.txt`), "the reset removed the loose file the failed attempt had committed");

    await restoreResumeSnapshot(dir, snapshot);
    assert.equal((await git(dir, ["rev-parse", "HEAD"])).trim(), base);
    for (const [f, bytes] of Object.entries(kept)) assert.deepStrictEqual(await readFile(`${dir}/${f}`), bytes, f);
    await assert.rejects(readFile(`${dir}/deleted.txt`, "utf8"));
    assert.equal((await readFile(`${dir}/kept.txt`, "utf8")).replace(/\r\n/g, "\n"), "kept\n");
    assert.equal(await readFile(`${dir}/build.log`, "utf8"), "ignored\n");
    assert.equal(await readFile(`${dir}/.osa/rec.json`, "utf8"), "{}\n");
    assert.equal(await git(dir, ["diff", "--cached", "--name-only"]), "", "the index is left at HEAD: the restored work is uncommitted");
    await discardResumeSnapshot(snapshot);
    await assert.rejects(readFile(`${snapshot.dir}/manifest.json`));
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a resume snapshot skips a nested repository and submodules (listed in the manifest), and its restore never deletes or rewrites them", async () => {
  const dir = await freshRepo();
  try {
    const upstream = await freshRepo();
    await commitFile(upstream, "u.txt", "u1\n", "u1");
    await git(dir, ["-c", "protocol.file.allow=always", "submodule", "add", "-q", upstream, "sm"]);
    await git(dir, ["-c", "protocol.file.allow=always", "submodule", "add", "-q", upstream, "gone"]);
    await git(dir, ["commit", "--quiet", "-m", "two submodules"]);
    const base = (await git(dir, ["rev-parse", "HEAD"])).trim();
    await rm(upstream, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

    // The cut-off turn: a new nested repository with a commit, a commit inside one submodule, the other submodule deleted, one loose file.
    await mkdir(`${dir}/nested`);
    await initRepo(`${dir}/nested`);
    await commitFile(`${dir}/nested`, "n.txt", "nested\n", "n1");
    await git(`${dir}/sm`, ["config", "user.email", "test@example.com"]);
    await git(`${dir}/sm`, ["config", "user.name", "Test"]);
    const smCommit = await commitFile(`${dir}/sm`, "u.txt", "u2 by the cut-off turn\n", "u2");
    await rm(`${dir}/gone`, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await writeFile(`${dir}/loose.txt`, "loose\n", "utf8");

    const snapshot = await takeResumeSnapshot(dir, "run", 5);
    assert.ok(snapshot !== null);
    assert.deepStrictEqual(snapshot.paths.map((p) => p.path), ["loose.txt"]);
    assert.deepStrictEqual([...snapshot.skipped].sort(), ["gone", "nested", "sm"]);
    const manifest = JSON.parse(await readFile(`${snapshot.dir}/manifest.json`, "utf8")) as { skipped: { path: string; reason: string }[] };
    assert.deepStrictEqual(manifest.skipped.map((s) => s.path).sort(), ["gone", "nested", "sm"]);
    assert.match(manifest.skipped[0]?.reason ?? "", /nested git repository or submodule/);

    await git(dir, ["add", "-A"]);
    await git(dir, ["commit", "--quiet", "-m", "failed attempt"]);
    await resetHard(dir, base);
    await restoreResumeSnapshot(dir, snapshot);

    assert.equal(await readFile(`${dir}/loose.txt`, "utf8"), "loose\n");
    assert.equal(await readFile(`${dir}/nested/n.txt`, "utf8"), "nested\n", "the nested repository is left as it was");
    assert.equal((await git(`${dir}/nested`, ["log", "--format=%s"])).trim(), "n1");
    assert.equal((await git(`${dir}/sm`, ["rev-parse", "HEAD"])).trim(), smCommit, "the submodule keeps the cut-off turn's commit");
    assert.equal(await readFile(`${dir}/sm/u.txt`, "utf8"), "u2 by the cut-off turn\n");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a resume snapshot that cannot be put back throws an error naming where the files are and how to get them back", async () => {
  const dir = await freshRepo();
  try {
    const base = await commitFile(dir, "kept.txt", "kept\n", "kept");
    await writeFile(`${dir}/loose.txt`, "loose\n", "utf8");
    const snapshot = await takeResumeSnapshot(dir, "run", 3);
    assert.ok(snapshot !== null);
    await rm(`${snapshot.dir}/files/loose.txt`);
    await assert.rejects(restoreResumeSnapshot(dir, snapshot), (err: unknown) => {
      assert.ok(err instanceof InternalError);
      assert.ok(err.message.includes(`${snapshot.dir}/files`), err.message);
      assert.ok(err.message.includes(`${snapshot.dir}/manifest.json`), err.message);
      assert.ok(err.message.includes(base), err.message);
      assert.match(err.message, /copy each file under files\/ to the same path in the repository/);
      return true;
    });
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("commitSummaries gives each commit's abbreviated id and subject in order, and throws InternalError for an unknown commit", async () => {
  const dir = await freshRepo();
  try {
    const first = await commitFile(dir, "a.txt", "a\n", "first subject");
    const second = await commitFile(dir, "b.txt", "b\n", "second subject\n\nbody line that is not part of the subject");
    const summaries = await commitSummaries(dir, [first, second]);
    assert.deepStrictEqual(
      summaries.map((c) => c.subject),
      ["first subject", "second subject"],
    );
    assert.ok(first.startsWith(summaries[0]?.id ?? "?") && (summaries[0]?.id.length ?? 0) < first.length);
    assert.ok(second.startsWith(summaries[1]?.id ?? "?"));
    await assert.rejects(commitSummaries(dir, ["f".repeat(40)]), (err: unknown) => err instanceof InternalError);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("commitPaths refuses any path under .osa and commits nothing, so OSA's own .osa/ files never enter history", async () => {
  const dir = await freshRepo();
  try {
    const head = await commitFile(dir, "seed.txt", "seed\n", "seed");
    await mkdir(`${dir}/.osa/memory`, { recursive: true });
    await writeFile(`${dir}/.osa/memory/decisions.md`, "- a fact\n", "utf8");
    for (const bad of [".osa", ".osa/", ".osa/memory", ".osa/memory/decisions.md", "./.osa/memory/decisions.md", ".osa\memory\decisions.md"]) {
      await assert.rejects(commitPaths(dir, "chore: must not happen", [bad]), (err: unknown) => err instanceof InternalError, bad);
    }
    assert.equal(await revParse(dir, "HEAD"), head, "no commit was made");
    assert.equal(await git(dir, ["ls-files", "--", ".osa"]), "", "nothing under .osa is tracked");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("stageAllAndCommit never commits a path under .osa, even when the caller passes no exclusion", async () => {
  const dir = await freshRepo();
  try {
    const head = await commitFile(dir, "seed.txt", "seed\n", "seed");
    await mkdir(`${dir}/.osa/memory`, { recursive: true });
    await writeFile(`${dir}/.osa/memory/decisions.md`, "- a fact\n", "utf8");
    await writeFile(`${dir}/work.txt`, "real work\n", "utf8");
    const oid = await stageAllAndCommit(dir, "chore: capture leftovers");
    assert.notEqual(oid, head);
    assert.equal(await git(dir, ["ls-tree", "-r", "--name-only", "HEAD"]), "seed.txt\nwork.txt\n", "only the real work is committed");
    assert.equal(await git(dir, ["ls-files", "--", ".osa"]), "", "nothing under .osa is tracked");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// ---- history rewrite plumbing (item 7): treeWithout, replayCommit, atomicRefUpdate, excludeLocally ----

async function seedTree(dir: string): Promise<void> {
  await mkdir(`${dir}/runs/a`, { recursive: true });
  await mkdir(`${dir}/runs/b`, { recursive: true });
  await mkdir(`${dir}/src/sp ace`, { recursive: true });
  await writeFile(`${dir}/README.md`, "readme\n", "utf8");
  await writeFile(`${dir}/runs/a/x.md`, "x\n", "utf8");
  await writeFile(`${dir}/runs/b/y.md`, "y\n", "utf8");
  await writeFile(`${dir}/src/sp ace/ünï.txt`, "unicode name\n", "utf8");
  await writeFile(`${dir}/run.sh`, "#!/bin/sh\necho hi\n", "utf8");
  await git(dir, ["add", "-A"]);
  await git(dir, ["update-index", "--chmod=+x", "run.sh"]);
  await git(dir, ["commit", "--quiet", "-m", "seed"]);
}

test("treeWithout drops only the named path, copies every other entry byte for byte, and drops a parent left empty", async () => {
  const dir = await freshRepo();
  try {
    await seedTree(dir);
    const before = await git(dir, ["ls-tree", "-r", "-z", "HEAD"]);
    const noA = await treeWithout(dir, "HEAD", "runs/a");
    const afterA = await git(dir, ["ls-tree", "-r", "-z", noA]);
    assert.deepEqual(
      afterA.split("\0").filter((l) => l !== ""),
      before.split("\0").filter((l) => l !== "" && !l.endsWith("\truns/a/x.md")),
      "every remaining entry (mode, type, blob id, name) is identical",
    );
    assert.match(afterA, /100755 blob [0-9a-f]+\trun\.sh/, "the executable bit survives");
    assert.ok(afterA.includes("src/sp ace/ünï.txt"), "a name with a space and non-ASCII characters survives");
    const noB = await treeWithout(dir, noA, "runs/b");
    assert.equal(await git(dir, ["ls-tree", noB, "runs"]), "", "runs/ is dropped once it is empty");
    assert.equal(await treeWithout(dir, "HEAD", "runs/zzz"), (await revParse(dir, "HEAD^{tree}")), "a path that is not there changes nothing");
    assert.equal(await treeWithout(dir, "HEAD", "README.md/inside"), (await revParse(dir, "HEAD^{tree}")), "a path through a file changes nothing");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("replayCommit with the same tree and parents gives the same commit id back; a new tree keeps author, committer, dates and the CRLF message exactly", async () => {
  const dir = await freshRepo();
  try {
    const first = await commitFile(dir, "a.txt", "a\n", "first");
    await writeFile(`${dir}/b.txt`, "b\n", "utf8");
    await git(dir, ["add", "b.txt"]);
    await writeFile(`${dir}/msg.txt`, "subject ✓\r\n\r\nbody with CRLF\r\n", "utf8");
    const env = { ...process.env, GIT_AUTHOR_NAME: "Au Thor", GIT_AUTHOR_EMAIL: "au@example.com", GIT_AUTHOR_DATE: "2020-01-02T03:04:05+0100", GIT_COMMITTER_DATE: "2021-02-03T04:05:06-0500" } as Record<string, string>;
    const made = await runProcess({ command: "git", args: ["commit", "--quiet", "--cleanup=verbatim", "-F", "msg.txt"], cwd: dir, timeoutMs: GIT_TIMEOUT_MS, env });
    assert.equal(made.exitCode, 0, made.stderr);
    const second = (await git(dir, ["rev-parse", "HEAD"])).trim();
    const tree = (await git(dir, ["rev-parse", `${second}^{tree}`])).trim();
    assert.equal(await replayCommit(dir, second, { tree, parents: [first] }), second, "same tree and parents: same id");

    const emptyTree = (await git(dir, ["mktree"])).trim();
    assert.match(emptyTree, /^[0-9a-f]{40}$/);
    const replayed = await replayCommit(dir, second, { tree: emptyTree, parents: [] });
    assert.notEqual(replayed, second);
    const rawOld = await git(dir, ["cat-file", "commit", second]);
    const rawNew = await git(dir, ["cat-file", "commit", replayed]);
    const lines = (raw: string) => raw.split("\n").filter((l) => l.startsWith("author ") || l.startsWith("committer "));
    assert.deepEqual(lines(rawNew), lines(rawOld));
    assert.equal(rawNew.slice(rawNew.indexOf("\n\n")), rawOld.slice(rawOld.indexOf("\n\n")), "the message is identical, CRLF included");
    assert.ok(rawNew.includes("\r\n"), "the CRLF is still there");
    assert.ok(rawNew.startsWith(`tree ${emptyTree}\n`) && !rawNew.includes("\nparent "), "the new tree and the (empty) new parent list are in");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("replayCommit refuses a commit with a signature, an encoding header or a message that is not UTF-8, and writes nothing", async () => {
  const dir = await freshRepo();
  try {
    const first = await commitFile(dir, "a.txt", "a\n", "first");
    const tree = (await git(dir, ["rev-parse", `${first}^{tree}`])).trim();
    const ident = "A <a@example.com> 1700000000 +0000";
    const make = async (body: Buffer, name: string): Promise<string> => {
      const file = join(dir, ".git", name);
      await writeFile(file, body);
      return (await git(dir, ["hash-object", "-t", "commit", "-w", "--no-filters", file])).trim();
    };
    const head = `tree ${tree}\nparent ${first}\nauthor ${ident}\ncommitter ${ident}\n`;
    const signed = await make(Buffer.from(`${head}gpgsig -----BEGIN PGP SIGNATURE-----\n \n abc\n -----END PGP SIGNATURE-----\n\nsigned\n`), "c1");
    const encoded = await make(Buffer.from(`${head}encoding ISO-8859-1\n\nencoded\n`), "c2");
    const latin1 = await make(Buffer.concat([Buffer.from(`${head}\ncaf`), Buffer.from([0xe9]), Buffer.from("\n")]), "c3");
    const plain = await make(Buffer.from(`${head}\nplain\n`), "c4");
    assert.equal(await commitReplayProblem(dir, plain), null);
    for (const [oid, word] of [[signed, "signature"], [encoded, "encoding"], [latin1, "UTF-8"]] as const) {
      const problem = await commitReplayProblem(dir, oid);
      assert.ok(problem !== null && problem.includes(word), `${word}: ${String(problem)}`);
      await assert.rejects(replayCommit(dir, oid, { tree, parents: [first] }), (err: unknown) => err instanceof InternalError, word);
    }
    assert.equal(await replayCommit(dir, plain, { tree, parents: [first] }), plain);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("atomicRefUpdate creates the hidden ref and moves the branch in one step, and changes neither when one of them cannot be done", async () => {
  const dir = await freshRepo();
  try {
    const one = await commitFile(dir, "a.txt", "1\n", "one");
    const two = await commitFile(dir, "a.txt", "2\n", "two");
    // The branch is at `two`: a stale expected old value must refuse and leave the hidden ref uncreated.
    await assert.rejects(atomicRefUpdate(dir, { hiddenRef: "refs/osa/runs/r1", branchRef: "refs/heads/main", oldTip: one, newTip: one }), (err: unknown) => err instanceof InternalError);
    assert.equal((await runProcess({ command: "git", args: ["rev-parse", "-q", "--verify", "refs/osa/runs/r1"], cwd: dir, timeoutMs: GIT_TIMEOUT_MS })).exitCode, 1, "the hidden ref was not created");
    assert.equal(await revParse(dir, "refs/heads/main"), two);
    // A hidden ref that already exists must refuse and leave the branch where it was.
    await git(dir, ["update-ref", "refs/osa/runs/r2", one]);
    await assert.rejects(atomicRefUpdate(dir, { hiddenRef: "refs/osa/runs/r2", branchRef: "refs/heads/main", oldTip: two, newTip: one }), (err: unknown) => err instanceof InternalError);
    assert.equal(await revParse(dir, "refs/heads/main"), two, "the branch did not move");
    assert.equal(await revParse(dir, "refs/osa/runs/r2"), one);
    // The good case.
    await atomicRefUpdate(dir, { hiddenRef: "refs/osa/runs/r3", branchRef: "refs/heads/main", oldTip: two, newTip: one });
    assert.equal(await revParse(dir, "refs/heads/main"), one);
    assert.equal(await revParse(dir, "refs/osa/runs/r3"), two);
    // Refs that could break the stdin protocol are refused before git is asked.
    await assert.rejects(atomicRefUpdate(dir, { hiddenRef: "refs/osa/runs/x y", branchRef: "refs/heads/main", oldTip: one, newTip: one }), (err: unknown) => err instanceof InternalError);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("excludeLocally appends the pattern to the shared info/exclude once, with or without a trailing newline, and from a linked worktree", async () => {
  const dir = await freshRepo();
  const wt = `${dir}-wt`;
  try {
    await commitFile(dir, "a.txt", "1\n", "one");
    const exclude = join(dir, ".git", "info", "exclude");
    assert.equal(await excludeLocally(dir, "/runs/r1/"), true);
    assert.equal(await excludeLocally(dir, "/runs/r1/"), false, "idempotent");
    await writeFile(exclude, (await readFile(exclude, "utf8")).replace(/\s+$/, ""), "utf8");
    assert.equal(await excludeLocally(dir, "/runs/r2/"), true);
    const lines = (await readFile(exclude, "utf8")).split(/\r?\n/);
    assert.equal(lines.filter((l) => l === "/runs/r1/").length, 1);
    assert.ok(lines.includes("/runs/r2/"), "appended on its own line");
    await git(dir, ["worktree", "add", "-q", "-b", "side", wt]);
    assert.equal(await excludeLocally(wt, "/runs/r3/"), true);
    assert.ok((await readFile(exclude, "utf8")).includes("/runs/r3/"), "written to the common directory's info/exclude");
    assert.equal(await excludeLocally(dir, "/runs/r3/"), false, "the main working tree sees the same file");
    await mkdir(`${wt}/runs/r3`, { recursive: true });
    await writeFile(`${wt}/runs/r3/f.txt`, "x\n", "utf8");
    assert.equal((await runProcess({ command: "git", args: ["check-ignore", "-q", "runs/r3/f.txt"], cwd: wt, timeoutMs: GIT_TIMEOUT_MS })).exitCode, 0, "ignored in the linked worktree");
    await assert.rejects(excludeLocally(dir, "bad\npattern"), (err: unknown) => err instanceof InternalError);
  } finally {
    await rm(wt, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
