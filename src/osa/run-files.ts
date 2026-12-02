// OSA backlog item 7, step 2: take a FINISHED run's files (runs/<id>/) out of the local commits that hold them.
//
// A successful run leaves runs/<id>/ committed all through its history (locked PRD, research, spec, hand-overs, summary). `tidyRunFiles` replays the
// run's local commits without that folder and moves the branch onto the replayed chain, while the ORIGINAL tip stays under the hidden ref
// refs/osa/runs/<id>. Every check that reads old commit ids (continuity C1/C3/C5, read-attestation, the reviewer-spec check, acceptance) only needs
// those old OBJECTS to exist, and the hidden ref keeps them alive, so none of them changes. The files stay on disk; git is told to ignore them.
//
// Callers: the pipeline's success path (history.runFiles "tidy") and `osa tidy`. Every precondition refuses with a
// reason and changes NOTHING (HEAD, refs, index, working tree, exclude file, records). A dry run does everything up to and including the
// verification (it may leave unreferenced objects behind) and then stops.
//
// How "the run finished" is decided: the same record the rest of OSA uses (`finalStatusOf` in src/cli/harnessify/run-store.ts): the run's final
// state file in .osa/runs/<id>/ (mcp-result.json, or cli-result.json from the foreground wrapper; the later `finished_at` wins) must say
// `report.ok === true` with no error and no cancel. The pipeline writes that file only AFTER it returns, so the pipeline's own success path (step 4,
// and nothing else) passes `pipelineReport: { ok: true }`; every other caller (the `osa tidy` command, step 5) leaves it out and the file decides.
// Because an old result file still reads "completed" after a run is re-entered, a file-decided call also refuses while the run's foreground
// process or run lock is alive, and any call refuses while a cancel request for the run exists.
//
// A tidied run is not meant to be resumed or re-entered: its commits have new ids, so resuming it is refused up front (`isTidied`, used at the pipeline
// start, in planBuildResume and in the MCP osa_build and osa_spec carry-on paths).
// The same goes for other runs renumbered through `allowOtherRuns`: their ledger and hand-over records name old ids, so they cannot be resumed.
//
// Failure after the branch has moved: the record `history-rewrite.json` is written RIGHT AFTER the ref transaction, with status "moved". A later
// failure (exclude, index reset) returns `{ ok: false, partial: true }` carrying everything, and calling again repairs: it redoes only the missing
// steps once the hidden ref still equals the recorded old tip and the branch the recorded new tip, then marks the record "complete".
//
// TODO (known false refusal, not fixed on purpose): a local branch that was merged into this one and has not moved since still points into the range,
// so it counts as "another ref holds these commits" and the tidy refuses, although that branch is only a stale label. Fixing it means deciding that a
// branch whose tip is an ancestor of HEAD may be moved along with the rewrite; that needs a decision, so for now the person deletes the branch.

import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { finalStatusOf, hasCancelRequest, readFinalState, readForegroundRecord } from "../cli/harnessify/run-store.ts";
import { isProcessAlive, readRunLock } from "../util/lock.ts";
import { mapOrdered } from "../util/ordered-map.ts";
import { runProcess } from "../util/exec.ts";
import { readOwnCommits } from "../verify/own-commits.ts";
import { osaDir } from "../util/paths.ts";
import { atomicRefUpdate, excludeLocally, isInsideWorkTree, readCommitRaw, replayCommit, replayProblemOfRaw, revParse, treeWithout, workingTreeChanges } from "../verify/git.ts";
import { checkResumeSafety } from "./resume-safety.ts";

const GIT_TIMEOUT_MS = 60_000;
const READS_IN_PARALLEL = 6;
const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const OSA_RUN_NAMED_RE = /\bOSA run ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/gi;
const MAX_NAMED_REFS = 5;
/** The cap for git calls whose whole output is compared (the same size src/verify/turn-capture.ts uses for its listings). */
const GIT_LIST_MAX_BYTES = 512_000_000;

export interface TidyInput {
  readonly repoDir: string;
  readonly runId: string;
  /** Work everything out and verify it, but change no ref, exclude file, index or record. */
  readonly dryRun: boolean;
  /** Allow commits in the range that name another run that has not finished (they get new ids too, so that run can no longer be resumed). */
  readonly allowOtherRuns: boolean;
  /**
   * The pipeline's own success report. Passed ONLY by the pipeline's own success path at the very end of a run (before the result file exists),
   * NEVER from a CLI or MCP flag. Absent: the run's result file must say completed, and the run must not be live.
   */
  readonly pipelineReport?: { readonly ok: true };
  /**
   * The branch tip a preview worked out. When given, the call refuses (changing nothing) if HEAD is anywhere else, so a commit that landed between a
   * preview and the rewrite is never swept into it.
   */
  readonly expectedOldTip?: string;
  /** Test seam: replaces a step after the branch moved, so a failure there can be provoked. */
  readonly deps?: {
    readonly excludeLocally?: (repoDir: string, pattern: string) => Promise<boolean>;
    readonly resetIndex?: (repoDir: string) => Promise<void>;
  };
}

