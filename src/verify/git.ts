// Implements PHASE_1_SPEC.md §6.5 -- [DET]
//
// Thin, typed wrappers over the exact git plumbing commands the deterministic verifiers need. No
// function in this module parses porcelain output; all use plumbing or explicitly stable formats
// (`-z`, `--format=%B`), because porcelain output is documented by git as subject to change.

import { createHash } from "node:crypto";
import { appendFile, copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ContinuityError, InternalError } from "../domain/errors.ts";
import { runProcess } from "../util/exec.ts";
import { mapOrdered } from "../util/ordered-map.ts";
import { OSA_DIR_NAME } from "../util/paths.ts";
import { recordOwnCommit } from "./own-commits.ts";

const GIT_TIMEOUT_MS = 30_000;

/** How many independent read-only git calls of one list run at once (see `mapOrdered`). */
const READS_IN_PARALLEL = 6;

async function git(repoDir: string, args: readonly string[], extra: { readonly env?: Readonly<Record<string, string>>; readonly stdin?: string } = {}) {
  return runProcess({ command: "git", args, cwd: repoDir, timeoutMs: GIT_TIMEOUT_MS, ...extra });
}

/** `git --version`'s raw stdout, trimmed, or `null` if git is not found or fails to run. */
export async function gitVersion(repoDir: string): Promise<string | null> {
  const result = await git(repoDir, ["--version"]);
  if (result.exitCode !== 0) {
    return null;
  }
  return result.stdout.trim();
}

/** Resolves `rev` (e.g. `HEAD`, a short SHA, a ref name) to its full object id. Throws on failure. */
export async function revParse(repoDir: string, rev: string): Promise<string> {
  const result = await git(repoDir, ["rev-parse", rev]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git rev-parse ${rev} failed in ${repoDir}: ${result.stderr.trim()}`, {
      repoDir,
      rev,
      exitCode: result.exitCode,
      stderr: result.stderr,
    });
  }
  return result.stdout.trim();
}

/** `git rev-parse --abbrev-ref HEAD`. Returns the literal string `HEAD` in a detached-HEAD state. */
export async function currentBranch(repoDir: string): Promise<string> {
  const result = await git(repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git rev-parse --abbrev-ref HEAD failed in ${repoDir}: ${result.stderr.trim()}`, {
      repoDir,
      exitCode: result.exitCode,
      stderr: result.stderr,
    });
  }
  return result.stdout.trim();
}

/**
 * `git merge-base --is-ancestor <ancestor> <descendant>`. Exit `0` -> `true`; exit `1` -> `false`;
 * exit `128` (a malformed/unknown object) -> throws {@link ContinuityError} with
 * `code: "GIT_BAD_OBJECT"` -- a bad object must never be silently read as "not an ancestor".
 */
export async function isAncestor(repoDir: string, ancestor: string, descendant: string): Promise<boolean> {
  const result = await git(repoDir, ["merge-base", "--is-ancestor", ancestor, descendant]);
  if (result.exitCode === 0) {
    return true;
  }
  if (result.exitCode === 1) {
    return false;
  }
  throw new ContinuityError(
    `git merge-base --is-ancestor ${ancestor} ${descendant} returned exit ${String(result.exitCode)} ` +
      `(bad object) in ${repoDir}: ${result.stderr.trim()}`,
    { code: "GIT_BAD_OBJECT", repoDir, ancestor, descendant, exitCode: result.exitCode, stderr: result.stderr },
  );
}

/**
 * `git diff --name-only -z <fromOid>..<toOid>`. `-z` is mandatory: paths with spaces or
 * non-ASCII characters break the newline-separated form. Splits on `\0` and drops the trailing
 * empty element.
 */
export async function changedPaths(repoDir: string, fromOid: string, toOid: string): Promise<readonly string[]> {
  const result = await git(repoDir, ["diff", "--name-only", "-z", `${fromOid}..${toOid}`]);
  if (result.exitCode !== 0) {
    throw new InternalError(
      `git diff --name-only -z ${fromOid}..${toOid} failed in ${repoDir}: ${result.stderr.trim()}`,
      { repoDir, fromOid, toOid, exitCode: result.exitCode, stderr: result.stderr },
    );
  }
  const parts = result.stdout.split("\0");
  if (parts.length > 0 && parts[parts.length - 1] === "") {
    parts.pop();
  }
  return parts;
}

/**
 * `git rev-parse <oid>:<repoRelPath>`. Exit `0` -> the blob OID (trimmed); non-zero -> `null`
 * (the path did not exist at that commit).
 */
export async function blobOidAt(repoDir: string, oid: string, repoRelPath: string): Promise<string | null> {
  const result = await git(repoDir, ["rev-parse", `${oid}:${repoRelPath}`]);
  if (result.exitCode !== 0) {
    return null;
  }
  return result.stdout.trim();
}

