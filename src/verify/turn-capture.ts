// What OSA's capture commit may stage after a turn: only what the turn itself changed.
//
// OSA used to run `git add -A` after a turn, which commits every other untracked or dirty file in the project too -- OSA's own `osa.config.json`, the
// editor folders `.vscode/` and `.idea/`, a stray file the builder never made. Instead, a snapshot of the working tree is taken before the turn
// (`snapshotWorkingTree`) and again after it, and only the paths whose state differs are staged and committed (`captureTurnChanges`).
//
// A snapshot is `git status --porcelain=v1 -z --untracked-files=all --no-renames` (every path that differs from HEAD, a deletion and a new file
// alike, with nothing quoted) plus a sha256 of each such path's bytes, streamed. Hashing the bytes rather than asking git means a core.autocrlf
// setting or a Windows CRLF warning cannot change what counts as "changed". A path counts as changed by the turn when it was not dirty before, or
// its bytes (or presence) differ from before, or either read of it failed. A path that was already dirty and is byte-identical after is not the
// turn's and stays exactly as it was: not staged, not committed, not deleted.
//
// A git listing that failed or was cut at the output cap is never used: it throws `StatusUnreadableError`, and the turn then falls back to taking
// everything it left, with a warning.
//
// Everything here only reads, except `commitExactPaths`, which stages and commits exactly the turn's paths (`git commit --only`), so anything
// else already staged in the index stays staged and out of the commit.

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readlink } from "node:fs/promises";
import { resolve } from "node:path";
import { InternalError } from "../domain/errors.ts";
import { runProcess } from "../util/exec.ts";
import { OSA_DIR_NAME } from "../util/paths.ts";
import { isOsaPath, revParse } from "./git.ts";

const GIT_TIMEOUT_MS = 120_000;
/** The most output read from `git status` or `git diff --cached --name-only`: far above the 10 MB default of `runProcess`, which cuts silently. */
const GIT_LIST_MAX_BYTES = 512_000_000;
/** How many files are hashed at once. */
const HASHES_IN_PARALLEL = 16;

/** OSA's own config file, at the project root. Kept out of a capture unless the turn changed it. */
export const OSA_CONFIG_FILE = "osa.config.json";
/** Editor folders. Never captured when they were untracked before the turn. */
export const EDITOR_DIRS: readonly string[] = [".vscode", ".idea"];

/** The digest of a path that could not be read (busy, denied, or its nested repository could not be asked). It never counts as unchanged. */
export const UNREADABLE = "unreadable";

/** Git could not list the working tree completely (it failed, or its output was cut at the cap), so the paths a turn changed cannot be told. */
export class StatusUnreadableError extends InternalError {}

/** Test hooks of {@link snapshotWorkingTree} and {@link commitExactPaths}; production callers pass none. */
export interface CaptureOptions {
  /** Cap of the `git status` and `git diff --cached` output, in bytes. Default {@link GIT_LIST_MAX_BYTES}. */
  readonly maxOutputBytes?: number;
  /** Reads one path into a digest. Default {@link digestOf}. A throw counts as {@link UNREADABLE}. */
  readonly digestFn?: (absPath: string) => Promise<string>;
}

/** One path that differs from HEAD at the moment of a snapshot. */
export interface SnapshotEntry {
  /** Git's two-letter porcelain status, e.g. "??", " M", " D", "A ". */
  readonly status: string;
  /** "gone" (not on disk), "repo:<HEAD>:<clean|state hash>" (a nested repository), "link:<target>", "new" (not hashed: it was not dirty before), {@link UNREADABLE}, or the sha256 of the file's bytes. */
  readonly digest: string;
}

/** The dirty paths of a working tree at one moment. */
export interface WorkingTreeSnapshot {
  readonly entries: ReadonlyMap<string, SnapshotEntry>;
}

async function run(repoDir: string, args: readonly string[], stdin?: string, maxOutputBytes?: number) {
  return runProcess({
    command: "git",
    args: ["--no-optional-locks", ...args],
    cwd: repoDir,
    timeoutMs: GIT_TIMEOUT_MS,
    ...(stdin !== undefined ? { stdin } : {}),
    ...(maxOutputBytes !== undefined ? { maxOutputBytes } : {}),
  });
}