/** One commit of the run's range as a person reads it. */
export interface TidyCommit {
  readonly id: string;
  readonly subject: string;
}

export interface TidyDone {
  readonly ok: true;
  readonly dryRun: boolean;
  /** True when this call finished a tidy that an earlier call had left half done. */
  readonly repaired: boolean;
  readonly base: string;
  readonly oldTip: string;
  readonly newTip: string;
  /** The full ref name of the branch that was (or would be) moved. */
  readonly branch: string;
  readonly ref: string;
  /** Old commit id to its replayed id, or `null` for a commit that became empty and was dropped. */
  readonly map: Readonly<Record<string, string | null>>;
  readonly dropped: readonly TidyCommit[];
  readonly kept: readonly TidyCommit[];
  /** Things the person should know although the tidy worked (the run folder still shows in `git status`, other runs renumbered ...). */
  readonly warnings: readonly string[];
}

export type TidyResult =
  | TidyDone
  | {
      readonly ok: false;
      readonly reason: string;
      readonly partial?: undefined;
    }
  | {
      /** The history WAS rewritten and a later step failed. Calling again repairs it. */
      readonly ok: false;
      readonly partial: true;
      readonly reason: string;
      readonly base: string;
      readonly oldTip: string;
      readonly newTip: string;
      readonly branch: string;
      readonly ref: string;
      readonly map: Readonly<Record<string, string | null>>;
    };

/** The hidden ref that keeps a tidied run's original commits alive. */
export function hiddenRunRef(runId: string): string {
  return `refs/osa/runs/${runId}`;
}

/** Where the record of a tidy lives: .osa/runs/<id>/history-rewrite.json. */
export function historyRewritePath(repoDir: string, runId: string): string {
  return join(osaDir(repoDir), "runs", runId, "history-rewrite.json");
}

/** Where the marker lives that tells another run its commits were renumbered by this run's tidy: .osa/runs/<id>/renumbered-by.json. */
export function renumberedMarkerPath(repoDir: string, runId: string): string {
  return join(osaDir(repoDir), "runs", runId, "renumbered-by.json");
}

/** The refusal text for a run that was tidied, shared by every carry-on entry point. */
export function tidiedRunMessage(runId: string): string {
  return `Run ${runId} was tidied; its original history is kept at ${hiddenRunRef(runId)}; start a new run. It cannot be resumed or carried on. Nothing was changed.`;
}

/**
 * Why run `runId` must not be resumed or carried on because of a tidy, or null when no tidy touched it. Three things say so: its history-rewrite.json
 * (any status, even one that cannot be read), its hidden ref, and a renumbered-by.json marker left by ANOTHER run's tidy (`allowOtherRuns`) that gave
 * this run's commits new ids. Cheap (file checks, then one `git rev-parse`) and never throws: an unusable run id or repository is "no".
 */
export async function tidiedRunRefusal(repoDir: string, runId: string): Promise<string | null> {
  if (!RUN_ID_RE.test(runId)) return null;
  if (await fileExists(historyRewritePath(repoDir, runId))) return tidiedRunMessage(runId);
  try {
    if ((await git(repoDir, ["rev-parse", "-q", "--verify", hiddenRunRef(runId)])).exitCode === 0) return tidiedRunMessage(runId);
  } catch {
    // an unusable repository: the marker below may still say so
  }
  const marker = renumberedMarkerPath(repoDir, runId);
  if (!(await fileExists(marker))) return null;
  let by = "another run";
  try {
    const parsed = JSON.parse(await readFile(marker, "utf8")) as { by_run_id?: unknown };
    if (typeof parsed.by_run_id === "string" && RUN_ID_RE.test(parsed.by_run_id)) by = `run ${parsed.by_run_id}`;
  } catch {
    // an unreadable marker still refuses
  }
  return `Run ${runId}'s history was renumbered by tidying ${by}: its commits have new ids that its records do not name, so it cannot be resumed or carried on. Start a new run. Nothing was changed.`;
}

/**
 * True when a tidy touched run `runId` (see {@link tidiedRunRefusal}): it must never be resumed or carried on, because its commits have new ids (the
 * ledger and hand-over records name the old ones) and a re-entered run would commit paths git now ignores.
 */
export async function isTidied(repoDir: string, runId: string): Promise<boolean> {
  return (await tidiedRunRefusal(repoDir, runId)) !== null;
}

/**
 * The kept commits that OSA cannot show are this run's own: the ones a rewrite would renumber without the person having made them or agreed to it.
 * A commit is the run's own when
 *   - the run's turn ledger (.osa/runs/<id>/build-turns.json) lists it in an entry's `commits` (only that array: head_before, head_after and
 *     reconcile_from are where a turn started or ended, and may be anyone's commit), or
 *   - it is on OSA's own-commits list (.osa/own-commits.jsonl, which only OSA's commit function appends to) AND its message names this run
 *     ("OSA run <id>"; the list itself does not say which run made a commit, and every commit OSA makes for a run names it).
 * Human commits, another run's commits and anything unreadable are foreign. Never throws.
 */
