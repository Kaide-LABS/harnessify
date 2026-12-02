// `osa tidy <run-id> [--dry-run] [--yes] [--allow-other-runs] [--repo-dir <path>]` (OSA backlog item 7, step 5): take a FINISHED run's files (runs/<id>/) out of
// that run's local commits, by hand. The work is `tidyRunFiles` (src/osa/run-files.ts); this file only decides what to show and when to ask for --yes.
//
// What counts as "the run's own" (so that --yes is not needed) is decided by `foreignKeptCommits` in src/osa/run-files.ts: a commit the run's turn ledger lists
// in an entry's `commits`, or one on OSA's own-commits list whose message names this run. Human commits and other runs' commits are not.
//
// This path never passes `pipelineReport`: the run is judged by its own result files, and it must not be running. It always works the rewrite out first
// (a dry run), shows what would be dropped and kept, and only then rewrites: at once when every kept commit is OSA's own, otherwise only with --yes.
//
// Exit codes (no new ones): 0 done or dry run; 2 (USAGE) bad arguments, or --yes is needed and was not given; 3 (PREFLIGHT_FAILED) the tidy was refused
// and nothing was changed; 23 (STAGE_FAILED) the branch was rewritten but a later step failed (running the command again finishes it).

import { access, readFile } from "node:fs/promises";
import { ExitCode } from "../domain/errors.ts";
import { foreignKeptCommits, hiddenRunRef, historyRewritePath, tidyRunFiles } from "../osa/run-files.ts";
import type { TidyCommit, TidyDone, TidyResult } from "../osa/run-files.ts";
import { osaDir } from "../util/paths.ts";

export interface TidyCommandOptions {
  readonly runId: string;
  readonly repoDir: string;
  /** Show what would change and stop. */
  readonly dryRun: boolean;
  /** Confirms a rewrite that renumbers commits that are not this run's own (human commits, other runs). */
  readonly yes: boolean;
  /** Let the range hold commits of another run that has not finished (they get new ids, so that run can no longer be resumed). */
  readonly allowOtherRuns: boolean;
}

const MAX_LISTED = 20;
const short = (oid: string): string => oid.slice(0, 12);

const MIRROR_NOTE = "Note: `git push --mirror` would publish refs/osa/runs/* and bring the run files back into the remote; push the branch by name instead.";

function listed(title: string, commits: readonly TidyCommit[], newIds?: Readonly<Record<string, string | null>>): string[] {
  const lines = [title];
  for (const c of commits.slice(0, MAX_LISTED)) {
    const to = newIds?.[c.id];
    lines.push(`    ${short(c.id)}${to !== undefined && to !== null ? ` -> ${short(to)}` : ""}  ${c.subject}`);
  }
  if (commits.length > MAX_LISTED) lines.push(`    ... and ${String(commits.length - MAX_LISTED)} more`);
  return lines;
}

function plural(n: number): string {
  return `${String(n)} commit${n === 1 ? "" : "s"}`;
}

function render(done: TidyDone, runId: string, repoDir: string): string {
  const lines = [`osa tidy ${runId} -- ${done.dryRun ? "DRY RUN (nothing was changed)" : done.repaired ? "finished an earlier, half-done tidy" : "tidied"}`, ""];
  lines.push(`  branch: ${done.branch}`);
  lines.push(...listed(`  ${done.dryRun ? "would drop" : "dropped"} ${plural(done.dropped.length)} that only held run files:`, done.dropped));
  lines.push(...listed(`  ${done.dryRun ? "would keep" : "kept"} ${plural(done.kept.length)}${done.dryRun ? " (with new ids)" : " (new ids shown)"}:`, done.kept, done.map));
  lines.push(`  original history ${done.dryRun ? "would be kept" : "is kept"} at: ${hiddenRunRef(runId)} (old tip ${short(done.oldTip)}, new tip ${short(done.newTip)})`);
  lines.push(`  record: ${done.dryRun ? `${historyRewritePath(repoDir, runId)} (would be written)` : historyRewritePath(repoDir, runId)}`);
  if (!done.dryRun) lines.push(`  the files stay on disk in runs/${runId}/ and git now ignores them locally (.git/info/exclude)`);
  for (const w of done.warnings) lines.push(`  WARNING: ${w}`);
  lines.push("", MIRROR_NOTE);
  return `${lines.join("\n")}\n`;
}

