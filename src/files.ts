// File listing and the "should this file be indexed" rule. Reused from KStack src/code-index/indexer.ts (git listing, exclusions);
// listing is synchronous here because the whole index path is one synchronous pass over node:sqlite.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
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

/** The nearest folder, from this one upwards, that has a ".git", whether or not git can read it. */
function gitFolder(from: string): string | null {
  for (let d = from; ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) return d;
    if (dirname(d) === d) return null;
  }
}

/** Git skips a damaged repository inside another one, and answers for the outer one. Asked only where one stands inside another. */
function answersForAnother(repoDir: string): boolean {
  const own = gitFolder(realpathSync(repoDir));
  if (own === null || dirname(own) === own || gitFolder(dirname(own)) === null) return false;
  const top = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: repoDir, encoding: "utf8" }).stdout?.replace(/\r?\n$/, "") ?? "";
  return top === "" || !existsSync(top) || realpathSync(top) !== own;
}

const LEFT_OUT = "Files whose names look like secrets are left out; others that git ignores may be shown";
export const GIT_SILENT = `git gives no answer for this repository (it may belong to another user or be damaged, or git is not installed), so files that git ignores can not be told apart. ${LEFT_OUT}`;
export const IGNORED_WHOLE = "the repository around this folder ignores all of it, so nothing says which of its files are private. Files whose names look like secrets are left out; others may be shown";
export const NO_REPOSITORY = "this folder is in no git repository, so nothing says which of its files are private. Files whose names look like secrets are left out; others may be shown";

/** Why git does not say which files are private, or "" if it does. */
function doubt(repoDir: string, { paths, sure }: ReturnType<typeof gitLists>): string {
  if (!sure || paths === null || answersForAnother(repoDir)) return gitFolder(realpathSync(repoDir)) !== null ? GIT_SILENT : NO_REPOSITORY;
  return paths.length === 0 && ignoredByParent(repoDir) ? IGNORED_WHOLE : "";
}

const SECRET_EXTENSIONS = new Set(["pem", "key", "p12", "pfx", "jks", "keystore", "kdbx", "ppk", "asc", "gpg", "tfvars", "tfstate", "ovpn", "p8"]);
const SECRET_FOLDERS = new Set([".ssh", ".aws", ".azure", ".gcloud", ".gnupg", ".kube", ".docker", ".config", ".m2", ".gem", ".chef", ".vault", ".terraform", ".password-store", "secrets", ".secrets", "group_vars", "host_vars"]);
/** Files that start with a dot and hold no secrets. All others that do are refused: ".envrc", ".vault_pass", ".my.cnf" and the ones nobody thought of. */
const HARMLESS_DOTFILE = /^\.(?:git(?:ignore|attributes|modules|keep)|mailmap|editorconfig|(?:docker|npm|eslint|prettier)ignore|nvmrc|(?:node|python|ruby)-version|(?:eslint|prettier|babel|stylelint|browserslist)rc(?:\.\w+)?|clang-(?:format|tidy)|flake8|pylintrc|rspec|rubocop(?:_todo)?\.yml|(?:golangci|swiftlint|travis|gitlab-ci)\.ya?ml|pre-commit-config\.yaml)$/;
/** Words in the names of files that are not source code. */
const SECRET_WORDS = /secret|credential|passw(?:or)?d|private|token|bearer|kubeconfig|dockerconfig|adminsdk|google-?service|service[-_.]?account|connection[-_.]?strings?|privkey|recovery[-_.]?codes?|(?:api|master|access|signing|encryption|deploy)[-_.]?keys?|\.tf(?:vars|state)|(?:^|[._-])(?:local|auth|oauth|key|keys|pwd|vault|sops|sa|pgpass)(?:[._-]|$)/;
/** Well-known files with ordinary names: settings that usually hold a password, and copies of databases. */
const SECRET_NAMES = /^(?:env(?:$|[._-])(?!.*\.(?:md|rst)$)|database\.ya?ml$|appsettings\..+\.json$|my\.cnf$|keystore\.properties$|wallet\.(?:dat|json)$|logins\.json$|rclone\.conf$|wg\d*\.conf$|.*(?:dump|backup).*\.sql$)/;
/** Source code is not meant ("secrets.py" is a module), except files that hold the settings of one machine. */
const SECRET_CODE = /^wp-config|^local[-_]?settings\.|\.local\.\w+$/;
/** Does the name of a file say that it may hold secrets? Used only where nothing says which files are private. */
export function looksSecret(path: string): boolean {
  const parts = path.toLowerCase().split(/[\\/]/);
  const base = parts.pop() as string;
  if (base.startsWith(".")) return !HARMLESS_DOTFILE.test(base);
  if (/\.env$|^id_(?:rsa|dsa|ecdsa|ed25519)/.test(base) || SECRET_EXTENSIONS.has(extensionOf(base))) return true;
  if (isCodeFile(base)) return SECRET_CODE.test(base);
  return parts.some((d) => SECRET_FOLDERS.has(d)) || SECRET_WORDS.test(base) || SECRET_NAMES.test(base);
}

