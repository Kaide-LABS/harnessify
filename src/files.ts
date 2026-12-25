// File listing and the "should this file be indexed" rule. Reused from KStack src/code-index/indexer.ts (git listing, exclusions);
// listing is synchronous here because the whole index path is one synchronous pass over node:sqlite.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync } from "node:fs";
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

/**
 * What git lists: tracked files, and untracked ones that it does not ignore. With `path`, only that file. `paths` is null if git fails or if its list can not be right.
 * `sure` is false also if git warns while it lists: it does so, and still ends well, when it can not read a file with ignore rules, and then lists what those rules hide.
 */
function gitLists(repoDir: string, path?: string): { paths: string[] | null; sure: boolean } {
  const only = path === undefined ? [] : ["--", `:(literal)${path}`];
  const r = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", ...only], { cwd: repoDir, maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, LC_ALL: "C" } });
  const none = { paths: null, sure: false };
  if (r.error !== undefined || r.status !== 0) return none;
  const out = r.stdout.toString("utf8");
  if (out !== "" && !out.endsWith("\0")) return none; // cut off
  const paths = [...new Set(out.split("\0").filter((p) => p !== ""))].map((p) => p.replace(/\\/g, "/")).sort();
  if (paths.some((p) => p.startsWith("/") || p.startsWith("../"))) return none;
  if (path === undefined && paths.length > 0 && !paths.some((p) => lstatSync(join(repoDir, p), { throwIfNoEntry: false }) !== undefined)) return none; // the list of another folder
  return { paths, sure: !/^(?:warning|error|fatal):/m.test(r.stderr.toString("utf8")) };
}

/** Is there a repository here, whether or not git can read it? */
function hasGitFolder(repoDir: string): boolean {
  for (let d = resolve(repoDir); ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) return true;
    if (dirname(d) === d) return false;
  }
}

export const GIT_SILENT = "git gives no answer for this repository (it may belong to another user or be damaged, or git is not installed), so files that git ignores can not be told apart. Files whose names look like secrets are left out; others that git ignores may be shown";

const SECRET_EXTENSIONS = new Set(["pem", "key", "p12", "pfx", "jks", "keystore", "kdbx", "ppk", "asc", "gpg", "tfvars", "tfstate", "ovpn"]);
const SECRET_FOLDERS = new Set([".ssh", ".aws", ".azure", ".gcloud", ".gnupg", ".kube", ".docker", ".config", ".m2", ".gem", ".chef", ".vault", ".terraform", ".password-store", "secrets", ".secrets", "group_vars", "host_vars"]);
/** Files that start with a dot and hold no secrets. All others that do are refused: ".envrc", ".vault_pass", ".my.cnf" and the ones nobody thought of. */
const HARMLESS_DOTFILE = /^\.(?:git(?:ignore|attributes|modules|keep)|mailmap|editorconfig|(?:docker|npm|eslint|prettier)ignore|nvmrc|(?:node|python|ruby)-version|(?:eslint|prettier|babel|stylelint|browserslist)rc(?:\.\w+)?|clang-(?:format|tidy)|flake8|pylintrc|rspec|rubocop(?:_todo)?\.yml|(?:golangci|swiftlint|travis|gitlab-ci)\.ya?ml|pre-commit-config\.yaml)$/;
/** Words in the names of files that are not source code. */
const SECRET_WORDS = /secret|credential|passw(?:or)?d|private|token|bearer|kubeconfig|dockerconfig|adminsdk|google-?service|service[-_.]?account|connection[-_.]?strings?|(?:api|master|access|signing|encryption|deploy)[-_.]?keys?|\.tf(?:vars|state)|(?:^|[._-])(?:local|auth|oauth|key|keys|pwd|vault|sops|sa|pgpass)(?:[._-]|$)/;
/** Well-known files with ordinary names: settings that usually hold a password, and copies of databases. */
const SECRET_NAMES = /^(?:env(?:$|[._-])(?!.*\.(?:md|rst)$)|database\.ya?ml$|appsettings\..+\.json$|my\.cnf$|rclone\.conf$|wg\d*\.conf$|.*(?:dump|backup).*\.sql$)/;
/** Source code is not meant ("secrets.py" is a module), except files that hold the settings of one machine. */
const SECRET_CODE = /^wp-config|^local[-_]?settings\.|\.local\.\w+$/;
/** Does the name of a file say that it may hold secrets? Used only where git can not say what is ignored. */
export function looksSecret(path: string): boolean {
  const parts = path.toLowerCase().split(/[\\/]/);
  const base = parts.pop() as string;
  if (base.startsWith(".")) return !HARMLESS_DOTFILE.test(base);
  if (/\.env$|^id_(?:rsa|dsa|ecdsa|ed25519)/.test(base) || SECRET_EXTENSIONS.has(extensionOf(base))) return true;
  if (isCodeFile(base)) return SECRET_CODE.test(base);
  return parts.some((d) => SECRET_FOLDERS.has(d)) || SECRET_WORDS.test(base) || SECRET_NAMES.test(base);
}

/**
 * Candidate files: tracked + untracked-but-not-ignored (git), else a directory walk. Sorted, POSIX paths. `silent`: there is a repository, but git gives no answer about it,
 * or none that can be relied on. It belongs to another user ("dubious ownership", common in containers), it is damaged, or git is not installed. Then nothing tells
 * which files are ignored, and those that look like secrets are left out.
 */
export function listFiles(repoDir: string): { files: string[]; silent: boolean } {
  const { paths, sure } = gitLists(repoDir);
  // An empty list inside a folder that a PARENT repository ignores means "git does not track this", not "there is nothing here": walk it.
  if (sure && paths !== null) return { files: paths.length === 0 && ignoredByParent(repoDir) ? walkFiles(repoDir) : paths, silent: false };
  const silent = hasGitFolder(repoDir);
  const all = paths ?? walkFiles(repoDir);
  return { files: silent ? all.filter((p) => !looksSecret(p)) : all, silent };
}
export const listCandidateFiles = (repoDir: string): string[] => listFiles(repoDir).files;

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
 * is listed (no repository, or a folder that a parent repository ignores as a whole) nothing is. If git is `silent` (see above), a file that looks like a secret
 * counts as ignored.
 */
export function gitVerdict(repoDir: string, path: string): { ignored: boolean; silent: boolean } {
  const it = gitLists(repoDir, path);
  if (it.sure && it.paths?.includes(path) === true) return { ignored: false, silent: false };
  const whole = gitLists(repoDir);
  if (!whole.sure || whole.paths === null) {
    const silent = hasGitFolder(repoDir);
    return { ignored: silent && looksSecret(path), silent }; // no repository: the index lists every file
  }
  const ask = (cwd: string, p: string): number | null => spawnSync("git", ["check-ignore", "-q", "--", `./${p}`], { cwd, stdio: "ignore" }).status;
  let answer = ask(repoDir, path);
  if (answer !== 0 && answer !== 1) answer = ask(join(repoDir, dirname(path)), path.slice(path.lastIndexOf("/") + 1)); // git will not answer for a file in a submodule from outside it
  if (answer === 1) return { ignored: false, silent: false };
  return { ignored: answer !== 0 || !(whole.paths.length === 0 && ignoredByParent(repoDir)), silent: false }; // git works but gave no answer: refuse
}