export async function foreignKeptCommits(repoDir: string, runId: string, kept: readonly TidyCommit[]): Promise<TidyCommit[]> {
  const ledger = new Set<string>();
  try {
    const parsed = JSON.parse(await readFile(join(osaDir(repoDir), "runs", runId, "build-turns.json"), "utf8")) as { entries?: unknown };
    if (Array.isArray(parsed.entries)) {
      for (const entry of parsed.entries as unknown[]) {
        const commits = typeof entry === "object" && entry !== null ? (entry as { commits?: unknown }).commits : undefined;
        if (Array.isArray(commits)) for (const c of commits) if (typeof c === "string") ledger.add(c);
      }
    }
  } catch {
    // no readable ledger: nothing is proven from it
  }
  const listed = await readOwnCommits(repoDir);
  const named = new RegExp(`\\bOSA run ${runId.replace(/[^A-Za-z0-9_-]/g, "")}\\b`, "i");
  const foreign: TidyCommit[] = [];
  for (const c of kept) {
    if (ledger.has(c.id)) continue;
    if (listed.has(c.id)) {
      try {
        if (named.test(await readCommitRaw(repoDir, c.id))) continue;
      } catch {
        // an unreadable commit is not proven to be this run's own
      }
    }
    foreign.push(c);
  }
  return foreign;
}

interface RewriteRecord {
  readonly schema_version: 1;
  readonly run_id: string;
  /** "moved": the branch is on the tidied history but the local ignore or the index step may be missing. "complete": everything done. */
  readonly status: "moved" | "complete";
  readonly base: string;
  readonly oldTip: string;
  readonly newTip: string;
  readonly branch: string;
  readonly ref: string;
  readonly map: Readonly<Record<string, string | null>>;
}

class Refusal extends Error {}

function refuse(reason: string): never {
  throw new Refusal(reason);
}

async function git(repoDir: string, args: readonly string[], options: { readonly stdin?: string; readonly maxOutputBytes?: number } = {}) {
  return runProcess({
    command: "git",
    args,
    cwd: repoDir,
    timeoutMs: GIT_TIMEOUT_MS,
    ...(options.stdin !== undefined ? { stdin: options.stdin } : {}),
    ...(options.maxOutputBytes !== undefined ? { maxOutputBytes: options.maxOutputBytes } : {}),
  });
}

async function gitOut(repoDir: string, args: readonly string[], stdin?: string): Promise<string> {
  const result = await git(repoDir, args, stdin !== undefined ? { stdin } : {});
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr.trim()}`);
  return result.stdout;
}

/** A git listing that is compared as a whole: throws when git failed or when the output was cut at the cap (a cut listing proves nothing). */
async function gitWhole(repoDir: string, args: readonly string[]): Promise<string> {
  const result = await git(repoDir, args, { maxOutputBytes: GIT_LIST_MAX_BYTES });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr.trim()}`);
  if (result.stdout.endsWith(`...[stdout truncated at ${String(GIT_LIST_MAX_BYTES)} bytes]...\n`)) {
    throw new Error(`git ${args[0] ?? ""} listed more than ${String(GIT_LIST_MAX_BYTES)} bytes, so the comparison would be incomplete`);
  }
  return result.stdout;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

const lines = (text: string): string[] => text.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l !== "");
const short = (oid: string): string => oid.slice(0, 12);

/** The commits reachable from `include` and from none of `excludes` (`git rev-list --stdin`, so the list can be long). */
async function reachableOnlyFrom(repoDir: string, include: string, excludes: readonly string[]): Promise<readonly string[]> {
  return lines(await gitOut(repoDir, ["rev-list", "--stdin"], `${[include, ...excludes.map((e) => `^${e}`)].join("\n")}\n`));
}

interface RefInfo {
  readonly name: string;
  readonly oid: string;
}

/** Every ref that leads to a commit, as name and the COMMIT's id: a tag object is peeled with `^{commit}` however many tags are stacked. */
async function commitRefs(repoDir: string): Promise<readonly RefInfo[]> {
  const out = await gitOut(repoDir, ["for-each-ref", "--format=%(objectname) %(objecttype) %(refname)"]);
  const refs: RefInfo[] = [];
  for (const line of lines(out)) {
    const m = /^(\S+) (\S+) (.+)$/.exec(line);
    if (m === null) continue;
    const [, oid, type, name] = m as unknown as [string, string, string, string];
    if (type === "commit") {
      refs.push({ oid, name });
    } else if (type === "tag") {
      const peeled = await git(repoDir, ["rev-parse", "-q", "--verify", `${oid}^{commit}`]);
      if (peeled.exitCode === 0) refs.push({ oid: peeled.stdout.trim(), name });
    }
  }
  return refs;
}

/** The HEAD of every OTHER working tree (a part worktree on a detached HEAD holds commits no branch names). */
async function otherWorktreeHeads(repoDir: string): Promise<readonly RefInfo[]> {
  const norm = (p: string): string => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  const own = norm((await gitOut(repoDir, ["rev-parse", "--show-toplevel"])).trim());
  const heads: RefInfo[] = [];
  for (const block of (await gitOut(repoDir, ["worktree", "list", "--porcelain"])).split(/\r?\n\r?\n/)) {
    const path = /^worktree (.+)$/m.exec(block)?.[1];
    const head = /^HEAD ([0-9a-f]{40,64})$/m.exec(block)?.[1];
    if (path === undefined || head === undefined || norm(path) === own) continue;
    heads.push({ name: `the HEAD of the other working tree ${path}`, oid: head });
  }
  return heads;
}

