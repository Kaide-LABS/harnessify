// OSA backlog item 7, step 4: the end-of-run hook (`history.runFiles` = "tidy") and the refusal of a tidied run at every carry-on entry point.
// In-process fake providers and a fake build that commits its own work, in real temp git repositories.

import assert from "node:assert/strict";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { OsaConfig } from "../domain/osa-config.ts";
import { UsageError } from "../domain/errors.ts";
import { MinIntervalLimiter } from "../research/net/http.ts";
import { NoopTrimmer } from "../trim/trimmer.ts";
import { runProcess } from "../util/exec.ts";
import { recordOwnCommit } from "../verify/own-commits.ts";
import { MemoryEventSink } from "./events.ts";
import { fakeModel, researchFetch, samplePrd, tempGitRepo } from "./fixtures.test.ts";
import { runOsaCommand } from "./pipeline.ts";
import type { OsaCommandOptions, OsaDeps } from "./pipeline.ts";
import { planBuildResume } from "./build-resume.ts";
import { hiddenRunRef, historyRewritePath, isTidied, tidiedRunMessage, tidyRunFiles } from "./run-files.ts";

const RUN_ID = "77777777-7777-4777-8777-777777777777";

async function git(dir: string, args: readonly string[]): Promise<string> {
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

/** A build that succeeds without a provider and commits what it writes, as a real executor turn does. `during` runs inside the first dispatch. */
function committingBuild(repoDir: string, during?: () => Promise<void>): NonNullable<OsaDeps["drive"]> {
  return {
    runDispatchFn: (async (rc: { spec_path: string; phase: number; is_final_phase: boolean }) => {
      if (rc.phase === 1 && during !== undefined) await during();
      const dir = rc.spec_path.slice(0, rc.spec_path.lastIndexOf("/") + 1);
      await mkdir(`${repoDir}/${dir}`, { recursive: true });
      await writeFile(`${repoDir}/work-phase${String(rc.phase)}.txt`, `phase ${String(rc.phase)} done\n`, "utf8");
      await writeFile(rc.is_final_phase ? `${repoDir}/BUILD_COMPLETE.md` : `${repoDir}/${dir}PHASE_${String(rc.phase + 1)}_SPEC.md`, "x\n", "utf8");
      await git(repoDir, ["add", "-A"]);
      await git(repoDir, ["commit", "-q", "-m", `phase ${String(rc.phase)} work (OSA run ${RUN_ID})`]);
      // As the real build does: OSA's own commit list (a real executor turn is also in the turn ledger).
      await recordOwnCommit(repoDir, (await git(repoDir, ["rev-parse", "HEAD"])).trim());
      return { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };
    }) as never,
  };
}

function depsFor(events: MemoryEventSink, drive: NonNullable<OsaDeps["drive"]>, runFiles: "keep" | "tidy" | undefined): OsaDeps {
  return {
    events,
    io: { show: () => undefined, choose: () => Promise.resolve("cancel" as const), edit: () => Promise.resolve() },
    interactive: false,
    runId: RUN_ID,
    config: OsaConfig.parse(runFiles === undefined ? {} : { history: { runFiles } }),
    textCall: fakeModel({ prd: samplePrd({ risky: false }) }).call,
    research: { http: { fetchFn: researchFetch, sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
    trimmer: { trimmer: new NoopTrimmer("noop in tests"), note: null },
    drive,
  };
}

const OPTS = (repoDir: string, over: Partial<OsaCommandOptions> = {}): OsaCommandOptions => ({ prompt: "make me a word counter", files: [], repoDir, yes: true, json: false, build: true, ...over });

/** Every path of every commit reachable from HEAD that sits under runs/<RUN_ID>/. */
async function runPathsInHistory(repoDir: string): Promise<string[]> {
  const found = new Set<string>();
  for (const id of (await git(repoDir, ["rev-list", "HEAD"])).split("\n").filter((l) => l !== "")) {
    for (const p of (await git(repoDir, ["ls-tree", "-r", "--name-only", id, "--", `runs/${RUN_ID}`])).split("\n").filter((l) => l !== "")) found.add(p);
  }
  return [...found];
}

/** `git status` without .osa: the fixture repositories track their .osa folder, a real project git-ignores it. */
const dirtyOutsideOsa = async (repoDir: string): Promise<string> => (await git(repoDir, ["status", "--porcelain", "-uall", "--", ":(top)", ":(exclude,top).osa"])).trim();

const subjects = async (repoDir: string): Promise<string[]> => (await git(repoDir, ["log", "--format=%s", "HEAD"])).split("\n").filter((l) => l !== "");

test("history.runFiles keep (the default): the history is what it always was, with no tidy event, no hidden ref and no record", async () => {
  const baseline: string[][] = [];
  for (const setting of [undefined, "keep"] as const) {
    const repoDir = await tempGitRepo();
    const events = new MemoryEventSink(RUN_ID);
    const report = await runOsaCommand(OPTS(repoDir), depsFor(events, committingBuild(repoDir), setting));
    assert.equal(report.ok, true, JSON.stringify(report.problems));
    assert.ok((await runPathsInHistory(repoDir)).length > 0, "runs/<id>/ is in the commits");
    const log = await subjects(repoDir);
    assert.ok(log.includes(`chore: lock baby PRD for OSA run ${RUN_ID}`));
    assert.ok(log.includes(`chore: run summary for OSA run ${RUN_ID}`));
    assert.ok(!events.names().some((n) => n.startsWith("run_files_")), "no tidy event");
    assert.equal((await git(repoDir, ["for-each-ref", "refs/osa"])).trim(), "", "no hidden ref");
    assert.equal(await exists(historyRewritePath(repoDir, RUN_ID)), false);
    assert.ok(!report.warnings.some((w) => /tidy|tidied/i.test(w)));
    baseline.push(events.names());
  }
  assert.deepEqual(baseline[1], baseline[0], "an absent history key and an explicit keep emit exactly the same events");
});

test("history.runFiles tidy: after a successful run no commit holds runs/<id>/, the hidden ref keeps the original tip, the files stay on disk and are ignored; the tidied run is then refused at carry-on", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand(OPTS(repoDir), depsFor(events, committingBuild(repoDir), "tidy"));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.stage, "done");
  assert.deepEqual(report.problems, []);

  assert.deepEqual(await runPathsInHistory(repoDir), [], "no commit of the branch holds runs/<id>/");
  const hidden = (await git(repoDir, ["rev-parse", hiddenRunRef(RUN_ID)])).trim();
  assert.ok((await git(repoDir, ["ls-tree", "-r", "--name-only", hidden, "--", `runs/${RUN_ID}`])).includes(`runs/${RUN_ID}/`), "the original tip still holds the run files");
  assert.match(await git(repoDir, ["log", "--format=%s", hidden]), /chore: run summary for OSA run/, "the original chore commits are kept under the hidden ref");
  assert.ok(!(await subjects(repoDir)).some((s) => s.startsWith("chore: lock baby PRD")), "the chore commits that only held run files are gone from the branch");
  assert.ok((await subjects(repoDir)).includes(`phase 1 work (OSA run ${RUN_ID})`), "the build's own commits stay");

  const record = JSON.parse(await readFile(historyRewritePath(repoDir, RUN_ID), "utf8")) as { status: string; oldTip: string };
  assert.equal(record.status, "complete");
  assert.equal(record.oldTip, hidden);
  assert.equal(await exists(`${repoDir}/${report.summary_path as string}`), true, "the summary is still on disk");
  assert.equal(await exists(`${repoDir}/runs/${RUN_ID}/prd.lock.json`) || (await exists(`${repoDir}/runs/${RUN_ID}`)), true);
  assert.equal(await dirtyOutsideOsa(repoDir), "", "git status is clean");
  assert.match(await git(repoDir, ["check-ignore", "-v", `runs/${RUN_ID}/summary.md`]).catch(() => ""), /exclude/);

  const done = events.events.filter((e) => e.event === "run_files_tidied");
  assert.equal(done.length, 1);
  assert.equal(done[0]?.data["ref"], hiddenRunRef(RUN_ID));
  assert.ok(!events.names().includes("run_files_tidy_skipped"));
  assert.equal(OsaConfig.parse({}).memory.enabled, true, "this test runs with project memory on");
  assert.ok(events.names().includes("memory_written"), "the run wrote its project memory");
  assert.ok(events.names().indexOf("run_files_tidied") > events.names().lastIndexOf("memory_written"), "the tidy comes after the memory write");
  assert.ok(report.warnings.some((w) => w.includes(hiddenRunRef(RUN_ID)) && /rewritten/i.test(w)), "the report says HEAD was rewritten and names the hidden ref");
  assert.match(await readFile(`${repoDir}/${report.summary_path as string}`, "utf8"), /rewritten[\s\S]*refs\/osa\/runs\//, "so does the summary");

  // The same tidied run is refused when it is carried on (fromSpec, resumeBuild), before anything is committed, and the refusal changes nothing.
  assert.equal(await isTidied(repoDir, RUN_ID), true);
  const head = (await git(repoDir, ["rev-parse", "HEAD"])).trim();
  const refs = await git(repoDir, ["for-each-ref"]);
  for (const carry of [{ fromDraft: true, fromSpec: true }, { fromDraft: true, fromSpec: true, resumeBuild: true }] as const) {
    const carryEvents = new MemoryEventSink(RUN_ID);
    await assert.rejects(() => runOsaCommand(OPTS(repoDir, carry), depsFor(carryEvents, committingBuild(repoDir), "tidy")), (err: unknown) => err instanceof UsageError && /was tidied/.test(err.message) && err.message.includes(hiddenRunRef(RUN_ID)));
    assert.ok(!carryEvents.names().includes("prd_locked"), "nothing started");
  }
  assert.equal((await git(repoDir, ["rev-parse", "HEAD"])).trim(), head);
  assert.equal(await git(repoDir, ["for-each-ref"]), refs);
  assert.equal(await dirtyOutsideOsa(repoDir), "");
});

test("a tidy that is refused (a commit of the run is on a remote-tracking ref) is only a warning: the run stays ok and the history is untouched", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const pushed = committingBuild(repoDir, async () => {
    await git(repoDir, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
  });
  const report = await runOsaCommand(OPTS(repoDir), depsFor(events, pushed, "tidy"));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.exit_code, 0);
  assert.equal(report.stage, "done");
  assert.ok(report.warnings.some((w) => /already pushed/.test(w) && /history\.runFiles/.test(w)), JSON.stringify(report.warnings));

  assert.ok((await runPathsInHistory(repoDir)).length > 0, "runs/<id>/ is still in the commits");
  assert.equal((await git(repoDir, ["for-each-ref", "refs/osa"])).trim(), "", "no hidden ref");
  assert.equal(await exists(historyRewritePath(repoDir, RUN_ID)), false);
  const skipped = events.events.filter((e) => e.event === "run_files_tidy_skipped");
  assert.equal(skipped.length, 1);
  assert.match(String(skipped[0]?.data["reason"]), /already pushed/);
  assert.ok(!events.names().includes("run_files_tidied"));
});

test("a tidy that cannot start (an unreadable record already sits where it would be written) is a warning too: the run stays ok", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  // A directory where the record belongs makes tidy refuse ("exists but cannot be read"); like any refusal it only becomes a warning.
  const build = committingBuild(repoDir, async () => {
    await mkdir(historyRewritePath(repoDir, RUN_ID), { recursive: true });
  });
  const report = await runOsaCommand(OPTS(repoDir), depsFor(events, build, "tidy"));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.ok(report.warnings.some((w) => /history\.runFiles/.test(w)), JSON.stringify(report.warnings));
  assert.ok(events.names().includes("run_files_tidy_skipped"));
});

