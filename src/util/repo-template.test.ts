// Test helper (no test() calls; the `.test.ts` suffix keeps the boundary scan from treating it as product code): throwaway git repositories
// made by copying one that was built once per test process. Every `git init` / `git config` / `git commit` is a process start, which is the
// dominant cost of the git-backed tests on a loaded Windows machine, so a fixture repository is built with git once and then copied as plain files.
// Each caller still gets its own private directory, so nothing one test does can show up in another.

import { appendFile, cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { runProcess } from "./exec.ts";

export interface RepoTemplate {
  /** Builds the directory now if that has not been done (so a hook can pay for it instead of the first test). */
  warm(): Promise<void>;
  /** Copies the prepared directory (building it on first use) into the existing directory `dir`. */
  copyInto(dir: string): Promise<void>;
  /** A copy in a new temp directory named with `prefix`; the caller removes it. */
  copyToTemp(prefix: string): Promise<string>;
}

const builtDirs: string[] = [];
let cleanupHooked = false;

function keepForCleanup(dir: string): void {
  builtDirs.push(dir);
  if (cleanupHooked) return;
  cleanupHooked = true;
  process.on("exit", () => {
    for (const d of builtDirs) rmSync(d, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });
}

/**
 * Copies a directory tree into an existing directory, leaving out `.git/hooks` (git runs without it; the sample hooks are only extra files to copy)
 * and git's lock files. A lock file (`.git/objects/maintenance.lock`, `gc.pid`) belongs to a git process that is running right now, and one that is
 * listed and then gone before it is copied made the copy fail with ENOENT (git starts a background maintenance after a commit and the template's
 * last commit can still have one running); a copy of a lock would be a stale lock in a repository nobody is working in.
 */
async function copyTree(from: string, to: string): Promise<void> {
  const hooks = `${sep}.git${sep}hooks`;
  const inGit = `${sep}.git${sep}`;
  await cp(from, to, {
    recursive: true,
    filter: (src) => !src.endsWith(hooks) && !src.includes(`${hooks}${sep}`) && !(src.includes(inGit) && (src.endsWith(".lock") || src.endsWith(`${sep}gc.pid`))),
  });
}

/**
 * A directory prepared by `build` the first time it is needed in this process and copied for every use after that. A failed build is not kept:
 * the next use builds again instead of inheriting the failure.
 */
export function repoTemplate(build: (dir: string) => Promise<void>, options: { readonly refreshIndex?: boolean } = {}): RepoTemplate {
  let prepared: Promise<string> | undefined;
  const ready = (): Promise<string> => {
    if (prepared === undefined) {
      const attempt = (async (): Promise<string> => {
        const dir = await mkdtemp(join(tmpdir(), "osa-repo-template-"));
        keepForCleanup(dir);
        await build(dir);
        return dir;
      })();
      prepared = attempt;
      attempt.catch(() => {
        if (prepared === attempt) prepared = undefined;
      });
    }
    return prepared;
  };
  // The copied files are new to the copied index: until its cached file stats are refreshed, the first git command that looks at the work tree rewrites
  // the index. A repository built by git is in the refreshed state, so a copy that a test needs byte-identical in that respect is brought to it
  // (one process, instead of the many that built it).
  const refreshed = async (dir: string): Promise<void> => {
    if (options.refreshIndex === true) await runProcess({ command: "git", args: ["update-index", "-q", "--refresh"], cwd: dir, timeoutMs: 60_000 });
  };
  return {
    warm: async () => void (await ready()),
    copyInto: async (dir) => {
      await copyTree(await ready(), dir);
      await refreshed(dir);
    },
    async copyToTemp(prefix) {
      const from = await ready();
      const dir = await mkdtemp(join(tmpdir(), prefix));
      try {
        await copyTree(from, dir);
        await refreshed(dir);
      } catch (err) {
        await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
        throw err;
      }
      return dir;
    },
  };
}

export interface RepoSeed {
  readonly email: string;
  readonly name: string;
  /** When set, a file `README.md` with this text is committed as "initial". */
  readonly readme?: string;
}

async function git(dir: string, args: readonly string[]): Promise<void> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 60_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
}

/** `git init` in `dir` and the local identity (what `git config user.email`, `user.name` and `commit.gpgsign false` write, in one go). */
export async function initConfiguredRepo(dir: string, seed: RepoSeed): Promise<void> {
  await git(dir, ["init", "-q"]);
  await appendFile(join(dir, ".git", "config"), `[user]\n\temail = ${seed.email}\n\tname = ${seed.name}\n[commit]\n\tgpgsign = false\n[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n`, "utf8");
  if (seed.readme !== undefined) {
    await writeFile(join(dir, "README.md"), seed.readme, "utf8");
    await git(dir, ["add", "-A"]);
    await git(dir, ["commit", "-q", "-m", "initial"]);
  }
}

const seeded = new Map<string, RepoTemplate>();

/** Makes the existing directory `dir` a git repository as `seed` says, by copying one built once per test process. */
export async function seedRepoInto(dir: string, seed: RepoSeed): Promise<void> {
  const key = JSON.stringify([seed.email, seed.name, seed.readme ?? null]);
  let template = seeded.get(key);
  if (template === undefined) {
    template = repoTemplate((d) => initConfiguredRepo(d, seed), { refreshIndex: seed.readme !== undefined });
    seeded.set(key, template);
  }
  await template.copyInto(dir);
}