interface RangeCommit {
  readonly id: string;
  readonly parents: readonly string[];
}

function treeOfRaw(raw: string): string {
  const m = /^tree ([0-9a-f]{40,64})$/m.exec(raw);
  if (m === null) throw new Error("a commit has no tree line");
  return m[1] as string;
}

function parentsOfRaw(raw: string): string[] {
  const cut = raw.indexOf("\n\n");
  return (cut < 0 ? raw : raw.slice(0, cut)).split("\n").filter((l) => l.startsWith("parent ")).map((l) => l.slice("parent ".length));
}

function subjectOfRaw(raw: string): string {
  const cut = raw.indexOf("\n\n");
  return cut < 0 ? "" : (raw.slice(cut + 2).split("\n")[0] ?? "").replace(/\r$/, "");
}

/** The raw commit without its tree and parent lines: what a replay must leave byte for byte. */
function withoutTreeAndParents(raw: string): string {
  const cut = raw.indexOf("\n\n");
  const header = cut < 0 ? raw : raw.slice(0, cut);
  const rest = cut < 0 ? "" : raw.slice(cut);
  return header.split("\n").filter((l) => !l.startsWith("tree ") && !l.startsWith("parent ")).join("\n") + rest;
}

/** One kept (replayed) commit, as the verifier needs it. */
export interface ReplayedCommit {
  readonly id: string;
  readonly newId: string;
  readonly oldParent: string | undefined;
  readonly newParent: string | undefined;
  readonly newTree: string;
  readonly parents: readonly string[];
}

/**
 * Checks a finished replay before any ref moves. Returns the first problem as a sentence, or `null` when everything holds. Never throws for a
 * modelled failure: a git error or an output cut at the cap is a problem too (a comparison that could not be completed proves nothing).
 *
 *   1. the tip differs from the original tip by nothing outside `runs/<runId>` (`git diff-tree --quiet`, submodules never ignored, no external diff);
 *   2. the tip holds no `runs/<runId>`, and its tree is exactly the original tree without it;
 *   3. every kept commit: the raw text minus the tree and parent lines is the original's, the tree and parents are the planned ones, and the files it
 *      changes (mode, object id, status) outside the run folder equal the original commit's.
 */
export async function verifyReplay(repoDir: string, runId: string, plan: { readonly oldTip: string; readonly newTip: string; readonly kept: readonly ReplayedCommit[] }): Promise<string | null> {
  const dir = `runs/${runId}`;
  const pathspec = [":(top)", `:(exclude,top)${dir}`];
  const diffFlags = ["--no-ext-diff", "--ignore-submodules=none", "-r"];
  try {
    const same = await git(repoDir, ["diff-tree", "--quiet", ...diffFlags, plan.oldTip, plan.newTip, "--", ...pathspec]);
    if (same.exitCode === 1) return `the replayed tip differs from the original outside ${dir}/`;
    if (same.exitCode !== 0) return `the tip comparison failed: ${same.stderr.trim()}`;
    if ((await gitOut(repoDir, ["ls-tree", plan.newTip, dir])).trim() !== "") return `the replayed tip still holds ${dir}/`;
    const expectedTree = await treeWithout(repoDir, await revParse(repoDir, `${plan.oldTip}^{tree}`), dir);
    if ((await revParse(repoDir, `${plan.newTip}^{tree}`)) !== expectedTree) return "the replayed tip's tree is not the original tree without the run folder";

    const problems = await mapOrdered(plan.kept, READS_IN_PARALLEL, async (k): Promise<string | null> => {
      const [oldRaw, newRaw] = await Promise.all([readCommitRaw(repoDir, k.id), readCommitRaw(repoDir, k.newId)]);
      const label = `replayed commit ${short(k.newId)} (of ${short(k.id)})`;
      if (withoutTreeAndParents(newRaw) !== withoutTreeAndParents(oldRaw)) return `${label} differs from the original in more than its tree and parents`;
      if (treeOfRaw(newRaw) !== k.newTree) return `${label} does not hold the planned tree`;
      if (parentsOfRaw(newRaw).join(" ") !== k.parents.join(" ")) return `${label} does not have the planned parents`;
      if (k.oldParent === undefined || k.newParent === undefined) return null;
      const [was, now] = await Promise.all([
        gitWhole(repoDir, ["diff-tree", ...diffFlags, "--raw", "--no-renames", "-z", k.oldParent, k.id, "--", ...pathspec]),
        gitWhole(repoDir, ["diff-tree", ...diffFlags, "--raw", "--no-renames", "-z", k.newParent, k.newId]),
      ]);
      return was === now ? null : `${label} changes different files outside ${dir}/ than the original commit`;
    });
    return problems.find((p) => p !== null) ?? null;
  } catch (err) {
    return `the check could not be completed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

function readReport(final: Record<string, unknown> | null): Record<string, unknown> | null {
  const report = final?.["report"];
  return typeof report === "object" && report !== null && !Array.isArray(report) ? (report as Record<string, unknown>) : null;
}

async function readRecord(repoDir: string, runId: string): Promise<RewriteRecord | null> {
  try {
    const raw = JSON.parse(await readFile(historyRewritePath(repoDir, runId), "utf8")) as Record<string, unknown>;
    const text = (k: string): string | null => (typeof raw[k] === "string" ? (raw[k] as string) : null);
    const [base, oldTip, newTip, branch, ref] = [text("base"), text("oldTip"), text("newTip"), text("branch"), text("ref")];
    if (base === null || oldTip === null || newTip === null || branch === null || ref === null || typeof raw["map"] !== "object" || raw["map"] === null) return null;
    // A record without a status was written by a complete tidy.
    return { schema_version: 1, run_id: runId, status: raw["status"] === "moved" ? "moved" : "complete", base, oldTip, newTip, branch, ref, map: raw["map"] as Record<string, string | null> };
  } catch {
    return null;
  }
}

async function writeRecord(repoDir: string, record: RewriteRecord): Promise<void> {
  const file = historyRewritePath(repoDir, record.run_id);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(record, null, 2)}\n`, "utf8");
}