test("a run that stopped before the end is never tidied, even with tidy switched on", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const failing: NonNullable<OsaDeps["drive"]> = { runDispatchFn: (async () => ({ ok: false, exitCode: 1, turns: [], halt: null, problems: ["stopped for the test"], warnings: [] })) as never };
  const report = await runOsaCommand(OPTS(repoDir), depsFor(events, failing, "tidy"));
  assert.equal(report.ok, false);
  assert.ok(!events.names().some((n) => n.startsWith("run_files_")));
  assert.equal((await git(repoDir, ["for-each-ref", "refs/osa"])).trim(), "");
  assert.ok((await runPathsInHistory(repoDir)).length > 0);
});

test("isTidied: false for a fresh run, true when the record exists (any status) or the hidden ref exists, and a bad run id is never tidied", async () => {
  const repoDir = await tempGitRepo();
  assert.equal(await isTidied(repoDir, RUN_ID), false);
  assert.equal(await isTidied(repoDir, "../escape"), false);
  assert.equal(await isTidied("/nonexistent-osa-dir-for-test", RUN_ID), false);
  await git(repoDir, ["update-ref", hiddenRunRef(RUN_ID), "HEAD"]);
  assert.equal(await isTidied(repoDir, RUN_ID), true, "the hidden ref alone");
  await git(repoDir, ["update-ref", "-d", hiddenRunRef(RUN_ID)]);
  assert.equal(await isTidied(repoDir, RUN_ID), false);
  for (const status of ["moved", "complete"]) {
    await mkdir(`${repoDir}/.osa/runs/${RUN_ID}`, { recursive: true });
    await writeFile(historyRewritePath(repoDir, RUN_ID), JSON.stringify({ status }), "utf8");
    assert.equal(await isTidied(repoDir, RUN_ID), true, `the record alone, status ${status}`);
  }
  await writeFile(historyRewritePath(repoDir, RUN_ID), "not even json", "utf8");
  assert.equal(await isTidied(repoDir, RUN_ID), true, "an unreadable record still means tidied: it is refused, never resumed");
  assert.match(tidiedRunMessage(RUN_ID), new RegExp(`tidied.*refs/osa/runs/${RUN_ID}.*start a new run`));
});

