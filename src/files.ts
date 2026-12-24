// File listing and the "should this file be indexed" rule. Reused from KStack src/code-index/indexer.ts (git listing, exclusions);
// listing is synchronous here because the whole index path is one synchronous pass over node:sqlite.

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { INDEXED_EXTENSIONS, extensionOf } from "./chunker.ts";

/** Largest file indexed (bytes). Bigger files are almost always generated or data. */
export const MAX_FILE_BYTES = 400_000;

const EXCLUDED_DIRS = ["node_modules/", "dist/", "build/", "coverage/", "vendor/", "target/", ".next/", ".git/", ".osa/", ".hfy/", ".venv/", "__pycache__/"];
const EXCLUDED_FILES = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "Cargo.lock", "poetry.lock", "go.sum"]);
const EXTRA_EXTENSIONS = ["rst", "pyi", "proto", "graphql", "gradle", "mod", "cfg", "ini"];
const EXTENSIONS: ReadonlySet<string> = new Set([...INDEXED_EXTENSIONS, ...EXTRA_EXTENSIONS]);

/** True iff `path` (repo-relative, POSIX) should be indexed. Pure. */
export function isIndexable(path: string): boolean {
  if (EXCLUDED_DIRS.some((d) => path.startsWith(d) || path.includes(`/${d}`))) return false;
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (EXCLUDED_FILES.has(base) || base.endsWith(".min.js") || base.endsWith(".map")) return false;
  return EXTENSIONS.has(extensionOf(path));
}

/** Candidate files: tracked + untracked-but-not-ignored (git), else a directory walk. Sorted, POSIX paths. */
export function listCandidateFiles(repoDir: string): string[] {
  try {
    const out = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: repoDir, maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "ignore"] }).toString("utf8");
    return [...new Set(out.split("\0").filter((p) => p !== ""))].map((p) => p.replace(/\\/g, "/")).sort();
  } catch {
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
}
