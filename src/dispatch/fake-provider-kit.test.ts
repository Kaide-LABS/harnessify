// Shared helpers for the build-turn monitoring tests: fake provider CLIs written as Node ESM scripts at test time, plus a throwaway git
// repo. No test() calls live here; the `.test.ts` suffix only keeps the boundary scan from treating these generators as product code.

import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { runProcess } from "../util/exec.ts";
import type { RunProcessOptions } from "../util/exec.ts";
import { listProcessTable } from "../util/process-tree.ts";
import { seedRepoInto } from "../util/repo-template.test.ts";

/** Writes `source` to `<dir>/<name>` and returns its absolute path. */
export async function writeScript(dir: string, name: string, source: string): Promise<string> {
  const path = resolve(join(dir, name));
  await writeFile(path, source, "utf8");
  return path;
}

const sleepFn = "const sleep = (ms) => new Promise((r) => setTimeout(r, ms));";

/** Prints one line, then stays silent for `ms`, then exits 0. */
export function silentAfterHello(ms: number): string {
  return `${sleepFn}\nprocess.stdout.write("hello\\n");\nawait sleep(${String(ms)});\n`;
}

/** Writes a new file into `repo` every `everyMs` for `totalMs`, printing nothing; then exits 0. */
export function writeFilesEvery(repo: string, everyMs: number, totalMs: number): string {
  return [
    sleepFn,
    `import { writeFileSync } from "node:fs";`,
    `import { join } from "node:path";`,
    `const end = Date.now() + ${String(totalMs)};`,
    `let i = 0;`,
    `while (Date.now() < end) { writeFileSync(join(${JSON.stringify(repo)}, "work-" + String(i % 5) + ".txt"), "x".repeat(i + 1)); i += 1; await sleep(${String(everyMs)}); }`,
    "",
  ].join("\n");
}

/** Appends a line to `file` every `everyMs` for `totalMs`, printing nothing; then exits 0. */
export function appendEvery(file: string, everyMs: number, totalMs: number): string {
  return [
    sleepFn,
    `import { appendFileSync, mkdirSync } from "node:fs";`,
    `import { dirname } from "node:path";`,
    `mkdirSync(dirname(${JSON.stringify(file)}), { recursive: true });`,
    `const end = Date.now() + ${String(totalMs)};`,
    `while (Date.now() < end) { appendFileSync(${JSON.stringify(file)}, "{\\"event\\":1}\\n"); await sleep(${String(everyMs)}); }`,
    "",
  ].join("\n");
}

/** Makes an empty commit in `repo` every `everyMs` for `totalMs`, printing nothing; then exits 0. */
export function commitEvery(repo: string, everyMs: number, totalMs: number): string {
  return [
    sleepFn,
    `import { execFileSync } from "node:child_process";`,
    `const end = Date.now() + ${String(totalMs)};`,
    `let i = 0;`,
    `while (Date.now() < end) { execFileSync("git", ["commit", "-q", "--allow-empty", "-m", "fake " + String(i)], { cwd: ${JSON.stringify(repo)}, stdio: "ignore" }); i += 1; await sleep(${String(everyMs)}); }`,
    "",
  ].join("\n");
}

/** Spawns a silent `node -e` child that lives `childMs`, waits for it, then exits 0. Prints nothing itself. */
export function silentChild(childMs: number): string {
  return [
    `import { spawn } from "node:child_process";`,
    `const c = spawn(process.execPath, ["-e", "setTimeout(() => {}, ${String(childMs)})"], { stdio: "ignore", windowsHide: true });`,
    `c.on("exit", () => process.exit(0));`,
    "",
  ].join("\n");
}

/** Prints a line every `everyMs`, forever. */
export function printEvery(everyMs: number): string {
  return `setInterval(() => process.stdout.write("tick\\n"), ${String(everyMs)});\n`;
}

/** Spawns a long-lived child, writes `{ provider, grandchild }` PIDs as JSON to `pidFile`, then sleeps. Prints nothing. */
export function grandchildForever(pidFile: string): string {
  return [
    `import { spawn } from "node:child_process";`,
    `import { writeFileSync } from "node:fs";`,
    `const c = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", windowsHide: true });`,
    `writeFileSync(${JSON.stringify(pidFile)}, JSON.stringify({ provider: process.pid, grandchild: c.pid }));`,
    `setInterval(() => {}, 1000);`,
    "",
  ].join("\n");
}

/**
 * The environment for a fake provider: `process.env` without `NODE_TEST_CONTEXT`. The test runner sets that variable, and a child `node`
 * that inherits it reports through the runner's protocol instead of writing its own stdout, so a fake's output would never be seen.
 */
export function fakeEnv(extra: Readonly<Record<string, string>> = {}): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && k !== "NODE_TEST_CONTEXT") env[k] = v;
  }
  return { ...env, ...extra };
}

/**
 * The time limit of a test whose windows {@link loadScale} stretches. On an idle machine such a test takes two to five seconds, but at the
 * largest factor its fake runs and its stall or ceiling windows are five times as long, and it starts three or four processes (the fake, a
 * measurement, `taskkill`), each of which takes seconds on a loaded Windows machine, so 20 s was not enough; this leaves real headroom
 * over that worst case without letting a hung test run for minutes.
 */