/** `runProcess` ends a stream it cut with this marker. A listing that carries it is incomplete and must never be used. */
function cutShort(stdout: string, maxOutputBytes: number): boolean {
  return stdout.endsWith(`...[stdout truncated at ${String(maxOutputBytes)} bytes]...\n`);
}

/** Runs a git command whose whole output is a list, and throws {@link StatusUnreadableError} when git failed or the list was cut at the cap. */
async function runList(repoDir: string, args: readonly string[], options: CaptureOptions): Promise<string> {
  const cap = options.maxOutputBytes ?? GIT_LIST_MAX_BYTES;
  const result = await run(repoDir, args, undefined, cap);
  if (result.exitCode !== 0) {
    throw new StatusUnreadableError(`git ${args[0] ?? ""} failed in ${repoDir}: ${result.stderr.trim()}`, { repoDir, exitCode: result.exitCode, stderr: result.stderr });
  }
  if (cutShort(result.stdout, cap)) {
    throw new StatusUnreadableError(`git ${args[0] ?? ""} listed more than ${String(cap)} bytes in ${repoDir}, so the list is incomplete`, { repoDir, maxOutputBytes: cap });
  }
  return result.stdout;
}

function hashFile(absPath: string): Promise<string> {
  return new Promise((done, fail) => {
    const hash = createHash("sha256");
    const stream = createReadStream(absPath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", fail);
    stream.on("end", () => done(hash.digest("hex")));
  });
}

/** A nested repository (a submodule or an embedded repo): its HEAD, and a hash of its own status and diff when it is dirty. {@link UNREADABLE} when it cannot be asked. */
async function nestedRepoDigest(absDir: string): Promise<string> {
  try {
    const head = await run(absDir, ["rev-parse", "HEAD"]);
    if (head.exitCode !== 0) return UNREADABLE;
    const status = await run(absDir, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
    if (status.exitCode !== 0) return UNREADABLE;
    if (status.stdout === "") return `repo:${head.stdout.trim()}:clean`;
    const diff = await run(absDir, ["diff", "--no-ext-diff", "--binary", "HEAD"]);
    if (diff.exitCode !== 0) return UNREADABLE;
    return `repo:${head.stdout.trim()}:${createHash("sha256").update(status.stdout).update("\0").update(diff.stdout).digest("hex")}`;
  } catch {
    return UNREADABLE;
  }
}

/** One path into a digest: "gone" when it is not on disk, a streamed sha256 for a file, and {@link UNREADABLE} for anything that cannot be read. */
export async function digestOf(absPath: string): Promise<string> {
  try {
    const info = await lstat(absPath);
    if (info.isSymbolicLink()) return `link:${await readlink(absPath)}`;
    if (info.isDirectory()) return await nestedRepoDigest(absPath);
    return await hashFile(absPath);
  } catch (err) {
    return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "ENOENT" ? "gone" : UNREADABLE;
  }
}

/**
 * Reads the dirty paths of `repoDir`'s working tree and a digest of each. Throws {@link StatusUnreadableError} when git cannot list the status
 * completely (a failure, or output cut at the cap); callers decide what to do (the turn falls back to capturing everything, with a warning).
 * Never changes anything on disk.
 *
 * `previous`, the snapshot from before the turn, makes this the "after" read: only a path that was already dirty then is hashed, because a path
 * that was not is a change whatever its bytes (its digest is "new").
 */
export async function snapshotWorkingTree(repoDir: string, previous?: WorkingTreeSnapshot, options: CaptureOptions = {}): Promise<WorkingTreeSnapshot> {
  const top = await run(repoDir, ["rev-parse", "--show-toplevel"]);
  if (top.exitCode !== 0 || top.stdout.trim() === "") {
    throw new StatusUnreadableError(`git rev-parse --show-toplevel failed in ${repoDir}: ${top.stderr.trim()}`, { repoDir, exitCode: top.exitCode, stderr: top.stderr });
  }
  const root = resolve(top.stdout.trim());
  const status = await runList(repoDir, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"], options);
  const listed: { path: string; status: string }[] = [];
  for (const field of status.split("\0")) {
    if (field.length < 4) continue;
    // A nested repository is listed as "dir/"; git names it "dir" everywhere else (the index, `diff --name-only`).
    listed.push({ status: field.slice(0, 2), path: field.slice(3).replace(/\/$/, "") });
  }
  const read = options.digestFn ?? digestOf;
  const digestFor = async (path: string): Promise<string> => {
    if (previous !== undefined && !previous.entries.has(path)) return "new";
    try {
      return await read(resolve(root, path));
    } catch {
      return UNREADABLE;
    }
  };
  const entries = new Map<string, SnapshotEntry>();
  for (let i = 0; i < listed.length; i += HASHES_IN_PARALLEL) {
    const batch = listed.slice(i, i + HASHES_IN_PARALLEL);
    const digests = await Promise.all(batch.map((item) => digestFor(item.path)));
    batch.forEach((item, index) => entries.set(item.path, { status: item.status, digest: digests[index] as string }));
  }
  return { entries };
}

function underDir(path: string, dir: string): boolean {
  return path === dir || path.startsWith(`${dir}/`);
}

/**
 * The paths a capture commit may stage: those dirty after the turn whose state differs from `before`, minus OSA's own files.
 *
 * - A path whose digest is {@link UNREADABLE} in either snapshot counts as changed: it cannot be shown untouched.
 * - `.osa/` is never captured.
 * - `.vscode/` and `.idea/` paths that were untracked before the turn are never captured, even if the turn touched them.
 * - `osa.config.json` that was dirty or untracked before the turn is left out unless the turn changed its bytes.
 * - With `carriesWork` (a resumed turn, or the attempt after a soft rewind, whose earlier work is still uncommitted in the tree) a path that was
 *   already dirty is not skipped for being unchanged: it is that turn's own work. The never-capture rules above still apply.
 */
export function pathsChangedByTurn(before: WorkingTreeSnapshot, after: WorkingTreeSnapshot, carriesWork = false): readonly string[] {
  const out: string[] = [];
  for (const [path, now] of after.entries) {
    if (isOsaPath(path)) continue;
    const was = before.entries.get(path);
    const unchanged = was !== undefined && was.digest === now.digest && now.digest !== UNREADABLE;
    if (was !== undefined && was.status === "??" && EDITOR_DIRS.some((dir) => underDir(path, dir))) continue;
    if (path === OSA_CONFIG_FILE && unchanged) continue;
    if (unchanged && !carriesWork) continue;
    out.push(path);
  }
  return out.sort();
}

/**
 * Stages and commits exactly `paths` (new, modified and deleted), leaving every other path and everything else already staged alone. Returns the new
 * HEAD, or `null` when none of the paths differs from HEAD once staged (nothing is committed then). Throws {@link StatusUnreadableError} when the
 * list of staged paths cannot be read completely; nothing is committed then, and the caller falls back.
 */
export async function commitExactPaths(repoDir: string, message: string, paths: readonly string[], options: CaptureOptions = {}): Promise<string | null> {
  if (paths.length === 0) return null;
  const osaPath = paths.find(isOsaPath);
  if (osaPath !== undefined) {
    throw new InternalError(`refusing to commit "${osaPath}": files under ${OSA_DIR_NAME}/ are OSA's own and are never committed`, { repoDir, path: osaPath });
  }
  const spec = `${paths.map((p) => `:(top,literal)${p}`).join("\0")}\0`;
  const fromFile = ["--pathspec-from-file=-", "--pathspec-file-nul"];
  const added = await run(repoDir, ["add", "-A", ...fromFile], spec);
  if (added.exitCode !== 0) {
    throw new InternalError(`git add failed in ${repoDir}: ${added.stderr.trim()}`, { repoDir, exitCode: added.exitCode, stderr: added.stderr });
  }
  const staged = await runList(repoDir, ["diff", "--cached", "--name-only", "--no-renames", "-z", "HEAD"], options);
  const stagedSet = new Set(staged.split("\0").filter((p) => p !== ""));
  const toCommit = paths.filter((p) => stagedSet.has(p));
  if (toCommit.length === 0) return null;
  const onlySpec = `${toCommit.map((p) => `:(top,literal)${p}`).join("\0")}\0`;
  const committed = await runProcess({
    command: "git",
    args: ["commit", "--quiet", "--only", "-m", message, ...fromFile],
    cwd: repoDir,
    timeoutMs: GIT_TIMEOUT_MS,
    stdin: onlySpec,
  });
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