/** True when the index equals `rev`'s tree (`git diff --cached --quiet`, submodules never ignored). */
async function indexEquals(repoDir: string, rev: string): Promise<boolean> {
  return (await git(repoDir, ["diff", "--cached", "--quiet", "--ignore-submodules=none", rev])).exitCode === 0;
}

interface State {
  moved: boolean;
  step: string;
  record: RewriteRecord | null;
}

/** What `tidyRunFiles` does, and when it must not. See the file header. Never throws for a modelled condition. */
export async function tidyRunFiles(input: TidyInput): Promise<TidyResult> {
  const state: State = { moved: false, step: "checking", record: null };
  try {
    return await tidy(input, state);
  } catch (err) {
    if (err instanceof Refusal) return { ok: false, reason: err.message };
    const text = err instanceof Error ? err.message : String(err);
    if (state.moved && state.record !== null) {
      const { base, oldTip, newTip, branch, ref, map } = state.record;
      return {
        ok: false,
        partial: true,
        reason: `the branch is already on the tidied history (the original is kept at ${ref}), but a later step failed (${state.step}): ${text}. Call tidy again to finish the missing steps.`,
        base,
        oldTip,
        newTip,
        branch,
        ref,
        map,
      };
    }
    return { ok: false, reason: `nothing was changed: tidy could not be worked out (${text})` };
  }
}

/** The steps after the branch moved: local ignore, index, visibility check, then the record is marked complete. Shared by a fresh tidy and a repair. */
async function finishMove(input: TidyInput, state: State, record: RewriteRecord, warnings: string[]): Promise<void> {
  const { repoDir, runId } = input;
  const dir = `runs/${runId}`;
  state.step = "ignoring the run folder locally";
  await (input.deps?.excludeLocally ?? excludeLocally)(repoDir, `/${dir}/`);
  state.step = "checking the index";
  // Staged edits made since must never be silently unstaged by the reset: the index must still be the old tip's, or already the new tip's.
  if (!(await indexEquals(repoDir, record.oldTip)) && !(await indexEquals(repoDir, record.newTip))) {
    throw new Error("the index holds staged changes that are neither the old nor the new history; commit or unstage them first (nothing was unstaged)");
  }
  state.step = "resetting the index";
  if (input.deps?.resetIndex !== undefined) {
    await input.deps.resetIndex(repoDir);
  } else {
    const reset = await git(repoDir, ["reset", "-q"]);
    if (reset.exitCode !== 0) throw new Error(`git reset -q failed: ${reset.stderr.trim()}`);
  }
  state.step = "checking that git now ignores the run folder";
  // A .gitignore rule such as `!/runs/**` outranks .git/info/exclude, so the folder could still show up as new files.
  const visible = lines(await gitOut(repoDir, ["status", "--porcelain", "-uall", "--", dir]));
  if (visible.length > 0) {
    warnings.push(`${dir}/ is still visible to git (${String(visible.length)} untracked path(s), for example ${visible[0] as string}): a .gitignore rule, such as a negation like "!/runs/**", overrides .git/info/exclude, so a later "git add -A" would add the files again. Add ${dir}/ to .gitignore yourself if you do not want that.`);
  }
  state.step = "writing the record";
  const done: RewriteRecord = { ...record, status: "complete" };
  await writeRecord(repoDir, done);
  state.record = done;
}

async function subjectsFor(repoDir: string, ids: readonly string[]): Promise<TidyCommit[]> {
  const raws = await mapOrdered(ids, READS_IN_PARALLEL, (id) => readCommitRaw(repoDir, id));
  return ids.map((id, i) => ({ id, subject: subjectOfRaw(raws[i] as string) }));
}