export const STRETCHED_TEST_MS = 45_000;

/**
 * A factor (1..5) to stretch a test's injected windows by when the machine is loaded. The full suite runs many test files in parallel,
 * and there a bare `node` can take well over a second to start, longer than a 400 ms stall window, so a fake that has not even begun
 * would be judged stalled. Measured now, from one `node -e ""` start (and, with `git`, one `git --version` for a fake that runs git itself,
 * weighted four times, as a commit costs more than a start); 1 on an idle machine, so the windows stay exactly as written. The longest a stretched test can run is
 * therefore its windows times 5 plus a few process starts, which is what {@link STRETCHED_TEST_MS} allows for.
 *
 * It deliberately does not take a process-table snapshot (PowerShell on Windows, one to several seconds a call under load): a test whose
 * windows depend on how long a snapshot takes, because it runs the real process-tree probe, asks for it through {@link measureLoad}.
 */
export async function loadScale(o: { readonly git?: boolean } = {}): Promise<number> {
  return (await measureBoot(o)).k;
}

/** {@link loadScale}'s factor plus the measured duration of the slowest start it timed (a `node` start, or four times a `git` start with `git`). */
export async function measureBoot(o: { readonly git?: boolean } = {}): Promise<{ readonly k: number; readonly bootMs: number }> {
  const t0 = Date.now();
  await runProcess({ command: process.execPath, args: ["-e", ""], cwd: process.cwd(), env: fakeEnv(), timeoutMs: 30_000 });
  const bootMs = Date.now() - t0;
  let gitMs = 0;
  if (o.git === true) {
    const t1 = Date.now();
    await runProcess({ command: "git", args: ["--version"], cwd: process.cwd(), timeoutMs: 30_000 });
    gitMs = Date.now() - t1;
  }
  // A `git commit` (what a fake that runs git does) costs several times a `git --version`.
  const slowest = Math.max(bootMs, 4 * gitMs);
  // 250 ms per factor for a node start; for git the weighted figure counts against 400 ms, so an idle machine (about 70 ms a git start) stays at 1.
  // One timing cannot see a pause that comes later: a hosted Windows runner measures fast here and then takes a second for a `git commit` in the
  // test's loop. The factor therefore never drops below PLATFORM_FLOOR there.
  return { k: Math.max(PLATFORM_FLOOR, Math.min(5, Math.max(Math.ceil(bootMs / 250), Math.ceil((4 * gitMs) / 400)))), bootMs: slowest };
}

const PLATFORM_FLOOR = process.platform === "win32" ? 3 : 1;

/**
 * {@link loadScale} for a test whose fake commits in a loop: also times one real empty commit in `repo` (a repository like the test's own, with the same
 * index state), and sizes the factor so that the window outlasts the commits' interval (the fake's pause plus a commit) at three times that commit's cost.
 * The commit it makes stays in `repo`, so take it before anything that counts commits.
 */
export async function commitScale(repo: string): Promise<number> {
  const boot = await measureBoot();
  const t0 = Date.now();
  await runProcess({ command: "git", args: ["commit", "-q", "--allow-empty", "-m", "load probe"], cwd: repo, timeoutMs: 60_000 });
  return Math.max(boot.k, Math.min(5, Math.ceil((3 * (Date.now() - t0)) / 400)));
}

/** {@link measureBoot} plus the duration of one real process-table snapshot, for tests whose windows depend on the length of a probe round. */
export async function measureLoad(): Promise<{ readonly k: number; readonly snapshotMs: number; readonly bootMs: number }> {
  const { k: bootK, bootMs } = await measureBoot();
  const t1 = Date.now();
  await listProcessTable();
  const snapshotMs = Date.now() - t1;
  return { k: Math.max(bootK, Math.min(5, Math.ceil(snapshotMs / 1000))), snapshotMs, bootMs };
}

/**
 * `o` without the real process-tree probe, for a test whose stall or ceiling is not about that probe. Each of its rounds is a whole PowerShell (or
 * `ps`) snapshot, seconds on a loaded Windows machine, and a stall is only decided at the end of a round, so with it a short stall window is
 * decided late or not before the ceiling. The commit, file-change and session-log probes stay.
 */
export function withoutProcessTreeProbe(o: RunProcessOptions): RunProcessOptions {
  return o.activity === undefined ? o : { ...o, activity: { ...o.activity, probes: o.activity.probes.filter((p) => p.kind !== "child_process") } };
}

/** A process table in which the monitored process has no children: a process-tree probe that does not start PowerShell or `ps`. */
export const noChildProcesses: typeof listProcessTable = () => Promise.resolve({ rows: [] });

/** `git init` plus a local user config: a private copy of a repository built once per test process (see repo-template.test.ts). */
export async function initRepo(dir: string): Promise<void> {
  await seedRepoInto(dir, { email: "test@example.com", name: "OSA Test" });
}
