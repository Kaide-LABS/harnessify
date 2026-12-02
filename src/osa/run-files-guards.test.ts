// OSA backlog item 7, review fixes: a rewrite that is bound to the tip that was previewed (`expectedOldTip`), and a marker on every other run the rewrite
// renumbered, so that run is refused when someone tries to carry it on. Real temp git repositories.

import { test } from "node:test";
import assert from "node:assert/strict";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { runProcess } from "../util/exec.ts";
import { planBuildResume } from "./build-resume.ts";
import { tempGitRepo } from "./fixtures.test.ts";
import { isTidied, renumberedMarkerPath, tidiedRunRefusal, tidyRunFiles } from "./run-files.ts";

const RUN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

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

async function markFinished(dir: string, runId: string): Promise<void> {
  const file = join(dir, ".osa", "runs", runId, "mcp-result.json");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ finished_at: "2026-12-02T10:00:00.000Z", report: { ok: true }, error: null, cancelled: false }), "utf8");
}

async function scenario(withOther: boolean): Promise<string> {
  const dir = await tempGitRepo("osa-guards-");
  await g(dir, ["config", "core.autocrlf", "false"]);
  await commit(dir, { "src/a.txt": "a\n" }, "feat: a");
  await commit(dir, { [`runs/${RUN}/prd.md`]: "prd\n" }, `chore: lock baby PRD for OSA run ${RUN}`);
  if (withOther) await commit(dir, { [`runs/${OTHER}/prd.md`]: "other\n" }, `chore: lock baby PRD for OSA run ${OTHER}`);
  await commit(dir, { "src/b.txt": "b\n", [`runs/${RUN}/spec/x.md`]: "spec\n" }, "feat: b with its spec");
  await commit(dir, { [`runs/${RUN}/summary.md`]: "summary\n" }, `chore: run summary for OSA run ${RUN}`);
  await markFinished(dir, RUN);
  return dir;
}

test("expectedOldTip binds the rewrite to the previewed tip: a commit that landed since is refused and nothing changes; the matching tip goes through", async () => {
  const dir = await scenario(false);
  const preview = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: false });
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  await commit(dir, { "src/late.txt": "late\n" }, "feat: a commit that landed after the preview");
  const head = (await g(dir, ["rev-parse", "HEAD"])).trim();
  const refs = await g(dir, ["for-each-ref"]);

  const refused = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false, expectedOldTip: preview.oldTip });
  assert.equal(refused.ok, false);
  assert.match(refused.ok ? "" : refused.reason, /changed since|not the tip/);
  assert.equal((await g(dir, ["rev-parse", "HEAD"])).trim(), head);
  assert.equal(await g(dir, ["for-each-ref"]), refs);

  const done = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false, expectedOldTip: head });
  assert.equal(done.ok, true, done.ok ? "" : done.reason);
});

test("allowOtherRuns marks each renumbered other run, so it can no longer be carried on; a dry run and a refusal write no marker", async () => {
  const dir = await scenario(true);
  const marker = renumberedMarkerPath(dir, OTHER);
  assert.equal(await isTidied(dir, OTHER), false);
  const dry = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: true, allowOtherRuns: true });
  assert.equal(dry.ok, true);
  assert.equal(await exists(marker), false, "a dry run writes nothing");
  const refused = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: false });
  assert.equal(refused.ok, false);
  assert.equal(await exists(marker), false, "a refusal writes nothing");

  const done = await tidyRunFiles({ repoDir: dir, runId: RUN, dryRun: false, allowOtherRuns: true });
  assert.equal(done.ok, true, done.ok ? "" : done.reason);
  const record = JSON.parse(await readFile(marker, "utf8")) as { by_run_id: string; at: string };
  assert.equal(record.by_run_id, RUN);
  assert.ok(!Number.isNaN(Date.parse(record.at)));
  assert.equal(await exists(renumberedMarkerPath(dir, RUN)), false, "the tidied run itself has its own record, not this marker");

  assert.equal(await isTidied(dir, OTHER), true);
  const text = await tidiedRunRefusal(dir, OTHER);
  assert.match(text ?? "", new RegExp(`renumbered by tidying run ${RUN}`));
  assert.match(text ?? "", /cannot be resumed/);
  const plan = await planBuildResume({ repoDir: dir, runId: OTHER, totalPhases: 2, specPath: `runs/${OTHER}/spec/PHASE_1_SPEC.md` });
  assert.equal(plan.kind, "refused");
  assert.match(plan.kind === "refused" ? plan.reason : "", new RegExp(`renumbered by tidying run ${RUN}`));
  assert.match((await tidiedRunRefusal(dir, RUN)) ?? "", /was tidied; its original history is kept at refs\/osa\/runs\//, "the tidied run keeps its own message");
});