/** Finishes a tidy an earlier call left half done: only when the refs still match the record exactly. */
async function repairHalfTidy(input: TidyInput, state: State, record: RewriteRecord): Promise<TidyResult> {
  const { repoDir, runId } = input;
  const hidden = hiddenRunRef(runId);
  if (input.dryRun) refuse(`run ${runId} is half tidied (its record says the branch moved but the last steps are missing); call tidy without dryRun to finish it`);
  const hiddenNow = await git(repoDir, ["rev-parse", "-q", "--verify", hidden]);
  const branchNow = await git(repoDir, ["rev-parse", "-q", "--verify", record.branch]);
  const head = (await gitOut(repoDir, ["symbolic-ref", "-q", "HEAD"])).trim();
  if (hiddenNow.exitCode !== 0 || hiddenNow.stdout.trim() !== record.oldTip || branchNow.exitCode !== 0 || branchNow.stdout.trim() !== record.newTip || head !== record.branch) {
    refuse(`run ${runId} is half tidied, but the refs no longer match its record (${historyRewritePath(repoDir, runId)}): ${hidden} must still be ${short(record.oldTip)} and ${record.branch} must still be ${short(record.newTip)} with HEAD on it. Nothing was changed; put them back or remove the record by hand`);
  }
  state.moved = true;
  state.record = record;
  const warnings: string[] = [];
  await finishMove(input, state, record, warnings);
  const dropped = Object.entries(record.map).filter(([, v]) => v === null).map(([k]) => k);
  const kept = Object.entries(record.map).filter(([, v]) => v !== null).map(([k]) => k);
  return { ok: true, dryRun: false, repaired: true, base: record.base, oldTip: record.oldTip, newTip: record.newTip, branch: record.branch, ref: record.ref, map: record.map, dropped: await subjectsFor(repoDir, dropped), kept: await subjectsFor(repoDir, kept), warnings };
}

/** Commit ids that other, unfinished OSA runs list in their build-turn ledger (best effort: any problem reading one means "none from it"). */
async function ledgerCommitIds(repoDir: string, runId: string): Promise<Map<string, Set<string>>> {
  const found = new Map<string, Set<string>>();
  const runsDir = join(osaDir(repoDir), "runs");
  let names: string[] = [];
  try {
    names = await readdir(runsDir);
  } catch {
    return found;
  }
  for (const name of names) {
    if (name === runId || !RUN_ID_RE.test(name)) continue;
    try {
      // Only a folder that is an OSA run (it has an event log or a result file) counts: the other folders here belong to build drivers.
      const isRun = (await fileExists(join(runsDir, name, "events.jsonl"))) || (await fileExists(join(runsDir, name, "mcp-result.json"))) || (await fileExists(join(runsDir, name, "cli-result.json")));
      if (!isRun) continue;
      const text = await readFile(join(runsDir, name, "build-turns.json"), "utf8");
      const ids = new Set(text.match(/\b[0-9a-f]{40}\b/g) ?? []);
      if (ids.size > 0) found.set(name, ids);
    } catch {
      continue;
    }
  }
  return found;
}

