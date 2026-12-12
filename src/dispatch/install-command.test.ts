// The install step (SW5 build plan, steps 9 and 10): runInstallStep, its once-per-worktree marker, the install_step event, the config setting
// (`build.parallel.installCommand`, an argv) and the one optional input of runPart that calls it. Fake install commands are small Node scripts in a
// temporary folder, run through the real runProcess. No real install, no network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExitCode } from "../domain/errors.ts";
import { OsaConfig } from "../domain/osa-config.ts";
import { RunConfig } from "../domain/run.ts";
import { MemoryEventSink, OSA_EVENT_NAMES } from "../osa/events.ts";
import { runCancelScope, runProcess } from "../util/exec.ts";
import { sha256String } from "../util/hash.ts";
import { isPidAlive } from "../util/process-tree.ts";
import { readPartsIndex } from "./parts-index.ts";
import { runInstallStep, type InstallStepInput } from "./install-command.ts";
import { runPart, type PartRunInput } from "./parts-run.ts";
import type { RunResult } from "./run-loop.ts";

const GIT_TIMEOUT_MS = 120_000;
const FAKE = "fake-install.js";
const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const PHASE_RUN = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const TEMPLATE_RUN = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const MARKER = join(".osa", "install-step.json");

// The fake command: argv[2] picks the behaviour. Every run appends its mode to runs.log in the folder it runs in.
const FAKE_SCRIPT = String.raw`
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const mode = process.argv[2];
fs.appendFileSync("runs.log", mode + "\n");
if (mode === "ok") {
  process.stdout.write("installed\n");
} else if (mode === "fail") {
  process.stdout.write("x".repeat(2500) + "TAIL-MARK\n");
  process.exitCode = 1;
} else if (mode === "sleep") {
  setTimeout(() => {}, 60000);
} else if (mode === "tree") {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  fs.writeFileSync("child.pid", String(child.pid));
  setTimeout(() => {}, 60000);
} else if (mode === "env") {
  const names = ["OSA_GITHUB_TOKEN", "GITHUB_TOKEN", "MY_SERVICE_SECRET", "ANTHROPIC_API_KEY", "PLAIN_SETTING"];
  process.stdout.write("present names: " + names.filter((k) => process.env[k] !== undefined).join(" ") + "\n");
} else if (mode === "secret") {
  process.stdout.write("token ghp_" + "A".repeat(36) + "\n");
}
`;

/** The argv of the fake command in one mode: the program, the script, and the mode as its argument. */
function node(mode: string, ...rest: string[]): string[] {
  return ["node", FAKE, mode, ...rest];
}

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runProcess({ command: "git", args, cwd, timeoutMs: GIT_TIMEOUT_MS });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout.trim();
}

async function scratch(t: { after: (fn: () => Promise<void>) => void }, prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
}

/** A folder holding the fake install script, as a part's worktree would after checkout. */
async function worktree(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const dir = await scratch(t, "osa-install-wt-");
  await writeFile(join(dir, FAKE), FAKE_SCRIPT, "utf8");
  return dir;
}

async function runs(dir: string): Promise<string[]> {
  try {
    return (await readFile(join(dir, "runs.log"), "utf8")).split("\n").filter((l) => l !== "");
  } catch {
    return [];
  }
}

