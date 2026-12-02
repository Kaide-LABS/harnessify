// OSA backlog item 7, step 5: `osa tidy <run-id> [--dry-run] [--yes] [--allow-other-runs]`. Parsing and routing (a quoted goal that begins with "tidy" is
// still a goal), and the command itself against real temp git repositories.

import { test } from "node:test";
import assert from "node:assert/strict";
import { access, appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ExitCode, UsageError } from "../domain/errors.ts";
import { runProcess } from "../util/exec.ts";
import { tempGitRepo } from "../osa/fixtures.test.ts";
import { hiddenRunRef, historyRewritePath } from "../osa/run-files.ts";
import { isHarnessifyCommand } from "./harnessify/index.ts";
import { main, parseArgs } from "./main.ts";
import { runTidyCommand } from "./tidy-cmd.ts";

const RUN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const NODE = ["node", "osa"];

async function g(dir: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 120_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function commit(dir: string, files: Readonly<Record<string, string>>, message: string): Promise<string> {
  for (const [rel, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, rel)), { recursive: true });
    await writeFile(join(dir, rel), content, "utf8");
  }
  await g(dir, ["add", "-A", "--", ":(top)", ":(exclude,top).osa"]);
  await g(dir, ["commit", "--quiet", "-m", message]);
  return (await g(dir, ["rev-parse", "HEAD"])).trim();
}

async function markFinished(dir: string, runId: string, ok = true): Promise<void> {
  const file = join(dir, ".osa", "runs", runId, "mcp-result.json");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ finished_at: "2026-12-02T10:00:00.000Z", report: { ok }, error: null, cancelled: false }), "utf8");
}

/** A finished run: its chore commits, and one commit of its own (a build commit) that also touches a file outside the run folder. */
async function finishedRun(): Promise<{ dir: string; build: string; tip: string }> {
  const dir = await tempGitRepo("osa-tidy-cmd-");
  await g(dir, ["config", "core.autocrlf", "false"]);
  await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
  await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
  const build = await commit(dir, { "src/b.txt": "b\n", [`runs/${RUN}/spec/x.md`]: "spec\n" }, "feat: b with its spec");
  const tip = await commit(dir, { [`runs/${RUN}/summary.md`]: "summary\n" }, `chore: run summary for OSA run ${RUN}`);
  await markFinished(dir, RUN);
  return { dir, build, tip };
}

const opts = (dir: string, over: Partial<Parameters<typeof runTidyCommand>[0]> = {}): Parameters<typeof runTidyCommand>[0] => ({ runId: RUN, repoDir: dir, dryRun: false, yes: false, allowOtherRuns: false, ...over });
const head = async (dir: string): Promise<string> => (await g(dir, ["rev-parse", "HEAD"])).trim();
const refs = async (dir: string): Promise<string> => g(dir, ["for-each-ref"]);

// ---- parsing and routing ----------------------------------------------------------------------------------------------------------

test("osa tidy parses its run id and flags", () => {
  const plain = parseArgs([...NODE, "tidy", RUN]);
  assert.equal(plain.kind, "tidy");
  if (plain.kind !== "tidy") return;
  assert.deepEqual([plain.runId, plain.dryRun, plain.yes, plain.allowOtherRuns], [RUN, false, false, false]);
  const all = parseArgs([...NODE, "tidy", RUN, "--dry-run", "--yes", "--allow-other-runs", "--repo-dir", "somewhere"]);
  assert.equal(all.kind, "tidy");
  if (all.kind !== "tidy") return;
  assert.deepEqual([all.dryRun, all.yes, all.allowOtherRuns], [true, true, true]);
  assert.match(all.repoDir, /somewhere$/);
  assert.equal((parseArgs([...NODE, "tidy", RUN, "-y"]) as { yes: boolean }).yes, true);
});