test("planBuildResume refuses a tidied run with the clear message, before it reads any history", async () => {
  const repoDir = await tempGitRepo();
  await git(repoDir, ["update-ref", hiddenRunRef(RUN_ID), "HEAD"]);
  const plan = await planBuildResume({ repoDir, runId: RUN_ID, totalPhases: 2, specPath: `runs/${RUN_ID}/spec/PHASE_1_SPEC.md` });
  assert.equal(plan.kind, "refused");
  assert.match(plan.kind === "refused" ? plan.reason : "", /tidied/);
  assert.match(plan.kind === "refused" ? plan.reason : "", new RegExp(`refs/osa/runs/${RUN_ID}`));
});

test("an un-tidied run still resumes from its saved spec, and is tidied when that resumed run finishes", async () => {
  const repoDir = await tempGitRepo();
  const first = await runOsaCommand(OPTS(repoDir, { build: false, stopAfterSpec: true }), depsFor(new MemoryEventSink(RUN_ID), committingBuild(repoDir), "tidy"));
  assert.equal(first.ok, true, JSON.stringify(first.problems));
  assert.equal(await isTidied(repoDir, RUN_ID), false, "a run that stopped at its spec is not tidied");
  assert.ok((await runPathsInHistory(repoDir)).length > 0);

  const events = new MemoryEventSink(RUN_ID);
  const carried = await runOsaCommand(OPTS(repoDir, { fromDraft: true, fromSpec: true }), depsFor(events, committingBuild(repoDir), "tidy"));
  assert.equal(carried.ok, true, JSON.stringify(carried.problems));
  assert.ok(events.names().includes("run_resumed"));
  assert.ok(events.names().includes("run_files_tidied"), JSON.stringify(carried.warnings));
  assert.deepEqual(await runPathsInHistory(repoDir), []);
});