/**
 * Candidate files: tracked + untracked-but-not-ignored (git), else a directory walk. Sorted, POSIX paths. `warning` is not empty if nothing tells which files are private:
 * git gives no answer that can be relied on (the repository belongs to another user, "dubious ownership", common in containers; it is damaged; git is not installed), or a
 * repository around this folder ignores it as a whole. Then files that look like secrets are left out. So they are where there is no repository, with a warning if there are any.
 */
export function listFiles(repoDir: string): { files: string[]; warning: string } {
  const answer = gitLists(repoDir);
  const why = doubt(repoDir, answer);
  if (why === "") return { files: answer.paths as string[], warning: "" };
  const all = answer.paths === null || answer.paths.length === 0 ? walkFiles(repoDir) : answer.paths;
  const files = all.filter((p) => !looksSecret(p));
  return { files, warning: why === NO_REPOSITORY && files.length === all.length ? "" : why };
}
export const listCandidateFiles = (repoDir: string): string[] => listFiles(repoDir).files;

/** What git ignores and is there: files, and folders as one name that ends in "/". Null if git does not say. */
export function gitIgnores(repoDir: string): string[] | null {
  if (gitFolder(realpathSync(repoDir)) === null) return [];
  const r = spawnSync("git", ["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"], { cwd: repoDir, maxBuffer: 1 << 29, encoding: "utf8" });
  return r.error !== undefined || r.status !== 0 ? null : r.stdout.split("\0").filter((p) => p !== "");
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
        else if (e.name !== ".git" && e.name !== ".hfy") res.push(`${p}/`); // never indexed, but it is there
      } else res.push(p);
    }
  };
  walk("");
  return res.sort();
}

/**
 * Does git ignore this file (repo-relative, symlinks resolved)? By the same rules as the listing above: a tracked file is not ignored, and where nothing says which files
 * are private (`warning`), a file that looks like a secret counts as ignored.
 */
export function gitVerdict(repoDir: string, path: string): { ignored: boolean; warning: string } {
  const it = gitLists(repoDir, path);
  if (it.sure && it.paths?.includes(path) === true && !answersForAnother(repoDir)) return { ignored: false, warning: "" };
  const why = doubt(repoDir, gitLists(repoDir));
  if (why !== "") {
    const secret = looksSecret(path);
    return { ignored: secret, warning: why === NO_REPOSITORY && !secret ? "" : why };
  }
  const ask = (cwd: string, p: string): number | null => spawnSync("git", ["check-ignore", "-q", "--", `./${p}`], { cwd, stdio: "ignore" }).status;
  let answer = ask(repoDir, path);
  if (answer !== 0 && answer !== 1) answer = ask(join(repoDir, dirname(path)), path.slice(path.lastIndexOf("/") + 1)); // git will not answer for a file in a submodule from outside it
  return { ignored: answer !== 1, warning: "" }; // git works but gave no answer about this file: refuse
}
