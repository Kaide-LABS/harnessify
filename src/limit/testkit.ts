// Shared by the tests: small git repositories, a repeatable random source, the command line.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure } from "./measure.ts";
import type { Measure, Options } from "./measure.ts";
import { readChanges } from "./tree.ts";

export type Files = Record<string, string | Buffer | null>;
export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export const git = (dir: string, ...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", "-c", "protocol.file.allow=always", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

const made: string[] = [];
process.on("exit", () => {
  // On Windows a git that was stopped can hold its folder a moment longer.
  for (const dir of made) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
/** A folder that is removed when the test file has run. */
export function tmp(): string {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "hfy-limit-")));
  made.push(dir);
  return dir;
}

/** Writes files; null deletes one. */
export function put(dir: string, files: Files): void {
  for (const [p, t] of Object.entries(files)) {
    const f = join(dir, p);
    if (t === null) rmSync(f, { recursive: true });
    else {
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, t);
    }
  }
}
export function commit(dir: string, files: Files = {}): string {
  put(dir, files);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "--allow-empty", "-m", "c");
  return git(dir, "rev-parse", "HEAD");
}
export function repo(files: Files = {}): string {
  const dir = tmp();
  git(dir, "init", "-q", "-b", "main");
  commit(dir, files);
  return dir;
}
export const size = (dir: string, base = "HEAD", head?: string, options?: Options): Measure => measure(readChanges(dir, base, head), options);
/** The measure of one change, committed in a repository of its own. */
export function change(before: Files, after: Files, options?: Options): Measure {
  const dir = repo(before);
  commit(dir, after);
  return size(dir, "HEAD~1", "HEAD", options);
}

/** The same without git. */
export function memory(before: Record<string, string>, after: Record<string, string>, options?: Options): Measure {
  const side = (t: string | undefined) => (t === undefined ? null : { text: t, bytes: t.length });
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return measure({ changes: paths.map((path) => ({ path, old: side(before[path]), now: side(after[path]) })), notes: [] }, options);
}

export const cli = (...args: string[]) => spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/limit/cli.ts"), ...args], { encoding: "utf8", maxBuffer: 1 << 28 });

/** mulberry32 */
export function random(seed: number): (below: number) => number {
  let a = seed >>> 0;
  return (below) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}
