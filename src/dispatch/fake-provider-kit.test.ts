// Shared helpers for the build-turn monitoring tests: fake provider CLIs written as Node ESM scripts at test time, plus a throwaway git
// repo. No test() calls live here; the `.test.ts` suffix only keeps the boundary scan from treating these generators as product code.

import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { runProcess } from "../util/exec.ts";
import { listProcessTable } from "../util/process-tree.ts";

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
 * A factor (1..5) to stretch a test's injected windows by when the machine is loaded. The full suite runs many test files in parallel,
 * and there a bare `node` can take well over a second to start, longer than a 400 ms stall window, so a fake that has not even begun
 * would be judged stalled. A probe round also lasts as long as one process-table snapshot (PowerShell on Windows, often over a second),
 * and a stall can only be decided after two rounds. Measured from one `node -e ""` start and one snapshot; 1 on an idle machine, so the
 * windows stay exactly as written.
 */
export async function loadScale(): Promise<number> {
  return (await measureLoad()).k;
}

/** {@link loadScale}'s factor plus the measured duration of one process-table snapshot, for tests whose windows depend on round length. */
export async function measureLoad(): Promise<{ readonly k: number; readonly snapshotMs: number; readonly bootMs: number }> {
  const t0 = Date.now();
  await runProcess({ command: process.execPath, args: ["-e", ""], cwd: process.cwd(), env: fakeEnv(), timeoutMs: 30_000 });
  const t1 = Date.now();
  await listProcessTable();
  const t2 = Date.now();
  return { k: Math.max(1, Math.min(5, Math.max(Math.ceil((t1 - t0) / 250), Math.ceil((t2 - t1) / 1000)))), snapshotMs: t2 - t1, bootMs: t1 - t0 };
}

/** `git init` plus a local user config, through runProcess. */
export async function initRepo(dir: string): Promise<void> {
  const git = async (args: readonly string[]): Promise<void> => {
    const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 15_000 });
    if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  };
  await git(["init", "-q"]);
  await git(["config", "user.email", "test@example.com"]);
  await git(["config", "user.name", "OSA Test"]);
  await git(["config", "commit.gpgsign", "false"]);
}
