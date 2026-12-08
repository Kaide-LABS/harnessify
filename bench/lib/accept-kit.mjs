// Shared by every task's acceptance.mjs. Usage: `node acceptance.mjs <repoDir>`; prints one JSON array of { name, pass } on stdout and exits 0.
// A check passes when its function returns without throwing; a missing module or a wrong answer is just a failed check, never a crash.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export { assert };

/** @param {Array<[string, (load: (rel: string) => Promise<any>) => unknown]>} checks */
export async function runChecks(checks) {
  const repo = resolve(process.argv[2] ?? ".");
  const load = (rel) => import(pathToFileURL(resolve(repo, rel)).href);
  const out = [];
  for (const [name, fn] of checks) {
    let pass = false;
    try {
      await fn(load);
      pass = true;
    } catch {
      pass = false;
    }
    out.push({ name, pass });
  }
  process.stdout.write(`${JSON.stringify(out)}\n`);
}