/**
 * The content of `repoRelPath` **as it existed at commit `oid`**, or `null` if that path did not
 * exist at that commit -- deliberately mirroring {@link blobOidAt}'s `null`-on-absent convention,
 * because callers use "absent at that commit" as a real signal rather than an error (see
 * `src/dispatch/record.ts`, which drops rather than fails on such an entry).
 *
 * The path is first read with a single `git cat-file blob <oid>:<path>`, which gives the same bytes; the rest of this comment describes the two-step form
 * that decides every case that call does not succeed in. Built as two plumbing calls, not one: {@link blobOidAt} (`git rev-parse <oid>:<path>`) resolves
 * the blob first, which is what supplies the clean absent signal, and `git cat-file blob <blobOid>`
 * then emits that blob's stored bytes verbatim. `git show <oid>:<path>` would have collapsed both
 * steps into one command, but at the cost of the distinct absent signal and of `show`'s
 * user-facing-output remit; `cat-file blob` is the plumbing form whose entire contract is "write
 * this object's raw content, unmodified" -- it applies no smudge/EOL filter and adds no trailing
 * newline of its own, so the bytes hash identically to the file `git checkout` of that commit would
 * produce under a `core.autocrlf`-neutral configuration.
 *
 * Returned as a string rather than a `Buffer` because `src/util/exec.ts` -- the only module allowed
 * to spawn -- decodes child stdout as UTF-8. That is exact for the text artifacts OSA
 * reconciles (source files, Markdown specs, JSON), and is a deliberate, documented narrowing for a
 * genuinely binary blob, whose invalid UTF-8 sequences would decode lossily. Requesting a
 * non-blob object (e.g. a directory path, which resolves to a *tree*) throws {@link InternalError}
 * rather than returning `null`, matching how the on-disk equivalent (`sha256File` on a directory)
 * also raises rather than reporting "missing".
 */
export async function blobContentAt(repoDir: string, oid: string, repoRelPath: string): Promise<string | null> {
  // Fast path: `git cat-file blob <oid>:<path>` resolves and reads in one process start and emits the very bytes the two-step form below does. Whenever it
  // does not succeed (the path is absent, or is not a blob), the two-step form decides between `null` and the error exactly as before.
  const direct = await git(repoDir, ["cat-file", "blob", `${oid}:${repoRelPath}`]);
  if (direct.exitCode === 0) {
    return direct.stdout;
  }
  const blobOid = await blobOidAt(repoDir, oid, repoRelPath);
  if (blobOid === null) {
    return null;
  }
  const result = await git(repoDir, ["cat-file", "blob", blobOid]);
  if (result.exitCode !== 0) {
    throw new InternalError(
      `git cat-file blob ${blobOid} (for "${repoRelPath}" at ${oid}) failed in ${repoDir}: ${result.stderr.trim()}`,
      { repoDir, oid, repoRelPath, blobOid, exitCode: result.exitCode, stderr: result.stderr },
    );
  }
  return result.stdout;
}

/**
 * `git rev-list --reverse <fromOid>..<toOid>`. Oldest-first list of commit ids; empty output
 * yields an empty array.
 */
export async function commitsBetween(repoDir: string, fromOid: string, toOid: string): Promise<readonly string[]> {
  const result = await git(repoDir, ["rev-list", "--reverse", `${fromOid}..${toOid}`]);
  if (result.exitCode !== 0) {
    throw new InternalError(
      `git rev-list --reverse ${fromOid}..${toOid} failed in ${repoDir}: ${result.stderr.trim()}`,
      { repoDir, fromOid, toOid, exitCode: result.exitCode, stderr: result.stderr },
    );
  }
  const trimmed = result.stdout.trim();
  return trimmed === "" ? [] : trimmed.split("\n");
}

/**
 * The newest commit in HEAD's history whose message contains `text` (a fixed string, not a pattern), or `null` when there is none. Used to find the
 * commit OSA made to close a build phase. A non-zero exit throws {@link InternalError}.
 */
export async function findCommitByMessage(repoDir: string, text: string): Promise<string | null> {
  const result = await git(repoDir, ["log", "--fixed-strings", `--grep=${text}`, "--format=%H", "-n", "1"]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git log --grep failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, exitCode: result.exitCode, stderr: result.stderr });
  }
  const oid = result.stdout.trim();
  return oid === "" ? null : oid;
}

/**
 * `git diff <fromOid>..<toOid>` -- the full unified diff body (no `--name-only`), unlike
 * {@link changedPaths}, which intentionally returns only names. Exit non-zero -> {@link InternalError},
 * matching this file's existing wrapper convention exactly. Implements PHASE_3_SPEC.md §1.6.
 */