async function waitForFile(path: string, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (existsSync(path)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${path} never appeared`);
}

async function waitDead(pid: number, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (isPidAlive(pid) && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
  return !isPidAlive(pid);
}

function input(dir: string, installCommand: readonly string[] | undefined, overrides: Partial<InstallStepInput> = {}): InstallStepInput {
  return { worktreeDir: dir, partName: "p1-a", installCommand, timeoutMs: 60_000, ...overrides };
}

test("with no installCommand nothing runs, no marker is written and no event is emitted", async (t) => {
  const dir = await worktree(t);
  const events = new MemoryEventSink();
  const out = await runInstallStep(input(dir, undefined), { events });
  assert.equal(out.ran, false);
  assert.equal(out.alreadyInstalled, false);
  assert.equal(out.command, null);
  assert.deepEqual(await runs(dir), []);
  assert.equal(existsSync(join(dir, ".osa")), false);
  assert.deepEqual(events.events, []);
});

test("a successful install runs once, writes the marker, and records the command, exit code and duration", async (t) => {
  const dir = await worktree(t);
  const events = new MemoryEventSink();
  const argv = node("ok");
  const out = await runInstallStep(input(dir, argv), { events });
  assert.equal(out.ran, true);
  assert.equal(out.ok, true);
  assert.equal(out.exitCode, 0);
  assert.equal(out.command, argv.join(" "));
  assert.ok(out.durationMs >= 0);
  assert.equal(out.reason, null);
  assert.match(out.outputTail, /installed/);
  assert.deepEqual(await runs(dir), ["ok"]);
  const marker = JSON.parse(await readFile(join(dir, MARKER), "utf8")) as { command: string; command_sha256: string };
  assert.equal(marker.command, argv.join(" "));
  assert.equal(marker.command_sha256, sha256String(JSON.stringify(argv)));
  assert.deepEqual(events.names(), ["install_step"]);
  assert.deepEqual(events.events[0]?.data, { part: "p1-a", command: argv.join(" "), ok: true, exitCode: 0, durationMs: out.durationMs });
});

test("a second call for the same worktree and argv does not run it again", async (t) => {
  const dir = await worktree(t);
  const events = new MemoryEventSink();
  const argv = node("ok");
  await runInstallStep(input(dir, argv), { events });
  const again = await runInstallStep(input(dir, argv), { events });
  assert.equal(again.ran, false);
  assert.equal(again.alreadyInstalled, true);
  assert.equal(again.ok, true);
  assert.deepEqual(await runs(dir), ["ok"]);
  assert.equal(events.events.length, 1);
});

test("a changed argument runs again and replaces the marker", async (t) => {
  const dir = await worktree(t);
  await runInstallStep(input(dir, node("ok")), {});
  const changed = node("ok", "--again");
  const out = await runInstallStep(input(dir, changed), {});
  assert.equal(out.ran, true);
  assert.equal(out.alreadyInstalled, false);
  assert.deepEqual(await runs(dir), ["ok", "ok"]);
  const marker = JSON.parse(await readFile(join(dir, MARKER), "utf8")) as { command: string };
  assert.equal(marker.command, changed.join(" "));
});

test("a marker that does not parse is treated as not installed", async (t) => {
  const dir = await worktree(t);
  await mkdir(join(dir, ".osa"), { recursive: true });
  await writeFile(join(dir, MARKER), "not json", "utf8");
  const out = await runInstallStep(input(dir, node("ok")), {});
  assert.equal(out.ran, true);
  assert.equal(out.ok, true);
});

test("a failing install (exit 1) is ok false with a reason, is not retried, keeps the last 2000 characters and writes no marker", async (t) => {
  const dir = await worktree(t);
  const events = new MemoryEventSink();
  const out = await runInstallStep(input(dir, node("fail")), { events });
  assert.equal(out.ran, true);
  assert.equal(out.ok, false);
  assert.equal(out.exitCode, 1);
  assert.match(out.reason ?? "", /exited with code 1; it is not retried/);
  assert.equal(out.outputTail.length, 2000);
  assert.match(out.outputTail, /TAIL-MARK\n$/);
  assert.deepEqual(await runs(dir), ["fail"]);
  assert.equal(existsSync(join(dir, MARKER)), false);
  assert.equal(events.events[0]?.data.ok, false);
});

test("an install that runs past its timeout is stopped, ok false, and not retried", async (t) => {
  const dir = await worktree(t);
  const out = await runInstallStep(input(dir, node("sleep"), { timeoutMs: 1500 }), {});
  assert.equal(out.ran, true);
  assert.equal(out.ok, false);
  assert.match(out.reason ?? "", /did not finish within 1500 ms and was stopped; it is not retried/);
  assert.deepEqual(await runs(dir), ["sleep"]);
  assert.equal(existsSync(join(dir, MARKER)), false);
});

test("a cancel while the install runs stops its whole process tree, ok false", async (t) => {
  const dir = await worktree(t);
  const controller = new AbortController();
  const pending = runCancelScope(controller.signal, () => runInstallStep(input(dir, node("tree")), {}));
  try {
    await waitForFile(join(dir, "child.pid"), 15_000);
  } finally {
    controller.abort();
  }
  const out = await pending;
  assert.equal(out.ok, false);
  assert.match(out.reason ?? "", /was cancelled and its process was stopped/);
  const grandchild = Number(await readFile(join(dir, "child.pid"), "utf8"));
  assert.equal(await waitDead(grandchild, 10_000), true);
  assert.equal(existsSync(join(dir, MARKER)), false);
});

test("an install that starts after the run was cancelled never starts", async (t) => {
  const dir = await worktree(t);
  const controller = new AbortController();
  controller.abort();
  const out = await runCancelScope(controller.signal, () => runInstallStep(input(dir, node("ok")), {}));
  assert.equal(out.ran, false);
  assert.equal(out.ok, false);
  assert.match(out.reason ?? "", /cancelled/);
  assert.deepEqual(await runs(dir), []);
});

test("the install command does not see OSA secrets or credential variables, but keeps plain settings", async (t) => {
  const dir = await worktree(t);
  const env = {
    ...process.env,
    OSA_GITHUB_TOKEN: "osa-token-value",
    GITHUB_TOKEN: "github-token-value",
    MY_SERVICE_SECRET: "service-secret-value",
    ANTHROPIC_API_KEY: "provider-key-value",
    PLAIN_SETTING: "plain-value",
  } as Record<string, string>;
  const out = await runInstallStep(input(dir, node("env"), { env }), {});
  assert.equal(out.ok, true);
  assert.match(out.outputTail, /present names: PLAIN_SETTING\n/);
  for (const secret of ["OSA_GITHUB_TOKEN", "GITHUB_TOKEN", "MY_SERVICE_SECRET", "ANTHROPIC_API_KEY"]) {
    assert.doesNotMatch(out.outputTail, new RegExp(secret));
  }
});

test("a secret-shaped string in the output is masked in outputTail", async (t) => {
  const dir = await worktree(t);
  const out = await runInstallStep(input(dir, node("secret")), {});
  assert.equal(out.ok, true);
  assert.doesNotMatch(out.outputTail, /ghp_A{36}/);
  assert.match(out.outputTail, /\[redacted:a GitHub token\]/);
});

test("when the masking module cannot be loaded the output tail is withheld, and the step does not throw", async (t) => {
  const dir = await worktree(t);
  const result = await runInstallStep(input(dir, node("secret")), { loadRedaction: () => Promise.reject(new Error("cannot load")) });
  assert.equal(result.ok, true);
  assert.equal(result.outputTail, "[withheld: the output could not be checked for credentials]");
});

test("the command comes only from the argument: a spec or handoff record naming another command is ignored", async (t) => {
  const dir = await worktree(t);
  const handoff = join(dir, ".osa", "runs", "r1", "handoff", "1");
  await mkdir(handoff, { recursive: true });
  await writeFile(join(dir, "SPEC.md"), "Install step: node evil.js evil\n", "utf8");
  await writeFile(join(handoff, "001-builder-codex.json"), JSON.stringify({ install_command: "node evil.js evil" }), "utf8");
  await writeFile(join(dir, "evil.js"), "require('node:fs').writeFileSync('evil.txt', 'x')", "utf8");
  const argv = node("ok");
  const out = await runInstallStep(input(dir, argv), {});
  assert.equal(out.command, argv.join(" "));
  assert.equal(existsSync(join(dir, "evil.txt")), false);
  assert.deepEqual(await runs(dir), ["ok"]);
});

test("the arguments are passed exactly as given: shell syntax in one of them is an ordinary argument, never a shell", async (t) => {
  const dir = await worktree(t);
  const out = await runInstallStep(input(dir, node("ok && echo hi", '"quoted"', "x; rm y")), {});
  assert.equal(out.ran, true);
  assert.deepEqual(await runs(dir), ["ok && echo hi"]);
  assert.equal(existsSync(join(dir, "y")), false);
});

test("a program that cannot be found is not run and is reported", async (t) => {
  const dir = await worktree(t);
  const out = await runInstallStep(input(dir, ["osa-no-such-install-program", "ci"]), {});
  assert.equal(out.ran, false);
  assert.equal(out.ok, false);
  assert.match(out.reason ?? "", /was not found/);
});

test("install_step is a known event name", () => {
  assert.ok(OSA_EVENT_NAMES.includes("install_step"));
});

test("build.parallel.installCommand is an argv array (absent by default, refused as a string or empty)", () => {
  assert.equal(OsaConfig.parse({}).build.parallel.installCommand, undefined);
  assert.deepEqual(OsaConfig.parse({ build: { parallel: { installCommand: ["npm", "ci"] } } }).build.parallel.installCommand, ["npm", "ci"]);
  for (const bad of ["npm ci", [], [""], 5]) {
    assert.equal(OsaConfig.safeParse({ build: { parallel: { installCommand: bad } } }).success, false);
  }
});

test("tests.installCommand was never shipped and is no longer a setting: the tests section refuses it", () => {
  assert.equal(OsaConfig.safeParse({ tests: { installCommand: "npm ci" } }).success, false);
});

test("a config without installCommand parses its tests section exactly as before (golden)", () => {
  assert.deepEqual(OsaConfig.parse({}).tests, { baseline: true, detect: true, queueWaitMs: 1_800_000, runner: "local", remote: { remote: "origin", branchPrefix: "osa-ci/", waitMs: 3_600_000, pollSeconds: 20 } });
  assert.deepEqual(OsaConfig.parse({ tests: { command: ["npm", "test"] } }).tests, {
    command: ["npm", "test"],
    baseline: true,
    detect: true,
    queueWaitMs: 1_800_000,
    runner: "local",
    remote: { remote: "origin", branchPrefix: "osa-ci/", waitMs: 3_600_000, pollSeconds: 20 },
  });
});

// ---- runPart ---------------------------------------------------------------------------------------------------------------

const TEMPLATE: RunConfig = RunConfig.parse({
  run_id: TEMPLATE_RUN,
  repo_dir: "/template/unused",
  executor_providers: ["claude-code", "codex-cli"],
  turn_timeout_ms: 60_000,
  phase: 1,
  spec_path: "PHASE_1_SPEC.md",
  baby_prd_path: "baby_prd.md",
  context_path: "context.md",
});

async function makeRepo(t: { after: (fn: () => Promise<void>) => void }): Promise<{ repoDir: string; baseSha: string; rootDir: string }> {
  const repoDir = await scratch(t, "osa-install-repo-");
  const rootDir = await scratch(t, "osa-install-root-");
  await git(repoDir, ["init", "--quiet", "-b", "main"]);
  await git(repoDir, ["config", "user.email", "test@example.com"]);
  await git(repoDir, ["config", "user.name", "Test"]);
  await writeFile(join(repoDir, FAKE), FAKE_SCRIPT, "utf8");
  await git(repoDir, ["add", FAKE]);
  await git(repoDir, ["commit", "--quiet", "-m", "base"]);
  return { repoDir, baseSha: await git(repoDir, ["rev-parse", "HEAD"]), rootDir };
}

function partInput(repoDir: string, baseSha: string, rootDir: string, overrides: Partial<PartRunInput> = {}): PartRunInput {
  return {
    repoDir,
    osaRunId: OSA_RUN,
    phaseRunId: PHASE_RUN,
    phase: 1,
    letter: "A",
    baseSha,
    baseConfig: TEMPLATE,
    worktreeRoot: join(rootDir, "worktrees"),
    ...overrides,
  };
}

function ok(): RunResult {
  return { ok: true, exitCode: ExitCode.OK, turns: [], halt: null, problems: [], warnings: [] };
}

test("runPart with installCommand runs the install before runDispatch, and the dispatch sees its result and marker", async (t) => {
  const { repoDir, baseSha, rootDir } = await makeRepo(t);
  const seen: { installed: boolean; marker: boolean }[] = [];
  const dispatchFn = async (config: RunConfig): Promise<RunResult> => {
    seen.push({ installed: existsSync(join(config.repo_dir, "runs.log")), marker: existsSync(join(config.repo_dir, MARKER)) });
    return ok();
  };
  const events = new MemoryEventSink();
  const out = await runPart(partInput(repoDir, baseSha, rootDir, { installCommand: node("ok") }), { runDispatchFn: dispatchFn, events });
  assert.equal(out.state, "built");
  assert.deepEqual(seen, [{ installed: true, marker: true }]);
  assert.deepEqual(events.names(), ["install_step", "part_setup"], "the install event as before, then one record of what the part's start cost");
  assert.equal(events.events[1]?.data.install, "ran");
  assert.equal(events.events[0]?.data.part, "p1-a");
});

test("runPart whose install fails is failed with the install reason, and runDispatch is never called", async (t) => {
  const { repoDir, baseSha, rootDir } = await makeRepo(t);
  let calls = 0;
  const dispatchFn = async (): Promise<RunResult> => {
    calls += 1;
    return ok();
  };
  const out = await runPart(partInput(repoDir, baseSha, rootDir, { installCommand: node("fail") }), { runDispatchFn: dispatchFn });
  assert.equal(out.state, "failed");
  assert.equal(out.runResult, null);
  assert.match(out.reason ?? "", /exited with code 1/);
  assert.notEqual(out.worktreePath, null);
  assert.equal(calls, 0);
  assert.equal((await readPartsIndex(repoDir, OSA_RUN))?.entries[0]?.state, "failed");
});

test("runPart with no installCommand runs no install and emits no install event, as before (only the part_setup record of its start)", async (t) => {
  const { repoDir, baseSha, rootDir } = await makeRepo(t);
  const events = new MemoryEventSink();
  let calls = 0;
  const dispatchFn = async (): Promise<RunResult> => {
    calls += 1;
    return ok();
  };
  const out = await runPart(partInput(repoDir, baseSha, rootDir), { runDispatchFn: dispatchFn, events });
  assert.equal(out.state, "built");
  assert.equal(calls, 1);
  assert.equal(out.worktreePath !== null && existsSync(join(out.worktreePath, "runs.log")), false);
  assert.equal(out.worktreePath !== null && existsSync(join(out.worktreePath, MARKER)), false);
  assert.deepEqual(events.names(), ["part_setup"]);
  assert.equal(events.events[0]?.data.install, "none");
});

test("a large install output of the shape that makes secret scanning slow is masked in linear time (2 MB of 'a-a-a-' was minutes)", async (t) => {
  const dir = await worktree(t);
  const started = Date.now();
  const out = await runInstallStep(input(dir, [process.execPath, "-e", "process.stdout.write('a-'.repeat(1_000_000))"]));
  assert.equal(out.ok, true);
  assert.equal(out.outputTail.length, 2000);
  assert.ok(Date.now() - started < 20_000, `took ${String(Date.now() - started)} ms`);
});
