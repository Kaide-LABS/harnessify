// Shared by the tests: small git repositories, a repeatable random source, the command line.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs, { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure, weigh } from "./measure.ts";
import type { Measure, Options } from "./measure.ts";
import { readChanges } from "./tree.ts";

export type Files = Record<string, string | Buffer | null>;
export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** git's automatic cleanup runs on after the command that started it, and then removing the folder fails now and then (ENOTEMPTY). */
const NO_CLEANUP = ["-c", "gc.auto=0", "-c", "maintenance.auto=false"];
export const git = (dir: string, ...args: string[]): string =>
  execFileSync("git", [...NO_CLEANUP, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", "-c", "protocol.file.allow=always", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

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
  const w = weigh({ changes: paths.map((path) => ({ path, old: side(before[path]), now: side(after[path]) })), notes: [] }, options);
  w.evidence(); // so that whatever is fed to one is fed to the other
  return w.measure;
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

/** The rule of the spec's tables: refused above the budget and its slack, and a plan from 300 units on. */
export const AT_BUDGET = { refuse_at: "budget", plan_above: 300, margin: 0, cut_up_to: 0 } as const;
/** A repository, a folder for records and one for settings, and commands run there as a host would. */
export interface Desk { readonly dir: string; readonly home: string; readonly env: NodeJS.ProcessEnv; run(...args: string[]): Ran; json(...args: string[]): Record<string, any>; settings(all: object): void; records(): string }
export interface Ran { readonly status: number | null; readonly stdout: string; readonly stderr: string }
export function desk(files: Files | null = { "a.ts": "let a = 1;\n" }, settings: object = {}): Desk {
  const dir = files === null ? tmp() : repo(files);
  const home = tmp();
  const env = { ...process.env, XDG_STATE_HOME: join(home, "state"), XDG_CONFIG_HOME: join(home, "config"), HFY_LIMIT: "1", CLAUDE_CODE_SESSION_ID: undefined, CLAUDE_PROJECT_DIR: undefined };
  const run = (...args: string[]): Ran => spawnSync(process.execPath, ["--no-warnings", CLI, ...args, "--repo", dir], { encoding: "utf8", env });
  const d: Desk = {
    dir, home, env, run,
    json: (...args) => {
      const r = run(...args);
      if (r.status !== 0 && r.status !== 3) throw new Error(`${args.join(" ")}: ${r.stderr}`);
      return JSON.parse(r.stdout) as Record<string, any>;
    },
    settings: (all) => put(home, { "config/hfy-limit/config.json": JSON.stringify({ ...AT_BUDGET, ...all }) }),
    records: () => join(home, "state/hfy-limit", readdirSync(join(home, "state/hfy-limit")).find((f) => /^[0-9a-f]{16}$/.test(f)) as string),
  };
  d.settings(settings);
  return d;
}
export const CLI = join(ROOT, "src/limit/cli.ts");

/** Runs a command without waiting for it here. `meddle` sets the variables of meddle.mjs. */
export const later = (d: Desk, args: readonly string[], meddle?: Record<string, string>): Promise<Ran> =>
  new Promise((done) => {
    const loaded = meddle === undefined ? [] : ["--import", new URL("./meddle.mjs", import.meta.url).href];
    const p = spawn(process.execPath, ["--no-warnings", ...loaded, CLI, ...args, "--repo", d.dir], { env: { ...d.env, ...meddle } });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (b) => (stdout += b));
    p.stderr.on("data", (b) => (stderr += b));
    p.on("close", (status) => done({ status, stdout, stderr }));
  });
/** Many commands at the same moment. */
export const together = (d: Desk, all: readonly (readonly string[])[]): Promise<Ran[]> => Promise.all(all.map((args) => later(d, args)));

/** Every file under a folder with a hash of its content. */
export const print = (dir: string): Record<string, string> =>
  Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort().map((f) => [f, createHash("sha256").update(readFileSync(f)).digest("hex")]));

/** Runs `work` while the first `times` renames onto `file` are refused as Windows does when another process has it open for a moment. Gives the number of tries. */
export function refused(times: number, file: string, work: () => void): number {
  const real = fs.renameSync;
  const system = Object.getOwnPropertyDescriptor(process, "platform") as PropertyDescriptor;
  const back = (): void => void Object.defineProperty(process, "platform", system);
  let tries = 0;
  fs.renameSync = (from, to) => {
    back();
    if (to !== file || ++tries > times) return real(from, to);
    Object.defineProperty(process, "platform", { ...system, value: "win32" }); // only until the next try: the rest of the program is on its own system
    throw Object.assign(new Error(`EPERM: operation not permitted, rename '${String(from)}' -> '${String(to)}'`), { code: "EPERM" });
  };
  syncBuiltinESMExports();
  try {
    work();
  } finally {
    back();
    fs.renameSync = real;
    syncBuiltinESMExports();
  }
  return tries;
}