export async function diffText(repoDir: string, fromOid: string, toOid: string): Promise<string> {
  const result = await git(repoDir, ["diff", `${fromOid}..${toOid}`]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git diff ${fromOid}..${toOid} failed in ${repoDir}: ${result.stderr.trim()}`, {
      repoDir,
      fromOid,
      toOid,
      exitCode: result.exitCode,
      stderr: result.stderr,
    });
  }
  return result.stdout;
}

/**
 * Builds the pathspec list every working-tree primitive below passes after `--`: one positive
 * `:(top)` (the whole repository, resolved from its root rather than from the process cwd) followed
 * by one `:(exclude,top)` entry per caller-supplied path.
 *
 * `:(top)` is mandatory as the positive element. An `:(exclude)` pathspec only ever *subtracts*
 * from the set some positive pathspec already selected, so an exclude-only list matches nothing at
 * all. [Verified empirically on git 2.x/Windows: with `:/` used as the positive element and
 * `:(exclude):/.osa` as the exclusion, `git ls-files --others` still listed
 * `.osa/runs/x/rec.json` -- `:/` is only valid as *shorthand* magic for a whole pathspec,
 * not as a prefix inside another pathspec's `:(...)` magic, so that form silently excludes nothing.
 * `:(top)` on both sides excludes correctly.]
 */
function treePathspecs(excludeDirs: readonly string[]): readonly string[] {
  return [":(top)", ...excludeDirs.map((d) => `:(exclude,top)${d}`)];
}

/**
 * `git diff --quiet [--cached] -- <pathspecs>`. Exit `0` -> `false` (no difference); exit `1` ->
 * `true` (a difference exists); anything else -> {@link InternalError}. `--quiet` is a *plumbing-safe*
 * predicate: it produces no output to parse at all and communicates purely through its exit code,
 * which is exactly why this module uses it rather than `git status --porcelain` (see the file
 * header -- porcelain output is documented by git as subject to change; a `--quiet` exit code is not).
 */
async function diffHasChanges(repoDir: string, cached: boolean, excludeDirs: readonly string[]): Promise<boolean> {
  const args = cached
    ? ["diff", "--cached", "--quiet", "--", ...treePathspecs(excludeDirs)]
    : ["diff", "--quiet", "--", ...treePathspecs(excludeDirs)];
  const result = await git(repoDir, args);
  if (result.exitCode === 0) {
    return false;
  }
  if (result.exitCode === 1) {
    return true;
  }
  throw new InternalError(`git ${args.join(" ")} returned exit ${String(result.exitCode)} in ${repoDir}: ${result.stderr.trim()}`, {
    repoDir,
    args,
    exitCode: result.exitCode,
    stderr: result.stderr,
  });
}

/** What {@link workingTreeChanges} found, broken out by the three independent kinds of change. */
export interface WorkingTreeChanges {
  /** A tracked file differs between the working tree and the index (`git diff --quiet`). */
  readonly trackedModified: boolean;
  /** The index differs from `HEAD` -- work the agent staged but never committed (`git diff --cached --quiet`). */
  readonly staged: boolean;
  /** Repo-relative POSIX paths of new, non-ignored files git does not track yet. */
  readonly untracked: readonly string[];
  /** `true` iff any of the three above is non-empty -- the single predicate callers act on. */
  readonly hasAny: boolean;
}

/**
 * [DET] Whether `repoDir`'s working tree carries anything not yet in `HEAD`, checked across all
 * three independent kinds of change -- unstaged edits to tracked files, a staged-but-uncommitted
 * index, and brand-new untracked files. All three are required: an agent's newly created file is
 * untracked until something runs `git add`, so a tracked-only check would report a genuinely
 * productive turn as having changed nothing.
 *
 * Every probe is plumbing or an exit-code-only predicate, never `git status --porcelain`:
 * `git diff --quiet` and `git diff --cached --quiet` communicate solely through exit status (`0` =
 * no difference, `1` = difference), and `git ls-files --others --exclude-standard -z` is plumbing
 * whose `-z` NUL-separated output is an explicitly stable format. `--exclude-standard` is what makes
 * the untracked probe honour `.gitignore`/`.git/info/exclude`, so a repo's own ignored build output
 * never counts as "the agent left work behind".
 *
 * `excludeDirs` holds repo-root-relative directories to leave out of all three probes.
 */
export async function workingTreeChanges(
  repoDir: string,
  excludeDirs: readonly string[] = [],
): Promise<WorkingTreeChanges> {
  const [trackedModified, staged] = await Promise.all([
    diffHasChanges(repoDir, false, excludeDirs),
    diffHasChanges(repoDir, true, excludeDirs),
  ]);

  const listed = await git(repoDir, ["ls-files", "--others", "--exclude-standard", "-z", "--", ...treePathspecs(excludeDirs)]);
  if (listed.exitCode !== 0) {
    throw new InternalError(`git ls-files --others --exclude-standard -z failed in ${repoDir}: ${listed.stderr.trim()}`, {
      repoDir,
      exitCode: listed.exitCode,
      stderr: listed.stderr,
    });
  }
  const parts = listed.stdout.split("\0");
  if (parts.length > 0 && parts[parts.length - 1] === "") {
    parts.pop();
  }

  return {
    trackedModified,
    staged,
    untracked: parts,
    hasAny: trackedModified || staged || parts.length > 0,
  };
}

/**
 * [DET] `git add -A` (undoing `excludeDirs` and always `.osa/` again with `git reset`) followed by
 * `git commit -m <message>`, returning the new commit's full object id. `-A` is what makes this
 * total over all three change kinds {@link workingTreeChanges} detects -- modifications, additions
 * *and* deletions -- so the resulting commit is exactly "the working tree as the turn left it".
 *
 * The exclusion is applied as a second `git reset -- <dir>` pass rather than as an `:(exclude)`
 * pathspec on the `git add` itself, and that is a bug fix, not a stylistic choice.
 * `git add -A -- ':(top)' ':(exclude,top).osa'` **exits 1** whenever the excluded directory
 * also happens to be listed in the repo's own `.gitignore`: naming a path in *any* pathspec, even a
 * negative one, trips `git add`'s "the following paths are ignored by one of your .gitignore files"
 * check. [Observed directly against a real repo: staging was still entirely correct in every case
 * -- the excluded directory was never added -- but the non-zero exit made this wrapper throw, which
 * killed a real end-to-end run whose target repo sensibly gitignored `.osa/`. Neither
 * `-c advice.addIgnoredFile=false` nor `--ignore-errors` changes the exit code; both only suppress
 * the text.]
 *
 * `git reset -q -- <dir>` has exactly the right semantics for undoing the over-broad `add` in both
 * possible states, and was verified against both: when the directory is absent from `HEAD` its
 * entries are dropped from the index entirely (back to untracked), and when it *is* tracked in
 * `HEAD` its entries are restored to their `HEAD` state (so no spurious deletion is staged). It is
 * always runs with `.osa/` among its pathspecs, so it can never degenerate into a bare `git reset --`
 * that would reset the whole index.
 *
 * `message` is passed as a single `-m` argv element, never through a shell and never through a
 * file: `runProcess` spawns with `shell: false`, so no character in the message is interpretable.
 * Callers are responsible for the message's *content* being neutral (PRD §7 I4); this wrapper
 * neither composes nor inspects it.
 *
 * Throws {@link InternalError} if any step fails -- including the "nothing to commit" case, which
 * `git commit` reports as exit `1`. Callers must therefore establish that there is something to
 * commit (via {@link workingTreeChanges}) before calling this.
 */
export async function stageAllAndCommit(
  repoDir: string,
  message: string,
  excludeDirs: readonly string[] = [],
): Promise<string> {
  const added = await git(repoDir, ["add", "-A", "--", ":(top)"]);
  if (added.exitCode !== 0) {
    throw new InternalError(`git add -A failed in ${repoDir}: ${added.stderr.trim()}`, {
      repoDir,
      exitCode: added.exitCode,
      stderr: added.stderr,
    });
  }

  const excluded = [...new Set([OSA_DIR_NAME, ...excludeDirs])];
  const reset = await git(repoDir, ["reset", "--quiet", "--", ...excluded.map((d) => `:(top)${d}`)]);
  if (reset.exitCode !== 0) {
    throw new InternalError(`git reset of excluded paths failed in ${repoDir}: ${reset.stderr.trim()}`, {
      repoDir,
      excludeDirs: excluded,
      exitCode: reset.exitCode,
      stderr: reset.stderr,
    });
  }

  const committed = await git(repoDir, ["commit", "--quiet", "-m", message]);
  if (committed.exitCode !== 0) {
    throw new InternalError(`git commit failed in ${repoDir}: ${committed.stderr.trim() || committed.stdout.trim()}`, {
      repoDir,
      exitCode: committed.exitCode,
      stderr: committed.stderr,
      stdout: committed.stdout,
    });
  }

  return revParse(repoDir, "HEAD");
}

/**
 * [DET] Records an EMPTY commit (`git commit --allow-empty`) and returns the new HEAD. Used only as an explicit "audit pass" marker for a turn that
 * found nothing left to change (see `runTurn`); it never stages or alters any file. Throws {@link InternalError} if git refuses.
 */
export async function commitEmpty(repoDir: string, message: string): Promise<string> {
  const committed = await git(repoDir, ["commit", "--quiet", "--allow-empty", "-m", message]);
  if (committed.exitCode !== 0) {
    throw new InternalError(`git commit --allow-empty failed in ${repoDir}: ${committed.stderr.trim() || committed.stdout.trim()}`, {
      repoDir,
      exitCode: committed.exitCode,
      stderr: committed.stderr,
      stdout: committed.stdout,
    });
  }
  return revParse(repoDir, "HEAD");
}

/**
 * [DET] `git reset --hard <rev>` -- moves the current branch ref to `rev` and forces **both** the
 * index and the working tree to match it, the standard destructive form. Any commit on this branch
 * beyond `rev`, and any uncommitted edit to a tracked file, is discarded outright.
 *
 * The single caller is `runTurnLoop`'s continuity-retry path (`src/dispatch/run-loop.ts`), which
 * rewinds the repository to the last known-good turn's `head_after` before dispatching a retry --
 * see that call site for the full rationale. Destroying work is the *point* there, not a tolerated
 * side effect: a non-`CONTINUED` verdict is a deterministic judgement that the attempt's work is
 * invalid.
 *
 * Untracked files are deliberately left alone (`--hard` resets tracked content only; it is not
 * `git clean`). That is the behaviour this module wants: OSA's own `.osa/` run
 * bookkeeping -- including the failed attempt's draft `HandoffRecord`, which
 * `captureTurnLeftovers()` deliberately never commits -- must survive the rewind so the run's audit
 * trail stays complete.
 *
 * A non-zero exit throws {@link InternalError}, exactly as {@link revParse} does. Every realistic
 * cause (a bad object, an unwritable index, a locked file) is a genuinely unexpected operator- or
 * environment-level condition, not a modelled outcome this wrapper should report by returning.
 */
export async function resetHard(repoDir: string, rev: string): Promise<void> {
  const result = await git(repoDir, ["reset", "--hard", "--quiet", rev]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git reset --hard ${rev} failed in ${repoDir}: ${result.stderr.trim()}`, {
      repoDir,
      rev,
      exitCode: result.exitCode,
      stderr: result.stderr,
    });
  }
}

