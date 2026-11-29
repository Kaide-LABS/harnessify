// A monitored stop kills the whole provider process tree: no provider or grandchild PID may survive. Cross-platform with a direct spawn, and
// on Windows also behind an npm-shaped `.cmd` shim, which makes runProcess relaunch through cmd.exe.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { runProcess } from "./exec.ts";
import { isPidAlive } from "./process-tree.ts";
import { processTreeProbe } from "../dispatch/activity.ts";
import { fakeEnv, grandchildForever, writeScript } from "../dispatch/fake-provider-kit.test.ts";

interface Pids {
  readonly provider: number;
  readonly grandchild: number;
}

async function readPids(pidFile: string): Promise<Pids> {
  return JSON.parse(await readFile(pidFile, "utf8")) as Pids;
}

function killQuietly(pid: number): void {
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}

async function waitDead(pids: readonly number[], ms: number): Promise<number[]> {
  const end = Date.now() + ms;
  let alive = pids.filter(isPidAlive);
  while (alive.length > 0 && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 100));
    alive = pids.filter(isPidAlive);
  }
  return alive;
}

async function withTmp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "osa-treekill-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

test("AC21: a stop kills the provider and its grandchild", { timeout: 20_000 }, async () => {
  await withTmp(async (dir) => {
    const pidFile = join(dir, "pids.json");
    const script = await writeScript(dir, "gc.mjs", grandchildForever(pidFile));
    let pids: Pids | undefined;
    try {
      const raw = await runProcess({
        command: process.execPath,
        args: [script],
        cwd: dir,
        env: fakeEnv(),
        timeoutMs: 5000,
        activity: { stallMs: 5000, pollMs: 50, probes: [processTreeProbe()] },
      });
      assert.equal(raw.stop?.reason, "ceiling", "the ceiling decides (the stall window is not shorter)");
      pids = await readPids(pidFile);
      const alive = await waitDead([pids.provider, pids.grandchild], 5000);
      assert.deepStrictEqual(alive, [], "no provider or grandchild process remains");
    } finally {
      if (pids !== undefined) {
        killQuietly(pids.provider);
        killQuietly(pids.grandchild);
      }
    }
  });
});

test("AC21 (Windows): a stop kills the tree behind a cmd.exe .cmd shim", { timeout: 20_000, skip: process.platform !== "win32" }, async () => {
  await withTmp(async (dir) => {
    const pidFile = join(dir, "pids.json");
    const script = await writeScript(dir, "gc.mjs", grandchildForever(pidFile));
    await writeFile(join(dir, "fakeprov.cmd"), `@ECHO off\r\n"${process.execPath}" "${script}" %*\r\n`, "utf8");
    const env = fakeEnv();
    const pathKey = Object.keys(env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
    env[pathKey] = `${dir}${delimiter}${env[pathKey] ?? ""}`;
    let pids: Pids | undefined;
    try {
      const raw = await runProcess({
        command: "fakeprov",
        args: [],
        cwd: dir,
        env,
        timeoutMs: 5000,
        activity: { stallMs: 5000, pollMs: 50, probes: [processTreeProbe()] },
      });
      assert.equal(raw.stop?.reason, "ceiling", "the ceiling decides (the stall window is not shorter)");
      pids = await readPids(pidFile);
      const alive = await waitDead([pids.provider, pids.grandchild], 5000);
      assert.deepStrictEqual(alive, [], "no provider or grandchild process remains");
    } finally {
      if (pids !== undefined) {
        killQuietly(pids.provider);
        killQuietly(pids.grandchild);
      }
    }
  });
});
