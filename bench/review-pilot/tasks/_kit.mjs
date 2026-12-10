// Shared helper of the hidden checkers. A checker is `node checker.mjs <repoDir>`: it imports the repository's modules and prints
// {"pass": boolean, "checks": [{"name", "ok", "detail"}]} on stdout. Exit code 0 when every check passes, 1 otherwise.
// Hidden checkers live next to a task, never inside its `repo/` folder, so a reviewer's copy of the repository does not contain them.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function repoArg() {
  const dir = process.argv[2];
  if (dir === undefined) {
    console.error("usage: node checker.mjs <repoDir>");
    process.exit(2);
  }
  return resolve(dir);
}

export async function load(repoDir, rel) {
  return import(`${pathToFileURL(join(repoDir, rel)).href}?t=${Date.now()}${Math.random()}`);
}

export async function runChecks(checks) {
  const results = [];
  for (const [name, fn] of checks) {
    try {
      await fn();
      results.push({ name, ok: true, detail: "" });
    } catch (err) {
      results.push({ name, ok: false, detail: err instanceof Error ? err.message.split("\n")[0].slice(0, 300) : String(err).slice(0, 300) });
    }
  }
  const pass = results.every((r) => r.ok);
  console.log(JSON.stringify({ pass, checks: results }));
  process.exit(pass ? 0 : 1);
}