/**
 * `git reset --soft <rev>`: move `HEAD` back to `rev` but keep every change from the commits it
 * steps over staged in the index and the working tree. Used when a turn ended without its
 * hand-over record: the work is not judged invalid (unlike {@link resetHard}'s caller), so it is
 * kept, while the retry is made to start from the commit the slot began at -- its own commit then
 * covers all of that work, and its `head_before` is the baseline the continuity checks expect.
 *
 * A non-zero exit throws {@link InternalError}, as {@link resetHard} does.
 */
export async function resetSoft(repoDir: string, rev: string): Promise<void> {
  const result = await git(repoDir, ["reset", "--soft", "--quiet", rev]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git reset --soft ${rev} failed in ${repoDir}: ${result.stderr.trim()}`, {
      repoDir,
      rev,
      exitCode: result.exitCode,
      stderr: result.stderr,
    });
  }
}

/** One path that differs between HEAD and the working tree, as {@link uncommittedPaths} reports it. */
export interface UncommittedPath {
  /** Repo-root-relative POSIX path. */
  readonly path: string;
  /** True when the path is in HEAD but no longer in the working tree. */
  readonly deleted: boolean;
  /**
   * True for a nested git repository or a submodule (mode 160000), before or after the change: a directory with its own history, not a file.
   * `git reset --hard` (no `--recurse-submodules`) never rewrites or removes the files inside one; a deleted submodule comes back empty.
   */
  readonly gitlink: boolean;
}

const GITLINK_MODE = "160000";

function inheritedEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) env[key] = value;
  }
  return env;
}

/**
 * [DET] Every path outside `excludeDirs` whose working-tree state differs from HEAD -- edited or staged tracked files, deleted tracked
 * files, new non-ignored files -- without moving HEAD, touching the real index or changing any file. Empty when nothing is uncommitted.
 *
 * Computed in a temporary copy of the index (`GIT_INDEX_FILE`), with the same `git add -A` then `git reset -- <dir>` sequence as
 * {@link stageAllAndCommit} (so ignored files and `excludeDirs` are never listed), then `git diff-index --cached --name-status -z HEAD`.
 */
export async function uncommittedPaths(repoDir: string, excludeDirs: readonly string[] = []): Promise<readonly UncommittedPath[]> {
  if (!(await workingTreeChanges(repoDir, excludeDirs)).hasAny) {
    return [];
  }
  const base = await revParse(repoDir, "HEAD");
  const scratch = await mkdtemp(join(tmpdir(), "osa-snapshot-"));
  const indexFile = join(scratch, "index");
  const env = { ...inheritedEnv(), GIT_INDEX_FILE: indexFile };
  try {
    const step = async (args: readonly string[]) => {
      const result = await git(repoDir, args, { env });
      if (result.exitCode !== 0) {
        throw new InternalError(`git ${args.join(" ")} (working-tree snapshot) failed in ${repoDir}: ${result.stderr.trim()}`, {
          repoDir,
          args,
          exitCode: result.exitCode,
          stderr: result.stderr,
        });
      }
      return result.stdout;
    };
    // A copy of the real index keeps git's stat cache, so unchanged files are not re-hashed; without one, start from HEAD.
    try {
      await copyFile(await gitPathOf(repoDir, "index"), indexFile);
    } catch {
      await step(["read-tree", base]);
    }
    await step(["add", "-A", "--", ":(top)"]);
    if (excludeDirs.length > 0) {
      await step(["reset", "--quiet", "--", ...excludeDirs.map((d) => `:(top)${d}`)]);
    }
    // `--raw -z`: ":<old mode> <new mode> <old oid> <new oid> <status>\0<path>\0" per path.
    const fields = (await step(["diff-index", "--cached", "--raw", "--no-renames", "-z", base])).split("\0");
    const out: UncommittedPath[] = [];
    for (let i = 0; i + 1 < fields.length; i += 2) {
      const [oldMode = "", newMode = "", , , status = ""] = (fields[i] as string).replace(/^:/, "").split(" ");
      const path = fields[i + 1] as string;
      if (status === "" || path === "") continue;
      out.push({ path, deleted: status === "D", gitlink: oldMode === GITLINK_MODE || newMode === GITLINK_MODE });
    }
    return out;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/**
 * `git show -s --format=%B <oid>`, called once per OID (never batched with a separator, which
 * could appear inside a message body), a few at a time. Returns each commit's full raw message body,
 * in the same order as `oids`.
 */
export async function commitMessages(repoDir: string, oids: readonly string[]): Promise<readonly string[]> {
  return mapOrdered(oids, READS_IN_PARALLEL, async (oid) => {
    const result = await git(repoDir, ["show", "-s", "--format=%B", oid]);
    if (result.exitCode !== 0) {
      throw new InternalError(`git show -s --format=%B ${oid} failed in ${repoDir}: ${result.stderr.trim()}`, {
        repoDir,
        oid,
        exitCode: result.exitCode,
        stderr: result.stderr,
      });
    }
    return result.stdout;
  });
}

/** One commit as a person reads it: the abbreviated id and the first line of the message. */
export interface CommitSummary {
  readonly id: string;
  readonly subject: string;
}

/**
 * The abbreviated id (`%h`) and subject (`%s`) of each of `oids`, in the same order, one `git show` per commit. Read-only. A failure throws
 * {@link InternalError}.
 */
export async function commitSummaries(repoDir: string, oids: readonly string[]): Promise<readonly CommitSummary[]> {
  return mapOrdered(oids, READS_IN_PARALLEL, async (oid): Promise<CommitSummary> => {
    const result = await git(repoDir, ["show", "-s", "--format=%h%x00%s", oid]);
    if (result.exitCode !== 0) {
      throw new InternalError(`git show -s ${oid} failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, oid, exitCode: result.exitCode, stderr: result.stderr });
    }
    const [id = oid.slice(0, 7), subject = ""] = result.stdout.replace(/\r?\n$/, "").split("\0");
    return { id, subject };
  });
}

