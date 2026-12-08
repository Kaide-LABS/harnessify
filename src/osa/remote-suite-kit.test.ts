// Helpers for the GitHub Actions test-runner tests: a bare local repository as the "remote" and a fake `gh` written as a small Node script at test time.
// No test() calls live here; the `.test.ts` suffix only keeps the boundary scan from treating these generators as product code. Nothing here touches
// the network or a real GitHub: the remote is a directory and `gh` answers from a JSON file.

import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OsaConfig } from "../domain/osa-config.ts";
import { fakeEnv } from "../dispatch/fake-provider-kit.test.ts";
import { tempGitRepo } from "./fixtures.test.ts";
import { createPin, type TestCommandPin } from "./test-command.ts";

export const RUN_ID = "77777777-7777-4777-8777-777777777777";
const NOW = new Date("2026-01-01T00:00:00.000Z");
const GIT_ENV = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" };

export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...GIT_ENV } }).trim();
}

type After = { after: (fn: () => Promise<void>) => void };

/** A project repository whose `origin` is a bare repository in a temporary directory, with the first commit already pushed to its default branch. */
export async function repoWithRemote(t: After): Promise<{ repo: string; bare: string; head: string; branch: string }> {
  const repo = await realpath(await tempGitRepo());
  const bareParent = await realpath(await mkdtemp(join(tmpdir(), "osa-remote-")));
  const bare = join(bareParent, "origin.git");
  execFileSync("git", ["init", "--bare", "-q", bare], { stdio: "ignore" });
  git(repo, "remote", "add", "origin", bare);
  const branch = git(repo, "rev-parse", "--abbrev-ref", "HEAD");
  git(repo, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
  t.after(async () => {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await rm(bareParent, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return { repo, bare, head: git(repo, "rev-parse", "HEAD"), branch };
}

/** The branch names (without `refs/heads/`) that exist in the bare repository. */
export function remoteBranches(bare: string): string[] {
  const out = execFileSync("git", ["--git-dir", bare, "for-each-ref", "--format=%(refname:short)", "refs/heads/"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return out.split("\n").map((l) => l.trim()).filter((l) => l !== "");
}

/** Makes the bare repository refuse every push, or only deletions. */
export async function installPushHook(bare: string, mode: "refuse-all" | "refuse-delete"): Promise<void> {
  const dir = join(bare, "hooks");
  await mkdir(dir, { recursive: true });
  const body =
    mode === "refuse-all"
      ? "#!/bin/sh\necho 'push refused by the fake remote' >&2\nexit 1\n"
      : '#!/bin/sh\nwhile read old new ref; do\n  case "$new" in 0000000000000000000000000000000000000000*) echo "deleting is refused" >&2; exit 1;; esac\ndone\nexit 0\n';
  await writeFile(join(dir, "pre-receive"), body, { mode: 0o755 });
}

/** What the fake `gh` should answer. */
export interface FakeGhConfig {
  /** `gh auth status` exits 0. Default true. */
  readonly authed?: boolean;
  /** `run list` answers an empty list forever. */
  readonly noRuns?: boolean;
  /** `run list` keeps answering "in_progress". */
  readonly neverCompletes?: boolean;
  /** The conclusion of every run once complete, or one per call of `run list` that completes (the last repeats). Default "success". */
  readonly conclusions?: readonly string[];
  /** Number of `run list` answers that say in_progress before the run completes. Default 1. */
  readonly pendingPolls?: number;
  /** Names of failed jobs and the text of `--log-failed`. */
  readonly failedJobs?: readonly string[];
  readonly failedLog?: string;
  /** `run list` exits 1 with this message. */
  readonly listError?: string;
  /** Number of workflows (runs) per push. Default 1. */
  readonly runCount?: number;
}

export interface FakeGh {
  /** The argv prefix to pass as `ghCommand`. */
  readonly command: string[];
  /** The environment for the runner: the fake's config path, without NODE_TEST_CONTEXT. */
  readonly env: Record<string, string>;
  /** Every call the fake received, one argv per entry. */
  calls(): Promise<string[][]>;
  /** The branches present in the bare repository at the first `run list` call. */
  branchesDuringRun(): Promise<string[] | null>;
}

const FAKE_GH_SOURCE = String.raw`
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const cfgPath = process.env.FAKE_GH_CONFIG;
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
const args = process.argv.slice(2);
appendFileSync(cfg.callsFile, JSON.stringify(args) + "\n");
const flag = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1] ?? null; };
const out = (text) => process.stdout.write(text);
if (args[0] === "--version") { out("gh version 0.0.0-fake\n"); process.exit(0); }
if (args[0] === "auth" && args[1] === "status") {
  if (cfg.authed === false) { process.stderr.write("You are not logged into any GitHub hosts. To log in, run: gh auth login\n"); process.exit(1); }
  out("Logged in to github.com account fake (token: gho_FAKESECRETTOKEN0123456789)\n"); process.exit(0);
}
if (args[0] === "run" && args[1] === "list") {
  let n = 0;
  if (existsSync(cfg.counterFile)) n = Number(readFileSync(cfg.counterFile, "utf8"));
  n += 1;
  writeFileSync(cfg.counterFile, String(n));
  if (!existsSync(cfg.branchFile)) {
    let names = [];
    try { names = execFileSync("git", ["--git-dir", cfg.bare, "for-each-ref", "--format=%(refname:short)", "refs/heads/"], { encoding: "utf8" }).split("\n").filter((l) => l !== ""); } catch {}
    writeFileSync(cfg.branchFile, JSON.stringify(names));
  }
  if (cfg.listError) { process.stderr.write(cfg.listError + "\n"); process.exit(1); }
  if (cfg.noRuns) { out("[]\n"); process.exit(0); }
  const pending = cfg.pendingPolls ?? 1;
  const done = !cfg.neverCompletes && n > pending;
  const count = cfg.runCount ?? 1;
  const conclusions = cfg.conclusions ?? ["success"];
  const runs = [];
  for (let i = 0; i < count; i++) {
    // A second run (a re-run) has its own branch, hence its own ids; the conclusion list is consumed per branch.
    const branch = flag("--branch");
    const key = branch + "#" + i;
    runs.push({
      databaseId: 1000 + i + 10 * (branch ? branch.length : 0),
      status: done ? "completed" : "in_progress",
      conclusion: done ? conclusionFor(key, conclusions) : "",
      workflowName: "CI" + (count > 1 ? " " + i : ""),
      name: "CI",
      headSha: flag("--commit"),
      headBranch: branch,
      event: "push",
      url: "https://github.invalid/fake/actions/runs/" + (1000 + i),
    });
  }
  out(JSON.stringify(runs) + "\n");
  process.exit(0);
}
function conclusionFor(key, conclusions) {
  const file = cfg.branchOrderFile;
  let seen = [];
  if (existsSync(file)) seen = JSON.parse(readFileSync(file, "utf8"));
  const branch = key.split("#")[0];
  if (!seen.includes(branch)) { seen.push(branch); writeFileSync(file, JSON.stringify(seen)); }
  return conclusions[Math.min(seen.indexOf(branch), conclusions.length - 1)];
}
if (args[0] === "run" && args[1] === "view") {
  if (args.includes("--log-failed")) { out(cfg.failedLog ?? ""); process.exit(0); }
  out(JSON.stringify({ jobs: (cfg.failedJobs ?? []).map((name) => ({ name, conclusion: "failure" })).concat([{ name: "lint", conclusion: "success" }]) }) + "\n");
  process.exit(0);
}
process.stderr.write("fake gh: unsupported " + args.join(" ") + "\n");
process.exit(2);
`;

/** Writes the fake `gh` and its answer file. `bare` is the bare remote, read at the first poll to show the branch exists while the run is watched. */
export async function fakeGh(t: After, bare: string, config: FakeGhConfig = {}): Promise<FakeGh> {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "osa-fakegh-")));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const script = join(dir, "gh.mjs");
  const cfgPath = join(dir, "config.json");
  const callsFile = join(dir, "calls.jsonl");
  const branchFile = join(dir, "branches.json");
  await writeFile(script, FAKE_GH_SOURCE, "utf8");
  await writeFile(callsFile, "", "utf8");
  await writeFile(
    cfgPath,
    JSON.stringify({ ...config, bare, callsFile, branchFile, counterFile: join(dir, "counter.txt"), branchOrderFile: join(dir, "order.json") }),
    "utf8",
  );
  return {
    command: [process.execPath, script],
    env: fakeEnv({ FAKE_GH_CONFIG: cfgPath }),
    async calls() {
      return (await readFile(callsFile, "utf8")).split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as string[]);
    },
    async branchesDuringRun() {
      try {
        return JSON.parse(await readFile(branchFile, "utf8")) as string[];
      } catch {
        return null;
      }
    },
  };
}

/** An approved pin whose command would leave a marker file if it ever ran on this machine. */
export async function markerPin(t: After): Promise<{ pin: TestCommandPin; marker: string }> {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "osa-marker-")));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const script = join(dir, "suite.cjs");
  const marker = join(dir, "ran.txt");
  await writeFile(script, 'require("node:fs").appendFileSync(process.argv[2], "ran\\n");\n', "utf8");
  const base = createPin(RUN_ID, { status: "detected", argv: [process.execPath, script, marker], source: "package.json", script: null }, OsaConfig.parse({}), NOW);
  return { pin: { ...base, approved: true, approved_at: NOW.toISOString() }, marker };
}
