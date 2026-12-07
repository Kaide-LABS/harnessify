import { test } from "node:test";
import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { hostname, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runProcess } from "../../util/exec.ts";
import { defaultRunIndexDir, recordRunLocation, resolveRunLocation } from "./run-index.ts";

const MAIN_TS = fileURLToPath(new URL("../main.ts", import.meta.url));
const exists = (p: string): Promise<boolean> => access(p).then(() => true, () => false);
const DEAD_PID = 2147483646;

function sink(): { write(c: string): void; text(): string } {
  let s = "";
  return { write: (c) => void (s += c), text: () => s };
}

async function tempDir(t: { after(fn: () => Promise<void>): void }, prefix: string): Promise<string> {
  const dir = await realpath(await mkdtemp(join(tmpdir(), prefix)));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

/** A run folder under <repo>/.osa/runs/<id>: one event, optionally a final state and a foreground record. */
async function fakeRun(repo: string, id: string, o: { final?: "failed" | "completed"; foreground?: boolean } = {}): Promise<string> {
  const folder = join(repo, ".osa", "runs", id);
  await mkdir(folder, { recursive: true });
  const ev = (event: string) => JSON.stringify({ schema_version: 1, at: "2026-01-01T00:00:00Z", run_id: id, event, data: {} }) + "\n";
  await writeFile(join(folder, "events.jsonl"), ev("run_started") + ev("build_started"), "utf8");
  if (o.final === "failed") await writeFile(join(folder, "mcp-result.json"), JSON.stringify({ finished_at: "2026-01-01T00:01:00Z", report: null, error: "boom", cancelled: false }));
  if (o.final === "completed") await writeFile(join(folder, "mcp-result.json"), JSON.stringify({ finished_at: "2026-01-01T00:01:00Z", report: { ok: true, stage: "done" }, error: null, cancelled: false }));
  if (o.foreground === true) await writeFile(join(folder, "cli-run.json"), JSON.stringify({ runId: id, pid: DEAD_PID, host: hostname(), startedAt: "2026-01-01T00:00:00Z" }));
  return folder;
}

// ---- unit: the index ------------------------------------------------------------------------------------------------------------

test("a run recorded with a repo dir other than cwd resolves to that repo dir from anywhere", async (t) => {
  const home = await tempDir(t, "harnessify-home-");
  const repo = await tempDir(t, "harnessify-repo-");
  const elsewhere = await tempDir(t, "harnessify-cwd-");
  const index = defaultRunIndexDir(home);
  assert.equal(index, join(home, ".osa", "harnessify", "runs"));
  await fakeRun(repo, "r-1");
  const err = sink();
  await recordRunLocation(index, "r-1", repo, err);
  assert.equal(err.text(), "");
  assert.deepEqual(await resolveRunLocation(elsewhere, index, "r-1"), { repoDir: resolve(repo), runsDir: resolve(repo, ".osa", "runs") });
});

test("the cwd run folder wins over the index, and an unknown or invalid id resolves to cwd", async (t) => {
  const home = await tempDir(t, "harnessify-home-");
  const repo = await tempDir(t, "harnessify-repo-");
  const cwd = await tempDir(t, "harnessify-cwd-");
  const index = defaultRunIndexDir(home);
  await fakeRun(repo, "r-1");
  await fakeRun(cwd, "r-1");
  await recordRunLocation(index, "r-1", repo, sink());
  const here = { repoDir: resolve(cwd), runsDir: resolve(cwd, ".osa", "runs") };
  assert.deepEqual(await resolveRunLocation(cwd, index, "r-1"), here);
  assert.deepEqual(await resolveRunLocation(cwd, index, "no-such-run"), here);
  assert.deepEqual(await resolveRunLocation(cwd, index, "../x"), here);
  assert.deepEqual(await resolveRunLocation(cwd, join(home, "missing"), "r-1"), here);
});

test("an index entry whose run folder is gone, or that does not parse, resolves to cwd", async (t) => {
  const home = await tempDir(t, "harnessify-home-");
  const repo = await tempDir(t, "harnessify-repo-");
  const cwd = await tempDir(t, "harnessify-cwd-");
  const index = defaultRunIndexDir(home);
  await recordRunLocation(index, "gone", repo, sink());
  await writeFile(join(index, "bad.json"), "{not json", "utf8");
  const here = { repoDir: resolve(cwd), runsDir: resolve(cwd, ".osa", "runs") };
  assert.deepEqual(await resolveRunLocation(cwd, index, "gone"), here);
  assert.deepEqual(await resolveRunLocation(cwd, index, "bad"), here);
});

test("recording an invalid id writes nothing; a write failure is a warning only", async (t) => {
  const home = await tempDir(t, "harnessify-home-");
  const index = defaultRunIndexDir(home);
  await recordRunLocation(index, "../escape", home, sink());
  assert.equal(await exists(index), false);
  await mkdir(join(home, ".osa", "harnessify"), { recursive: true });
  await writeFile(index, "a file where the index folder should be", "utf8");
  const err = sink();
  await recordRunLocation(index, "r-1", home, err);
  assert.match(err.text(), /^warning: could not record the location of run r-1/);
});

// ---- end to end through src/cli/main.ts: verbs run from another cwd --------------------------------------------------------

async function e2e(t: { after(fn: () => Promise<void>): void }) {
  const home = await tempDir(t, "harnessify-home-");
  const repo = await tempDir(t, "harnessify-repo-");
  const elsewhere = await tempDir(t, "harnessify-cwd-");
  const env = { ...(process.env as Record<string, string>), HOME: home, USERPROFILE: home };
  const run = (cwd: string, args: string[]) => runProcess({ command: process.execPath, args: [MAIN_TS, ...args], cwd, env, timeoutMs: 120_000 });
  return { home, repo, elsewhere, run, index: defaultRunIndexDir(home) };
}

test("status, watch, resume and cancel find a run started with another repo dir from a different cwd", async (t) => {
  const { repo, elsewhere, run, index } = await e2e(t);
  await fakeRun(repo, "far-failed", { final: "failed" });
  const runningFolder = await fakeRun(repo, "far-running", { foreground: true });
  await recordRunLocation(index, "far-failed", repo, sink());
  await recordRunLocation(index, "far-running", repo, sink());

  const status = await run(elsewhere, ["status", "far-failed", "--json"]);
  assert.equal(status.exitCode, 0, status.stderr);
  const snap = JSON.parse(status.stdout) as { status: string; folder: string };
  assert.equal(snap.status, "failed");
  assert.equal(resolve(snap.folder), resolve(repo, ".osa", "runs", "far-failed"));

  const watch = await run(elsewhere, ["watch", "far-failed", "--json"]);
  assert.equal(watch.exitCode, 1, watch.stderr);
  assert.equal((JSON.parse(watch.stdout) as { status: string }).status, "failed");

  // Not a UUID and not planned through osa_plan: the default resume refuses it, which proves the run was found (not "unknown run").
  const resume = await run(elsewhere, ["resume", "far-failed"]);
  assert.equal(resume.exitCode, 1);
  assert.doesNotMatch(resume.stderr, /unknown run/);
  assert.match(resume.stderr, /was not planned through osa_plan/);

  // The recorded pid is not alive, so the default cancel records the run as cancelled without stopping anything.
  const cancel = await run(elsewhere, ["cancel", "far-running"]);
  assert.equal(cancel.exitCode, 0, cancel.stderr);
  assert.equal(await exists(join(runningFolder, "cancel-request.json")), true);
  assert.deepEqual(await readdir(join(elsewhere)), [], "nothing is written under the other cwd");
  const after = await run(elsewhere, ["status", "far-running", "--json"]);
  assert.equal((JSON.parse(after.stdout) as { status: string }).status, "cancelled");
});

test("a run in cwd is found as before, and an unknown id still exits 1", async (t) => {
  const { elsewhere, run } = await e2e(t);
  await fakeRun(elsewhere, "here-run", { final: "completed" });
  const status = await run(elsewhere, ["status", "here-run", "--json"]);
  assert.equal(status.exitCode, 0, status.stderr);
  assert.equal(resolve((JSON.parse(status.stdout) as { folder: string }).folder), resolve(elsewhere, ".osa", "runs", "here-run"));
  for (const verb of ["status", "watch", "resume", "cancel"]) {
    const r = await run(elsewhere, [verb, "no-such-run"]);
    assert.equal(r.exitCode, 1, `${verb}: ${r.stderr}`);
    assert.match(r.stderr, /unknown run no-such-run/);
  }
});