test("osa tidy: a missing, unsafe or misplaced run id, an unknown flag and a missing --repo-dir value are usage errors", () => {
  const usage = (...args: string[]): void => assert.throws(() => parseArgs([...NODE, ...args]), UsageError, args.join(" "));
  usage("tidy");
  usage("tidy", "--dry-run");
  usage("tidy", "--yes", RUN);
  usage("tidy", "bad/id");
  usage("tidy", "..", "--yes");
  usage("tidy", RUN, "--nope");
  usage("tidy", RUN, "--repo-dir");
  usage("tidy", RUN, "--pipeline-report");
});

test("a quoted goal that begins with tidy is still a goal; so is an unquoted multi-word one", () => {
  for (const argv of [["tidy up my repo"], ["tidy", "up", "my", "repo"], ["tidy up my repo", "--yes"], ["tidy", "up", "my", "repo", "--yes"], ["tidy the readme", "--repo-dir", "x"]]) {
    const parsed = parseArgs([...NODE, ...argv]);
    assert.equal(parsed.kind, "osa", argv.join(" | "));
    if (parsed.kind === "osa") assert.match(parsed.prompt, /^tidy /);
  }
  assert.equal(isHarnessifyCommand(["tidy", RUN]), false, "tidy is not one of the run-watching verbs");
  assert.equal(isHarnessifyCommand(["tidy up my repo"]), false);
  // The verbs keep their routing: a goal that begins with a verb word, quoted, is a goal; the verb with a run id is not.
  assert.equal(parseArgs([...NODE, "status of my repo"]).kind, "osa");
  assert.equal(isHarnessifyCommand(["status", RUN]), true);
});

test("the help text lists osa tidy and the --tidy-run-files flags", async () => {
  const help = await runProcess({ command: process.execPath, args: [fileURLToPath(new URL("./main.ts", import.meta.url)), "--help"], cwd: process.cwd(), timeoutMs: 60_000 });
  assert.equal(help.exitCode, 0);
  assert.match(help.stdout, /osa tidy <run-id> \[--dry-run\] \[--yes\] \[--allow-other-runs\]/);
  assert.match(help.stdout, /--tidy-run-files/);
});

test("main: a bad run id is a usage error (exit 2) and nothing runs", async () => {
  assert.equal(await main([...NODE, "tidy", "bad/id"]), ExitCode.USAGE);
  assert.equal(await main([...NODE, "tidy"]), ExitCode.USAGE);
});

// ---- the command -------------------------------------------------------------------------------------------------------------------

test("--dry-run prints what would be dropped and kept, and changes nothing", async () => {
  const { dir } = await finishedRun();
  const before = { head: await head(dir), refs: await refs(dir) };
  const r = await runTidyCommand(opts(dir, { dryRun: true }));
  assert.equal(r.exitCode, ExitCode.OK, r.text);
  assert.match(r.text, /dry run/i);
  assert.match(r.text, /would drop 2 commit/);
  assert.match(r.text, /chore: lock baby PRD/);
  assert.match(r.text, /would keep 1 commit/);
  assert.match(r.text, /feat: b with its spec/);
  assert.match(r.text, new RegExp(`refs/osa/runs/${RUN}`));
  assert.equal(await head(dir), before.head);
  assert.equal(await refs(dir), before.refs);
  assert.equal(await exists(historyRewritePath(dir, RUN)), false);
});

test("a refused tidy exits non-zero with the reason and changes nothing (the run has not finished)", async () => {
  const { dir } = await finishedRun();
  await markFinished(dir, RUN, false);
  const before = { head: await head(dir), refs: await refs(dir) };
  const r = await runTidyCommand(opts(dir, { yes: true }));
  assert.equal(r.exitCode, ExitCode.PREFLIGHT_FAILED);
  assert.match(r.text, /not tidied|refused|has not finished/i);
  assert.match(r.text, /has not finished successfully/);
  assert.equal(await head(dir), before.head);
  assert.equal(await refs(dir), before.refs);
  const unknown = await runTidyCommand(opts(dir, { runId: "99999999-9999-4999-8999-999999999999", yes: true }));
  assert.equal(unknown.exitCode, ExitCode.PREFLIGHT_FAILED);
  assert.match(unknown.text, /no run named 99999999-9999-4999-8999-999999999999 in this repository/);
});

