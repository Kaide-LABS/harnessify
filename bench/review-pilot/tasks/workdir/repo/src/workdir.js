import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const defaultRemove = (dir) => rm(dir, { recursive: true, force: true });

export async function withTempDir(fn, options = {}) {
  const { prefix = "work-", remove = defaultRemove } = options;
  const dir = await mkdtemp(join(tmpdir(), prefix));
  try {
    return await fn(dir);
  } finally {
    try {
      await remove(dir);
    } catch {
      // Cleanup is best effort (AC4): a failed removal must not hide fn's result or its error.
    }
  }
}

export async function listFiles(dir) {
  return (await readdir(dir)).sort();
}
