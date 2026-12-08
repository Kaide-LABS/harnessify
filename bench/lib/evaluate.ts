// Runs the task's acceptance script and the repository's own tests against a built folder.
import { execFile } from "node:child_process";
import { join } from "node:path";
import type { CheckResult, TaskDef } from "./types.ts";

function run(command: string, args: readonly string[], cwd: string, timeoutMs: number): Promise<{ code: number; stdout: string }> {
  // The test runner sets NODE_TEST_CONTEXT; a child `node --test` that inherits it reports through the runner's protocol instead of stdout.
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && k !== "NODE_TEST_CONTEXT") env[k] = v;
  return new Promise((resolve) => {
    execFile(command, [...args], { cwd, env, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      const code = err === null ? 0 : typeof (err as { code?: unknown }).code === "number" ? (err as { code: number }).code : 1;
      resolve({ code, stdout });
    });
  });
}

/** Parses a JSON array of { name, pass }; anything else is "no checks ran". */
export function parseChecks(stdout: string): CheckResult[] | null {
  const line = stdout.trim().split("\n").filter((l) => l.startsWith("[")).pop();
  if (line === undefined) return null;
  try {
    const v: unknown = JSON.parse(line);
    if (!Array.isArray(v)) return null;
    const out: CheckResult[] = [];
    for (const c of v) {
      const o = c as { name?: unknown; pass?: unknown };
      if (typeof o.name !== "string" || typeof o.pass !== "boolean") return null;
      out.push({ name: o.name, pass: o.pass });
    }
    return out;
  } catch {
    return null;
  }
}

/** Counts from the TAP summary lines `# pass N` and `# fail N`. */
export function parseTapCounts(stdout: string): { pass: number; fail: number } {
  const get = (k: string): number => Number(new RegExp(`^# ${k} (\\d+)`, "m").exec(stdout)?.[1] ?? 0);
  return { pass: get("pass"), fail: get("fail") };
}

export async function runAcceptance(task: TaskDef, repoDir: string): Promise<CheckResult[] | null> {
  return parseChecks((await run(process.execPath, [join(task.dir, "acceptance.mjs"), repoDir], repoDir, 120_000)).stdout);
}

export async function runRepoTests(repoDir: string): Promise<{ pass: number; fail: number }> {
  return parseTapCounts((await run(process.execPath, ["--test", "--test-reporter=tap"], repoDir, 300_000)).stdout);
}