/** True for `.osa` and anything under it: OSA's own local files, which no OSA commit step may ever stage. */
export function isOsaPath(path: string): boolean {
  const p = path.replace(/\\/g, "/").replace(/^\.\//, "");
  return p === OSA_DIR_NAME || p.startsWith(`${OSA_DIR_NAME}/`);
}

/**
 * Stages exactly `paths` (new or modified) and commits exactly them, leaving every other staged or
 * unstaged change alone -- unlike {@link stageAllAndCommit}, which sweeps the whole tree. Returns the
 * resulting HEAD; when `paths` introduce no change relative to HEAD, nothing is committed and the
 * current HEAD is returned. Used by OSA to commit its own artifacts (locked PRD, research, spec) so the
 * dispatch layer can attest them as read at `head_before`. A commit it makes is also recorded in `.osa/own-commits.jsonl` (`./own-commits.ts`), which is how
 * a later resume tells OSA's own bookkeeping commits from anyone else's.
 */
export async function commitPaths(repoDir: string, message: string, paths: readonly string[]): Promise<string> {
  const osaPath = paths.find(isOsaPath);
  if (osaPath !== undefined) {
    throw new InternalError(`refusing to commit "${osaPath}": files under ${OSA_DIR_NAME}/ are OSA's own and are never committed`, { repoDir, path: osaPath });
  }
  const added = await git(repoDir, ["add", "--", ...paths]);
  if (added.exitCode !== 0) {
    throw new InternalError(`git add failed in ${repoDir}: ${added.stderr.trim()}`, { repoDir, paths, stderr: added.stderr });
  }
  const unchanged = await git(repoDir, ["diff", "--cached", "--quiet", "--", ...paths]);
  if (unchanged.exitCode === 0) {
    return revParse(repoDir, "HEAD");
  }
  const committed = await git(repoDir, ["commit", "--quiet", "-m", message, "--", ...paths]);
  if (committed.exitCode !== 0) {
    throw new InternalError(`git commit failed in ${repoDir}: ${committed.stderr.trim() || committed.stdout.trim()}`, {
      repoDir,
      paths,
      stderr: committed.stderr,
      stdout: committed.stdout,
    });
  }
  const head = await revParse(repoDir, "HEAD");
  await recordOwnCommit(repoDir, head);
  return head;
}

/** A read-only git call: `--no-optional-locks` keeps even `git status`-style index refreshes from writing to the repository. */
async function gitReadOnly(repoDir: string, args: readonly string[]) {
  return git(repoDir, ["--no-optional-locks", ...args]);
}

/** Absolute paths of git's in-progress sentinels, resolved with `git rev-parse --git-path <name>` (works in linked worktrees). */
export async function gitPathOf(repoDir: string, name: string): Promise<string> {
  const result = await gitReadOnly(repoDir, ["rev-parse", "--git-path", name]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git rev-parse --git-path ${name} failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, name, exitCode: result.exitCode, stderr: result.stderr });
  }
  // The path is printed relative to the working directory git ran in (repoDir) unless it is already absolute.
  return resolve(repoDir, result.stdout.trim());
}

