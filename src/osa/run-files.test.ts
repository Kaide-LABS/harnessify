// Tests for `tidyRunFiles` (OSA backlog item 7, steps 1 and 2): after a finished run, its local commits are replayed without runs/<id>/, the original
// tip is kept under refs/osa/runs/<id>, and every check that reads old commit ids still works. Every fixture is a real git repository.

import { test } from "node:test";
import assert from "node:assert/strict";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { HandoffRecord } from "../domain/relay.ts";
import { runProcess } from "../util/exec.ts";
import { sha256String } from "../util/hash.ts";
import { verifyContinuation } from "../verify/continuity.ts";
import { blobContentAt, workingTreeChanges } from "../verify/git.ts";
import { tempGitRepo } from "./fixtures.test.ts";
import { historyRewritePath, hiddenRunRef, tidyRunFiles } from "./run-files.ts";
import * as RF from "./run-files.ts";

const RUN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const OTHER2 = "33333333-3333-4333-8333-333333333333";
const GIT_TIMEOUT_MS = 120_000;

async function g(dir: string, args: readonly string[], env?: Record<string, string>): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd: dir, timeoutMs: GIT_TIMEOUT_MS, ...(env !== undefined ? { env: { ...(process.env as Record<string, string>), ...env } } : {}) });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed (exit ${String(result.exitCode)}): ${result.stderr}`);
  return result.stdout;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

let tick = 0;

/** Writes (or, for null, removes) the files and commits them (everything except .osa), with fixed dates and a chosen author. */
async function commit(dir: string, files: Readonly<Record<string, string | null>>, message: string, opts: { author?: string; empty?: boolean; extra?: readonly string[]; pre?: () => Promise<void> } = {}): Promise<string> {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    if (content === null) {
      await rm(abs, { force: true });
    } else {
      await mkdir(dirname(abs), { recursive: true });
      await writeFile(abs, content, "utf8");
    }
  }
  await g(dir, ["add", "-A", "--", ":(top)", ":(exclude,top).osa"]);
  if (opts.pre !== undefined) await opts.pre();
  tick += 1;
  const at = `2026-03-${String(10 + (tick % 15)).padStart(2, "0")}T0${String(tick % 10)}:15:30+0200`;
  const env = { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at, GIT_AUTHOR_NAME: opts.author ?? "osa-test", GIT_AUTHOR_EMAIL: "osa-test@example.com" };
  const args = message.includes("\r")
    ? ["commit", "--quiet", "--cleanup=verbatim", "-F", await writeMessage(dir, message)]
    : ["commit", "--quiet", "-m", message];
  await g(dir, [...(opts.extra ?? []), ...args, ...(opts.empty === true ? ["--allow-empty"] : [])], env);
  return (await g(dir, ["rev-parse", "HEAD"])).trim();
}

async function writeMessage(dir: string, message: string): Promise<string> {
  const file = join(dir, ".git", "msg-fixture.txt");
  await writeFile(file, message, "utf8");
  return file;
}

async function markFinished(dir: string, runId: string, ok = true): Promise<void> {
  const file = join(dir, ".osa", "runs", runId, "mcp-result.json");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ finished_at: "2026-12-02T10:00:00.000Z", report: { ok }, error: null, cancelled: false }), "utf8");
}

interface Scenario {
  readonly dir: string;
  readonly ids: { readonly c1: string; readonly c2: string; readonly c3: string; readonly c4: string; readonly c5: string; readonly c6: string; readonly c7: string; readonly c8: string };
}

/**
 * c1 outside the run (a file and an older run's folder), then the run's own commits: c2 chore, c3 chore, c4 mixed, c5 chore, c6 empty to begin
 * with, c7 mixed, c8 chore. Marks the run finished.
 */
async function buildIn(dir: string): Promise<Scenario> {
  await g(dir, ["config", "core.autocrlf", "false"]);
  const c1 = await commit(dir, { "src/a.txt": "a\n", [`runs/${OTHER}/prd.md`]: "older run\n" }, "feat: a and an older run folder");
  const c2 = await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
  const c3 = await commit(dir, { [`runs/${RUN}/research/r.md`]: "research\n" }, `chore: research artifacts for OSA run ${RUN}`);
  const c4 = await commit(dir, { "src/b.txt": "b\n", [`runs/${RUN}/spec/x.md`]: "spec x\n" }, "feat: b with its spec", { author: "Mixed Author" });
  const c5 = await commit(dir, { [`runs/${RUN}/step14/h.md`]: "hand-over\n" }, `chore: step 14 handoff for phase 1 of OSA run ${RUN}`);
  const c6 = await commit(dir, {}, "audit pass", { empty: true });
  const c7 = await commit(dir, { "src/a.txt": "a2\n", [`runs/${RUN}/summary.md`]: "summary\n" }, "feat: a2 with a note", { author: "Other Author" });
  const c8 = await commit(dir, { [`runs/${RUN}/final.md`]: "final\n" }, `chore: run summary for OSA run ${RUN}`);
  await markFinished(dir, RUN);
  return { dir, ids: { c1, c2, c3, c4, c5, c6, c7, c8 } };
}

async function scenario(prefix = "osa-tidy-"): Promise<Scenario> {
  return buildIn(await tempGitRepo(prefix));
}

async function cleanup(...dirs: string[]): Promise<void> {
  for (const d of dirs) await rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function snapshot(dir: string): Promise<Record<string, string | boolean>> {
  return {
    head: await g(dir, ["rev-parse", "HEAD"]),
    refs: await g(dir, ["for-each-ref", "--format=%(refname) %(objectname)"]),
    symbolic: (await runProcess({ command: "git", args: ["symbolic-ref", "-q", "HEAD"], cwd: dir, timeoutMs: GIT_TIMEOUT_MS })).stdout,
    index: await g(dir, ["ls-files", "-s"]),
    status: await g(dir, ["status", "--porcelain=v1", "-uall"]),
    exclude: (await exists(join(dir, ".git", "info", "exclude"))) ? await readFile(join(dir, ".git", "info", "exclude"), "utf8") : "",
    record: await exists(historyRewritePath(dir, RUN)),
  };
}

async function expectRefused(dir: string, reason: RegExp, input: { runId?: string; allowOtherRuns?: boolean; dryRun?: boolean } = {}): Promise<void> {
  const before = await snapshot(dir);
  const result = await tidyRunFiles({ repoDir: dir, runId: input.runId ?? RUN, dryRun: input.dryRun ?? false, allowOtherRuns: input.allowOtherRuns ?? false });
  assert.equal(result.ok, false, "must refuse");
  if (!result.ok) assert.match(result.reason, reason);
  assert.deepEqual(await snapshot(dir), before, "a refusal changes nothing: HEAD, refs, index, status, exclude and records are as they were");
}

async function treeMap(dir: string, rev: string): Promise<Map<string, string>> {
  const out = await g(dir, ["ls-tree", "-r", "-z", rev]);
  const map = new Map<string, string>();
  for (const rec of out.split("\0")) {
    if (rec === "") continue;
    const tab = rec.indexOf("\t");
    map.set(rec.slice(tab + 1), rec.slice(0, tab));
  }
  return map;
}

test("tidy_removes_run_dir_keeps_other_files: the final tree has no runs/<id>, every other path has the same blob, another run's folder stays, and the working files stay", async () => {
  const { dir, ids } = await scenario();
  try {
    const before = await treeMap(dir, "HEAD");
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    const after = await treeMap(dir, "HEAD");
    for (const [path, entry] of before) {
      if (path.startsWith(`runs/${RUN}/`)) assert.equal(after.has(path), false, `${path} is gone from the tree`);
      else assert.equal(after.get(path), entry, `${path} is unchanged (mode, type and blob id)`);
    }
    assert.equal(after.size, [...before.keys()].filter((p) => !p.startsWith(`runs/${RUN}/`)).length);
    assert.ok(after.has(`runs/${OTHER}/prd.md`), "another run's folder is still in the tree");
    assert.equal(await g(dir, ["ls-tree", "HEAD", `runs/${RUN}`]), "");
    // The files stay on disk, git ignores them, and the index and status are clean.
    assert.equal(await readFile(join(dir, "runs", RUN, "summary.md"), "utf8"), "summary\n");
    assert.equal((await workingTreeChanges(dir, [".osa"])).hasAny, false);
    assert.equal((await readFile(join(dir, ".git", "info", "exclude"), "utf8")).split(/\r?\n/).includes(`/runs/${RUN}/`), true);
    assert.equal((await g(dir, ["diff", "--cached", "--name-only"])), "");
    if (result.ok) assert.equal(result.base, ids.c1);
  } finally {
    await cleanup(dir);
  }
});

test("tidy_drops_only_emptied_commits: chore-only commits are gone, mixed commits keep subject, author and dates, a commit that was empty to begin with stays", async () => {
  const { dir, ids } = await scenario();
  try {
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.deepEqual(Object.entries(result.map).filter(([, v]) => v === null).map(([k]) => k), [ids.c2, ids.c3, ids.c5, ids.c8], "exactly the chore-only commits are dropped");
    assert.deepEqual(result.dropped.map((d) => d.id), [ids.c2, ids.c3, ids.c5, ids.c8]);
    assert.deepEqual(result.kept.map((d) => d.id), [ids.c4, ids.c6, ids.c7]);
    const subjects = (await g(dir, ["log", "--format=%s", `${ids.c1}..HEAD`])).trim().split("\n");
    assert.deepEqual(subjects, ["feat: a2 with a note", "audit pass", "feat: b with its spec"]);
    const show = (rev: string): Promise<string> => g(dir, ["show", "-s", "--format=%an%x00%ae%x00%ad%x00%cn%x00%ce%x00%cd%x00%B", "--date=raw", rev]);
    for (const old of [ids.c4, ids.c6, ids.c7]) {
      const replayed: string | null | undefined = result.map[old];
      assert.ok(typeof replayed === "string");
      assert.equal(await show(replayed as string), await show(old), `${old.slice(0, 7)} keeps author, committer, both dates and message`);
    }
    // The empty-to-begin-with commit is still empty; the history is one straight line from c1.
    const c6 = result.map[ids.c6] as string;
    assert.equal((await g(dir, ["rev-parse", `${c6}^{tree}`])).trim(), (await g(dir, ["rev-parse", `${c6}~1^{tree}`])).trim());
    assert.equal((await g(dir, ["rev-parse", `${result.map[ids.c4] as string}~1`])).trim(), ids.c1, "the first kept commit now sits on the base");
    assert.equal(result.newTip, (await g(dir, ["rev-parse", "HEAD"])).trim());
  } finally {
    await cleanup(dir);
  }
});

test("original_reachable_from_hidden_ref: the hidden ref is the old tip, every id in the map resolves, and the record is written", async () => {
  const { dir, ids } = await scenario();
  try {
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.equal(hiddenRunRef(RUN), `refs/osa/runs/${RUN}`);
    assert.equal((await g(dir, ["rev-parse", hiddenRunRef(RUN)])).trim(), ids.c8);
    assert.equal(result.oldTip, ids.c8);
    for (const [oldId, newId] of Object.entries(result.map)) {
      assert.equal((await g(dir, ["cat-file", "-t", oldId])).trim(), "commit");
      await g(dir, ["merge-base", "--is-ancestor", oldId, hiddenRunRef(RUN)]);
      if (newId !== null) assert.equal((await g(dir, ["cat-file", "-t", newId])).trim(), "commit");
    }
    assert.equal(await g(dir, ["show", `${hiddenRunRef(RUN)}:runs/${RUN}/summary.md`]), "summary\n", "the old tip still holds the run's files");
    const record = JSON.parse(await readFile(historyRewritePath(dir, RUN), "utf8")) as Record<string, unknown>;
    assert.equal(record["base"], ids.c1);
    assert.equal(record["oldTip"], ids.c8);
    assert.equal(record["newTip"], result.newTip);
    assert.equal(record["ref"], hiddenRunRef(RUN));
    assert.match(String(record["branch"]), /^refs\/heads\/|^[^/]+$/);
    assert.deepEqual(record["map"], result.map);
  } finally {
    await cleanup(dir);
  }
});

function baseRecord(): HandoffRecord {
  return {
    schema_version: 1,
    run_id: RUN,
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "claude-code",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "main", head_before: "0".repeat(40), head_after: "0".repeat(40), commits: [] },
    spec_ref: { path: "PHASE_1_SPEC.md", sha256: "1".repeat(64) },
    artifacts_read: [],
    artifacts_written: [],
    status: "completed",
    work_done: "did some work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

test("continuity_still_passes_at_old_ids and tamper_still_fails: the checks read the old commits through the hidden ref, and a reverted or altered record still fails", async () => {
  const { dir, ids } = await scenario();
  try {
    const specPath = `runs/${RUN}/spec/x.md`;
    const prev: HandoffRecord = {
      ...baseRecord(),
      repo: { branch: "main", head_before: ids.c1, head_after: ids.c4, commits: [ids.c4] },
      artifacts_written: [{ path: specPath, sha256: sha256String("spec x\n") }],
    };
    const next: HandoffRecord = {
      ...baseRecord(),
      turn_index: 1,
      repo: { branch: "main", head_before: ids.c4, head_after: ids.c7, commits: [ids.c7] },
      artifacts_read: [{ path: specPath, sha256: sha256String("spec x\n") }],
    };
    assert.equal((await verifyContinuation(dir, prev, next)).verdict, "CONTINUED", "passes before the tidy");

    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    assert.equal(await g(dir, ["merge-base", "--is-ancestor", ids.c4, "HEAD"]).then(() => true, () => false), false, "the old commits are no longer on the branch");

    const after = await verifyContinuation(dir, prev, next);
    assert.equal(after.verdict, "CONTINUED", "still passes at the old ids");
    assert.deepEqual(after.failedCheckIds, []);
    assert.equal(await blobContentAt(dir, ids.c4, specPath), "spec x\n", "the old commit still serves the run's file");

    // C5: the next turn read a different hash than the prior turn wrote.
    const altered: HandoffRecord = { ...next, artifacts_read: [{ path: specPath, sha256: sha256String("spec x, edited\n") }] };
    const c5 = await verifyContinuation(dir, prev, altered);
    assert.equal(c5.verdict, "IGNORED");
    assert.deepEqual(c5.failedCheckIds, ["C5_ARTIFACT_ATTESTATION"]);

    // C3: a commit on top of the old tip that puts every path of the prior turn back as it was before it.
    const revertTree = (await g(dir, ["rev-parse", `${ids.c1}^{tree}`])).trim();
    const revert = (await g(dir, ["commit-tree", revertTree, "-p", ids.c7, "-m", "revert everything"])).trim();
    const reverted: HandoffRecord = { ...next, repo: { branch: "main", head_before: ids.c4, head_after: revert, commits: [revert] } };
    const c3 = await verifyContinuation(dir, prev, reverted);
    assert.equal(c3.verdict, "REDO");
    assert.ok(c3.failedCheckIds.includes("C3_NO_REVERT"));
  } finally {
    await cleanup(dir);
  }
});

test("refuses_pushed: a commit of the range that a remote-tracking ref contains stops the tidy", async () => {
  const { dir, ids } = await scenario();
  try {
    await g(dir, ["update-ref", "refs/remotes/origin/main", ids.c4]);
    await expectRefused(dir, /remote|pushed/i);
  } finally {
    await cleanup(dir);
  }
});

test("refuses_dirty: a modified tracked file, a staged change or a new untracked file stops the tidy", async () => {
  const { dir } = await scenario();
  try {
    await writeFile(join(dir, "src", "a.txt"), "edited\n", "utf8");
    await expectRefused(dir, /uncommitted|clean|working tree/i);
    await g(dir, ["checkout", "--", "src/a.txt"]);
    await writeFile(join(dir, "stray.txt"), "x\n", "utf8");
    await expectRefused(dir, /uncommitted|clean|working tree/i);
    await rm(join(dir, "stray.txt"));
    await writeFile(join(dir, "src", "b.txt"), "staged\n", "utf8");
    await g(dir, ["add", "src/b.txt"]);
    await expectRefused(dir, /uncommitted|clean|working tree/i);
  } finally {
    await cleanup(dir);
  }
});

test("refuses_detached_head and refuses_operation_in_progress", async () => {
  const { dir, ids } = await scenario();
  try {
    await g(dir, ["checkout", "-q", "--detach"]);
    await expectRefused(dir, /detached/i);
    const branch = (await g(dir, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])).trim();
    await g(dir, ["checkout", "-q", branch]);
    await writeFile(join(dir, ".git", "MERGE_HEAD"), `${ids.c3}\n`, "utf8");
    await expectRefused(dir, /merge is in progress/i);
    await rm(join(dir, ".git", "MERGE_HEAD"));
    await mkdir(join(dir, ".git", "rebase-merge"), { recursive: true });
    await expectRefused(dir, /rebase is in progress/i);
  } finally {
    await cleanup(dir);
  }
});

test("refuses_unfinished: no final state, a stopped run and a cancelled run are all refused; an explicit finished flag from the pipeline is accepted", async () => {
  const { dir } = await scenario();
  try {
    await rm(join(dir, ".osa", "runs", RUN, "mcp-result.json"));
    await expectRefused(dir, /not finished|unfinished|did not finish/i);
    await markFinished(dir, RUN, false);
    await expectRefused(dir, /not finished|unfinished|did not finish/i);
    await writeFile(join(dir, ".osa", "runs", RUN, "mcp-result.json"), JSON.stringify({ finished_at: "2026-12-02T10:00:00.000Z", report: null, error: null, cancelled: true }), "utf8");
    await expectRefused(dir, /not finished|unfinished|did not finish/i);
    const dry = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false, pipelineReport: { ok: true } });
    assert.equal(dry.ok, true, dry.ok ? "" : dry.reason);
    await expectRefused(dir, /safe|run id/i, { runId: "../evil" });
  } finally {
    await cleanup(dir);
  }
});

test("refuses_other_branch_contains: another local branch, a tag or another worktree's detached HEAD that holds a commit of the range stops the tidy", async () => {
  const { dir, ids } = await scenario();
  const wt = `${dir}-wt`;
  try {
    await g(dir, ["branch", "part-a", ids.c3]);
    await expectRefused(dir, /another|other/i);
    await g(dir, ["branch", "-D", "part-a"]);
    await g(dir, ["tag", "keep-this", ids.c5]);
    await expectRefused(dir, /another|other/i);
    await g(dir, ["tag", "-d", "keep-this"]);
    await g(dir, ["worktree", "add", "-q", "--detach", wt, ids.c4]);
    await expectRefused(dir, /another|other|worktree/i);
  } finally {
    await cleanup(wt, dir);
  }
});

test("refuses_signed_or_encoded: a commit with an encoding header or a signature in the range stops the tidy", async () => {
  const encoded = await scenario();
  const signed = await scenario();
  try {
    await commit(encoded.dir, { [`runs/${RUN}/late.md`]: "late\n" }, `chore: late note for OSA run ${RUN}`, { extra: ["-c", "i18n.commitEncoding=ISO-8859-1"] });
    assert.match(await g(encoded.dir, ["cat-file", "commit", "HEAD"]), /\nencoding ISO-8859-1\n/);
    await expectRefused(encoded.dir, /encoding/i);

    const head = (await g(signed.dir, ["rev-parse", "HEAD"])).trim();
    const tree = (await g(signed.dir, ["rev-parse", `${head}^{tree}`])).trim();
    const ident = "osa-test <osa-test@example.com> 1700000000 +0000";
    const file = join(signed.dir, ".git", "signed-commit");
    await writeFile(file, `tree ${tree}\nparent ${head}\nauthor ${ident}\ncommitter ${ident}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n abc\n -----END PGP SIGNATURE-----\n\nsigned\n`, "utf8");
    const oid = (await g(signed.dir, ["hash-object", "-t", "commit", "-w", "--no-filters", file])).trim();
    await g(signed.dir, ["update-ref", "HEAD", oid, head]);
    await expectRefused(signed.dir, /signature|signed/i);
  } finally {
    await cleanup(encoded.dir, signed.dir);
  }
});

test("refuses_other_unfinished_run_in_range: a commit naming another run that has not finished stops the tidy, and passes with allowOtherRuns", async () => {
  const { dir } = await scenario();
  try {
    await commit(dir, { [`runs/${OTHER2}/prd.md`]: "other prd\n" }, `chore: lock baby PRD for OSA run ${OTHER2}`);
    await expectRefused(dir, new RegExp(OTHER2));
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: true });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    assert.ok((await treeMap(dir, "HEAD")).has(`runs/${OTHER2}/prd.md`), "the other run's files stay in the tree; only its commit got a new id");
    assert.equal((await treeMap(dir, "HEAD")).has(`runs/${RUN}/prd.md`), false);
    if (result.ok) assert.equal(result.kept.some((k) => k.subject.includes(OTHER2)), true);
  } finally {
    await cleanup(dir);
  }
});

test("refuses_already_tidied: a second tidy, or one where only the hidden ref is left, is refused", async () => {
  const { dir } = await scenario();
  try {
    const first = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(first.ok, true, first.ok ? "" : first.reason);
    const recordFile = historyRewritePath(dir, RUN);
    const recordText = await readFile(recordFile, "utf8");
    const before = await snapshot(dir);
    const second = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(second.ok, false);
    if (!second.ok) assert.match(second.reason, /already/i);
    assert.deepEqual(await snapshot(dir), before);
    await rm(recordFile);
    const third = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(third.ok, false);
    if (!third.ok) assert.match(third.reason, /already|hidden ref/i);
    await writeFile(recordFile, recordText, "utf8");
  } finally {
    await cleanup(dir);
  }
});

test("dry_run_changes_nothing and same_input_same_ids: everything is worked out and verified, no ref, exclude, index or record moves, and a repeat gives the same ids", async () => {
  const { dir, ids } = await scenario();
  try {
    const before = await snapshot(dir);
    const one = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false });
    assert.equal(one.ok, true, one.ok ? "" : one.reason);
    assert.deepEqual(await snapshot(dir), before);
    assert.equal(await exists(historyRewritePath(dir, RUN)), false);
    if (!one.ok) return;
    assert.equal(one.dryRun, true);
    assert.deepEqual(one.dropped.map((d) => d.id), [ids.c2, ids.c3, ids.c5, ids.c8]);
    assert.deepEqual(one.kept.map((d) => d.id), [ids.c4, ids.c6, ids.c7]);
    assert.equal((await g(dir, ["cat-file", "-t", one.newTip])).trim(), "commit", "the replayed tip exists as an unreferenced object");
    assert.notEqual(one.newTip, ids.c8);
    const two = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false });
    assert.equal(two.ok && two.newTip, one.newTip, "the same input gives the same ids");
    assert.deepEqual(two.ok && two.map, one.map);
    // And a real run lands on exactly those ids.
    const real = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(real.ok && real.newTip, one.newTip);
  } finally {
    await cleanup(dir);
  }
});

test("merge_commits_replayed: a merge is kept, its parents are remapped, and a parent that was dropped is replaced by its own parent", async () => {
  const dir = await tempGitRepo("osa-tidy-merge-");
  try {
    await g(dir, ["config", "core.autocrlf", "false"]);
    const branch = (await g(dir, ["symbolic-ref", "--short", "HEAD"])).trim();
    const c1 = await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
    const c2 = await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
    await g(dir, ["checkout", "-q", "-b", "side", c1]);
    const s1 = await commit(dir, { "src/side.txt": "side\n", [`runs/${RUN}/side.md`]: "side note\n" }, "feat: side work");
    await g(dir, ["checkout", "-q", branch]);
    await g(dir, ["merge", "--no-ff", "-q", "side", "-m", "merge side"], { GIT_AUTHOR_DATE: "2026-04-01T10:00:00+0000", GIT_COMMITTER_DATE: "2026-04-01T10:00:00+0000" });
    const merge = (await g(dir, ["rev-parse", "HEAD"])).trim();
    await g(dir, ["branch", "-d", "side"]);
    const last = await commit(dir, { [`runs/${RUN}/summary.md`]: "summary\n" }, `chore: run summary for OSA run ${RUN}`);
    await markFinished(dir, RUN);
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.equal(result.base, c1);
    assert.equal(result.map[c2], null, "the chore-only first commit is dropped");
    assert.equal(result.map[last], null);
    const newSide = result.map[s1] as string;
    const newMerge = result.map[merge] as string;
    assert.ok(typeof newSide === "string" && typeof newMerge === "string", "the side commit and the merge are kept");
    assert.deepEqual((await g(dir, ["rev-list", "--parents", "-n", "1", newMerge])).trim().split(" "), [newMerge, c1, newSide], "first parent: the dropped commit's parent; second parent: the remapped side commit");
    assert.equal((await g(dir, ["rev-parse", "HEAD"])).trim(), newMerge);
    assert.equal((await g(dir, ["log", "-1", "--format=%s", newMerge])).trim(), "merge side");
    const tree = await treeMap(dir, "HEAD");
    assert.equal([...tree.keys()].some((p) => p.startsWith(`runs/${RUN}/`)), false);
    assert.ok(tree.has("src/side.txt") && tree.has("src/a.txt"));
  } finally {
    await cleanup(dir);
  }
});

test("works_in_linked_worktree: the exclude line goes to the common directory's info/exclude and the worktree is clean afterwards", async () => {
  const main = await tempGitRepo("osa-tidy-main-");
  const wt = `${main}-wt`;
  try {
    await g(main, ["worktree", "add", "-q", "-b", "feat", wt]);
    await buildIn(wt);
    const result = await tidyRunFiles({ repoDir: wt, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    assert.equal((await readFile(join(main, ".git", "info", "exclude"), "utf8")).split(/\r?\n/).includes(`/runs/${RUN}/`), true, "written to the shared info/exclude");
    assert.equal(await exists(join(main, ".git", "worktrees")) && (await g(main, ["rev-parse", "--git-path", "worktrees"])).length > 0, true);
    assert.equal((await workingTreeChanges(wt, [".osa"])).hasAny, false);
    assert.equal((await g(wt, ["rev-parse", hiddenRunRef(RUN)])).length > 0, true);
    assert.equal(await exists(historyRewritePath(wt, RUN)), true);
    assert.equal((await g(wt, ["ls-tree", "HEAD", `runs/${RUN}`])), "");
    assert.equal(await readFile(join(wt, "runs", RUN, "summary.md"), "utf8"), "summary\n");
  } finally {
    await cleanup(wt, main);
  }
});

test("windows_paths_and_crlf_messages_roundtrip: a repository path with backslashes, a CRLF message, a message with non-ASCII text and a name with a space and accents survive byte for byte", async () => {
  const dir0 = await tempGitRepo("osa-tidy-crlf-");
  const dir = process.platform === "win32" ? dir0.split("/").join("\\") : dir0;
  try {
    await g(dir, ["config", "core.autocrlf", "false"]);
    const c1 = await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
    const c2 = await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
    const message = "feat: café ✓ with CRLF\r\n\r\nline one\r\nline two with ünï\r\n";
    const c3 = await commit(dir, { "src/sp ace/ünï.txt": "x\r\ny\r\n", [`runs/${RUN}/spec/x.md`]: "spec\r\n" }, message, { author: "Zé Author" });
    const c4 = await commit(dir, { [`runs/${RUN}/summary.md`]: "summary\n" }, `chore: run summary for OSA run ${RUN}`);
    await markFinished(dir, RUN);
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.equal(result.base, c1);
    assert.equal(result.map[c2], null);
    assert.equal(result.map[c4], null);
    const rawOld = await g(dir, ["cat-file", "commit", c3]);
    const rawNew = await g(dir, ["cat-file", "commit", result.map[c3] as string]);
    assert.equal(rawNew.slice(rawNew.indexOf("\n\n")), rawOld.slice(rawOld.indexOf("\n\n")), "the message is identical, CRLF and accents included");
    assert.ok(rawNew.includes("\r\n"));
    const headers = (raw: string) => raw.slice(0, raw.indexOf("\n\n")).split("\n").filter((l) => !l.startsWith("tree ") && !l.startsWith("parent "));
    assert.deepEqual(headers(rawNew), headers(rawOld), "author and committer lines with their dates are identical");
    assert.equal((await g(dir, ["show", "HEAD:src/sp ace/ünï.txt"])), "x\r\ny\r\n", "the file with a space and accents keeps its bytes");
    assert.equal((await g(dir, ["ls-tree", "HEAD", `runs/${RUN}`])), "");
  } finally {
    await cleanup(dir0);
  }
});

test("a repository with no commit touching runs/<id>, or a first commit with no parent, is refused", async () => {
  const dir = await tempGitRepo("osa-tidy-none-");
  try {
    await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
    await markFinished(dir, RUN);
    await expectRefused(dir, /no commit|touches/i);
  } finally {
    await cleanup(dir);
  }
  const root = await mkRoot();
  try {
    await expectRefused(root, /first commit|no parent|root/i);
  } finally {
    await cleanup(root);
  }
});

async function mkRoot(): Promise<string> {
  const dir = join(tmpdir(), `osa-tidy-root-${String(Date.now())}-${String(Math.floor(Math.random() * 1e6))}`);
  await mkdir(dir, { recursive: true });
  await g(dir, ["init", "-q"]);
  await g(dir, ["config", "user.email", "osa-test@example.com"]);
  await g(dir, ["config", "user.name", "osa-test"]);
  await g(dir, ["config", "commit.gpgsign", "false"]);
  await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
  await markFinished(dir, RUN);
  return dir;
}

// ---- review round: warnings, partial-failure repair, liveness, merge collapse, other-run detection, verifier, tags, odd entries ----

test("a .gitignore negation that overrides info/exclude gives ok:true with a warning that runs/<id> is still visible", async () => {
  const dir = await tempGitRepo("osa-tidy-warn-");
  try {
    await commit(dir, { ".gitignore": "!/runs/**\n" }, "chore: gitignore with a negation");
    await buildIn(dir);
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.equal(result.warnings.some((w) => w.includes(`runs/${RUN}`) && /still visible|untracked/i.test(w) && /gitignore/i.test(w)), true, result.warnings.join(" | "));
    assert.equal((await g(dir, ["ls-tree", "HEAD", `runs/${RUN}`])), "", "the history was still tidied");
  } finally {
    await cleanup(dir);
  }
});

test("a clean tidy has no warnings", async () => {
  const { dir } = await scenario();
  try {
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok && result.warnings.length, 0);
  } finally {
    await cleanup(dir);
  }
});

test("partial_failure_then_repair: a failure after the branch moved reports everything needed, the record is already on disk, staged edits are never unstaged, and a second call finishes only the missing steps", async () => {
  const { dir, ids } = await scenario();
  try {
    const partial = await tidyRunFiles({
      repoDir: dir,
      runId: RUN,
      dryRun: false,
      allowOtherRuns: false,
      deps: { resetIndex: () => Promise.reject(new Error("injected reset failure")) },
    });
    assert.equal(partial.ok, false);
    if (partial.ok) return;
    assert.equal(partial.partial, true);
    assert.match(partial.reason, /injected reset failure/);
    assert.ok(partial.partial === true && partial.base === ids.c1 && partial.oldTip === ids.c8 && typeof partial.newTip === "string" && partial.ref === hiddenRunRef(RUN));
    assert.ok(partial.partial === true && partial.map !== undefined && Object.keys(partial.map).length === 7 && partial.map[ids.c2] === null);
    const newTip = partial.partial === true ? partial.newTip : "";
    assert.equal((await g(dir, ["rev-parse", "HEAD"])).trim(), newTip, "the branch did move");
    assert.equal((await g(dir, ["rev-parse", hiddenRunRef(RUN)])).trim(), ids.c8);
    const moved = JSON.parse(await readFile(historyRewritePath(dir, RUN), "utf8")) as Record<string, unknown>;
    assert.equal(moved["status"], "moved", "the record was written right after the ref update");
    assert.equal(moved["newTip"], newTip);
    assert.equal(moved["run_id"], RUN);
    assert.equal(moved["schema_version"], 1);

    // A staged edit made in the meantime must not be silently unstaged: the repair refuses, says why, and leaves the index alone.
    await writeFile(join(dir, "src", "a.txt"), "edited later\n", "utf8");
    await g(dir, ["add", "src/a.txt"]);
    const stagedBefore = await g(dir, ["ls-files", "-s"]);
    const blocked = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.match(blocked.reason, /staged/i);
    assert.equal(await g(dir, ["ls-files", "-s"]), stagedBefore, "the index was not touched");
    await g(dir, ["reset", "-q"]);
    await g(dir, ["checkout", "--", "src/a.txt"]);

    const repaired = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(repaired.ok, true, repaired.ok ? "" : repaired.reason);
    if (!repaired.ok) return;
    assert.equal(repaired.newTip, newTip);
    assert.equal(repaired.oldTip, ids.c8);
    assert.equal(repaired.map[ids.c2], null);
    // The same state as a clean tidy.
    assert.equal((await workingTreeChanges(dir, [".osa"])).hasAny, false);
    assert.equal((await g(dir, ["diff", "--cached", "--name-only"])), "");
    assert.equal((await readFile(join(dir, ".git", "info", "exclude"), "utf8")).split(/\r?\n/).includes(`/runs/${RUN}/`), true);
    assert.equal(((JSON.parse(await readFile(historyRewritePath(dir, RUN), "utf8")) as Record<string, unknown>)["status"]), "complete");
    assert.equal((await g(dir, ["ls-tree", "HEAD", `runs/${RUN}`])), "");
    const again = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(again.ok, false);
    if (!again.ok) assert.match(again.reason, /already/i);
  } finally {
    await cleanup(dir);
  }
});

test("a half-tidied run whose refs no longer match its record is refused, not repaired", async () => {
  const { dir } = await scenario();
  try {
    const partial = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false, deps: { resetIndex: () => Promise.reject(new Error("injected")) } });
    assert.equal(partial.ok, false);
    await g(dir, ["commit", "--allow-empty", "-q", "-m", "someone moved the branch"]);
    const refused = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.match(refused.reason, /half|no longer|record/i);
  } finally {
    await cleanup(dir);
  }
});

test("liveness: a live foreground process, a live run lock or a cancel request refuses even when the old result file says completed; a dead pid does not; the pipeline's own report skips the liveness check", async () => {
  const { dir } = await scenario();
  try {
    const folder = join(dir, ".osa", "runs", RUN);
    const host = (await import("node:os")).hostname();
    await writeFile(join(folder, "cli-run.json"), JSON.stringify({ runId: RUN, pid: process.pid, host, startedAt: "2026-12-02T09:00:00.000Z" }), "utf8");
    await expectRefused(dir, /still running|live|running/i);
    await writeFile(join(folder, "cli-run.json"), JSON.stringify({ runId: RUN, pid: process.pid, host: `${host}-elsewhere`, startedAt: "2026-12-02T09:00:00.000Z" }), "utf8");
    await expectRefused(dir, /another computer|host/i);
    const pipeline = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false, pipelineReport: { ok: true } });
    assert.equal(pipeline.ok, true, pipeline.ok ? "" : pipeline.reason);
    await writeFile(join(folder, "cli-run.json"), JSON.stringify({ runId: RUN, pid: 2147483000, host, startedAt: "2026-12-02T09:00:00.000Z" }), "utf8");
    const dead = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false });
    assert.equal(dead.ok, true, dead.ok ? "" : dead.reason);

    const { runLockPath } = await import("../util/paths.ts");
    await mkdir(dirname(runLockPath(dir)), { recursive: true });
    await writeFile(runLockPath(dir), JSON.stringify({ pid: process.pid, runId: RUN, host, acquiredAt: "2026-12-02T09:00:00.000Z" }), "utf8");
    await expectRefused(dir, /lock|running/i);
    await rm(runLockPath(dir));

    await writeFile(join(folder, "cancel-request.json"), JSON.stringify({ runId: RUN, requestedAt: "2026-12-02T09:30:00.000Z" }), "utf8");
    await expectRefused(dir, /cancel/i);
    const withReport = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false, pipelineReport: { ok: true } });
    assert.equal(withReport.ok, false, "a cancel request refuses even the pipeline's own call");
  } finally {
    await cleanup(dir);
  }
});

test("a merge whose parents both collapse onto the base, and whose tree became the base's tree, is dropped like any commit that became empty", async () => {
  const dir = await tempGitRepo("osa-tidy-collapse-");
  try {
    await g(dir, ["config", "core.autocrlf", "false"]);
    const branch = (await g(dir, ["symbolic-ref", "--short", "HEAD"])).trim();
    const c1 = await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
    const m1 = await commit(dir, { [`runs/${RUN}/a.md`]: "main side\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
    await g(dir, ["checkout", "-q", "-b", "side", c1]);
    const s1 = await commit(dir, { [`runs/${RUN}/b.md`]: "side side\n" }, `chore: research artifacts for OSA run ${RUN}`);
    await g(dir, ["checkout", "-q", branch]);
    await g(dir, ["merge", "--no-ff", "-q", "side", "-m", "merge side"]);
    const merge = (await g(dir, ["rev-parse", "HEAD"])).trim();
    await g(dir, ["branch", "-d", "side"]);
    await markFinished(dir, RUN);
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.deepEqual([result.map[m1], result.map[s1], result.map[merge]], [null, null, null], "all three became empty and are dropped");
    assert.equal(result.newTip, c1);
    assert.equal((await g(dir, ["rev-parse", "HEAD"])).trim(), c1);
  } finally {
    await cleanup(dir);
  }
});

test("other-run detection matches only a run id after 'OSA run ' (so 'OSA run loop' is not a run), and a commit id listed in another unfinished run's ledger counts", async () => {
  const { dir, ids } = await scenario();
  try {
    await commit(dir, { "src/loop.txt": "x\n" }, "refactor: rename the OSA run loop helper");
    const ok = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false });
    assert.equal(ok.ok, true, ok.ok ? "" : ok.reason);
    const OTHER3 = "44444444-4444-4444-8444-444444444444";
    const other = join(dir, ".osa", "runs", OTHER3);
    await mkdir(other, { recursive: true });
    await writeFile(join(other, "build-turns.json"), JSON.stringify({ turns: [{ head_after: ids.c4 }] }), "utf8");
    const withoutMarker = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false });
    assert.equal(withoutMarker.ok, true, "a folder that is not an OSA run (no events or result) is not counted");
    await writeFile(join(other, "events.jsonl"), "{}\n", "utf8");
    await expectRefused(dir, new RegExp(OTHER3), { dryRun: true });
    const allowed = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: true });
    assert.equal(allowed.ok, true, allowed.ok ? "" : allowed.reason);
    if (allowed.ok) assert.equal(allowed.warnings.some((w) => w.includes(OTHER3) && /resume/i.test(w)), true, "renumbering another run's commits is called out");
  } finally {
    await cleanup(dir);
  }
});

test("verifyReplay is not vacuous: a wrong tree, a wrong replayed commit and a submodule change hidden by diff.ignoreSubmodules=all are all refused, and a right one passes", async () => {
  const { dir, ids } = await scenario();
  const sub = await tempGitRepo("osa-tidy-sub-");
  try {
    const good = await treeWithout0(dir, ids.c8);
    const wrong = await RF_treeWithout(dir, good, "src/a.txt");
    const badTip = await replayCommitFor(dir, ids.c8, wrong, [ids.c7]);
    const goodTip = await replayCommitFor(dir, ids.c8, good, [ids.c7]);
    assert.equal(await RF.verifyReplay(dir, RUN, { oldTip: ids.c8, newTip: goodTip, kept: [] }), null);
    const problem = await RF.verifyReplay(dir, RUN, { oldTip: ids.c8, newTip: badTip, kept: [] });
    assert.ok(problem !== null && /differs/i.test(problem), String(problem));

    const t6 = await RF_treeWithout(dir, ids.c6, `runs/${RUN}`);
    const p6 = await replayCommitFor(dir, ids.c6, t6, [ids.c1]);
    const t7 = await RF_treeWithout(dir, ids.c7, `runs/${RUN}`);
    const n7 = await replayCommitFor(dir, ids.c7, t7, [p6]);
    const entry = { id: ids.c7, newId: n7, oldParent: ids.c6, newParent: p6, newTree: t7, parents: [p6] };
    assert.equal(await RF.verifyReplay(dir, RUN, { oldTip: ids.c7, newTip: n7, kept: [entry] }), null);
    const t7bad = await RF_treeWithout(dir, t7, "src/b.txt");
    const n7bad = await replayCommitFor(dir, ids.c7, t7bad, [p6]);
    const perCommit = await RF.verifyReplay(dir, RUN, { oldTip: ids.c7, newTip: n7, kept: [{ ...entry, newId: n7bad }] });
    assert.ok(perCommit !== null && /commit/i.test(perCommit), String(perCommit));

    // A submodule changed outside runs/<id>, with a config that makes a plain `git diff` blind to it.
    await g(sub, ["config", "diff.ignoreSubmodules", "all"]);
    await g(sub, ["config", "core.autocrlf", "false"]);
    const initial = (await g(sub, ["rev-parse", "HEAD"])).trim();
    const b0 = await commit(sub, { "src/a.txt": "a\n" }, "feat: a");
    const gitlink = async (oid: string): Promise<void> => void (await g(sub, ["update-index", "--add", "--cacheinfo", `160000,${oid},vendor/sub`]));
    await mkdir(join(sub, "vendor", "sub"), { recursive: true });
    const gA = await commit(sub, {}, "feat: add the submodule", { pre: () => gitlink(initial) });
    const r1 = await commit(sub, { [`runs/${RUN}/a.md`]: "a\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
    const gB = await commit(sub, { [`runs/${RUN}/b.md`]: "b\n" }, "feat: move the submodule", { pre: () => gitlink(b0) });
    const r2 = await commit(sub, { [`runs/${RUN}/c.md`]: "c\n" }, `chore: run summary for OSA run ${RUN}`);
    const goodSub = await RF_treeWithout(sub, r2, `runs/${RUN}`);
    assert.match(await g(sub, ["ls-tree", goodSub, "vendor/"]), new RegExp(`160000 commit ${b0}`));
    const wrongSub = await RF_treeWithout(sub, gA, `runs/${RUN}`); // still points the submodule at the old commit
    const badSubTip = await replayCommitFor(sub, r2, wrongSub, [gA]);
    const blind = await runProcess({ command: "git", args: ["diff", "--quiet", r2, badSubTip, "--", ":(top)", `:(exclude,top)runs/${RUN}`], cwd: sub, timeoutMs: GIT_TIMEOUT_MS });
    assert.equal(blind.exitCode, 0, "a plain git diff is blind to the submodule under this config");
    const seen = await RF.verifyReplay(sub, RUN, { oldTip: r2, newTip: badSubTip, kept: [] });
    assert.ok(seen !== null && /differs/i.test(seen), String(seen));
    const goodSubTip = await replayCommitFor(sub, r2, goodSub, [gB]);
    void [r1, gB];
    assert.equal(await RF.verifyReplay(sub, RUN, { oldTip: r2, newTip: goodSubTip, kept: [] }), null);
  } finally {
    await cleanup(dir, sub);
  }
});

async function treeWithout0(dir: string, treeish: string): Promise<string> {
  return RF_treeWithout(dir, treeish, `runs/${RUN}`);
}

async function RF_treeWithout(dir: string, treeish: string, path: string): Promise<string> {
  const { treeWithout } = await import("../verify/git.ts");
  return treeWithout(dir, treeish, path);
}

async function replayCommitFor(dir: string, old: string, tree: string, parents: readonly string[]): Promise<string> {
  const { replayCommit } = await import("../verify/git.ts");
  return replayCommit(dir, old, { tree, parents });
}

test("a tag that points at another tag that points into the range counts as another holder", async () => {
  const { dir, ids } = await scenario();
  try {
    await g(dir, ["tag", "-a", "-m", "inner", "inner-tag", ids.c5]);
    const inner = (await g(dir, ["rev-parse", "refs/tags/inner-tag"])).trim();
    const file = join(dir, ".git", "outer-tag-body");
    await writeFile(file, `object ${inner}\ntype tag\ntag outer-tag\ntagger A <a@example.com> 1700000000 +0000\n\nouter\n`, "utf8");
    const outer = (await g(dir, ["hash-object", "-t", "tag", "-w", "--no-filters", file])).trim();
    await g(dir, ["update-ref", "refs/tags/outer-tag", outer]);
    await g(dir, ["tag", "-d", "inner-tag"]);
    assert.equal((await g(dir, ["rev-parse", "refs/tags/outer-tag^{commit}"])).trim(), ids.c5);
    await expectRefused(dir, /another|other/i);
  } finally {
    await cleanup(dir);
  }
});

test("modes_symlink_gitlink_nonascii_roundtrip: an executable bit, a symlink, a submodule entry and a non-ASCII name are copied exactly", async () => {
  const dir = await tempGitRepo("osa-tidy-odd-");
  try {
    await g(dir, ["config", "core.autocrlf", "false"]);
    const initial = (await g(dir, ["rev-parse", "HEAD"])).trim();
    await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
    await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
    const target = join(dir, ".git", "link-target");
    await writeFile(target, "a.txt", "utf8");
    const linkBlob = (await g(dir, ["hash-object", "-w", "--no-filters", target])).trim();
    await mkdir(join(dir, "vendor", "sub"), { recursive: true });
    await commit(
      dir,
      { "src/run.sh": "#!/bin/sh\necho hi\n", "src/ünï cödé.txt": "unicode\n", [`runs/${RUN}/spec/x.md`]: "spec\n" },
      "feat: odd entries",
      {
        pre: async () => {
          await g(dir, ["update-index", "--chmod=+x", "src/run.sh"]);
          await g(dir, ["update-index", "--add", "--cacheinfo", `120000,${linkBlob},src/link`]);
          await g(dir, ["update-index", "--add", "--cacheinfo", `160000,${initial},vendor/sub`]);
        },
      },
    );
    await g(dir, ["checkout", "--", "src/link"]);
    await commit(dir, { [`runs/${RUN}/summary.md`]: "summary\n" }, `chore: run summary for OSA run ${RUN}`);
    await markFinished(dir, RUN);
    const before = await g(dir, ["ls-tree", "-r", "-z", "HEAD"]);
    assert.match(before, /100755 blob [0-9a-f]+\tsrc\/run\.sh/);
    assert.match(before, /120000 blob [0-9a-f]+\tsrc\/link/);
    assert.match(before, /160000 commit [0-9a-f]+\tvendor\/sub/);
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    const after = await g(dir, ["ls-tree", "-r", "-z", "HEAD"]);
    const without = (text: string): string[] => text.split("\0").filter((r) => r !== "" && !r.includes(`\truns/${RUN}/`));
    assert.deepEqual(without(after), without(before), "every entry outside the run folder is identical: mode, type, object id, name");
  } finally {
    await cleanup(dir);
  }
});

test("a human commit with no run files in the middle of the run gets a new id (its parent changed) but keeps its author, dates and CRLF message exactly", async () => {
  const dir = await tempGitRepo("osa-tidy-human-");
  try {
    await g(dir, ["config", "core.autocrlf", "false"]);
    const c1 = await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
    const c2 = await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
    const human = await commit(dir, { "src/human.txt": "by a person\r\n" }, "fix: by hand\r\n\r\nWritten on Windows.\r\n", { author: "A Person" });
    const c4 = await commit(dir, { "src/b.txt": "b\n", [`runs/${RUN}/spec/x.md`]: "spec\n" }, "feat: b");
    const c5 = await commit(dir, { [`runs/${RUN}/summary.md`]: "summary\n" }, `chore: run summary for OSA run ${RUN}`);
    await markFinished(dir, RUN);
    const result = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
    assert.equal(result.ok, true, result.ok ? "" : result.reason);
    if (!result.ok) return;
    assert.equal(result.map[c2], null);
    assert.equal(result.map[c5], null);
    const renewed = result.map[human];
    assert.ok(typeof renewed === "string" && renewed !== human, "a new id, because its parent is now the base");
    assert.equal((await g(dir, ["rev-parse", `${renewed as string}~1`])).trim(), c1);
    const show = (rev: string): Promise<string> => g(dir, ["show", "-s", "--format=%an%x00%ae%x00%ad%x00%cn%x00%ce%x00%cd%x00%B", "--date=raw", rev]);
    assert.equal(await show(renewed as string), await show(human));
    assert.ok((await show(human)).includes("\r\n"), "the CRLF is in the message");
    assert.equal(result.kept.some((k) => k.id === c4), true);
  } finally {
    await cleanup(dir);
  }
});