async function tidy(input: TidyInput, state: State): Promise<TidyResult> {
  const { repoDir, runId } = input;
  const dir = `runs/${runId}`;
  const hidden = hiddenRunRef(runId);
  if (!RUN_ID_RE.test(runId)) refuse(`"${runId}" is not a safe run id`);
  if (!(await isInsideWorkTree(repoDir))) refuse(`${repoDir} is missing or is not a git working tree`);

  // ---- preconditions (read-only) ----
  const safety = await checkResumeSafety({ repoDir, requiredAncestors: [] });
  if (!safety.ok) refuse(`the repository is not in a state that can be rewritten: ${safety.reasons.join("; ")}`);
  const branch = (await gitOut(repoDir, ["symbolic-ref", "-q", "HEAD"])).trim();
  if (!branch.startsWith("refs/heads/")) refuse("HEAD is not on a branch");

  const recordFile = historyRewritePath(repoDir, runId);
  if (await fileExists(recordFile)) {
    const record = await readRecord(repoDir, runId);
    if (record === null) refuse(`${recordFile} exists but cannot be read, so run ${runId} cannot be told apart from an already tidied one; nothing was changed`);
    if (record.status === "complete") refuse(`run ${runId} is already tidied (${recordFile} exists)`);
    return repairHalfTidy(input, state, record);
  }
  if ((await git(repoDir, ["rev-parse", "-q", "--verify", hidden])).exitCode === 0) refuse(`run ${runId} is already tidied or half tidied: the hidden ref ${hidden} exists and there is no record`);

  if ((await workingTreeChanges(repoDir, [".osa"])).hasAny) refuse("the working tree has uncommitted changes (edited, staged or new files); commit or remove them first");

  const runFolder = join(osaDir(repoDir), "runs", runId);
  if (await hasCancelRequest(runFolder, runId)) refuse(`a cancel request exists for run ${runId}; it is not tidied`);
  if (input.pipelineReport?.ok !== true) {
    if ((await finalStatusOf(runFolder)) !== "completed") {
      refuse(`run ${runId} has not finished successfully (its final state in ${runFolder} does not say so); only a finished run is tidied`);
    }
    // ok:true is not "finished": a run stopped after its spec or paused between phases reports ok too, and is meant to be carried on. A result file that
    // names a stage must name "done" with no paused phase (an older file without a stage is judged by ok alone).
    const report = (readReport(await readFinalState(runFolder)) ?? {}) as { stage?: unknown; paused_after_phase?: unknown };
    if (typeof report.stage === "string" && report.stage !== "done") {
      refuse(`run ${runId} reported ok only as far as stage "${report.stage}", not "done": it is meant to be carried on, so it is not tidied`);
    }
    if (typeof report.paused_after_phase === "number") {
      refuse(`run ${runId} is paused after phase ${String(report.paused_after_phase)} and is meant to be carried on, so it is not tidied`);
    }
    // An old result file still says "completed" after the run is entered again, so a live run is checked for separately.
    const foreground = await readForegroundRecord(runFolder, runId);
    if (foreground !== null) {
      if (foreground.host !== hostname()) refuse(`run ${runId} was started on another computer (${foreground.host}), so it cannot be shown to have stopped; it is not tidied`);
      if (isProcessAlive(foreground.pid)) refuse(`run ${runId} is still running (process ${String(foreground.pid)}); it is not tidied`);
    }
    const lock = await readRunLock(repoDir);
    if (lock !== null && lock.runId === runId && (lock.host !== hostname() || isProcessAlive(lock.pid))) {
      refuse(`run ${runId} holds the run lock of this repository (process ${String(lock.pid)}), so it may still be running; it is not tidied`);
    }
  }

  const oldTip = await revParse(repoDir, "HEAD");
  if (input.expectedOldTip !== undefined && input.expectedOldTip !== oldTip) {
    refuse(`the branch has changed since it was previewed (it was ${short(input.expectedOldTip)}, it is now ${short(oldTip)}), so the preview no longer shows what would be rewritten; nothing was changed. Run it again`);
  }
  const touching = lines(await gitOut(repoDir, ["rev-list", "--topo-order", "--reverse", "HEAD", "--", `${dir}/`]));
  const first = touching[0];
  if (first === undefined) refuse(`no commit in this branch's history touches ${dir}/, so there is nothing to tidy`);
  const parentOfFirst = await git(repoDir, ["rev-parse", "-q", "--verify", `${first as string}^`]);
  if (parentOfFirst.exitCode !== 0) refuse(`the first commit that touches ${dir}/ (${short(first as string)}) has no parent, so there is no base to rewrite onto`);
  const base = parentOfFirst.stdout.trim();
  if (lines(await gitOut(repoDir, ["rev-list", "-n", "1", base, "--", `${dir}/`])).length > 0) refuse(`${dir}/ is also in history older than ${short(base)} (a second line of history); it is not tidied`);

  const range: RangeCommit[] = lines(await gitOut(repoDir, ["rev-list", "--topo-order", "--reverse", "--parents", `${base}..${oldTip}`])).map((line) => {
    const [id, ...parents] = line.split(" ");
    return { id: id as string, parents };
  });
  if (range.length === 0) refuse("the run has no commits to rewrite");

  // Not pushed, and held by no other ref: every commit of the range must be reachable from nothing but this branch.
  const refs = await commitRefs(repoDir);
  const remotes = refs.filter((r) => r.name.startsWith("refs/remotes/"));
  if (remotes.length > 0) {
    const unpushed = await reachableOnlyFrom(repoDir, oldTip, [base, ...remotes.map((r) => r.oid)]);
    if (unpushed.length < range.length) refuse(`${String(range.length - unpushed.length)} of the ${String(range.length)} commits are already pushed (a remote-tracking ref contains them); rewriting would diverge from the remote`);
  }
  const others = [...refs.filter((r) => r.name !== branch && !r.name.startsWith("refs/osa/") && !r.name.startsWith("refs/remotes/")), ...(await otherWorktreeHeads(repoDir))];
  if (others.length > 0) {
    const sole = await reachableOnlyFrom(repoDir, oldTip, [base, ...others.map((r) => r.oid)]);
    if (sole.length < range.length) {
      const holders: string[] = [];
      for (const o of others) {
        if (holders.length >= MAX_NAMED_REFS) break;
        if ((await reachableOnlyFrom(repoDir, oldTip, [base, o.oid])).length < range.length) holders.push(o.name);
      }
      refuse(`another ref holds commits of this run (${holders.join(", ")}); a branch, tag or worktree that still uses them would keep the old history`);
    }
  }

  // The raw commits: nothing signed or in another encoding, and no other unfinished run among the commits it would renumber.
  const raws = await mapOrdered(range, READS_IN_PARALLEL, (c) => readCommitRaw(repoDir, c.id));
  const rawOf = new Map(range.map((c, i) => [c.id, raws[i] as string]));
  for (const c of range) {
    const problem = replayProblemOfRaw(rawOf.get(c.id) as string);
    if (problem !== null) refuse(`commit ${short(c.id)} cannot be rewritten: ${problem}`);
  }
  const warnings: string[] = [];
  const named = new Set<string>();
  for (const raw of raws) for (const m of raw.matchAll(OSA_RUN_NAMED_RE)) if ((m[1] as string).toLowerCase() !== runId.toLowerCase()) named.add((m[1] as string).toLowerCase());
  const rangeIds = new Set(range.map((c) => c.id));
  for (const [other, ids] of await ledgerCommitIds(repoDir, runId)) if ([...ids].some((id) => rangeIds.has(id))) named.add(other);
  const renumbered: string[] = [];
  const markedOthers: string[] = [];
  for (const other of named) {
    if ((await finalStatusOf(join(osaDir(repoDir), "runs", other))) !== "completed") renumbered.push(other);
  }
  if (renumbered.length > 0) {
    if (!input.allowOtherRuns) {
      refuse(`commits in the range belong to another run, ${renumbered.join(", ")}, that has not finished; they would get new ids, and that run could no longer be resumed. Finish it first, or allow it explicitly (allowOtherRuns)`);
    }
    warnings.push(`Commits of the unfinished run(s) ${renumbered.join(", ")} were renumbered; their records name the old commit ids, so they can no longer be resumed (each is marked, and refused if someone tries to).`);
    markedOthers.push(...renumbered);
  }

  // ---- replay ----
  const oldTreeCache = new Map<string, string>(range.map((c) => [c.id, treeOfRaw(rawOf.get(c.id) as string)]));
  const oldTreeOf = async (id: string): Promise<string> => {
    const known = oldTreeCache.get(id);
    if (known !== undefined) return known;
    const tree = await revParse(repoDir, `${id}^{tree}`);
    oldTreeCache.set(id, tree);
    return tree;
  };
  const newTreeCache = new Map<string, string>();
  const newTreeOf = async (id: string): Promise<string> => {
    const known = newTreeCache.get(id);
    if (known !== undefined) return known;
    const tree = await revParse(repoDir, `${id}^{tree}`);
    newTreeCache.set(id, tree);
    return tree;
  };
  const replacement = new Map<string, string>();
  const keptInfo: ReplayedCommit[] = [];
  const dropped: TidyCommit[] = [];
  const kept: TidyCommit[] = [];
  state.step = "replaying the commits";
  for (const c of range) {
    const oldTree = await oldTreeOf(c.id);
    const newTree = await treeWithout(repoDir, oldTree, dir);
    const mapped = [...new Set(c.parents.map((p) => replacement.get(p) ?? p))];
    const subject = subjectOfRaw(rawOf.get(c.id) as string);
    // A commit that BECAME empty is dropped (mapped onto its parent). That includes a merge whose parents collapsed into one. A commit that was empty to
    // begin with, and a merge that still has two parents, is kept.
    if (mapped.length === 1) {
      const newParent = mapped[0] as string;
      if (newTree === (await newTreeOf(newParent)) && oldTree !== (await oldTreeOf(c.parents[0] as string))) {
        replacement.set(c.id, newParent);
        dropped.push({ id: c.id, subject });
        continue;
      }
    }
    const newId = await replayCommit(repoDir, c.id, { tree: newTree, parents: mapped });
    replacement.set(c.id, newId);
    newTreeCache.set(newId, newTree);
    keptInfo.push({ id: c.id, newId, oldParent: c.parents[0], newParent: mapped[0], newTree, parents: mapped });
    kept.push({ id: c.id, subject });
  }
  const newTip = replacement.get(oldTip) as string;
  if (newTip === oldTip) refuse("replaying changed nothing; there is nothing to tidy");

  // ---- verify before any ref moves ----
  state.step = "verifying the replayed history";
  const problem = await verifyReplay(repoDir, runId, { oldTip, newTip, kept: keptInfo });
  if (problem !== null) refuse(`verification failed: ${problem}; nothing was changed`);

  const map: Record<string, string | null> = {};
  for (const c of range) map[c.id] = dropped.some((d) => d.id === c.id) ? null : (replacement.get(c.id) as string);
  const result: TidyDone = { ok: true, dryRun: input.dryRun, repaired: false, base, oldTip, newTip, branch, ref: hidden, map, dropped, kept, warnings };
  if (input.dryRun) return result;

  // ---- commit: one ref transaction, the record at once, then the local ignore, the index, the visibility check ----
  state.step = "moving the branch";
  await atomicRefUpdate(repoDir, { hiddenRef: hidden, branchRef: branch, oldTip, newTip });
  state.moved = true;
  const record: RewriteRecord = { schema_version: 1, run_id: runId, status: "moved", base, oldTip, newTip, branch, ref: hidden, map };
  state.record = record;
  state.step = "writing the record";
  await writeRecord(repoDir, record);
  // Every other run whose commits were renumbered is marked, so it is refused if someone tries to resume it (isTidied). A failed mark is a warning only.
  for (const other of markedOthers) {
    try {
      const file = renumberedMarkerPath(repoDir, other);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, `${JSON.stringify({ by_run_id: runId, at: new Date().toISOString() }, null, 2)}\n`, "utf8");
    } catch (err) {
      warnings.push(`Could not mark run ${other} as renumbered (${err instanceof Error ? err.message : String(err)}); do not resume it.`);
    }
  }
  await finishMove(input, state, record, warnings);
  return { ...result, warnings };
}
