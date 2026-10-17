import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { ExitCode, UsageError } from "../domain/errors.ts";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import { MemoryEventSink } from "./events.ts";
import { runOsaCommand, renderOsaRunReport } from "./pipeline.ts";
import type { LockChoice, LockIO } from "./lock.ts";
import { samplePrd, scriptedTextCall, tempGitRepo } from "./fixtures.test.ts";

function io(choices: LockChoice[]): LockIO {
  const q = [...choices];
  return { show: () => undefined, choose: () => Promise.resolve(q.shift() ?? "cancel"), edit: () => Promise.resolve() };
}

const RUN_ID = "11111111-1111-4111-8111-111111111111";

test("osa '<prompt>' --yes with no risky assumptions: intake -> auto-lock -> PRD committed at a tracked path", async () => {
  const repoDir = await tempGitRepo();
  const { call, requests } = scriptedTextCall([JSON.stringify(samplePrd())]);
  const events = new MemoryEventSink(RUN_ID);
  const report = await runOsaCommand(
    { prompt: "make me a word counter", files: [], repoDir, yes: true, json: false },
    { textCall: call, events, io: io([]), interactive: false, runId: RUN_ID, config: defaultOsaConfig() },
  );
  assert.equal(report.ok, true);
  assert.equal(report.lock, "locked");
  assert.equal(report.exit_code, ExitCode.OK);
  assert.equal(report.prd_path, `runs/${RUN_ID}/baby-prd.md`);
  assert.equal(requests.length, 1, "exactly one model call: no follow-up questions");
  assert.deepEqual(events.names().filter((n) => n === "assumptions_generated" || n === "prd_locked"), ["assumptions_generated", "prd_locked"]);
  // Committed: the harness hashes artifacts_read at head_before, so the PRD must be in git.
  const tracked = execFileSync("git", ["ls-files", report.prd_path as string], { cwd: repoDir }).toString().trim();
  assert.equal(tracked, report.prd_path);
  const log = execFileSync("git", ["log", "-1", "--format=%B"], { cwd: repoDir }).toString();
  assert.match(log, /lock baby PRD/);
  assert.ok(!/Co-Authored-By|Generated with/i.test(log), "commits stay neutral (B8)");
  assert.match(await readFile(`${repoDir}/${report.prd_path as string}`, "utf8"), /## TL;DR/);
});

test("osa --yes with a risky assumption: stops at the lock, exit 19, nothing committed, no spec/build stage reached", async () => {
  const repoDir = await tempGitRepo();
  const before = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoDir }).toString().trim();
  const { call } = scriptedTextCall([JSON.stringify(samplePrd({ risky: true }))]);
  const report = await runOsaCommand(
    { prompt: "make me a word counter", files: [], repoDir, yes: true, json: false },
    { textCall: call, events: new MemoryEventSink(RUN_ID), io: io([]), interactive: false, runId: RUN_ID, config: defaultOsaConfig() },
  );
  assert.equal(report.ok, false);
  assert.equal(report.lock, "refused");
  assert.equal(report.exit_code, ExitCode.PRD_LOCK_REFUSED);
  assert.equal(report.assumptions.risky, 1);
  assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoDir }).toString().trim(), before, "no commit was made");
  assert.match(renderOsaRunReport(report), /stopped at the lock/);
});

test("interactive: Cancel -> exit 22 and nothing committed; Lock -> committed", async () => {
  const repoDir = await tempGitRepo();
  const { call } = scriptedTextCall([JSON.stringify(samplePrd({ risky: true }))]);
  const common = { textCall: call, events: new MemoryEventSink(RUN_ID), interactive: true, runId: RUN_ID, config: defaultOsaConfig() };
  const cancelled = await runOsaCommand({ prompt: "x y", files: [], repoDir, yes: false, json: false }, { ...common, io: io(["cancel"]) });
  assert.equal(cancelled.exit_code, ExitCode.LOCK_CANCELLED);
  const locked = await runOsaCommand({ prompt: "x y", files: [], repoDir, yes: false, json: false }, { ...common, runId: "22222222-2222-4222-8222-222222222222", io: io(["lock"]) });
  assert.equal(locked.lock, "locked");
  assert.equal(locked.assumptions.risky, 1, "the operator may knowingly lock a PRD that still has risky assumptions");
});

test("without --yes and without a terminal, the run is refused BEFORE any model call", async () => {
  const repoDir = await tempGitRepo();
  const { call, requests } = scriptedTextCall(["{}"]);
  await assert.rejects(
    runOsaCommand({ prompt: "a b", files: [], repoDir, yes: false, json: false }, { textCall: call, interactive: false, runId: RUN_ID, config: defaultOsaConfig() }),
    (e: unknown) => e instanceof UsageError && /--yes/.test(e.message),
  );
  assert.equal(requests.length, 0);
});

test("a directory that is not a git repo is refused with a plain explanation, before any model call", async () => {
  const { mkdtemp } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(`${tmpdir()}/osa-nogit-`);
  const { call, requests } = scriptedTextCall(["{}"]);
  await assert.rejects(
    runOsaCommand({ prompt: "a b", files: [], repoDir: dir, yes: true, json: false }, { textCall: call, interactive: false, runId: RUN_ID, config: defaultOsaConfig() }),
    (e: unknown) => e instanceof UsageError && /git init/.test(e.message),
  );
  assert.equal(requests.length, 0);
});

test("--file contents reach intake; an unreadable --file is a UsageError", async () => {
  const repoDir = await tempGitRepo();
  const { call, requests } = scriptedTextCall([JSON.stringify(samplePrd())]);
  await runOsaCommand(
    { prompt: "use the notes", files: ["README.md"], repoDir, yes: true, json: false },
    { textCall: call, events: new MemoryEventSink(RUN_ID), io: io([]), interactive: false, runId: RUN_ID, config: defaultOsaConfig() },
  );
  assert.match(requests[0]?.req.prompt ?? "", /ATTACHED FILE: README\.md[\s\S]*# fixture/);
  await assert.rejects(
    runOsaCommand({ prompt: "use the notes", files: ["nope.md"], repoDir, yes: true, json: false }, { textCall: call, interactive: false, runId: RUN_ID, config: defaultOsaConfig() }),
    UsageError,
  );
});

test("project memory, when enabled and provided, is passed to intake", async () => {
  const repoDir = await tempGitRepo();
  const { call, requests } = scriptedTextCall([JSON.stringify(samplePrd())]);
  await runOsaCommand(
    { prompt: "a b", files: [], repoDir, yes: true, json: false },
    {
      textCall: call,
      events: new MemoryEventSink(RUN_ID),
      io: io([]),
      interactive: false,
      runId: RUN_ID,
      config: defaultOsaConfig(),
      readMemory: () => Promise.resolve("- always use pnpm"),
    },
  );
  assert.match(requests[0]?.req.prompt ?? "", /always use pnpm/);
});