/** {@link gitPathOf} for several names in ONE git call (`rev-parse` accepts repeated `--git-path`), in the order of `names`. */
export async function gitPathsOf(repoDir: string, names: readonly string[]): Promise<readonly string[]> {
  const result = await gitReadOnly(repoDir, ["rev-parse", ...names.flatMap((name) => ["--git-path", name])]);
  const lines = result.stdout.split(/\r?\n/).filter((line) => line !== "");
  if (result.exitCode !== 0 || lines.length !== names.length) {
    throw new InternalError(`git rev-parse --git-path ${names.join(" --git-path ")} failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, names, exitCode: result.exitCode, stderr: result.stderr });
  }
  return lines.map((line) => resolve(repoDir, line.trim()));
}

/** True when `git ls-files -u -z` lists any unmerged index entry. */
export async function hasUnmergedEntries(repoDir: string): Promise<boolean> {
  const result = await gitReadOnly(repoDir, ["ls-files", "-u", "-z"]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git ls-files -u failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, exitCode: result.exitCode, stderr: result.stderr });
  }
  return result.stdout.length > 0;
}

/** True when `git rev-parse --is-inside-work-tree` prints "true" (false for a bare repo, a missing directory, or no repository). Never throws. */
export async function isInsideWorkTree(repoDir: string): Promise<boolean> {
  try {
    if (!(await stat(repoDir)).isDirectory()) return false;
    const result = await gitReadOnly(repoDir, ["rev-parse", "--is-inside-work-tree"]);
    return result.exitCode === 0 && result.stdout.trim() === "true";
  } catch {
    return false;
  }
}

/** Where HEAD points: a branch with at least one commit, a branch with none yet (unborn), or a commit directly (detached). */
export async function headState(repoDir: string): Promise<"branch" | "unborn" | "detached"> {
  const symbolic = await gitReadOnly(repoDir, ["symbolic-ref", "-q", "HEAD"]);
  if (symbolic.exitCode !== 0) return "detached";
  const verified = await gitReadOnly(repoDir, ["rev-parse", "-q", "--verify", "HEAD^{commit}"]);
  return verified.exitCode === 0 ? "branch" : "unborn";
}

/**
 * A sha256 over the uncommitted state outside `excludeDirs`: `git diff --no-ext-diff --binary HEAD -- :(top) :(exclude,top)<dir>...`
 * stdout, then each untracked non-ignored path (sorted) with its size and mtimeMs. Equal fingerprints = nothing changed in between.
 */
export async function workingTreeFingerprint(repoDir: string, excludeDirs: readonly string[] = []): Promise<string> {
  const diff = await gitReadOnly(repoDir, ["diff", "--no-ext-diff", "--binary", "HEAD", "--", ...treePathspecs(excludeDirs)]);
  if (diff.exitCode !== 0) {
    throw new InternalError(`git diff HEAD failed in ${repoDir}: ${diff.stderr.trim()}`, { repoDir, exitCode: diff.exitCode, stderr: diff.stderr });
  }
  const listed = await gitReadOnly(repoDir, ["ls-files", "--others", "--exclude-standard", "-z", "--", ...treePathspecs(excludeDirs)]);
  if (listed.exitCode !== 0) {
    throw new InternalError(`git ls-files --others failed in ${repoDir}: ${listed.stderr.trim()}`, { repoDir, exitCode: listed.exitCode, stderr: listed.stderr });
  }
  const hash = createHash("sha256");
  hash.update(diff.stdout);
  hash.update("\0untracked\0");
  const paths = listed.stdout.split("\0").filter((p) => p !== "").sort();
  for (const p of paths) {
    let size = -1;
    let mtimeMs = -1;
    try {
      const s = await stat(resolve(repoDir, p));
      size = s.size;
      mtimeMs = s.mtimeMs;
    } catch {
      // Removed between the listing and the stat: recorded as such.
    }
    hash.update(`${p}\0${String(size)}\0${String(mtimeMs)}\0`);
  }
  return hash.digest("hex");
}

// ---- history rewrite plumbing (OSA backlog item 7: `tidy`) --------------------------------------------------------------------------
//
// Four helpers that let a run's local commits be replayed without `runs/<id>/`, keeping every other byte of every commit. `runProcess` decodes
// child output as UTF-8, so a raw commit object or a tree listing is only handled here when it is valid UTF-8: anything else is refused (never
// silently changed) and the caller leaves history alone.

interface TreeEntry {
  readonly mode: string;
  readonly type: string;
  readonly oid: string;
  readonly name: string;
}

/** The entries of one tree object, in the order git lists them (`git ls-tree -z`, names never quoted). Throws when a name is not valid UTF-8. */
async function listTreeEntries(repoDir: string, treeish: string): Promise<readonly TreeEntry[]> {
  const result = await git(repoDir, ["ls-tree", "-z", treeish]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git ls-tree -z ${treeish} failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, treeish, exitCode: result.exitCode, stderr: result.stderr });
  }
  if (result.stdout.includes("�")) {
    throw new InternalError(`tree ${treeish} in ${repoDir} has an entry name that is not valid UTF-8; it cannot be copied safely`, { repoDir, treeish });
  }
  const entries: TreeEntry[] = [];
  for (const record of result.stdout.split("\0")) {
    if (record === "") continue;
    const m = /^(\d{6}) (\w+) ([0-9a-f]{40,64})\t([\s\S]+)$/.exec(record);
    if (m === null) throw new InternalError(`unreadable entry in git ls-tree -z ${treeish} (${repoDir})`, { repoDir, treeish });
    entries.push({ mode: m[1] as string, type: m[2] as string, oid: m[3] as string, name: m[4] as string });
  }
  return entries;
}

/** `git mktree -z` over `entries`, in any order (git sorts). An empty list gives the empty tree. */
async function makeTree(repoDir: string, entries: readonly TreeEntry[]): Promise<string> {
  const stdin = entries.map((e) => `${e.mode} ${e.type} ${e.oid}\t${e.name}\0`).join("");
  const result = await git(repoDir, ["mktree", "-z"], { stdin });
  if (result.exitCode !== 0) {
    throw new InternalError(`git mktree -z failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, exitCode: result.exitCode, stderr: result.stderr });
  }
  return result.stdout.trim();
}

