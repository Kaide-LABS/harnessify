// File listing and the "should this file be indexed" rule. Reused from KStack src/code-index/indexer.ts (git listing, exclusions);
// listing is synchronous here because the whole index path is one synchronous pass over node:sqlite.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { INDEXED_EXTENSIONS, extensionOf, isCodeFile } from "./chunker.ts";

/** Largest file indexed (bytes). Bigger files are almost always generated or data. */
export const MAX_FILE_BYTES = 400_000;

const EXCLUDED_DIRS = ["node_modules/", "dist/", "build/", "coverage/", "vendor/", "target/", ".next/", ".git/", ".osa/", ".hfy/", ".venv/", "__pycache__/"];
const EXCLUDED_FILES = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "Cargo.lock", "poetry.lock", "go.sum"]);
const EXTRA_EXTENSIONS = ["rst", "pyi", "proto", "graphql", "gradle", "mod", "cfg", "ini"];
export const EXTENSIONS: ReadonlySet<string> = new Set([...INDEXED_EXTENSIONS, ...EXTRA_EXTENSIONS]);

/** True iff `path` (repo-relative, POSIX) should be indexed. Pure. */
export function isIndexable(path: string): boolean {
  if (EXCLUDED_DIRS.some((d) => path.startsWith(d) || path.includes(`/${d}`))) return false;
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (EXCLUDED_FILES.has(base) || base.endsWith(".min.js") || base.endsWith(".map")) return false;
  return EXTENSIONS.has(extensionOf(path));
}

const gitLists = (repoDir: string): string => execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: repoDir, maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "ignore"] }).toString("utf8");

/** Is there a repository here, whether or not git can read it? */
function hasGitFolder(repoDir: string): boolean {
  for (let d = resolve(repoDir); ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) return true;
    if (dirname(d) === d) return false;
  }
}

/**
 * Is there a repository that git gives no answer about? It belongs to another user ("dubious ownership", common in containers), it is damaged, or git is not
 * installed. Then nothing tells which files are ignored.
 */
export function gitIsSilent(repoDir: string): boolean {
  if (!hasGitFolder(repoDir)) return false;
  try {
    execFileSync("git", ["rev-parse", "--git-dir"], { cwd: repoDir, stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
}
export const GIT_SILENT = "git gives no answer for this repository (it may belong to another user, or git is not installed), so files that git ignores can not be told apart. Files whose names look like secrets are left out; others that git ignores may be shown";

const SECRET_EXTENSIONS = new Set(["pem", "key", "p12", "pfx", "jks", "keystore", "kdbx", "ppk", "asc", "gpg", "tfvars", "tfstate"]);
/** Does the name of a file say that it may hold secrets? Used only where git can not say what is ignored. Source code is not meant: "secrets.py" is a module. */
export function looksSecret(path: string): boolean {
  const parts = path.toLowerCase().split(/[\\/]/);
  const base = parts.pop() as string;
  if (parts.some((d) => [".ssh", ".aws", ".gnupg", ".kube", ".docker", "secrets", ".secrets"].includes(d)) && !isCodeFile(base)) return true;
  if (/^\.env(?:$|[.\-_])|\.env$|^\.(?:npmrc|netrc|pypirc|pgpass|htpasswd|git-credentials|dockercfg)$|^id_(?:rsa|dsa|ecdsa|ed25519)/.test(base)) return true;
  if (SECRET_EXTENSIONS.has(extensionOf(base))) return true;
  return !isCodeFile(base) && /secret|credential|passw(?:or)?d|private|token|(?:^|[._-])(?:local|auth|key|keys)(?:[._-]|$)/.test(base);
}

/** Candidate files: tracked + untracked-but-not-ignored (git), else a directory walk. Sorted, POSIX paths. */
export function listCandidateFiles(repoDir: string): string[] {
  try {
    const out = gitLists(repoDir);
    // An empty list inside a folder that a PARENT repository ignores means "git does not track this", not "there is nothing here": walk it.
    if (out === "" && ignoredByParent(repoDir)) return walkFiles(repoDir);
    return [...new Set(out.split("\0").filter((p) => p !== ""))].map((p) => p.replace(/\\/g, "/")).sort();
  } catch {
    const all = walkFiles(repoDir);
    return gitIsSilent(repoDir) ? all.filter((p) => !looksSecret(p)) : all;
  }
}

function ignoredByParent(repoDir: string): boolean {
  try {
    execFileSync("git", ["check-ignore", "-q", "."], { cwd: repoDir, stdio: "ignore" });
    return true; // exit code 0: ignored
  } catch {
    return false;
  }
}

function walkFiles(repoDir: string): string[] {
  const res: string[] = [];
  const walk = (rel: string): void => {
    for (const e of readdirSync(rel === "" ? repoDir : `${repoDir}/${rel}`, { withFileTypes: true })) {
      const p = rel === "" ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) {
        if (!EXCLUDED_DIRS.includes(`${e.name}/`)) walk(p);
      } else res.push(p);
    }
  };
  walk("");
  return res.sort();
}

/**
 * Does git ignore this file (repo-relative, symlinks resolved)? By the same rules as the listing above: a tracked file is not ignored, and where git does not decide what
 * is listed (no repository, or a folder that a parent repository ignores as a whole) nothing is. If there is a repository but git gives no answer, a file that
 * looks like a secret counts as ignored.
 */
export function isIgnored(repoDir: string, path: string): boolean {
  const ask = (cwd: string, p: string): number | null => spawnSync("git", ["check-ignore", "-q", "--", `./${p}`], { cwd, stdio: "ignore" }).status;
  let answer = ask(repoDir, path);
  if (answer !== 0 && answer !== 1) answer = ask(join(repoDir, dirname(path)), path.slice(path.lastIndexOf("/") + 1)); // git will not answer for a file in a submodule from outside it
  if (answer === 1) return false;
  let listed: string;
  try {
    listed = gitLists(repoDir);
  } catch {
    return gitIsSilent(repoDir) && looksSecret(path); // no repository: the index lists every file
  }
  return answer !== 0 || !(listed === "" && ignoredByParent(repoDir)); // git works but gave no answer: refuse
}
