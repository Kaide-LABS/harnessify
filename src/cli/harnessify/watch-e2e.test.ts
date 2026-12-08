import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runProcess } from "../../util/exec.ts";

const DIST = fileURLToPath(new URL("../../../dist/cli/main.js", import.meta.url));

test("compiled dist/cli/main.js serves watch and status --json from a temp run folder", async (t) => {
  assert.ok(existsSync(DIST), "dist/cli/main.js is missing: run `npm run build` first");
  const cwd = await mkdtemp(join(tmpdir(), "harnessify-e2e-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const id = "e2e-run-1";
  const folder = join(cwd, ".osa", "runs", id);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "events.jsonl"), JSON.stringify({ schema_version: 1, at: "2026-01-01T00:00:00Z", run_id: id, event: "run_started", data: {} }) + "\n");
  await writeFile(join(folder, "mcp-result.json"), JSON.stringify({ finished_at: "2026-01-01T00:01:00Z", report: { ok: true, stage: "done" }, error: null, cancelled: false }));
  const run = (args: string[]) => runProcess({ command: process.execPath, args: [DIST, ...args], cwd, timeoutMs: 60_000 });
  const watch = await run(["watch", id]);
  assert.equal(watch.exitCode, 0, watch.stderr);
  const lines = watch.stdout.split("\n").filter((l) => l !== "");
  assert.match(lines[lines.length - 1] as string, /^DONE e2e-run-1 \| tests: not recorded/);
  const status = await run(["status", id, "--json"]);
  assert.equal(status.exitCode, 0, status.stderr);
  assert.equal((JSON.parse(status.stdout) as { status: string }).status, "completed");
});