/** The tree with `parts` removed: the same oid when the path is not there, `null` when nothing is left in it. */
async function dropFromTree(repoDir: string, treeOid: string, parts: readonly string[]): Promise<string | null> {
  const entries = await listTreeEntries(repoDir, treeOid);
  const [head, ...rest] = parts as [string, ...string[]];
  const at = entries.findIndex((e) => e.name === head);
  if (at < 0) return treeOid;
  const entry = entries[at] as TreeEntry;
  let replacement: TreeEntry | null = null;
  if (rest.length > 0) {
    if (entry.type !== "tree") return treeOid;
    const sub = await dropFromTree(repoDir, entry.oid, rest);
    if (sub === entry.oid) return treeOid;
    replacement = sub === null ? null : { ...entry, oid: sub };
  }
  const next = entries.flatMap((e, i) => (i !== at ? [e] : replacement === null ? [] : [replacement]));
  return next.length === 0 ? null : makeTree(repoDir, next);
}

/**
 * The id of a tree equal to `treeish`'s tree without the path `pathToDrop` (a file or a directory, repo-relative POSIX). Every other entry is
 * copied exactly (mode, type, object id, name); a directory that ends up empty is dropped too, so the result never holds an empty `runs/`.
 * A path that is not there gives the original tree's id. Writes new tree objects only.
 */
export async function treeWithout(repoDir: string, treeish: string, pathToDrop: string): Promise<string> {
  const parts = pathToDrop.split("/").filter((p) => p !== "");
  if (parts.length === 0 || parts.some((p) => p === "." || p === "..")) {
    throw new InternalError(`treeWithout: "${pathToDrop}" is not a repo-relative path`, { repoDir, pathToDrop });
  }
  const root = await revParse(repoDir, `${treeish}^{tree}`);
  const dropped = await dropFromTree(repoDir, root, parts);
  return dropped ?? makeTree(repoDir, []);
}