test("a human commit inside the run's range is never renumbered by the hook: the tidy is skipped with a warning that points to osa tidy --yes, and the history is untouched", async () => {
  const repoDir = await tempGitRepo();
  const events = new MemoryEventSink(RUN_ID);
  const withHuman = committingBuild(repoDir, async () => {
    // Someone commits their own work between OSA's commits (a pause and a carry-on look like this).
    await writeFile(`${repoDir}/human-notes.txt`, "mine\n", "utf8");
    await git(repoDir, ["add", "human-notes.txt"]);
    await git(repoDir, ["commit", "-q", "-m", "human: my own edit"]);
  });
  const report = await runOsaCommand(OPTS(repoDir), depsFor(events, withHuman, "tidy"));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.ok(report.warnings.some((w) => /osa tidy/.test(w) && /--yes/.test(w) && /human: my own edit/.test(w)), JSON.stringify(report.warnings));
  assert.ok((await runPathsInHistory(repoDir)).length > 0, "runs/<id>/ is still in the commits");
  assert.ok((await subjects(repoDir)).includes("human: my own edit"));
  assert.equal((await git(repoDir, ["for-each-ref", "refs/osa"])).trim(), "", "no hidden ref");
  assert.equal(await exists(historyRewritePath(repoDir, RUN_ID)), false);
  const skipped = events.events.filter((e) => e.event === "run_files_tidy_skipped");
  assert.equal(skipped.length, 1);
  assert.match(String(skipped[0]?.data["reason"]), /not this run's own/);
  assert.ok(!events.names().includes("run_files_tidied"));
});

test("a run that stopped at its spec (stopAfterSpec, ok: true at stage spec) is not a finished run: osa tidy's file-decided check refuses it", async () => {
  const repoDir = await tempGitRepo();
  const report = await runOsaCommand(OPTS(repoDir, { build: false, stopAfterSpec: true }), depsFor(new MemoryEventSink(RUN_ID), committingBuild(repoDir), undefined));
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.stage, "spec");
  // The result file the MCP and CLI wrappers write for it: ok, but only as far as the spec.
  await writeFile(`${repoDir}/.osa/runs/${RUN_ID}/mcp-result.json`, JSON.stringify({ finished_at: "2026-12-02T10:00:00.000Z", report, error: null, cancelled: false }), "utf8");
  const head = (await git(repoDir, ["rev-parse", "HEAD"])).trim();
  const result = await tidyRunFiles({ repoDir, runId: RUN_ID, dryRun: false, allowOtherRuns: false });
  assert.equal(result.ok, false);
  assert.match(result.ok ? "" : result.reason, /stage "spec"/);
  assert.equal((await git(repoDir, ["rev-parse", "HEAD"])).trim(), head);
  assert.equal((await git(repoDir, ["for-each-ref", "refs/osa"])).trim(), "");
});