test("commits that are not the run's own need --yes: without it the command shows them, exits 2 and changes nothing; with it the history is rewritten", async () => {
  const { dir } = await finishedRun();
  const before = { head: await head(dir), refs: await refs(dir) };
  const needs = await runTidyCommand(opts(dir));
  assert.equal(needs.exitCode, ExitCode.USAGE, needs.text);
  assert.match(needs.text, /--yes/);
  assert.match(needs.text, /feat: b with its spec/);
  assert.equal(await head(dir), before.head);
  assert.equal(await refs(dir), before.refs);

  const done = await runTidyCommand(opts(dir, { yes: true }));
  assert.equal(done.exitCode, ExitCode.OK, done.text);
  assert.match(done.text, new RegExp(`refs/osa/runs/${RUN}`));
  assert.ok(done.text.includes(historyRewritePath(dir, RUN)), "the record path is printed");
  assert.match(done.text, /git push --mirror/);
  assert.notEqual(await head(dir), before.head);
  assert.equal((await g(dir, ["rev-parse", hiddenRunRef(RUN)])).trim(), before.head, "the original tip is kept");
  assert.equal((await g(dir, ["ls-tree", "-r", "--name-only", "HEAD", "--", `runs/${RUN}`])).trim(), "");
  assert.equal(JSON.parse(await readFile(historyRewritePath(dir, RUN), "utf8")).status, "complete");
  assert.equal(await exists(join(dir, "runs", RUN, "summary.md")), true, "the files stay on disk");

  const again = await runTidyCommand(opts(dir, { yes: true }));
  assert.equal(again.exitCode, ExitCode.PREFLIGHT_FAILED);
  assert.match(again.text, /already tidied/);
});

/** The turn ledger as far as `osa tidy` reads it: each entry's commits[] are the commits that turn made; head_before is only where it started. */
async function writeLedger(dir: string, entries: readonly Record<string, unknown>[]): Promise<void> {
  await mkdir(join(dir, ".osa", "runs", RUN), { recursive: true });
  await writeFile(join(dir, ".osa", "runs", RUN, "build-turns.json"), JSON.stringify({ schema_version: 1, osa_run_id: RUN, entries }), "utf8");
}

test("when every kept commit is OSA's own (in the run's ledger commits), --yes is not needed", async () => {
  const { dir, build } = await finishedRun();
  await writeLedger(dir, [{ head_before: "a".repeat(40), commits: [build] }]);
  const r = await runTidyCommand(opts(dir));
  assert.equal(r.exitCode, ExitCode.OK, r.text);
  assert.equal((await g(dir, ["rev-parse", "--verify", hiddenRunRef(RUN)])).trim().length, 40);
});

test("another unfinished run in the range is refused, names the flag, and is rewritten only with --allow-other-runs and --yes", async () => {
  const { dir } = await finishedRun();
  await commit(dir, { [`runs/${OTHER}/prd.md`]: "other\n" }, `chore: lock baby PRD for OSA run ${OTHER}`);
  await commit(dir, { [`runs/${RUN}/final.md`]: "final\n" }, `chore: run summary again for OSA run ${RUN}`);
  const before = await head(dir);
  const refused = await runTidyCommand(opts(dir, { yes: true }));
  assert.equal(refused.exitCode, ExitCode.PREFLIGHT_FAILED);
  assert.match(refused.text, new RegExp(OTHER));
  assert.match(refused.text, /--allow-other-runs/);
  assert.equal(await head(dir), before);

  const needsYes = await runTidyCommand(opts(dir, { allowOtherRuns: true }));
  assert.equal(needsYes.exitCode, ExitCode.USAGE, needsYes.text);
  assert.equal(await head(dir), before);

  const done = await runTidyCommand(opts(dir, { allowOtherRuns: true, yes: true }));
  assert.equal(done.exitCode, ExitCode.OK, done.text);
  assert.match(done.text, new RegExp(`renumbered`));
  assert.notEqual(await head(dir), before);
});

