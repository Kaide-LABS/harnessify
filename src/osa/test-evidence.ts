// Whether tests exist for the area a light run says it will touch. One input to the light-run risk score (see classifyProcessLevel): a change to code with no
// tests is riskier than the same change to code that has them. File names only; nothing is read or run.

import { readdir } from "node:fs/promises";
import { basename, dirname, extname, join, posix } from "node:path";

export type TestEvidence = "all" | "some" | "none" | "unknown";

const SKIP_DIRS = new Set([".git", "node_modules", ".osa", "runs", "dist", "build", "target", "__pycache__", ".venv", "venv"]);
const MAX_FILES = 20_000;
const MAX_DEPTH = 8;

const TEST_FILE = /(?:^|[._-])(?:test|tests|spec)(?:[._-]|$)|^test_|_test\.|\.test\.|\.spec\./i;

/** True when a repo-relative path looks like a test file or sits in a test folder. Pure. */
export function isTestPath(path: string): boolean {
  const p = path.replace(/\\/g, "/");
  return /(?:^|\/)(?:tests?|__tests__|spec)\//i.test(p) || TEST_FILE.test(basename(p));
}

async function listFiles(repoDir: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (rel: string, depth: number): Promise<void> => {
    if (out.length >= MAX_FILES || depth > MAX_DEPTH) return;
    let entries;
    try {
      entries = await readdir(join(repoDir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= MAX_FILES) return;
      const child = rel === "" ? entry.name : posix.join(rel, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(child, depth + 1);
      } else if (entry.isFile()) {
        out.push(child);
      }
    }
  };
  await walk("", 0);
  return out;
}

/**
 * Looks for a test for each declared path: the path is itself a test, a test file with the same base name exists, or a test file sits in the same
 * folder or a `tests`/`test`/`__tests__` folder beside it. `unknown` when nothing is declared or the folder cannot be listed. Never throws.
 */
export async function testEvidenceFor(repoDir: string, declaredPaths: readonly string[]): Promise<TestEvidence> {
  if (declaredPaths.length === 0) return "unknown";
  let files: string[];
  try {
    files = await listFiles(repoDir);
  } catch {
    return "unknown";
  }
  if (files.length === 0) return "unknown";
  const tests = files.filter(isTestPath);
  let covered = 0;
  for (const declared of declaredPaths) {
    const path = declared.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\*+.*$/, "");
    if (isTestPath(path)) {
      covered += 1;
      continue;
    }
    const dir = path.endsWith("/") || extname(path) === "" ? path.replace(/\/$/, "") : dirname(path).replace(/\\/g, "/");
    const stem = basename(path, extname(path)).toLowerCase();
    const near = tests.some((t) => {
      const tDir = dirname(t).replace(/\\/g, "/");
      const sameArea = tDir === dir || tDir.startsWith(`${dir}/`) || tDir === posix.join(dir, "tests") || tDir === posix.join(dir, "test") || tDir === posix.join(dir, "__tests__");
      const sameName = stem !== "" && basename(t).toLowerCase().includes(stem);
      return sameArea || sameName;
    });
    if (near) covered += 1;
  }
  return covered === declaredPaths.length ? "all" : covered === 0 ? "none" : "some";
}