/** What the person is told when a refusal names the programmatic switch: the flag is spelled the way the command line spells it. */
const forCli = (reason: string): string => reason.replace(/\(allowOtherRuns\)/g, "(--allow-other-runs)");

/** True when an earlier tidy moved the branch but did not finish (its record says "moved"): the next call only repairs, and needs no preview. */
async function isHalfDone(repoDir: string, runId: string): Promise<boolean> {
  try {
    return (JSON.parse(await readFile(historyRewritePath(repoDir, runId), "utf8")) as { status?: unknown }).status === "moved";
  } catch {
    return false;
  }
}

async function folderExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** Runs `osa tidy`. Returns the text for stdout and the exit code; never throws for a modelled condition. */
export async function runTidyCommand(opts: TidyCommandOptions): Promise<{ text: string; exitCode: number }> {
  const { repoDir, runId } = opts;
  const base = { repoDir, runId, allowOtherRuns: opts.allowOtherRuns };

  // Every run has a folder under .osa/runs. Without one this is most likely a goal typed without quotes (`osa tidy up`), not a run.
  if (!(await folderExists(`${osaDir(repoDir)}/runs/${runId}`))) {
    return { text: `osa tidy ${runId} -- NOT TIDIED (nothing was changed): no run named ${runId} in this repository (${repoDir}); did you mean a goal? quote it: osa "tidy up ..."\n`, exitCode: ExitCode.PREFLIGHT_FAILED };
  }

  if (!opts.dryRun && (await isHalfDone(repoDir, runId))) {
    const repaired = await tidyRunFiles({ ...base, dryRun: false });
    return repaired.ok ? { text: render(repaired, runId, repoDir), exitCode: ExitCode.OK } : failure(repaired, runId);
  }

  const preview = await tidyRunFiles({ ...base, dryRun: true });
  if (!preview.ok) return failure(preview, runId);
  if (opts.dryRun) return { text: render(preview, runId, repoDir), exitCode: ExitCode.OK };

  const foreign = await foreignKeptCommits(repoDir, runId, preview.kept);
  const renumbersOthers = preview.warnings.some((w) => /renumbered/.test(w));
  if (!opts.yes && (foreign.length > 0 || renumbersOthers)) {
    const why = [
      `osa tidy ${runId} -- NOT DONE: it needs --yes (nothing was changed)`,
      "",
      `  Rewriting gives new ids to ${plural(foreign.length)} that OSA cannot show are this run's own (your own commits, or another run's):`,
      ...listed("", foreign).slice(1),
      ...preview.warnings.map((w) => `  WARNING: ${w}`),
      "",
      "  The original commits stay under " + hiddenRunRef(runId) + ", but the branch will point at the new ones. Check with --dry-run, then run again with --yes.",
    ];
    return { text: `${why.join("\n")}\n`, exitCode: ExitCode.USAGE };
  }

  // Bound to the tip that was just shown: a commit that lands in between is refused, never swept into the rewrite.
  const done = await tidyRunFiles({ ...base, dryRun: false, expectedOldTip: preview.oldTip });
  return done.ok ? { text: render(done, runId, repoDir), exitCode: ExitCode.OK } : failure(done, runId);
}

function failure(result: Extract<TidyResult, { readonly ok: false }>, runId: string): { text: string; exitCode: number } {
  if (result.partial === true) {
    return { text: `osa tidy ${runId} -- PARTLY DONE: ${forCli(result.reason)}\n  Run \`osa tidy ${runId}\` again to finish.\n`, exitCode: ExitCode.STAGE_FAILED };
  }
  return { text: `osa tidy ${runId} -- NOT TIDIED (nothing was changed): ${forCli(result.reason)}\n`, exitCode: ExitCode.PREFLIGHT_FAILED };
}