test("a human commit that merely became a turn's head_before is not the run's own: --yes is still needed", async () => {
  const { dir, build } = await finishedRun();
  const human = await commit(dir, { "src/human.txt": "mine\n" }, "human: my own edit");
  await commit(dir, { [`runs/${RUN}/late.md`]: "late\n" }, `chore: late note for OSA run ${RUN}`);
  // The ledger names the human commit as where a turn started and as where it ended, and lists only the build commit as the turn's own.
  await writeLedger(dir, [{ head_before: human, head_after: human, reconcile_from: human, commits: [build] }]);
  const before = await head(dir);
  const r = await runTidyCommand(opts(dir));
  assert.equal(r.exitCode, ExitCode.USAGE, r.text);
  assert.match(r.text, /human: my own edit/);
  assert.equal(await head(dir), before);
  assert.equal((await runTidyCommand(opts(dir, { yes: true }))).exitCode, ExitCode.OK);
});

test("OSA's own-commits list only counts for this run: another finished run's chore commits in the range need --yes", async () => {
  const { dir, build } = await finishedRun();
  await writeLedger(dir, [{ head_before: "a".repeat(40), commits: [build] }]);
  const otherChore = await commit(dir, { [`runs/${OTHER}/summary.md`]: "other summary\n" }, `chore: run summary for OSA run ${OTHER}`);
  await commit(dir, { [`runs/${RUN}/final.md`]: "final\n" }, `chore: late note for OSA run ${RUN}`);
  await markFinished(dir, OTHER);
  await appendFile(join(dir, ".osa", "own-commits.jsonl"), `${JSON.stringify({ oid: otherChore, at: "t" })}\n`, "utf8");
  const before = await head(dir);
  const r = await runTidyCommand(opts(dir));
  assert.equal(r.exitCode, ExitCode.USAGE, r.text);
  assert.match(r.text, new RegExp(`chore: run summary for OSA run ${OTHER}`));
  assert.equal(await head(dir), before);
});

test("a commit on the own-commits list counts as the run's own only when its message names this run", async () => {
  const { dir, build } = await finishedRun();
  const named = await commit(dir, { "src/c.txt": "c\n" }, `fix: stale marker moved aside for OSA run ${RUN}`);
  const unnamed = await commit(dir, { "src/d.txt": "d\n" }, "fix: something OSA committed without naming the run");
  await writeLedger(dir, [{ head_before: "a".repeat(40), commits: [build] }]);
  await appendFile(join(dir, ".osa", "own-commits.jsonl"), `${JSON.stringify({ oid: named, at: "t" })}\n${JSON.stringify({ oid: unnamed, at: "t" })}\n`, "utf8");
  const r = await runTidyCommand(opts(dir));
  assert.equal(r.exitCode, ExitCode.USAGE, r.text);
  assert.match(r.text, /something OSA committed without naming the run/);
  assert.doesNotMatch(r.text, /stale marker moved aside/);
});

test("osa tidy <word> with a word that is not a run in this repository says so and points at quoting a goal; nothing changes", async () => {
  const { dir } = await finishedRun();
  const before = await head(dir);
  assert.equal(parseArgs([...NODE, "tidy", "up"]).kind, "tidy", "a single word after tidy is the verb, as osa status <word> is");
  const r = await runTidyCommand(opts(dir, { runId: "up", yes: true }));
  assert.equal(r.exitCode, ExitCode.PREFLIGHT_FAILED);
  assert.match(r.text, /no run named up in this repository/);
  assert.match(r.text, /did you mean a goal\? quote it: osa "tidy up \.\.\."/);
  assert.equal(await main([...NODE, "tidy", "up", "--repo-dir", dir]), ExitCode.PREFLIGHT_FAILED);
  assert.equal(await head(dir), before);
});