/** The raw bytes of a commit object as text (`git cat-file commit`). */
export async function readCommitRaw(repoDir: string, oid: string): Promise<string> {
  const result = await git(repoDir, ["cat-file", "commit", oid]);
  if (result.exitCode !== 0) {
    throw new InternalError(`git cat-file commit ${oid} failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, oid, exitCode: result.exitCode, stderr: result.stderr });
  }
  return result.stdout;
}

/** Why a commit's raw text cannot be replayed byte for byte, or `null` when it can. Pure. */
export function replayProblemOfRaw(raw: string): string | null {
  if (raw.includes("�")) return "its text is not valid UTF-8";
  const cut = raw.indexOf("\n\n");
  const header = cut < 0 ? raw : raw.slice(0, cut);
  for (const line of header.split("\n")) {
    if (/^gpgsig(-sha256)? /.test(line)) return "it carries a signature (rewriting would drop it)";
    if (/^encoding /.test(line)) return "it declares a message encoding other than UTF-8";
  }
  return null;
}

/** {@link replayProblemOfRaw} for the commit `oid`. */
export async function commitReplayProblem(repoDir: string, oid: string): Promise<string | null> {
  return replayProblemOfRaw(await readCommitRaw(repoDir, oid));
}

/**
 * Writes a copy of commit `oldCommit` with ONLY its `tree` line and `parent` lines replaced: author, committer, both dates, every other header and
 * the message stay byte for byte. Given its own tree and parents it produces the same object, so the same id comes back. Refuses (throws
 * {@link InternalError}) a commit {@link replayProblemOfRaw} names. The object is written with `git hash-object -t commit -w` from a temporary file
 * (no filters), because `runProcess` stdin cannot be trusted with arbitrary bytes.
 */
export async function replayCommit(repoDir: string, oldCommit: string, change: { readonly tree: string; readonly parents: readonly string[] }): Promise<string> {
  const raw = await readCommitRaw(repoDir, oldCommit);
  const problem = replayProblemOfRaw(raw);
  if (problem !== null) throw new InternalError(`commit ${oldCommit} cannot be replayed: ${problem}`, { repoDir, oldCommit });
  const cut = raw.indexOf("\n\n");
  const header = cut < 0 ? raw : raw.slice(0, cut);
  const rest = cut < 0 ? "" : raw.slice(cut);
  const lines: string[] = [];
  let sawTree = false;
  for (const line of header.split("\n")) {
    if (!sawTree && line.startsWith("tree ")) {
      sawTree = true;
      lines.push(`tree ${change.tree}`, ...change.parents.map((p) => `parent ${p}`));
    } else if (line.startsWith("parent ")) {
      continue;
    } else {
      lines.push(line);
    }
  }
  if (!sawTree) throw new InternalError(`commit ${oldCommit} has no tree line`, { repoDir, oldCommit });
  const scratch = await mkdtemp(join(tmpdir(), "osa-replay-"));
  try {
    const file = join(scratch, "commit");
    await writeFile(file, Buffer.from(lines.join("\n") + rest, "utf8"));
    const written = await git(repoDir, ["hash-object", "-t", "commit", "-w", "--no-filters", file]);
    if (written.exitCode !== 0) {
      throw new InternalError(`git hash-object -t commit failed in ${repoDir}: ${written.stderr.trim()}`, { repoDir, oldCommit, exitCode: written.exitCode, stderr: written.stderr });
    }
    return written.stdout.trim();
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/** A ref name that can be written on one `git update-ref --stdin` line. */
function plainRefName(ref: string): boolean {
  return /^refs\/[^\s\0~^:?*[\\]+$/.test(ref) && !ref.includes("..") && !ref.endsWith("/") && !ref.endsWith(".lock");
}

/**
 * ONE `git update-ref --stdin` transaction: `create <hiddenRef> <oldTip>` (fails when the hidden ref already exists) and
 * `update <branchRef> <newTip> <oldTip>` (fails when the branch is no longer at `oldTip`). Either both happen or neither does; a failure throws
 * {@link InternalError}.
 */
export async function atomicRefUpdate(
  repoDir: string,
  update: { readonly hiddenRef: string; readonly branchRef: string; readonly oldTip: string; readonly newTip: string },
): Promise<void> {
  const { hiddenRef, branchRef, oldTip, newTip } = update;
  if (!plainRefName(hiddenRef) || !plainRefName(branchRef) || ![oldTip, newTip].every((o) => /^[0-9a-f]{40,64}$/.test(o))) {
    throw new InternalError("atomicRefUpdate: a ref name or object id is not in a plain form", { repoDir, hiddenRef, branchRef, oldTip, newTip });
  }
  const stdin = `start\ncreate ${hiddenRef} ${oldTip}\nupdate ${branchRef} ${newTip} ${oldTip}\nprepare\ncommit\n`;
  const result = await git(repoDir, ["update-ref", "-m", "osa tidy: run files out of local history", "--stdin"], { stdin });
  if (result.exitCode !== 0) {
    throw new InternalError(`git update-ref --stdin failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, hiddenRef, branchRef, exitCode: result.exitCode, stderr: result.stderr });
  }
}

/**
 * Appends `pattern` (one line, for example `/runs/<id>/`) to the repository's `info/exclude`, in the git COMMON directory so every linked worktree
 * shares it. Returns `true` when the line was added and `false` when it was already there. A pattern that is empty or has a line break throws.
 */
export async function excludeLocally(repoDir: string, pattern: string): Promise<boolean> {
  if (pattern === "" || /[\r\n\0]/.test(pattern)) throw new InternalError("excludeLocally: the pattern must be one non-empty line", { repoDir, pattern });
  const common = await git(repoDir, ["rev-parse", "--git-common-dir"]);
  if (common.exitCode !== 0) {
    throw new InternalError(`git rev-parse --git-common-dir failed in ${repoDir}: ${common.stderr.trim()}`, { repoDir, exitCode: common.exitCode, stderr: common.stderr });
  }
  const file = join(resolve(repoDir, common.stdout.trim()), "info", "exclude");
  let current = "";
  try {
    current = await readFile(file, "utf8");
  } catch {
    current = "";
  }
  if (current.split(/\r?\n/).includes(pattern)) return false;
  await mkdir(dirname(file), { recursive: true });
  await appendFile(file, `${current === "" || current.endsWith("\n") ? "" : "\n"}${pattern}\n`, "utf8");
  return true;
}
